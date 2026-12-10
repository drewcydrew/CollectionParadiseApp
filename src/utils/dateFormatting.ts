/** How a date field is exported: as a calendar date, or as whole days / years since that date. */
export type DateMode = "date" | "days" | "months" | "years";

export interface DateModes {
  created: DateMode;
  lastActivity: DateMode;
  published: DateMode;
}

export const DEFAULT_DATE_MODES: DateModes = {
  created: "date",
  lastActivity: "date",
  published: "date",
};

export const DATE_MODE_OPTIONS: ReadonlyArray<{
  label: string;
  /** Compact text for tight segmented controls; `label` is kept for accessibility. */
  shortLabel: string;
  value: DateMode;
}> = [
  { label: "Date", shortLabel: "Date", value: "date" },
  { label: "Days since", shortLabel: "Days", value: "days" },
  { label: "Months since", shortLabel: "Mths", value: "months" },
  { label: "Years since", shortLabel: "Yrs", value: "years" },
];

/** Maps a column key that carries a date to the DateModes field that controls it. */
export const DATE_MODE_FIELD_BY_COLUMN_KEY: Partial<Record<string, keyof DateModes>> = {
  includeCreatedDate: "created",
  includeLastActivity: "lastActivity",
  publishedDate: "published",
};

const DAY_MS = 24 * 60 * 60 * 1000;
const DAYS_PER_YEAR = 365.25;
const DAYS_PER_MONTH = DAYS_PER_YEAR / 12;
const ISO_DATE_PREFIX = /^\d{4}-\d{2}-\d{2}/;

const isDateMode = (value: unknown): value is DateMode =>
  value === "date" || value === "days" || value === "months" || value === "years";

/** Accepts a partial or complete saved object and fills any missing or invalid mode from defaults. */
export const normalizeDateModes = (
  incoming: unknown,
  defaults: DateModes = DEFAULT_DATE_MODES,
): DateModes => {
  const source = (incoming && typeof incoming === "object" ? incoming : {}) as Partial<
    Record<keyof DateModes, unknown>
  >;
  return {
    created: isDateMode(source.created) ? source.created : defaults.created,
    lastActivity: isDateMode(source.lastActivity) ? source.lastActivity : defaults.lastActivity,
    published: isDateMode(source.published) ? source.published : defaults.published,
  };
};

/** Suffix added to a column header or label to say what the value represents. */
export const dateModeSuffix = (mode: DateMode): string => {
  if (mode === "days") return " (days since)";
  if (mode === "months") return " (months since)";
  if (mode === "years") return " (years since)";
  return "";
};

const toLocalDay = (year: number, monthIndex: number, day: number): Date =>
  new Date(year, monthIndex, day);

/**
 * Reads a stored date as a local calendar day. Handles ISO dates (with or without a time),
 * year-month, and a bare year (treated as 1 January). Returns null when no date can be read.
 */
const parseDateValue = (raw: string): Date | null => {
  const iso = ISO_DATE_PREFIX.exec(raw);
  if (iso) {
    const [year, month, day] = iso[0].split("-").map(Number);
    return toLocalDay(year, month - 1, day);
  }
  const yearMonth = /^(\d{4})(?:-(\d{2}))?$/.exec(raw);
  if (yearMonth) {
    return toLocalDay(Number(yearMonth[1]), yearMonth[2] ? Number(yearMonth[2]) - 1 : 0, 1);
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return toLocalDay(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
};

/**
 * Formats a stored date value for export.
 * - "date": the YYYY-MM-DD part of an ISO date. Anything else is returned unchanged, so partial values like "2019" are not given an invented day.
 * - "days": whole days from the date to `now`.
 * - "months" / "years": months or years to one decimal place, using average month and year lengths. Blank when no date can be read.
 */
export const formatDateValue = (
  raw: string | undefined,
  mode: DateMode,
  now: Date = new Date(),
): string => {
  if (!raw) return "";
  const value = raw.trim();
  if (mode === "date") {
    const iso = ISO_DATE_PREFIX.exec(value);
    return iso ? iso[0] : value;
  }
  const date = parseDateValue(value);
  if (!date) return "";
  const today = toLocalDay(now.getFullYear(), now.getMonth(), now.getDate());
  // Rounding absorbs the one-hour shift when clocks change between the two dates.
  const days = Math.round((today.getTime() - date.getTime()) / DAY_MS);
  if (mode === "days") return String(days);
  if (mode === "months") return (days / DAYS_PER_MONTH).toFixed(1);
  return (days / DAYS_PER_YEAR).toFixed(1);
};
