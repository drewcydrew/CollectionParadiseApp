import React from "react";
import { TouchableOpacity, StyleSheet, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import {
  BUTTON_VARIANTS,
  ICON_SIZE,
  OPACITY,
  SPACING,
  BORDER_RADIUS,
} from "../../SocialTileScreen/DesignSystem";

type IconName = keyof typeof Ionicons.glyphMap;

interface IconButtonProps {
  icon: IconName;
  onPress: () => void;
  size?: "small" | "medium" | "large";
  variant?: "ghost" | "outlined" | "filled";
  disabled?: boolean;
  color?: string;
  style?: ViewStyle;
  accessibilityLabel: string;
}

const IconButton: React.FC<IconButtonProps> = ({
  icon,
  onPress,
  size = "medium",
  variant = "ghost",
  disabled = false,
  color,
  style,
  accessibilityLabel,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const iconSize =
    size === "small"
      ? ICON_SIZE.medium
      : size === "large"
        ? ICON_SIZE.xlarge
        : ICON_SIZE.large;

  const getButtonStyle = (): ViewStyle => {
    const baseStyle = {
      ...BUTTON_VARIANTS.iconOnly,
      opacity: disabled ? OPACITY.disabled : 1,
    };

    switch (variant) {
      case "filled":
        return {
          ...baseStyle,
          backgroundColor: colours.primary,
        };
      case "outlined":
        return {
          ...baseStyle,
          backgroundColor: "transparent",
          borderWidth: 1,
          borderColor: colours.border,
        };
      case "ghost":
      default:
        return {
          ...baseStyle,
          backgroundColor: "transparent",
        };
    }
  };

  const iconColor = color || (variant === "filled" ? "#FFFFFF" : colours.text);

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      style={[themedStyles.button, getButtonStyle(), style]}
      activeOpacity={OPACITY.pressed}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
    >
      <Ionicons name={icon} size={iconSize} color={iconColor} />
    </TouchableOpacity>
  );
};

const styles = (colours: any) =>
  StyleSheet.create({
    button: {
      alignItems: "center",
      justifyContent: "center",
    },
  });

export default IconButton;
