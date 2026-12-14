import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import CardActions from "./CardActions";
import { lightColours } from "../styles/colours";
import type { CollectionGaugeSummary } from "./targetsScoreUtils";
import {
  formatMetricRule,
  formatThresholdChip,
  getAllowedItems,
  getBulletScaleMax,
} from "./targetsScoreUtils";
import { getTargetLabelLayout } from "./summaryGridLayout";
import type { SummaryChartType } from "./targetsSharedData";
import { HEALTHY_GAUGE_COLOUR, LABELS, METRIC_COLOUR_KEYS } from "./TargetsSummaryGaugeCards";
import type { GaugeStyles } from "./TargetsSummaryGaugeCards";
import { useAnimatedGaugeValues } from "./useAnimatedGaugeValues";

const METRIC_SEGMENT_ORDER: SummaryChartType[] = ["doa", "dead", "age", "grubby"];

type Segment = { metric: SummaryChartType; count: number };

const formatPercent = (percent: number) => `${Number(percent.toFixed(1))}%`;

const collectionStatusText = (row: CollectionGaugeSummary) => {
  if (row.thresholdStatus === null || row.thresholdDeltaItems === null) return "Threshold unavailable";
  if (row.thresholdStatus === "at") return "At target";
  const count = row.thresholdDeltaItems.toLocaleString();
  return `${count} ${row.thresholdDeltaItems === 1 ? "item" : "items"} ${row.thresholdStatus} target`;
};

type Props = {
  label: string;
  row: CollectionGaugeSummary;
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
  simplified: boolean;
  /** Renders one fill colour for the bar and omits the legend and distribution text. */
  totalsOnly?: boolean;
  /** Native: the short card format, growing with its content instead of filling a fixed height. */
  contentSized?: boolean;
  reducedMotion: boolean;
  /** Fixed height of the card; unused when it is sized by its content. */
  cardHeight?: number;
  cardScale: number;
  colours: typeof lightColours;
  themed: GaugeStyles;
};

const CollectionGaugeCard: React.FC<Props> = ({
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
  simplified,
  totalsOnly = false,
  contentSized = false,
  reducedMotion,
  cardHeight,
  cardScale,
  colours,
  themed,
}) => {
  const [focused, setFocused] = useState(false);
  const metricCounts = METRIC_SEGMENT_ORDER.map((metric) => row.metricFindings?.[metric] ?? 0);
  const animatedValues = useAnimatedGaugeValues(
    [row.reviewItems, row.totalItems, row.unhealthyTargetPercent ?? 0, ...metricCounts],
    reducedMotion,
    row.hasData && row.totalItems > 0,
  );
  const reviewItems = animatedValues[0];
  const totalItems = animatedValues[1];
  const target = row.unhealthyTargetPercent === null ? null : animatedValues[2];
  const usable = row.hasData && totalItems > 0;
  const rate = usable ? reviewItems * 100 / totalItems : null;

  const toSegments = (count: (index: number) => number | undefined): Segment[] =>
    activeMetrics
      ? METRIC_SEGMENT_ORDER.flatMap((metric, index): Segment[] => {
          const value = count(index);
          return activeMetrics.includes(metric) && typeof value === "number" && value > 0
            ? [{ metric, count: value }]
            : [];
        })
      : [];
  const segments = toSegments((index) => animatedValues[index + 3]);
  const staticSegments = toSegments((index) => metricCounts[index]);
  const segmentTotal = segments.reduce((sum, segment) => sum + segment.count, 0);
  const showSegments = !totalsOnly && segments.length > 0;
  const barPercent = !usable ? 0 : segments.length ? segmentTotal * 100 / totalItems : rate ?? 0;
  const scaleMax = getBulletScaleMax(Math.max(rate ?? 0, barPercent), target);
  const toPosition = (percent: number) => Math.max(0, Math.min(100, (percent / scaleMax) * 100));
  const targetPosition = target === null ? null : toPosition(target);
  const fillEnd = toPosition(barPercent);
  const excessWidth = targetPosition !== null && fillEnd > targetPosition ? fillEnd - targetPosition : 0;
  const allowedItems = usable ? getAllowedItems(totalItems, target) : null;
  const chip = formatThresholdChip(row);
  const chipColour = chip?.tone === "above" ? colours.warning : HEALTHY_GAUGE_COLOUR;

  const distributionText = staticSegments.length && !totalsOnly
    ? ` Distribution: ${staticSegments.map(({ metric, count }) =>
        `${LABELS[metric]} ${count.toLocaleString()} items${row.totalItems > 0
          ? ` (${(count * 100 / row.totalItems).toFixed(1)}%)`
          : ""}`,
      ).join(", ")}.`
    : "";
  const collectionRate = row.totalItems > 0 ? row.reviewItems * 100 / row.totalItems : null;
  const collectionTarget = row.unhealthyTargetPercent === null
    ? "Target unavailable"
    : `Target <=${row.unhealthyTargetPercent.toFixed(1)}%`;
  const allowedDescription = allowedItems === null ? "" : ` Allowed ${allowedItems.toLocaleString()} items.`;
  const accessibilityLabel = `${label}: ${row.reviewItems.toLocaleString()} items identified for review across ${row.totalItems.toLocaleString()} items${collectionRate === null ? "" : ` (${collectionRate.toFixed(1)}%)`}. ${collectionTarget}. ${collectionStatusText(row)}.${allowedDescription}${distributionText} ${selected ? "Selected" : "Not selected"}`;

  const compact = simplified || contentSized;
  const dense = contentSized && simplified;
  const cardStyle = [
    themed.card,
    contentSized ? themed.nativeCard : { height: cardHeight },
    dense && themed.nativeDenseCard,
    focused && themed.focused,
    contentSized && focused && (dense ? themed.nativeDenseFocused : themed.nativeFocused),
    selected && themed.selected,
    contentSized && selected && (dense ? themed.nativeDenseSelected : themed.nativeSelected),
    row.thresholdStatus === "below" && themed.collectionBelowTarget,
    row.thresholdStatus === "above" && themed.exceededBackground,
    dimmed && themed.dimmed,
  ];

  const targetLabel = getTargetLabelLayout(targetPosition);

  const ruleText = (() => {
    if (activeMetric) {
      const rule = formatMetricRule(row.metricValues?.[activeMetric] ?? null, activeMetric);
      return {
        testID: "collection-metric-value",
        text: rule === null ? "No attribute value set" : `Unhealthy at ${rule}`,
      };
    }
    if (!activeMetrics || activeMetrics.length === 0) return null;
    return {
      testID: "collection-rule-scope",
      text: activeMetrics.length === 1
        ? `${LABELS[activeMetrics[0]]} rule varies by library`
        : `Unhealthy on any of ${activeMetrics.length} health attributes`,
    };
  })();

  const cardContent = !usable ? (
    <>
      <View style={[themed.metricCardHeader, { minHeight: 22 * cardScale }]}>
        <Text style={[themed.label, themed.cardHeaderTitle, { fontSize: 14 * cardScale, textAlign: "left" }]}>
          {label}
        </Text>
      </View>
      <View style={themed.metricBulletContainer}>
        <Text style={[themed.detail, { fontSize: 11 * cardScale, textAlign: "center" }]}>No usable item scale</Text>
      </View>
    </>
  ) : (
    <>
      <View style={[themed.metricCardHeader, { minHeight: 22 * cardScale }]}>
        <Text
          numberOfLines={1}
          style={[
            themed.label,
            themed.cardHeaderTitle,
            { fontSize: 14 * cardScale, minHeight: 18 * cardScale, textAlign: "left", alignSelf: "auto" },
          ]}
        >
          {label}
        </Text>
        {chip !== null && (
          <View
            testID="collection-status-chip"
            style={[
              themed.metricStatusChip,
              {
                borderColor: chipColour,
                backgroundColor: chip.tone === "above" ? "rgba(237, 29, 36, 0.12)" : "rgba(114, 191, 68, 0.18)",
              },
            ]}
          >
            <Text style={[themed.metricStatusChipText, { fontSize: 11 * cardScale }]}>{chip.text}</Text>
          </View>
        )}
      </View>
      <View style={themed.metricBulletContainer}>
        {ruleText !== null && (
          <Text
            testID={ruleText.testID}
            numberOfLines={1}
            style={[themed.metricBulletMetricValue, { fontSize: 12 * cardScale }]}
          >
            {ruleText.text}
          </Text>
        )}
        <View style={themed.metricBulletReadout}>
          <View style={themed.metricBulletStat}>
            <Text style={[themed.metricBulletStatLabel, { fontSize: 10 * cardScale }]}>Unhealthy now</Text>
            <View style={themed.metricBulletStatValueRow}>
              <Text testID="collection-gauge-quantity" style={[themed.metricBulletCount, { fontSize: 26 * cardScale }]}>
                {Math.round(reviewItems).toLocaleString()}
              </Text>
              <Text style={[themed.metricBulletCountUnit, { fontSize: 11 * cardScale }]}>
                {Math.round(reviewItems) === 1 ? "item" : "items"}
              </Text>
            </View>
            <View style={themed.metricBulletStatDetail}>
              <Text testID="collection-gauge-rate" style={[themed.metricBulletRate, { fontSize: 12 * cardScale }]}>
                {rate === null ? "—" : formatPercent(rate)}
              </Text>
              <Text style={[themed.metricBulletRateLabel, { fontSize: 11 * cardScale }]}>
                {` of ${Math.round(totalItems).toLocaleString()}`}
              </Text>
            </View>
          </View>
          <View style={themed.metricBulletStatDivider} />
          <View style={themed.metricBulletStat}>
            <Text style={[themed.metricBulletStatLabel, { fontSize: 10 * cardScale }]}>Allowed</Text>
            <View style={themed.metricBulletStatValueRow}>
              <Text testID="collection-gauge-allowed" style={[themed.metricBulletCount, { fontSize: 26 * cardScale }]}>
                {allowedItems === null ? "—" : allowedItems.toLocaleString()}
              </Text>
              <Text style={[themed.metricBulletCountUnit, { fontSize: 11 * cardScale }]}>items</Text>
            </View>
            <View style={themed.metricBulletStatDetail}>
              <Text testID="collection-gauge-target-percent" style={[themed.metricBulletRate, { fontSize: 12 * cardScale }]}>
                {target === null ? "—" : formatPercent(target)}
              </Text>
              <Text style={[themed.metricBulletRateLabel, { fontSize: 11 * cardScale }]}>
                {target === null ? " no target" : " target"}
              </Text>
            </View>
          </View>
        </View>
        <View
          testID="collection-gauge-track"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[themed.metricBulletTrack, { height: 14 * cardScale }]}
        >
          <View style={themed.collectionBarSegments}>
            {showSegments
              ? segments.map(({ metric, count }) => (
                  <View
                    key={metric}
                    testID={`collection-gauge-segment-${metric}`}
                    style={[
                      themed.collectionBarSegment,
                      {
                        width: `${toPosition(count * 100 / totalItems)}%`,
                        backgroundColor: colours[METRIC_COLOUR_KEYS[metric]],
                      },
                    ]}
                  />
                ))
              : (
                  <View
                    testID="collection-gauge-fill"
                    style={[themed.collectionBarSegment, { width: `${fillEnd}%`, backgroundColor: colours.primary }]}
                  />
                )}
          </View>
          {excessWidth > 0 && targetPosition !== null && (
            <View
              testID="collection-gauge-excess"
              style={[themed.metricBulletExcess, { left: `${targetPosition}%`, width: `${excessWidth}%` }]}
            />
          )}
          {targetPosition !== null && (
            <View
              testID="chart-gauge-target"
              style={[themed.metricBulletTarget, { left: `${targetPosition}%`, width: 3 * cardScale }]}
            />
          )}
        </View>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[themed.metricBulletScaleLabels, { height: 14 * cardScale }]}
        >
          {targetLabel.showMinimum && (
            <Text style={[themed.metricBulletScaleLabel, { fontSize: 9 * cardScale }]}>0%</Text>
          )}
          {targetLabel.showMaximum ? (
            <Text style={[themed.metricBulletScaleLabel, { fontSize: 9 * cardScale, marginLeft: "auto" }]}>
              {scaleMax}%
            </Text>
          ) : null}
          {targetLabel.placement !== null && target !== null ? (
            <View style={[themed.metricBulletTargetLabelWrap, targetLabel.placement]}>
              <Text testID="collection-gauge-target" style={[themed.metricBulletTargetLabel, { fontSize: 10 * cardScale }]}>
                {`▲ Target ${formatPercent(target)}`}
              </Text>
            </View>
          ) : (
            <Text testID="collection-gauge-target" style={[themed.metricBulletTargetLabel, { fontSize: 10 * cardScale }]}>
              Target unavailable
            </Text>
          )}
        </View>
        {showSegments && cardScale >= 0.8 && (
          <View testID="collection-gauge-legend" style={themed.collectionLegend}>
            {segments.map(({ metric, count }) => (
              <View key={metric} style={themed.collectionLegendItem}>
                <View style={[themed.collectionLegendSwatch, { backgroundColor: colours[METRIC_COLOUR_KEYS[metric]] }]} />
                <Text style={[themed.collectionLegendText, { fontSize: 10 * cardScale }]}>
                  {`${LABELS[metric]} ${Math.round(count).toLocaleString()}`}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </>
  );

  const compactCardContent = (
    <>
      <View style={[themed.cardHeader, { minHeight: 16 }]}>
        <Text
          numberOfLines={1}
          ellipsizeMode="tail"
          style={[
            themed.label,
            themed.cardHeaderTitle,
            themed.collectionCompactLabel,
            contentSized && (dense ? themed.nativeDenseLabel : themed.nativeCollectionLabel),
          ]}
        >
          {label}
        </Text>
        {chip !== null && (
          <Text
            testID="collection-compact-status"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[themed.collectionCompactStatus, contentSized && themed.nativeCollectionStatus, { color: chipColour }]}
          >
            {chip.glyph}
          </Text>
        )}
      </View>
      <View style={contentSized ? themed.nativeBody : themed.collectionCompactBody}>
        <View style={themed.collectionCompactReadout}>
          <Text numberOfLines={1} style={[themed.collectionCompactQuantity, contentSized && (dense ? themed.nativeDenseText : themed.nativeCollectionText)]}>
            {usable
              ? `${Math.round(reviewItems).toLocaleString()} / ${Math.round(totalItems).toLocaleString()}`
              : "No item scale"}
          </Text>
          <Text
            testID="collection-compact-percent"
            style={[themed.collectionCompactRate, contentSized && (dense ? themed.nativeDenseText : themed.nativeCollectionText)]}
          >
            {rate === null ? "—" : formatPercent(rate)}
          </Text>
        </View>
        <View
          testID="collection-compact-track"
          style={themed.collectionCompactTrack}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <View style={themed.collectionCompactSegments}>
            {totalsOnly ? (
              <View
                testID="collection-compact-fill"
                style={[themed.collectionCompactSegment, { width: `${fillEnd}%`, backgroundColor: colours.primary }]}
              />
            ) : segments.map(({ metric, count }) => (
              <View
                key={metric}
                testID={`collection-compact-segment-${metric}`}
                style={[
                  themed.collectionCompactSegment,
                  {
                    width: `${usable ? toPosition(count * 100 / totalItems) : 0}%`,
                    backgroundColor: colours[METRIC_COLOUR_KEYS[metric]],
                  },
                ]}
              />
            ))}
          </View>
          {excessWidth > 0 && targetPosition !== null && (
            <View style={[themed.metricBulletExcess, { left: `${targetPosition}%`, width: `${excessWidth}%` }]} />
          )}
          {targetPosition !== null && (
            <View
              testID="collection-compact-target-marker"
              style={[themed.collectionCompactTarget, { left: `${targetPosition}%` }]}
            />
          )}
        </View>
        <Text
          testID="collection-compact-allowed"
          numberOfLines={1}
          style={[themed.collectionCompactTargetLabel, contentSized && (dense ? themed.nativeDenseText : themed.nativeCollectionDetail)]}
        >
          {allowedItems === null || target === null
            ? "No target"
            : `Allowed ${allowedItems.toLocaleString()} · ${formatPercent(target)}`}
        </Text>
      </View>
    </>
  );

  return (
    <View style={cardStyle}>
      <Pressable
        onPress={onPress}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={accessibilityLabel}
        style={contentSized ? themed.nativeCardBody : [themed.cardBody, compact && themed.collectionCompactPressable]}
      >
        {compact ? compactCardContent : cardContent}
      </Pressable>
      {!simplified && (
        <CardActions
          editLabel={`Edit target for ${label} collection`}
          cropLabel={`Save items for ${label} collection`}
          onEdit={onEditMetricValue}
          onCrop={onCreateCrop}
          cropDisabled={createCropDisabled}
          cropDisabledReason={createCropDisabledReason}
          cropHint={cropHint}
          contentSized={contentSized}
          themed={themed}
        />
      )}
    </View>
  );
};

export default CollectionGaugeCard;
