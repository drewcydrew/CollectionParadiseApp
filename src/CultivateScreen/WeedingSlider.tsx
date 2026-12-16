import React, { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { RangeSlider } from "./CustomSilder";
import {
  buildAgeDateLabel,
  formatMonthYear,
  monthsAgoToDate,
} from "./ageDateUtils";
import {
  WEED_TYPE_HINTS,
  WEED_TYPE_LABELS,
  WeedingFilter,
} from "./weedingFilters";
import type { WeedingStatistics } from "./useWeedingStatistics";
import { WeedType } from "../types/types";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import ButtonGroup from "../components/ButtonGroup";
import { IconButton } from "../components/Button";
import Chip from "../components/Chip";

type TimeDisplayMode = "months" | "years" | "date";

const TIME_DISPLAY_MODES: { label: string; value: TimeDisplayMode }[] = [
  { label: "Months", value: "months" },
  { label: "Years", value: "years" },
  { label: "Date", value: "date" },
];

/** Longest age the created-date sliders show, in months. */
const MAX_AGE_MONTHS = 360;

const LABELS: Record<WeedType, { prefix: string; any: string; suffix: string }> = {
  grubby: { prefix: "Borrowed: ", any: "Any amount", suffix: "times" },
  dead: { prefix: "Last active: ", any: "Any time", suffix: "ago" },
  tooold: { prefix: "Age: ", any: "Any age", suffix: "old" },
  doa: { prefix: "Never borrowed, created: ", any: "Any time", suffix: "ago" },
};

type Distribution = [number, number][];

/** Sums a [month, count][] distribution into [year, count][]. */
const groupByYear = (data: Distribution): Distribution => {
  const years = new Map<number, number>();
  for (const [month, count] of data) {
    const year = Math.floor(month / 12);
    years.set(year, (years.get(year) ?? 0) + count);
  }
  return Array.from(years.entries()).sort(([a], [b]) => a - b);
};

const getSliderData = (
  type: WeedType,
  { stats, inactivityStats, isWholeScope }: WeedingStatistics,
): { distribution: Distribution; max: number } => {
  if (type === "grubby") {
    return {
      distribution: stats?.charges_distribution ?? [],
      max: stats?.max_charges || 100,
    };
  }
  if (type === "dead") {
    return {
      distribution: inactivityStats?.inactivity_distribution ?? [],
      max: inactivityStats?.max_inactive_months || 100,
    };
  }
  const oldest = stats ? (stats.max_age_months ?? 0) : 240;
  return {
    // Unless they cover the whole scope, the statistics are already limited to items
    // never borrowed when Dead on Arrival is used
    distribution:
      (type === "doa" && isWholeScope
        ? stats?.doa_months_distribution
        : stats?.age_months_distribution) ?? [],
    max: Math.min(oldest < 12 ? 24 : oldest, MAX_AGE_MONTHS),
  };
};

interface WeedingSliderProps {
  filter: WeedingFilter;
  statistics: WeedingStatistics;
  /** Shown beside the name in place of the usual hint, so the slider doesn't move. */
  note?: string;
  onChange: (patch: { min?: string; max?: string }) => void;
  onRemove: () => void;
  onScrollDisable?: () => void;
  onScrollEnable?: () => void;
}

/** One weeding filter: its name, range slider, time units and remove button. */
const WeedingSlider: React.FC<WeedingSliderProps> = ({
  filter,
  statistics,
  note,
  onChange,
  onRemove,
  onScrollDisable,
  onScrollEnable,
}) => {
  const { type, min, max } = filter;
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  // Display only: filters are always held in months
  const [displayMode, setDisplayMode] = useState<TimeDisplayMode>("months");

  const isTime = type !== "grubby";
  const inYears = isTime && displayMode === "years";
  const toShown = (value: number) => (inYears ? Math.floor(value / 12) : value);
  const toStored = (value: string) =>
    String(Math.max(0, Math.round(Number(value) * (inYears ? 12 : 1))));

  const data = getSliderData(type, statistics);
  const minValue = parseInt(min, 10) || 0;
  const maxValue = max === "" ? null : parseInt(max, 10) || 0;
  // Other filters can narrow the data to less than the range already chosen here
  const sliderMax = Math.max(
    toShown(Math.max(data.max, minValue, maxValue ?? 0)),
    1,
  );
  const shownMin = toShown(minValue);
  const shownMax = maxValue === null ? null : toShown(maxValue);

  const { prefix, any, suffix } = LABELS[type];
  const unit = isTime ? `${inYears ? "years" : "months"} ${suffix}` : suffix;

  const getLabel = () => {
    if (isTime && displayMode === "date") {
      return buildAgeDateLabel(prefix, prefix + any, minValue, maxValue ?? 0, new Date());
    }
    if (shownMin > 0 && shownMax !== null) {
      return `${prefix}Between ${shownMin} and ${shownMax} ${unit}`;
    }
    if (shownMin > 0) return `${prefix}At least ${shownMin} ${unit}`;
    if (shownMax !== null) return `${prefix}At most ${shownMax} ${unit}`;
    return prefix + any;
  };
  const label = getLabel();
  const name = WEED_TYPE_LABELS[type];

  return (
    <View style={themedStyles.card}>
      <View style={themedStyles.header}>
        <Text style={themedStyles.name}>
          {name}
          <Text style={themedStyles.hint}> ({note ?? WEED_TYPE_HINTS[type]})</Text>
        </Text>
        {statistics.loading && (
          <ActivityIndicator
            size="small"
            color={colours.primary}
            accessibilityLabel={`Updating ${name} range`}
          />
        )}
        <View style={themedStyles.headerControls}>
          {isTime && (
            <ButtonGroup>
              {TIME_DISPLAY_MODES.map((mode) => (
                <Chip
                  key={mode.value}
                  label={mode.label}
                  selected={displayMode === mode.value}
                  accessibilityRole="tab"
                  onPress={() => setDisplayMode(mode.value)}
                />
              ))}
            </ButtonGroup>
          )}
          <IconButton
            icon="close"
            accessibilityLabel={`Remove ${name} filter`}
            size="sm"
            variant="ghost"
            onPress={onRemove}
          />
        </View>
      </View>

      <RangeSlider
        label={label}
        placeholder={label}
        value={String(shownMin)}
        onValueChange={(value) => onChange({ min: toStored(value) })}
        maxValue={shownMax === null ? "" : String(shownMax)}
        // The end of the track means no upper limit
        onMaxValueChange={(value) =>
          onChange({
            max: value === "" || Number(value) >= sliderMax ? "" : toStored(value),
          })
        }
        showMaxSlider
        min={0}
        max={sliderMax}
        step={1}
        unit={isTime && displayMode === "date" ? "" : unit}
        formatValue={
          isTime && displayMode === "date"
            ? (months) => formatMonthYear(monthsAgoToDate(months, new Date()))
            : undefined
        }
        showBackground
        distributionData={
          inYears ? groupByYear(data.distribution) : data.distribution
        }
        onScrollDisable={onScrollDisable}
        onScrollEnable={onScrollEnable}
      />
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    card: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingTop: 8,
      paddingBottom: 14, // the slider's axis labels extend below it
    },
    header: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 8,
      minHeight: 36,
      marginBottom: 4,
    },
    name: {
      fontSize: 15,
      fontWeight: "600",
      color: colours.text,
    },
    hint: {
      fontSize: 13,
      fontWeight: "400",
      color: colours.textSecondary,
    },
    headerControls: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      marginLeft: "auto",
    },
  });

export default WeedingSlider;
