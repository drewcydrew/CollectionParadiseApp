import React from "react";
import { Pressable, Text, View } from "react-native";
import { RangeSlider } from "../CultivateScreen/CustomSilder";
import type { StatisticsResponse } from "../api/statistics";
import { HEALTHY_GAUGE_COLOUR } from "./TargetsSummaryGaugeCards";
import type { SummaryChartType } from "./targetsSharedData";
import {
  METRIC_VALUE_UNITS,
  Stepper,
  TARGET_PRESETS,
  formatPercent,
  pluralItems,
} from "./MetricEditor";
import type { Colours, MetricEditDraft, createMetricEditStyles } from "./MetricEditor";

type Props = {
  draft: MetricEditDraft;
  stats: StatisticsResponse;
  metricLabel: string;
  metric: SummaryChartType;
  unhealthyTargetPercent: number | null;
  saving: boolean;
  colours: Colours;
  styles: ReturnType<typeof createMetricEditStyles>;
  /** Batch edits span several pairs, so the outcome for the current pair is not shown. */
  showOutcome?: boolean;
};

/** One attribute's editor laid out densely, for showing four side by side. */
const CompactMetricEditor: React.FC<Props> = ({
  draft,
  stats,
  metricLabel,
  metric,
  unhealthyTargetPercent,
  saving,
  colours,
  styles,
  showOutcome = true,
}) => {
  const unit = METRIC_VALUE_UNITS[metric];
  const {
    selected,
    metricInput,
    targetInput,
    targetValid,
    effectiveTarget,
    distribution,
    sliderMax,
    outcome,
    unhealthyColour,
    shownCount,
    allowanceMinValue,
  } = draft;
  if (!distribution || !outcome) return null;
  return (
    <View style={styles.compactStack}>
      <View>
        <View style={styles.compactLabelRow}>
          <Text style={styles.compactLabel}>1. Allowed to be unhealthy</Text>
          {showOutcome && outcome.allowedCount !== null && (
            <Text style={styles.hint}>= {outcome.allowedCount} of {stats.count} items</Text>
          )}
        </View>
        <View style={[styles.compactControlRow, { marginTop: 4 }]}>
          <Stepper
            dense
            label="1. Allowed to be unhealthy"
            value={targetInput}
            placeholder={unhealthyTargetPercent === null ? "Not set" : String(unhealthyTargetPercent)}
            suffix="%"
            accessibilityLabel={`${metricLabel} target percentage`}
            editable={!saving}
            onChangeText={draft.setTargetText}
            onStep={draft.stepTarget}
            styles={styles}
          />
          <View style={styles.presetRow}>
            {TARGET_PRESETS.map((preset) => {
              const active = effectiveTarget === preset;
              return (
                <Pressable
                  key={preset}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Set ${metricLabel} target to ${preset} percent`}
                  disabled={saving}
                  onPress={() => draft.setTargetText(String(preset))}
                  style={[styles.preset, styles.presetDense, active && styles.presetActive]}
                >
                  <Text style={[styles.presetText, active && styles.presetTextActive]}>{preset}%</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        {!targetValid && <Text style={styles.error}>Enter a whole number from 1 to 100.</Text>}
      </View>

      <View style={styles.compactChart}>
        <Text style={styles.compactCaption}>{pluralItems(shownCount)} shown</Text>
        <RangeSlider
          compact
          label={`${metricLabel} attribute value`}
          hideLabel
          value={String(selected)}
          onValueChange={(text) => {
            draft.updateSelected(Number(text));
            draft.clearMetricInput();
          }}
          onLiveValueChange={(text) => {
            draft.updateSelected(Number(text));
            draft.clearMetricInput();
          }}
          placeholder=""
          min={0}
          max={sliderMax}
          step={1}
          unit={unit}
          distributionData={distribution}
          selectedBarColour={unhealthyColour}
          allowanceMinValue={allowanceMinValue}
          allowanceColour={colours.primary}
          allowanceLabel={
            !showOutcome || outcome.allowedCount === null
              ? undefined
              : `${formatPercent(outcome.allowedPercent ?? 0)} allowed · ${pluralItems(outcome.allowedCount)}`
          }
          showBackground
          showPercentageMarkers={false}
        />
      </View>

      <View style={styles.compactLabelRow}>
        <Text style={styles.compactLabel}>2. Unhealthy from</Text>
        <Stepper
          dense
          label="2. Unhealthy from"
          value={metricInput ?? String(selected)}
          suffix={unit}
          accessibilityLabel={`${metricLabel} attribute value`}
          editable={!saving}
          onChangeText={draft.handleMetricInput}
          onStep={(delta) => {
            draft.updateSelected(selected + delta);
            draft.clearMetricInput();
          }}
          onBlur={draft.clearMetricInput}
          styles={styles}
        />
      </View>

      {showOutcome && (
        <View style={styles.compactOutcome}>
          <View style={styles.compactTiles}>
            <View style={styles.compactTile}>
              <Text style={styles.tileLabel}>Unhealthy now</Text>
              <Text style={styles.compactTileValue}>
                {pluralItems(outcome.unhealthyCount)}{" "}
                <Text style={styles.compactTileSub}>{formatPercent(outcome.unhealthyPercent)} of {stats.count}</Text>
              </Text>
            </View>
            <View style={styles.compactTile}>
              <Text style={styles.tileLabel}>Allowed</Text>
              <Text style={styles.compactTileValue}>
                {outcome.allowedCount === null ? "—" : pluralItems(outcome.allowedCount)}{" "}
                <Text style={styles.compactTileSub}>
                  {outcome.allowedPercent === null ? "no target" : `${formatPercent(outcome.allowedPercent)} target`}
                </Text>
              </Text>
            </View>
          </View>
          {outcome.allowedCount !== null && (
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={styles.compactProgress}
            >
              <View
                style={[
                  styles.progressFill,
                  {
                    height: 6,
                    width: `${outcome.allowedCount === 0
                      ? (outcome.unhealthyCount > 0 ? 100 : 0)
                      : Math.min(100, (outcome.unhealthyCount / outcome.allowedCount) * 100)}%`,
                    backgroundColor: outcome.met ? HEALTHY_GAUGE_COLOUR : colours.warning,
                  },
                ]}
              />
            </View>
          )}
          {outcome.met !== null && (
            <View accessibilityLiveRegion="polite">
              <Text style={[styles.compactVerdict, { color: outcome.met ? HEALTHY_GAUGE_COLOUR : colours.warning }]}>
                {outcome.met ? "✓ Target met" : `✕ Over target by ${pluralItems(outcome.overBy)}`}
                {!outcome.met && outcome.minValueToMeet !== null && (
                  <Text style={styles.compactVerdictHint}>{`  ·  met at ≥ ${outcome.minValueToMeet} ${unit}`}</Text>
                )}
              </Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
};

export default CompactMetricEditor;
