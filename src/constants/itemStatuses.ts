export const ALL_STATUSES = "ALL_STATUSES";

/**
 * Item statuses the API can filter by. "Available Soon" is not listed: the
 * server always leaves those items out and rejects it as a filter value.
 */
export const ITEM_STATUSES = [
  { label: "Available", value: "available" },
  { label: "On Loan", value: "on-loan" },
  { label: "On Hold", value: "holds" },
  { label: "In Transit", value: "intransit" },
  { label: "Missing", value: "missing" },
  { label: "Assumed Lost", value: "lost" },
  { label: "Claimed Returned", value: "claimed" },
];

const KNOWN_STATUSES = new Set(ITEM_STATUSES.map((status) => status.value));

/** Drops the "all" sentinel, duplicates and anything the API doesn't accept. */
export const normalizeStatuses = (
  value: string | string[] | undefined,
): string[] => [
  ...new Set(
    (Array.isArray(value) ? value : value ? [value] : []).filter((status) =>
      KNOWN_STATUSES.has(status),
    ),
  ),
];

/** e.g. "Available, On Loan"; empty when every status is included. */
export const describeStatuses = (value: string | string[] | undefined): string =>
  normalizeStatuses(value)
    .map((value) => ITEM_STATUSES.find((s) => s.value === value)?.label ?? value)
    .join(", ");
