import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { SPACING, TYPOGRAPHY } from "../../SocialTileScreen/DesignSystem";

interface PanelSectionProps {
  title: string;
  /** Right-aligned controls on the title row. */
  actions?: React.ReactNode;
  children: React.ReactNode;
}

/** Titled block used inside every editor panel. */
const PanelSection: React.FC<PanelSectionProps> = ({
  title,
  actions,
  children,
}) => {
  const { colours } = useTheme();
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colours.text }]}>{title}</Text>
        {actions ? <View style={styles.actions}>{actions}</View> : null}
      </View>
      {children}
    </View>
  );
};

/** Small secondary label above a control group. */
export const FieldLabel: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { colours } = useTheme();
  return (
    <Text style={[styles.fieldLabel, { color: colours.textSecondary }]}>
      {children}
    </Text>
  );
};

const styles = StyleSheet.create({
  section: { marginBottom: SPACING.xl },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 32,
    marginBottom: SPACING.sm,
  },
  title: {
    fontSize: TYPOGRAPHY.subsectionTitle.fontSize,
    fontWeight: TYPOGRAPHY.subsectionTitle.fontWeight,
  },
  actions: { flexDirection: "row", alignItems: "center", gap: SPACING.xs },
  fieldLabel: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    fontWeight: "600",
    marginTop: SPACING.md,
    marginBottom: SPACING.xs,
  },
});

export default PanelSection;
