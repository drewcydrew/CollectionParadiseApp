import React from "react";
import { View, Text, StyleSheet, ViewStyle } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { TYPOGRAPHY, SPACING } from "../../SocialTileScreen/DesignSystem";
import IconButton from "./IconButton";

type IconName = keyof typeof import("@expo/vector-icons").Ionicons.glyphMap;

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  actionIcon?: IconName;
  onActionPress?: () => void;
  actionLabel?: string;
  collapsible?: boolean;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  style?: ViewStyle;
}

const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  subtitle,
  actionIcon,
  onActionPress,
  actionLabel,
  collapsible = false,
  collapsed = false,
  onToggleCollapse,
  style,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  return (
    <View style={[themedStyles.container, style]}>
      <View style={themedStyles.leftContent}>
        {collapsible && (
          <IconButton
            icon={
              collapsed ? "chevron-forward-outline" : "chevron-down-outline"
            }
            onPress={onToggleCollapse || (() => {})}
            size="small"
            variant="ghost"
            accessibilityLabel={
              collapsed ? `Expand ${title}` : `Collapse ${title}`
            }
            style={themedStyles.collapseIcon}
          />
        )}
        <View style={themedStyles.textContent}>
          <Text style={themedStyles.title}>{title}</Text>
          {subtitle && <Text style={themedStyles.subtitle}>{subtitle}</Text>}
        </View>
      </View>
      {actionIcon && onActionPress && (
        <IconButton
          icon={actionIcon}
          onPress={onActionPress}
          size="small"
          variant="ghost"
          accessibilityLabel={actionLabel || "Action"}
        />
      )}
    </View>
  );
};

const styles = (colours: any) =>
  StyleSheet.create({
    container: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: SPACING.sm,
      paddingHorizontal: SPACING.lg,
    },
    leftContent: {
      flexDirection: "row",
      alignItems: "center",
      flex: 1,
    },
    collapseIcon: {
      marginRight: SPACING.xs,
      minWidth: 32,
      minHeight: 32,
    },
    textContent: {
      flex: 1,
    },
    title: {
      fontSize: TYPOGRAPHY.sectionTitle.fontSize,
      fontWeight: TYPOGRAPHY.sectionTitle.fontWeight,
      lineHeight: TYPOGRAPHY.sectionTitle.lineHeight,
      color: colours.text,
    },
    subtitle: {
      fontSize: TYPOGRAPHY.caption.fontSize,
      fontWeight: TYPOGRAPHY.caption.fontWeight,
      lineHeight: TYPOGRAPHY.caption.lineHeight,
      color: colours.text,
      opacity: 0.7,
      marginTop: SPACING.xs,
    },
  });

export default SectionHeader;
