import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, Text, View, useWindowDimensions } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import Panel from "../components/Panel";
import Button, { IconButton } from "../components/Button";
import { useTheme } from "../context/ThemeContext";
import { useSettings } from "../context/EndpointSettings";
import { useCollectionGroups } from "../hooks/useCollectionGroups";
import { saveTargetsMetricValue } from "../api/targetsCharts";
import {
  buildHealthyItemsSummary,
  countOverTarget,
  filterUnhealthyRows,
  countHealthyRows,
  sortCollectionsBySeverity,
} from "./targetsScoreUtils";
import type { CollectionGaugeSummary, HealthyItemsSummary } from "./targetsScoreUtils";
import type { SummaryChartType, TargetDataState } from "./targetsSharedData";
import { SUMMARY_CHART_TYPES, describeCategoryFilters } from "./targetsSharedData";
import { NO_COLLECTIONS, resolveUnhealthySelection } from "./unhealthyCascade";
import { useMetricCropSave } from "./useMetricCropSave";
import { useSummaryFilters } from "./useSummaryFilters";
import CollectionGaugeCard from "./CollectionGaugeCard";
import LibraryGaugeCard from "./LibraryGaugeCard";
import type { LibraryGridPlan } from "./libraryGridPlan";
import { getLibraryGridPlan, getNativeLibraryPlan, splitRowsByCounts } from "./libraryGridPlan";
import MetricGaugeCard from "./MetricGaugeCard";
import MetricValueEditModal from "./MetricValueEditModal";
import type { MetricEditDraftSeed } from "./MetricValueEditModal";
import AllMetricsEditModal from "./AllMetricsEditModal";
import { getPairMetricValues, saveMetricChanges } from "./metricEditSave";
import type { MetricSaveResult } from "./metricEditSave";
import { getShownPairs, getTargetedBatch } from "./metricEditPairs";
import type { BatchSelection, EditPair, PairMetricChange } from "./metricEditPairs";
import {
  describeCropScope,
  describeTargetScope,
  getEditLimitsLabel,
  getEditLimitsState,
  getTargetingGuide,
} from "./targetingGuide";
import SummaryLoadingFrame, { SummarySkeletonGrid } from "./SummaryLoadingFrame";
import SummarySelectionBar from "./SummarySelectionBar";
import { formatUpdatedAgo } from "./summaryFormat";
import {
  BASE_CARD_HEIGHT,
  COMPACT_COLLECTION_MIN_CARD_WIDTH,
  COMPACT_COLLECTION_THRESHOLD,
  GRID_GAP,
  METRIC_CARD_ORDER,
  MIN_CARD_WIDTH,
  NATIVE_MIN_COLLECTION_CARD_WIDTH,
  NATIVE_MIN_DENSE_COLLECTION_CARD_WIDTH,
  NATIVE_MIN_LIBRARY_CARD_WIDTH,
  NATIVE_MIN_METRIC_CARD_WIDTH,
  getAdaptiveGridLayout,
  getNativeContentWidth,
  getNativeGridColumns,
  gridRows,
} from "./summaryGridLayout";
import {
  LABELS,
  createTargetsSummaryStyles,
} from "./TargetsSummaryGaugeCards";
import { resolveTargetCropScope } from "./grubbyCrop";
import {
  estimateCropSize,
  getCropOnlyLimitNote,
  getExportLimitReason,
} from "./cropSizeLimit";


type Props = {
  healthyItems: TargetDataState;
  expandedOverride?: boolean;
  scopeKey: string;
  libraryCode?: string | string[];
  collectionCode?: string | string[];
  isLibraryCollectionBypassed?: boolean;
  /** Comma-separated BISAC headings the data was loaded with; Save narrows its items the same way. */
  bisac?: string;
  /** Comma-separated DEI categories the data was loaded with; Save narrows its items the same way. */
  dei?: string;
  /** Refetches the per-metric detail chart that sits below the summary, e.g. after a target is saved. */
  detailRefreshers?: Partial<Record<SummaryChartType, () => void>>;
  /** Overrides COLLECTION_TOTALS_ONLY for this render. */
  collectionTotalsOnly?: boolean;
};

type LibraryActions = {
  toggle: (code: string) => void;
  crop: (code: string) => void;
  edit: (code: string) => void;
};

type AllMetricsEditTarget = {
  libraryCode: string;
  collectionCode: string;
  values: ReturnType<typeof getPairMetricValues>;
  pairs: EditPair[];
  seed: MetricEditDraftSeed | null;
  initialBatch: BatchSelection | null;
  /** The attributes the editor opens with; the rest sit behind "Show all 4 attributes". */
  metrics: SummaryChartType[];
};

type MetricEditTarget = {
  metric: SummaryChartType;
  collectionCode: string;
  libraryCode: string;
  currentValue: number | null;
  unhealthyTargetPercent: number | null;
};

/** Loading placeholder heights on native, close to those of the loaded cards. */
const NATIVE_SKELETON_HEIGHT = 220;
const NATIVE_COLLECTION_SKELETON_HEIGHT = 150;

/** When true, collection cards show a single-colour bar and no distribution legend. */
export const COLLECTION_TOTALS_ONLY = true;

const HELP_TEXT = [
  "Reading a card: it compares the items that are unhealthy now with the number the target allows. " +
    "Health attribute cards also show the value at which an item becomes unhealthy.",
  "Targeting: click a library, health attribute or collection card to count only matching items. " +
    "Each card's numbers are recomputed from those items, so a card can switch between healthy and unhealthy. " +
    "Within a group, items combine (any of them); across groups, items must match all groups.",
  "Editing limits: Edit limits on a card changes that card's limits. In the Targeting panel it changes every " +
    "targeted library and collection at once with the same values, and only for the health attributes you targeted.",
  "Saving: Save on a card saves that card's unhealthy items, narrowed by anything else you targeted, " +
    "as a crop or as a spreadsheet. In the Targeting panel it saves everything targeted.",
  "Hiding: Hide healthy items only removes cards that are within target from view. " +
    "It never changes any numbers, and targeted cards stay visible. " +
    "Target unhealthy items targets every card that is over target, the same cards Hide healthy items keeps. " +
    "Targeting changes the numbers, so press it again to follow cards that become unhealthy.",
  "Totals: library and collection totals count each unhealthy item once, " +
    "so they can be lower than the sum of the health attribute cards.",
];

const TargetsSummaryChart: React.FC<Props> = ({
  healthyItems,
  expandedOverride,
  scopeKey,
  libraryCode = "",
  collectionCode = "ALL",
  isLibraryCollectionBypassed = false,
  bisac,
  dei,
  detailRefreshers,
  collectionTotalsOnly = COLLECTION_TOTALS_ONLY,
}) => {
  const { colours } = useTheme();
  const { serverlessUrl } = useSettings();
  const collectionGroups = useCollectionGroups();
  const reducedMotion = useReducedMotion();
  const themed = useMemo(() => createTargetsSummaryStyles(colours), [colours]);
  const { width, fontScale } = useWindowDimensions();
  const metricCropSave = useMetricCropSave();
  // Web fits fixed-height cards into a quadrant frame. React Native neither grows nor clips such a card when its
  // text needs more room, so native stacks the sections and lets the content set every card's height.
  const contentSized = Platform.OS !== "web";
  const isDesktopScreen = width >= 1200;
  const contentWidth = contentSized ? getNativeContentWidth(width) : Math.max(1, width - 48);
  const gridColumnCount = width >= 1200 ? 4 : width >= 900 ? 3 : width >= 600 ? 2 : 1;
  const isWideSummary = isDesktopScreen && !contentSized;
  const topGridColumnCount = isWideSummary ? 2 : gridColumnCount;
  const topGroupWidth = isWideSummary ? Math.max(1, (contentWidth - 16) / 2) : contentWidth;
  const libraryBaseRows = Math.ceil(4 / topGridColumnCount);
  // There are only four health attributes, so they never use more than two columns: a 2 x 2 grid instead of
  // three cards and a lone fourth on medium-width screens.
  const metricGridColumnCount = Math.min(topGridColumnCount, 2);
  const metricBaseRows = Math.ceil(4 / metricGridColumnCount);
  const [expanded, setExpanded] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);
  const [metricEdit, setMetricEdit] = useState<MetricEditTarget | null>(null);
  const [allMetricsEdit, setAllMetricsEdit] = useState<AllMetricsEditTarget | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const {
    libraries,
    collections,
    selectedMetrics,
    hideHealthy,
    allMetricsSelected,
    hasSelections,
    toggleLibrary,
    toggleCollection,
    toggleMetric,
    toggleHideHealthy,
    setHideHealthy,
    clearSelections,
    selectUnhealthy,
  } = useSummaryFilters(scopeKey);
  const unhealthySelection = useMemo(
    () => resolveUnhealthySelection(healthyItems.data, { libraries, collections, metrics: selectedMetrics }),
    [healthyItems.data, libraries, collections, selectedMetrics],
  );
  const handleSelectUnhealthy = () => {
    if (unhealthySelection) selectUnhealthy(unhealthySelection);
  };
  const hasData = healthyItems.data !== null;

  const getSingleLibraryCode = (collectionCode: string): string | null => {
    if (!healthyItems.data) return null;
    const libraryCodes = healthyItems.data.byLibrary
      .filter((library) =>
        (libraries.length === 0 || libraries.includes(library.libraryCode)) &&
        library.collections.some((collection) => collection.collectionCode === collectionCode),
      )
      .map((library) => library.libraryCode);
    return libraryCodes.length === 1 ? libraryCodes[0] : null;
  };
  const getCollectionMetricEditTarget = (collection: CollectionGaugeSummary): MetricEditTarget | null => {
    const libraryCode = getSingleLibraryCode(collection.collectionCode);
    if (libraryCode === null || selectedMetrics.length !== 1) return null;
    const metric = selectedMetrics[0];
    return {
      metric,
      collectionCode: collection.collectionCode,
      libraryCode,
      currentValue: collection.metricValues?.[metric] ?? null,
      unhealthyTargetPercent: collection.unhealthyTargetPercent,
    };
  };

  const getLibraryMetricEditTarget = (library: { code: string; metricValues: HealthyItemsSummary["libraries"][number]["metricValues"]; unhealthyTargetPercent: number | null }): MetricEditTarget | null => {
    if (collections.length !== 1 || selectedMetrics.length !== 1 || !healthyItems.data) return null;
    const collectionCode = collections[0];
    const hasCollection = healthyItems.data.byLibrary.some((row) =>
      row.libraryCode === library.code &&
      row.collections.some((collection) => collection.collectionCode === collectionCode),
    );
    if (!hasCollection) return null;
    const metric = selectedMetrics[0];
    return {
      metric,
      collectionCode,
      libraryCode: library.code,
      currentValue: library.metricValues?.[metric] ?? null,
      unhealthyTargetPercent: library.unhealthyTargetPercent,
    };
  };

  const handleMetricValueSave = async (target: MetricEditTarget, value: number, thresholdValue?: number) => {
    await saveTargetsMetricValue(serverlessUrl, {
      libraryCode: target.libraryCode,
      collectionCode: target.collectionCode,
      metric: target.metric,
      value,
      ...(thresholdValue !== undefined ? { thresholdValue } : {}),
    });
    healthyItems.refresh();
    detailRefreshers?.[target.metric]?.();
  };

  const handleAllMetricsSave = async (
    changes: PairMetricChange[],
  ): Promise<MetricSaveResult<PairMetricChange>> => {
    const result = await saveMetricChanges(
      (change) => saveTargetsMetricValue(serverlessUrl, {
        libraryCode: change.libraryCode,
        collectionCode: change.collectionCode,
        metric: change.metric,
        value: change.value,
        ...(change.thresholdValue !== undefined ? { thresholdValue: change.thresholdValue } : {}),
      }),
      changes,
    );
    if (result.saved.length > 0) {
      healthyItems.refresh();
      for (const metric of new Set(result.saved.map((change) => change.metric))) detailRefreshers?.[metric]?.();
    }
    return result;
  };

  useEffect(() => {
  }, [expandedOverride]);

  // A card's own library or collection replaces that side of the targeting; everything else still narrows the crop.
  const resolveCropScope = (fallback: { library?: string; collection?: string }) => {
    if (!fallback.collection && collections.includes(NO_COLLECTIONS)) {
      return { error: "No collections are selected, so there is no crop to create." };
    }
    return resolveTargetCropScope({
      libraryCode,
      collectionCode,
      isLibraryCollectionBypassed,
      collectionGroups,
      selectedLibraries: fallback.library ? [fallback.library] : libraries,
      selectedCollections: fallback.collection ? [fallback.collection] : collections,
    });
  };
  // Scope errors are left for the save dialog to report; only a known oversize selection is blocked.
  // `blocked` stops the dialog opening; `saveNote` opens it on Spreadsheet, with saving a crop disabled.
  type CropLimits = { blocked: string | null; saveNote: string | null };
  const cropLimitCache = new Map<string, CropLimits>();
  const getCropLimitsFor = (
    metrics: SummaryChartType[],
    fallback: { library?: string; collection?: string } = {},
  ): CropLimits => {
    const key = JSON.stringify([metrics, fallback.library ?? null, fallback.collection ?? null]);
    const cached = cropLimitCache.get(key);
    if (cached) return cached;
    const scope = resolveCropScope(fallback);
    const size = scope.error ? null : estimateCropSize(healthyItems.data, metrics, scope);
    const limits = { blocked: getExportLimitReason(size), saveNote: getCropOnlyLimitNote(size) };
    cropLimitCache.set(key, limits);
    return limits;
  };
  const getCropLimitReasonFor = (
    metrics: SummaryChartType[],
    fallback: { library?: string; collection?: string } = {},
  ): string | null => getCropLimitsFor(metrics, fallback).blocked;
  const openSummaryCrop = (
    metrics: SummaryChartType[],
    fallback: { library?: string; collection?: string } = {},
  ) => {
    const limits = getCropLimitsFor(metrics, fallback);
    if (limits.blocked !== null) return;
    const scope = resolveCropScope(fallback);
    metricCropSave.openTargetCrop(
      metrics,
      scope.libraries ?? [],
      scope.collections ?? [],
      {
        ...(limits.saveNote ? { cropLimitReason: limits.saveNote } : {}),
        ...(scope.error ? { scopeError: scope.error } : {}),
        ...(scope.error ? {} : { scopeSummary: describeCropFor(metrics, scope, true) }),
        customData: healthyItems.data,
        ...(bisac || dei ? { categoryFilters: { ...(bisac ? { bisac } : {}), ...(dei ? { dei } : {}) } } : {}),
      },
    );
  };
  // What a crop of these attributes and scope holds, in words, for the dialog and the card tooltips.
  const describeCropFor = (
    metrics: SummaryChartType[],
    scope: { libraries?: string[]; collections?: string[] },
    withSize: boolean,
  ) => describeCropScope({
    metrics,
    allMetricsSelected: metrics.length === SUMMARY_CHART_TYPES.length,
    libraries: scope.libraries ?? [],
    collections: scope.collections ?? [],
    size: withSize ? estimateCropSize(healthyItems.data, metrics, scope) : null,
  });
  const getCropHint = (
    metrics: SummaryChartType[],
    fallback: { library?: string; collection?: string } = {},
  ): string | null => {
    const scope = resolveCropScope(fallback);
    return scope.error ? null : describeCropFor(metrics, scope, false);
  };
  const attributeSummary = allMetricsSelected
    ? "All health attributes"
    : selectedMetrics.length === 1
      ? LABELS[selectedMetrics[0]]
      : `${selectedMetrics.length} health attributes`;
  // Shows that every number is narrowed to the chosen BISAC and DEI categories.
  const categorySummary = describeCategoryFilters({ bisac, dei });
  const metricSummary = categorySummary ? `${attributeSummary} · ${categorySummary}` : attributeSummary;
  const summary = useMemo<HealthyItemsSummary>(() => healthyItems.data
    ? buildHealthyItemsSummary(healthyItems.data, libraries, collections, selectedMetrics)
    : { libraries: [], collections: [], metrics: [] },
  [healthyItems.data, libraries, collections, selectedMetrics]);

  const allMetricRows = [...summary.metrics].sort(
    (a, b) => METRIC_CARD_ORDER.indexOf(a.code) - METRIC_CARD_ORDER.indexOf(b.code),
  );
  const allCollectionRows = sortCollectionsBySeverity(summary.collections);
  const isLibraryTargeted = (row: { code: string }) => libraries.includes(row.code);
  const isMetricTargeted = (row: { code: SummaryChartType }) =>
    !allMetricsSelected && selectedMetrics.includes(row.code);
  const isCollectionTargeted = (row: { collectionCode: string }) => collections.includes(row.collectionCode);
  const libraryRows = filterUnhealthyRows(summary.libraries, hideHealthy, isLibraryTargeted);
  const metricRows = filterUnhealthyRows(allMetricRows, hideHealthy, isMetricTargeted);
  const visibleCollectionRows = filterUnhealthyRows(allCollectionRows, hideHealthy, isCollectionTargeted);
  // The targeted libraries and collections, or every shown one on a side with nothing targeted.
  const batchPlan = healthyItems.data
    ? getTargetedBatch(
      healthyItems.data,
      libraryRows.map((row) => row.code),
      visibleCollectionRows.map((row) => row.collectionCode),
      libraries,
      collections,
    )
    : null;
  const hasLibraryOrCollection = libraries.length > 0 || collections.length > 0;
  const editMetrics: SummaryChartType[] = allMetricsSelected ? [...SUMMARY_CHART_TYPES] : selectedMetrics;
  // Shown items plus the batch, so every batch pair is in the list the editor can switch between.
  const buildEditPairs = (data: NonNullable<typeof healthyItems.data>, plan: NonNullable<typeof batchPlan>) =>
    getShownPairs(
      data,
      Array.from(new Set([...libraryRows.map((row) => row.code), ...plan.batch.libraries])),
      Array.from(new Set([...visibleCollectionRows.map((row) => row.collectionCode), ...plan.batch.collections])),
      plan.pairs[0],
    );
  /**
   * Opens the right editor for a card or for the Targeting panel. A card's own library, collection or attribute
   * replaces that side of the targeting; the rest comes from what is targeted. One library/collection and one attribute use the
   * single editor, anything wider uses the editor with only those attributes.
   */
  const openEditFor = (target: { library?: string; collection?: string; metric?: SummaryChartType } = {}) => {
    const data = healthyItems.data;
    if (!data) return;
    const plan = getTargetedBatch(
      data,
      libraryRows.map((row) => row.code),
      visibleCollectionRows.map((row) => row.collectionCode),
      target.library ? [target.library] : libraries,
      target.collection ? [target.collection] : collections,
    );
    const state = getEditLimitsState(
      hasLibraryOrCollection || Boolean(target.library || target.collection),
      plan?.pairs.length ?? null,
    );
    if (!plan || !state.enabled) {
      setActionNotice(state.reason);
      return;
    }
    setActionNotice(null);
    const metrics = target.metric ? [target.metric] : editMetrics;
    const opening = plan.pairs[0];
    if (plan.pairs.length === 1 && metrics.length === 1) {
      const saved = getPairMetricValues(data, opening.libraryCode, opening.collectionCode)[metrics[0]];
      setMetricEdit({
        metric: metrics[0],
        collectionCode: opening.collectionCode,
        libraryCode: opening.libraryCode,
        currentValue: saved.value,
        unhealthyTargetPercent: saved.targetPercent,
      });
      return;
    }
    setAllMetricsEdit({
      libraryCode: opening.libraryCode,
      collectionCode: opening.collectionCode,
      values: getPairMetricValues(data, opening.libraryCode, opening.collectionCode),
      pairs: buildEditPairs(data, plan),
      seed: null,
      initialBatch: plan.pairs.length > 1 ? plan.batch : null,
      metrics,
    });
  };
  const editLimitsState = getEditLimitsState(hasLibraryOrCollection, batchPlan?.pairs.length ?? null);
  const toolbarCropScope = resolveCropScope({});
  const toolbarCropLimit = getCropLimitReasonFor(selectedMetrics);
  const toolbarCropSize = toolbarCropScope.error
    ? null
    : estimateCropSize(healthyItems.data, selectedMetrics, toolbarCropScope);
  const toolbarCropNote = toolbarCropScope.error ?? toolbarCropLimit;
  const counts = {
    libraries: {
      shown: libraryRows.length, total: summary.libraries.length, over: countOverTarget(summary.libraries),
      healthy: countHealthyRows(summary.libraries, isLibraryTargeted),
    },
    metrics: {
      shown: metricRows.length, total: allMetricRows.length, over: countOverTarget(allMetricRows),
      healthy: countHealthyRows(allMetricRows, isMetricTargeted),
    },
    collections: {
      shown: visibleCollectionRows.length, total: allCollectionRows.length, over: countOverTarget(allCollectionRows),
      healthy: countHealthyRows(allCollectionRows, isCollectionTargeted),
    },
  };

  const collectionBaseRows = Math.ceil(8 / gridColumnCount);
  const simplifiedCollectionMode = visibleCollectionRows.length > COMPACT_COLLECTION_THRESHOLD;
  const libraryFrame = getAdaptiveGridLayout(
    libraryRows.length,
    topGridColumnCount,
    libraryBaseRows,
    topGroupWidth,
    MIN_CARD_WIDTH,
    BASE_CARD_HEIGHT,
  );
  const metricFrame = getAdaptiveGridLayout(
    metricRows.length,
    metricGridColumnCount,
    metricBaseRows,
    topGroupWidth,
    MIN_CARD_WIDTH,
    BASE_CARD_HEIGHT,
  );
  const collectionFrame = getAdaptiveGridLayout(
    visibleCollectionRows.length,
    gridColumnCount,
    collectionBaseRows,
    contentWidth,
    simplifiedCollectionMode ? COMPACT_COLLECTION_MIN_CARD_WIDTH : MIN_CARD_WIDTH,
    BASE_CARD_HEIGHT,
  );
  const nativeColumns = {
    libraries: getNativeGridColumns(contentWidth, NATIVE_MIN_LIBRARY_CARD_WIDTH, fontScale),
    metrics: getNativeGridColumns(contentWidth, NATIVE_MIN_METRIC_CARD_WIDTH, fontScale, [1, 2, 4]),
    collections: getNativeGridColumns(
      contentWidth,
      simplifiedCollectionMode ? NATIVE_MIN_DENSE_COLLECTION_CARD_WIDTH : NATIVE_MIN_COLLECTION_CARD_WIDTH,
      fontScale,
    ),
  };
  // Heights are left out on native so that the content decides them.
  const metricGridLayout = contentSized
    ? { columns: nativeColumns.metrics, cardScale: 1 }
    : metricFrame;
  const collectionGridLayout = contentSized
    ? { columns: nativeColumns.collections, cardScale: 1 }
    : collectionFrame;
  const libraryPlan: Pick<LibraryGridPlan, "rows" | "cellWidths"> & Partial<LibraryGridPlan> = contentSized
    ? getNativeLibraryPlan(libraryRows.length, nativeColumns.libraries, contentWidth, GRID_GAP)
    : getLibraryGridPlan({
      count: libraryRows.length,
      frameWidth: topGroupWidth,
      frameHeight: libraryFrame.frameHeight,
      gap: GRID_GAP,
      maxCellHeight: isWideSummary ? Number.POSITIVE_INFINITY : BASE_CARD_HEIGHT,
    });
  const skeletons = contentSized
    ? {
      libraries: { columns: nativeColumns.libraries, count: nativeColumns.libraries, cardHeight: NATIVE_SKELETON_HEIGHT },
      metrics: { columns: nativeColumns.metrics, count: 4, cardHeight: NATIVE_SKELETON_HEIGHT },
      collections: {
        columns: nativeColumns.collections,
        count: nativeColumns.collections * 2,
        cardHeight: NATIVE_COLLECTION_SKELETON_HEIGHT,
      },
    }
    : {
      libraries: { ...libraryFrame, count: topGridColumnCount * libraryBaseRows },
      metrics: { ...metricFrame, count: metricGridColumnCount * metricBaseRows },
      collections: { ...collectionFrame, count: gridColumnCount * collectionBaseRows },
    };

  const libraryActions = useRef<LibraryActions>({ toggle: () => {}, crop: () => {}, edit: () => {} });
  libraryActions.current = {
    toggle: toggleLibrary,
    crop: (code) => openSummaryCrop(selectedMetrics, { library: code }),
    edit: (code) => openEditFor({ library: code }),
  };
  // Handlers keep a stable identity per library so memoised cards skip unrelated re-renders.
  const libraryHandlerCache = useRef(new Map<string, { press: () => void; crop: () => void; edit: () => void }>());
  const getLibraryHandlers = useCallback((code: string) => {
    let handlers = libraryHandlerCache.current.get(code);
    if (!handlers) {
      handlers = {
        press: () => libraryActions.current.toggle(code),
        crop: () => libraryActions.current.crop(code),
        edit: () => libraryActions.current.edit(code),
      };
      libraryHandlerCache.current.set(code, handlers);
    }
    return handlers;
  }, []);

  const renderMetricCard = (metric: HealthyItemsSummary["metrics"][number]) => (
    <MetricGaugeCard
      key={metric.code}
      label={LABELS[metric.code]}
      metric={metric.code}
      row={metric}
      selected={selectedMetrics.includes(metric.code)}
      dimmed={!allMetricsSelected && !selectedMetrics.includes(metric.code)}
      onPress={() => toggleMetric(metric.code)}
      onCreateCrop={() => openSummaryCrop(
        [metric.code],
      )}
      createCropDisabled={metricCropSave.isSaving || getCropLimitReasonFor([metric.code]) !== null}
      createCropDisabledReason={getCropLimitReasonFor([metric.code])}
      cropHint={getCropHint([metric.code])}
      onEditMetricValue={() => openEditFor({ metric: metric.code })}
      colours={colours}
      themed={themed}
      reducedMotion={reducedMotion}
      cardHeight={contentSized ? undefined : metricFrame.cardHeight}
      cardScale={metricGridLayout.cardScale}
      contentSized={contentSized}
    />
  );

  const sectionTitle = (title: string, count: { over: number; total: number; shown: number }, targeted = 0) => {
    const hidden = count.total - count.shown;
    return (
      <View style={themed.sectionTitleRow}>
        <Text style={[themed.heading, { marginBottom: 0 }]}>{title}</Text>
        {targeted > 0 && (
          <Text testID={`summary-${title.toLowerCase().replace(/\s+/g, "-")}-targeted`} style={themed.sectionBadge}>
            {targeted.toLocaleString()} targeted
          </Text>
        )}
        {hasData && count.total > 0 && (
          <Text
            testID={`summary-${title.toLowerCase().replace(/\s+/g, "-")}-badge`}
            style={[themed.sectionBadge, count.over > 0 && themed.sectionBadgeOver]}
          >
            {(count.over > 0
              ? `${count.over.toLocaleString()} of ${count.total.toLocaleString()} over target`
              : `All ${count.total.toLocaleString()} within target`) +
              (hideHealthy && hidden > 0 ? ` · ${hidden.toLocaleString()} healthy hidden` : "")}
          </Text>
        )}
      </View>
    );
  };
  const unavailableOrSkeleton = (
    unavailableText: string,
    layout: { columns: number; count: number; cardHeight: number; frameHeight?: number },
    testID: string,
  ) => healthyItems.loading
    ? (
      <SummarySkeletonGrid
        themed={themed}
        testID={testID}
        count={layout.count}
        columns={layout.columns}
        cardHeight={layout.cardHeight}
        frameHeight={layout.frameHeight}
      />
    )
    : <Text style={themed.detail}>{unavailableText}</Text>;
  const nothingUnhealthy = (text: string) => (
    <View style={themed.summaryStatusRow}>
      <Text style={themed.detail}>{text}</Text>
      <Button label="Show healthy items" size="sm" variant="secondary" onPress={() => setHideHealthy(false)}
        accessibilityLabel="Show healthy items, including those within target" />
    </View>
  );

  const librarySection = (
    <View testID="summary-library-column" style={isWideSummary ? themed.topColumn : themed.column}>
      <View style={themed.columnHeader}>
        {sectionTitle("Libraries", counts.libraries, libraries.length)}
      </View>
      {!hasData ? (
        unavailableOrSkeleton("Library data unavailable.", skeletons.libraries, "summary-library-skeleton")
      ) : summary.libraries.length === 0 ? (
        <Text style={themed.detail}>No libraries available.</Text>
      ) : libraryRows.length === 0 ? (
        nothingUnhealthy("All libraries are within target, so they are hidden.")
      ) : (
        <View testID="summary-library-grid" style={[themed.cardGrid, !contentSized && { height: libraryPlan.gridHeight }]}>
          {splitRowsByCounts(libraryRows, libraryPlan.rows).map((row, rowIndex) => (
            <View key={`library-row-${rowIndex}`} testID={`summary-library-row-${rowIndex}`}
              style={[themed.cardGridRow, !contentSized && { height: libraryPlan.cellHeight }]}>
              {row.map((library) => {
                const handlers = getLibraryHandlers(library.code);
                const cropLimitReason = getCropLimitReasonFor(selectedMetrics, { library: library.code });
                return (
                  <LibraryGaugeCard key={library.code} label={library.code} row={library}
                    selected={libraries.includes(library.code)}
                    dimmed={libraries.length > 0 && !libraries.includes(library.code)}
                    onPress={handlers.press}
                    onCreateCrop={handlers.crop}
                    createCropDisabled={metricCropSave.isSaving || cropLimitReason !== null}
                    createCropDisabledReason={cropLimitReason}
                    cropHint={getCropHint(selectedMetrics, { library: library.code })}
                    activeMetrics={selectedMetrics}
                    activeMetric={getLibraryMetricEditTarget(library)?.metric ?? null}
                    onEditMetricValue={handlers.edit}
                    colours={colours} themed={themed}
                    reducedMotion={reducedMotion}
                    width={libraryPlan.cellWidths[rowIndex]}
                    height={libraryPlan.cellHeight}
                    contentSized={contentSized}
                  />
                );
              })}
            </View>
          ))}
        </View>
      )}
    </View>
  );
  const collectionSection = (
    <View
      testID="summary-collection-column"
      style={themed.column}
    >
      <View style={themed.columnHeader}>
        {sectionTitle("Collections", counts.collections, collections.filter((code) => code !== NO_COLLECTIONS).length)}
      </View>
      {!hasData ? (
        unavailableOrSkeleton("Collection data unavailable.", skeletons.collections, "summary-collection-skeleton")
      ) : summary.collections.length === 0 ? (
        <Text style={themed.detail}>No collection results available.</Text>
      ) : visibleCollectionRows.length === 0 ? (
        nothingUnhealthy("All collections are within target, so they are hidden.")
      ) : (
        <View testID="summary-collection-grid" style={[themed.cardGrid, !contentSized && { height: collectionFrame.frameHeight }]}>
          {gridRows(visibleCollectionRows, collectionGridLayout.columns).map((row, rowIndex) => (
            <View key={`collection-row-${rowIndex}`} testID={`summary-collection-row-${rowIndex}`}
              style={[themed.cardGridRow, !contentSized && { height: collectionFrame.cardHeight }]}>
              {row.map((collection) => {
                const cropLimitReason = getCropLimitReasonFor(
                  selectedMetrics,
                  { collection: collection.collectionCode },
                );
                return (
                <CollectionGaugeCard
                  key={collection.collectionCode}
                  label={collection.collectionCode}
                  row={collection}
                  selected={collections.includes(collection.collectionCode)}
                  dimmed={collections.length > 0 && !collections.includes(collection.collectionCode)}
                  onPress={() => toggleCollection(collection.collectionCode)}
                  onCreateCrop={() => openSummaryCrop(
                    selectedMetrics,
                    { collection: collection.collectionCode },
                  )}
                  createCropDisabled={metricCropSave.isSaving || cropLimitReason !== null}
                  createCropDisabledReason={cropLimitReason}
                  cropHint={getCropHint(selectedMetrics, { collection: collection.collectionCode })}
                  activeMetrics={selectedMetrics}
                  activeMetric={getCollectionMetricEditTarget(collection)?.metric ?? null}
                  onEditMetricValue={() => openEditFor({ collection: collection.collectionCode })}
                  simplified={simplifiedCollectionMode}
                  totalsOnly={collectionTotalsOnly}
                  colours={colours}
                  themed={themed}
                  reducedMotion={reducedMotion}
                  cardHeight={contentSized ? undefined : collectionFrame.cardHeight}
                  cardScale={collectionGridLayout.cardScale}
                  contentSized={contentSized}
                />
                );
              })}
              {Array.from({ length: collectionGridLayout.columns - row.length }, (_, index) => (
                <View
                  key={`collection-spacer-${index}`}
                  style={!contentSized
                    ? themed.cardGridSpacer
                    : simplifiedCollectionMode ? themed.nativeDenseCardSpacer : themed.nativeCardSpacer}
                />
              ))}
            </View>
          ))}
        </View>
      )}
    </View>
  );
  const metricSection = (
    <View
      testID="summary-metric-column"
      style={isWideSummary ? themed.topColumn : themed.column}
    >
      <View style={themed.columnHeader}>
        {sectionTitle("Health Attributes", counts.metrics, allMetricsSelected ? 0 : selectedMetrics.length)}
      </View>
      {!hasData ? (
        unavailableOrSkeleton("Attribute data unavailable.", skeletons.metrics, "summary-metric-skeleton")
      ) : metricRows.length === 0 ? (
        nothingUnhealthy("All health attributes are within target, so they are hidden.")
      ) : (
        <View testID="summary-metric-grid" style={[themed.cardGrid, !contentSized && { height: metricFrame.frameHeight }]}>
          {gridRows(metricRows, metricGridLayout.columns).map((row, index) => (
            <View key={`metric-row-${index}`} testID={`summary-metric-row-${index}`}
              style={[themed.cardGridRow, !contentSized && { height: metricFrame.cardHeight }]}>
              {row.map(renderMetricCard)}
              {Array.from({ length: metricGridLayout.columns - row.length }, (_, spacerIndex) => (
                <View
                  key={`metric-spacer-${spacerIndex}`}
                  style={contentSized ? themed.nativeCardSpacer : themed.cardGridSpacer}
                />
              ))}
            </View>
          ))}
        </View>
      )}
    </View>
  );
  const updatedLabel = formatUpdatedAgo(healthyItems.updatedAt, Date.now());
  return (
    <View style={themed.container}>
      <Panel
        collapsible
        title="Library, Collection, and Health Summary"
        summary={metricSummary}
        expanded={expanded}
        onExpandedChange={setExpanded}
        headerActions={
          <View style={themed.actions}>
            {updatedLabel !== null && (
              <Text testID="summary-updated-at" style={themed.selectionHint}>Updated {updatedLabel}</Text>
            )}
            <IconButton icon="refresh-outline" variant="neutral" size="sm" onPress={healthyItems.refresh}
              loading={healthyItems.loading} accessibilityLabel="Refresh healthy items summary" />
          </View>
        }
      >
        <SummaryLoadingFrame
          themed={themed}
          colours={colours}
          hasData={hasData}
          loading={healthyItems.loading}
          stale={Boolean(healthyItems.stale)}
          error={healthyItems.error}
          updatedAt={healthyItems.updatedAt ?? null}
          onRetry={healthyItems.refresh}
        >
          <SummarySelectionBar
            themed={themed}
            libraries={libraries}
            collections={collections}
            selectedMetrics={selectedMetrics}
            allMetricsSelected={allMetricsSelected}
            hasSelections={hasSelections}
            hideHealthy={hideHealthy}
            counts={counts}
            onToggleLibrary={toggleLibrary}
            onToggleCollection={toggleCollection}
            onToggleMetric={toggleMetric}
            onToggleHideHealthy={toggleHideHealthy}
            onSelectUnhealthy={handleSelectUnhealthy}
            canSelectUnhealthy={unhealthySelection !== null}
            onClear={clearSelections}
            onEditBatch={() => openEditFor()}
            canEditBatch={editLimitsState.enabled}
            scopeText={describeTargetScope({
              libraries,
              collections: collections.filter((code) => code !== NO_COLLECTIONS),
              metrics: selectedMetrics,
              allMetricsSelected,
            })}
            guideText={getTargetingGuide({
              hasLibraryOrCollection,
              pairCount: batchPlan?.pairs.length ?? null,
              metricCount: selectedMetrics.length,
              allMetricsSelected,
              nothingMoreToTarget: hasData && hasSelections && unhealthySelection === null,
            })}
            editLimitsLabel={getEditLimitsLabel(
              batchPlan?.batch.libraries.length ?? 0,
              batchPlan?.batch.collections.length ?? 0,
              selectedMetrics.length,
              allMetricsSelected,
            )}
            editLimitsNote={editLimitsState.reason}
            onCreateCrop={() => openSummaryCrop(selectedMetrics)}
            canCreateCrop={hasData && !metricCropSave.isSaving && toolbarCropNote === null}
            cropLabel={toolbarCropSize === null
              ? "Save"
              : `Save (about ${toolbarCropSize.toLocaleString("en-US")} items)`}
            cropNote={toolbarCropNote}
            actionNotice={actionNotice}
          />
          <Pressable
            onPress={() => setHelpOpen((previous) => !previous)}
            accessibilityRole="button"
            accessibilityState={{ expanded: helpOpen }}
            accessibilityLabel="How targeting and hiding work"
            style={[themed.filterCheckbox, contentSized && themed.nativeHelpToggle]}
          >
            <Text style={themed.selectionChipText}>{helpOpen ? "▾" : "▸"} How targeting and hiding work</Text>
          </Pressable>
          {helpOpen && (
            <View testID="summary-help" style={{ gap: 4 }}>
              {HELP_TEXT.map((paragraph) => (
                <Text key={paragraph} style={themed.explanation}>
                  {paragraph}
                </Text>
              ))}
            </View>
          )}
          <View testID="summary-layout-columns" style={themed.columns}>
            <View
              testID="summary-top-row"
              style={[themed.topRow, !isWideSummary && themed.topRowStacked]}
            >
              {librarySection}
              {metricSection}
            </View>
            {collectionSection}
          </View>
        </SummaryLoadingFrame>
      </Panel>
      {metricCropSave.modal}
      {metricEdit !== null && (
        <MetricValueEditModal
          visible
          metric={metricEdit.metric}
          metricLabel={LABELS[metricEdit.metric]}
          collectionCode={metricEdit.collectionCode}
          libraryCode={metricEdit.libraryCode}
          serverlessUrl={serverlessUrl}
          currentValue={metricEdit.currentValue}
          unhealthyTargetPercent={metricEdit.unhealthyTargetPercent}
          onSave={(value, thresholdValue) => handleMetricValueSave(metricEdit, value, thresholdValue)}
          onClose={() => setMetricEdit(null)}
          onEditAll={(draft) => {
            if (!healthyItems.data) return;
            setAllMetricsEdit({
              libraryCode: metricEdit.libraryCode,
              collectionCode: metricEdit.collectionCode,
              values: getPairMetricValues(healthyItems.data, metricEdit.libraryCode, metricEdit.collectionCode),
              // What the cards show now: visible libraries and collections, plus the pair being edited.
              pairs: getShownPairs(
                healthyItems.data,
                libraryRows.map((row) => row.code),
                visibleCollectionRows.map((row) => row.collectionCode),
                { libraryCode: metricEdit.libraryCode, collectionCode: metricEdit.collectionCode },
              ),
              seed: draft,
              initialBatch: null,
              metrics: [...SUMMARY_CHART_TYPES],
            });
            setMetricEdit(null);
          }}
        />
      )}
      {allMetricsEdit !== null && (
        <AllMetricsEditModal
          visible
          collectionCode={allMetricsEdit.collectionCode}
          libraryCode={allMetricsEdit.libraryCode}
          serverlessUrl={serverlessUrl}
          values={allMetricsEdit.values}
          getValues={(lib, coll) => getPairMetricValues(healthyItems.data, lib, coll)}
          pairs={allMetricsEdit.pairs}
          seed={allMetricsEdit.seed}
          initialBatch={allMetricsEdit.initialBatch}
          metrics={allMetricsEdit.metrics}
          onSave={handleAllMetricsSave}
          onClose={() => setAllMetricsEdit(null)}
        />
      )}
    </View>
  );
};

export default TargetsSummaryChart;
