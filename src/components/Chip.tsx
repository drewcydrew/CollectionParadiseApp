import React from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import type {
  PressableProps,
  StyleProp,
  TextStyle,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import Badge, { getToneColour } from "./Badge";
import type { BadgeTone } from "./Badge";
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

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

export type ChipTone = Exclude<BadgeTone, "neutral">;

export type ChipProps = Omit<PressableProps, "style" | "children"> & {
  label: string;
  selected: boolean;
  tone?: ChipTone;
  count?: number;
  icon?: IoniconName;
  size?: ControlSize;
  /** Selected state uses a light tint of the tone instead of a solid fill. */
  subtle?: boolean;
  disabled?: boolean;
  accessibilityRole?: "button" | "tab" | "checkbox";
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
};

/** Toggleable pill for filters, sort options and segmented selections. */
export default function Chip({
  label,
  selected,
  tone = "primary",
  count,
  icon,
  size = "sm",
  subtle = false,
  disabled = false,
  accessibilityRole = "button",
  accessibilityState,
  style,
  textStyle,
  ...pressableProps
}: ChipProps) {
  const { colours } = useTheme();
  const grouped = useInButtonGroup();
  const { handlers, getInteractionStyle } = useControlInteraction();
  const metrics = CONTROL_SIZES[size];
  const toneColour = getToneColour(tone, colours);
  const onTone = getOnColour(toneColour);
  const subtleSelected = selected && subtle;
  const foreground = subtleSelected
    ? toneColour
    : selected
      ? onTone
      : colours.textSecondary;
  const idleBorder = isWeb
    ? mixColour(colours.border, 70, colours.border)
    : colours.border;

  return (
    <Pressable
      {...pressableProps}
      {...handlers}
      disabled={disabled}
      accessibilityRole={accessibilityRole}
      accessibilityState={{
        ...accessibilityState,
        disabled,
        selected: accessibilityRole === "checkbox" ? undefined : selected,
        checked: accessibilityRole === "checkbox" ? selected : undefined,
      }}
      style={({ pressed }) => [
        styles.chip,
        {
          minHeight: metrics.height - (grouped ? 0 : 4),
          paddingHorizontal: metrics.paddingHorizontal,
          gap: metrics.gap,
          backgroundColor: subtleSelected
            ? mixColour(toneColour, 14, "transparent")
            : selected
              ? toneColour
              : "transparent",
          borderColor: selected ? toneColour : idleBorder,
        },
        grouped && groupedControlStyle,
        disabled && { opacity: DISABLED_OPACITY },
        getInteractionStyle({
          pressed,
          disabled,
          tintColour: selected && !subtle ? onTone : toneColour,
          focusColour: colours.primary,
        }),
        style,
      ]}
    >
      {icon ? (
        <Ionicons name={icon} size={metrics.iconSize} color={foreground} />
      ) : null}
      <Text
        numberOfLines={1}
        style={[
          styles.label,
          {
            fontSize: metrics.fontSize,
            color: foreground,
            fontWeight: selected ? "600" : "500",
          },
          textStyle,
        ]}
      >
        {label}
      </Text>
      {count != null ? (
        <Badge
          label={count}
          size="sm"
          variant="subtle"
          colour={selected && !subtle ? onTone : undefined}
          tone="neutral"
          style={styles.count}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: CONTROL_RADIUS,
  },
  label: {
    flexShrink: 1,
  },
  count: {
    alignSelf: "center",
  },
});
