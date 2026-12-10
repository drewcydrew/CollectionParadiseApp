import React from "react";
import {
  View,
  TouchableOpacity,
  Text,
  StyleSheet,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";

interface FloatingActionButtonsProps {
  foundCount: number;
  missingCount: number;
  selectedOtherCount: number;
  onRemoveFound: () => void;
  onRemoveMissing: () => void;
  onRemoveSelected: () => void;
}

/**
 * FloatingActionButtons Component
 *
 * Displays floating action buttons:
 * - Sync to DB: OPTIMIZED DELTA SYNC - Only uploads dirty/deleted books and downloads items changed since last sync
 *   Uses strategic merge: only updates books where local version is newer than database version
 *   Skips sync entirely if no local changes detected (shows "Already in Sync" message)
 *   Always visible - badge shows count of dirty books (pending changes to sync)
 * - Remove Found: Removes all books marked as "Found"
 * - Re`move Missing: Removes all books marked as "Missing"
 * - Remove Selected: Removes selected books (excluding Found/Missing)`
 *
 * Remove buttons only appear when relevant items exist.
 * Note: Image upload is handled automatically during sync, no separate upload button needed.
 */
const FloatingActionButtons: React.FC<FloatingActionButtonsProps> = ({
  foundCount,
  missingCount,
  selectedOtherCount,
  onRemoveFound,
  onRemoveMissing,
  onRemoveSelected,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  // Don't render if there are no actions available
  if (foundCount === 0 && missingCount === 0 && selectedOtherCount === 0) {
    return null;
  }

  return (
    <>
      {/* Remove Buttons - Right Side */}
      <View style={[themedStyles.container, { pointerEvents: "box-none" }]}>
        {/* Remove Found Button */}
        {foundCount > 0 && (
          <TouchableOpacity
            style={themedStyles.button}
            onPress={onRemoveFound}
            activeOpacity={0.7}
          >
            <Ionicons name="checkmark-circle" size={24} color={colours.text} />
            <View style={[themedStyles.badge, { pointerEvents: "none" }]}>
              <Text style={themedStyles.badgeText}>{foundCount}</Text>
            </View>
          </TouchableOpacity>
        )}

        {/* Remove Missing Button */}
        {missingCount > 0 && (
          <TouchableOpacity
            style={[
              themedStyles.button,
              foundCount > 0 && themedStyles.buttonSpacing,
            ]}
            onPress={onRemoveMissing}
            activeOpacity={0.7}
          >
            <Ionicons name="close-circle" size={24} color={colours.text} />
            <View style={[themedStyles.badge, { pointerEvents: "none" }]}>
              <Text style={themedStyles.badgeText}>{missingCount}</Text>
            </View>
          </TouchableOpacity>
        )}

        {/* Remove Selected Button */}
        {selectedOtherCount > 0 && (
          <TouchableOpacity
            style={[
              themedStyles.button,
              (foundCount > 0 || missingCount > 0) &&
                themedStyles.buttonSpacing,
            ]}
            onPress={onRemoveSelected}
            activeOpacity={0.7}
          >
            <Ionicons name="trash" size={24} color={colours.text} />
            <View style={[themedStyles.badge, { pointerEvents: "none" }]}>
              <Text style={themedStyles.badgeText}>{selectedOtherCount}</Text>
            </View>
          </TouchableOpacity>
        )}
      </View>
    </>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      position: "absolute",
      bottom: 20,
      right: 20,
      alignItems: "flex-end",
      zIndex: 999,
    },
    button: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 1,
      width: 56,
      height: 56,
      borderRadius: 28,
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
    buttonDisabled: {
      opacity: 0.6,
    },
    buttonSpacing: {
      marginTop: 12,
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

export default FloatingActionButtons;
