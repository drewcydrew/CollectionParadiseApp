import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import { IconButton } from "./Button";
import { DISABLED_OPACITY, useControlInteraction } from "./ui/controlTokens";

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

export const SELECTION_BAR_WIDE_BREAKPOINT = 600;
const HIDDEN_OFFSET = 140;

interface SelectionBarProps {
  /** Show the bar. It slides in and out, and stays mounted while it animates out. */
  visible: boolean;
  selectedCount: number;
  /** Replaces the wide count text ("3 selected"). */
  countLabel?: string;
  onClearSelection: () => void;
  /** Actions for windows at least SELECTION_BAR_WIDE_BREAKPOINT wide. */
  wideActions: React.ReactNode;
  /** Actions for phones, usually SelectionBarActions. */
  narrowActions: React.ReactNode;
  /** Reports the space the bar takes from the bottom of the screen (0 when hidden). */
  onHeightChange?: (height: number) => void;
  /** Web: return true to leave Escape alone, for example while a menu is open. */
  shouldIgnoreEscape?: () => boolean;
  /** Rendered outside the panel, such as menus anchored to its actions. */
  children?: React.ReactNode;
}

/**
 * Contextual action bar for the current selection. It floats at the bottom
 * of the screen on a solid panel and slides in while items are selected, so
 * selecting never shifts the layout.
 */
const SelectionBar: React.FC<SelectionBarProps> = ({
  visible,
  selectedCount,
  countLabel,
  onClearSelection,
  wideActions,
  narrowActions,
  onHeightChange,
  shouldIgnoreEscape,
  children,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWide = width >= SELECTION_BAR_WIDE_BREAKPOINT;
  const useNativeDriver = Platform.OS !== "web";

  // Keep the bar mounted while it animates out.
  const [rendered, setRendered] = useState(visible);
  const progress = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const measuredHeight = useRef(0);
  const bottomInset = Math.max(12, insets.bottom + 8);

  // While sliding away after the selection is cleared, keep the last count.
  const lastCount = useRef(selectedCount);
  if (visible || selectedCount > 0) lastCount.current = selectedCount;
  const shownCount = visible ? selectedCount : lastCount.current;

  useEffect(() => {
    if (visible) setRendered(true);
    Animated.spring(progress, {
      toValue: visible ? 1 : 0,
      useNativeDriver,
      tension: 120,
      friction: 14,
    }).start(({ finished }) => {
      if (finished && !visible) setRendered(false);
    });
    onHeightChange?.(visible ? measuredHeight.current + bottomInset : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Web: Escape clears the selection.
  useEffect(() => {
    if (Platform.OS !== "web" || !visible || selectedCount === 0) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !shouldIgnoreEscape?.()) {
        onClearSelection();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visible, selectedCount, onClearSelection, shouldIgnoreEscape]);

  if (!rendered) return null;

  const noSelection = shownCount === 0;
  const wideLabel = countLabel ?? `${shownCount} selected`;

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [HIDDEN_OFFSET, 0],
  });

  return (
    <Animated.View
      pointerEvents={visible ? "box-none" : "none"}
      style={[
        themedStyles.positioner,
        { bottom: bottomInset, opacity: progress, transform: [{ translateY }] },
      ]}
    >
      <View
        style={[themedStyles.bar, !isWide && themedStyles.barNarrow]}
        onLayout={(event) => {
          measuredHeight.current = event.nativeEvent.layout.height;
          if (visible) onHeightChange?.(measuredHeight.current + bottomInset);
        }}
        accessibilityRole="toolbar"
        accessibilityLabel="Selection actions"
      >
        <View style={themedStyles.countGroup}>
          <IconButton
            icon="close"
            size="sm"
            variant="ghost"
            iconColour={colours.text}
            accessibilityLabel="Clear selection"
            onPress={onClearSelection}
            disabled={noSelection}
          />
          <Text style={themedStyles.countText} numberOfLines={1}>
            {isWide ? wideLabel : noSelection ? "…" : String(shownCount)}
          </Text>
        </View>

        {isWide ? (
          <View style={themedStyles.actionsWide}>{wideActions}</View>
        ) : (
          <View style={themedStyles.actionsNarrow}>{narrowActions}</View>
        )}
      </View>

      {children}
    </Animated.View>
  );
};

/** Hairline that sets the last (usually destructive) wide action apart. */
export const SelectionBarDivider: React.FC = () => {
  const { colours } = useTheme();
  return <View style={styles(colours).divider} />;
};

/** Compact phone action: icon over a short caption. */
export const SelectionBarAction: React.FC<{
  icon: IoniconName;
  caption: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  destructive?: boolean;
  /** Defaults to the caption. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
}> = ({
  icon,
  caption,
  onPress,
  loading,
  disabled,
  destructive,
  accessibilityLabel,
  accessibilityHint,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const { handlers, getInteractionStyle } = useControlInteraction();
  const tint = destructive ? colours.warning : colours.text;
  const isDisabled = !!disabled || !!loading;

  return (
    <Pressable
      {...handlers}
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? caption}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: !!loading }}
      style={({ pressed }) => [
        themedStyles.captioned,
        disabled && { opacity: DISABLED_OPACITY },
        getInteractionStyle({
          pressed,
          disabled: isDisabled,
          tintColour: tint,
          focusColour: colours.primary,
        }),
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={tint} />
      ) : (
        <Ionicons name={icon} size={20} color={tint} />
      )}
      <Text style={[themedStyles.caption, { color: tint }]} numberOfLines={1}>
        {caption}
      </Text>
    </Pressable>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    positioner: {
      position: "absolute",
      left: 0,
      right: 0,
      alignItems: "center",
      paddingHorizontal: 12,
      zIndex: 1000,
    },
    bar: {
      width: "100%",
      maxWidth: 880,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingVertical: 6,
      paddingLeft: 6,
      paddingRight: 8,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
      ...(Platform.OS === "web"
        ? ({ boxShadow: "0 10px 30px rgba(0,0,0,0.18)" } as object)
        : {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 6 },
            shadowOpacity: 0.2,
            shadowRadius: 14,
            elevation: 10,
          }),
    },
    barNarrow: {
      paddingVertical: 4,
      gap: 2,
    },
    countGroup: {
      flexDirection: "row",
      alignItems: "center",
      gap: 2,
      flexShrink: 1,
    },
    countText: {
      fontSize: 14,
      fontWeight: "700",
      color: colours.text,
      minWidth: 18,
    },
    actionsWide: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "flex-end",
      gap: 4,
    },
    actionsNarrow: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-around",
    },
    divider: {
      width: StyleSheet.hairlineWidth,
      alignSelf: "stretch",
      marginVertical: 4,
      marginHorizontal: 4,
      backgroundColor: colours.border,
    },
    captioned: {
      alignItems: "center",
      justifyContent: "center",
      minWidth: 52,
      minHeight: 48,
      paddingHorizontal: 4,
      paddingVertical: 4,
      borderRadius: 10,
      gap: 2,
    },
    caption: {
      fontSize: 11,
      fontWeight: "600",
    },
  });

export default SelectionBar;
