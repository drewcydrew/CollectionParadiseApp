import React, { useEffect, useState } from "react";
import { Modal, Platform, ScrollView, Text, TouchableWithoutFeedback, useWindowDimensions, View, Keyboard, KeyboardAvoidingView } from "react-native";
import Button from "../components/Button";
import { useTheme } from "../context/ThemeContext";
import { fetchStatistics, type StatisticsResponse } from "../api/statistics";
import type { SummaryChartType } from "./targetsSharedData";
import {
  METRIC_VALUE_UNITS,
  MetricEditor,
  createMetricEditStyles,
  useMetricEditDraft,
} from "./MetricEditor";

export { METRIC_VALUE_UNITS };

/** The unsaved edit carried over when the user switches to editing all attributes. */
export type MetricEditDraftSeed = {
  metric: SummaryChartType;
  value: number;
  targetText: string;
};

type Props = {
  visible: boolean;
  metricLabel: string;
  metric: SummaryChartType;
  collectionCode: string;
  libraryCode: string;
  serverlessUrl: string;
  currentValue: number | null;
  unhealthyTargetPercent: number | null;
  onSave: (value: number, thresholdValue?: number) => Promise<void>;
  onClose: () => void;
  /** When provided, a link switches to the editor for all four attributes. */
  onEditAll?: (draft: MetricEditDraftSeed) => void;
};

const METRIC_DESCRIPTIONS: Record<SummaryChartType, string> = {
  grubby: "Total checkouts per item",
  dead: "Months since the item was last used",
  doa: "Months since the item was added, with no use",
  age: "Months since the item was added",
};

const MetricValueEditModal: React.FC<Props> = ({
  visible,
  metricLabel,
  metric,
  collectionCode,
  libraryCode,
  serverlessUrl,
  currentValue,
  unhealthyTargetPercent,
  onSave,
  onClose,
  onEditAll,
}) => {
  const { colours } = useTheme();
  const { height: windowHeight } = useWindowDimensions();
  const styles = createMetricEditStyles(colours);
  const [stats, setStats] = useState<StatisticsResponse | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const unit = METRIC_VALUE_UNITS[metric];
  const draft = useMetricEditDraft({
    metric,
    stats,
    currentValue,
    unhealthyTargetPercent,
    resetKey: `${visible}|${metric}|${libraryCode}|${collectionCode}`,
    onEdit: () => setError(null),
  });

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setStats(null);
    setStatsError(null);
    setError(null);
    setSaving(false);
    fetchStatistics(serverlessUrl, { libraryCode, collectionCode })
      .then((response) => {
        if (!cancelled) setStats(response);
      })
      .catch((loadError) => {
        if (!cancelled) setStatsError(loadError instanceof Error ? loadError.message : "Could not load statistics.");
      });
    return () => {
      cancelled = true;
    };
  }, [visible, metric, libraryCode, collectionCode, serverlessUrl, currentValue, unhealthyTargetPercent]);

  const handleApply = async () => {
    setError(null);
    setSaving(true);
    try {
      await onSave(draft.selected, draft.targetChanged ? draft.draftTarget ?? undefined : undefined);
      onClose();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save the attribute value.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal animationType="fade" transparent visible={visible} onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <View style={styles.centeredView}>
          <TouchableWithoutFeedback>
            <KeyboardAvoidingView
              behavior={Platform.OS === "ios" ? "padding" : "height"}
              style={styles.keyboardView}
            >
              <View style={styles.modalView} accessibilityRole="alert">
                <ScrollView
                  style={{ maxHeight: windowHeight * 0.88 }}
                  contentContainerStyle={styles.content}
                  keyboardShouldPersistTaps="handled"
                >
                  <View style={styles.header}>
                    <Text style={styles.title}>Set {metricLabel} target</Text>
                    <Text style={styles.detail}>
                      Choose when an item counts as unhealthy, and how much of the collection may be unhealthy.
                    </Text>
                    <View style={styles.chipRow}>
                      <View style={styles.chip}>
                        <Text style={styles.chipLabel}>LIBRARY</Text>
                        <Text style={styles.chipValue}>{libraryCode || "All"}</Text>
                      </View>
                      <View style={styles.chip}>
                        <Text style={styles.chipLabel}>COLLECTION</Text>
                        <Text style={styles.chipValue}>{collectionCode}</Text>
                      </View>
                      <View style={styles.chip}>
                        <Text style={styles.chipLabel}>ATTRIBUTE</Text>
                        <Text style={styles.chipValue}>{metricLabel} · {unit}</Text>
                      </View>
                    </View>
                    <Text style={styles.hint}>{METRIC_DESCRIPTIONS[metric]}.</Text>
                    {onEditAll && (
                      <Button
                        label="Edit all 4 attributes"
                        icon="grid-outline"
                        variant="ghost"
                        size="sm"
                        disabled={saving}
                        onPress={() => onEditAll({
                          metric,
                          value: draft.selected,
                          targetText: draft.targetInput,
                        })}
                        accessibilityLabel="Edit all four attributes for this collection"
                        style={styles.linkButton}
                      />
                    )}
                  </View>
                  {statsError && <Text style={styles.error}>{statsError}</Text>}
                  {!statsError && !stats && <Text style={styles.status}>Loading statistics...</Text>}
                  {stats && draft.distribution && draft.outcome && (
                    <MetricEditor
                      draft={draft}
                      stats={stats}
                      metricLabel={metricLabel}
                      metric={metric}
                      collectionCode={collectionCode}
                      libraryCode={libraryCode}
                      unhealthyTargetPercent={unhealthyTargetPercent}
                      saving={saving}
                      colours={colours}
                      styles={styles}
                    />
                  )}
                  {error && <Text style={styles.error}>{error}</Text>}
                  {saving && <Text style={styles.status}>Saving...</Text>}
                  <View style={styles.actions}>
                    <Button label="Cancel" size="sm" onPress={onClose} accessibilityLabel="Cancel attribute value update" />
                    <Button
                      label={saving ? "Saving..." : "Apply"}
                      size="sm"
                      onPress={handleApply}
                      disabled={saving || !stats || !draft.targetValid || (!draft.valueChanged && !draft.targetChanged)}
                      accessibilityLabel="Apply attribute value update"
                    />
                  </View>
                </ScrollView>
              </View>
            </KeyboardAvoidingView>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

export default MetricValueEditModal;
