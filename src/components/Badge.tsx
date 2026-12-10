import React from "react";
import { StyleSheet, Text, View } from "react-native";
import type { StyleProp, TextStyle, ViewProps, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { getOnColour, mixColour } from "./ui/controlTokens";

export type BadgeTone =
  | "neutral"
  | "primary"
  | "secondary"
  | "tertiary"
  | "warning"
  | "quaternary";

export type BadgeVariant = "solid" | "subtle" | "outline" | "overlay";

export type BadgeSize = "xs" | "sm" | "md" | "lg";

export type BadgeShape = "pill" | "rounded";

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

type Colours = ReturnType<typeof useTheme>["colours"];

const OVERLAY_BACKGROUND = "rgba(0, 0, 0, 0.72)";
const OVERLAY_FOREGROUND = "#FFFFFF";

const BADGE_SIZES: Record<
  BadgeSize,
  {
    fontSize: number;
    paddingHorizontal: number;
    minHeight: number;
    iconSize: number;
  }
> = {
  xs: { fontSize: 9, paddingHorizontal: 6, minHeight: 16, iconSize: 9 },
  sm: { fontSize: 10, paddingHorizontal: 7, minHeight: 20, iconSize: 11 },
  md: { fontSize: 12, paddingHorizontal: 9, minHeight: 24, iconSize: 13 },
  lg: { fontSize: 13, paddingHorizontal: 11, minHeight: 28, iconSize: 14 },
};

export const getToneColour = (tone: BadgeTone, colours: Colours) =>
  tone === "neutral" ? colours.textSecondary : colours[tone];

const getBadgeColours = (
  variant: BadgeVariant,
  tone: BadgeTone,
  colours: Colours,
  colour?: string,
) => {
  const toneColour = colour ?? getToneColour(tone, colours);
  switch (variant) {
    case "solid": {
      const background =
        !colour && tone === "neutral" ? colours.border : toneColour;
      return {
        background,
        border: background,
        foreground: getOnColour(background),
      };
    }
    case "subtle":
      return {
        background: mixColour(toneColour, 14),
        border: mixColour(toneColour, 28),
        foreground: !colour && tone === "neutral" ? colours.text : toneColour,
      };
    case "outline":
      return {
        background: "transparent",
        border: !colour && tone === "neutral" ? colours.border : toneColour,
        foreground: toneColour,
      };
    case "overlay":
      return {
        background: OVERLAY_BACKGROUND,
        border: "transparent",
        foreground: OVERLAY_FOREGROUND,
      };
  }
};

export type BadgeProps = Omit<ViewProps, "children"> & {
  label: string | number;
  tone?: BadgeTone;
  variant?: BadgeVariant;
  size?: BadgeSize;
  shape?: BadgeShape;
  /** Overrides the tone colour (e.g. data-driven status colours). */
  colour?: string;
  icon?: IoniconName;
  uppercase?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
};

/** Non-interactive pill for counts, statuses and tags. */
export default function Badge({
  label,
  tone = "neutral",
  variant = "subtle",
  size = "sm",
  shape = "pill",
  colour,
  icon,
  uppercase = false,
  style,
  textStyle,
  ...viewProps
}: BadgeProps) {
  const { colours } = useTheme();
  const metrics = BADGE_SIZES[size];
  const palette = getBadgeColours(variant, tone, colours, colour);

  return (
    <View
      {...viewProps}
      style={[
        styles.badge,
        {
          minHeight: metrics.minHeight,
          paddingHorizontal: metrics.paddingHorizontal,
          borderRadius: shape === "pill" ? 999 : 8,
          backgroundColor: palette.background,
          borderColor: palette.border,
        },
        style,
      ]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={metrics.iconSize}
          color={palette.foreground}
        />
      ) : null}
      <Text
        numberOfLines={1}
        style={[
          styles.label,
          { fontSize: metrics.fontSize, color: palette.foreground },
          uppercase && styles.uppercase,
          textStyle,
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    maxWidth: "100%",
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
  },
  label: {
    fontWeight: "700",
    flexShrink: 1,
  },
  uppercase: {
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
});
