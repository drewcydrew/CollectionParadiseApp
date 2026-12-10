import React from "react";
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  useWindowDimensions,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";

export type ViewMode = "list" | "gallery" | "charts" | "scorecard";

interface ViewModeTabBarProps {
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  // NEW: Search Books functionality
  onAddBooks?: () => void;
  // NEW: Input Barcodes functionality
  onInputIsbns?: () => void;
  // NEW: Scan Barcodes functionality (non-functional for now)
  onScanBarcodes?: () => void;
  // NEW: Badge visibility props
  showBadges?: boolean;
  onToggleBadges?: () => void;
  showBadgeToggle?: boolean;
  // REMOVED: Header collapse functionality - now scroll-based
}

/**
 * ViewModeTabBar Component
 *
 * Tab-style navigation for switching between list, gallery, charts, and scorecard views
 * Creates a cohesive interface where it's clear the same books are shown in different modes
 * Positioned directly above content for tighter integration
 * Now includes "Search Books", "Input Barcodes", and "Scan Barcodes" buttons on the right side
 */
const ViewModeTabBar: React.FC<ViewModeTabBarProps> = ({
  viewMode,
  onViewModeChange,
  onAddBooks,
  onInputIsbns,
  onScanBarcodes,
  showBadges = true,
  onToggleBadges,
  showBadgeToggle = false,
  // REMOVED: isHeaderCollapsed and onToggleCollapse - scroll-based now
}) => {
  const { width } = useWindowDimensions();

  // Use theme context instead of useColorScheme
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  // Use tablet layout for screens wider than 768px
  const isTablet = width > 768;

  return (
    <View style={themedStyles.container}>
      <View style={themedStyles.actionButtonsRow}>
        {showBadgeToggle && onToggleBadges && (
          <TouchableOpacity
            style={themedStyles.actionButton}
            onPress={onToggleBadges}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={showBadges ? "Hide badges" : "Show badges"}
          >
            <Ionicons
              name={showBadges ? "eye" : "eye-off"}
              size={20}
              color={colours.icon}
            />
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={themedStyles.actionButton}
          onPress={onAddBooks}
          activeOpacity={0.7}
        >
          <Ionicons name="search" size={20} color={colours.icon} />
        </TouchableOpacity>

        <TouchableOpacity
          style={themedStyles.actionButton}
          onPress={onInputIsbns}
          activeOpacity={0.7}
        >
          <Ionicons name="barcode-outline" size={20} color={colours.icon} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[themedStyles.actionButton, { borderRightWidth: 0 }]}
          onPress={onScanBarcodes}
          activeOpacity={0.7}
        >
          <Ionicons name="camera-outline" size={20} color={colours.icon} />
        </TouchableOpacity>
      </View>
    </View>
  );
};

// Update styles to accept colours as a parameter
const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      marginHorizontal: 16,
      marginVertical: 6,
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 12,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.1,
            shadowRadius: 4,
            elevation: 2,
          }
        : null),
      overflow: "hidden",
    },

    // Mobile layout styles (existing)
    tabRow: {
      flexDirection: "row",
      borderTopWidth: 1,
      borderTopColor: colours.border,
    },

    tab: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 14,
      paddingHorizontal: 8,
      borderRightWidth: 1,
      borderRightColor: colours.border,
    },

    tabActive: {
      backgroundColor: colours.background,
    },

    tabText: {
      fontSize: 14,
      color: colours.idleText,
      marginLeft: 6,
      fontWeight: "500",
    },

    tabTextActive: {
      color: colours.text,
      fontWeight: "600",
    },

    actionButtonsRow: {
      flexDirection: "row",
    },

    actionButton: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 12,
      paddingHorizontal: 8,
      borderRightWidth: 1,
      borderRightColor: colours.border,
      minHeight: 44,
    },

    // NEW: Tablet layout styles
    tabletRow: {
      flexDirection: "row",
      alignItems: "stretch",
    },

    tabletTabSection: {
      flexDirection: "row",
      flex: 1,
      borderLeftWidth: 1,
      borderLeftColor: colours.border,
    },

    tabletTab: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 12,
      paddingHorizontal: 16,
      borderRightWidth: 1,
      borderRightColor: colours.border,
      flex: 1,
    },

    tabletTabActive: {
      backgroundColor: colours.background,
    },

    tabletTabText: {
      fontSize: 14,
      color: colours.idleText,
      marginLeft: 6,
      fontWeight: "500",
    },

    tabletTabTextActive: {
      color: colours.text,
      fontWeight: "600",
    },

    tabletActionSection: {
      flexDirection: "row",
      flex: 1,
    },

    tabletActionButton: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 12,
      paddingHorizontal: 16,
      borderRightWidth: 1,
      borderRightColor: colours.border,
      minHeight: 44,
    },

    // NEW: Missing tablet action button text style
    tabletActionButtonText: {
      color: colours.text,
      fontSize: 14,
      fontWeight: "600",
      marginLeft: 6,
    },

    // Button color variations (shared between mobile and tablet)
    searchBooksButton: {
      // Styles handled by parent container
    },

    inputBarcodesButton: {
      // Styles handled by parent container
    },

    scanBarcodesButton: {
      // Styles handled by parent container
      borderRightWidth: 0, // Remove border on last button
    },

    badgeToggleButton: {
      // Styles handled by parent container
    },

    // REMOVED: Collapse button styles - no longer needed with scroll-based collapse
  });

export default React.memo(ViewModeTabBar);
