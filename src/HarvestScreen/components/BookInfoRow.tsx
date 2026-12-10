import React from "react";
import { View, Text, StyleSheet, Platform } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";

interface Props {
  label: string;
  value?: string | number | string[] | null;
  numberOfLines?: number;
  monospace?: boolean;
}

const BookInfoRow: React.FC<Props> = ({
  label,
  value,
  numberOfLines,
  monospace = false,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const display = Array.isArray(value)
    ? value.filter(Boolean).join(", ")
    : value === null || value === undefined
      ? ""
      : String(value).trim();

  if (!display) return null;

  return (
    <View style={themedStyles.row}>
      <Text style={themedStyles.label}>{label}</Text>
      <Text
        style={[themedStyles.value, monospace && themedStyles.monospace]}
        numberOfLines={numberOfLines}
        selectable
      >
        {display}
      </Text>
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    row: {
      flexDirection: "row",
      alignItems: "flex-start",
      paddingVertical: 6,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colours.border,
      gap: 10,
    },
    label: {
      width: "38%",
      fontSize: 12,
      color: colours.idleText,
      lineHeight: 18,
    },
    value: {
      flex: 1,
      fontSize: 13,
      color: colours.text,
      lineHeight: 18,
    },
    monospace: {
      fontFamily:
        Platform.OS === "web" ? '"Courier New", monospace' : "monospace",
      letterSpacing: 0.4,
    },
  });

export default BookInfoRow;
