import { expandCollectionCodes } from "../utils/collectionGroupings";
export type TargetsChartType =
  | "grubby"
  | "dead"
  | "doa"
  | "age"
  | "lifetimeturnover"
  | "annualturnover"
  | "percentonloan"
  | "relativeuse"
  | "shelffill"
  | "healthyitems";

export type HealthyItemsMetricKey = "doa" | "dead" | "age" | "grubby";

export interface TargetsHealthyItemsMetric {
  matchingItems: number;
  totalItems: number;
  createdMonths?: number | null;
  inactiveMonths?: number | null;
  minCharges?: number | null;
  thresholdValue?: number | null;
}

export interface TargetsMetricCombination {
  count: number;
  metrics: HealthyItemsMetricKey[];
}

export interface TargetsChartCollectionRow {
  collectionCode: string;
  metricCombinations?: TargetsMetricCombination[];
  matchingItems?: number;
  totalItems?: number;
  totalCheckouts?: number;
  totalDays?: number;
  relativeUse?: number | null;
  averageAnnualCheckouts?: number | null;
  onLoan?: number | null;
  onShelf?: number | null;
  metres?: number | null;
  availableMetres?: number | null;
  targetFillPercent?: number | null;
  averageWidth?: number | null;
  matchingItemsIncludingLost?: number | null;
  minCharges?: number | null;
  inactiveMonths?: number | null;
  createdMonths?: number | null;
  thresholdValue?: number | null;
  invalidItems?: number;
  doaItems?: number;
  deadItems?: number;
  ageItems?: number;
  grubbyItems?: number;
  doa?: TargetsHealthyItemsMetric;
  dead?: TargetsHealthyItemsMetric;
  age?: TargetsHealthyItemsMetric;
  grubby?: TargetsHealthyItemsMetric;
}

export interface TargetsChartLibraryRow {
  libraryCode: string;
  collections: TargetsChartCollectionRow[];
}

export interface TargetsChartsResponse {
  chartType: TargetsChartType;
  byLibrary: TargetsChartLibraryRow[];
}

export interface FetchTargetsChartsParams {
  chartType: TargetsChartType;
  libraryCode?: string;
  collectionCode?: string;
  status?: string;
  /** Comma-separated BISAC headings; one value is a partial match. */
  bisac?: string;
  /** Comma-separated DEI categories; one value is a partial match. */
  dei?: string;
  signal?: AbortSignal;
}

export const fetchTargetsCharts = async (
  serverlessUrl: string,
  params: FetchTargetsChartsParams,
): Promise<TargetsChartsResponse> => {
  const { chartType, libraryCode, collectionCode, status, bisac, dei, signal } = params;

  let url = `${serverlessUrl}/targets-charts?chartType=${encodeURIComponent(chartType)}&`;

  if (libraryCode) {
    url += `libraryCode=${encodeURIComponent(libraryCode)}&`;
  }
  const collectionCodes = await expandCollectionCodes(serverlessUrl, collectionCode);
  if (collectionCodes) {
    url += `collectionCode=${encodeURIComponent(collectionCodes)}&`;
  }
  if (status) {
    url += `status=${encodeURIComponent(status)}&`;
  }
  if (bisac) {
    url += `bisac=${encodeURIComponent(bisac)}&`;
  }
  if (dei) {
    url += `dei=${encodeURIComponent(dei)}&`;
  }

  console.log(`[targets-charts] ${chartType} request URL:`, url);
  const response = signal ? await fetch(url, { signal }) : await fetch(url);
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `HTTP ${response.status}: ${errorText || response.statusText}`,
    );
  }

  const raw = (await response.json()) as TargetsChartsResponse;
  console.log(`[targets-charts] ${chartType} raw response:`, JSON.stringify(raw, null, 2));
  const nullableFinite = (value: number | null | undefined): number | null =>
    typeof value === "number" && Number.isFinite(value) ? value : null;
  const normalizeMetric = (
    metric: TargetsHealthyItemsMetric | undefined,
  ): TargetsHealthyItemsMetric | undefined => metric ? ({
    matchingItems:
      typeof metric.matchingItems === "number" && Number.isFinite(metric.matchingItems)
        ? metric.matchingItems
        : 0,
    totalItems:
      typeof metric.totalItems === "number" && Number.isFinite(metric.totalItems)
        ? metric.totalItems
        : 0,
    createdMonths: nullableFinite(metric.createdMonths),
    inactiveMonths: nullableFinite(metric.inactiveMonths),
    minCharges: nullableFinite(metric.minCharges),
    thresholdValue: nullableFinite(metric.thresholdValue),
  }) : undefined;

  // Defensive normalization avoids NaN/undefined values causing chart issues.
  return {
    chartType: raw.chartType,
    byLibrary: (raw.byLibrary ?? []).map((lib) => ({
      libraryCode: lib.libraryCode,
      collections: (lib.collections ?? []).map((col) => ({
        collectionCode: col.collectionCode,
        matchingItems:
          typeof col.matchingItems === "number" &&
          Number.isFinite(col.matchingItems)
          ? col.matchingItems
          : 0,
        totalItems:
          typeof col.totalItems === "number" && Number.isFinite(col.totalItems)
            ? col.totalItems
            : 0,
        totalCheckouts:
          typeof col.totalCheckouts === "number" &&
          Number.isFinite(col.totalCheckouts)
          ? col.totalCheckouts
          : 0,
        totalDays:
          typeof col.totalDays === "number" && Number.isFinite(col.totalDays)
            ? col.totalDays
            : 0,
        relativeUse:
          typeof col.relativeUse === "number" && Number.isFinite(col.relativeUse)
            ? col.relativeUse
            : null,
        averageAnnualCheckouts:
          typeof col.averageAnnualCheckouts === "number" &&
          Number.isFinite(col.averageAnnualCheckouts)
            ? col.averageAnnualCheckouts
            : typeof col.totalCheckouts === "number" &&
                Number.isFinite(col.totalCheckouts) &&
                typeof col.totalDays === "number" &&
                Number.isFinite(col.totalDays) &&
                col.totalDays > 0
              ? (col.totalCheckouts / col.totalDays) * 365
              : null,
        onLoan:
          typeof col.onLoan === "number" && Number.isFinite(col.onLoan)
            ? col.onLoan
            : 0,
        onShelf:
          typeof col.onShelf === "number" && Number.isFinite(col.onShelf)
            ? col.onShelf
            : 0,
        metres:
          typeof col.metres === "number" && Number.isFinite(col.metres)
            ? col.metres
            : null,
        availableMetres:
          typeof col.availableMetres === "number" &&
          Number.isFinite(col.availableMetres)
            ? col.availableMetres
            : null,
        targetFillPercent:
          typeof col.targetFillPercent === "number" &&
          Number.isFinite(col.targetFillPercent)
            ? col.targetFillPercent
            : null,
        averageWidth:
          typeof col.averageWidth === "number" &&
          Number.isFinite(col.averageWidth)
            ? col.averageWidth
            : null,
        matchingItemsIncludingLost:
          typeof col.matchingItemsIncludingLost === "number" &&
          Number.isFinite(col.matchingItemsIncludingLost)
          ? col.matchingItemsIncludingLost
          : null,
        minCharges:
          col.minCharges == null || Number.isNaN(col.minCharges)
            ? null
            : col.minCharges,
        inactiveMonths:
          col.inactiveMonths == null || Number.isNaN(col.inactiveMonths)
            ? null
            : col.inactiveMonths,
        createdMonths:
          col.createdMonths == null || Number.isNaN(col.createdMonths)
            ? null
            : col.createdMonths,
        thresholdValue:
          chartType === "shelffill"
            ? (typeof col.targetFillPercent === "number" &&
                  Number.isFinite(col.targetFillPercent)
                ? col.targetFillPercent
                : col.thresholdValue == null || Number.isNaN(col.thresholdValue)
                  ? null
                  : col.thresholdValue)
            : col.thresholdValue == null || Number.isNaN(col.thresholdValue)
              ? null
              : col.thresholdValue,
        metricCombinations: Array.isArray(col.metricCombinations)
          ? col.metricCombinations
              .filter((combination) =>
                Array.isArray(combination.metrics) &&
                typeof combination.count === "number" &&
                Number.isFinite(combination.count) &&
                combination.count >= 0)
              .map((combination) => ({
                count: combination.count,
                metrics: combination.metrics,
              }))
          : undefined,
        invalidItems:
          typeof col.invalidItems === "number" && Number.isFinite(col.invalidItems)
            ? col.invalidItems
            : undefined,
        doaItems:
          typeof col.doaItems === "number" && Number.isFinite(col.doaItems)
            ? col.doaItems
            : undefined,
        deadItems:
          typeof col.deadItems === "number" && Number.isFinite(col.deadItems)
            ? col.deadItems
            : undefined,
        ageItems:
          typeof col.ageItems === "number" && Number.isFinite(col.ageItems)
            ? col.ageItems
            : undefined,
        grubbyItems:
          typeof col.grubbyItems === "number" && Number.isFinite(col.grubbyItems)
            ? col.grubbyItems
            : undefined,
        doa: normalizeMetric(col.doa),
        dead: normalizeMetric(col.dead),
        age: normalizeMetric(col.age),
        grubby: normalizeMetric(col.grubby),
      })),
    })),
  };
};

export interface SaveTargetsMetricValueParams {
  libraryCode: string;
  collectionCode: string;
  metric: HealthyItemsMetricKey;
  value: number;
  thresholdValue?: number;
}

export const saveTargetsMetricValue = async (
  serverlessUrl: string,
  params: SaveTargetsMetricValueParams,
): Promise<void> => {
  const response = await fetch(`${serverlessUrl}/targets-charts/metric-value`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `HTTP ${response.status}: ${errorText || response.statusText}`,
    );
  }
};

export default fetchTargetsCharts;
