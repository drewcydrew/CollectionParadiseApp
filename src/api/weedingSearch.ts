/**
 * Searches for items that match any of several weeding filters. Searches that need every
 * filter use the endpoints in results.ts and libraryCollectionStats.ts.
 */
import type { Book, WeedType } from "../types/types";
import {
  buildCollectionCodeParam,
  buildExcludedLibrariesParam,
  buildLibraryCodeParam,
  extractItemsFromSectionedResponse,
  mapRawItemsToBooks,
} from "./results";
import { handleApiError } from "./utils";

/** One code, a comma-separated list or an array. GROUP_ library and collection values are expanded. */
type Codes = string | string[];

export interface WeedingAnyQuery {
  /** The filters to match, from toFiltersParam(). */
  filters: string;
  libraryCode?: Codes;
  collectionCode?: Codes;
  excludedLibraries?: Codes;
  excludedPreviousLibraries?: Codes;
  author?: string;
  title?: string;
  subject?: string;
  bisac?: Codes;
  geography?: Codes;
  dei?: Codes;
  itemType?: Codes;
  status?: Codes;
  /** Returns the most borrowed titles only: this many of them. */
  top?: number;
  /** With `top`, returns every copy of those titles instead of one row per title. */
  verbose?: boolean;
}

export interface WeedingAnyResults {
  items: Book[];
  /** True when the server left out items past its row limit. */
  isLimited: boolean;
  /** The filters each item matched, by barcode. */
  matched: Record<string, WeedType[]>;
}

const joinCodes = (codes: Codes | undefined): string =>
  [codes ?? []]
    .flat()
    .flatMap((value) => value.split(","))
    .map((code) => code.trim())
    .filter(Boolean)
    .join(",");

const buildUrl = async (
  serverlessUrl: string,
  path: string,
  query: WeedingAnyQuery,
): Promise<string> => {
  const params = ["match=any"];
  const addEncoded = (name: string, value: string | null) => {
    if (value) params.push(`${name}=${value}`);
  };
  const add = (name: string, value: string | undefined) =>
    addEncoded(name, encodeURIComponent(value?.trim() ?? ""));

  add("filters", query.filters);
  addEncoded("libraryCode", buildLibraryCodeParam(joinCodes(query.libraryCode)));
  addEncoded(
    "collectionCode",
    await buildCollectionCodeParam(serverlessUrl, joinCodes(query.collectionCode)),
  );
  addEncoded(
    "excludedLibraries",
    buildExcludedLibrariesParam(joinCodes(query.excludedLibraries)),
  );
  add("excludedPreviousLibraries", joinCodes(query.excludedPreviousLibraries));
  add("author", query.author);
  add("title", query.title);
  add("subject", query.subject);
  add("bisac", joinCodes(query.bisac));
  add("geography", joinCodes(query.geography));
  add("dei", joinCodes(query.dei));
  add("itemType", joinCodes(query.itemType));
  add("status", joinCodes(query.status));
  if (query.top !== undefined) params.push(`top=${query.top}`);
  if (query.verbose) params.push("verbose=true");

  return `${serverlessUrl}/weeding-search/${path}?${params.join("&")}`;
};

const fetchJson = async (url: string): Promise<any> => {
  const response = await fetch(url);
  // Servers that predate this endpoint refuse or don't know the path
  if (response.status === 401 || response.status === 404) {
    throw new Error(
      "Match Any isn't available for this library yet. Use Match All.",
    );
  }
  await handleApiError(response);
  return response.json();
};

export const fetchWeedingAnyCount = async (
  serverlessUrl: string,
  query: WeedingAnyQuery,
): Promise<number> => {
  const data = await fetchJson(await buildUrl(serverlessUrl, "count", query));
  return data.total;
};

/** The matching items or, when `query.top` is set, the most borrowed titles among them. */
export const fetchWeedingAnyResults = async (
  serverlessUrl: string,
  query: WeedingAnyQuery,
): Promise<WeedingAnyResults> => {
  const isTopItems = query.top !== undefined;
  const data = await fetchJson(
    await buildUrl(serverlessUrl, isTopItems ? "top-items" : "results", query),
  );
  const rows: any[] = isTopItems
    ? extractItemsFromSectionedResponse(data)
    : data.items;

  const matched: WeedingAnyResults["matched"] = {};
  for (const row of rows) {
    if (row.item_barcode) matched[row.item_barcode.trim()] = row.matched;
  }
  return {
    items: mapRawItemsToBooks(rows),
    // Top items are cut to `top` on purpose
    isLimited: !isTopItems && data.isLimited === true,
    matched,
  };
};
