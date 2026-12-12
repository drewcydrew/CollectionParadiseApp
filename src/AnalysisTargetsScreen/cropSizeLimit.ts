import type {
  HealthyItemsMetricKey,
  TargetsChartCollectionRow,
  TargetsChartsResponse,
} from "../api/targetsCharts";
import { unionMatchingItems } from "./targetsScoreUtils";
import { MAX_ITEM_EXPORT } from "../api/itemExport";
import { MAX_CROP_ITEMS } from "../constants/cropLimits";

/** Largest crop the summary cards offer to create (the shared crop size limit). */
export const MAX_SUMMARY_CROP_ITEMS = MAX_CROP_ITEMS;

/** Spreadsheet exports skip crop storage, so they allow far larger selections. */
export const MAX_EXPORT_ITEMS = MAX_ITEM_EXPORT;

type CropScope = { libraries?: string[]; collections?: string[] };

const rowSize = (row: TargetsChartCollectionRow, metrics: HealthyItemsMetricKey[]): number => {
  const union = unionMatchingItems(row, metrics);
  if (union !== null) return union;
  // Without combination data the best lower bound is the largest single attribute.
  return Math.max(0, ...metrics.map((metric) => {
    const count = row[metric]?.matchingItems;
    return typeof count === "number" && Number.isFinite(count) ? count : 0;
  }));
};

/**
 * Items a target crop for these attributes and scope would contain, counting each item once.
 * An undefined libraries or collections list means "all".
 */
export const estimateCropSize = (
  data: TargetsChartsResponse | null,
  metrics: HealthyItemsMetricKey[],
  scope: CropScope = {},
): number | null => {
  if (!data || metrics.length === 0) return null;
  let total = 0;
  for (const library of data.byLibrary) {
    if (scope.libraries && !scope.libraries.includes(library.libraryCode)) continue;
    for (const row of library.collections) {
      if (scope.collections && !scope.collections.includes(row.collectionCode)) continue;
      total += rowSize(row, metrics);
    }
  }
  return total;
};

/** Returns why a crop of this size is not allowed, or null when it is. */
export const getCropLimitReason = (size: number | null): string | null =>
  size !== null && size > MAX_SUMMARY_CROP_ITEMS
    ? `Too many items to crop (${size.toLocaleString("en-US")}). Crops are limited to ${MAX_SUMMARY_CROP_ITEMS.toLocaleString("en-US")}. Narrow the selection.`
    : null;

/** Returns why a selection of this size cannot be exported, or null when it can. */
export const getExportLimitReason = (size: number | null): string | null =>
  size !== null && size > MAX_EXPORT_ITEMS
    ? `Too many items to export (${size.toLocaleString("en-US")}). Exports are limited to ${MAX_EXPORT_ITEMS.toLocaleString("en-US")}. Narrow the selection.`
    : null;

/** Save-button note for a selection that can be exported but is too large to crop. */
export const getCropOnlyLimitNote = (size: number | null): string | null =>
  size !== null && size > MAX_SUMMARY_CROP_ITEMS
    ? `Crops are limited to ${MAX_SUMMARY_CROP_ITEMS.toLocaleString("en-US")} items (this selection has about ${size.toLocaleString("en-US")}). Save it as a spreadsheet instead.`
    : null;
