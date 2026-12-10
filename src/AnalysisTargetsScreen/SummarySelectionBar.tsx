import React from "react";
import { Platform, Pressable, Text, View } from "react-native";
import Button from "../components/Button";
import type { SummaryChartType } from "./targetsSharedData";
import { LABELS } from "./TargetsSummaryGaugeCards";
import type { GaugeStyles } from "./TargetsSummaryGaugeCards";
import { NO_COLLECTIONS } from "./unhealthyCascade";

export type SectionCount = { shown: number; total: number; over: number; healthy: number };

type Props = {
  themed: GaugeStyles;
  libraries: string[];
  collections: string[];
  selectedMetrics: SummaryChartType[];
  allMetricsSelected: boolean;
  hasSelections: boolean;
  hideHealthy: boolean;
  counts: { libraries: SectionCount; metrics: SectionCount; collections: SectionCount };
  onToggleLibrary: (code: string) => void;
  onToggleCollection: (code: string) => void;
  onToggleMetric: (metric: SummaryChartType) => void;
  onToggleHideHealthy: () => void;
  onSelectUnhealthy: () => void;
  canSelectUnhealthy: boolean;
  onClear: () => void;
  onEditBatch: () => void;
  canEditBatch: boolean;
  /** One line stating what the targeting covers, e.g. "2 libraries × 3 collections · Grubby". */
  scopeText: string;
  /** What to do next, based on the current targeting. */
  guideText: string;
  editLimitsLabel: string;
  /** Why Edit limits is unavailable, or a note on what it will cover when it is available. */
  editLimitsNote: string | null;
  onCreateCrop: () => void;
  canCreateCrop: boolean;
  cropLabel: string;
  /** Why Create crop is unavailable. */
  cropNote: string | null;
  /** Result of the last card Edit press that could not open an editor. */
  actionNotice?: string | null;
};

const plural = (count: number, singular: string, pluralForm: string) =>
  `${count.toLocaleString()} ${count === 1 ? singular : pluralForm}`;

/**
 * Targeting chips choose which items are counted (every card's numbers update). Actions then act on the
 * targets: target the unhealthy cards, hide healthy cards (view only), edit limits or create a crop.
 */
const SummarySelectionBar: React.FC<Props> = ({
  themed,
  libraries,
  collections,
  selectedMetrics,
  allMetricsSelected,
  hasSelections,
  hideHealthy,
  counts,
  onToggleLibrary,
  onToggleCollection,
  onToggleMetric,
  onToggleHideHealthy,
  onSelectUnhealthy,
  canSelectUnhealthy,
  onClear,
  onEditBatch,
  canEditBatch,
  scopeText,
  guideText,
  editLimitsLabel,
  editLimitsNote,
  onCreateCrop,
  canCreateCrop,
  cropLabel,
  cropNote,
  actionNotice = null,
}) => {
  const group = (
    label: string,
    singular: string,
    values: string[],
    format: (value: string) => string,
    onRemove: (value: string) => void,
  ) => (
    <View key={label} testID={`summary-selection-${label.toLowerCase().replace(/\s+/g, "-")}`} style={themed.selectionGroup}>
      <Text style={themed.selectionGroupLabel}>{label}:</Text>
      {values.length === 0 ? (
        <Text style={themed.selectionAll}>All</Text>
      ) : values.map((value) => (
        <Pressable
          key={value}
          onPress={() => onRemove(value)}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${singular} ${format(value)} from the targets`}
          style={themed.selectionChip}
        >
          <Text style={themed.selectionChipText}>{format(value)} ×</Text>
        </Pressable>
      ))}
    </View>
  );
  const hiddenDetail =
    `${plural(counts.libraries.healthy, "library", "libraries")} · ` +
    `${plural(counts.metrics.healthy, "health attribute", "health attributes")} · ` +
    `${plural(counts.collections.healthy, "collection", "collections")}`;

  const displayHint = (hideHealthy
    ? `Hiding ${hiddenDetail} within target. Targeted cards stay visible.`
    : `Would hide ${hiddenDetail} within target.`) + " Only changes what you see; numbers stay the same.";

  return (
    <View testID="summary-selection-bar" style={themed.selectionBar}>
      <View style={themed.selectionRow}>
        <Text accessibilityRole="header" style={themed.selectionLabel}>Targeting</Text>
        <Text style={themed.selectionHint}>
          Choose what to count. Every card's numbers update to match.
        </Text>
      </View>
      <View style={themed.selectionRow}>
        {group("Libraries", "library", libraries, (value) => value, onToggleLibrary)}
        {group("Health attributes", "health attribute", allMetricsSelected ? [] : selectedMetrics,
          (value) => LABELS[value as SummaryChartType],
          (value) => onToggleMetric(value as SummaryChartType))}
        {group("Collections", "collection", collections, (value) => value === NO_COLLECTIONS ? "None" : value, onToggleCollection)}
        {hasSelections && (
          <Button label="Clear targeting" icon="close-circle" variant="secondary" size="sm"
            onPress={onClear}
            accessibilityLabel="Clear library, collection, and health attribute targets" />
        )}
      </View>
      <View style={themed.selectionDivider} />
      <View style={themed.selectionRow}>
        <Text accessibilityRole="header" style={themed.selectionLabel}>Actions</Text>
        <Text testID="summary-scope-line" style={[themed.selectionChipText, { flexShrink: 1 }]}>{scopeText}</Text>
      </View>
      <View testID="summary-targeting-hint" accessibilityHint={guideText} style={themed.selectionRow}>
        <Button label="Target unhealthy items" icon="flag" variant="secondary" size="sm"
          onPress={onSelectUnhealthy}
          disabled={!canSelectUnhealthy}
          accessibilityLabel="Target the unhealthy libraries, health attributes and collections"
          accessibilityHint={guideText}
          {...(Platform.OS === "web" ? { title: guideText } : {})} />
        <Pressable
          testID="summary-display-hint"
          onPress={onToggleHideHealthy}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: hideHealthy }}
          accessibilityLabel="Hide healthy libraries, health attributes and collections"
          accessibilityHint={displayHint}
          {...(Platform.OS === "web" ? { title: displayHint } : {})}
          style={themed.filterCheckbox}
        >
          <View style={[themed.checkbox, hideHealthy && themed.checkboxChecked]}>
            {hideHealthy && <Text style={themed.checkboxMark}>x</Text>}
          </View>
          <Text style={themed.selectionChipText}>Hide healthy items</Text>
        </Pressable>
        <Button label={editLimitsLabel} icon="create-outline" variant="primary" size="sm"
          onPress={onEditBatch}
          disabled={!canEditBatch}
          accessibilityLabel="Edit limits for the targeted libraries and collections"
          {...(editLimitsNote ? {
            accessibilityHint: editLimitsNote,
            ...(Platform.OS === "web" ? { title: editLimitsNote } : {}),
          } : {})} />
        <Button label={cropLabel} icon="leaf-outline" variant="primary" size="sm"
          onPress={onCreateCrop}
          disabled={!canCreateCrop}
          accessibilityLabel="Create a crop from the targeted items"
          {...(cropNote ? {
            accessibilityHint: cropNote,
            ...(Platform.OS === "web" ? { title: cropNote } : {}),
          } : {})} />
      </View>
      {actionNotice !== null && (
        <Text testID="summary-action-notes" style={themed.selectionHint}>{actionNotice}</Text>
      )}
    </View>
  );
};


export default SummarySelectionBar;
