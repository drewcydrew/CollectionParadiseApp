/**
 * The Weeding panel's filters: an ordered list of sliders the user has added.
 * Min and max are whole numbers held as text (checkouts for Grubby, months otherwise),
 * as the sliders report them. Max "" means no upper limit.
 */
import type { SavedCultivation, WeedType } from "../types/types";
import { normalizeStatuses } from "../constants/itemStatuses";

export interface WeedingFilter {
  type: WeedType;
  min: string;
  max: string;
}

/** Order of the options in "Add filter". */
export const WEED_TYPES: WeedType[] = ["grubby", "dead", "tooold", "doa"];

export const WEED_TYPE_LABELS: Record<WeedType, string> = {
  grubby: "Grubby",
  dead: "Dead",
  tooold: "Age",
  doa: "Dead on Arrival",
};

export const WEED_TYPE_HINTS: Record<WeedType, string> = {
  grubby: "high circulation",
  dead: "inactive",
  tooold: "time since created",
  doa: "never borrowed",
};

/** "Never borrowed" covers items with fewer than 2 checkouts, as on the server. */
const DOA_MAX_CHARGES = 1;

const createFilter = (type: WeedType, min = "0", max = ""): WeedingFilter => ({
  type,
  min,
  max,
});

export const DEFAULT_WEEDING_FILTERS: WeedingFilter[] = [createFilter("grubby")];

const hasType = (filters: readonly WeedingFilter[], type: WeedType): boolean =>
  filters.some((filter) => filter.type === type);

/**
 * Why a type can't be added now, or null when it can. Dead on Arrival already limits
 * both checkouts and age, so it can't be combined with Grubby or Age.
 */
export const getAddBlockedReason = (
  filters: readonly WeedingFilter[],
  type: WeedType,
): string | null => {
  if (hasType(filters, type)) return "Already added";
  if (type === "grubby" || type === "tooold") {
    return hasType(filters, "doa") ? "Covered by Dead on Arrival" : null;
  }
  if (type === "doa") {
    const conflicts = (["grubby", "tooold"] as const).filter((other) =>
      hasType(filters, other),
    );
    return conflicts.length > 0
      ? `Remove ${conflicts.map((other) => WEED_TYPE_LABELS[other]).join(" and ")} first`
      : null;
  }
  return null;
};

export const addFilter = (
  filters: WeedingFilter[],
  type: WeedType,
): WeedingFilter[] =>
  getAddBlockedReason(filters, type) === null
    ? [...filters, createFilter(type)]
    : filters;

export const removeFilter = (
  filters: WeedingFilter[],
  type: WeedType,
): WeedingFilter[] => filters.filter((filter) => filter.type !== type);

export const updateFilter = (
  filters: WeedingFilter[],
  type: WeedType,
  patch: Partial<Pick<WeedingFilter, "min" | "max">>,
): WeedingFilter[] =>
  filters.map((filter) =>
    filter.type === type ? { ...filter, ...patch } : filter,
  );

/** True when the filter leaves some items out. Dead on Arrival does even with no range set. */
export const isFiltering = (filter: WeedingFilter): boolean =>
  filter.type === "doa" || parseMin(filter.min) !== undefined || filter.max !== "";

/**
 * The filters worth naming in summaries, crop names and reasons: those that narrow the
 * results or, when none do, the first.
 */
export const getNamedFilters = <T extends WeedingFilter>(
  filters: readonly T[],
): T[] => {
  const narrowing = filters.filter(isFiltering);
  return narrowing.length > 0 ? narrowing : filters.slice(0, 1);
};

export interface WeedingRangeParams {
  minCharges?: number;
  maxCharges?: number;
  inactiveMonths?: number;
  maxInactiveMonths?: number;
  createdMonths?: number;
  maxCreatedMonths?: number;
}

function parseMin(value: string): number | undefined {
  const parsed = parseInt(value, 10);
  return parsed > 0 ? parsed : undefined;
}

const parseMax = (value: string): number | undefined => {
  const parsed = parseInt(value, 10);
  return parsed >= 0 ? parsed : undefined;
};

/**
 * The request parameters for a set of filters. Counts, slider histograms and results all
 * use this, so they always describe the same items. Unset bounds are left out.
 */
export const toRangeParams = (
  filters: readonly WeedingFilter[],
): WeedingRangeParams => {
  const params: WeedingRangeParams = {};
  for (const { type, min, max } of filters) {
    const low = parseMin(min);
    const high = parseMax(max);
    if (type === "grubby") {
      if (low !== undefined) params.minCharges = low;
      if (high !== undefined) params.maxCharges = high;
    } else if (type === "dead") {
      if (low !== undefined) params.inactiveMonths = low;
      if (high !== undefined) params.maxInactiveMonths = high;
    } else {
      if (low !== undefined) params.createdMonths = low;
      if (high !== undefined) params.maxCreatedMonths = high;
      if (type === "doa") params.maxCharges = DOA_MAX_CHARGES;
    }
  }
  return params;
};

/** Fields of a saved cultivation, or of the route params an older crop opens Cultivate with. */
export type CultivationFilterFields = Partial<
  Omit<SavedCultivation, "id" | "name" | "savedAt">
>;

const toFilter = (type: WeedType, min: unknown, max: unknown): WeedingFilter =>
  createFilter(
    type,
    min === undefined || min === null || min === "" ? "0" : String(min),
    max === undefined || max === null ? "" : String(max),
  );

/** Drops unknown types, repeats and combinations the panel doesn't allow. */
const sanitizeFilters = (filters: readonly WeedingFilter[]): WeedingFilter[] =>
  filters.reduce<WeedingFilter[]>(
    (kept, filter) =>
      WEED_TYPES.includes(filter?.type) &&
      getAddBlockedReason(kept, filter.type) === null
        ? [...kept, toFilter(filter.type, filter.min, filter.max)]
        : kept,
    [],
  );

/** The single filter of a weeding cultivation saved before filters could be combined. */
const fromSingleFilter = (c: CultivationFilterFields): WeedingFilter => {
  switch (c.filterType) {
    case "dead":
      return toFilter("dead", c.inactiveMonths, c.maxWeedingInactiveMonths);
    case "tooold":
      return toFilter(
        "tooold",
        c.weedingCreatedMonths ?? c.yearsOld,
        c.maxWeedingCreatedMonths ?? c.maxYearsOld,
      );
    case "doa":
      return toFilter(
        "doa",
        c.weedingCreatedMonths ?? c.createdYears,
        c.maxWeedingCreatedMonths ?? c.maxWeedingCreatedYears,
      );
    default:
      return toFilter("grubby", c.threshold, c.maxThreshold);
  }
};

/** The filters of a weeding cultivation, in either the current or the single-filter format. */
export const getWeedingFilters = (c: CultivationFilterFields): WeedingFilter[] =>
  Array.isArray(c.weedingFilters)
    ? sanitizeFilters(c.weedingFilters)
    : [fromSingleFilter(c)];

/**
 * The panel settings for a saved cultivation. Saves from the former Transfers and Status
 * modes become the equivalent sliders and statuses. `statuses` is absent when the save
 * has none, so the current choice is kept.
 */
export const fromSavedCultivation = (
  c: CultivationFilterFields,
): { filters: WeedingFilter[]; statuses?: string[] } => {
  if (c.mode === "find") {
    const statuses = normalizeStatuses(c.statusType);
    return {
      filters: [toFilter("dead", c.inactiveWeeks, c.maxInactiveWeeks)], // held months, despite the name
      statuses: statuses.length > 0 ? statuses : ["missing"],
    };
  }

  let filters: WeedingFilter[];
  let savedStatuses = c.statusType;
  if (c.mode === "transfer") {
    const ranged = [
      toFilter("grubby", c.minCharges, c.maxCharges),
      toFilter("tooold", c.createdMonths, c.maxCreatedMonths),
      toFilter("dead", c.inactiveMonths, c.maxInactiveMonths),
    ].filter(isFiltering);
    filters = ranged.length > 0 ? ranged : DEFAULT_WEEDING_FILTERS;
    if (!c.transferStatusEnabled) savedStatuses = undefined;
  } else {
    filters = getWeedingFilters(c);
  }

  const statuses = normalizeStatuses(savedStatuses);
  return statuses.length > 0 ? { filters, statuses } : { filters };
};

/**
 * What to save for a cultivation. The single-filter fields repeat the first filter so app
 * versions that predate combined filters can still open the save.
 */
export const toSavedFields = (
  filters: WeedingFilter[],
  statuses: string[],
): CultivationFilterFields & { mode: "weeding" } => {
  const fields: CultivationFilterFields & { mode: "weeding" } = {
    mode: "weeding",
    weedingFilters: filters,
  };
  if (statuses.length > 0) {
    fields.statusType = statuses as SavedCultivation["statusType"];
  }

  const first = filters[0];
  if (!first) return fields;
  const { type, min, max } = first;
  fields.filterType = type;
  if (type === "grubby") {
    fields.threshold = min;
    fields.maxThreshold = max;
  } else if (type === "dead") {
    fields.inactiveMonths = min;
    fields.maxWeedingInactiveMonths = max;
  } else {
    fields.weedingCreatedMonths = min;
    fields.maxWeedingCreatedMonths = max;
  }
  return fields;
};
