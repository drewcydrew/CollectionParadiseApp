import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import type { UndoDeleteState } from "../hooks/useHarvestState";

interface HarvestUndoToastProps {
  undo: UndoDeleteState | null;
  onUndo: () => void;
  onDismiss: () => void;
  /** Extra space to leave below the toast (e.g. for the selection bar). */
  bottomOffset?: number;
  duration?: number;
}

/**
 * "N books removed · Undo" snackbar shown after a bulk delete.
 * Auto-dismisses after `duration`; each new delete restarts the timer.
 */
const HarvestUndoToast: React.FC<HarvestUndoToastProps> = ({
  undo,
  onUndo,
  onDismiss,
  bottomOffset = 0,
  duration = 6000,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const insets = useSafeAreaInsets();
  const useNativeDriver = Platform.OS !== "web";
  const progress = useRef(new Animated.Value(0)).current;
  // Last shown value, kept while the toast animates out.
  const [shown, setShown] = useState<UndoDeleteState | null>(undo);

  useEffect(() => {
    if (undo) setShown(undo);
    Animated.timing(progress, {
      toValue: undo ? 1 : 0,
      duration: undo ? 220 : 160,
      useNativeDriver,
    }).start(({ finished }) => {
      if (finished && !undo) setShown(null);
    });
    if (!undo) return;
    const timer = setTimeout(onDismiss, duration);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [undo?.key]);

  if (!shown) return null;

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [40, 0],
  });

  return (
    <Animated.View
      pointerEvents={undo ? "box-none" : "none"}
      style={[
        themedStyles.positioner,
        {
          bottom: Math.max(16, insets.bottom + 12) + bottomOffset,
          opacity: progress,
          transform: [{ translateY }],
        },
      ]}
    >
      <View
        style={themedStyles.toast}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
      >
        <Ionicons name="trash-outline" size={16} color={colours.panelBackground} />
        <Text style={themedStyles.message} numberOfLines={1}>
          {shown.count} book{shown.count === 1 ? "" : "s"} removed
        </Text>
        <Pressable
          onPress={onUndo}
          accessibilityRole="button"
          accessibilityLabel="Undo delete"
          style={({ pressed }) => [
            themedStyles.undoButton,
            pressed && { opacity: 0.7 },
          ]}
          hitSlop={8}
        >
          <Text style={themedStyles.undoText}>Undo</Text>
        </Pressable>
        <Pressable
          onPress={onDismiss}
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
          hitSlop={8}
          style={({ pressed }) => pressed && { opacity: 0.7 }}
        >
          <Ionicons name="close" size={16} color={colours.panelBackground} />
        </Pressable>
      </View>
    </Animated.View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    positioner: {
      position: "absolute",
      left: 0,
      right: 0,
      alignItems: "center",
      paddingHorizontal: 16,
      zIndex: 1001,
    },
    toast: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      maxWidth: 480,
      paddingVertical: 10,
      paddingLeft: 14,
      paddingRight: 12,
      borderRadius: 12,
      // Inverted surface, like a standard snackbar.
      backgroundColor: colours.text,
      ...(Platform.OS === "web"
        ? ({
            boxShadow: "0 8px 24px rgba(0,0,0,0.25)",
            cursor: "default",
          } as object)
        : {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.25,
            shadowRadius: 10,
            elevation: 8,
          }),
    },
    message: {
      flexShrink: 1,
      fontSize: 14,
      fontWeight: "500",
      color: colours.panelBackground,
    },
    undoButton: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 6,
    },
    undoText: {
      fontSize: 14,
      fontWeight: "800",
      letterSpacing: 0.3,
      color: colours.panelBackground,
      textDecorationLine: "underline",
    },
  });

export default HarvestUndoToast;
