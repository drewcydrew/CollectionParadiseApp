import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useTheme } from "../context/ThemeContext";
import type { StatisticsResponse } from "../api/statistics";
import { RangeSlider } from "../CultivateScreen/CustomSilder";
import { getDistributionTotal, getTargetOutcome } from "./metricTargetOutcome";
import { HEALTHY_GAUGE_COLOUR } from "./TargetsSummaryGaugeCards";
import type { SummaryChartType } from "./targetsSharedData";

export type Colours = ReturnType<typeof useTheme>["colours"];

export const WITHIN_ALLOWANCE_COLOUR = "#D98E04";
export const TARGET_PRESETS = [5, 10, 20, 50];

export const METRIC_VALUE_UNITS: Record<SummaryChartType, string> = {
  grubby: "checkouts",
  dead: "months inactive",
  doa: "months old",
  age: "months old",
};

export const getMetricDistribution = (metric: SummaryChartType, stats: StatisticsResponse): [number, number][] => {
  switch (metric) {
    case "grubby":
      return stats.charges_distribution;
    case "dead":
      return stats.inactivity_distribution;
    case "doa":
      return stats.doa_months_distribution ?? [];
    case "age":
      return stats.age_months_distribution ?? [];
  }
};

export const formatPercent = (value: number) => `${Math.round(value * 10) / 10}%`;
export const pluralItems = (count: number) => `${count} ${count === 1 ? "item" : "items"}`;

type StepperProps = {
  label: string;
  value: string;
  placeholder?: string;
  suffix: string;
  accessibilityLabel: string;
  editable: boolean;
  onChangeText: (text: string) => void;
  onStep: (delta: number) => void;
  onBlur?: () => void;
  /** Smaller controls without the label above; the caller renders the label. */
  dense?: boolean;
  styles: ReturnType<typeof createMetricEditStyles>;
};

export const Stepper: React.FC<StepperProps> = ({
  label,
  value,
  placeholder,
  suffix,
  accessibilityLabel,
  editable,
  onChangeText,
  onStep,
  onBlur,
  dense = false,
  styles,
}) => (
  <View style={dense ? undefined : styles.stepperGroup}>
    {!dense && <Text style={styles.label}>{label}</Text>}
    <View style={styles.stepperRow}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Decrease ${accessibilityLabel}`}
        disabled={!editable}
        onPress={() => onStep(-1)}
        style={[styles.stepperButton, dense && styles.stepperButtonDense]}
      >
        <Text style={[styles.stepperButtonText, dense && styles.stepperButtonTextDense]}>−</Text>
      </Pressable>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onBlur={onBlur}
        placeholder={placeholder}
        accessibilityLabel={accessibilityLabel}
        keyboardType="number-pad"
        style={[styles.stepperInput, dense && styles.stepperInputDense]}
        editable={editable}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Increase ${accessibilityLabel}`}
        disabled={!editable}
        onPress={() => onStep(1)}
        style={[styles.stepperButton, dense && styles.stepperButtonDense]}
      >
        <Text style={[styles.stepperButtonText, dense && styles.stepperButtonTextDense]}>+</Text>
      </Pressable>
      <Text style={styles.stepperSuffix}>{suffix}</Text>
    </View>
  </View>
);

type DraftOptions = {
  metric: SummaryChartType;
  stats: StatisticsResponse | null;
  currentValue: number | null;
  unhealthyTargetPercent: number | null;
  /** Changing this discards the draft and starts again from the current values. */
  resetKey: string;
  /** Starting draft that replaces the current values on reset. */
  seed?: { value: number; targetText: string } | null;
  /** Called whenever the user edits the draft. */
  onEdit?: () => void;
  /**
   * Controlled mode: the caller owns the draft (undefined means "not edited") and receives every change,
   * so edits can outlive this hook's inputs, for example when switching library or collection.
   */
  edit?: { value: number; targetText: string };
  onEditChange?: (edit: { value: number; targetText: string }) => void;
};

export type MetricEditDraft = ReturnType<typeof useMetricEditDraft>;

/** Draft state and derived outcome for editing one attribute's value and allowed percentage. */
export const useMetricEditDraft = ({
  metric,
  stats,
  currentValue,
  unhealthyTargetPercent,
  resetKey,
  seed,
  onEdit,
  edit,
  onEditChange,
}: DraftOptions) => {
  const { colours } = useTheme();
  const controlled = onEditChange !== undefined;
  const [selectedState, setSelected] = useState(0);
  const [metricInput, setMetricInput] = useState<string | null>(null);
  const [targetInputState, setTargetInput] = useState("");
  const seedRef = useRef(seed);
  seedRef.current = seed;
  const onEditRef = useRef(onEdit);
  onEditRef.current = onEdit;
  const onEditChangeRef = useRef(onEditChange);
  onEditChangeRef.current = onEditChange;

  useEffect(() => {
    setMetricInput(null);
    if (controlled) return;
    const start = seedRef.current;
    setSelected(start?.value ?? currentValue ?? 0);
    setTargetInput(start?.targetText ?? (unhealthyTargetPercent === null ? "" : String(unhealthyTargetPercent)));
  }, [resetKey, currentValue, unhealthyTargetPercent, controlled]);

  const selected = controlled ? edit?.value ?? currentValue ?? 0 : selectedState;
  const targetInput = controlled
    ? edit?.targetText ?? (unhealthyTargetPercent === null ? "" : String(unhealthyTargetPercent))
    : targetInputState;

  const trimmedTarget = targetInput.trim();
  const parsedTarget = trimmedTarget === "" ? null : Number(trimmedTarget);
  const targetValid = parsedTarget === null || (Number.isInteger(parsedTarget) && parsedTarget >= 1 && parsedTarget <= 100);
  // A blank target keeps the current target; only a valid entry drives the highlight and is saved.
  const draftTarget = parsedTarget !== null && targetValid ? parsedTarget : null;
  const targetChanged = draftTarget !== null && draftTarget !== unhealthyTargetPercent;
  const effectiveTarget = draftTarget ?? unhealthyTargetPercent;
  const valueChanged = currentValue === null || selected !== currentValue;

  const distribution = stats ? getMetricDistribution(metric, stats) : null;
  const sliderMax = distribution
    ? Math.max(0, currentValue ?? 0, ...distribution.map(([value]) => value), 1)
    : 0;
  const outcome = distribution && stats
    ? getTargetOutcome({
        distribution,
        totalCount: stats.count,
        metricValue: selected,
        targetPercent: effectiveTarget,
      })
    : null;
  const unhealthyColour = outcome?.met === true ? WITHIN_ALLOWANCE_COLOUR : colours.warning;
  const shownCount = distribution ? getDistributionTotal(distribution) : 0;
  const allowanceMinValue = outcome?.minValueToMeet ?? undefined;

  const updateSelected = (next: number) => {
    const value = Math.max(0, Math.min(sliderMax, Math.round(next)));
    if (controlled) onEditChangeRef.current?.({ value, targetText: targetInput });
    else setSelected(value);
    onEditRef.current?.();
  };
  const setTargetText = (text: string) => {
    if (controlled) onEditChangeRef.current?.({ value: selected, targetText: text });
    else setTargetInput(text);
    onEditRef.current?.();
  };
  const stepTarget = (delta: number) => {
    const base = draftTarget ?? unhealthyTargetPercent ?? 10;
    setTargetText(String(Math.max(1, Math.min(100, Math.round(base) + delta))));
  };
  const handleMetricInput = (text: string) => {
    const digits = text.replace(/[^0-9]/g, "");
    setMetricInput(digits);
    if (digits !== "") updateSelected(Number(digits));
  };

  return {
    selected,
    metricInput,
    targetInput,
    targetValid,
    draftTarget,
    targetChanged,
    effectiveTarget,
    valueChanged,
    distribution,
    sliderMax,
    outcome,
    unhealthyColour,
    shownCount,
    allowanceMinValue,
    updateSelected,
    clearMetricInput: () => setMetricInput(null),
    setTargetText,
    stepTarget,
    handleMetricInput,
  };
};

type EditorProps = {
  draft: MetricEditDraft;
  stats: StatisticsResponse;
  metricLabel: string;
  metric: SummaryChartType;
  collectionCode: string;
  libraryCode: string;
  unhealthyTargetPercent: number | null;
  saving: boolean;
  colours: Colours;
  styles: ReturnType<typeof createMetricEditStyles>;
};

/** Allowed-percentage controls, distribution chart, value stepper and outcome for one attribute. */
export const MetricEditor: React.FC<EditorProps> = ({
  draft,
  stats,
  metricLabel,
  metric,
  collectionCode,
  libraryCode,
  unhealthyTargetPercent,
  saving,
  colours,
  styles,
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
    <>
      <View style={styles.controlColumn}>
        <Stepper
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
                style={[styles.preset, active && styles.presetActive]}
              >
                <Text style={[styles.presetText, active && styles.presetTextActive]}>{preset}%</Text>
              </Pressable>
            );
          })}
        </View>
        {outcome.allowedCount !== null && (
          <Text style={styles.hint}>
            = {outcome.allowedCount} of {stats.count} items
          </Text>
        )}
      </View>
      {!targetValid && <Text style={styles.error}>Enter a whole number from 1 to 100.</Text>}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          {pluralItems(shownCount)} shown in {libraryCode ? `${libraryCode} / ` : ""}{collectionCode}, by {unit}
        </Text>
        <RangeSlider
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
            outcome.allowedCount === null
              ? undefined
              : `${formatPercent(outcome.allowedPercent ?? 0)} allowed · ${pluralItems(outcome.allowedCount)}`
          }
          showBackground
          showPercentageMarkers={false}
        />
        <View style={styles.legend}>
          <View style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: colours.border }]} />
            <Text style={styles.legendText}>Healthy</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: unhealthyColour }]} />
            <Text style={styles.legendText}>Unhealthy (≥ {selected} {unit})</Text>
          </View>
          {allowanceMinValue !== undefined && (
            <View style={styles.legendItem}>
              <View style={[styles.swatch, styles.swatchDashed, { borderColor: colours.primary }]} />
              <Text style={styles.legendText}>Allowed zone</Text>
            </View>
          )}
        </View>
      </View>

      <View style={styles.controls}>
        <Stepper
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

      <View style={styles.card}>
        <Text style={styles.summary}>
          Items at or above {selected} {unit} are unhealthy.
          {outcome.allowedCount !== null
            ? ` Up to ${formatPercent(outcome.allowedPercent ?? 0)} of ${collectionCode} (${pluralItems(outcome.allowedCount)}) may be unhealthy.`
            : " No target is set yet."}
        </Text>
        <View style={styles.tiles}>
          <View style={styles.tile}>
            <Text style={styles.tileLabel}>Unhealthy now</Text>
            <Text style={styles.tileValue}>{pluralItems(outcome.unhealthyCount)}</Text>
            <Text style={styles.tileSub}>{formatPercent(outcome.unhealthyPercent)} of {stats.count}</Text>
          </View>
          <View style={styles.tile}>
            <Text style={styles.tileLabel}>Allowed</Text>
            <Text style={styles.tileValue}>
              {outcome.allowedCount === null ? "—" : pluralItems(outcome.allowedCount)}
            </Text>
            <Text style={styles.tileSub}>
              {outcome.allowedPercent === null ? "no target" : `${formatPercent(outcome.allowedPercent)} target`}
            </Text>
          </View>
        </View>
        {outcome.allowedCount !== null && (
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={styles.progressTrack}
          >
            <View
              style={[
                styles.progressFill,
                {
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
            <Text style={[styles.badge, { color: outcome.met ? HEALTHY_GAUGE_COLOUR : colours.warning }]}>
              {outcome.met
                ? "✓ Target met"
                : `✕ Over target by ${pluralItems(outcome.overBy)}`}
            </Text>
            {!outcome.met && outcome.minValueToMeet !== null && (
              <Text style={styles.hint}>
                The target is met at {outcome.minValueToMeet} {unit} or higher.
              </Text>
            )}
          </View>
        )}
      </View>
    </>
  );
};

export const createMetricEditStyles = (colours: Colours) =>
  StyleSheet.create({
    centeredView: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: "rgba(0,0,0,0.4)",
    },
    keyboardView: {
      width: "100%",
      alignItems: "center",
    },
    modalView: {
      width: "92%",
      maxWidth: 520,
      borderRadius: 12,
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
    },
    modalViewWide: {
      maxWidth: 1040,
    },
    modalViewWider: {
      width: "97%",
      maxWidth: 1560,
    },
    contentCompact: {
      padding: 14,
      gap: 10,
    },
    compactHeader: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 10,
    },
    compactTitle: {
      fontSize: 18,
      fontWeight: "700",
      color: colours.text,
    },
    chipCompact: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    chipValueCompact: {
      fontSize: 13,
      fontWeight: "600",
      color: colours.text,
    },
    chipChevron: {
      fontSize: 11,
      color: colours.text,
      opacity: 0.7,
    },
    chipPressable: {
      backgroundColor: colours.panelBackground,
    },
    chipOpen: {
      borderColor: colours.primary,
    },
    pairPanel: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      padding: 6,
      gap: 6,
    },
    pairFilter: {
      height: 30,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 6,
      paddingHorizontal: 8,
      fontSize: 13,
      color: colours.text,
    },
    pairList: {
      maxHeight: 132,
    },
    pairOptions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6,
    },
    pairOption: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 3,
    },
    pairOptionActive: {
      borderColor: colours.primary,
    },
    pairOptionText: {
      fontSize: 12,
      fontWeight: "600",
      color: colours.text,
    },
    pairOptionTextActive: {
      color: colours.primary,
    },
    headerSummary: {
      fontSize: 12,
      fontWeight: "600",
      color: colours.text,
      opacity: 0.8,
      marginLeft: "auto",
    },
    gridCompact: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
    },
    quadrantCompact: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 12,
      padding: 10,
      gap: 8,
    },
    compactStack: {
      gap: 8,
    },
    compactLabelRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "baseline",
      justifyContent: "space-between",
      gap: 6,
    },
    compactLabel: {
      fontSize: 12,
      fontWeight: "700",
      color: colours.text,
    },
    compactControlRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 8,
    },
    compactChart: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      paddingHorizontal: 8,
      paddingTop: 6,
      paddingBottom: 2,
    },
    compactCaption: {
      fontSize: 11,
      fontWeight: "600",
      color: colours.text,
    },
    compactOutcome: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      padding: 8,
      gap: 6,
    },
    compactTiles: {
      flexDirection: "row",
      gap: 12,
    },
    compactTile: {
      flex: 1,
      minWidth: 0,
    },
    compactTileValue: {
      fontSize: 15,
      fontWeight: "700",
      color: colours.text,
    },
    compactTileSub: {
      fontSize: 11,
      fontWeight: "400",
      color: colours.text,
      opacity: 0.75,
    },
    compactProgress: {
      height: 6,
      borderRadius: 3,
      overflow: "hidden",
      backgroundColor: colours.border,
    },
    compactVerdict: {
      fontSize: 12,
      fontWeight: "700",
    },
    compactVerdictHint: {
      fontSize: 11,
      fontWeight: "400",
      color: colours.text,
      opacity: 0.8,
    },
    stepperButtonDense: {
      width: 28,
      height: 28,
      borderRadius: 6,
    },
    stepperButtonTextDense: {
      fontSize: 16,
    },
    stepperInputDense: {
      minWidth: 52,
      height: 28,
      paddingHorizontal: 4,
      fontSize: 13,
    },
    presetDense: {
      paddingHorizontal: 9,
      paddingVertical: 2,
    },
    content: {
      padding: 20,
      gap: 14,
    },
    header: {
      gap: 8,
    },
    title: {
      fontSize: 20,
      fontWeight: "700",
      color: colours.text,
    },
    detail: {
      fontSize: 13,
      color: colours.text,
    },
    hint: {
      fontSize: 12,
      color: colours.text,
      opacity: 0.75,
    },
    linkButton: {
      alignSelf: "flex-start",
    },
    chipRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    chip: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 6,
    },
    chipLabel: {
      fontSize: 10,
      fontWeight: "700",
      letterSpacing: 0.6,
      color: colours.text,
      opacity: 0.65,
    },
    chipValue: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.text,
    },
    card: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 10,
      padding: 12,
      gap: 8,
    },
    cardTitle: {
      fontSize: 13,
      fontWeight: "600",
      color: colours.text,
    },
    legend: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 14,
    },
    legendItem: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    swatch: {
      width: 12,
      height: 12,
      borderRadius: 2,
    },
    swatchDashed: {
      borderWidth: 1,
      borderStyle: "dashed",
      backgroundColor: "transparent",
    },
    legendText: {
      fontSize: 12,
      color: colours.text,
    },
    controls: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 16,
    },
    controlColumn: {
      gap: 6,
    },
    stepperGroup: {
      gap: 6,
    },
    label: {
      fontSize: 13,
      fontWeight: "600",
      color: colours.text,
    },
    stepperRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    stepperButton: {
      width: 36,
      height: 36,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      alignItems: "center",
      justifyContent: "center",
    },
    stepperButtonText: {
      fontSize: 18,
      fontWeight: "600",
      color: colours.text,
    },
    stepperInput: {
      minWidth: 64,
      height: 36,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      paddingHorizontal: 8,
      textAlign: "center",
      fontSize: 15,
      color: colours.text,
    },
    stepperSuffix: {
      fontSize: 13,
      color: colours.text,
    },
    presetRow: {
      flexDirection: "row",
      gap: 6,
    },
    preset: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 999,
      paddingHorizontal: 12,
      paddingVertical: 4,
    },
    presetActive: {
      borderColor: colours.primary,
      backgroundColor: colours.primary,
    },
    presetText: {
      fontSize: 12,
      fontWeight: "600",
      color: colours.text,
    },
    presetTextActive: {
      color: colours.background,
    },
    summary: {
      fontSize: 14,
      lineHeight: 20,
      color: colours.text,
    },
    tiles: {
      flexDirection: "row",
      gap: 10,
    },
    tile: {
      flex: 1,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      padding: 10,
    },
    tileLabel: {
      fontSize: 11,
      fontWeight: "700",
      color: colours.text,
      opacity: 0.65,
    },
    tileValue: {
      fontSize: 20,
      fontWeight: "700",
      color: colours.text,
    },
    tileSub: {
      fontSize: 12,
      color: colours.text,
      opacity: 0.75,
    },
    progressTrack: {
      height: 8,
      borderRadius: 4,
      overflow: "hidden",
      backgroundColor: colours.border,
    },
    progressFill: {
      height: 8,
      borderRadius: 4,
    },
    badge: {
      fontSize: 15,
      fontWeight: "700",
    },
    error: {
      fontSize: 13,
      fontWeight: "600",
      color: colours.warning,
    },
    status: {
      fontSize: 13,
      fontStyle: "italic",
      color: colours.text,
    },
    actions: {
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: 8,
    },
    quadrantHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    quadrantTitle: {
      fontSize: 16,
      fontWeight: "700",
      color: colours.text,
    },
    quadrantUnit: {
      fontSize: 12,
      color: colours.text,
      opacity: 0.7,
    },
  });
