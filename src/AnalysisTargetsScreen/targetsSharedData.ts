import { getCollectionsInGroup } from "../utils/collectionGroupings";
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

export const processCollectionCode = (code: string | string[] | undefined): string | undefined => {
  if (!code) return undefined;
  const arr = Array.isArray(code) ? code : [code];
  const filtered = arr.filter((c) => c !== "ALL" && c !== "");
  const expanded = filtered.flatMap((c) =>
    c.startsWith("GROUP_")
      ? getCollectionsInGroup(c.replace("GROUP_", "").replace(/_/g, " "))
      : [c],
  );
  return expanded.length ? expanded.join(",") : undefined;
};
