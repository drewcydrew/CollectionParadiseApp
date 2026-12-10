import type { HealthyItemsMetricKey, TargetsChartsResponse } from "../api/targetsCharts";
import type { StatisticsResponse } from "../api/statistics";
import { EDIT_METRIC_ORDER } from "./metricEditSave";
import type { MetricChange, PairMetricValue } from "./metricEditSave";

export type EditPair = { libraryCode: string; collectionCode: string };
export type PairBaseline = Record<HealthyItemsMetricKey, PairMetricValue>;
export type PairEdit = { value: number; targetText: string };
export type PairMetricChange = MetricChange & EditPair;

export const pairKey = (libraryCode: string, collectionCode: string): string =>
  JSON.stringify([libraryCode, collectionCode]);

/** Unsaved edits per library/collection pair, in the order the pairs were first edited. */
export type PairEditState = Record<string, { pair: EditPair; metrics: Partial<Record<HealthyItemsMetricKey, PairEdit>> }>;

/**
 * The library/collection pairs on screen, library by library in display order.
 * Only pairs that exist in the data are returned; `ensure` is always included.
 */
export const getShownPairs = (
  data: TargetsChartsResponse | null,
  libraryCodes: string[],
  collectionCodes: string[],
  ensure?: EditPair,
): EditPair[] => {
  const pairs: EditPair[] = [];
  const seen = new Set<string>();
  const add = (pair: EditPair) => {
    const key = pairKey(pair.libraryCode, pair.collectionCode);
    if (seen.has(key)) return;
    seen.add(key);
    pairs.push(pair);
  };
  for (const libraryCode of libraryCodes) {
    const library = data?.byLibrary.find((row) => row.libraryCode === libraryCode);
    if (!library) continue;
    const held = new Set(library.collections.map((row) => row.collectionCode));
    for (const collectionCode of collectionCodes) {
      if (held.has(collectionCode)) add({ libraryCode, collectionCode });
    }
  }
  if (ensure) add(ensure);
  return pairs;
};

const unique = (values: string[]) => Array.from(new Set(values));

/** Libraries that hold the collection, in display order; the current library is always listed. */
export const getLibraryOptions = (pairs: EditPair[], collectionCode: string, currentLibrary: string): string[] =>
  unique([
    ...pairs.filter((pair) => pair.collectionCode === collectionCode).map((pair) => pair.libraryCode),
    currentLibrary,
  ]);

/** Collections the library holds, in display order; the current collection is always listed. */
export const getCollectionOptions = (pairs: EditPair[], libraryCode: string, currentCollection: string): string[] =>
  unique([
    ...pairs.filter((pair) => pair.libraryCode === libraryCode).map((pair) => pair.collectionCode),
    currentCollection,
  ]);

/**
 * Pairs in a batch: every existing pair whose library and collection are both selected.
 * `ensure` (the pair being edited) is always included.
 */
export const getBatchPairs = (
  pairs: EditPair[],
  libraryCodes: string[],
  collectionCodes: string[],
  ensure: EditPair,
): EditPair[] => {
  const libraries = new Set(libraryCodes);
  const collections = new Set(collectionCodes);
  const batch = pairs.filter((pair) => libraries.has(pair.libraryCode) && collections.has(pair.collectionCode));
  const ensureKey = pairKey(ensure.libraryCode, ensure.collectionCode);
  if (!batch.some((pair) => pairKey(pair.libraryCode, pair.collectionCode) === ensureKey)) batch.push(ensure);
  return batch;
};

/** The libraries and collections a batch covers. */
export type BatchSelection = { libraries: string[]; collections: string[] };

/**
 * The batch the Targeting "Edit" opens. Targeted libraries and collections are used as they are; a side
 * with nothing targeted covers every shown one. Null when no existing pair is covered.
 */
export const getTargetedBatch = (
  data: TargetsChartsResponse | null,
  shownLibraries: string[],
  shownCollections: string[],
  targetedLibraries: string[],
  targetedCollections: string[],
): { pairs: EditPair[]; batch: BatchSelection } | null => {
  const pairs = getShownPairs(
    data,
    targetedLibraries.length > 0 ? targetedLibraries : shownLibraries,
    targetedCollections.length > 0 ? targetedCollections : shownCollections,
  );
  if (pairs.length === 0) return null;
  return {
    pairs,
    batch: {
      libraries: unique(pairs.map((pair) => pair.libraryCode)),
      collections: unique(pairs.map((pair) => pair.collectionCode)),
    },
  };
};

type Distribution = [number, number][];

const sumDistributions = (lists: (Distribution | undefined)[]): Distribution | undefined => {
  if (lists.every((list) => list === undefined)) return undefined;
  const totals = new Map<number, number>();
  for (const list of lists) {
    for (const [value, count] of list ?? []) totals.set(value, (totals.get(value) ?? 0) + count);
  }
  return Array.from(totals.entries()).sort(([a], [b]) => a - b);
};

const lowest = (values: (number | null | undefined)[]): number | null => {
  const present = values.filter((value): value is number => typeof value === "number");
  return present.length ? Math.min(...present) : null;
};

const highest = (values: (number | null | undefined)[]): number | null => {
  const present = values.filter((value): value is number => typeof value === "number");
  return present.length ? Math.max(...present) : null;
};

/** Statistics for several pairs read as one set: counts and distributions are summed, ranges widened. */
export const combineStatistics = (list: StatisticsResponse[]): StatisticsResponse => {
  const pick = <K extends keyof StatisticsResponse>(key: K) => list.map((stats) => stats[key]);
  return {
    count: list.reduce((total, stats) => total + stats.count, 0),
    min_age: lowest(pick("min_age")),
    max_age: highest(pick("max_age")),
    min_age_months: lowest(pick("min_age_months") as (number | null | undefined)[]),
    max_age_months: highest(pick("max_age_months") as (number | null | undefined)[]),
    min_charges: lowest(pick("min_charges")),
    max_charges: highest(pick("max_charges")),
    min_inactive_months: lowest(pick("min_inactive_months")),
    max_inactive_months: highest(pick("max_inactive_months")),
    age_distribution: sumDistributions(pick("age_distribution")) ?? [],
    age_months_distribution: sumDistributions(pick("age_months_distribution")),
    doa_distribution: sumDistributions(pick("doa_distribution")) ?? [],
    doa_months_distribution: sumDistributions(pick("doa_months_distribution")),
    charges_distribution: sumDistributions(pick("charges_distribution")) ?? [],
    inactivity_distribution: sumDistributions(pick("inactivity_distribution")) ?? [],
  };
};

/** Changed attributes of every edited pair, using the draft rules: blank target keeps the current one. */
export const diffPairEdits = (
  edits: PairEditState,
  baselines: Record<string, PairBaseline>,
): { changes: PairMetricChange[]; invalid: boolean } => {
  const changes: PairMetricChange[] = [];
  let invalid = false;
  for (const [key, { pair, metrics }] of Object.entries(edits)) {
    const baseline = baselines[key];
    if (!baseline) continue;
    for (const metric of EDIT_METRIC_ORDER) {
      const edit = metrics[metric];
      if (!edit) continue;
      const text = edit.targetText.trim();
      const parsed = text === "" ? null : Number(text);
      const valid = parsed === null || (Number.isInteger(parsed) && parsed >= 1 && parsed <= 100);
      if (!valid) {
        invalid = true;
        continue;
      }
      const saved = baseline[metric];
      const valueChanged = saved.value === null || edit.value !== saved.value;
      const targetChanged = parsed !== null && parsed !== saved.targetPercent;
      if (!valueChanged && !targetChanged) continue;
      changes.push({
        ...pair,
        metric,
        value: edit.value,
        ...(targetChanged && parsed !== null ? { thresholdValue: parsed } : {}),
      });
    }
  }
  return { changes, invalid };
};
