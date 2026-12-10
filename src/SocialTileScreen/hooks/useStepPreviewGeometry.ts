import { useWindowDimensions } from "react-native";

const WIDE_BREAKPOINT = 700;
/** Approximate height consumed by WizardChrome header + footer + safe-area */
const CHROME_HEIGHT_ESTIMATE = 120;
const MOBILE_HORIZONTAL_PADDING = 32;
/** Horizontal padding inside the preview column on wide screens */
const WIDE_COL_PADDING = 40;

export interface StepPreviewGeometry {
  isWide: boolean;
  /** Pixel width to pass as containerWidth / width to the preview component */
  previewWidth: number;
  /** Pixel height of the preview panel */
  previewHeight: number;
  /** Width of the preview side-column on wide screens (0 on mobile) */
  previewColWidth: number;
}

/**
 * Computes consistent preview dimensions across all six wizard steps.
 *
 * - Wide (≥700 px): preview fills a 50 % left column, aspect-correct.
 * - Mobile: preview height ≈ 50 % of usable screen height (below chrome),
 *   width constrained to (screen width − horizontal padding).
 *
 * @param aspectRatioValue  width / height  (e.g. 1 for square, 4/3 for landscape)
 * @param overrideIsWide    when provided, overrides the width-based breakpoint check
 */
export function useStepPreviewGeometry(
  aspectRatioValue: number,
  overrideIsWide?: boolean,
): StepPreviewGeometry {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const isWide = overrideIsWide !== undefined ? overrideIsWide : screenWidth >= WIDE_BREAKPOINT;
  const safeRatio = aspectRatioValue > 0 ? aspectRatioValue : 1;

  if (isWide) {
    const previewColWidth = Math.floor(screenWidth * 0.5);
    const availableWidth = previewColWidth - WIDE_COL_PADDING;
    const maxPreviewHeight = Math.floor(screenHeight * 0.75);
    const naturalHeight = Math.floor(availableWidth / safeRatio);
    const previewHeight = Math.min(naturalHeight, maxPreviewHeight);
    // If height was capped, shrink width proportionally to preserve aspect ratio
    const previewWidth =
      previewHeight < naturalHeight
        ? Math.floor(previewHeight * safeRatio)
        : availableWidth;

    return { isWide, previewWidth, previewHeight, previewColWidth };
  } else {
    const usableHeight = Math.max(200, screenHeight - CHROME_HEIGHT_ESTIMATE);
    const targetHeight = Math.floor(usableHeight * 0.5);
    const maxWidth = screenWidth - MOBILE_HORIZONTAL_PADDING;
    const naturalWidth = Math.floor(targetHeight * safeRatio);
    const previewWidth = Math.min(naturalWidth, maxWidth);
    const previewHeight =
      naturalWidth > maxWidth ? Math.floor(maxWidth / safeRatio) : targetHeight;

    return {
      isWide,
      previewWidth,
      previewHeight: Math.floor(previewHeight),
      previewColWidth: 0,
    };
  }
}
