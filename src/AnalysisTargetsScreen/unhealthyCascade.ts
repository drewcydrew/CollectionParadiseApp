import type { TargetsChartsResponse } from "../api/targetsCharts";
import { buildHealthyItemsSummary, isOverTarget } from "./targetsScoreUtils";
import { SUMMARY_CHART_TYPES } from "./targetsSharedData";
import type { SummaryChartType } from "./targetsSharedData";

export type CascadeInput = {
  data: TargetsChartsResponse | null;
  /** Manual selections made by the user. Empty means "not narrowed". */
  libraries: string[];
  collections: string[];
  selectedMetrics: SummaryChartType[];
  onlyUnhealthy: boolean;
};

export type CascadeCount = { total: number; over: number };

export type UnhealthyCascade = {
  active: boolean;
  /** What the summary is targeting: manual choices, or the unhealthy ones found automatically. */
  libraries: string[];
  metrics: SummaryChartType[];
  collections: string[];
  /** Collections used to aggregate library and metric numbers (manual choice only). */
  summaryCollections: string[];
  auto: { libraries: boolean; metrics: boolean; collections: boolean };
  /** Rows to display at each level: the unhealthy ones plus anything chosen manually. */
  show: { libraries: string[]; metrics: SummaryChartType[]; collections: string[] };
  counts: { libraries: CascadeCount; metrics: CascadeCount; collections: CascadeCount };
  noUnhealthyLibraries: boolean;
};

/** Stands in for "no collections" in a selection, because an empty collections list means "All". */
export const NO_COLLECTIONS = "__none__";

export type UnhealthySelection = {
  libraries: string[];
  metrics: SummaryChartType[];
  collections: string[];
};

const unique = <T,>(items: T[]): T[] => Array.from(new Set(items));
const inOrder = (metrics: SummaryChartType[]) => SUMMARY_CHART_TYPES.filter((type) => metrics.includes(type));

/**
 * "Only unhealthy" works top-down: the libraries over target, then the metrics over target
 * within those libraries, then the collections over target within those. Each library is judged
 * on its own, because a metric or collection that is over target in one library can look
 * healthy once all libraries are added together.
 */
export const resolveUnhealthyCascade = ({
  data,
  libraries,
  collections,
  selectedMetrics,
  onlyUnhealthy,
}: CascadeInput): UnhealthyCascade => {
  const manualMetrics = selectedMetrics.length > 0 && selectedMetrics.length < SUMMARY_CHART_TYPES.length
    ? selectedMetrics
    : [];
  const passthrough: UnhealthyCascade = {
    active: false,
    libraries,
    metrics: selectedMetrics,
    collections,
    summaryCollections: collections,
    auto: { libraries: false, metrics: false, collections: false },
    show: { libraries, metrics: selectedMetrics, collections },
    counts: {
      libraries: { total: 0, over: 0 },
      metrics: { total: 0, over: 0 },
      collections: { total: 0, over: 0 },
    },
    noUnhealthyLibraries: false,
  };
  if (!onlyUnhealthy || !data) return passthrough;

  const base = buildHealthyItemsSummary(data, [], collections, selectedMetrics);
  const unhealthyLibraries = base.libraries.filter(isOverTarget).map((row) => row.code);
  const effectiveLibraries = libraries.length > 0 ? libraries : unhealthyLibraries;
  const autoLibraries = libraries.length === 0;

  const perLibrary = effectiveLibraries.map((library) =>
    buildHealthyItemsSummary(data, [library], collections, selectedMetrics));
  const unhealthyMetrics = inOrder(unique(perLibrary.flatMap((summary) =>
    summary.metrics.filter(isOverTarget).map((row) => row.code))));
  const autoMetrics = manualMetrics.length === 0;
  const effectiveMetrics = autoMetrics
    ? (unhealthyMetrics.length > 0 ? unhealthyMetrics : selectedMetrics)
    : manualMetrics;

  const perLibraryCollections = effectiveLibraries.map((library) =>
    buildHealthyItemsSummary(data, [library], [], effectiveMetrics));
  const unhealthyCollections = unique(perLibraryCollections.flatMap((summary) =>
    summary.collections.filter(isOverTarget).map((row) => row.collectionCode)));
  const autoCollections = collections.length === 0;
  const effectiveCollections = autoCollections ? unhealthyCollections : collections;

  const display = buildHealthyItemsSummary(data, effectiveLibraries, collections, effectiveMetrics);
  const noUnhealthyLibraries = unhealthyLibraries.length === 0 && libraries.length === 0;
  return {
    active: true,
    libraries: effectiveLibraries,
    metrics: effectiveMetrics,
    collections: effectiveCollections,
    summaryCollections: collections,
    auto: { libraries: autoLibraries, metrics: autoMetrics, collections: autoCollections },
    show: {
      libraries: unique([...unhealthyLibraries, ...libraries]),
      metrics: noUnhealthyLibraries
        ? []
        : unhealthyMetrics.length > 0 || manualMetrics.length > 0
          ? inOrder(unique([...unhealthyMetrics, ...manualMetrics]))
          : effectiveMetrics,
      collections: unique([...unhealthyCollections, ...collections]),
    },
    counts: {
      libraries: { total: base.libraries.length, over: unhealthyLibraries.length },
      metrics: { total: display.metrics.length, over: unhealthyMetrics.length },
      collections: { total: base.collections.length, over: unhealthyCollections.length },
    },
    noUnhealthyLibraries,
  };
};

export type CurrentTargets = {
  libraries: string[];
  collections: string[];
  metrics: SummaryChartType[];
};

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((item) => b.includes(item));

/**
 * The targets that "Target unhealthy items" applies, as if every over-target card had been clicked.
 * It reads the summary the cards show under the current targets, so pressing it again follows cards
 * that became unhealthy once the view narrowed. Each section is replaced by its over-target cards, or
 * keeps its current targets when none are. Returns null when nothing is over target or the
 * result would not change the targeting.
 */
export const resolveUnhealthySelection = (
  data: TargetsChartsResponse | null,
  current: CurrentTargets = { libraries: [], collections: [], metrics: [...SUMMARY_CHART_TYPES] },
): UnhealthySelection | null => {
  if (!data) return null;
  const currentLibraries = current.libraries;
  const currentCollections = current.collections.filter((code) => code !== NO_COLLECTIONS);
  const currentMetrics = current.metrics.length ? inOrder(current.metrics) : [...SUMMARY_CHART_TYPES];
  const summary = buildHealthyItemsSummary(data, currentLibraries, currentCollections, currentMetrics);
  const overLibraries = summary.libraries.filter(isOverTarget).map((row) => row.code);
  const overMetrics = inOrder(summary.metrics.filter(isOverTarget).map((row) => row.code));
  const overCollections = unique(summary.collections.filter(isOverTarget).map((row) => row.collectionCode));
  if (overLibraries.length === 0 && overMetrics.length === 0 && overCollections.length === 0) return null;
  const next = {
    libraries: overLibraries.length ? overLibraries : currentLibraries,
    metrics: overMetrics.length ? overMetrics : currentMetrics,
    collections: overCollections.length ? overCollections : currentCollections,
  };
  const unchanged = sameSet(next.libraries, currentLibraries) &&
    sameSet(next.metrics, currentMetrics) &&
    sameSet(next.collections, currentCollections);
  return unchanged ? null : next;
};
