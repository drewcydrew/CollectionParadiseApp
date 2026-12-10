import React from "react";
import { View, Text, StyleSheet, Switch, Platform } from "react-native";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";

const CropRefreshSection: React.FC = () => {
  const { colours, resetChangesOnRefresh, setResetChangesOnRefresh } =
    useTheme();
  const themedStyles = styles(colours);

  return (
    <View style={themedStyles.section}>
      <Text style={themedStyles.sectionLabel}>Crop refresh</Text>
      <View style={themedStyles.card}>
        <View style={themedStyles.toggleRow}>
          <View style={themedStyles.toggleText}>
            <Text style={themedStyles.optionLabel}>
              Reset changes on refresh
            </Text>
            <Text style={themedStyles.optionDescription}>
              When on, refreshing a crop clears statuses, notes and selections
              and restores deleted items. When off, your edits are preserved.
            </Text>
          </View>
          <Switch
            value={resetChangesOnRefresh}
            onValueChange={(val) => {
              void setResetChangesOnRefresh(val);
            }}
            trackColor={{ false: colours.border, true: colours.primary }}
            thumbColor={colours.panelBackground}
            ios_backgroundColor={colours.border}
          />
        </View>
      </View>
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    section: {
      marginBottom: 16,
    },
    sectionLabel: {
      fontSize: 12,
      fontWeight: "700",
      color: colours.textSecondary,
      textTransform: "uppercase",
      letterSpacing: 0.9,
      marginBottom: 8,
      marginLeft: 4,
    },
    card: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 14,
      backgroundColor: colours.panelBackground,
      overflow: "hidden",
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.06,
            shadowRadius: 3,
            elevation: 1,
          }
        : null),
    },
    toggleRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 14,
      paddingVertical: 12,
      gap: 10,
    },
    toggleText: {
      flex: 1,
      marginRight: 8,
    },
    optionLabel: {
      fontSize: 16,
      fontWeight: "600",
      color: colours.text,
    },
    optionDescription: {
      marginTop: 2,
      fontSize: 12,
      color: colours.textSecondary,
      lineHeight: 17,
    },
  });

export default CropRefreshSection;
