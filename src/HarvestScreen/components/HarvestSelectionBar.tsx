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
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import Button, { IconButton } from "../../components/Button";
import {
  DISABLED_OPACITY,
  useControlInteraction,
} from "../../components/ui/controlTokens";
import SelectionMenu, {
  SelectionMenuItem,
  isAnySelectionMenuOpen,
  useMenuAnchor,
} from "./SelectionMenu";

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

interface HarvestSelectionBarProps {
  /** Show the bar (a selection exists, or a selection action is still running). */
  visible: boolean;
  selectedCount: number;
  /** Items for the "More" menu (shared with the header's Select menu). */
  selectionMenuItems: SelectionMenuItem[];
  isLoadingMetadata: boolean;
  isLoadingItemHistory: boolean;
  isLoadingTitleHistory: boolean;
  isLoadingAuthorHistory: boolean;
  onClearSelection: () => void;
  onGetMetadata: () => void;
  onGetItemHistory: () => void;
  onGetTitleHistory: () => void;
  onGetAuthorHistory: () => void;
  onCreateCrop: () => void;
  onDelete: () => void;
  /** Reports the space the bar takes from the bottom of the screen (0 when hidden). */
  onHeightChange?: (height: number) => void;
}

const WIDE_BREAKPOINT = 600;
const HIDDEN_OFFSET = 140;

/**
 * Contextual action bar for the current selection. It floats at the bottom
 * of the screen and slides in while books are selected, so selecting never
 * shifts the layout. All bulk actions live here.
 */
const HarvestSelectionBar: React.FC<HarvestSelectionBarProps> = ({
  visible,
  selectedCount,
  selectionMenuItems,
  isLoadingMetadata,
  isLoadingItemHistory,
  isLoadingTitleHistory,
  isLoadingAuthorHistory,
  onClearSelection,
  onGetMetadata,
  onGetItemHistory,
  onGetTitleHistory,
  onGetAuthorHistory,
  onCreateCrop,
  onDelete,
  onHeightChange,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWide = width >= WIDE_BREAKPOINT;
  const useNativeDriver = Platform.OS !== "web";

  const historyMenu = useMenuAnchor();
  const moreMenu = useMenuAnchor();

  // Keep the bar mounted while it animates out.
  const [rendered, setRendered] = useState(visible);
  const progress = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const measuredHeight = useRef(0);
  const bottomInset = Math.max(12, insets.bottom + 8);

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
      if (event.key === "Escape" && !isAnySelectionMenuOpen()) {
        onClearSelection();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visible, selectedCount, onClearSelection]);

  if (!rendered) return null;

  const isLoadingHistory =
    isLoadingItemHistory || isLoadingTitleHistory || isLoadingAuthorHistory;
  const noSelection = selectedCount === 0;
  const countLabel = noSelection
    ? "Working…"
    : `${selectedCount} selected`;

  const historyItems: SelectionMenuItem[] = [
    {
      key: "item-history",
      label: "Item history",
      hint: "Checkouts for these exact copies",
      icon: "time-outline",
      loading: isLoadingItemHistory,
      disabled: noSelection || isLoadingHistory,
      onPress: onGetItemHistory,
    },
    {
      key: "title-history",
      label: "Title history",
      hint: "Checkouts for every copy of these titles",
      icon: "book-outline",
      loading: isLoadingTitleHistory,
      disabled: noSelection || isLoadingHistory,
      onPress: onGetTitleHistory,
    },
    {
      key: "author-history",
      label: "Author history",
      hint: "Checkouts for everything by these authors",
      icon: "person-outline",
      loading: isLoadingAuthorHistory,
      disabled: noSelection || isLoadingHistory,
      onPress: onGetAuthorHistory,
    },
  ];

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
            {isWide ? countLabel : noSelection ? "…" : String(selectedCount)}
          </Text>
        </View>

        {isWide ? (
          <View style={themedStyles.actionsWide}>
            <Button
              label="Metadata"
              icon="library-outline"
              size="sm"
              variant="ghost"
              loading={isLoadingMetadata}
              disabled={noSelection}
              onPress={onGetMetadata}
              accessibilityLabel={`Get metadata for ${selectedCount} books`}
            />
            <View ref={historyMenu.anchorRef} collapsable={false}>
              <Button
                label="History"
                icon="time-outline"
                size="sm"
                variant="ghost"
                loading={isLoadingHistory}
                disabled={noSelection}
                onPress={historyMenu.show}
                accessibilityLabel="Load checkout history"
              >
                <Ionicons name="chevron-down" size={12} color={colours.primary} />
              </Button>
            </View>
            <Button
              label="New crop"
              icon="add-circle-outline"
              size="sm"
              variant="ghost"
              disabled={noSelection}
              onPress={onCreateCrop}
              accessibilityLabel={`Create a new crop from ${selectedCount} books`}
            />
            <View ref={moreMenu.anchorRef} collapsable={false}>
              <IconButton
                icon="ellipsis-horizontal"
                size="sm"
                variant="ghost"
                iconColour={colours.text}
                accessibilityLabel="More selection options"
                onPress={moreMenu.show}
              />
            </View>
            <View style={themedStyles.divider} />
            <Button
              label={`Delete ${selectedCount}`}
              icon="trash-outline"
              size="sm"
              variant="destructive"
              disabled={noSelection}
              onPress={onDelete}
              accessibilityLabel={`Delete ${selectedCount} selected books`}
            />
          </View>
        ) : (
          <View style={themedStyles.actionsNarrow}>
            <CaptionedAction
              icon="library-outline"
              caption="Metadata"
              loading={isLoadingMetadata}
              disabled={noSelection}
              onPress={onGetMetadata}
              colours={colours}
            />
            <View ref={historyMenu.anchorRef} collapsable={false}>
              <CaptionedAction
                icon="time-outline"
                caption="History"
                loading={isLoadingHistory}
                disabled={noSelection}
                onPress={historyMenu.show}
                colours={colours}
              />
            </View>
            <CaptionedAction
              icon="add-circle-outline"
              caption="New"
              disabled={noSelection}
              onPress={onCreateCrop}
              colours={colours}
            />
            <View ref={moreMenu.anchorRef} collapsable={false}>
              <CaptionedAction
                icon="ellipsis-horizontal"
                caption="More"
                onPress={moreMenu.show}
                colours={colours}
              />
            </View>
            <CaptionedAction
              icon="trash-outline"
              caption="Delete"
              destructive
              disabled={noSelection}
              onPress={onDelete}
              colours={colours}
            />
          </View>
        )}
      </View>

      <SelectionMenu
        visible={historyMenu.open}
        title="Load checkout history"
        items={historyItems}
        anchor={historyMenu.anchor}
        onClose={historyMenu.hide}
      />
      <SelectionMenu
        visible={moreMenu.open}
        title="Selection"
        items={selectionMenuItems}
        anchor={moreMenu.anchor}
        onClose={moreMenu.hide}
      />
    </Animated.View>
  );
};

/** Compact phone action: icon over a short caption. */
const CaptionedAction: React.FC<{
  icon: IoniconName;
  caption: string;
  onPress: () => void;
  colours: typeof lightColours;
  loading?: boolean;
  disabled?: boolean;
  destructive?: boolean;
}> = ({ icon, caption, onPress, colours, loading, disabled, destructive }) => {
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
      accessibilityLabel={caption}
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

export default HarvestSelectionBar;
