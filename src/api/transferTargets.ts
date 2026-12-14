import { expandCollectionCodes } from "../utils/collectionGroupings";
import type { ResultsParams } from "./results";

/** Per-collection counts from /transfer-targets. */
export interface TransferTargetsCollectionRow {
  collectionCode: string;
  /** Items in scope (library, collection, status and other scope filters). */
  totalItems: number;
  /** Items meeting all three transfer criteria. */
  matchingItems: number;
  /** Items meeting the age (created) criterion on its own. */
  ageItems: number;
  /** Items meeting the use (borrowed) criterion on its own. */
  useItems: number;
  /** Items meeting the activity (inactive) criterion on its own. */
  activityItems: number;
}

export interface TransferTargetsCounts {
  totalItems: number;
  matchingItems: number;
  ageItems: number;
  useItems: number;
  activityItems: number;
}

export interface TransferTargetsLibraryRow extends TransferTargetsCounts {
  libraryCode: string;
  collections: TransferTargetsCollectionRow[];
}

export interface TransferTargetsResponse {
  criteria: Partial<Record<
    | "createdMonths"
    | "maxCreatedMonths"
    | "minCharges"
    | "maxCharges"
    | "inactiveMonths"
    | "maxInactiveMonths",
    number
  >>;
  totals: TransferTargetsCounts;
  byLibrary: TransferTargetsLibraryRow[];
}

/** Status values the server accepts. "avail-soon" items are always excluded server side. */
const SERVER_STATUSES = new Set(["missing", "lost", "claimed", "intransit", "on-loan", "holds", "available"]);

/**
 * Builds the /transfer-targets query string from the same transfer-mode
 * ResultsParams that /results-lite takes, so the counts on screen and the
 * items saved to a crop use identical filters.
 */
export const buildTransferTargetsQuery = (params: ResultsParams): string => {
  const query: string[] = [];
  const add = (key: string, value: string | number | undefined) => {
    if (value === undefined || value === "") return;
    query.push(`${key}=${encodeURIComponent(String(value))}`);
  };

  add("libraryCode", params.libraryCode?.trim());
  add("collectionCode", params.collectionCode?.trim());
  add("excludedLibraries", params.excludedLibraries?.trim());
  add("excludedPreviousLibraries", params.excludedPreviousLibraries?.trim());
  add("author", params.author?.trim());
  add("title", params.title?.trim());
  add("subject", params.subject?.trim());
  add("bisac", params.bisac?.trim());
  add("geography", params.geography?.trim());
  add("dei", params.dei?.trim());
  const itemTypes = (params.itemType ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value && value !== "ALL_ITEM_TYPES");
  if (itemTypes.length) add("itemType", itemTypes.join(","));

  const statuses = (Array.isArray(params.status) ? params.status : params.status ? [params.status] : [])
    .filter((status) => SERVER_STATUSES.has(status));
  if (statuses.length) add("status", statuses.join(","));

  add("minCharges", params.minCharges);
  add("maxCharges", params.maxCharges);
  add("inactiveMonths", params.inactiveMonths);
  add("maxInactiveMonths", params.maxInactiveMonths);
  add("createdMonths", params.createdMonths);
  add("maxCreatedMonths", params.maxCreatedMonths);
  return query.join("&");
};

const num = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;

const normalizeCounts = <T extends TransferTargetsCounts>(row: T): T => ({
  ...row,
  totalItems: num(row.totalItems),
  matchingItems: num(row.matchingItems),
  ageItems: num(row.ageItems),
  useItems: num(row.useItems),
  activityItems: num(row.activityItems),
});

export const fetchTransferTargets = async (
  serverlessUrl: string,
  params: ResultsParams,
  signal?: AbortSignal,
): Promise<TransferTargetsResponse> => {
  const query = buildTransferTargetsQuery({
    ...params,
    collectionCode: await expandCollectionCodes(serverlessUrl, params.collectionCode),
  });
  const url = `${serverlessUrl}/transfer-targets${query ? `?${query}` : ""}`;
  const response = signal ? await fetch(url, { signal }) : await fetch(url);
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`HTTP ${response.status}: ${errorText || response.statusText}`);
  }
  const raw = (await response.json()) as TransferTargetsResponse;
  return {
    criteria: raw.criteria ?? {},
    totals: normalizeCounts(raw.totals ?? { totalItems: 0, matchingItems: 0, ageItems: 0, useItems: 0, activityItems: 0 }),
    byLibrary: (raw.byLibrary ?? []).map((library) => ({
      ...normalizeCounts(library),
      collections: (library.collections ?? []).map(normalizeCounts),
    })),
  };
};

export interface TransferCriteriaSuggestion {
  createdMonths: number;
  minCharges: number;
  inactiveMonths: number;
  matchingItems: number;
}

export interface TransferSuggestionResponse {
  target: number;
  totalItems: number;
  /** null when nothing in scope is old, borrowed and quiet enough to suggest. */
  suggestion: TransferCriteriaSuggestion | null;
}

/**
 * Asks the server for slider values that match about `target` items in the
 * scope of `params` (its transfer criteria are ignored).
 */
export const fetchTransferSuggestion = async (
  serverlessUrl: string,
  params: ResultsParams,
  target = 100,
  signal?: AbortSignal,
): Promise<TransferSuggestionResponse> => {
  const scope: ResultsParams = {
    ...params,
    collectionCode: await expandCollectionCodes(serverlessUrl, params.collectionCode),
    minCharges: undefined,
    maxCharges: undefined,
    inactiveMonths: undefined,
    maxInactiveMonths: undefined,
    createdMonths: undefined,
    maxCreatedMonths: undefined,
  };
  const query = buildTransferTargetsQuery(scope);
  const url = `${serverlessUrl}/transfer-targets/suggest?target=${target}${query ? `&${query}` : ""}`;
  const response = signal ? await fetch(url, { signal }) : await fetch(url);
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`HTTP ${response.status}: ${errorText || response.statusText}`);
  }
  const raw = (await response.json()) as TransferSuggestionResponse;
  return {
    target: num(raw.target),
    totalItems: num(raw.totalItems),
    suggestion: raw.suggestion
      ? {
          createdMonths: num(raw.suggestion.createdMonths),
          minCharges: num(raw.suggestion.minCharges),
          inactiveMonths: num(raw.suggestion.inactiveMonths),
          matchingItems: num(raw.suggestion.matchingItems),
        }
      : null,
  };
};
