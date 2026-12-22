import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";

const ExcludedTitlesSection: React.FC = () => {
  const { colours } = useTheme();
  const navigation = useNavigation();
  const themedStyles = styles(colours);

  return (
    <View style={themedStyles.section}>
      <Text style={themedStyles.sectionLabel}>Cultivation</Text>
      <View style={themedStyles.card}>
        <TouchableOpacity
          style={themedStyles.row}
          onPress={() => navigation.navigate("ExcludedTitles" as never)}
          accessibilityRole="button"
          accessibilityLabel="Excluded titles"
        >
          <View style={themedStyles.rowText}>
            <Text style={themedStyles.optionLabel}>Excluded titles</Text>
            <Text style={themedStyles.optionDescription}>
              View and remove snoozed titles
            </Text>
          </View>
          <Ionicons
            name="chevron-forward"
            size={16}
            color={colours.textSecondary}
          />
        </TouchableOpacity>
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
    row: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 13,
      paddingHorizontal: 14,
      backgroundColor: colours.panelBackground,
    },
    rowText: {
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
  });

export default ExcludedTitlesSection;
