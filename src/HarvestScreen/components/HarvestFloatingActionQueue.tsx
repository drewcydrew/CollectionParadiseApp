import React, { useMemo } from "react";
import {
  View,
  TouchableOpacity,
  Text,
  StyleSheet,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";

interface HarvestFloatingActionQueueProps {
  foundCount: number;
  missingCount: number;
  selectedOtherCount: number;
  showScrollToTop: boolean;
  onRemoveFound: () => void;
  onRemoveMissing: () => void;
  onRemoveSelected: () => void;
  onScrollToTop: () => void;
  /** Extra space to leave below the buttons (e.g. for the selection bar). */
  bottomOffset?: number;
}

type QueueAction = {
  key: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  onPress: () => void;
  badgeCount?: number;
};

const BUTTON_SIZE = 56;
const BUTTON_GAP = 12;

const HarvestFloatingActionQueue: React.FC<HarvestFloatingActionQueueProps> = ({
  foundCount,
  missingCount,
  selectedOtherCount,
  showScrollToTop,
  onRemoveFound,
  onRemoveMissing,
  onRemoveSelected,
  onScrollToTop,
  bottomOffset = 0,
}) => {
  const { colours } = useTheme();
  const insets = useSafeAreaInsets();
  const themedStyles = styles(colours);

  const actions = useMemo<QueueAction[]>(() => {
    const queue: QueueAction[] = [];

    if (foundCount > 0) {
      queue.push({
        key: "remove-found",
        icon: "checkmark-circle",
        onPress: onRemoveFound,
        badgeCount: foundCount,
      });
    }

    if (missingCount > 0) {
      queue.push({
        key: "remove-missing",
        icon: "close-circle",
        onPress: onRemoveMissing,
        badgeCount: missingCount,
      });
    }

    if (selectedOtherCount > 0) {
      queue.push({
        key: "remove-selected",
        icon: "trash",
        onPress: onRemoveSelected,
        badgeCount: selectedOtherCount,
      });
    }

    // Keep scroll-to-top above destructive actions in the same queue.
    if (showScrollToTop) {
      queue.push({
        key: "scroll-to-top",
        icon: "arrow-up",
        onPress: onScrollToTop,
      });
    }

    return queue;
  }, [
    foundCount,
    missingCount,
    selectedOtherCount,
    showScrollToTop,
    onRemoveFound,
    onRemoveMissing,
    onRemoveSelected,
    onScrollToTop,
  ]);

  if (actions.length === 0) {
    return null;
  }

  const bottomInset =
    bottomOffset > 0 ? bottomOffset + 12 : Math.max(20, insets.bottom + 10);
  const rightInset = Math.max(20, insets.right + 10);

  return (
    <>
      {actions.map((action, index) => (
        <View
          key={action.key}
          style={[
            themedStyles.actionSlot,
            {
              right: rightInset,
              bottom: bottomInset + index * (BUTTON_SIZE + BUTTON_GAP),
            },
          ]}
        >
          <TouchableOpacity
            style={themedStyles.button}
            onPress={action.onPress}
            activeOpacity={0.7}
          >
            <Ionicons name={action.icon} size={24} color={colours.text} />
            {typeof action.badgeCount === "number" && action.badgeCount > 0 && (
              <View style={[themedStyles.badge, { pointerEvents: "none" }]}>
                <Text style={themedStyles.badgeText}>{action.badgeCount}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      ))}
    </>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    actionSlot: {
      position: "absolute",
      zIndex: 999,
    },
    button: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 1,
      width: BUTTON_SIZE,
      height: BUTTON_SIZE,
      borderRadius: BUTTON_SIZE / 2,
      justifyContent: "center",
      alignItems: "center",
      ...(Platform.OS === "android" && {
        elevation: 6,
      }),
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.3,
            shadowRadius: 3,
          }
        : null),
      ...(Platform.OS === "web" && {
        // @ts-ignore - cursor is web-only
        cursor: "pointer",
        // @ts-ignore - userSelect is web-only
        userSelect: "none",
      }),
    },
    badge: {
      position: "absolute",
      top: -4,
      right: -4,
      backgroundColor: colours.primary,
      borderRadius: 10,
      minWidth: 20,
      height: 20,
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: 6,
      borderWidth: 2,
      borderColor: colours.background,
    },
    badgeText: {
      color: "#FFFFFF",
      fontSize: 11,
      fontWeight: "700",
    },
  });

export default HarvestFloatingActionQueue;
