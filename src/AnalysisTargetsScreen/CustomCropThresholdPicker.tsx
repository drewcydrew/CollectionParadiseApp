import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../context/ThemeContext";
import { fetchStatistics, type StatisticsResponse } from "../api/statistics";
import ButtonGroup from "../components/ButtonGroup";
import Chip from "../components/Chip";
import { RangeSlider } from "../CultivateScreen/CustomSilder";
import { MAX_EXPORT_ITEMS, getCropLimitReason, getExportLimitReason } from "./cropSizeLimit";
import {
  METRIC_VALUE_UNITS,
  Stepper,
  createMetricEditStyles,
  getMetricDistribution,
  pluralItems,
} from "./MetricEditor";
import {
  formatThresholdDate,
  fromDisplayValue,
  groupDistributionByYear,
  toDisplayValue,
  unitForMode,
  type ThresholdDisplayMode,
} from "./cropThresholdUnits";
import type { SummaryChartType } from "./targetsSharedData";

export type CustomCropSelection = {
  threshold: number;
  count: number;
  /** Null when the count is over the crop limit, so the crop cannot be saved. */
  limitReason: string | null;
};

type Props = {
  serverlessUrl: string;
  metric: SummaryChartType;
  metricLabel: string;
  libraries: string[];
  collections: string[];
  /** Starting threshold, normally the average stored target for the crop scope. */
  initialThreshold: number;
  onChange: (selection: CustomCropSelection | null) => void;
  /** When true the dialog offers a spreadsheet export, so only selections over the export cap are flagged here. */
  exportAvailable?: boolean;
};

const countAtOrAbove = (distribution: [number, number][], threshold: number): number =>
  distribution.reduce((total, [value, count]) => (value >= threshold ? total + count : total), 0);

/** Picks a threshold for a custom crop from the statistics of the selected libraries and collections. Never saves targets. */
const CustomCropThresholdPicker: React.FC<Props> = ({
  serverlessUrl,
  metric,
  metricLabel,
  libraries,
  collections,
  initialThreshold,
  onChange,
  exportAvailable = false,
}) => {
  const { colours } = useTheme();
  const styles = createMetricEditStyles(colours);
  const [stats, setStats] = useState<StatisticsResponse | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [threshold, setThreshold] = useState(initialThreshold);
  const [thresholdInput, setThresholdInput] = useState<string | null>(null);
  const [displayMode, setDisplayMode] = useState<ThresholdDisplayMode>("months");
  const isTimeBased = metric !== "grubby";
  const mode: ThresholdDisplayMode = isTimeBased ? displayMode : "months";
  const unit = unitForMode(METRIC_VALUE_UNITS[metric], mode);
  const sliderUnit = mode === "date" ? "" : unit;
  const librariesKey = libraries.join(",");
  const collectionsKey = collections.join(",");

  useEffect(() => {
    let cancelled = false;
    setStats(null);
    setStatsError(null);
    setThreshold(initialThreshold);
    setThresholdInput(null);
    fetchStatistics(serverlessUrl, {
      libraryCode: librariesKey || undefined,
      collectionCode: collectionsKey || undefined,
    })
      .then((response) => {
        if (!cancelled) setStats(response);
      })
      .catch((loadError) => {
        if (!cancelled) setStatsError(loadError instanceof Error ? loadError.message : "Could not load statistics.");
      });
    return () => {
      cancelled = true;
    };
  }, [serverlessUrl, librariesKey, collectionsKey, metric]);

  const distribution = useMemo(
    () => (stats ? getMetricDistribution(metric, stats) : null),
    [stats, metric],
  );
  const sliderMax = distribution
    ? Math.max(1, initialThreshold, ...distribution.map(([value]) => value))
    : 0;
  const displayMax = Math.max(1, toDisplayValue(sliderMax, mode));
  const displayThreshold = toDisplayValue(threshold, mode);
  const count = distribution ? countAtOrAbove(distribution, threshold) : 0;
  const limitReason = distribution ? getCropLimitReason(count) : null;

  useEffect(() => {
    if (!distribution) {
      onChange(null);
      return;
    }
    onChange({ threshold, count, limitReason });
  }, [distribution, threshold, count, limitReason]);

  const updateThreshold = (nextDisplay: number) => {
    const clamped = Math.min(displayMax, Math.max(0, Math.round(nextDisplay)));
    setThreshold(fromDisplayValue(clamped, mode));
    setThresholdInput(null);
  };

  const handleThresholdInput = (text: string) => {
    const digits = text.replace(/[^0-9]/g, "");
    setThresholdInput(digits);
    if (digits !== "") updateThreshold(Number(digits));
  };

  const yearDistribution = useMemo(
    () => (distribution && mode === "years" ? groupDistributionByYear(distribution) : distribution),
    [distribution, mode],
  );

  if (statsError) return <Text style={styles.error}>{statsError}</Text>;
  if (!distribution || !stats) return <Text style={styles.status}>Loading statistics...</Text>;

  const scopeLabel = [
    libraries.length ? libraries.join(", ") : "All libraries",
    collections.length ? collections.join(", ") : "all collections",
  ].join(" / ");

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>
        {pluralItems(stats.count)} in {scopeLabel}, by {unit}
      </Text>
      {isTimeBased ? (
        <View style={localStyles.unitToggleRow}>
          <ButtonGroup style={localStyles.unitToggleGroup}>
            <Chip
              label="Months"
              selected={mode === "months"}
              accessibilityRole="tab"
              onPress={() => setDisplayMode("months")}
            />
            <Chip
              label="Years"
              selected={mode === "years"}
              accessibilityRole="tab"
              onPress={() => setDisplayMode("years")}
            />
            <Chip
              label="Date"
              selected={mode === "date"}
              accessibilityRole="tab"
              onPress={() => setDisplayMode("date")}
            />
          </ButtonGroup>
        </View>
      ) : null}
      <RangeSlider
        label={`${metricLabel} crop threshold`}
        hideLabel
        value={String(displayThreshold)}
        onValueChange={(text) => updateThreshold(Number(text))}
        onLiveValueChange={(text) => updateThreshold(Number(text))}
        placeholder=""
        min={0}
        max={displayMax}
        step={1}
        unit={sliderUnit}
        formatValue={mode === "date" ? (months: number) => formatThresholdDate(months, new Date()) : undefined}
        distributionData={yearDistribution ?? []}
        showBackground
        showPercentageMarkers={false}
      />
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: colours.border }]} />
          <Text style={styles.legendText}>Not in crop</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: colours.primary }]} />
          <Text style={styles.legendText}>
            In crop (≥{" "}
            {mode === "date"
              ? formatThresholdDate(threshold, new Date())
              : `${displayThreshold} ${unit}`})
          </Text>
        </View>
      </View>
      <Stepper
        label="Crop items at or above"
        value={thresholdInput ?? String(displayThreshold)}
        suffix={unit}
        accessibilityLabel={`${metricLabel} crop threshold`}
        editable
        onChangeText={handleThresholdInput}
        onStep={(delta) => updateThreshold(displayThreshold + delta)}
        onBlur={() => setThresholdInput(null)}
        styles={styles}
      />
      <Text style={styles.summary}>
        {pluralItems(count)} would be included. Endpoint targets are not changed.
      </Text>
      {exportAvailable
        ? count > MAX_EXPORT_ITEMS ? <Text style={styles.error}>{getExportLimitReason(count)}</Text> : null
        : limitReason ? <Text style={styles.error}>{limitReason}</Text> : null}
    </View>
  );
};

const localStyles = StyleSheet.create({
  unitToggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    marginBottom: 6,
  },
  unitToggleGroup: {
    alignSelf: "flex-start",
  },
});

export default CustomCropThresholdPicker;
