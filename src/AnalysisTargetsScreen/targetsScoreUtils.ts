import type {
  HealthyItemsMetricKey,
  TargetsChartCollectionRow,
  TargetsChartsResponse,
  TargetsChartType,
} from "../api/targetsCharts";
import { SUMMARY_CHART_TYPES } from "./targetsSharedData";
import type { SummaryChartType, TargetDataState } from "./targetsSharedData";

export const matchingDenominator = (row: TargetsChartCollectionRow): number =>
  row.matchingItemsIncludingLost ?? row.totalItems ?? 0;

export const averageNullable = (
  values: Array<number | null | undefined>,
): number | null => {
  const valid = values.filter(
    (value): value is number =>
      typeof value === "number" && Number.isFinite(value),
  );
  if (valid.length === 0) return null;

  return valid.reduce((sum, value) => sum + value, 0) / valid.length;
};

export const getCollectionMetricValue = (
  collection: Partial<Pick<TargetsChartCollectionRow, "minCharges" | "inactiveMonths" | "createdMonths" | "relativeUse">>,
  chartType?: TargetsChartType,
): number | null => {
  switch (chartType) {
    case "grubby":
      return collection.minCharges ?? null;
    case "dead":
      return collection.inactiveMonths ?? null;
    case "doa":
    case "age":
      return collection.createdMonths ?? null;
    case "relativeuse":
      return collection.relativeUse ?? null;
    default:
      return null;
  }
};

export const formatMetricValueText = (
  metricValue: number | null,
  chartType?: TargetsChartType,
): string | null => {
  if (metricValue == null) return "Metric: -";
  const roundedMetric = metricValue.toFixed(2);

  switch (chartType) {
    case "grubby":
      return `Metric >= ${roundedMetric} checkouts`;
    case "dead":
      return `Metric >= ${roundedMetric} months inactive`;
    case "doa":
    case "age":
      return `Metric >= ${roundedMetric} months old`;
    case "relativeuse":
      return `Metric = ${roundedMetric}x library average`;
    default:
      return null;
  }
};

const METRIC_RULE_UNITS: Partial<Record<TargetsChartType, string>> = {
  grubby: "checkouts",
  dead: "months inactive",
  doa: "months old",
  age: "months old",
};

/** Short "unhealthy when" rule, e.g. "≥ 12 months old"; integers drop trailing decimals. */
export const formatMetricRule = (
  metricValue: number | null,
  chartType: TargetsChartType,
): string | null => {
  const unit = METRIC_RULE_UNITS[chartType];
  if (metricValue == null || unit === undefined) return null;
  return `≥ ${Number(metricValue.toFixed(2))} ${unit}`;
};

export const getAllowedItems = (
  totalItems: number,
  targetPercent: number | null,
): number | null =>
  targetPercent === null || totalItems <= 0
    ? null
    : Math.round((totalItems * Math.max(0, targetPercent)) / 100);

/** Upper end of the gauge bar: a little headroom beyond the larger of rate and target. */
export const getBulletScaleMax = (
  ratePercent: number | null,
  targetPercent: number | null,
): number => {
  const largest = Math.max(ratePercent ?? 0, targetPercent ?? 0);
  return Math.min(100, Math.max(5, Math.ceil(largest * 1.25)));
};

type TargetStatusRow = Pick<CollectionGaugeSummary, "thresholdStatus">;

export const isOverTarget = (row: TargetStatusRow): boolean => row.thresholdStatus === "above";

export const countOverTarget = (rows: TargetStatusRow[]): number => rows.filter(isOverTarget).length;

/** With "hide healthy items" on, keeps rows over target plus any the user has targeted, so a targeted card never vanishes. */
export const filterUnhealthyRows = <T extends TargetStatusRow>(
  rows: T[],
  hideHealthy: boolean,
  isTargeted: (row: T) => boolean,
): T[] => hideHealthy ? rows.filter((row) => isOverTarget(row) || isTargeted(row)) : rows;

/** How many rows "hide healthy items" removes (or would remove): within target and not targeted. */
export const countHealthyRows = <T extends TargetStatusRow>(
  rows: T[],
  isTargeted: (row: T) => boolean,
): number => rows.filter((row) => !isOverTarget(row) && !isTargeted(row)).length;

/** Text-first status for a gauge card; null when the target cannot be evaluated. */
export const formatThresholdChip = (
  row: Pick<CollectionGaugeSummary, "thresholdStatus" | "thresholdDeltaItems">,
): { text: string; tone: "above" | "within"; glyph: string } | null => {
  if (row.thresholdStatus === null || row.thresholdDeltaItems === null) return null;
  return row.thresholdStatus === "above"
    ? { text: `▲ ${row.thresholdDeltaItems.toLocaleString()} over target`, tone: "above", glyph: "▲" }
    : { text: "✓ Within target", tone: "within", glyph: "✓" };
};

export const weightedThreshold = (
  rows: Array<{ thresholdValue?: number | null; totalItems: number }>,
): number | null => {
  const valid = rows.filter((row) => row.thresholdValue != null && row.totalItems > 0);
  if (!valid.length) return null;
  const weightSum = valid.reduce((sum, row) => sum + row.totalItems, 0);
  if (weightSum <= 0) return null;
  return valid.reduce((sum, row) => sum + row.totalItems * (row.thresholdValue ?? 0), 0) / weightSum;
};

export type Evaluation = {
  matchingItems: number;
  totalItems: number;
  target: number | null;
  targetCoverage?: { configured: number; total: number };
};

const evaluateCollections = (collections: TargetsChartCollectionRow[]): Evaluation | null => {
  if (collections.some((row) => {
    const total = matchingDenominator(row);
    const matching = row.matchingItems ?? 0;
    return !Number.isFinite(total) || !Number.isFinite(matching) ||
      total < 0 || matching < 0 || matching > total;
  })) return null;
  const denominator = collections.reduce((sum, row) => sum + matchingDenominator(row), 0);
  const numerator = collections.reduce((sum, row) => sum + (row.matchingItems ?? 0), 0);
  const target = weightedThreshold(collections.map((row) => ({
    thresholdValue: row.thresholdValue,
    totalItems: matchingDenominator(row),
  })));
  if (!Number.isFinite(denominator) || !Number.isFinite(numerator)) return null;
  return {
    matchingItems: numerator,
    totalItems: denominator,
    target: target !== null && Number.isFinite(target) ? target : null,
  };
};

export const evaluateLibrary = (
  data: TargetsChartsResponse,
  libraryCode: string,
  collectionCodes?: string[],
): Evaluation | null => {
  const library = data.byLibrary.find((row) => row.libraryCode === libraryCode);
  if (!library) return null;
  const collections = collectionCodes?.length
    ? library.collections.filter((row) => collectionCodes.includes(row.collectionCode))
    : library.collections;
  return evaluateCollections(collections);
};

export type CollectionGaugeSummary = ItemSummary & {
  collectionCode: string;
  metricFindings?: Partial<Record<SummaryChartType, number>>;
  metricValues?: Partial<Record<SummaryChartType, number | null>>;
  unhealthyTargetPercent: number | null;
  targetCoverage: { configured: number; total: number };
  thresholdStatus: "above" | "below" | "at" | null;
  thresholdDeltaItems: number | null;
  exceeded: boolean;
};

export const sortCollectionsBySeverity = (
  collections: CollectionGaugeSummary[],
): CollectionGaugeSummary[] => [...collections].sort((a, b) => {
  const rank = (row: CollectionGaugeSummary) =>
    row.thresholdStatus === "above" ? 0 : row.thresholdStatus === null ? 2 : 1;
  const severityOrder = rank(a) - rank(b);
  if (severityOrder !== 0) return severityOrder;
  if (a.thresholdStatus === "above" && b.thresholdStatus === "above" &&
      a.totalItems > 0 && b.totalItems > 0 &&
      a.unhealthyTargetPercent !== null && b.unhealthyTargetPercent !== null) {
    const aExcess = a.reviewItems * 100 / a.totalItems - a.unhealthyTargetPercent;
    const bExcess = b.reviewItems * 100 / b.totalItems - b.unhealthyTargetPercent;
    if (aExcess !== bExcess) return bExcess - aExcess;
  }
  return a.collectionCode.localeCompare(b.collectionCode);
});

export const sortCollectionHotspots = (
  collections: CollectionGaugeSummary[],
): CollectionGaugeSummary[] => collections
  .filter((row) => row.exceeded)
  .sort((a, b) =>
    (b.thresholdDeltaItems ?? 0) - (a.thresholdDeltaItems ?? 0) ||
    b.reviewItems - a.reviewItems ||
    a.collectionCode.localeCompare(b.collectionCode),
  );

const evaluateCollection = (row: TargetsChartCollectionRow): Evaluation | null => {
  const totalItems = matchingDenominator(row);
  const matchingItems = row.matchingItems ?? 0;
  if (!Number.isFinite(totalItems) || !Number.isFinite(matchingItems) ||
    totalItems < 0 || matchingItems < 0 || matchingItems > totalItems) return null;
  const target = totalItems > 0 && row.thresholdValue != null && Number.isFinite(row.thresholdValue)
    ? row.thresholdValue
    : null;
  return { matchingItems, totalItems, target };
};

const collectionExcess = (evaluation: Evaluation | null): number => {
  if (!evaluation || evaluation.target === null || evaluation.totalItems <= 0) return 0;
  const allowedItems = evaluation.totalItems * Math.max(0, evaluation.target) / 100;
  return Math.max(0, Math.ceil(evaluation.matchingItems - allowedItems));
};

export const buildCollectionGaugeSummaries = (
  data: TargetsChartsResponse,
  libraryCode: string,
): CollectionGaugeSummary[] | null => {
  if (!data.byLibrary.some((row) => row.libraryCode === libraryCode)) return null;
  return buildLibraryCollectionSummary(data, [libraryCode], []).collections;
};

type SummaryInput = Record<SummaryChartType, Pick<TargetDataState, "data" | "loading" | "error">>;
export type ItemSummary = {
  reviewItems: number;
  healthyItems: number;
  totalItems: number;
  unavailable: number;
  hasData: boolean;
  percent: number | null;
};
export type ChartItemSummary = ItemSummary & {
  healthyTargetPercent: number | null;
  targetCoverage: { configured: number; total: number };
  detail: Evaluation | null;
};
const summarize = (evaluations: Array<Evaluation | null>): ItemSummary => {
  const available = evaluations.filter((item): item is Evaluation => item !== null);
  const matchingItems = available.reduce((sum, item) => sum + item.matchingItems, 0);
  const totalItems = available.reduce((sum, item) => sum + item.totalItems, 0);
  const healthyItems = totalItems - matchingItems;
  return {
    reviewItems: matchingItems,
    healthyItems,
    totalItems,
    unavailable: evaluations.length - available.length,
    hasData: available.length > 0,
    percent: totalItems > 0 ? healthyItems * 100 / totalItems : null,
  };
};

export type LibraryCollectionSummary = {
  libraries: Array<{ code: string; exceedingTargetBy: number | null } & ItemSummary>;
  collections: CollectionGaugeSummary[];
};

export const buildLibraryCollectionSummary = (
  data: TargetsChartsResponse,
  selectedLibraries: string[],
  selectedCollections: string[],
): LibraryCollectionSummary => {
  const libraries = data.byLibrary.map((library) => {
    const evaluation = evaluateLibrary(data, library.libraryCode, selectedCollections);
    const collections = selectedCollections.length
      ? library.collections.filter((row) => selectedCollections.includes(row.collectionCode))
      : library.collections;
    return {
      code: library.libraryCode,
      exceedingTargetBy: evaluation === null
        ? null
        : collections.reduce((sum, row) => sum + collectionExcess(evaluateCollection(row)), 0),
      ...summarize([evaluation]),
    };
  }).sort((a, b) => a.code.localeCompare(b.code));
  const activeLibraries = selectedLibraries.length
    ? data.byLibrary.filter((library) => selectedLibraries.includes(library.libraryCode))
    : data.byLibrary;
  const collectionCodes = Array.from(new Set(activeLibraries.flatMap((library) =>
    library.collections.map((collection) => collection.collectionCode),
  )));
  const collections = collectionCodes.map((collectionCode) => {
    const rows = activeLibraries.flatMap((library) =>
      library.collections.filter((collection) => collection.collectionCode === collectionCode),
    );
    const evaluations = rows.map(evaluateCollection);
    const itemSummary = summarize(evaluations);
    const configuredTargets = evaluations.filter(
      (item): item is Evaluation => item !== null && item.target !== null && item.totalItems > 0,
    );
    const target = weightedThreshold(configuredTargets.map((item) => ({
      thresholdValue: item.target,
      totalItems: item.totalItems,
    })));
    const allowedFlaggedItems = target === null
      ? null
      : itemSummary.totalItems * Math.max(0, Math.min(100, target)) / 100;
    const difference = itemSummary.unavailable > 0 || allowedFlaggedItems === null
      ? null
      : itemSummary.reviewItems - allowedFlaggedItems;
    const thresholdStatus: CollectionGaugeSummary["thresholdStatus"] = difference === null
      ? null
      : difference > 0 ? "above" : difference < 0 ? "below" : "at";
    return {
      collectionCode,
      ...itemSummary,
      unhealthyTargetPercent: target,
      targetCoverage: { configured: configuredTargets.length, total: rows.length },
      thresholdStatus,
      thresholdDeltaItems: difference === null ? null : Math.ceil(Math.abs(difference)),
      exceeded: thresholdStatus === "above",
    };
  });
  return { libraries, collections };
};

export type HealthyItemsSummary = {
  libraries: Array<{
    code: string;
    exceedingTargetBy: number | null;
    metricFindings: Partial<Record<SummaryChartType, number>>;
    metricValues: Partial<Record<SummaryChartType, number | null>>;
    unhealthyTargetPercent: number | null;
    thresholdStatus: CollectionGaugeSummary["thresholdStatus"];
    thresholdDeltaItems: number | null;
  } & ChartItemSummary>;
  collections: CollectionGaugeSummary[];
  metrics: Array<CollectionGaugeSummary & { code: SummaryChartType; metricValue: number | null }>;
};

export type LibraryHealthHotspot = {
  code: string;
  excessItems: number;
};

export const buildLibraryHealthHotspots = (
  libraries: HealthyItemsSummary["libraries"],
  selectedLibraries: string[] = [],
): LibraryHealthHotspot[] => libraries
  .filter((row) => selectedLibraries.length === 0 || selectedLibraries.includes(row.code))
  .flatMap((row) => {
    if (!row.hasData || row.unavailable > 0 || row.totalItems <= 0 ||
      row.percent === null || row.healthyTargetPercent === null ||
      row.percent >= row.healthyTargetPercent) return [];
    const allowedFindings = row.totalItems * (100 - row.healthyTargetPercent) / 100;
    const excessItems = Math.ceil(row.reviewItems - allowedFindings);
    return excessItems > 0 ? [{ code: row.code, excessItems }] : [];
  })
  .sort((a, b) =>
    b.excessItems - a.excessItems || a.code.localeCompare(b.code),
  );

export const unionMatchingItems = (
  row: TargetsChartCollectionRow,
  metricKeys: HealthyItemsMetricKey[],
): number | null => {
  if (!Array.isArray(row.metricCombinations)) return null;
  // Combinations are exclusive per barcode, so summing those that touch a selected metric counts each item once.
  return row.metricCombinations.reduce(
    (sum, combination) => combination.metrics.some((key) => metricKeys.includes(key))
      ? sum + combination.count
      : sum,
    0,
  );
};

// Display order doubles as ownership order: an item shared by several selected metrics is attributed to the first one.
const METRIC_OWNERSHIP_ORDER: HealthyItemsMetricKey[] = ["doa", "dead", "age", "grubby"];

export const exclusiveMetricFindings = (
  row: TargetsChartCollectionRow,
  metricKeys: HealthyItemsMetricKey[],
): Partial<Record<SummaryChartType, number>> | null => {
  if (!Array.isArray(row.metricCombinations)) return null;
  const selected = METRIC_OWNERSHIP_ORDER.filter((key) => metricKeys.includes(key));
  const findings: Partial<Record<SummaryChartType, number>> = {};
  for (const combination of row.metricCombinations) {
    if (combination.count <= 0) continue;
    const owner = selected.find((key) => combination.metrics.includes(key));
    if (owner) findings[owner] = (findings[owner] ?? 0) + combination.count;
  }
  return findings;
};

// Returns no per-metric split unless every valid row supplies combinations, so totals always sum to the headline count.
const sumExclusiveFindings = (
  rows: TargetsChartCollectionRow[],
  metricKeys: HealthyItemsMetricKey[],
): Partial<Record<SummaryChartType, number>> => {
  const perRow = rows.map((row) => exclusiveMetricFindings(row, metricKeys));
  if (perRow.length === 0 || perRow.some((findings) => findings === null)) return {};
  const totals: Partial<Record<SummaryChartType, number>> = {};
  for (const metricKey of metricKeys) {
    totals[metricKey] = perRow.reduce((sum, findings) => sum + (findings?.[metricKey] ?? 0), 0);
  }
  return totals;
};

const evaluateHealthyMetrics = (
  row: TargetsChartCollectionRow,
  metricKeys: HealthyItemsMetricKey[],
): Evaluation | null => {
  if (metricKeys.length === 0) return null;
  let totalItems: number | null = null;
  let matchingItems = 0;
  let target = 0;
  let configuredTargets = 0;
  for (const metricKey of metricKeys) {
    const metric = row[metricKey];
    if (!metric ||
      !Number.isFinite(metric.matchingItems) ||
      !Number.isFinite(metric.totalItems) ||
      metric.matchingItems < 0 ||
      metric.totalItems < 0 ||
      metric.matchingItems > metric.totalItems) return null;
    const metricTotal = row.totalItems ?? metric.totalItems;
    if (!Number.isFinite(metricTotal) || metricTotal < 0 || metric.totalItems !== metricTotal) return null;
    if (totalItems !== null && totalItems !== metricTotal) return null;
    totalItems = metricTotal;
    matchingItems += metric.matchingItems;
    if (metric.thresholdValue != null && Number.isFinite(metric.thresholdValue)) {
      target += metric.thresholdValue;
      configuredTargets += 1;
    }
  }
  const union = unionMatchingItems(row, metricKeys);
  if (union !== null) {
    if (union > (totalItems ?? 0)) return null;
    matchingItems = union;
  }
  if (totalItems === null || !Number.isFinite(matchingItems) || !Number.isFinite(target)) return null;
  return {
    matchingItems,
    totalItems,
    target: configuredTargets > 0 ? target : null,
    targetCoverage: { configured: configuredTargets, total: metricKeys.length },
  };
};

const buildGaugeSummary = (
  collectionCode: string,
  evaluations: Array<Evaluation | null>,
  targetCoveragePerEvaluation = 1,
  metricFindings: Partial<Record<SummaryChartType, number>> = {},
): CollectionGaugeSummary => {
  const itemSummary = summarize(evaluations);
  const configuredTargets = evaluations.filter(
    (item): item is Evaluation => item !== null && item.target !== null && item.totalItems > 0,
  );
  const target = weightedThreshold(configuredTargets.map((item) => ({
    thresholdValue: item.target,
    totalItems: item.totalItems,
  })));
  const allowedFlaggedItems = target === null
    ? null
    : itemSummary.totalItems * Math.max(0, target) / 100;
  const difference = itemSummary.unavailable > 0 || allowedFlaggedItems === null
    ? null
    : itemSummary.reviewItems - allowedFlaggedItems;
  const thresholdStatus: CollectionGaugeSummary["thresholdStatus"] = difference === null
    ? null
    : difference > 0 ? "above" : difference < 0 ? "below" : "at";
  return {
    collectionCode,
    ...itemSummary,
    metricFindings,
    unhealthyTargetPercent: target,
    targetCoverage: {
      configured: evaluations.reduce((sum, item) => sum + (item?.targetCoverage?.configured ?? 0), 0),
      total: evaluations.length * targetCoveragePerEvaluation,
    },
    thresholdStatus,
    thresholdDeltaItems: difference === null ? null : Math.ceil(Math.abs(difference)),
    exceeded: thresholdStatus === "above",
  };
};

/** Average stored target for one attribute across the rows in a crop scope; empty lists mean all. */
export const getScopeMetricValue = (
  data: TargetsChartsResponse,
  metric: SummaryChartType,
  selectedLibraries: string[],
  selectedCollections: string[],
): number | null => averageNullable(
  data.byLibrary
    .filter((library) => selectedLibraries.length === 0 || selectedLibraries.includes(library.libraryCode))
    .flatMap((library) => library.collections)
    .filter((row) => selectedCollections.length === 0 || selectedCollections.includes(row.collectionCode))
    .map((row) => getCollectionMetricValue(row[metric] ?? {}, metric)),
);

export const buildHealthyItemsSummary = (
  data: TargetsChartsResponse,
  selectedLibraries: string[],
  selectedCollections: string[],
  selectedMetrics: SummaryChartType[],
): HealthyItemsSummary => {
  const activeMetrics: SummaryChartType[] = selectedMetrics.length
    ? selectedMetrics
    : [...SUMMARY_CHART_TYPES];
  const libraries = data.byLibrary.map((library) => {
    const rows = selectedCollections.length
      ? library.collections.filter((row) => selectedCollections.includes(row.collectionCode))
      : library.collections;
    const evaluations = rows.map((row) => evaluateHealthyMetrics(row, activeMetrics));
    const validRows = rows.filter((_, index) => evaluations[index] !== null);
    const metricFindings = sumExclusiveFindings(validRows, activeMetrics);
    const itemSummary = summarize(evaluations);
    const configuredTargets = evaluations.filter(
      (item): item is Evaluation => item !== null && item.target !== null && item.totalItems > 0,
    );
    const unhealthyTarget = weightedThreshold(configuredTargets.map((item) => ({
      thresholdValue: item.target,
      totalItems: item.totalItems,
    })));
    const gauge = buildGaugeSummary(library.libraryCode, evaluations, activeMetrics.length);
    const metricValues: Partial<Record<SummaryChartType, number | null>> = {};
    for (const metricKey of activeMetrics) {
      metricValues[metricKey] = averageNullable(rows.map((row) =>
        getCollectionMetricValue(row[metricKey] ?? {}, metricKey),
      ));
    }
    return {
      code: library.libraryCode,
      ...itemSummary,
      metricFindings,
      metricValues,
      healthyTargetPercent: unhealthyTarget === null ? null : 100 - unhealthyTarget,
      unhealthyTargetPercent: gauge.unhealthyTargetPercent,
      thresholdStatus: gauge.thresholdStatus,
      thresholdDeltaItems: gauge.thresholdDeltaItems,
      targetCoverage: {
        configured: evaluations.reduce((sum, item) => sum + (item?.targetCoverage?.configured ?? 0), 0),
        total: evaluations.length * activeMetrics.length,
      },
      detail: evaluations.length === 1 ? evaluations[0] : null,
      exceedingTargetBy: rows.reduce((sum, row) =>
        sum + collectionExcess(evaluateHealthyMetrics(row, activeMetrics)), 0),
    };
  });

  const activeLibraries = selectedLibraries.length
    ? data.byLibrary.filter((library) => selectedLibraries.includes(library.libraryCode))
    : data.byLibrary;
  const collectionCodes = Array.from(new Set(activeLibraries.flatMap((library) =>
    library.collections.map((row) => row.collectionCode),
  )));
  const collections = collectionCodes.map((collectionCode) => {
    const rows = activeLibraries.flatMap((library) =>
      library.collections.filter((row) => row.collectionCode === collectionCode),
    );
    const validRows = rows.filter((row) => evaluateHealthyMetrics(row, activeMetrics) !== null);
    const metricFindings = sumExclusiveFindings(validRows, activeMetrics);
    const metricValues: Partial<Record<SummaryChartType, number | null>> = {};
    for (const metricKey of activeMetrics) {
      metricValues[metricKey] = averageNullable(rows.map((row) =>
        getCollectionMetricValue(row[metricKey] ?? {}, metricKey),
      ));
    }
    return {
      ...buildGaugeSummary(
        collectionCode,
        rows.map((row) => evaluateHealthyMetrics(row, activeMetrics)),
        activeMetrics.length,
        metricFindings,
      ),
      metricValues,
    };
  });

  const metricRows = activeLibraries.flatMap((library) =>
    library.collections.filter((row) =>
      !selectedCollections.length || selectedCollections.includes(row.collectionCode),
    ),
  );
  const metrics = SUMMARY_CHART_TYPES.map((metricKey) => ({
    code: metricKey,
    metricValue: averageNullable(metricRows.map((row) =>
      getCollectionMetricValue(row[metricKey] ?? {}, metricKey),
    )),
    ...buildGaugeSummary(metricKey, metricRows.map((row) =>
      evaluateHealthyMetrics(row, [metricKey]),
    )),
  }));
  return { libraries, collections, metrics };
};

export type OverallHealthSummary = {
  healthyPercent: number | null;
  totalItems: number;
  unavailable: number;
};

export const buildOverallHealthSummary = (
  data: TargetsChartsResponse,
  selectedLibraries: string[] = [],
  selectedCollections: string[] = [],
  selectedMetrics: SummaryChartType[] = [...SUMMARY_CHART_TYPES],
): OverallHealthSummary => {
  const activeMetrics = selectedMetrics.length ? selectedMetrics : [...SUMMARY_CHART_TYPES];
  const libraries = selectedLibraries.length
    ? data.byLibrary.filter((library) => selectedLibraries.includes(library.libraryCode))
    : data.byLibrary;
  const selectedRows = libraries.flatMap((library) => library.collections.filter((row) =>
    !selectedCollections.length || selectedCollections.includes(row.collectionCode),
  ));
  const evaluations = selectedRows.map((row) => evaluateHealthyMetrics(row, activeMetrics));
  const available = evaluations.filter((item): item is Evaluation => item !== null);
  const healthyItems = available.reduce((sum, item) => sum + item.totalItems - item.matchingItems, 0);
  const totalItems = available.reduce((sum, item) => sum + item.totalItems, 0);
  const unavailable = evaluations.length - available.length;
  const incomplete = unavailable > 0;
  const healthyPercent = !incomplete && totalItems > 0 &&
      Number.isFinite(healthyItems) && Number.isFinite(totalItems)
    ? Math.max(0, Math.min(100, healthyItems * 100 / totalItems))
    : null;

  return { healthyPercent, totalItems, unavailable };
};

export const buildTargetsSummary = (
  charts: SummaryInput,
  selectedLibraries: string[],
  selectedTypes: SummaryChartType[],
) => {
  const libraries = Array.from(new Set(SUMMARY_CHART_TYPES.flatMap((type) =>
    charts[type].data?.byLibrary.map((library) => library.libraryCode) ?? [],
  ))).sort((a, b) => a.localeCompare(b));
  const activeTypes = selectedTypes.length ? selectedTypes : SUMMARY_CHART_TYPES;
  const activeLibraries = selectedLibraries.length ? selectedLibraries : libraries;
  const evaluation = (type: SummaryChartType, library: string): Evaluation | null =>
    charts[type].data ? evaluateLibrary(charts[type].data, library) : null;
  return {
    libraries: libraries.map((code) => ({
      code,
      ...summarize(activeTypes.map((type) => evaluation(type, code))),
    })),
    types: SUMMARY_CHART_TYPES.map((type): { code: SummaryChartType } & ChartItemSummary => {
      const evaluations = activeLibraries.map((library) => evaluation(type, library));
      const configuredTargets = evaluations.filter(
        (item): item is Evaluation => item !== null && item.target !== null && item.totalItems > 0,
      );
      const unhealthyTarget = weightedThreshold(configuredTargets.map((item) => ({
        thresholdValue: item.target,
        totalItems: item.totalItems,
      })));
      return {
        code: type,
        ...summarize(evaluations),
        healthyTargetPercent: unhealthyTarget === null ? null : 100 - unhealthyTarget,
        targetCoverage: { configured: configuredTargets.length, total: activeLibraries.length },
        detail: activeLibraries.length === 1 ? evaluation(type, activeLibraries[0]) : null,
      };
    }),
    partial: SUMMARY_CHART_TYPES.some((type) => charts[type].loading || charts[type].error),
  };
};
