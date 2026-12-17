import type { TargetsChartsResponse } from "../api/targetsCharts";

export const SUMMARY_CHART_TYPES = ["grubby", "age", "dead", "doa"] as const;
export type SummaryChartType = (typeof SUMMARY_CHART_TYPES)[number];

export type TargetDataState = {
  data: TargetsChartsResponse | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
  /** When the current data finished loading (ms since epoch). */
  updatedAt?: number | null;
  /** True while the data on show belongs to a previous scope and is being replaced. */
  stale?: boolean;
};

export type SummaryTargetsDataState = {
  charts: Record<SummaryChartType, TargetDataState>;
  healthyItems: TargetDataState;
};

export const processLibraryCode = (code: string | string[] | undefined): string | undefined => {
  if (!code) return undefined;
  const arr = Array.isArray(code) ? code : [code];
  const filtered = arr.filter((c) => c !== "ALL_LIBRARIES" && c !== "");
  return filtered.length ? filtered.join(",") : undefined;
};

/** Groups stay as GROUP_ values here; the API functions expand them. */
export const processCollectionCode = (code: string | string[] | undefined): string | undefined => {
  if (!code) return undefined;
  const arr = Array.isArray(code) ? code : [code];
  const filtered = arr.filter((c) => c !== "ALL" && c !== "");
  return filtered.length ? filtered.join(",") : undefined;
};

/** BISAC and DEI narrowing applied to every targets query, as comma-separated values. */
export type CategoryFilters = { bisac?: string; dei?: string };

const processCategoryCode = (code: string | string[] | undefined, allValue: string): string | undefined => {
  if (!code) return undefined;
  const arr = Array.isArray(code) ? code : [code];
  const filtered = arr.filter((c) => c !== allValue && c !== "");
  return filtered.length ? filtered.join(",") : undefined;
};

export const processBisacCode = (code: string | string[] | undefined): string | undefined =>
  processCategoryCode(code, "ALL_BISAC");

export const processDeiCode = (code: string | string[] | undefined): string | undefined =>
  processCategoryCode(code, "ALL_DEI");

/** Readable text for the active category filters, e.g. "BISAC: FICTION · DEI: Disability", or null when none. */
export const describeCategoryFilters = ({ bisac, dei }: CategoryFilters): string | null => {
  const parts: string[] = [];
  if (bisac) parts.push(`BISAC: ${bisac.split(",").join(", ")}`);
  if (dei) parts.push(`DEI: ${dei.split(",").join(", ")}`);
  return parts.length ? parts.join(" · ") : null;
};
