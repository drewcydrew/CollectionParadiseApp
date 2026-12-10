import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";

type ThemeMode = "light" | "dark" | "system";

const themeOptions: {
  key: ThemeMode;
  label: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  {
    key: "system",
    label: "System",
    description: "Follow system settings",
    icon: "phone-portrait-outline",
  },
  {
    key: "light",
    label: "Light",
    description: "Clean light theme",
    icon: "sunny-outline",
  },
  {
    key: "dark",
    label: "Dark",
    description: "Dark theme",
    icon: "moon-outline",
  },
];

const AppearanceSection: React.FC = () => {
  const { colours, themeMode, setThemeMode } = useTheme();
  const themedStyles = styles(colours);

  const handleThemeChange = async (theme: ThemeMode) => {
    await setThemeMode(theme);
  };

  return (
    <View style={themedStyles.section}>
      <View style={themedStyles.sectionLabelRow}>
        <Text style={themedStyles.sectionLabel}>Appearance</Text>
      </View>
      <View style={themedStyles.card}>
        {themeOptions.map((option, index) => (
          <View key={option.key}>
            <TouchableOpacity
              style={themedStyles.optionItem}
              onPress={() => handleThemeChange(option.key)}
            >
              <View style={themedStyles.optionContent}>
                <Ionicons
                  name={option.icon}
                  size={18}
                  color={
                    themeMode === option.key ? colours.primary : colours.text
                  }
                  style={themedStyles.optionIcon}
                />
                <Text style={themedStyles.optionLabel}>{option.label}</Text>
              </View>
              {themeMode === option.key && (
                <Ionicons
                  name="checkmark-circle"
                  size={20}
                  color={colours.primary}
                />
              )}
            </TouchableOpacity>
            {index < themeOptions.length - 1 && (
              <View style={themedStyles.rowDivider} />
            )}
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    section: {
      marginBottom: 16,
    },
    sectionLabelRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 8,
      paddingHorizontal: 4,
    },
    sectionLabel: {
      fontSize: 12,
      fontWeight: "700",
      color: colours.textSecondary,
      textTransform: "uppercase",
      letterSpacing: 0.9,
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
    optionItem: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: 10,
      paddingHorizontal: 14,
      backgroundColor: colours.panelBackground,
    },
    optionContent: {
      flexDirection: "row",
      alignItems: "center",
      flex: 1,
    },
    optionIcon: {
      marginRight: 10,
    },
    optionLabel: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.text,
    },
    rowDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colours.border,
      marginHorizontal: 14,
    },
  });

export default AppearanceSection;
