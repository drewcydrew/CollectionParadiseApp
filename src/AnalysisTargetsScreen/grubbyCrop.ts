import type { Book, Crop, HealthReason } from "../types/types";
import { normaliseHealthReasons } from "../types/healthReason";
import type { ResultsByTargetParams, ResultsByTargetResponse, ResultsParams } from "../api/results";
import type { HealthyItemsMetricKey, TargetsChartsResponse } from "../api/targetsCharts";
import type { SummaryChartType } from "./targetsSharedData";
import {
  decodeCollectionGroup,
  getCollectionsInGroup,
  type CollectionGroups,
} from "../utils/collectionGroupings";
import { getLibrariesInGroup } from "../utils/libraryGroupings";
import {
  MAX_CROP_ITEMS,
  RESULTS_BY_TARGET_DEFAULT_ROWS,
  RESULTS_LITE_MAX_ROWS,
} from "../constants/cropLimits";

export type GrubbyCropPair = {
  libraryCode: string;
  collectionCode: string;
  minCharges: number;
};

export type MetricCropPair = {
  metric: HealthyItemsMetricKey;
  libraryCode: string;
  collectionCode: string;
  threshold: number;
};

const METRIC_LABELS: Record<HealthyItemsMetricKey, string> = {
  doa: "DOA",
  dead: "Dead",
  age: "Old",
  grubby: "Grubby",
};

const MAX_CROP_BOOKS = MAX_CROP_ITEMS;
const RESULTS_LITE_LIMIT = RESULTS_LITE_MAX_ROWS;

export const getBarCropSelection = (
  dimension: "library" | "collection",
  code: string,
  selectedLibraries: string[],
  selectedCollections: string[],
): { libraries: string[]; collections: string[] } =>
  selectedLibraries.length || selectedCollections.length
    ? { libraries: [...selectedLibraries], collections: [...selectedCollections] }
    : dimension === "library"
      ? { libraries: [code], collections: [] }
      : { libraries: [], collections: [code] };

export const getGrubbyCropPairs = (
  data: TargetsChartsResponse,
  selectedLibraries: string[],
  selectedCollections: string[],
): GrubbyCropPair[] => getMetricCropPairs("grubby", data, selectedLibraries, selectedCollections)
  .map(({ libraryCode, collectionCode, threshold }) => ({
    libraryCode,
    collectionCode,
    minCharges: threshold,
  }));

// thresholdOverride builds custom-threshold pairs and ignores stored targets.
export const getMetricCropPairs = (
  metric: HealthyItemsMetricKey,
  data: TargetsChartsResponse,
  selectedLibraries: string[],
  selectedCollections: string[],
  thresholdOverride?: number,
): MetricCropPair[] => {
  if (
    (thresholdOverride === undefined && data.chartType !== metric) ||
    (!selectedLibraries.length && !selectedCollections.length)
  ) {
    throw new Error(`Select at least one ${METRIC_LABELS[metric]} library or collection.`);
  }

  const pairs: MetricCropPair[] = [];
  const seen = new Map<string, number>();
  for (const library of data.byLibrary) {
    if (selectedLibraries.length && !selectedLibraries.includes(library.libraryCode)) {
      continue;
    }
    for (const collection of library.collections) {
      if (selectedCollections.length && !selectedCollections.includes(collection.collectionCode)) {
        continue;
      }
      const { libraryCode } = library;
      const { collectionCode } = collection;
      if (
        !libraryCode?.trim() || !collectionCode?.trim() ||
        libraryCode.includes(",") || collectionCode.includes(",") ||
        libraryCode === "ALL_LIBRARIES" || collectionCode === "ALL" ||
        libraryCode.startsWith("GROUP_") || collectionCode.startsWith("GROUP_")
      ) {
        throw new Error("A selected library or collection has an unsupported code.");
      }
      const threshold = thresholdOverride ?? (metric === "grubby"
        ? collection.minCharges
        : metric === "dead"
          ? collection.inactiveMonths
          : collection.createdMonths);
      if (typeof threshold !== "number" || !Number.isFinite(threshold) || threshold < 0) {
        const detail = metric === "grubby" ? "checkout threshold" : "target";
        throw new Error(`No valid ${METRIC_LABELS[metric]} ${detail} for ${libraryCode} / ${collectionCode}.`);
      }
      const key = JSON.stringify([libraryCode, collectionCode]);
      const previous = seen.get(key);
      if (previous !== undefined) {
        if (previous !== threshold) {
          throw new Error(`Conflicting ${METRIC_LABELS[metric]} targets for ${libraryCode} / ${collectionCode}.`);
        }
        continue;
      }
      seen.set(key, threshold);
      pairs.push({ metric, libraryCode, collectionCode, threshold });
    }
  }
  if (!pairs.length) throw new Error("No library and collection pairs match the selection.");
  return pairs;
};

export const getMetricCropTargetParams = (
  metrics: HealthyItemsMetricKey[],
  libraries: string[],
  collections: string[],
): ResultsByTargetParams => {
  const metricType = Array.from(new Set(metrics));
  if (!metricType.length) {
    throw new Error("Select at least one health attribute.");
  }
  const hasUnsupportedLibrary = libraries.some((code) =>
    !code.trim() || code.includes(",") || code === "ALL_LIBRARIES" || code.startsWith("GROUP_"),
  );
  const hasUnsupportedCollection = collections.some((code) =>
    !code.trim() || code.includes(",") || code === "ALL" || code.startsWith("GROUP_"),
  );
  if (hasUnsupportedLibrary || hasUnsupportedCollection) {
    throw new Error("A selected library or collection has an unsupported code.");
  }
  return {
    metricType,
    libraryCode: libraries.length ? libraries.join(",") : undefined,
    collectionCode: collections.length ? collections.join(",") : undefined,
  };
};

type SelectorScopeCodes = {
  codes?: string[];
  error?: string;
};

const normalizeSelectorCodes = (
  value: string | string[] | undefined,
  allCode: string,
  dimension: "library" | "collection",
  collectionGroups: CollectionGroups = {},
): SelectorScopeCodes => {
  const values = Array.isArray(value) ? value : value === undefined ? [] : [value];
  const selected = values.map((code) => code.trim()).filter((code) => code && code !== allCode);
  if (!selected.length) return {};

  const codes: string[] = [];
  for (const code of selected) {
    if (!code.startsWith("GROUP_")) {
      codes.push(code);
      continue;
    }

    const groupName = decodeCollectionGroup(code);
    const members = dimension === "library"
      ? getLibrariesInGroup(groupName)
      : getCollectionsInGroup(collectionGroups, groupName);
    if (!members.length) {
      return {
        error: `The selected ${dimension} group could not be resolved. Refresh the Library/Collection filters and try again.`,
      };
    }
    codes.push(...members);
  }
  return { codes: Array.from(new Set(codes)) };
};

const intersectCropScope = (
  selectorCodes: string[] | undefined,
  chartCodes: string[] | undefined,
): string[] | undefined => {
  if (!selectorCodes) return chartCodes;
  if (!chartCodes) return selectorCodes;
  const allowedCodes = new Set(selectorCodes);
  return Array.from(new Set(chartCodes.filter((code) => allowedCodes.has(code))));
};

const CROP_NAME_METRIC_LABELS: Record<SummaryChartType, string> = {
  doa: "DOA",
  dead: "Dead",
  age: "Old",
  grubby: "Grubby",
};

const MAX_NAMED_CODES = 2;

const summariseCodes = (codes: string[]) => {
  if (codes.length <= MAX_NAMED_CODES) return codes.join(", ");
  return `${codes.slice(0, MAX_NAMED_CODES).join(", ")} +${codes.length - MAX_NAMED_CODES} more`;
};

export const buildTargetCropName = ({
  metrics,
  libraries,
  collections,
}: {
  metrics: SummaryChartType[];
  libraries: string[];
  collections: string[];
}): string => {
  const parts = [metrics.length === 1 ? CROP_NAME_METRIC_LABELS[metrics[0]] : "unhealthy"];
  if (collections.length) parts.push(summariseCodes(collections));
  if (libraries.length) parts.push(`at ${summariseCodes(libraries)}`);
  return parts.join(" ");
};

export const resolveTargetCropScope = ({
  libraryCode,
  collectionCode,
  isLibraryCollectionBypassed,
  selectedLibraries,
  selectedCollections,
  fallbackLibrary,
  fallbackCollection,
  collectionGroups,
}: {
  libraryCode: string | string[] | undefined;
  collectionCode: string | string[] | undefined;
  isLibraryCollectionBypassed: boolean;
  selectedLibraries: string[];
  selectedCollections: string[];
  fallbackLibrary?: string;
  fallbackCollection?: string;
  collectionGroups?: CollectionGroups;
}): { libraries?: string[]; collections?: string[]; error?: string } => {
  const selectorLibraries = isLibraryCollectionBypassed
    ? {}
    : normalizeSelectorCodes(libraryCode, "ALL_LIBRARIES", "library");
  const selectorCollections = isLibraryCollectionBypassed
    ? {}
    : normalizeSelectorCodes(collectionCode, "ALL", "collection", collectionGroups);
  if (selectorLibraries.error || selectorCollections.error) {
    return { error: selectorLibraries.error ?? selectorCollections.error };
  }

  const chartLibraries = selectedLibraries.length
    ? selectedLibraries
    : fallbackLibrary
      ? [fallbackLibrary]
      : undefined;
  const chartCollections = selectedCollections.length
    ? selectedCollections
    : fallbackCollection
      ? [fallbackCollection]
      : undefined;
  const libraries = intersectCropScope(selectorLibraries.codes, chartLibraries);
  const collections = intersectCropScope(selectorCollections.codes, chartCollections);
  if (libraries?.length === 0 || collections?.length === 0) {
    return {
      libraries,
      collections,
      error: "The chart selection does not overlap the Library/Collection filters. Adjust the selections and try again.",
    };
  }
  return { libraries, collections };
};

const metricFilterParams = (pair: MetricCropPair): ResultsParams => {
  switch (pair.metric) {
    case "grubby":
      return { mode: "weeding", filterType: "grubby", minCharges: pair.threshold };
    case "dead":
      return { mode: "weeding", filterType: "dead", inactiveMonths: pair.threshold };
    case "age":
      return { mode: "weeding", filterType: "tooold", createdMonths: pair.threshold };
    case "doa":
      return { mode: "weeding", filterType: "doa", doa: true, createdMonths: pair.threshold };
  }
};

const barcodeOf = (book: Book): string => {
  const barcode = book.humeLibraryData?.item_barcode?.trim();
  if (!barcode) throw new Error("A returned item is missing its barcode. The crop was not saved.");
  return barcode;
};

type TargetFetchResult = Pick<ResultsByTargetResponse, "barcodes" | "items" | "isLimited">;

const hydrateMetricCropBarcodes = async (
  barcodes: Set<string>,
  reasons: Map<string, HealthReason[]>,
  hydrate: (barcodes: string[]) => Promise<Book[]>,
): Promise<Book[]> => {
  if (!barcodes.size) throw new Error("No items were found for the selected chart bars.");

  const books = await hydrate(Array.from(barcodes));
  const hydrated = new Map<string, Book>();
  for (const book of books) {
    const barcode = barcodeOf(book);
    if (!barcodes.has(barcode) || hydrated.has(barcode)) {
      throw new Error("The server returned unexpected or duplicate items. The crop was not saved.");
    }
    const healthReasons = normaliseHealthReasons(reasons.get(barcode));
    hydrated.set(barcode, healthReasons.length ? { ...book, healthReasons } : book);
  }
  if (hydrated.size !== barcodes.size) {
    throw new Error("Some items could not be loaded. The crop was not saved; please try again.");
  }
  return Array.from(hydrated.values());
};

export const fetchGrubbyCropBooks = async (
  pairs: GrubbyCropPair[],
  fetchLite: (params: ResultsParams) => Promise<{ items: Book[]; isLimited: boolean }>,
  hydrate: (barcodes: string[]) => Promise<Book[]>,
): Promise<Book[]> => fetchMetricCropBooks(
  pairs.map(({ libraryCode, collectionCode, minCharges }) => ({
    metric: "grubby",
    libraryCode,
    collectionCode,
    threshold: minCharges,
  })),
  fetchLite,
  hydrate,
);

export type CollectedBarcodes = {
  barcodes: Set<string>;
  reasons: Map<string, HealthReason[]>;
};

const tooManyItemsMessage = (maxItems: number, action: "crop" | "export") =>
  action === "crop"
    ? `A crop cannot contain more than ${maxItems.toLocaleString("en-US")} items. Narrow your chart selection.`
    : `An export cannot contain more than ${maxItems.toLocaleString("en-US")} items. Narrow your chart selection.`;

const limitedResultsMessage = (limit: number) =>
  `Results were limited to ${limit.toLocaleString("en-US")} items. Narrow your chart selection and try again.`;

/** Resolves chart-bar pairs to unique barcodes and the health attributes each matched. */
export const collectPairBarcodes = async (
  pairs: MetricCropPair[],
  fetchLite: (params: ResultsParams) => Promise<{ items: Book[]; isLimited: boolean }>,
  maxItems: number = MAX_CROP_BOOKS,
  action: "crop" | "export" = "crop",
): Promise<CollectedBarcodes> => {
  const barcodes = new Set<string>();
  const reasons = new Map<string, HealthReason[]>();
  for (const pair of pairs) {
    const result = await fetchLite({
      ...metricFilterParams(pair),
      libraryCode: pair.libraryCode,
      collectionCode: pair.collectionCode,
    });
    if (result.isLimited) {
      // results-lite caps each library/collection pair at RESULTS_LITE_MAX_ROWS rows.
      throw new Error(limitedResultsMessage(RESULTS_LITE_LIMIT));
    }
    for (const item of result.items) {
      const barcode = barcodeOf(item);
      barcodes.add(barcode);
      reasons.set(barcode, [...(reasons.get(barcode) ?? []), pair.metric]);
      if (barcodes.size > maxItems) throw new Error(tooManyItemsMessage(maxItems, action));
    }
  }
  return { barcodes, reasons };
};

export const fetchMetricCropBooks = async (
  pairs: MetricCropPair[],
  fetchLite: (params: ResultsParams) => Promise<{ items: Book[]; isLimited: boolean }>,
  hydrate: (barcodes: string[]) => Promise<Book[]>,
): Promise<Book[]> => {
  const { barcodes, reasons } = await collectPairBarcodes(pairs, fetchLite);
  return hydrateMetricCropBarcodes(barcodes, reasons, hydrate);
};

/** Resolves a target selection to unique barcodes and the health attributes each matched. */
export const collectTargetBarcodes = async (
  metrics: HealthyItemsMetricKey[],
  libraries: string[],
  collections: string[],
  fetchByTarget: (params: ResultsByTargetParams) => Promise<TargetFetchResult>,
  maxItems: number = MAX_CROP_BOOKS,
  action: "crop" | "export" = "crop",
): Promise<CollectedBarcodes> => {
  const params = getMetricCropTargetParams(metrics, libraries, collections);
  // Only ask past the server's default row cap when the caller allows more.
  const result = await fetchByTarget(
    maxItems > RESULTS_BY_TARGET_DEFAULT_ROWS ? { ...params, limit: maxItems } : params,
  );
  if (result.isLimited) {
    throw new Error(action === "crop"
      ? limitedResultsMessage(Math.min(maxItems, MAX_CROP_BOOKS))
      : tooManyItemsMessage(maxItems, action));
  }

  const barcodes = new Set<string>();
  for (const value of result.barcodes) {
    const barcode = value.trim();
    if (!barcode) throw new Error("A returned item is missing its barcode. The crop was not saved.");
    barcodes.add(barcode);
    if (barcodes.size > maxItems) throw new Error(tooManyItemsMessage(maxItems, action));
  }

  const reasons = new Map<string, HealthReason[]>();
  for (const item of result.items ?? []) {
    reasons.set(item.barcode.trim(), item.metrics);
  }
  return { barcodes, reasons };
};

export const fetchMetricCropBooksByTarget = async (
  metrics: HealthyItemsMetricKey[],
  libraries: string[],
  collections: string[],
  fetchByTarget: (params: ResultsByTargetParams) => Promise<TargetFetchResult>,
  hydrate: (barcodes: string[]) => Promise<Book[]>,
): Promise<Book[]> => {
  const { barcodes, reasons } = await collectTargetBarcodes(metrics, libraries, collections, fetchByTarget);
  return hydrateMetricCropBarcodes(barcodes, reasons, hydrate);
};

export const createGrubbyCrop = async (
  pairs: GrubbyCropPair[],
  dependencies: {
    fetchLite: (params: ResultsParams) => Promise<{ items: Book[]; isLimited: boolean }>;
    hydrate: (barcodes: string[]) => Promise<Book[]>;
    prepare: (books: Book[]) => Promise<Book[]>;
    checkContext: () => void;
    onSaving: () => void;
    create: (books: Book[]) => Promise<Crop>;
  },
): Promise<Crop> => createMetricCrop(
  pairs.map(({ libraryCode, collectionCode, minCharges }) => ({
    metric: "grubby",
    libraryCode,
    collectionCode,
    threshold: minCharges,
  })),
  dependencies,
);

export const createMetricCrop = async (
  pairs: MetricCropPair[],
  dependencies: {
    fetchLite: (params: ResultsParams) => Promise<{ items: Book[]; isLimited: boolean }>;
    hydrate: (barcodes: string[]) => Promise<Book[]>;
    prepare: (books: Book[]) => Promise<Book[]>;
    checkContext: () => void;
    onSaving: () => void;
    create: (books: Book[]) => Promise<Crop>;
  },
): Promise<Crop> => {
  const books = await fetchMetricCropBooks(
    pairs,
    dependencies.fetchLite,
    dependencies.hydrate,
  );
  const prepared = await dependencies.prepare(books);
  dependencies.checkContext();
  dependencies.onSaving();
  return dependencies.create(prepared);
};

export const createMetricCropByTarget = async (
  metrics: HealthyItemsMetricKey[],
  libraries: string[],
  collections: string[],
  dependencies: {
    fetchByTarget: (params: ResultsByTargetParams) => Promise<TargetFetchResult>;
    hydrate: (barcodes: string[]) => Promise<Book[]>;
    prepare: (books: Book[]) => Promise<Book[]>;
    checkContext: () => void;
    onSaving: () => void;
    create: (books: Book[]) => Promise<Crop>;
  },
): Promise<Crop> => {
  const books = await fetchMetricCropBooksByTarget(
    metrics,
    libraries,
    collections,
    dependencies.fetchByTarget,
    dependencies.hydrate,
  );
  const prepared = await dependencies.prepare(books);
  dependencies.checkContext();
  dependencies.onSaving();
  return dependencies.create(prepared);
};
