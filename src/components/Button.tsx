import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import type {
  PressableProps,
  StyleProp,
  TextStyle,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { groupedControlStyle, useInButtonGroup } from "./ButtonGroup";
import {
  CONTROL_RADIUS,
  CONTROL_SIZES,
  DISABLED_OPACITY,
  getOnColour,
  isWeb,
  mixColour,
  useControlInteraction,
} from "./ui/controlTokens";
import type { ControlSize } from "./ui/controlTokens";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "neutral"
  | "ghost"
  | "destructive";

export type IconButtonVariant = ButtonVariant | "overlay";

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

type Colours = ReturnType<typeof useTheme>["colours"];

const OVERLAY_BACKGROUND = "rgba(0, 0, 0, 0.62)";
const OVERLAY_FOREGROUND = "#FFFFFF";

export const getButtonColours = (
  variant: IconButtonVariant,
  colours: Colours,
) => {
  switch (variant) {
    case "primary":
      return {
        background: colours.primary,
        border: colours.primary,
        foreground: getOnColour(colours.primary),
      };
    case "secondary":
      return {
        background: "transparent",
        border: colours.primary,
        foreground: colours.primary,
      };
    case "neutral":
      return {
        background: colours.panelBackground,
        border: isWeb
          ? mixColour(colours.border, 70, colours.border)
          : colours.border,
        foreground: colours.text,
      };
    case "ghost":
      return {
        background: "transparent",
        border: "transparent",
        foreground: colours.primary,
      };
    case "destructive":
      return {
        background: "transparent",
        border: colours.warning,
        foreground: colours.warning,
      };
    case "overlay":
      return {
        background: OVERLAY_BACKGROUND,
        border: "transparent",
        foreground: OVERLAY_FOREGROUND,
      };
  }
};

type BaseProps = Omit<PressableProps, "style" | "children"> & {
  size?: ControlSize;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export type ButtonProps = BaseProps & {
  label?: string;
  icon?: IoniconName;
  iconPosition?: "left" | "right";
  variant?: ButtonVariant;
  fullWidth?: boolean;
  textStyle?: StyleProp<TextStyle>;
  /** Escape hatch for custom content; rendered after the label. */
  children?: React.ReactNode;
};

export default function Button({
  label,
  icon,
  iconPosition = "left",
  variant = "neutral",
  size = "md",
  loading = false,
  disabled = false,
  fullWidth = false,
  style,
  textStyle,
  children,
  accessibilityLabel,
  accessibilityState,
  ...pressableProps
}: ButtonProps) {
  const { colours } = useTheme();
  const grouped = useInButtonGroup();
  const { handlers, getInteractionStyle } = useControlInteraction();
  const metrics = CONTROL_SIZES[size];
  const palette = getButtonColours(variant, colours);
  const isDisabled = disabled || loading;
  const isGhost = variant === "ghost";

  const iconNode = loading ? (
    <ActivityIndicator size="small" color={palette.foreground} />
  ) : icon ? (
    <Ionicons name={icon} size={metrics.iconSize} color={palette.foreground} />
  ) : null;

  return (
    <Pressable
      {...pressableProps}
      {...handlers}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{
        ...accessibilityState,
        disabled: isDisabled,
        busy: loading,
      }}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: metrics.height,
          paddingHorizontal: isGhost ? 6 : metrics.paddingHorizontal,
          gap: metrics.gap,
          backgroundColor: palette.background,
          borderColor: palette.border,
        },
        fullWidth && styles.fullWidth,
        grouped && groupedControlStyle,
        disabled && { opacity: DISABLED_OPACITY },
        getInteractionStyle({
          pressed,
          disabled: isDisabled,
          tintColour: palette.foreground,
          focusColour: colours.primary,
        }),
        style,
      ]}
    >
      {iconPosition === "left" && iconNode}
      {label ? (
        <Text
          numberOfLines={1}
          style={[
            styles.label,
            { fontSize: metrics.fontSize, color: palette.foreground },
            textStyle,
          ]}
        >
          {label}
        </Text>
      ) : null}
      {iconPosition === "right" && iconNode}
      {children}
    </Pressable>
  );
}

export type IconButtonProps = BaseProps & {
  icon: IoniconName;
  accessibilityLabel: string;
  variant?: IconButtonVariant;
  round?: boolean;
  iconColour?: string;
};

export function IconButton({
  icon,
  variant = "ghost",
  size = "md",
  round = false,
  loading = false,
  disabled = false,
  iconColour,
  style,
  accessibilityState,
  ...pressableProps
}: IconButtonProps) {
  const { colours } = useTheme();
  const grouped = useInButtonGroup();
  const { handlers, getInteractionStyle } = useControlInteraction();
  const metrics = CONTROL_SIZES[size];
  const palette = getButtonColours(variant, colours);
  const foreground = iconColour ?? palette.foreground;
  const isDisabled = disabled || loading;
  const dimension = metrics.height;

  return (
    <Pressable
      {...pressableProps}
      {...handlers}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityState={{
        ...accessibilityState,
        disabled: isDisabled,
        busy: loading,
      }}
      style={({ pressed }) => [
        styles.base,
        styles.iconOnly,
        {
          width: dimension,
          height: dimension,
          borderRadius: round ? dimension / 2 : CONTROL_RADIUS,
          backgroundColor: palette.background,
          borderColor: palette.border,
        },
        grouped && groupedControlStyle,
        disabled && { opacity: DISABLED_OPACITY },
        getInteractionStyle({
          pressed,
          disabled: isDisabled,
          tintColour: foreground,
          focusColour: colours.primary,
        }),
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={foreground} />
      ) : (
        <View pointerEvents="none">
          <Ionicons
            name={icon}
            size={metrics.iconSize + 2}
            color={foreground}
          />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: CONTROL_RADIUS,
  },
  fullWidth: {
    alignSelf: "stretch",
    flexGrow: 1,
  },
  iconOnly: {
    paddingHorizontal: 0,
  },
  label: {
    fontWeight: "600",
    flexShrink: 1,
  },
});
