import React from "react";
import { StyleSheet, View, Text } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import { getSliderProfile } from "./sliderLayout";

interface DataPoint {
  value: number;
  count?: number; // Optional count for the new format
}

interface SliderBackgroundProps {
  dataPoints: DataPoint[];
  horizontalPadding?: number;
  minValue?: number;
  maxValue?: number;
  showRangeMarkers?: boolean;
  selectedMinValue?: number;
  selectedMaxValue?: number;
  selectedBarColour?: string; // Override brand colour for selected bars
  highlightMinValue?: number; // Bars at or above this value use highlightColour
  highlightColour?: string;
  allowanceMinValue?: number; // Shades a band from this value to the right edge
  allowanceColour?: string;
  allowanceLabel?: string;
  showPercentageMarkers?: boolean; // Show dotted vertical lines at snap percentages
  percentageSnapPoints?: number[]; // Which percentage positions to mark, default [25, 50, 75]
  compact?: boolean; // Shorter chart for dense layouts
}

const SliderBackground: React.FC<SliderBackgroundProps> = ({
  dataPoints,
  horizontalPadding = 12,
  minValue,
  maxValue,
  showRangeMarkers = true,
  selectedMinValue,
  selectedMaxValue,
  selectedBarColour,
  highlightMinValue,
  highlightColour,
  allowanceMinValue,
  allowanceColour,
  allowanceLabel,
  showPercentageMarkers = true,
  percentageSnapPoints = [25, 50, 75],
  compact = false,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const profile = getSliderProfile(compact);
  const resolvedBarColour = selectedBarColour ?? colours.primary;

  const getSafePositionPercent = (
    value: number,
    rangeMin: number,
    rangeMax: number,
  ): number => {
    if (!isFinite(rangeMin) || !isFinite(rangeMax)) return 50;
    if (rangeMax === rangeMin) return 50;
    return ((value - rangeMin) / (rangeMax - rangeMin)) * 100;
  };

  const createPathData = (
    dataPoints: DataPoint[],
    includeValue: (value: number) => boolean,
  ) => {
    if (dataPoints.length === 0) return "";

    // Create frequency map from data points
    const frequencyMap = new Map<number, number>();
    dataPoints.forEach((point) => {
      if (point.count !== undefined) {
        frequencyMap.set(
          point.value,
          (frequencyMap.get(point.value) || 0) + point.count,
        );
      } else {
        frequencyMap.set(point.value, (frequencyMap.get(point.value) || 0) + 1);
      }
    });

    const sortedPoints = Array.from(frequencyMap.entries()).sort(
      ([a], [b]) => a - b,
    );

    // FIX: Use consistent min/max values - prioritize props over data-derived values
    const effectiveMinValue =
      minValue !== undefined
        ? minValue
        : Math.min(...dataPoints.map((p) => p.value));
    const effectiveMaxValue =
      maxValue !== undefined
        ? maxValue
        : Math.max(...dataPoints.map((p) => p.value));

    if (effectiveMaxValue < effectiveMinValue) {
      return "";
    }

    const maxCount = Math.max(...Array.from(frequencyMap.values()));
    if (maxCount === 0) return "";

    const pathCommands: string[] = [];

    // Filter points based on selection if needed
    const pointsToRender = sortedPoints.filter(([value]) => includeValue(value));

    // Create bars for each data point
    pointsToRender.forEach(([value, count]) => {
      // FIX: Ensure positioning calculation matches slider exactly
      const xPosition = getSafePositionPercent(
        value,
        effectiveMinValue,
        effectiveMaxValue,
      );

      const barHeight = (count / maxCount) * profile.barMax;
      const barTop = profile.baseline - barHeight;

      // FIX: Adjust bar width calculation for better alignment with filtered data
      const totalRange = effectiveMaxValue - effectiveMinValue;
      const dataRange =
        Math.max(...sortedPoints.map(([v]) => v)) -
        Math.min(...sortedPoints.map(([v]) => v));

      // Use a more conservative bar width when data is sparse/filtered
      const baseBarWidth =
        totalRange === 0 ? 6 : Math.min(8, (100 / totalRange) * 0.6);
      const adjustedBarWidth =
        sortedPoints.length < 10 ? Math.min(baseBarWidth, 4) : baseBarWidth;

      const leftEdge = Math.max(0, xPosition - adjustedBarWidth / 2);
      const rightEdge = Math.min(100, xPosition + adjustedBarWidth / 2);

      pathCommands.push(`M ${leftEdge} ${profile.baseline}`);

      pathCommands.push(`L ${leftEdge} ${barTop}`);
      pathCommands.push(`L ${rightEdge} ${barTop}`);
      pathCommands.push(`L ${rightEdge} ${profile.baseline}`);
      pathCommands.push(`Z`);
    });

    return pathCommands.join(" ");
  };

  const hasSelectedRange =
    selectedMinValue !== undefined && selectedMaxValue !== undefined;
  const isInSelectedRange = (value: number) =>
    hasSelectedRange && value >= selectedMinValue && value <= selectedMaxValue;
  const isInHighlight = (value: number) =>
    highlightMinValue !== undefined && value >= highlightMinValue;

  const unselectedPathData = createPathData(
    dataPoints,
    (value) => !isInHighlight(value) && !isInSelectedRange(value),
  );
  const selectedPathData = createPathData(
    dataPoints,
    (value) => isInSelectedRange(value) && !isInHighlight(value),
  );
  const highlightPathData = createPathData(dataPoints, isInHighlight);

  // Generate range markers based on the data
  const generateRangeMarkers = () => {
    if (!dataPoints.length || !showRangeMarkers) return [];

    // FIX: Use consistent min/max values that match the slider
    const effectiveMinValue =
      minValue !== undefined
        ? minValue
        : Math.min(...dataPoints.map((p) => p.value));
    const effectiveMaxValue =
      maxValue !== undefined
        ? maxValue
        : Math.max(...dataPoints.map((p) => p.value));

    // FIX: Add validation to prevent invalid ranges
    if (!isFinite(effectiveMaxValue) || !isFinite(effectiveMinValue)) {
      return [];
    }

    // Determine the markers we want to show
    const range = effectiveMaxValue - effectiveMinValue;

    // Create different marker patterns depending on the range size
    let markers: number[] = [];

    if (range === 0) {
      // Handle edge case where min equals max
      return [effectiveMinValue];
    } else if (range < 0) {
      return [];
    } else if (range <= 10) {
      // For small ranges, show every value
      for (let i = effectiveMinValue; i <= effectiveMaxValue; i++) {
        markers.push(i);
      }
    } else if (range <= 20) {
      // For medium ranges, show every second value
      for (let i = effectiveMinValue; i <= effectiveMaxValue; i += 2) {
        markers.push(i);
      }
    } else if (range <= 100) {
      // For larger ranges, try to pick ~5 evenly spaced markers
      const step = Math.ceil(range / 5);
      for (let i = effectiveMinValue; i <= effectiveMaxValue; i += step) {
        markers.push(i);
      }
    } else {
      // For very large ranges, use nice round numbers
      const magnitude = 10 ** Math.floor(Math.log10(range / 5));
      const step = Math.ceil(range / 5 / magnitude) * magnitude;

      for (
        let i = Math.ceil(effectiveMinValue / step) * step;
        i <= effectiveMaxValue;
        i += step
      ) {
        markers.push(i);
      }
    }

    // Always show min and max values
    if (!markers.includes(effectiveMinValue))
      markers.unshift(effectiveMinValue);
    if (!markers.includes(effectiveMaxValue)) markers.push(effectiveMaxValue);

    // FIX: Limit the number of markers to prevent overcrowding
    if (markers.length > 8) {
      // Keep first, last, and evenly distribute the middle ones
      const step = Math.ceil((markers.length - 2) / 6);
      const limitedMarkers = [markers[0]];

      for (let i = step; i < markers.length - 1; i += step) {
        limitedMarkers.push(markers[i]);
      }

      limitedMarkers.push(markers[markers.length - 1]);
      markers = limitedMarkers;
    }

    return markers;
  };

  const rangeMarkers = generateRangeMarkers();

  // Compute dotted band rectangles from the actual data distribution CDF
  const computePercentileBands = (): {
    label: string;
    x1: number;
    x2: number;
    bandIndex: number;
  }[] => {
    if (!dataPoints.length || !showPercentageMarkers) return [];

    const effectiveMin =
      minValue !== undefined
        ? minValue
        : Math.min(...dataPoints.map((p) => p.value));
    const effectiveMax =
      maxValue !== undefined
        ? maxValue
        : Math.max(...dataPoints.map((p) => p.value));
    if (effectiveMax < effectiveMin) return [];

    const freqMap = new Map<number, number>();
    dataPoints.forEach((pt) => {
      freqMap.set(pt.value, (freqMap.get(pt.value) ?? 0) + (pt.count ?? 1));
    });
    const sorted = Array.from(freqMap.entries()).sort(([a], [b]) => a - b);
    const total = sorted.reduce((s, [, c]) => s + c, 0);
    if (total === 0) return [];

    const snapPcts = (percentageSnapPoints ?? [25, 50, 75])
      .slice()
      .sort((a, b) => a - b);

    // Find the x-position (0–100 in SVG coords) where each percentile boundary falls
    const xPositions: number[] = [];
    let cumulative = 0;
    let pctIdx = 0;
    for (const [val, count] of sorted) {
      cumulative += count;
      while (
        pctIdx < snapPcts.length &&
        cumulative >= (snapPcts[pctIdx] / 100) * total
      ) {
        const xPos = getSafePositionPercent(val, effectiveMin, effectiveMax);
        xPositions.push(Math.max(0, Math.min(100, xPos)));
        pctIdx++;
      }
      if (pctIdx >= snapPcts.length) break;
    }

    // Build bands between each boundary; boundaries start at 0 and end at 100
    const boundaries = [0, ...xPositions, 100];
    const prevPcts = [0, ...snapPcts];
    const nextPcts = [...snapPcts, 100];
    return boundaries.slice(0, -1).map((x1, i) => ({
      label: `${prevPcts[i]}–${nextPcts[i]}%`,
      x1,
      x2: boundaries[i + 1],
      bandIndex: i,
    }));
  };

  const percentileBands = computePercentileBands();

  const allowanceLeftPercent = (() => {
    if (allowanceMinValue === undefined) return null;
    const rangeMin = minValue ?? Math.min(...dataPoints.map((p) => p.value));
    const rangeMax = maxValue ?? Math.max(...dataPoints.map((p) => p.value));
    if (!isFinite(rangeMin) || !isFinite(rangeMax) || rangeMax <= rangeMin) return null;
    // Back off half a unit so the band starts at the left edge of the first bar
    const percent = getSafePositionPercent(allowanceMinValue - 0.5, rangeMin, rangeMax);
    return Math.max(0, Math.min(100, percent));
  })();
  const resolvedAllowanceColour = allowanceColour ?? colours.primary;

  return (
    <View
      style={[
        themedStyles.resultsShape,
        // FIX: Remove horizontal padding offset to align with slider track
        { left: 0, right: 0 },
        compact && { height: profile.height },
      ]}
    >
      {allowanceLeftPercent !== null && (
        <>
          <View
            style={[
              themedStyles.allowanceBand,
              {
                left: `${allowanceLeftPercent}%`,
                right: 0,
                borderColor: resolvedAllowanceColour,
              },
              compact && { top: profile.bandTop, height: profile.bandHeight },
              { pointerEvents: "none" },
            ]}
          >
            <View style={[themedStyles.allowanceFill, { backgroundColor: resolvedAllowanceColour }]} />
          </View>
          {allowanceLabel !== undefined && allowanceLabel !== "" && (
            <View style={[themedStyles.allowanceLabelContainer, { pointerEvents: "none" }]}>
              <Text
                style={[themedStyles.allowanceLabel, { color: resolvedAllowanceColour }]}
                numberOfLines={1}
              >
                {allowanceLabel}
              </Text>
            </View>
          )}
        </>
      )}
      <Svg
        height={String(profile.height)}
        width="100%"
        viewBox={`0 0 100 ${profile.height}`}
        preserveAspectRatio="none"
      >
        {/* Render unselected bars with better contrast */}
        <Path
          d={unselectedPathData}
          stroke="none"
          fill={colours.border}
          fillOpacity={0.4}
          vectorEffect="non-scaling-stroke"
        />
        {/* Render selected bars with brand primary colour */}
        <Path
          d={selectedPathData}
          stroke="none"
          fill={resolvedBarColour}
          fillOpacity={0.7}
          vectorEffect="non-scaling-stroke"
        />
        {/* Render threshold bars (at or above highlightMinValue) in a distinct colour */}
        {highlightPathData !== "" && (
          <Path
            d={highlightPathData}
            stroke="none"
            fill={highlightColour ?? colours.warning}
            fillOpacity={0.9}
            vectorEffect="non-scaling-stroke"
          />
        )}
        {/* Dotted rectangles marking each percentile band of the distribution */}
        {showPercentageMarkers &&
          percentileBands.map(({ x1, x2, bandIndex }) => (
            <Rect
              key={`pct-band-${bandIndex}`}
              x={`${x1}`}
              y={String(profile.bandTop)}
              width={`${Math.max(0, x2 - x1)}`}
              height={String(profile.bandHeight)}
              fill="none"
              stroke={resolvedBarColour}
              strokeOpacity={0.35}
              strokeWidth="0.7"
              strokeDasharray="2 2"
              vectorEffect="non-scaling-stroke"
            />
          ))}
      </Svg>

      {/* Range markers */}
      {showRangeMarkers &&
        rangeMarkers.map((value) => {
          // FIX: Use consistent min/max values for marker positioning
          const effectiveMin = minValue !== undefined ? minValue : 0;
          const effectiveMax = maxValue !== undefined ? maxValue : 1;
          const range = effectiveMax - effectiveMin;

          if (range < 0) return null;

          const position = getSafePositionPercent(
            value,
            effectiveMin,
            effectiveMax,
          );

          // Only render markers that are within reasonable bounds
          if (position < 0 || position > 100) return null;

          return (
            <View
              key={`marker-${value}`}
              style={[
                themedStyles.markerContainer,
                { left: `${Math.max(0, Math.min(100, position))}%` },
                compact && { bottom: profile.markerBottom },
              ]}
            >
              <View style={themedStyles.markerLine} />
              <Text style={themedStyles.markerText}>{Math.round(value)}</Text>
            </View>
          );
        })}

      {/* Band labels centred within each percentile range, outside SVG to avoid squash */}
      {showPercentageMarkers &&
        percentileBands.map(({ label, x1, x2, bandIndex }) => (
          <View
            key={`pct-label-${bandIndex}`}
            style={[
              themedStyles.percentageMarkerContainer,
              { left: `${(x1 + x2) / 2}%` },
              { pointerEvents: "none" },
            ]}
          >
            <Text
              style={[
                themedStyles.percentageMarkerLabel,
                { color: resolvedBarColour },
              ]}
            >
              {label}
            </Text>
          </View>
        ))}
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    resultsShape: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      height: 160,
      zIndex: 1,
    },
    allowanceBand: {
      position: "absolute",
      top: 4,
      height: 77,
      borderWidth: 1,
      borderStyle: "dashed",
      borderRadius: 2,
      overflow: "hidden",
    },
    allowanceFill: {
      ...StyleSheet.absoluteFillObject,
      opacity: 0.14,
    },
    allowanceLabelContainer: {
      position: "absolute",
      top: 6,
      right: 4,
      zIndex: 4,
    },
    allowanceLabel: {
      fontSize: 10,
      fontWeight: "700",
    },
    markerContainer: {
      position: "absolute",
      bottom: 20,
      transform: [{ translateX: -1 }],
      alignItems: "center",
      zIndex: 2,
    },
    markerLine: {
      width: 1,
      height: 8,
      backgroundColor: colours.text,
      opacity: 0.6,
    },
    markerText: {
      fontSize: 10,
      color: colours.text,
      marginTop: 2,
      opacity: 0.8,
    },
    percentageMarkerContainer: {
      position: "absolute",
      top: 2,
      transform: [{ translateX: -20 }],
      alignItems: "center",
      zIndex: 4,
    },
    percentageMarkerLabel: {
      fontSize: 9,
      fontWeight: "700",
      opacity: 0.85,
    },
  });

export default SliderBackground;
