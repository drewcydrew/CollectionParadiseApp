import { CropIndexEntry } from "../context/garden/GardenTypes";
import { normalizeCropTypeForGrouping } from "../utils/cropType";

export type GardenGroupBy = "none" | "type" | "creator";
export type GardenSortKey =
  "edited" | "created" | "items" | "name" | "type" | "creator";
export type SortDirection = "asc" | "desc";

export type GardenCropDisplay = {
  groupBy: GardenGroupBy;
  sortBy: GardenSortKey;
  sortDirection: SortDirection;
};

export const DEFAULT_GARDEN_CROP_DISPLAY: GardenCropDisplay = {
  groupBy: "none",
  sortBy: "edited",
  sortDirection: "desc",
};

export const GROUP_BY_OPTIONS: { key: GardenGroupBy; label: string }[] = [
  { key: "none", label: "None" },
  { key: "type", label: "Type" },
  { key: "creator", label: "Creator" },
];

export const SORT_OPTIONS: {
  key: GardenSortKey;
  label: string;
  /** Direction applied when this key is first picked. */
  defaultDirection: SortDirection;
  isText: boolean;
}[] = [
  {
    key: "edited",
    label: "Last edited",
    defaultDirection: "desc",
    isText: false,
  },
  {
    key: "created",
    label: "Date created",
    defaultDirection: "desc",
    isText: false,
  },
  { key: "items", label: "Items", defaultDirection: "desc", isText: false },
  { key: "name", label: "Name", defaultDirection: "asc", isText: true },
  { key: "type", label: "Type", defaultDirection: "asc", isText: true },
  { key: "creator", label: "Creator", defaultDirection: "asc", isText: true },
];

export const getSortOption = (key: GardenSortKey) =>
  SORT_OPTIONS.find((option) => option.key === key) ?? SORT_OPTIONS[0];

export const isGardenGroupBy = (value: unknown): value is GardenGroupBy =>
  GROUP_BY_OPTIONS.some((option) => option.key === value);

export const isGardenSortKey = (value: unknown): value is GardenSortKey =>
  SORT_OPTIONS.some((option) => option.key === value);

export const UNKNOWN_CREATOR = "Unknown creator";

export const getCropType = (entry: CropIndexEntry) =>
  normalizeCropTypeForGrouping(entry.type);

export const getCreatorName = (entry: CropIndexEntry) =>
  entry.createdByName?.trim() || undefined;

const toTime = (value?: string) => {
  if (!value) return undefined;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? undefined : time;
};

const getEditedTime = (entry: CropIndexEntry) =>
  toTime(entry.lastEdited) ?? toTime(entry.dateCreated);

const compareText = (a: string, b: string) =>
  a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });

/** Sort value for a key; undefined means "missing" and always sorts last. */
const getSortValue = (
  entry: CropIndexEntry,
  key: GardenSortKey,
): string | number | undefined => {
  switch (key) {
    case "edited":
      return getEditedTime(entry);
    case "created":
      return toTime(entry.dateCreated);
    case "items":
      return entry.bookCount ?? undefined;
    case "name":
      return entry.name?.trim() || undefined;
    case "type":
      return getCropType(entry);
    case "creator":
      return getCreatorName(entry);
  }
};

const compareValues = (
  a: string | number | undefined,
  b: string | number | undefined,
  direction: SortDirection,
) => {
  if (a === undefined && b === undefined) return 0;
  if (a === undefined) return 1;
  if (b === undefined) return -1;
  const result =
    typeof a === "number" && typeof b === "number"
      ? a - b
      : compareText(String(a), String(b));
  return direction === "asc" ? result : -result;
};

/** Ties fall back to newest edit first, then name A→Z. */
const compareTieBreak = (a: CropIndexEntry, b: CropIndexEntry) =>
  compareValues(getEditedTime(a), getEditedTime(b), "desc") ||
  compareValues(a.name, b.name, "asc");

export const sortCrops = (
  crops: CropIndexEntry[],
  key: GardenSortKey,
  direction: SortDirection,
) =>
  [...crops].sort(
    (a, b) =>
      compareValues(getSortValue(a, key), getSortValue(b, key), direction) ||
      compareTieBreak(a, b),
  );

export type CropFilters = {
  query: string;
  /** Normalised crop types to keep; empty keeps every type. */
  types: Set<string>;
  unsyncedOnly: boolean;
};

export const EMPTY_CROP_FILTERS: CropFilters = {
  query: "",
  types: new Set(),
  unsyncedOnly: false,
};

export const hasActiveFilters = (filters: CropFilters) =>
  filters.query.trim().length > 0 ||
  filters.types.size > 0 ||
  filters.unsyncedOnly;

export const filterCrops = (crops: CropIndexEntry[], filters: CropFilters) => {
  const query = filters.query.trim().toLowerCase();
  return crops.filter((entry) => {
    if (filters.unsyncedOnly && entry.isDirty !== true) return false;
    if (filters.types.size > 0 && !filters.types.has(getCropType(entry))) {
      return false;
    }
    if (query) {
      const haystack = `${entry.name ?? ""} ${entry.notes ?? ""}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
};

export type CropGroup = {
  key: string;
  label: string;
  kind: "type" | "creator";
  crops: CropIndexEntry[];
};

/**
 * Splits already-sorted crops into groups. Groups follow their first crop's
 * position, except under text sorts, where groups are ordered by name in the
 * sort direction. "Unknown creator" always comes last.
 */
export const groupCrops = (
  sortedCrops: CropIndexEntry[],
  groupBy: GardenGroupBy,
  sortKey: GardenSortKey,
  sortDirection: SortDirection,
): CropGroup[] => {
  if (groupBy === "none") return [];
  const kind = groupBy;
  const groups = new Map<string, CropGroup>();

  for (const entry of sortedCrops) {
    const label =
      kind === "type"
        ? getCropType(entry)
        : (getCreatorName(entry) ?? UNKNOWN_CREATOR);
    let group = groups.get(label);
    if (!group) {
      group = { key: `${kind}:${label}`, label, kind, crops: [] };
      groups.set(label, group);
    }
    group.crops.push(entry);
  }

  const result = [...groups.values()];
  if (getSortOption(sortKey).isText) {
    result.sort((a, b) => {
      const order = compareText(a.label, b.label);
      return sortDirection === "asc" ? order : -order;
    });
  }
  if (kind === "creator") {
    const unknownIndex = result.findIndex((g) => g.label === UNKNOWN_CREATOR);
    if (unknownIndex >= 0) result.push(...result.splice(unknownIndex, 1));
  }
  return result;
};

export const formatCropDate = (dateString?: string) => {
  if (!dateString) return "";
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};

/** The date a crop shows on its card: created when sorted by creation, otherwise last edited. */
export const getDisplayDate = (
  entry: CropIndexEntry,
  sortKey: GardenSortKey,
): { label: "Created" | "Edited"; value: string } =>
  sortKey === "created" || !entry.lastEdited
    ? { label: "Created", value: entry.dateCreated }
    : { label: "Edited", value: entry.lastEdited };
