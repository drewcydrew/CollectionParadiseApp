import type {
  HealthyItemsMetricKey,
  TargetsChartCollectionRow,
  TargetsChartsResponse,
} from "../api/targetsCharts";
import { getCollectionMetricValue } from "./targetsScoreUtils";

export const EDIT_METRIC_ORDER: HealthyItemsMetricKey[] = ["doa", "dead", "grubby", "age"];

export type PairMetricValue = { value: number | null; targetPercent: number | null };

const finiteOrNull = (value: number | null | undefined): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

const readMetric = (row: TargetsChartCollectionRow | undefined, metric: HealthyItemsMetricKey): PairMetricValue => {
  if (!row) return { value: null, targetPercent: null };
  const source = row[metric];
  // Per-attribute rows carry the threshold; the flat row fields are the fallback.
  const value = finiteOrNull(getCollectionMetricValue(
    {
      minCharges: source?.minCharges ?? row.minCharges,
      inactiveMonths: source?.inactiveMonths ?? row.inactiveMonths,
      createdMonths: source?.createdMonths ?? row.createdMonths,
    },
    metric,
  ));
  return { value, targetPercent: finiteOrNull(source?.thresholdValue) };
};

/** Exact unhealthy-from value and allowed percentage of every attribute for one library/collection pair. */
export const getPairMetricValues = (
  data: TargetsChartsResponse | null,
  libraryCode: string,
  collectionCode: string,
): Record<HealthyItemsMetricKey, PairMetricValue> => {
  const row = data?.byLibrary
    .find((library) => library.libraryCode === libraryCode)
    ?.collections.find((collection) => collection.collectionCode === collectionCode);
  return {
    doa: readMetric(row, "doa"),
    dead: readMetric(row, "dead"),
    grubby: readMetric(row, "grubby"),
    age: readMetric(row, "age"),
  };
};

export type MetricChange = {
  metric: HealthyItemsMetricKey;
  value: number;
  thresholdValue?: number;
};

export type MetricSaveResult<T extends MetricChange = MetricChange> = {
  saved: T[];
  failed: Array<{ change: T; message: string }>;
};

/** Saves each change in order and reports which were stored, so a partial failure can be shown. */
export const saveMetricChanges = async <T extends MetricChange>(
  save: (change: T) => Promise<void>,
  changes: T[],
): Promise<MetricSaveResult<T>> => {
  const result: MetricSaveResult<T> = { saved: [], failed: [] };
  for (const change of changes) {
    try {
      await save(change);
      result.saved.push(change);
    } catch (error) {
      result.failed.push({
        change,
        message: error instanceof Error ? error.message : "Could not save.",
      });
    }
  }
  return result;
};
