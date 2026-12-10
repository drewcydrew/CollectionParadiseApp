import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../../context/ThemeContext";
import { lightColours } from "../../../styles/colours";
import { SPACING, TYPOGRAPHY } from "../../DesignSystem";

interface PropertySectionProps {
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}

const PropertySection: React.FC<PropertySectionProps> = ({
  title,
  children,
  action,
}) => {
  const { colours } = useTheme();
  const s = styles(colours);
  return (
    <View style={s.section}>
      <View style={s.header}>
        <Text style={s.title}>{title}</Text>
        {action}
      </View>
      {children}
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    section: {
      paddingVertical: SPACING.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colours.border,
      gap: SPACING.sm,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    title: {
      fontSize: TYPOGRAPHY.caption.fontSize,
      fontWeight: "700",
      color: colours.text,
      textTransform: "uppercase",
    },
  });

export default PropertySection;
