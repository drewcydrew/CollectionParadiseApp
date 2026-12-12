import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import {
  DISABLED_OPACITY,
  useControlInteraction,
} from "../../components/ui/controlTokens";

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

export interface SelectionMenuItem {
  key: string;
  label: string;
  icon: IoniconName;
  onPress: () => void;
  /** Small secondary line under the label. */
  hint?: string;
  disabled?: boolean;
  loading?: boolean;
  destructive?: boolean;
  /** Draw a divider above this item. */
  separatorBefore?: boolean;
}

/** Screen rect of the control that opened the menu (from measureInWindow). */
export interface MenuAnchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface SelectionMenuProps {
  visible: boolean;
  title?: string;
  items: SelectionMenuItem[];
  anchor: MenuAnchor | null;
  onClose: () => void;
}

const MENU_WIDTH = 280;

// Number of menus currently open, so global key handlers (Escape clears the
// selection) can stay out of the way while a menu handles the key itself.
let openMenuCount = 0;
export const isAnySelectionMenuOpen = () => openMenuCount > 0;
const WIDE_BREAKPOINT = 600;

/**
 * Small action menu. On wide screens it pops up next to the control that
 * opened it; on phones it slides up as a bottom sheet.
 */
const SelectionMenu: React.FC<SelectionMenuProps> = ({
  visible,
  title,
  items,
  anchor,
  onClose,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const asPopover = !!anchor && windowWidth >= WIDE_BREAKPOINT;

  useEffect(() => {
    if (!visible) return;
    openMenuCount++;
    return () => {
      openMenuCount--;
    };
  }, [visible]);

  let popoverPosition: object | undefined;
  if (asPopover && anchor) {
    const left = Math.min(
      Math.max(8, anchor.x + anchor.width / 2 - MENU_WIDTH / 2),
      windowWidth - MENU_WIDTH - 8,
    );
    // Open upwards when the anchor sits in the lower half (the selection bar),
    // downwards otherwise (the header).
    popoverPosition =
      anchor.y > windowHeight / 2
        ? { left, bottom: windowHeight - anchor.y + 8 }
        : { left, top: anchor.y + anchor.height + 8 };
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType={asPopover ? "fade" : "slide"}
      onRequestClose={onClose}
    >
      <Pressable
        style={[
          themedStyles.backdrop,
          !asPopover && themedStyles.backdropSheet,
        ]}
        onPress={onClose}
        accessibilityLabel="Close menu"
      />
      <View
        style={
          asPopover
            ? [themedStyles.popover, popoverPosition]
            : [themedStyles.sheet, { paddingBottom: Math.max(12, insets.bottom + 8) }]
        }
        accessibilityRole="menu"
      >
        {!asPopover && <View style={themedStyles.grabber} />}
        {title ? <Text style={themedStyles.title}>{title}</Text> : null}
        {items.map((item) => (
          <React.Fragment key={item.key}>
            {item.separatorBefore && <View style={themedStyles.separator} />}
            <MenuRow
              item={item}
              colours={colours}
              onAfterPress={onClose}
            />
          </React.Fragment>
        ))}
      </View>
    </Modal>
  );
};

const MenuRow: React.FC<{
  item: SelectionMenuItem;
  colours: typeof lightColours;
  onAfterPress: () => void;
}> = ({ item, colours, onAfterPress }) => {
  const themedStyles = styles(colours);
  const { handlers, getInteractionStyle } = useControlInteraction();
  const isDisabled = !!item.disabled || !!item.loading;
  const tint = item.destructive ? colours.warning : colours.text;

  return (
    <Pressable
      {...handlers}
      disabled={isDisabled}
      accessibilityRole="menuitem"
      accessibilityState={{ disabled: isDisabled, busy: !!item.loading }}
      onPress={() => {
        onAfterPress();
        item.onPress();
      }}
      style={({ pressed }) => [
        themedStyles.row,
        item.disabled && { opacity: DISABLED_OPACITY },
        getInteractionStyle({
          pressed,
          disabled: isDisabled,
          tintColour: tint,
          focusColour: colours.primary,
        }),
      ]}
    >
      <View style={themedStyles.rowIcon}>
        {item.loading ? (
          <ActivityIndicator size="small" color={tint} />
        ) : (
          <Ionicons name={item.icon} size={18} color={tint} />
        )}
      </View>
      <View style={themedStyles.rowText}>
        <Text style={[themedStyles.rowLabel, { color: tint }]} numberOfLines={1}>
          {item.label}
        </Text>
        {item.hint ? (
          <Text style={themedStyles.rowHint} numberOfLines={2}>
            {item.hint}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
};

/**
 * Tracks a menu's open state together with the on-screen position of the
 * control that opened it, so the menu can pop up next to that control.
 */
export const useMenuAnchor = () => {
  const anchorRef = useRef<View>(null);
  const [anchor, setAnchor] = useState<MenuAnchor | null>(null);
  const [open, setOpen] = useState(false);

  const show = useCallback(() => {
    const node = anchorRef.current;
    if (!node || typeof node.measureInWindow !== "function") {
      setAnchor(null);
      setOpen(true);
      return;
    }
    node.measureInWindow((x, y, width, height) => {
      setAnchor({ x, y, width, height });
      setOpen(true);
    });
  }, []);

  const hide = useCallback(() => setOpen(false), []);

  return { anchorRef, anchor, open, show, hide };
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    backdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: "transparent",
    },
    backdropSheet: {
      backgroundColor: "rgba(0,0,0,0.35)",
    },
    popover: {
      position: "absolute",
      width: MENU_WIDTH,
      paddingVertical: 6,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
      ...(Platform.OS === "web"
        ? ({ boxShadow: "0 8px 28px rgba(0,0,0,0.18)" } as object)
        : {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 6 },
            shadowOpacity: 0.2,
            shadowRadius: 14,
            elevation: 10,
          }),
    },
    sheet: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      paddingTop: 8,
      paddingHorizontal: 8,
      borderTopLeftRadius: 18,
      borderTopRightRadius: 18,
      backgroundColor: colours.panelBackground,
    },
    grabber: {
      alignSelf: "center",
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: colours.border,
      opacity: 0.5,
      marginBottom: 8,
    },
    title: {
      fontSize: 12,
      fontWeight: "700",
      letterSpacing: 0.5,
      textTransform: "uppercase",
      color: colours.textSecondary,
      paddingHorizontal: 12,
      paddingTop: 4,
      paddingBottom: 6,
    },
    separator: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colours.border,
      opacity: 0.5,
      marginVertical: 4,
      marginHorizontal: 12,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      minHeight: 44,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 8,
      gap: 12,
    },
    rowIcon: {
      width: 22,
      alignItems: "center",
    },
    rowText: {
      flex: 1,
    },
    rowLabel: {
      fontSize: 14,
      fontWeight: "600",
    },
    rowHint: {
      fontSize: 12,
      color: colours.textSecondary,
      marginTop: 1,
    },
  });

export default SelectionMenu;
