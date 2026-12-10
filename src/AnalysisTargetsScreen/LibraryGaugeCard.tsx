import React, { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { LayoutChangeEvent } from "react-native";
import { lightColours } from "../styles/colours";
import CardActions from "./CardActions";
import LibraryDonut from "./LibraryDonut";
import {
  formatMetricRule,
  formatThresholdChip,
} from "./targetsScoreUtils";
import type { HealthyItemsSummary, ItemSummary } from "./targetsScoreUtils";
import type { SummaryChartType } from "./targetsSharedData";
import {
  LABELS,
  METRIC_COLOUR_KEYS,
  HEALTHY_GAUGE_COLOUR,
} from "./TargetsSummaryGaugeCards";
import type { GaugeStyles } from "./TargetsSummaryGaugeCards";
import { getLibraryBodyLayout, getLibraryBodySize } from "./libraryGridPlan";
import type { LibraryBodyLayout } from "./libraryGridPlan";
import { useAnimatedGaugeValues } from "./useAnimatedGaugeValues";

const METRIC_SEGMENT_ORDER: SummaryChartType[] = ["doa", "dead", "age", "grubby"];
const COMPACT_DONUT_SIZE = 55;

type LibraryRow = HealthyItemsSummary["libraries"][number];

type Props = {
  label: string;
  row: LibraryRow;
  selected: boolean;
  dimmed: boolean;
  onPress: () => void;
  onCreateCrop: () => void;
  createCropDisabled: boolean;
  createCropDisabledReason?: string | null;
  cropHint?: string | null;
  activeMetrics?: SummaryChartType[];
  activeMetric?: SummaryChartType | null;
  onEditMetricValue?: () => void;
  detail?: string;
  reducedMotion: boolean;
  /** Size of the grid cell the card fills. */
  width: number;
  height: number;
  tabletCompact?: boolean;
  colours: typeof lightColours;
  themed: GaugeStyles;
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const formatPercent = (percent: number) => `${Number(percent.toFixed(1))}%`;

const countText = (row: ItemSummary) =>
  row.hasData
    ? `${row.reviewItems.toLocaleString()} ${row.reviewItems === 1 ? "item" : "items"} identified for review`
    : "Items identified for review unavailable";

type BodyProps = {
  row: LibraryRow;
  /** Null selects the tablet layout: a small donut with a short text summary beside it. */
  layout: LibraryBodyLayout | null;
  detail?: string;
  reducedMotion: boolean;
  textScale: number;
  colours: typeof lightColours;
  themed: GaugeStyles;
};

/** Owns the value animation so that only the donut and readout re-render on each frame. */
const LibraryBody: React.FC<BodyProps> = ({
  row,
  layout,
  detail,
  reducedMotion,
  textScale,
  colours,
  themed,
}) => {
  const healthyPercent = row.percent === null
    ? null
    : clamp(row.percent, 0, 100);
  const metricCounts = METRIC_SEGMENT_ORDER.map((metric) => row.metricFindings[metric] ?? 0);
  const animatedValues = useAnimatedGaugeValues(
    [healthyPercent ?? 0, row.reviewItems, ...metricCounts],
    reducedMotion,
    healthyPercent !== null && row.hasData,
  );
  const displayHealthyPercent = healthyPercent === null ? null : clamp(animatedValues[0], 0, 100);
  const displayReviewItems = Math.round(animatedValues[1]);
  const displayRate = displayHealthyPercent === null ? null : 100 - displayHealthyPercent;
  const segments = METRIC_SEGMENT_ORDER.flatMap((metric) => {
    const count = row.metricFindings[metric];
    return typeof count === "number" && count > 0 ? [{ metric, count }] : [];
  });
  const displaySegments = METRIC_SEGMENT_ORDER.flatMap((metric, index) => {
    const count = animatedValues[index + 2];
    return count > 0 ? [{ metric, count }] : [];
  });
  const compact = layout === null;
  const scale = layout?.scale ?? 1;
  const rateText = displayRate === null ? "—" : formatPercent(displayRate);

  const donut = (
    <LibraryDonut
      size={layout?.donutSize ?? COMPACT_DONUT_SIZE}
      healthyPercent={displayHealthyPercent}
      segments={displaySegments}
      labelSegments={segments}
      totalItems={row.totalItems}
      targetPercent={row.unhealthyTargetPercent}
      rateText={rateText}
      compact={compact}
      textScale={textScale}
      colours={colours}
      themed={themed}
    />
  );

  if (layout === null) {
    const compactReviewCount = row.hasData
      ? `${displayReviewItems.toLocaleString()} unhealthy of ${row.totalItems.toLocaleString()}`
      : "Review item count unavailable";
    return (
      <View style={themed.tabletLibraryGaugeRow}>
        {donut}
        <View style={themed.tabletLibraryGaugeDetails}>
          <Text
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
            style={themed.tabletLibraryCount}
          >
            {compactReviewCount}
          </Text>
          {healthyPercent === null && (
            <Text numberOfLines={1} style={themed.tabletLibraryDetail}>
              Healthy percentage unavailable
            </Text>
          )}
          {detail && <Text numberOfLines={1} style={themed.tabletLibraryDetail}>{detail}</Text>}
        </View>
      </View>
    );
  }

  const side = layout.orientation === "side";
  const centred = side ? undefined : "center";
  return (
    <View style={side ? themed.libraryBodySide : themed.libraryBodyStack}>
      {donut}
      <View
        style={[
          themed.libraryTextColumn,
          side
            ? { width: layout.textWidth, marginLeft: layout.gap }
            : { width: "100%", marginTop: layout.gap, alignItems: "center" },
        ]}
      >
        <View style={themed.libraryStat}>
          <Text style={[themed.metricBulletStatLabel, { fontSize: 10 * scale, textAlign: centred }]}>Unhealthy now</Text>
          <View style={[themed.metricBulletStatValueRow, !side && { justifyContent: "center" }]}>
            <Text testID="library-gauge-quantity" style={[themed.metricBulletCount, { fontSize: 22 * scale }]}>
              {row.hasData ? displayReviewItems.toLocaleString() : "—"}
            </Text>
            <Text style={[themed.metricBulletCountUnit, { fontSize: 11 * scale }]}>
              {displayReviewItems === 1 ? "item" : "items"}
            </Text>
          </View>
          <View style={[themed.metricBulletStatDetail, !side && { justifyContent: "center" }]}>
            <Text testID="library-gauge-rate-detail" style={[themed.metricBulletRate, { fontSize: 12 * scale }]}>{rateText}</Text>
            <Text style={[themed.metricBulletRateLabel, { fontSize: 11 * scale }]}>
              {row.hasData ? ` of ${row.totalItems.toLocaleString()}` : ""}
            </Text>
          </View>
        </View>
        {layout.showLegend && segments.length > 0 && (
          <View
            testID="library-gauge-legend"
            style={[themed.collectionLegend, !side && { justifyContent: "center" }]}
          >
            {segments.map(({ metric, count }) => (
              <View key={metric} style={themed.collectionLegendItem}>
                <View style={[themed.collectionLegendSwatch, { backgroundColor: colours[METRIC_COLOUR_KEYS[metric]] }]} />
                <Text style={[themed.collectionLegendText, { fontSize: 10 * scale }]}>
                  {`${LABELS[metric]} ${count.toLocaleString()}`}
                </Text>
              </View>
            ))}
          </View>
        )}
        {healthyPercent === null && (
          <Text style={[themed.detail, { fontSize: 11 * scale }]}>Healthy percentage unavailable</Text>
        )}
        {detail && <Text style={[themed.detail, { fontSize: 11 * scale }]}>{detail}</Text>}
      </View>
    </View>
  );
};

const LibraryGaugeCard: React.FC<Props> = ({
  label,
  row,
  selected,
  dimmed,
  onPress,
  onCreateCrop,
  createCropDisabled,
  createCropDisabledReason,
  cropHint,
  activeMetrics,
  activeMetric,
  onEditMetricValue,
  detail,
  reducedMotion,
  width,
  height,
  tabletCompact = false,
  colours,
  themed,
}) => {
  const [focused, setFocused] = useState(false);
  const [measured, setMeasured] = useState<{ width: number; height: number } | null>(null);
  const healthyPercent = row.percent === null ? null : clamp(row.percent, 0, 100);
  const target = row.unhealthyTargetPercent;
  const chip = formatThresholdChip(row);
  const overTarget = row.thresholdStatus === "above";
  const chipColour = overTarget ? colours.warning : HEALTHY_GAUGE_COLOUR;
  const contentScale = tabletCompact
    ? Math.min(0.82, height / 150)
    : clamp(width / 260, 0.8, 1.15);
  const legendCount = METRIC_SEGMENT_ORDER.filter((metric) => (row.metricFindings[metric] ?? 0) > 0).length;
  const bodySize = measured ?? getLibraryBodySize(width, height);
  const layout = useMemo(
    () => tabletCompact ? null : getLibraryBodyLayout(bodySize.width, bodySize.height, legendCount),
    [tabletCompact, bodySize.width, bodySize.height, legendCount],
  );
  const handleBodyLayout = (event: LayoutChangeEvent) => {
    const next = {
      width: Math.round(event.nativeEvent.layout.width),
      height: Math.round(event.nativeEvent.layout.height),
    };
    if (next.width <= 0 || next.height <= 0) return;
    setMeasured((previous) =>
      previous && previous.width === next.width && previous.height === next.height ? previous : next);
  };

  const percentage = healthyPercent === null
    ? "Healthy percentage unavailable"
    : `${healthyPercent.toFixed(2)}% healthy`;
  const targetDescription = target === null
    ? `Target unavailable; target coverage ${row.targetCoverage.configured} of ${row.targetCoverage.total} libraries`
    : `Target at most ${target.toFixed(1)}% unhealthy. Target coverage ${row.targetCoverage.configured} of ${row.targetCoverage.total} libraries`;
  const distribution = METRIC_SEGMENT_ORDER.flatMap((metric) => {
    const count = row.metricFindings[metric];
    return typeof count === "number" && count > 0 ? [{ metric, count }] : [];
  });
  const distributionText = distribution.length
    ? ` Metric distribution: ${distribution.map(({ metric, count }) =>
        `${LABELS[metric]} ${count.toLocaleString()} items${row.totalItems > 0
          ? ` (${(count * 100 / row.totalItems).toFixed(1)}%)`
          : ""}`,
      ).join(", ")}.`
    : "";
  const statusDescription = chip === null ? "" : ` ${chip.text.replace(/^[^\w]+/, "")}.`;

  const ruleText = (() => {
    if (!activeMetrics || activeMetrics.length === 0) return null;
    if (activeMetric) {
      const rule = formatMetricRule(row.metricValues?.[activeMetric] ?? null, activeMetric);
      return rule === null ? "No attribute value set" : `Unhealthy at ${rule}`;
    }
    return activeMetrics.length === 1
      ? `${LABELS[activeMetrics[0]]} rule varies by collection`
      : `Unhealthy on any of ${activeMetrics.length} health attributes`;
  })();

  return (
    <View style={[
      themed.card,
      tabletCompact && themed.tabletGaugeCard,
      { height },
      focused && themed.focused,
      selected && themed.selected,
      row.thresholdStatus === "below" && themed.collectionBelowTarget,
      overTarget && themed.exceededBackground,
      dimmed && themed.dimmed,
    ]}>
      <Pressable
        onPress={onPress}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={`${label}: ${countText(row)}. ${percentage}. ${targetDescription}.${statusDescription}${distributionText} ${selected ? "Selected" : "Not selected"}`}
        style={themed.cardBody}
      >
        <View style={[themed.metricCardHeader, { minHeight: 22 * contentScale }]}>
          <Text
            numberOfLines={1}
            style={[
              themed.label,
              themed.cardHeaderTitle,
              { fontSize: 14 * contentScale, minHeight: 18 * contentScale, textAlign: "left", alignSelf: "auto" },
            ]}
          >
            {label}
          </Text>
          {chip !== null && (tabletCompact ? (
            <Text
              testID="library-status-glyph"
              style={[themed.collectionCompactStatus, { color: chipColour }]}
            >
              {chip.glyph}
            </Text>
          ) : (
            <View
              testID="library-status-chip"
              style={[
                themed.metricStatusChip,
                {
                  borderColor: chipColour,
                  backgroundColor: overTarget ? "rgba(237, 29, 36, 0.12)" : "rgba(114, 191, 68, 0.18)",
                },
              ]}
            >
              <Text style={[themed.metricStatusChipText, { fontSize: 11 * contentScale }]}>{chip.text}</Text>
            </View>
          ))}
        </View>
        {!tabletCompact && ruleText !== null && (
          <Text
            testID="library-metric-rule"
            numberOfLines={2}
            style={[
              themed.metricBulletMetricValue,
              { alignSelf: "stretch", fontSize: 12 * contentScale, lineHeight: 16 * contentScale, marginTop: 2 },
            ]}
          >
            {ruleText}
          </Text>
        )}
        {tabletCompact ? (
          <LibraryBody
            row={row}
            layout={null}
            detail={detail}
            reducedMotion={reducedMotion}
            textScale={contentScale}
            colours={colours}
            themed={themed}
          />
        ) : (
          <View style={themed.libraryBodyArea} onLayout={handleBodyLayout}>
            <LibraryBody
              row={row}
              layout={layout}
              detail={detail}
              reducedMotion={reducedMotion}
              textScale={layout?.scale ?? 1}
              colours={colours}
              themed={themed}
            />
          </View>
        )}
      </Pressable>
      <CardActions
        editLabel={`Edit target for ${label} library`}
        cropLabel={`Create crop for ${label} library`}
        onEdit={onEditMetricValue}
        onCrop={onCreateCrop}
        cropDisabled={createCropDisabled}
        cropDisabledReason={createCropDisabledReason}
        cropHint={cropHint}
        tabletCompact={tabletCompact}
        themed={themed}
      />
    </View>
  );
};

export default React.memo(LibraryGaugeCard);
