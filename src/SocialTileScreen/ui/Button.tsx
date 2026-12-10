import React from "react";
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ViewStyle,
  TextStyle,
  ActivityIndicator,
} from "react-native";
import { useTheme } from "../../context/ThemeContext";
import {
  BUTTON_VARIANTS,
  TYPOGRAPHY,
  OPACITY,
  SPACING,
} from "../../SocialTileScreen/DesignSystem";

type ButtonVariant = "primary" | "secondary" | "compact";
type ButtonSize = "large" | "medium" | "small";

interface ButtonProps {
  onPress: () => void;
  title: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
}

const Button: React.FC<ButtonProps> = ({
  onPress,
  title,
  variant = "primary",
  size = "medium",
  disabled = false,
  loading = false,
  fullWidth = false,
  style,
  textStyle,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const variantStyles =
    BUTTON_VARIANTS[variant === "compact" ? "compact" : variant];

  const getTypographyStyle = () => {
    if (variant === "compact") return TYPOGRAPHY.buttonSmall;
    if (size === "large") return TYPOGRAPHY.buttonLarge;
    if (size === "small") return TYPOGRAPHY.buttonSmall;
    return TYPOGRAPHY.buttonMedium;
  };

  const typographyStyle = getTypographyStyle();

  const buttonStyle: ViewStyle = {
    ...variantStyles,
    backgroundColor: variant === "primary" ? colours.primary : "transparent",
    borderColor:
      variant === "secondary" || variant === "compact"
        ? colours.border
        : "transparent",
    opacity: disabled ? OPACITY.disabled : 1,
    width: fullWidth ? "100%" : "auto",
  };

  const textColor = variant === "primary" ? "#FFFFFF" : colours.text;

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      style={[themedStyles.button, buttonStyle, style]}
      activeOpacity={OPACITY.pressed}
    >
      {loading ? (
        <ActivityIndicator color={textColor} size="small" />
      ) : (
        <Text
          style={[
            themedStyles.buttonText,
            {
              color: textColor,
              fontSize: typographyStyle.fontSize,
              fontWeight: typographyStyle.fontWeight,
              lineHeight: typographyStyle.lineHeight,
            },
            textStyle,
          ]}
        >
          {title}
        </Text>
      )}
    </TouchableOpacity>
  );
};

const styles = (colours: any) =>
  StyleSheet.create({
    button: {
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "row",
    },
    buttonText: {
      textAlign: "center",
    },
  });

export default Button;
