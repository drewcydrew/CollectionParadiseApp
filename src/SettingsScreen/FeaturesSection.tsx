import React from "react";
import { View, Text, StyleSheet, Switch, Platform } from "react-native";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";

const FeaturesSection: React.FC = () => {
  const { colours, showBookClubs, setShowBookClubs } = useTheme();
  const themedStyles = styles(colours);

  return (
    <View style={themedStyles.section}>
      <Text style={themedStyles.sectionLabel}>Features</Text>
      <View style={themedStyles.card}>
        <View style={themedStyles.toggleRow}>
          <View style={themedStyles.toggleText}>
            <Text style={themedStyles.optionLabel}>Book Clubs</Text>
            <Text style={themedStyles.optionDescription}>
              Show Book Clubs in the tab navigation
            </Text>
          </View>
          <Switch
            value={showBookClubs}
            onValueChange={(value) => void setShowBookClubs(value)}
            trackColor={{ false: colours.border, true: colours.primary }}
            thumbColor={colours.panelBackground}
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
      paddingVertical: 13,
      paddingHorizontal: 14,
      backgroundColor: colours.panelBackground,
    },
    toggleText: {
      flex: 1,
      marginRight: 12,
    },
    optionLabel: {
      fontSize: 15,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 2,
    },
    optionDescription: {
      fontSize: 13,
      color: colours.textSecondary,
      lineHeight: 18,
    },
    rowDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colours.border,
      marginHorizontal: 14,
    },
  });

export default FeaturesSection;
