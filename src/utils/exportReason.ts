/**
 * Text for the "Reason" column of item spreadsheets: why each item was exported.
 * Targets: health reasons; Top Titles / Top Authors: popularity; Cultivate: crop type and filters.
 */
import { HEALTH_REASON_LABELS, normaliseHealthReasons } from "../types/healthReason";

/** ["grubby", "age"] -> "Health: Grubby; Old". Empty when no known reason is given. */
export const healthReasonText = (codes: readonly unknown[] | undefined): string => {
  const reasons = normaliseHealthReasons(codes ?? []);
  if (reasons.length === 0) return "";
  return `Health: ${reasons.map((reason) => HEALTH_REASON_LABELS[reason]).join("; ")}`;
};

/** "12 months", "1 month" or "all time"; undefined when the timeframe is unknown. */
const timeframeLabel = (months?: number | "all"): string | undefined => {
  if (months === "all") return "all time";
  if (typeof months === "number" && Number.isFinite(months)) {
    return `${months} ${months === 1 ? "month" : "months"}`;
  }
  return undefined;
};

export type PopularReasonOptions = {
  /** Selected timeframe in months, or "all". */
  months?: number | "all";
  /** Rank by average checkouts, 1 = most borrowed per copy. */
  rank?: number;
  /** Average checkouts per copy, as the table's Avg Checkouts column shows it. */
  average?: number;
  /** Whether the average counts checkouts in the timeframe (default) or over each copy's lifetime. */
  basis?: "timeframe" | "lifetime";
};

/**
 * "Popular title #4: 14.50 average checkouts per copy (12 months)".
 * Parts that are unknown are left out, down to just "Popular title".
 */
export const popularReason = (
  noun: "title" | "author",
  { months, rank, average, basis = "timeframe" }: PopularReasonOptions = {},
): string => {
  const ranked = typeof rank === "number" && rank > 0 ? ` #${rank}` : "";
  const period = basis === "lifetime" ? "lifetime" : timeframeLabel(months);
  const suffix = period ? ` (${period})` : "";
  if (typeof average === "number" && Number.isFinite(average)) {
    return `Popular ${noun}${ranked}: ${average.toFixed(2)} average checkouts per copy${suffix}`;
  }
  return `Popular ${noun}${ranked}${suffix}`;
};

/** Rounds to the 2 decimals the table shows, so values that look equal are ranked equal. */
export const toDisplayedAverage = (value: number): number => Math.round(value * 100) / 100;

/**
 * Popularity rank of each row, highest value first. Rows with equal values share a rank
 * (1, 2, 2, 4).
 */
export function rankByValue<T>(
  rows: readonly T[],
  checkouts: (row: T) => number,
): Map<T, number> {
  const sorted = [...rows].sort((a, b) => checkouts(b) - checkouts(a));
  const ranks = new Map<T, number>();
  sorted.forEach((row, index) => {
    const previous = sorted[index - 1];
    ranks.set(
      row,
      previous !== undefined && checkouts(previous) === checkouts(row)
        ? (ranks.get(previous) as number)
        : index + 1,
    );
  });
  return ranks;
}

/** The Cultivate settings that decide which items appear in the results. */
export type CultivationReasonInput = {
  cropType: string;
  mode: "weeding" | "find" | "transfer";
  filterType?: string;
  threshold?: string;
  maxThreshold?: string;
  inactiveMonths?: string;
  maxWeedingInactiveMonths?: string;
  yearsOld?: string;
  maxYearsOld?: string;
  createdYears?: string;
  maxWeedingCreatedYears?: string;
  statusType?: string | string[];
  inactiveWeeks?: string;
  maxInactiveWeeks?: string;
  minCharges?: string;
  maxCharges?: string;
  createdMonths?: string;
  maxCreatedMonths?: string;
  maxInactiveMonths?: string;
  author?: string;
  title?: string;
  subject?: string;
  showTopItems?: boolean;
  topItemsCount?: number;
};

/** "21 or more checkouts", "12–24 months inactive", "up to 40 checkouts"; null with no bounds. */
export const rangeText = (min: string | undefined, max: string | undefined, unit: string): string | null => {
  const low = min && min.trim() !== "" && min.trim() !== "0" ? min.trim() : null;
  const high = max && max.trim() !== "" ? max.trim() : null;
  if (low && high) return `${low}–${high} ${unit}`;
  if (low) return `${low} or more ${unit}`;
  if (high) return `up to ${high} ${unit}`;
  return null;
};

const WEEDING_LABELS: Record<string, string> = {
  grubby: "Grubby",
  dead: "Dead",
  tooold: "Too Old",
  doa: "DOA",
};

const STATUS_LABELS: Record<string, string> = {
  missing: "Missing",
  lost: "Lost",
  claimed: "Claimed",
  intransit: "In Transit",
  available: "Available",
  "on-loan": "On Loan",
  holds: "On Hold",
};

const statusList = (statusType?: string | string[]): string[] =>
  (Array.isArray(statusType) ? statusType : statusType ? [statusType] : [])
    .filter(Boolean)
    .map((status) => STATUS_LABELS[status] ?? status);

/** The filter part of a cultivation, e.g. ["Grubby", "21 or more checkouts"]. */
const criteriaParts = (input: CultivationReasonInput, isDisplay: boolean): string[] => {
  const parts: string[] = [];
  const add = (text: string | null) => {
    if (text) parts.push(text);
  };

  if (input.mode === "weeding") {
    const type = input.filterType ?? "grubby";
    let range: string | null = null;
    if (type === "grubby") range = rangeText(input.threshold, input.maxThreshold, "checkouts");
    else if (type === "dead") range = rangeText(input.inactiveMonths, input.maxWeedingInactiveMonths, "months inactive");
    else if (type === "tooold") range = rangeText(input.yearsOld, input.maxYearsOld, "months old");
    else if (type === "doa") range = rangeText(input.createdYears, input.maxWeedingCreatedYears, "months old");
    // A display search keeps the weeding filter only when a range narrows it.
    if (!isDisplay || range) parts.push(WEEDING_LABELS[type] ?? type);
    parts.push(...statusList(input.statusType));
    add(range);
  } else if (input.mode === "find") {
    const statuses = statusList(input.statusType);
    parts.push(...(statuses.length ? statuses : ["Missing"]));
    add(rangeText(input.inactiveWeeks, input.maxInactiveWeeks, "weeks inactive"));
  } else {
    parts.push(...statusList(input.statusType));
    add(rangeText(input.minCharges, input.maxCharges, "checkouts"));
    add(rangeText(input.createdMonths, input.maxCreatedMonths, "months old"));
    add(rangeText(input.inactiveMonths, input.maxInactiveMonths, "months inactive"));
  }
  return parts;
};

/**
 * Why Cultivate results were exported: the crop type, then what was searched and filtered.
 * "Weed: Grubby, 21 or more checkouts"; "Display: author "Lisa Jewell""; "Display: top 20 titles".
 */
export const cultivationReason = (input: CultivationReasonInput): string => {
  const search = [
    input.author?.trim() ? `author "${input.author.trim()}"` : "",
    input.title?.trim() ? `title "${input.title.trim()}"` : "",
    input.subject?.trim() ? `subject "${input.subject.trim()}"` : "",
  ].filter(Boolean);
  const top = input.showTopItems && input.topItemsCount ? `top ${input.topItemsCount} titles` : "";
  const isDisplay = search.length > 0 || Boolean(top);

  const groups = [
    [top, ...search].filter(Boolean).join(", "),
    criteriaParts(input, isDisplay).join(", "),
  ].filter(Boolean);
  const label = input.cropType.trim() || "Cultivate";
  return groups.length ? `${label}: ${groups.join("; ")}` : label;
};
