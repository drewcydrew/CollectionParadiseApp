import React, { useEffect, useRef, useState } from "react";
import { Modal, Platform, ScrollView, Text, TouchableWithoutFeedback, useWindowDimensions, View, Keyboard, KeyboardAvoidingView } from "react-native";
import Button from "../components/Button";
import { useTheme } from "../context/ThemeContext";
import { fetchStatistics, type StatisticsResponse } from "../api/statistics";
import {
  METRIC_VALUE_UNITS,
  WITHIN_ALLOWANCE_COLOUR,
  createMetricEditStyles,
  useMetricEditDraft,
} from "./MetricEditor";
import CompactMetricEditor from "./CompactMetricEditor";
import { PairSelectPanel, PairSelectTrigger } from "./PairSelect";
import type { MetricEditDraftSeed } from "./MetricValueEditModal";
import { EDIT_METRIC_ORDER } from "./metricEditSave";
import type { MetricSaveResult } from "./metricEditSave";
import {
  combineStatistics,
  diffPairEdits,
  getBatchPairs,
  getCollectionOptions,
  getLibraryOptions,
  pairKey,
} from "./metricEditPairs";
import type { BatchSelection, EditPair, PairBaseline, PairEdit, PairEditState, PairMetricChange } from "./metricEditPairs";
import { LABELS, METRIC_COLOUR_KEYS } from "./TargetsSummaryGaugeCards";
import { chipValue, describeCoverage } from "./targetingGuide";
import type { HealthyItemsMetricKey } from "../api/targetsCharts";

type Props = {
  visible: boolean;
  /** The pair the editor opens on. */
  collectionCode: string;
  libraryCode: string;
  serverlessUrl: string;
  /** Saved value and target of every attribute for the opening pair. */
  values: PairBaseline;
  /** Saved values of any other pair, read the first time it is opened. */
  getValues: (libraryCode: string, collectionCode: string) => PairBaseline;
  /** Every library/collection pair the user can switch between. */
  pairs: EditPair[];
  /** An unsaved edit from the single-attribute editor to start from. */
  seed?: MetricEditDraftSeed | null;
  /** A batch to open with already selected; the opening pair must be in it. */
  initialBatch?: BatchSelection | null;
  /** The attributes to show editors for; defaults to all four. A "Show all 4 attributes" link reveals the rest. */
  metrics?: HealthyItemsMetricKey[];
  onSave: (changes: PairMetricChange[]) => Promise<MetricSaveResult<PairMetricChange>>;
  onClose: () => void;
};

const TWO_COLUMN_MIN_WIDTH = 760;
const FOUR_COLUMN_MIN_WIDTH = 1500;

/** Number of quadrants per row for a window width; fewer shown attributes need fewer columns. */
export const getQuadrantColumns = (windowWidth: number, shownCount = 4): 1 | 2 | 4 => {
  const columns = windowWidth >= FOUR_COLUMN_MIN_WIDTH ? 4 : windowWidth >= TWO_COLUMN_MIN_WIDTH ? 2 : 1;
  return shownCount <= 1 ? 1 : shownCount === 2 ? (columns === 1 ? 1 : 2) : columns;
};

const QUADRANT_BASIS = { 1: "100%", 2: "48%", 4: "24%" } as const;

/** Allowed percentage text for a saved value; blank means no allowed percentage. */
const defaultTargetText = (saved: PairBaseline[HealthyItemsMetricKey]): string =>
  saved.targetPercent === null ? "" : String(saved.targetPercent);

const unique = (values: string[]): string[] => Array.from(new Set(values));

const describePairs = (
  items: Array<{ libraryCode: string; collectionCode: string; metric: HealthyItemsMetricKey; detail?: string }>,
  includePair: boolean,
): string => {
  const groups = new Map<string, string[]>();
  for (const item of items) {
    const label = includePair ? `${item.libraryCode} / ${item.collectionCode}: ` : "";
    groups.set(label, [...(groups.get(label) ?? []), `${LABELS[item.metric]}${item.detail ? ` (${item.detail})` : ""}`]);
  }
  return Array.from(groups.entries()).map(([label, names]) => `${label}${names.join(", ")}`).join("; ");
};

const describeSaveFailure = (result: MetricSaveResult<PairMetricChange>): string => {
  const keys = new Set([...result.saved, ...result.failed.map(({ change }) => change)]
    .map((change) => pairKey(change.libraryCode, change.collectionCode)));
  const includePair = keys.size > 1;
  const saved = describePairs(result.saved, includePair);
  const failed = describePairs(
    result.failed.map(({ change, message }) => ({ ...change, detail: message })),
    includePair,
  );
  return `${saved ? `Saved ${saved}. ` : ""}Could not save ${failed}.`;
};

const AllMetricsEditModal: React.FC<Props> = ({
  visible,
  collectionCode,
  libraryCode,
  serverlessUrl,
  values,
  getValues,
  pairs,
  seed = null,
  initialBatch = null,
  metrics = EDIT_METRIC_ORDER,
  onSave,
  onClose,
}) => {
  const { colours } = useTheme();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const styles = createMetricEditStyles(colours);
  const openingKey = pairKey(libraryCode, collectionCode);
  const initialEdits = (): PairEditState => seed
    ? { [openingKey]: { pair: { libraryCode, collectionCode }, metrics: { [seed.metric]: { value: seed.value, targetText: seed.targetText } } } }
    : {};

  const [current, setCurrent] = useState<EditPair>({ libraryCode, collectionCode });
  const [baselines, setBaselines] = useState<Record<string, PairBaseline>>({ [openingKey]: values });
  const [edits, setEdits] = useState<PairEditState>(initialEdits);
  const [statsByPair, setStatsByPair] = useState<Record<string, StatisticsResponse>>({});
  const [statsError, setStatsError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [openSelect, setOpenSelect] = useState<"library" | "collection" | null>(null);
  // Batch mode: the libraries and collections whose existing pairs all receive the same edits.
  const [batch, setBatch] = useState<BatchSelection | null>(null);
  // Allowed percentage text typed in batch mode, copied to every batch pair. Missing means each pair keeps its own.
  const [batchTargets, setBatchTargets] = useState<Partial<Record<HealthyItemsMetricKey, string>>>({});
  const [showAll, setShowAll] = useState(false);
  const currentKey = pairKey(current.libraryCode, current.collectionCode);
  const statsCacheRef = useRef(statsByPair);
  statsCacheRef.current = statsByPair;
  // The last loaded statistics, kept on screen while a new selection loads so the layout does not change.
  const lastStatsRef = useRef<StatisticsResponse | null>(null);
  const initialRef = useRef({ values, seed, openingKey, pairs, initialBatch });
  initialRef.current = { values, seed, openingKey, pairs, initialBatch };
  const getValuesRef = useRef(getValues);
  getValuesRef.current = getValues;

  // Opening the editor on a different pair starts from that pair's values with nothing edited.
  useEffect(() => {
    if (!visible) return;
    const { values: openingValues, seed: openingSeed, openingKey: key, pairs: shownPairs, initialBatch: startBatch } = initialRef.current;
    const openingPair = { libraryCode, collectionCode };
    setCurrent(openingPair);
    // Every pre-selected pair needs its saved values before edits can be mirrored to it.
    const startingBaselines: Record<string, PairBaseline> = { [key]: openingValues };
    if (startBatch) {
      for (const pair of getBatchPairs(shownPairs, startBatch.libraries, startBatch.collections, openingPair)) {
        const pairKeyValue = pairKey(pair.libraryCode, pair.collectionCode);
        if (!startingBaselines[pairKeyValue]) startingBaselines[pairKeyValue] = getValuesRef.current(pair.libraryCode, pair.collectionCode);
      }
    }
    setBaselines(startingBaselines);
    setEdits(openingSeed
      ? { [key]: { pair: { libraryCode, collectionCode }, metrics: { [openingSeed.metric]: { value: openingSeed.value, targetText: openingSeed.targetText } } } }
      : {});
    setStatsByPair({});
    lastStatsRef.current = null;
    setStatsError(null);
    setError(null);
    setSaving(false);
    setOpenSelect(null);
    setBatch(startBatch);
    setBatchTargets({});
    setShowAll(false);
  }, [visible, libraryCode, collectionCode]);

  const baseline = baselines[currentKey] ?? getValues(current.libraryCode, current.collectionCode);
  const currentEdits = edits[currentKey]?.metrics ?? {};

  const batchPairs = batch ? getBatchPairs(pairs, batch.libraries, batch.collections, current) : [current];
  const keyOf = (pair: EditPair) => pairKey(pair.libraryCode, pair.collectionCode);

  // Statistics are fetched once per pair and kept while the editor is open. A batch needs every pair it covers.
  const pairsToLoad = batch ? batchPairs : [current];
  const loadKey = pairsToLoad.map(keyOf).join(",");
  useEffect(() => {
    if (!visible) return;
    for (const pair of pairsToLoad) {
      const key = keyOf(pair);
      if (statsCacheRef.current[key]) continue;
      setStatsError(null);
      fetchStatistics(serverlessUrl, { libraryCode: pair.libraryCode, collectionCode: pair.collectionCode })
        .then((response) => setStatsByPair((previous) => ({ ...previous, [key]: response })))
        .catch((loadError) => setStatsError(loadError instanceof Error ? loadError.message : "Could not load statistics."));
    }
  }, [visible, loadKey, serverlessUrl]);

  // In batch mode the previews show the combined statistics of every batch pair, once they have all loaded.
  const loadedBatchStats = batch
    ? batchPairs.map((pair) => statsByPair[keyOf(pair)]).filter((item): item is StatisticsResponse => item !== undefined)
    : [];
  const freshStats = batch
    ? (loadedBatchStats.length === batchPairs.length ? combineStatistics(loadedBatchStats) : null)
    : statsByPair[currentKey] ?? null;
  if (freshStats) lastStatsRef.current = freshStats;
  const stats = freshStats ?? lastStatsRef.current;
  const statsLoading = freshStats === null;

  const setEdit = (metric: HealthyItemsMetricKey, edit: PairEdit) => {
    // The slider always reports the target text, so a target only counts as changed when it differs from what was shown.
    const shownTarget = currentEdits[metric]?.targetText ?? defaultTargetText(baseline[metric]);
    const targetTouched = edit.targetText !== shownTarget;
    const targets = targetTouched ? { ...batchTargets, [metric]: edit.targetText } : batchTargets;
    if (targetTouched) setBatchTargets(targets);
    const otherTargetText = targets[metric] ?? "";
    setEdits((previous) => {
      const next = { ...previous };
      for (const pair of batchPairs) {
        const key = keyOf(pair);
        const pairEdit = key === currentKey ? edit : { value: edit.value, targetText: otherTargetText };
        next[key] = { pair, metrics: { ...previous[key]?.metrics, [metric]: pairEdit } };
      }
      return next;
    });
    setError(null);
  };
  const useQuadrantDraft = (metric: HealthyItemsMetricKey) => useMetricEditDraft({
    metric,
    stats,
    currentValue: baseline[metric].value,
    unhealthyTargetPercent: baseline[metric].targetPercent,
    resetKey: `${visible}|${currentKey}`,
    edit: currentEdits[metric],
    onEditChange: (edit) => setEdit(metric, edit),
  });
  const drafts = {
    doa: useQuadrantDraft("doa"),
    dead: useQuadrantDraft("dead"),
    grubby: useQuadrantDraft("grubby"),
    age: useQuadrantDraft("age"),
  };

  const { changes, invalid } = diffPairEdits(edits, baselines);
  const changedPairs = new Set(changes.map((change) => pairKey(change.libraryCode, change.collectionCode)));
  const changedCoverage = describeCoverage(
    unique(changes.map((change) => change.libraryCode)),
    unique(changes.map((change) => change.collectionCode)),
  );
  // Attributes that were not requested stay hidden, so they can never pick up an edit.
  const requestedMetrics = EDIT_METRIC_ORDER.filter((metric) => metrics.includes(metric));
  const shownMetrics = showAll || requestedMetrics.length === 0 ? EDIT_METRIC_ORDER : requestedMetrics;
  const targetsWithVerdict = shownMetrics.filter((metric) => drafts[metric].outcome?.met != null);
  const targetsMet = targetsWithVerdict.filter((metric) => drafts[metric].outcome?.met === true).length;
  const title = shownMetrics.length === EDIT_METRIC_ORDER.length
    ? "Edit all attributes"
    : `Edit ${shownMetrics.map((metric) => LABELS[metric]).join(", ")} ${shownMetrics.length === 1 ? "limit" : "limits"}`;

  const switchTo = (pair: EditPair) => {
    const key = pairKey(pair.libraryCode, pair.collectionCode);
    setBaselines((previous) => previous[key]
      ? previous
      : { ...previous, [key]: getValuesRef.current(pair.libraryCode, pair.collectionCode) });
    setCurrent(pair);
    setOpenSelect(null);
  };

  // Targets typed before batch mode started carry over, so the batch starts with what the sliders show.
  const seedBatchTargets = () => {
    const seeded: Partial<Record<HealthyItemsMetricKey, string>> = {};
    for (const metric of EDIT_METRIC_ORDER) {
      const text = currentEdits[metric]?.targetText;
      if (text !== undefined && text !== defaultTargetText(baseline[metric])) seeded[metric] = text;
    }
    return seeded;
  };

  const applyBatchSelection = (next: BatchSelection) => {
    const before = batchPairs;
    const after = getBatchPairs(pairs, next.libraries, next.collections, current);
    const beforeKeys = new Set(before.map(keyOf));
    const afterKeys = new Set(after.map(keyOf));
    const added = after.filter((pair) => !beforeKeys.has(keyOf(pair)));
    const removedKeys = before.map(keyOf).filter((key) => !afterKeys.has(key));
    const targets = batch ? batchTargets : seedBatchTargets();
    setBatch(next);
    setBatchTargets(targets);
    setBaselines((previous) => {
      const updated = { ...previous };
      for (const pair of added) {
        const key = keyOf(pair);
        if (!updated[key]) updated[key] = getValuesRef.current(pair.libraryCode, pair.collectionCode);
      }
      return updated;
    });
    setEdits((previous) => {
      const updated = { ...previous };
      // A pair deselected from the batch drops its unsaved edits so Apply cannot save them.
      for (const key of removedKeys) delete updated[key];
      for (const pair of added) {
        const copied: Partial<Record<HealthyItemsMetricKey, PairEdit>> = {};
        for (const metric of EDIT_METRIC_ORDER) {
          const edit = currentEdits[metric];
          if (edit) copied[metric] = { value: edit.value, targetText: targets[metric] ?? "" };
        }
        if (Object.keys(copied).length > 0) {
          const key = keyOf(pair);
          updated[key] = { pair, metrics: { ...previous[key]?.metrics, ...copied } };
        }
      }
      return updated;
    });
  };

  const startBatch = (which: "library" | "collection", value: string) => applyBatchSelection({
    libraries: unique([current.libraryCode, which === "library" ? value : current.libraryCode]),
    collections: unique([current.collectionCode, which === "collection" ? value : current.collectionCode]),
  });

  // The pair being edited always stays in the batch, so its library and collection cannot be unchecked.
  const toggleBatchValue = (which: "library" | "collection", value: string) => {
    if (!batch) return;
    const field = which === "library" ? "libraries" : "collections";
    const lockedValue = which === "library" ? current.libraryCode : current.collectionCode;
    if (value === lockedValue) return;
    const selected = batch[field];
    applyBatchSelection({
      ...batch,
      [field]: selected.includes(value) ? selected.filter((code) => code !== value) : [...selected, value],
    });
  };

  const exitBatch = () => {
    setBatch(null);
    setBatchTargets({});
    setOpenSelect(null);
  };

  const handleApply = async () => {
    setError(null);
    setSaving(true);
    try {
      const result = await onSave(changes);
      if (result.failed.length === 0) {
        onClose();
        return;
      }
      // Changes that did save become the new baseline so a retry only sends the failed ones.
      setBaselines((previous) => {
        const next = { ...previous };
        for (const change of result.saved) {
          const key = pairKey(change.libraryCode, change.collectionCode);
          const before = next[key];
          if (!before) continue;
          next[key] = {
            ...before,
            [change.metric]: {
              value: change.value,
              targetPercent: change.thresholdValue ?? before[change.metric].targetPercent,
            },
          };
        }
        return next;
      });
      setEdits((previous) => {
        const next: PairEditState = {};
        for (const [key, entry] of Object.entries(previous)) {
          const metrics = { ...entry.metrics };
          for (const change of result.saved) {
            if (pairKey(change.libraryCode, change.collectionCode) === key) delete metrics[change.metric];
          }
          if (Object.keys(metrics).length > 0) next[key] = { ...entry, metrics };
        }
        return next;
      });
      setError(describeSaveFailure(result));
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save the attribute values.");
    } finally {
      setSaving(false);
    }
  };

  const columns = getQuadrantColumns(windowWidth, shownMetrics.length);
  const libraryOptions = batch
    ? unique([...pairs.map((pair) => pair.libraryCode), current.libraryCode])
    : getLibraryOptions(pairs, current.collectionCode, current.libraryCode);
  const collectionOptions = batch
    ? unique([...pairs.map((pair) => pair.collectionCode), current.collectionCode])
    : getCollectionOptions(pairs, current.libraryCode, current.collectionCode);
  const toggleSelect = (which: "library" | "collection") =>
    setOpenSelect((previous) => (previous === which ? null : which));

  return (
    <Modal animationType="fade" transparent visible={visible} onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <View style={styles.centeredView}>
          <TouchableWithoutFeedback>
            <KeyboardAvoidingView
              behavior={Platform.OS === "ios" ? "padding" : "height"}
              style={styles.keyboardView}
            >
              <View
                testID="all-metrics-modal"
                style={[
                  styles.modalView,
                  columns >= 2 && styles.modalViewWide,
                  columns === 4 && styles.modalViewWider,
                ]}
                accessibilityRole="alert"
              >
                <ScrollView
                  style={{ maxHeight: windowHeight * 0.96 }}
                  contentContainerStyle={styles.contentCompact}
                  keyboardShouldPersistTaps="handled"
                >
                  <View style={styles.compactHeader}>
                    <Text style={styles.compactTitle}>{title}</Text>
                    <PairSelectTrigger
                      label="Library"
                      value={batch ? chipValue(batch.libraries) : current.libraryCode}
                      optionCount={libraryOptions.length}
                      open={openSelect === "library"}
                      disabled={saving}
                      onPress={() => toggleSelect("library")}
                      styles={styles}
                    />
                    <PairSelectTrigger
                      label="Collection"
                      value={batch ? chipValue(batch.collections) : current.collectionCode}
                      optionCount={collectionOptions.length}
                      open={openSelect === "collection"}
                      disabled={saving}
                      onPress={() => toggleSelect("collection")}
                      styles={styles}
                    />
                    {batch && (
                      <View style={styles.actions}>
                        <Text testID="all-metrics-batch" style={styles.headerSummary}>
                          Same values for {describeCoverage(batch.libraries, batch.collections)} · previews combine them
                        </Text>
                        <Button
                          label="Edit one at a time"
                          size="sm"
                          onPress={exitBatch}
                          disabled={saving}
                          accessibilityLabel="Finish batch selection"
                        />
                      </View>
                    )}
                    {stats && !batch && (
                      <Text testID="all-metrics-summary" style={styles.headerSummary}>
                        {targetsMet} of {targetsWithVerdict.length} targets met
                        {targetsWithVerdict.length < shownMetrics.length
                          ? ` · ${shownMetrics.length - targetsWithVerdict.length} without a target`
                          : ""}
                        {changedPairs.size > 1 ? ` · edits in ${changedCoverage}` : ""}
                      </Text>
                    )}
                    {shownMetrics.length < EDIT_METRIC_ORDER.length && (
                      <Button
                        label="Show all 4 attributes"
                        icon="grid-outline"
                        variant="ghost"
                        size="sm"
                        disabled={saving}
                        onPress={() => setShowAll(true)}
                        accessibilityLabel="Show editors for all four attributes"
                      />
                    )}
                  </View>
                  {openSelect === "library" && (
                    <PairSelectPanel
                      label="Library"
                      value={current.libraryCode}
                      options={libraryOptions.map((value) => ({
                        value,
                        edited: changedPairs.has(pairKey(value, current.collectionCode)),
                      }))}
                      onSelect={(value) => (batch
                        ? toggleBatchValue("library", value)
                        : switchTo({ libraryCode: value, collectionCode: current.collectionCode }))}
                      batchSelected={batch?.libraries}
                      onOptionLongPress={batch ? undefined : (value) => startBatch("library", value)}
                      styles={styles}
                    />
                  )}
                  {openSelect === "collection" && (
                    <PairSelectPanel
                      label="Collection"
                      value={current.collectionCode}
                      options={collectionOptions.map((value) => ({
                        value,
                        edited: changedPairs.has(pairKey(current.libraryCode, value)),
                      }))}
                      onSelect={(value) => (batch
                        ? toggleBatchValue("collection", value)
                        : switchTo({ libraryCode: current.libraryCode, collectionCode: value }))}
                      batchSelected={batch?.collections}
                      onOptionLongPress={batch ? undefined : (value) => startBatch("collection", value)}
                      styles={styles}
                    />
                  )}
                  {stats && (
                    <View testID="all-metrics-legend" style={styles.legend}>
                      <View style={styles.legendItem}>
                        <View style={[styles.swatch, { backgroundColor: colours.border }]} />
                        <Text style={styles.legendText}>Healthy</Text>
                      </View>
                      <View style={styles.legendItem}>
                        <View style={[styles.swatch, { backgroundColor: WITHIN_ALLOWANCE_COLOUR }]} />
                        <Text style={styles.legendText}>Unhealthy, within target</Text>
                      </View>
                      <View style={styles.legendItem}>
                        <View style={[styles.swatch, { backgroundColor: colours.warning }]} />
                        <Text style={styles.legendText}>Unhealthy, over target</Text>
                      </View>
                      <View style={styles.legendItem}>
                        <View style={[styles.swatch, styles.swatchDashed, { borderColor: colours.primary }]} />
                        <Text style={styles.legendText}>Allowed zone</Text>
                      </View>
                    </View>
                  )}
                  {statsError && <Text style={styles.error}>{statsError}</Text>}
                  {!statsError && !stats && <Text style={styles.status}>Loading statistics...</Text>}
                  {stats && (
                    <View
                      style={[styles.gridCompact, statsLoading && { opacity: 0.4 }]}
                      pointerEvents={statsLoading ? "none" : "auto"}
                    >
                      {shownMetrics.map((metric) => (
                        <View
                          key={metric}
                          testID={`all-metrics-quadrant-${metric}`}
                          style={[styles.quadrantCompact, { flexBasis: QUADRANT_BASIS[columns], flexGrow: 1 }]}
                        >
                          <View style={styles.quadrantHeader}>
                            <View style={[styles.swatch, { backgroundColor: colours[METRIC_COLOUR_KEYS[metric]] }]} />
                            <Text style={styles.quadrantTitle}>{LABELS[metric]}</Text>
                            <Text style={styles.quadrantUnit}>{METRIC_VALUE_UNITS[metric]}</Text>
                          </View>
                          <CompactMetricEditor
                            draft={drafts[metric]}
                            stats={stats}
                            metricLabel={LABELS[metric]}
                            metric={metric}
                            unhealthyTargetPercent={baseline[metric].targetPercent}
                            saving={saving}
                            colours={colours}
                            styles={styles}
                            showOutcome={!batch}
                          />
                        </View>
                      ))}
                    </View>
                  )}
                  {error && <Text testID="all-metrics-error" style={styles.error}>{error}</Text>}
                  {saving && <Text style={styles.status}>Saving...</Text>}
                  <View style={styles.actions}>
                    <Button label="Cancel" size="sm" onPress={onClose} accessibilityLabel="Cancel all attributes update" />
                    <Button
                      label={saving
                        ? "Saving..."
                        : changes.length > 1
                          ? `Apply ${changes.length} changes${changedPairs.size > 1 ? ` (${changedCoverage})` : ""}`
                          : "Apply"}
                      size="sm"
                      onPress={handleApply}
                      disabled={saving || invalid || changes.length === 0}
                      accessibilityLabel="Apply all attributes update"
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

export default AllMetricsEditModal;
