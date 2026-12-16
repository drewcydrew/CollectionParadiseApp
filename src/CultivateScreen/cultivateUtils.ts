import { Book, SavedCultivation, WeedType } from "../types/types";
import {
  formatAvailableAt,
  formatIsOnLoan,
  formatLoans,
  formatPreviouslyAt,
} from "../utils/bookExportFields";
import { stripLeadingCallNumberText } from "../utils/callNumber";
import {
  getNamedFilters,
  getWeedingFilters,
  MATCH_JOINERS,
  WeedingFilter,
  WeedingMatch,
} from "./weedingFilters";

export const getStatusInfo = (item: Book) => {
  const status = item.humeLibraryData?.item_status?.toLowerCase();
  const isAssumedLost =
    status === "lost-assum" ||
    status === "lostassum" ||
    status === "assumed lost";
  const isOnHold =
    status === "hold" || status === "holds" || status === "on hold";
  const isMissing = status === "missing" || status === "lost";
  const isIntransit =
    status === "intransit" ||
    status === "in transit" ||
    status === "in-transit";
  const isAvailableSoon = status === "avail_soon";
  const isClaimed =
    status === "claimed" ||
    status === "claimed returned" ||
    status === "lost-claim";

  if (isAssumedLost) return { label: "Assumed Lost", variant: "assumedLost" };
  if (isMissing) return { label: "Missing", variant: "missing" };
  if (isClaimed) return { label: "Claimed", variant: "claimed" };
  if (isIntransit) return { label: "In Transit", variant: "intransit" };
  if (isOnHold) return { label: "Hold", variant: "hold" };
  if (isAvailableSoon)
    return { label: "Avail. Soon", variant: "availableSoon" };
  if (item.isOnLoan) return { label: "On Loan", variant: "loan" };
  return { label: "Available", variant: "available" };
};

export const formatTableDate = (dateString?: string) => {
  if (!dateString) return "—";

  const parsed = new Date(dateString);
  if (Number.isNaN(parsed.getTime())) return "—";

  return parsed.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

export const cleanTitle = (title: string | undefined): string => {
  if (!title) return "No title";
  return title.replace(/\/+$/, "").trim();
};

export const formatAuthorName = (author: string | undefined): string => {
  if (!author) return "Unknown author";

  const cleanAuthor = author.replace(/,\s*$/, "");
  const parts = cleanAuthor.split(",").map((part) => part.trim());

  if (parts.length >= 2) {
    return `${parts[1]} ${parts[0]}`;
  }

  return parts[0];
};

const escapeCsvField = (value: string): string =>
  /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

const toIsoDate = (dateString?: string): string => {
  if (!dateString) return "";
  const parsed = new Date(dateString);
  if (Number.isNaN(parsed.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`;
};

export interface SearchResultsCsvOptions {
  /** Appends library and bibliographic detail columns. Requires hydrated items. */
  includeDetails?: boolean;
  /** Appends a "Reason" column with this text for each item, matching the item export. */
  reason?: (item: Book) => string;
}

const DETAIL_COLUMNS: { header: string; value: (item: Book) => string }[] = [
  {
    header: "Call Number",
    value: (item) => stripLeadingCallNumberText(item.humeLibraryData?.item_call_number) ?? "",
  },
  { header: "ISBN", value: (item) => item.openLibraryData?.Item_isbn ?? "" },
  { header: "Loans", value: formatLoans },
  { header: "Is On Loan", value: formatIsOnLoan },
  { header: "Available At", value: formatAvailableAt },
  { header: "Previously At", value: formatPreviouslyAt },
];

/**
 * Builds a CSV of search result rows, in the same default order as the results table
 * (last activity, newest first, undated rows last).
 */
export function buildSearchResultsCsv(
  items: Book[],
  { includeDetails = false, reason }: SearchResultsCsvOptions = {},
): string {
  const activityTime = (item: Book): number => {
    const parsed = new Date(item.humeLibraryData?.item_last_activity_date ?? "");
    return Number.isNaN(parsed.getTime()) ? -Infinity : parsed.getTime();
  };

  const sorted = [...items].sort((a, b) => {
    const timeA = activityTime(a);
    const timeB = activityTime(b);
    if (timeA === timeB) return 0;
    return timeA > timeB ? -1 : 1;
  });

  const detailColumns = includeDetails ? DETAIL_COLUMNS : [];
  const header = [
    "Title",
    "Author",
    "Status",
    "Last Activity",
    "Barcode",
    ...detailColumns.map((column) => column.header),
    ...(reason ? ["Reason"] : []),
  ];
  const rows = sorted.map((item) =>
    [
      cleanTitle(item.Title || item.humeLibraryData?.catalog_title),
      formatAuthorName(item.Author || item.humeLibraryData?.catalog_author || undefined),
      getStatusInfo(item).label,
      toIsoDate(item.humeLibraryData?.item_last_activity_date),
      item.humeLibraryData?.item_barcode ?? "",
      ...detailColumns.map((column) => column.value(item)),
      ...(reason ? [reason(item)] : []),
    ].map(escapeCsvField).join(","),
  );

  return [header.join(","), ...rows].join("\r\n") + "\r\n";
}

/** Number of physical copies a (possibly aggregated) item row represents. */
export function getItemCopyCount(item: Book): number {
  const rawCount = item.humeLibraryData?.copy_count;
  const parsed = typeof rawCount === "number" ? rawCount : Number(rawCount);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 1;
  }
  return Math.floor(parsed);
}

export function getStatusFlags(item: Book) {
  const normalizedStatus = item.humeLibraryData?.item_status
    ?.toLowerCase()
    .trim();
  const isAssumedLost =
    normalizedStatus === "lost-assum" ||
    normalizedStatus === "lostassum" ||
    normalizedStatus === "assumed lost";
  const isOnHold =
    normalizedStatus === "hold" ||
    normalizedStatus === "holds" ||
    normalizedStatus === "on hold";
  const isMissing =
    normalizedStatus === "missing" || normalizedStatus === "lost";
  const isIntransit =
    normalizedStatus === "intransit" ||
    normalizedStatus === "in transit" ||
    normalizedStatus === "in-transit";
  const isClaimed =
    normalizedStatus === "claimed" || normalizedStatus === "lost-claim";
  const isAvailSoon = normalizedStatus === "avail_soon";
  const isActuallyAvailable =
    !item.isOnLoan &&
    !isAssumedLost &&
    !isOnHold &&
    !isMissing &&
    !isIntransit &&
    !isClaimed &&
    !isAvailSoon;

  return {
    isAssumedLost,
    isOnHold,
    isMissing,
    isIntransit,
    isClaimed,
    isAvailSoon,
    isActuallyAvailable,
  };
}

/** Keys of the status badges in the Cultivate results preview. */
export type StatusFilterKey =
  | "on-loan"
  | "assumed-lost"
  | "holds"
  | "missing"
  | "intransit"
  | "claimed"
  | "avail-soon"
  | "available";

/** True when the item matches a status category the user has switched off. */
export function isHiddenByStatus(
  item: Book,
  hiddenStatuses: readonly string[],
): boolean {
  if (hiddenStatuses.length === 0) return false;
  const flags = getStatusFlags(item);
  const hidden = new Set(hiddenStatuses);

  return (
    (hidden.has("on-loan") && !!item.isOnLoan) ||
    (hidden.has("assumed-lost") && flags.isAssumedLost) ||
    (hidden.has("holds") && flags.isOnHold) ||
    (hidden.has("missing") && flags.isMissing) ||
    (hidden.has("intransit") && flags.isIntransit) ||
    (hidden.has("claimed") && flags.isClaimed) ||
    (hidden.has("avail-soon") && flags.isAvailSoon) ||
    (hidden.has("available") && flags.isActuallyAvailable)
  );
}

/**
 * Copy-count filter. `copyFilters` uses 1 = one copy, 2 = multiple copies;
 * an empty list means "all copy types".
 */
export function passesCopyFilter(
  item: Book,
  copyFilters: readonly number[],
): boolean {
  if (copyFilters.length === 0) return true;
  const copyCount = getItemCopyCount(item);
  return (
    (copyFilters.includes(1) && copyCount === 1) ||
    (copyFilters.includes(2) && copyCount > 1)
  );
}

export function formatRange(
  min?: string,
  max?: string,
  unit = "",
): string | null {
  const minVal = min && min !== "0" ? min : null;
  const maxVal = max && max !== "" ? max : null;
  if (!minVal && !maxVal) return null;
  if (minVal && maxVal) return `${minVal}–${maxVal}${unit}`;
  if (minVal) return `≥${minVal}${unit}`;
  return `≤${maxVal}${unit}`;
}

const SUMMARY_STATUS_LABELS: Record<string, string> = {
  missing: "Missing",
  claimed: "Claimed",
  intransit: "In Transit",
  lost: "Lost",
  available: "Available",
  "on-loan": "On Loan",
  holds: "On Hold",
};

const describeSummaryStatuses = (
  statusType: SavedCultivation["statusType"],
): string =>
  [statusType ?? []]
    .flat()
    .filter(Boolean)
    .map((status) => SUMMARY_STATUS_LABELS[status] ?? status)
    .join(", ");

const WEEDING_SUMMARY: Record<WeedType, { label: string; unit: string }> = {
  grubby: { label: "Grubby", unit: " checkouts" },
  dead: { label: "Dead", unit: " mo inactive" },
  tooold: { label: "Too Old", unit: " mo" },
  doa: { label: "DOA", unit: " mo" },
};

const describeWeedingRange = ({ type, min, max }: WeedingFilter) =>
  formatRange(min, max, WEEDING_SUMMARY[type].unit);

/**
 * e.g. "Grubby ≥20 checkouts + Too Old ≥60 mo", or with "or" between them when matching
 * any. Empty with no filters.
 */
export const describeWeedingFilters = (
  filters: readonly WeedingFilter[],
  match: WeedingMatch,
): string =>
  getNamedFilters(filters)
    .map((filter) =>
      [WEEDING_SUMMARY[filter.type].label, describeWeedingRange(filter)]
        .filter(Boolean)
        .join(" "),
    )
    .join(MATCH_JOINERS[match]);

export function buildSummary(c: SavedCultivation): string {
  const parts: string[] = [];
  const statusText = describeSummaryStatuses(c.statusType);

  if (c.mode === "weeding") {
    const filters = getNamedFilters(getWeedingFilters(c));
    if (filters.length === 1) {
      parts.push(WEEDING_SUMMARY[filters[0].type].label);
      if (statusText) parts.push(statusText);
      const range = describeWeedingRange(filters[0]);
      if (range) parts.push(range);
    } else {
      if (filters.length > 1) {
        parts.push(describeWeedingFilters(filters, c.weedingMatch ?? "all"));
      }
      if (statusText) parts.push(statusText);
    }
  } else if (c.mode === "find") {
    parts.push(statusText || "Missing");
    const r = formatRange(c.inactiveWeeks, c.maxInactiveWeeks, " wks inactive");
    if (r) parts.push(r);
  } else if (c.mode === "transfer") {
    if (statusText) parts.push(statusText);
    const chargesRange = formatRange(c.minCharges, c.maxCharges, " charges");
    if (chargesRange) parts.push(chargesRange);
    const ageRange = formatRange(c.createdMonths, c.maxCreatedMonths, " mo");
    if (ageRange) parts.push(ageRange);
    const inactiveRange = formatRange(
      c.inactiveMonths,
      c.maxInactiveMonths,
      " mo inactive",
    );
    if (inactiveRange) parts.push(inactiveRange);
  }

  return parts.join(" — ");
}

export function formatSavedAt(isoString: string): string {
  try {
    const d = new Date(isoString);
    return d.toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return isoString;
  }
}
