import { useState } from "react";
import { Platform, processColor } from "react-native";
import type { ViewStyle } from "react-native";

export const isWeb = Platform.OS === "web";

export type ControlSize = "sm" | "md" | "lg";

export const CONTROL_RADIUS = 8;
export const DISABLED_OPACITY = 0.5;
export const NATIVE_PRESSED_OPACITY = 0.75;

export const CONTROL_SIZES: Record<
  ControlSize,
  {
    height: number;
    paddingHorizontal: number;
    fontSize: number;
    iconSize: number;
    gap: number;
  }
> = {
  sm: { height: 32, paddingHorizontal: 10, fontSize: 12, iconSize: 14, gap: 4 },
  md: { height: 40, paddingHorizontal: 14, fontSize: 14, iconSize: 16, gap: 6 },
  lg: { height: 48, paddingHorizontal: 16, fontSize: 15, iconSize: 18, gap: 8 },
};

export type WebStyle = Omit<ViewStyle, "cursor"> & {
  cursor?: string;
  outlineStyle?: string;
  outlineWidth?: number;
  outlineOffset?: number;
  outlineColor?: string;
  boxShadow?: string;
  transitionProperty?: string;
  transitionDuration?: string;
  transitionTimingFunction?: string;
};

const parseColour = (colour: string) => {
  const processed = processColor(colour);
  if (typeof processed !== "number") return null;
  return {
    red: (processed >>> 16) & 255,
    green: (processed >>> 8) & 255,
    blue: processed & 255,
    alpha: ((processed >>> 24) & 255) / 255,
  };
};

/** Returns `colour` at `percentage`% of its opacity, or `fallback` if unparseable. */
export const mixColour = (
  colour: string,
  percentage: number,
  fallback = "transparent",
) => {
  const parsed = parseColour(colour);
  if (!parsed) return fallback;
  const { red, green, blue, alpha } = parsed;
  return `rgba(${red}, ${green}, ${blue}, ${(alpha * percentage) / 100})`;
};

const channelLuminance = (channel: number) => {
  const value = channel / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

const LIGHT_ON_COLOUR = "#FFFFFF";
const DARK_ON_COLOUR = "#111111";

/** Picks a readable foreground (light or dark) for text/icons drawn on `background`. */
export const getOnColour = (background: string) => {
  const parsed = parseColour(background);
  if (!parsed) return LIGHT_ON_COLOUR;
  const luminance =
    0.2126 * channelLuminance(parsed.red) +
    0.7152 * channelLuminance(parsed.green) +
    0.0722 * channelLuminance(parsed.blue);
  const contrastWithLight = 1.05 / (luminance + 0.05);
  const contrastWithDark = (luminance + 0.05) / 0.05;
  return contrastWithLight >= contrastWithDark
    ? LIGHT_ON_COLOUR
    : DARK_ON_COLOUR;
};

/**
 * Hover / pressed / keyboard-focus state for pressable controls, mirroring
 * Panel's web interaction treatment. Native relies on pressed opacity instead.
 */
export const useControlInteraction = () => {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);

  const handlers = isWeb
    ? {
        onHoverIn: () => setHovered(true),
        onHoverOut: () => setHovered(false),
        onPointerDown: () => setFocused(false),
        onFocus: (event: { currentTarget: unknown }) => {
          const target = event.currentTarget as HTMLElement;
          setFocused(
            typeof target?.matches === "function" &&
              target.matches(":focus-visible"),
          );
        },
        onBlur: () => setFocused(false),
      }
    : {};

  const getInteractionStyle = ({
    pressed,
    disabled,
    tintColour,
    focusColour,
  }: {
    pressed: boolean;
    disabled: boolean;
    tintColour: string;
    focusColour: string;
  }): ViewStyle | undefined => {
    if (!isWeb) {
      return pressed && !disabled
        ? { opacity: NATIVE_PRESSED_OPACITY }
        : undefined;
    }
    const tint = disabled
      ? "transparent"
      : pressed
        ? mixColour(tintColour, 16)
        : hovered
          ? mixColour(tintColour, 8)
          : "transparent";
    const webStyle: WebStyle = {
      cursor: disabled ? "not-allowed" : "pointer",
      boxShadow: `inset 0 0 0 100vmax ${tint}`,
      outlineStyle: "solid",
      outlineWidth: focused ? 2 : 0,
      outlineOffset: 2,
      outlineColor: focusColour,
      transitionProperty: "box-shadow, opacity",
      transitionDuration: "120ms",
      transitionTimingFunction: "ease-out",
    };
    return webStyle as ViewStyle;
  };

  return { handlers, getInteractionStyle };
};
