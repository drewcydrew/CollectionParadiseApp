import type { HealthyItemsMetricKey } from "../api/targetsCharts";

const METRIC_NAMES: Record<HealthyItemsMetricKey, string> = {
  doa: "DOA",
  dead: "Dead",
  age: "Old",
  grubby: "Grubby",
};

const MAX_NAMED_CODES = 3;

const plural = (count: number, singular: string, pluralForm: string) =>
  `${count.toLocaleString("en-US")} ${count === 1 ? singular : pluralForm}`;

const nameList = (codes: string[]) =>
  codes.length <= MAX_NAMED_CODES
    ? codes.join(", ")
    : `${codes.slice(0, MAX_NAMED_CODES).join(", ")} +${codes.length - MAX_NAMED_CODES} more`;

/** "Grubby", "Grubby and Old", "Grubby, Old and Dead" or "all health attributes". */
export const describeMetrics = (metrics: HealthyItemsMetricKey[], allSelected: boolean): string => {
  if (allSelected || metrics.length === 0) return "all health attributes";
  const names = metrics.map((metric) => METRIC_NAMES[metric]);
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
};

/** What a set of libraries and collections covers: "Fitzroy / HISTORICAL", "7 collections in Fitzroy", "3 libraries × 4 collections". */
export const describeCoverage = (libraries: string[], collections: string[]): string => {
  if (libraries.length === 1 && collections.length === 1) return `${libraries[0]} / ${collections[0]}`;
  if (libraries.length === 1) return `${plural(collections.length, "collection", "collections")} in ${libraries[0]}`;
  if (collections.length === 1) return `${collections[0]} across ${plural(libraries.length, "library", "libraries")}`;
  return `${plural(libraries.length, "library", "libraries")} × ${plural(collections.length, "collection", "collections")}`;
};

/** Value for a header chip: the code itself when one is selected, otherwise how many are. */
export const chipValue = (codes: string[]): string =>
  codes.length === 1 ? codes[0] : `${codes.length.toLocaleString("en-US")} selected`;

type ScopeInput = {
  libraries: string[];
  collections: string[];
  metrics: HealthyItemsMetricKey[];
  allMetricsSelected: boolean;
};

/** One line stating what the current targeting covers, e.g. "2 libraries × 3 collections · Grubby and Old". */
export const describeTargetScope = ({
  libraries,
  collections,
  metrics,
  allMetricsSelected,
}: ScopeInput): string => {
  const libraryText = libraries.length ? plural(libraries.length, "library", "libraries") : "all shown libraries";
  const collectionText = collections.length
    ? plural(collections.length, "collection", "collections")
    : "all shown collections";
  return `${libraryText} × ${collectionText} · ${describeMetrics(metrics, allMetricsSelected)}`;
};

type GuideInput = {
  hasLibraryOrCollection: boolean;
  pairCount: number | null;
  metricCount: number;
  allMetricsSelected: boolean;
  /** Targeting exists and "Target unhealthy items" would not change it. */
  nothingMoreToTarget?: boolean;
};

/** Plain-language next step for the targeting panel, based on what is targeted. */
export const getTargetingGuide = ({
  nothingMoreToTarget = false,
  ...input
}: GuideInput): string => {
  const guide = getBaseGuide(input);
  return nothingMoreToTarget
    ? `No further cards are unhealthy under these targets, so there is nothing more to target. ${guide}`
    : guide;
};

const getBaseGuide = ({
  hasLibraryOrCollection,
  pairCount,
  metricCount,
  allMetricsSelected,
}: Omit<GuideInput, "nothingMoreToTarget">): string => {
  if (!hasLibraryOrCollection && allMetricsSelected) {
    return "Counting everything. Click library, health attribute or collection cards to target them, " +
      "then edit their limits or create a crop below.";
  }
  if (!hasLibraryOrCollection) {
    return "Health attributes are targeted. Also click libraries or collections to choose where to edit limits or " +
      "create a crop; with none targeted, every shown card is included.";
  }
  const attributes = allMetricsSelected
    ? "all four attributes"
    : metricCount === 1 ? "the targeted attribute" : `the ${metricCount} targeted attributes`;
  if (pairCount === 1) {
    return `One library and collection are targeted. Edit limits changes ${attributes} for just that library and collection. ` +
      "Click more cards to edit several at once.";
  }
  return `Edit limits applies the same values of ${attributes} to every targeted library and collection at once. ` +
    "Target health attributes first to edit only those. Cards can switch between healthy and unhealthy " +
    "because their counts change.";
};

type ActionState = { enabled: boolean; reason: string | null };

/** Editing loads statistics for every library/collection combination, so a batch is capped. */
export const MAX_BATCH_EDIT_COMBINATIONS = 24;

/** Whether "Edit limits" can run, and why not. */
export const getEditLimitsState = (hasLibraryOrCollection: boolean, pairCount: number | null): ActionState => {
  if (pairCount === null || pairCount === 0) {
    return {
      enabled: false,
      reason: hasLibraryOrCollection
        ? "The targeted libraries and collections have nothing in common."
        : "No libraries and collections are available to edit.",
    };
  }
  if (pairCount > MAX_BATCH_EDIT_COMBINATIONS) {
    return {
      enabled: false,
      reason: `Too many to edit at once (${pairCount.toLocaleString("en-US")} library/collection combinations; ` +
        `the limit is ${MAX_BATCH_EDIT_COMBINATIONS}). Target fewer libraries or collections.`,
    };
  }
  if (!hasLibraryOrCollection) {
    return { enabled: true, reason: "Nothing is targeted, so every shown library and collection will be edited." };
  }
  return { enabled: true, reason: null };
};

/** Label for the Edit limits button: names the libraries, collections and attributes it will change. */
export const getEditLimitsLabel = (
  libraryCount: number,
  collectionCount: number,
  attributeCount = 4,
  allAttributes = true,
): string => {
  if (libraryCount === 0 || collectionCount === 0) return "Edit limits";
  const attributes = allAttributes || attributeCount === 0
    ? "all 4 attributes"
    : plural(attributeCount, "attribute", "attributes");
  return `Edit limits (${plural(libraryCount, "library", "libraries")}, ` +
    `${plural(collectionCount, "collection", "collections")}, ${attributes})`;
};

type CropInput = {
  metrics: HealthyItemsMetricKey[];
  allMetricsSelected: boolean;
  libraries: string[];
  collections: string[];
  /** Estimated items the crop would hold; null when unknown. */
  size: number | null;
};

/** Sentence for the save-crop dialog saying exactly what the crop will contain. */
export const describeCropScope = ({
  metrics,
  allMetricsSelected,
  libraries,
  collections,
  size,
}: CropInput): string => {
  const what = allMetricsSelected || metrics.length === 0
    ? "unhealthy items"
    : `unhealthy ${describeMetrics(metrics, false)} items`;
  const where = [
    libraries.length ? `at ${nameList(libraries)}` : "",
    collections.length ? `in ${nameList(collections)}` : "",
  ].filter(Boolean).join(" ");
  const count = size === null ? "" : ` (about ${size.toLocaleString("en-US")} ${size === 1 ? "item" : "items"})`;
  const scope = where ? ` ${where}` : " across all libraries and collections";
  return `This crop holds ${what}${scope}${count}. Limits are not changed.`;
};
