import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { ViewStyle } from "react-native";
import CardActions from "./CardActions";
import { lightColours } from "../styles/colours";
import type { CollectionGaugeSummary } from "./targetsScoreUtils";
import { formatMetricRule, formatMetricValueText, formatThresholdChip, getBulletScaleMax } from "./targetsScoreUtils";
import type { SummaryChartType } from "./targetsSharedData";
import { HEALTHY_GAUGE_COLOUR, METRIC_COLOUR_KEYS } from "./TargetsSummaryGaugeCards";
import type { GaugeStyles } from "./TargetsSummaryGaugeCards";
import { useAnimatedGaugeValues } from "./useAnimatedGaugeValues";

type Props = {
  label: string;
  metric: SummaryChartType;
  row: CollectionGaugeSummary & { metricValue: number | null };
  selected: boolean;
  dimmed: boolean;
  onPress: () => void;
  onCreateCrop: () => void;
  createCropDisabled: boolean;
  createCropDisabledReason?: string | null;
  cropHint?: string | null;
  onEditMetricValue?: () => void;
  reducedMotion: boolean;
  cardHeight: number;
  cardScale: number;
  tabletCompact?: boolean;
  colours: typeof lightColours;
  themed: GaugeStyles;
};

const MetricGaugeCard: React.FC<Props> = ({
  label,
  metric,
  row,
  selected,
  dimmed,
  onPress,
  onCreateCrop,
  createCropDisabled,
  createCropDisabledReason,
  cropHint,
  onEditMetricValue,
  reducedMotion,
  cardHeight,
  cardScale,
  tabletCompact = false,
  colours,
  themed,
}) => {
  const [focused, setFocused] = useState(false);
  const targetPercent = row.unhealthyTargetPercent;
  const contentScale = tabletCompact ? Math.max(0.82, cardScale) : cardScale;
  const animatedValues = useAnimatedGaugeValues(
    [row.reviewItems, row.totalItems, targetPercent ?? 0],
    reducedMotion,
    row.hasData && row.totalItems > 0,
  );
  const displayTargetPercent = targetPercent === null ? null : animatedValues[2];
  const displayRow = {
    ...row,
    reviewItems: animatedValues[0],
    totalItems: animatedValues[1],
    unhealthyTargetPercent: displayTargetPercent,
  };
  const rate = displayRow.hasData && displayRow.totalItems > 0
    ? displayRow.reviewItems * 100 / displayRow.totalItems
    : null;
  const ratePosition = rate === null ? 0 : Math.max(0, Math.min(100, rate));
  const scaleMax = getBulletScaleMax(rate, displayTargetPercent);
  const toScalePosition = (percent: number) => Math.max(0, Math.min(100, (percent / scaleMax) * 100));
  const fillPosition = rate === null ? 0 : toScalePosition(ratePosition);
  const targetPosition = displayTargetPercent === null
    ? null
    : toScalePosition(displayTargetPercent);
  const excessWidth = targetPosition !== null && rate !== null && fillPosition > targetPosition
    ? fillPosition - targetPosition
    : 0;
  const formatPercent = (percent: number) => `${Number(percent.toFixed(2))}%`;
  const targetLabelPlacement: ViewStyle | null = targetPosition === null
    ? null
    : targetPosition < 15
      ? { left: `${targetPosition}%`, alignItems: "flex-start" }
      : targetPosition > 85
        ? { right: `${100 - targetPosition}%`, alignItems: "flex-end" }
        : { left: `${targetPosition}%`, marginLeft: -40 };
  const countDescription = row.hasData
    ? `${row.reviewItems.toLocaleString()} items identified for review across ${row.totalItems.toLocaleString()} total items.`
    : "Item count unavailable.";
  const rateDescription = rate === null
    ? "Rate unavailable."
    : `Rate ${rate.toFixed(2)}% of items.`;
  const targetDescription = targetPercent === null
    ? "Target unavailable."
    : `Target less than or equal to ${targetPercent.toFixed(2)}%.`;
  const metricValueText = row.metricValue == null ? "Attribute: -" : (formatMetricValueText(row.metricValue, metric) ?? "Attribute: -");
  const metricRule = formatMetricRule(row.metricValue, metric);
  const chip = formatThresholdChip(row);
  const statusChip = chip === null
    ? null
    : chip.tone === "above"
      ? { text: chip.text, colour: colours.warning, tint: "rgba(237, 29, 36, 0.12)" }
      : { text: chip.text, colour: HEALTHY_GAUGE_COLOUR, tint: "rgba(114, 191, 68, 0.18)" };
  const thresholdDescription = row.thresholdStatus === null || row.thresholdDeltaItems === null
    ? ""
    : row.thresholdStatus === "at"
      ? " At target."
      : ` ${row.thresholdDeltaItems.toLocaleString()} items ${row.thresholdStatus} target.`;
  const accessibilityLabel = `${label}: ${countDescription} ${rateDescription} ${metricValueText}. ${targetDescription}${thresholdDescription} ${selected ? "Selected" : "Not selected"}`;
  const metricColour = colours[METRIC_COLOUR_KEYS[metric]];
  const cardStyle = [
    themed.card,
    tabletCompact && themed.tabletGaugeCard,
    { height: cardHeight },
    focused && themed.focused,
    selected && themed.selected,
    row.thresholdStatus === "above" && themed.exceededBackground,
    dimmed && themed.dimmed,
  ];
  const cardContent = (
    <>
      <View style={[themed.metricCardHeader, { minHeight: 22 * contentScale }]}>
        <View style={[themed.metricLabel, themed.cardHeaderTitle, { gap: 6 * contentScale, justifyContent: "flex-start" }]}>
          <View style={[
            themed.metricSwatch,
            { backgroundColor: metricColour, width: 10 * contentScale, height: 10 * contentScale },
          ]} testID="metric-gauge-swatch" />
          <Text style={[
            themed.label,
            {
              fontSize: 14 * contentScale,
              minHeight: 18 * contentScale,
              flexShrink: 1,
              alignSelf: "auto",
              textAlign: "left",
            },
          ]}>
            {label}
          </Text>
        </View>
        {statusChip !== null && (
          <View
            testID="metric-status-chip"
            style={[themed.metricStatusChip, { borderColor: statusChip.colour, backgroundColor: statusChip.tint }]}
          >
            <Text style={[themed.metricStatusChipText, { fontSize: 11 * contentScale }]}>
              {statusChip.text}
            </Text>
          </View>
        )}
      </View>
      <View style={[
        themed.metricBulletContainer,
        tabletCompact && themed.tabletMetricBulletContainer,
      ]}>
        <Text
          testID="metric-bullet-metric-value"
          style={[themed.metricBulletMetricValue, { fontSize: 12 * contentScale }]}
        >
          {metricRule === null ? "No attribute value set" : `Unhealthy at ${metricRule}`}
        </Text>
        <View style={themed.metricBulletReadout}>
          <View style={themed.metricBulletStat}>
            <Text style={[themed.metricBulletStatLabel, { fontSize: 10 * contentScale }]}>
              Unhealthy now
            </Text>
            <View style={themed.metricBulletStatValueRow}>
              <Text
                testID="metric-bullet-count"
                style={[themed.metricBulletCount, { fontSize: 26 * contentScale }]}
              >
                {row.hasData ? Math.round(displayRow.reviewItems).toLocaleString() : "—"}
              </Text>
              <Text style={[themed.metricBulletCountUnit, { fontSize: 11 * contentScale }]}>items</Text>
            </View>
            <View style={themed.metricBulletStatDetail}>
              <Text
                testID="metric-bullet-rate"
                style={[themed.metricBulletRate, { fontSize: 12 * contentScale }]}
              >
                {rate === null ? "—" : `${rate.toFixed(2)}%`}
              </Text>
              <Text style={[themed.metricBulletRateLabel, { fontSize: 11 * contentScale }]}>
                {row.hasData ? ` of ${Math.round(displayRow.totalItems).toLocaleString()}` : ""}
              </Text>
            </View>
          </View>
        </View>
        <View
          testID="metric-bullet-track"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[themed.metricBulletTrack, { height: 14 * contentScale }]}
        >
          <View
            testID="metric-bullet-fill"
            style={[
              themed.metricBulletFill,
              { width: `${fillPosition}%`, backgroundColor: metricColour },
            ]}
          />
          {excessWidth > 0 && targetPosition !== null && (
            <View
              testID="metric-bullet-excess"
              style={[themed.metricBulletExcess, { left: `${targetPosition}%`, width: `${excessWidth}%` }]}
            />
          )}
          {targetPosition !== null && (
            <View
              testID="metric-bullet-target"
              style={[
                themed.metricBulletTarget,
                { left: `${targetPosition}%`, width: 3 * contentScale },
              ]}
            />
          )}
        </View>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[themed.metricBulletScaleLabels, { height: 14 * contentScale }]}
        >
          {(targetPosition === null || targetPosition >= 15) && (
            <Text style={[themed.metricBulletScaleLabel, { fontSize: 9 * contentScale }]}>0%</Text>
          )}
          {targetPosition === null || targetPosition <= 85 ? (
            <Text style={[themed.metricBulletScaleLabel, { fontSize: 9 * contentScale, marginLeft: "auto" }]}>
              {scaleMax}%
            </Text>
          ) : null}
          {targetLabelPlacement !== null && displayTargetPercent !== null ? (
            <View style={[themed.metricBulletTargetLabelWrap, targetLabelPlacement]}>
              <Text
                testID="metric-bullet-target-label"
                style={[themed.metricBulletTargetLabel, { fontSize: 10 * contentScale }]}
              >
                {`▲ Target ${formatPercent(displayTargetPercent)}`}
              </Text>
            </View>
          ) : (
            <Text
              testID="metric-bullet-target-label"
              style={[themed.metricBulletTargetLabel, { fontSize: 10 * contentScale }]}
            >
              Target unavailable
            </Text>
          )}
        </View>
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
        style={themed.cardBody}
      >
        {cardContent}
      </Pressable>
      <CardActions
        editLabel={`Edit ${label} target`}
        cropLabel={`Create crop for ${label} attribute`}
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

export default MetricGaugeCard;
