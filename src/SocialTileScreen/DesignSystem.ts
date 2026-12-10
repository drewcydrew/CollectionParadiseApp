import { Platform } from "react-native";

/**
 * GenerateCoverScreen Design System
 * 
 * Centralized design tokens for consistent styling across all components.
 * Defines spacing, typography, colors, and component variants.
 */

// Spacing Scale - Use these values for all margins, padding, and gaps
export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

// Touch Targets - Minimum sizes for interactive elements
export const TOUCH_TARGET = {
  minimum: 44, // WCAG minimum for accessibility
  comfortable: 48,
  small: 36, // Use sparingly, only for dense layouts
} as const;

// Icon Sizes - Standardized icon dimensions
export const ICON_SIZE = {
  small: 16,
  medium: 20,
  large: 24,
  xlarge: 32,
} as const;

// Border Radius - Consistent corner radius values
export const BORDER_RADIUS = {
  small: 4,
  medium: 8,
  large: 12,
  full: 9999, // For circular elements
} as const;

// Typography Scale
export const TYPOGRAPHY = {
  // Section headers
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600' as const,
    lineHeight: 20,
  },
  // Subsection headers
  subsectionTitle: {
    fontSize: 14,
    fontWeight: '600' as const,
    lineHeight: 18,
  },
  // Button text
  buttonLarge: {
    fontSize: 16,
    fontWeight: '600' as const,
    lineHeight: 20,
  },
  buttonMedium: {
    fontSize: 14,
    fontWeight: '600' as const,
    lineHeight: 18,
  },
  buttonSmall: {
    fontSize: 12,
    fontWeight: '600' as const,
    lineHeight: 16,
  },
  // Body text
  bodyLarge: {
    fontSize: 16,
    fontWeight: '400' as const,
    lineHeight: 22,
  },
  bodyMedium: {
    fontSize: 14,
    fontWeight: '400' as const,
    lineHeight: 20,
  },
  bodySmall: {
    fontSize: 12,
    fontWeight: '400' as const,
    lineHeight: 16,
  },
  // Helper/caption text
  caption: {
    fontSize: 11,
    fontWeight: '400' as const,
    lineHeight: 14,
  },
} as const;

// Button Variants - Standardized button styles
export const BUTTON_VARIANTS = {
  primary: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderRadius: BORDER_RADIUS.medium,
    minHeight: TOUCH_TARGET.minimum,
    borderWidth: 0,
  },
  secondary: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderRadius: BORDER_RADIUS.medium,
    minHeight: TOUCH_TARGET.minimum,
    borderWidth: 1,
  },
  compact: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: BORDER_RADIUS.small,
    minHeight: TOUCH_TARGET.small,
    borderWidth: 1,
  },
  iconOnly: {
    padding: SPACING.md,
    borderRadius: BORDER_RADIUS.medium,
    minHeight: TOUCH_TARGET.minimum,
    minWidth: TOUCH_TARGET.minimum,
    borderWidth: 0,
  },
} as const;

// Shadow Styles - Elevation levels
const IS_WEB = Platform.OS === "web";

export const SHADOWS = {
  small: IS_WEB
    ? { boxShadow: "0 1px 2px rgba(0, 0, 0, 0.10)" }
    : {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
        elevation: 2,
      },
  medium: IS_WEB
    ? { boxShadow: "0 2px 4px rgba(0, 0, 0, 0.15)" }
    : {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 4,
        elevation: 4,
      },
  large: IS_WEB
    ? { boxShadow: "0 4px 8px rgba(0, 0, 0, 0.20)" }
    : {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
        elevation: 8,
      },
} as const;

// Layout Constants
export const LAYOUT = {
  sidebarWidth: {
    mobile: 0, // Full-width drawer on mobile
    tablet: 340,
    desktop: 380,
  },
  sidebarMaxWidth: 420,
  sidebarMinWidth: 300,
  drawingToolbarWidth: 380, // Match desktop sidebar width to prevent coordinate shift
  headerHeight: 60,
  portraitTabBarHeight: 52, // Height of bottom tab bar in portrait mode
  portraitPanelHeight: 220, // Fixed height of the bottom control panel in portrait mode
  previewPadding: SPACING.xl,
  sectionSpacing: SPACING.xl,
} as const;

// Animation Durations
export const ANIMATION = {
  fast: 150,
  normal: 250,
  slow: 350,
} as const;

// Opacity Values
export const OPACITY = {
  disabled: 0.4,
  hover: 0.8,
  pressed: 0.6,
  overlay: 0.5,
} as const;

// Z-Index Layers
export const Z_INDEX = {
  base: 0,
  dropdown: 10,
  sticky: 20,
  overlay: 30,
  modal: 40,
  tooltip: 50,
  toast: 60,
} as const;
