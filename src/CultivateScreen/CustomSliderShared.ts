/**
 * CustomSliderShared.ts
 *
 * Shared types, pure helper functions, and base style definitions used by
 * both the native (CustomSilder.tsx) and web (CustomSilder.web.tsx) variants
 * of the RangeSlider component.
 *
 * Nothing here imports React or any platform-specific module so it is safe
 * to import from either variant without side effects.
 */

import { lightColours } from "../styles/colours";

// ─── Props interface ─────────────────────────────────────────────────────────

export interface RangeSliderProps {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  onLiveValueChange?: (value: string) => void;
  placeholder: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  /** Overrides how slider values are shown (e.g. as calendar dates). When set, `unit` is not appended. */
  formatValue?: (value: number) => string;
  loading?: boolean;
  loadingText?: string;
  narrativeMode?: boolean;
  showBackground?: boolean;
  distributionData?: number[] | [number, number][];
  maxValue?: string;
  onMaxValueChange?: (value: string) => void;
  showMaxSlider?: boolean;
  onScrollDisable?: () => void;
  onScrollEnable?: () => void;
  selectedBarColour?: string;
  highlightMinValue?: number;
  highlightColour?: string;
  allowanceMinValue?: number;
  allowanceColour?: string;
  allowanceLabel?: string;
  hideLabel?: boolean;
  showPercentageMarkers?: boolean;
  snapToPercentages?: boolean;
  percentageSnapThreshold?: number;
  /** Shorter chart for dense layouts; other screens keep the default size. */
  compact?: boolean;
}

// ─── CDF helpers ─────────────────────────────────────────────────────────────

export interface CdfData {
  sorted: [number, number][];
  total: number;
}

/** Build a sorted frequency map + total from distributionData. */
export function buildCdfData(
  distributionData: number[] | [number, number][],
  min: number,
  max: number,
): CdfData {
  if (!distributionData.length) return { sorted: [], total: 0 };
  const is2D = Array.isArray(distributionData[0]);
  const freqMap = new Map<number, number>();
  if (is2D) {
    (distributionData as [number, number][]).forEach(([v, c]) => {
      freqMap.set(v, (freqMap.get(v) ?? 0) + c);
    });
  } else {
    const arr = distributionData as number[];
    arr.forEach((count, idx) => {
      if (count > 0) {
        const v =
          arr.length > 1
            ? min + Math.round((idx / (arr.length - 1)) * (max - min))
            : min;
        freqMap.set(v, (freqMap.get(v) ?? 0) + count);
      }
    });
  }
  const sorted = Array.from(freqMap.entries()).sort(([a], [b]) => a - b);
  const total = sorted.reduce((s, [, c]) => s + c, 0);
  return { sorted, total };
}

/** Numeric values at the 25th, 50th, 75th percentile of the distribution. */
export function getPercentileSnapValues(cdfData: CdfData): number[] {
  if (cdfData.total === 0) return [];
  const pcts = [25, 50, 75];
  const results: number[] = [];
  let cumulative = 0;
  let pctIdx = 0;
  for (const [val, count] of cdfData.sorted) {
    cumulative += count;
    while (
      pctIdx < pcts.length &&
      cumulative >= (pcts[pctIdx] / 100) * cdfData.total
    ) {
      results.push(val);
      pctIdx++;
    }
    if (pctIdx >= pcts.length) break;
  }
  return results;
}

/** What % of data items fall at or below val (CDF). Falls back to linear % when no data. */
export function getCdfPercentage(
  val: number,
  cdfData: CdfData,
  min: number,
  max: number,
): number {
  if (cdfData.total === 0) {
    return max === min ? 0 : Math.round(((val - min) / (max - min)) * 100);
  }
  let cumulative = 0;
  for (const [v, c] of cdfData.sorted) {
    if (v <= val) cumulative += c;
    else break;
  }
  return Math.round((cumulative / cdfData.total) * 100);
}

/** Convert a 0-100 slider position to a value, snapping to percentile landmarks when nearby. */
export function snapValueFromPosition(
  position: number,
  min: number,
  max: number,
  step: number,
  snapEnabled: boolean,
  snapThresholdPct: number,
  snapValues: number[],
): number {
  const percentage = Math.max(0, Math.min(100, position));
  const rawValue = min + (percentage / 100) * (max - min);
  if (snapEnabled && snapValues.length > 0) {
    const snapThresholdValue = (snapThresholdPct / 100) * (max - min);
    for (const snapVal of snapValues) {
      if (Math.abs(rawValue - snapVal) <= snapThresholdValue) {
        return Math.round(snapVal / step) * step;
      }
    }
  }
  return Math.round(rawValue / step) * step;
}

// ─── Distribution helpers ─────────────────────────────────────────────────────

/** Sum items in distributionData whose value falls in [minVal, maxVal]. */
export function getRangeResultsCount(
  minVal: number,
  maxVal: number,
  distributionData: number[] | [number, number][],
  min: number,
  max: number,
): number {
  if (!distributionData || distributionData.length === 0) return 0;
  const is2DArray = Array.isArray(distributionData[0]);
  if (is2DArray) {
    return (distributionData as [number, number][])
      .filter(([v]) => v >= minVal && v <= maxVal)
      .reduce((sum, [, count]) => sum + count, 0);
  }
  const typedData = distributionData as number[];
  const normalizedMin = (minVal - min) / (max - min);
  const normalizedMax = (maxVal - min) / (max - min);
  const startIndex = Math.max(0, Math.floor(normalizedMin * typedData.length));
  const endIndex = Math.min(
    typedData.length - 1,
    Math.floor(normalizedMax * typedData.length),
  );
  let sum = 0;
  for (let i = startIndex; i <= endIndex; i++) sum += typedData[i] || 0;
  return sum;
}

/**
 * Lowest value whose right-hand tail (values at or above it) holds no more than
 * the allowed share of totalCount. Returns null when nothing fits.
 */
export function getThresholdMinValue(
  distributionData: [number, number][],
  totalCount: number,
  targetPercent: number | null,
): number | null {
  if (targetPercent === null || targetPercent <= 0 || totalCount <= 0) return null;
  const allowed = Math.round((totalCount * targetPercent) / 100);
  if (allowed <= 0) return null;
  const freqMap = new Map<number, number>();
  distributionData.forEach(([value, count]) => {
    freqMap.set(value, (freqMap.get(value) ?? 0) + count);
  });
  const descending = Array.from(freqMap.entries()).sort(([a], [b]) => b - a);
  let tail = 0;
  let threshold: number | null = null;
  for (const [value, count] of descending) {
    if (tail + count > allowed) break;
    tail += count;
    threshold = value;
  }
  return threshold;
}

/** Normalise distributionData to the { value, count } format expected by SliderBackground. */
export function formatDistributionData(
  distributionData: number[] | [number, number][],
): { value: number; count: number }[] {
  if (!distributionData.length) return [];
  const is2DArray = Array.isArray(distributionData[0]);
  if (is2DArray) {
    return (distributionData as [number, number][]).map(([value, count]) => ({
      value,
      count,
    }));
  }
  return (distributionData as number[])
    .map((count, index) => ({ value: index, count }))
    .filter((item) => item.count > 0);
}

/** Returns the maximum count value for y-axis labelling, or null when there is no data. */
export function getYAxisMax(
  distributionData: number[] | [number, number][],
): number | null {
  if (!distributionData.length) return null;
  const is2DArray = Array.isArray(distributionData[0]);
  let maxCount = 0;
  if (is2DArray) {
    maxCount = Math.max(...(distributionData as [number, number][]).map(([, c]) => c));
  } else {
    maxCount = Math.max(...(distributionData as number[]));
  }
  return maxCount === 0 ? null : maxCount;
}

// ─── Shared raw style definitions ────────────────────────────────────────────
// Returned as a plain object so each variant can spread these into its own
// StyleSheet.create() call alongside platform-specific overrides.

export const sharedSliderStyleDefs = (colours: typeof lightColours) =>
  ({
    inputGroup: {
      marginBottom: 16,
    },
    inputLabel: {
      fontSize: 14,
      fontWeight: "600" as const,
      marginBottom: 8,
      color: colours.text,
    },
    sliderContainer: {
      marginTop: 10,
      position: "relative" as const,
      height: 160,
      width: "100%" as const,
      paddingLeft: 40,
    },
    yAxisLabels: {
      position: "absolute" as const,
      left: 0,
      top: 0,
      height: 160,
      width: 35,
      justifyContent: "flex-start" as const,
      alignItems: "flex-end" as const,
      paddingRight: 5,
      zIndex: 1,
      pointerEvents: "none" as const,
    },
    yAxisLabel: {
      fontSize: 10,
      color: colours.text,
      opacity: 0.7,
    },
    backgroundContainer: {
      position: "absolute" as const,
      top: 0,
      left: 40,
      right: 0,
      height: 160,
      zIndex: 0,
      pointerEvents: "none" as const,
    },
    sliderTrack: {
      height: 40,
      width: "100%" as const,
      justifyContent: "center" as const,
      position: "relative" as const,
    },
    trackBackground: {
      height: 4,
      backgroundColor: colours.border,
      opacity: 0.5,
      borderRadius: 2,
    },
    activeTrack: {
      position: "absolute" as const,
      height: 4,
      backgroundColor: colours.primary,
      borderRadius: 2,
      top: 18,
    },
    thumb: {
      width: 20,
      height: 20,
      borderRadius: 10,
      backgroundColor: colours.primary,
      borderWidth: 2,
      borderColor: colours.background,
      alignSelf: "center" as const,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 3,
      elevation: 3,
    },
    minThumb: {},
    maxThumb: {
      opacity: 0.9,
    },
    magnifyBubble: {
      position: "absolute" as const,
      bottom: 80,
      backgroundColor: colours.background,
      borderColor: colours.border,
      borderWidth: 2,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 16,
      zIndex: 4,
      elevation: 5,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 3,
      minWidth: 120,
      maxWidth: 200,
    },
    maxMagnifyBubble: {
      bottom: 93,
    },
    magnifyText: {
      color: colours.text,
      fontWeight: "bold" as const,
      fontSize: 14,
      textAlign: "center" as const,
    },
    magnifySubText: {
      color: colours.primary,
      fontWeight: "700" as const,
      fontSize: 12,
      textAlign: "center" as const,
      marginTop: 2,
    },
    magnifyCountText: {
      color: colours.idleText,
      fontWeight: "400" as const,
      fontSize: 11,
      textAlign: "center" as const,
      marginTop: 1,
    },
    sliderLabels: {
      flexDirection: "row" as const,
      justifyContent: "space-between" as const,
      paddingHorizontal: 5,
      marginTop: -60,
      marginLeft: 40,
    },
    sliderLabel: {
      fontSize: 12,
      color: colours.text,
      opacity: 0.8,
    },
  } as const);
