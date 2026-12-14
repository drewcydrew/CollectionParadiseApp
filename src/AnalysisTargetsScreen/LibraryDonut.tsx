import React, { useMemo, useState } from "react";
import { Platform, Text, View } from "react-native";
import Svg, { Line, Path } from "react-native-svg";
import type { lightColours } from "../styles/colours";
import type { SummaryChartType } from "./targetsSharedData";
import {
  HEALTHY_GAUGE_COLOUR,
  LABELS,
  METRIC_COLOUR_KEYS,
} from "./TargetsSummaryGaugeCards";
import type { GaugeStyles } from "./TargetsSummaryGaugeCards";
import {
  HEALTHY_SLICE_KEY,
  RING_WIDTH,
  UNATTRIBUTED_SLICE_KEY,
  buildLibraryRing,
  buildRingSlices,
  buildTargetTick,
} from "./libraryGaugeGeometry";

export type DonutSegment = { metric: SummaryChartType; count: number };

type Props = {
  size: number;
  /** Animated healthy share (0-100), or null when the library has no data. */
  healthyPercent: number | null;
  /** Animated attribute counts, in display order. */
  segments: DonutSegment[];
  /** Final attribute counts used for hover and accessibility text. */
  labelSegments: DonutSegment[];
  totalItems: number;
  targetPercent: number | null;
  rateText: string;
  textScale: number;
  colours: typeof lightColours;
  themed: GaugeStyles;
};

/** The centre label has to stay inside the ring, so it only follows the system text size this far. */
const MAX_CENTRE_FONT_SCALE = 1.2;

const segmentLabel = (segment: DonutSegment, totalItems: number) =>
  `${segment.count.toLocaleString()} ${LABELS[segment.metric]} items (${totalItems > 0
    ? `${(segment.count * 100 / totalItems).toFixed(1)}% of library`
    : "rate unavailable"})`;

const LibraryDonut: React.FC<Props> = ({
  size,
  healthyPercent,
  segments,
  labelSegments,
  totalItems,
  targetPercent,
  rateText,
  textScale,
  colours,
  themed,
}) => {
  const [hoveredMetric, setHoveredMetric] = useState<SummaryChartType | null>(null);
  const slices = useMemo(() => healthyPercent === null
    ? buildRingSlices([{ key: UNATTRIBUTED_SLICE_KEY, weight: 1 }])
    : buildLibraryRing(1 - healthyPercent / 100, segments),
  [healthyPercent, segments]);
  const tick = buildTargetTick(targetPercent);
  const labelled = new Map(labelSegments.map((segment) => [segment.metric, segment]));
  const tooltipSegment = Platform.OS === "web" && hoveredMetric !== null
    ? labelled.get(hoveredMetric)
    : undefined;
  const rateFontSize = Math.max(10, Math.min(44, size * 0.17));

  return (
    <View
      style={[themed.gauge, { width: size, height: size, marginVertical: 0 }]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        {slices.map((slice) => {
          const metric = slice.key as SummaryChartType;
          const isAttribute = slice.key !== HEALTHY_SLICE_KEY && slice.key !== UNATTRIBUTED_SLICE_KEY;
          const stroke = slice.key === HEALTHY_SLICE_KEY
            ? HEALTHY_GAUGE_COLOUR
            : isAttribute ? colours[METRIC_COLOUR_KEYS[metric]] : colours.border;
          if (!isAttribute) {
            return (
              <Path
                key={slice.key}
                testID={slice.key === HEALTHY_SLICE_KEY ? "library-gauge-healthy" : undefined}
                d={slice.path}
                fill="none"
                stroke={stroke}
                strokeWidth={RING_WIDTH}
              />
            );
          }
          const testID = `library-gauge-segment-${metric}`;
          const labelSegment = labelled.get(metric);
          const accessibilityLabel = labelSegment ? segmentLabel(labelSegment, totalItems) : undefined;
          if (Platform.OS === "web") {
            return React.createElement("path", {
              key: slice.key,
              d: slice.path,
              fill: "none",
              stroke,
              strokeWidth: RING_WIDTH,
              pointerEvents: "stroke",
              "data-testid": testID,
              "aria-label": accessibilityLabel,
              style: { cursor: "pointer" },
              onMouseEnter: () => setHoveredMetric(metric),
              onMouseLeave: () => setHoveredMetric(null),
            });
          }
          return (
            <Path
              key={slice.key}
              testID={testID}
              accessibilityLabel={accessibilityLabel}
              d={slice.path}
              fill="none"
              stroke={stroke}
              strokeWidth={RING_WIDTH}
            />
          );
        })}
        {tick !== null && (
          <Line
            testID="library-gauge-target-tick"
            x1={tick.x1}
            y1={tick.y1}
            x2={tick.x2}
            y2={tick.y2}
            stroke={colours.text}
            strokeWidth={2}
          />
        )}
      </Svg>
      <View pointerEvents="none" style={themed.gaugeValue}>
        <Text
          testID="library-gauge-rate"
          numberOfLines={1}
          maxFontSizeMultiplier={MAX_CENTRE_FONT_SCALE}
          style={[themed.value, { fontSize: rateFontSize }]}
        >
          {rateText}
        </Text>
        <Text
          maxFontSizeMultiplier={MAX_CENTRE_FONT_SCALE}
          style={[themed.libraryGaugeCaption, { fontSize: Math.max(8, rateFontSize * 0.5) }]}
        >
          unhealthy
        </Text>
      </View>
      {tooltipSegment && totalItems > 0 && (
        <View
          pointerEvents="none"
          style={[themed.librarySegmentTooltip, {
            top: size / 2 - 14 * textScale,
            left: -12 * textScale,
            right: -12 * textScale,
            paddingHorizontal: 8 * textScale,
            paddingVertical: 5 * textScale,
          }]}
        >
          <Text style={[themed.segmentTooltipText, { fontSize: 12 * textScale }]}>
            {tooltipSegment.count.toLocaleString()} {LABELS[tooltipSegment.metric]} items ({(tooltipSegment.count * 100 / totalItems).toFixed(1)}% of library)
          </Text>
        </View>
      )}
    </View>
  );
};

export default React.memo(LibraryDonut);
