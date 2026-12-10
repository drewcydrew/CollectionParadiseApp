import { useWindowDimensions } from "react-native";

const WIDE_BREAKPOINT = 700;
/** Approximate height consumed by ExportScreen header + ExportControls bar + safe-area */
const CHROME_HEIGHT_ESTIMATE = 180;
const MOBILE_HORIZONTAL_PADDING = 32;
/** Horizontal padding inside the preview column on wide screens */
const WIDE_COL_PADDING = 40;

export interface ExportGeometry {
  isWide: boolean;
  /** Pixel width of the preview area */
  previewWidth: number;
  /** Pixel height of the preview area */
  previewHeight: number;
  /** Width of the preview side-column on wide screens (0 on mobile) */
  previewColWidth: number;
  /** Height available for controls panel on mobile (0 on wide) */
  controlsPanelHeight: number;
}

/**
 * Computes consistent preview and controls dimensions for ExportScreen.
 *
 * - Wide (≥700px): preview fills a 50% left column, controls fill 50% right column.
 * - Mobile (<700px): preview fills 50% of usable height (top), controls fill remaining height (bottom, scrollable).
 *
 * This hook ensures that:
 * 1. Controls and preview adapt to screen orientation (portrait/landscape)
 * 2. Layout is consistent across web and native platforms
 * 3. Breakpoint matches SocialTileScreen for app-wide consistency
 *
 * @returns ExportGeometry with isWide flag and calculated dimensions
 */
export function useExportScreenGeometry(): ExportGeometry {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

  const isWide = screenWidth >= WIDE_BREAKPOINT;
  const safeRatio = 1; // For now, export screens don't have fixed aspect ratios

  if (isWide) {
    // Wide layout: preview on left (50%), controls on right (50%)
    const previewColWidth = Math.floor(screenWidth * 0.5);
    const availableWidth = previewColWidth - WIDE_COL_PADDING;

    // Preview takes up most of the vertical space but leaves room for chrome
    const maxPreviewHeight = Math.floor((screenHeight - CHROME_HEIGHT_ESTIMATE) * 0.85);

    // For export screen, we don't have a fixed aspect ratio, so let preview be reasonably tall
    const previewHeight = maxPreviewHeight;
    const previewWidth = availableWidth;

    return {
      isWide,
      previewWidth,
      previewHeight,
      previewColWidth,
      controlsPanelHeight: 0, // Not used in wide mode
    };
  } else {
    // Mobile layout: preview on top (~50% height), controls below (scrollable)
    const usableHeight = Math.max(200, screenHeight - CHROME_HEIGHT_ESTIMATE);

    // Split usable height: preview gets ~50%, controls get ~50%
    const previewHeight = Math.floor(usableHeight * 0.5);
    const controlsPanelHeight = usableHeight - previewHeight;

    // Preview takes full width minus padding
    const maxWidth = screenWidth - MOBILE_HORIZONTAL_PADDING;
    const previewWidth = maxWidth;

    return {
      isWide,
      previewWidth,
      previewHeight,
      previewColWidth: 0, // Not used in mobile mode
      controlsPanelHeight,
    };
  }
}
