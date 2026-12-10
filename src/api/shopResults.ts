import { Book } from '../types/types';
import { mapItemFields, handleApiError } from './utils';

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

/**
 * A Book with the server-injected `matchedIsbns` field that maps each physical
 * copy back to the input ISBNs that resolved to it.  Kept separate from the
 * global Book type so the rest of the app is not affected.
 */
export interface ShopBook extends Book {
  /** Input ISBNs (normalised) that matched this physical copy. */
  matchedIsbns?: string[];
}

/**
 * Summary of which input ISBNs were found in the catalogue and which were not.
 * The `missingIsbns` array is effectively the "shopping list" — titles the
 * selected library does not yet hold.
 */
export interface IsbnLookupSummary {
  /** Total number of deduplicated input ISBNs. */
  totalIsbns: number;
  /** ISBNs that matched at least one physical item. */
  foundIsbns: number;
  /** ISBNs that had no matching record in the catalogue. */
  notFoundIsbns: number;
  /** The actual not-found ISBN strings (the shopping list). */
  missingIsbns: string[];
  /** The actual found ISBN strings. */
  foundIsbnList: string[];
}

/**
 * Full response returned by `fetchResultsByIsbns`.
 */
export interface FetchIsbnResultsResponse {
  /** Items currently on loan. */
  onLoanItems: ShopBook[];
  /** Items currently available on shelf. */
  availableItems: ShopBook[];
  /** Items with a MISSING status. */
  missingItems: ShopBook[];
  /** Items with LOST-ASSUM / LOST-CLAIM status. */
  lostAssumedItems: ShopBook[];
  /**
   * Flat union of all four sections — convenience array for simple list
   * rendering where status grouping is not required.
   */
  allItems: ShopBook[];
  /** ISBN-level lookup statistics including the shopping list. */
  isbnLookup: IsbnLookupSummary;
  /**
   * True when the server capped results (not currently triggered by this
   * endpoint, but mirrored for consistency with other response types).
   */
  isLimited: boolean;
}

// ---------------------------------------------------------------------------
// Private constants
// ---------------------------------------------------------------------------

/**
 * Maximum ISBNs per request, matching the server-enforced cap of 500.
 * Large lists are split into chunks of this size.
 */
const MAX_ISBNS_PER_CHUNK = 500;

// ---------------------------------------------------------------------------
// Private helpers
// ---------------------------------------------------------------------------

const formatDateField = (
  dateString: string | null | undefined,
): string | undefined => {
  if (!dateString) return undefined;
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return undefined;
    return date.toISOString().split('T')[0];
  } catch {
    return undefined;
  }
};

/**
 * Maps a raw server item to a ShopBook, applying date formatting and attaching
 * the server-provided `matchedIsbns` array.
 */
const buildStableItemId = (item: any, index: number): string => {
  const parts = [
    item?.item_library_code ?? '',
    item?.item_barcode ?? '',
    item?.item_call_number ?? '',
    item?.item_collection ?? '',
    item?.item_type ?? '',
    item?.item_status ?? '',
    item?.catalog_title ?? '',
    item?.catalog_author ?? '',
    item?.item_created_date ?? '',
    item?.item_last_activity_date ?? '',
    item?.item_price ?? '',
    item?.item_legacy_total_charges ?? '',
    Array.isArray(item?.matchedIsbns) ? item.matchedIsbns.join('|') : '',
    String(index),
  ];

  return parts.join('::');
};

const mapShopItemFields = (item: any, index: number): ShopBook => {
  const book = mapItemFields(item) as ShopBook;

  // Apply consistent date formatting (mirrors results.ts behaviour)
  if (book.humeLibraryData) {
    book.humeLibraryData = {
      ...book.humeLibraryData,
      item_last_activity_date: formatDateField(
        book.humeLibraryData.item_last_activity_date,
      ),
      item_created_date: formatDateField(book.humeLibraryData.item_created_date),
    };
  }

  book.isOnLoan = item.item_status === 'ON-LOAN';
  book.matchedIsbns = Array.isArray(item.matchedIsbns) ? item.matchedIsbns : [];
  book._uniqueId = buildStableItemId(item, index);

  return book;
};

const chunkArray = <T,>(items: T[], chunkSize: number): T[][] => {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }
  return chunks;
};

/** Returns an empty response shape — used for early-exit and as the merge seed. */
const emptyResponse = (): FetchIsbnResultsResponse => ({
  onLoanItems: [],
  availableItems: [],
  missingItems: [],
  lostAssumedItems: [],
  allItems: [],
  isbnLookup: {
    totalIsbns: 0,
    foundIsbns: 0,
    notFoundIsbns: 0,
    missingIsbns: [],
    foundIsbnList: [],
  },
  isLimited: false,
});

/**
 * Merges multiple chunk responses into a single `FetchIsbnResultsResponse`.
 * Sections are concatenated; `isbnLookup` counts are summed and ISBN lists
 * are unioned; `isLimited` is true if any chunk was limited.
 */
const mergeChunkResponses = (
  chunks: FetchIsbnResultsResponse[],
): FetchIsbnResultsResponse => {
  const merged = emptyResponse();

  for (const chunk of chunks) {
    merged.onLoanItems.push(...chunk.onLoanItems);
    merged.availableItems.push(...chunk.availableItems);
    merged.missingItems.push(...chunk.missingItems);
    merged.lostAssumedItems.push(...chunk.lostAssumedItems);

    merged.isbnLookup.totalIsbns += chunk.isbnLookup.totalIsbns;
    merged.isbnLookup.foundIsbns += chunk.isbnLookup.foundIsbns;
    merged.isbnLookup.notFoundIsbns += chunk.isbnLookup.notFoundIsbns;
    merged.isbnLookup.missingIsbns.push(...chunk.isbnLookup.missingIsbns);
    merged.isbnLookup.foundIsbnList.push(...chunk.isbnLookup.foundIsbnList);

    if (chunk.isLimited) merged.isLimited = true;
  }

  merged.allItems = [
    ...merged.onLoanItems,
    ...merged.availableItems,
    ...merged.missingItems,
    ...merged.lostAssumedItems,
  ];

  return merged;
};

/**
 * Maps a single parsed server response object for one ISBN chunk into a
 * `FetchIsbnResultsResponse`.
 */
const mapChunkResponse = (data: any): FetchIsbnResultsResponse => {
  if (data?.error) {
    throw new Error(data.error);
  }

  const mapSection = (section: any): ShopBook[] =>
    (section?.items ?? []).map((item: any, index: number) =>
      mapShopItemFields(item, index),
    );

  const onLoanItems = mapSection(data.onLoanItems);
  const availableItems = mapSection(data.availableItems);
  const missingItems = mapSection(data.missingItems);
  const lostAssumedItems = mapSection(data.lostAssumedItems);

  const isbnLookup: IsbnLookupSummary = {
    totalIsbns: data.isbnLookup?.totalIsbns ?? 0,
    foundIsbns: data.isbnLookup?.foundIsbns ?? 0,
    notFoundIsbns: data.isbnLookup?.notFoundIsbns ?? 0,
    missingIsbns: data.isbnLookup?.missingIsbns ?? [],
    foundIsbnList: data.isbnLookup?.foundIsbnList ?? [],
  };

  return {
    onLoanItems,
    availableItems,
    missingItems,
    lostAssumedItems,
    allItems: [
      ...onLoanItems,
      ...availableItems,
      ...missingItems,
      ...lostAssumedItems,
    ],
    isbnLookup,
    isLimited: data.isLimited === true,
  };
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Fetches library holdings for a list of ISBNs using the `/results-by-isbns`
 * endpoint.  Returns items grouped by status (on-loan, available, missing,
 * lost-assumed) plus an `isbnLookup` summary that identifies which input ISBNs
 * had no matching records — these form the "shopping list" of titles to acquire.
 *
 * Large ISBN lists are split into chunks of up to 500, matching the server cap.
 *
 * @param serverlessUrl - Base API URL from EndpointSettings context.
 * @param isbns - Raw ISBN strings (hyphens and annotations are stripped
 *   server-side; client-side only deduplication and empty-string filtering
 *   is applied).
 * @returns Grouped items and ISBN lookup summary.
 */
/**
 * Returns the query-string value for a library/collection code, or null if the
 * value is a sentinel meaning "all" (i.e. should not be forwarded to the server).
 */
const toApiParam = (
  val: string | string[],
  sentinel: string,
): string | null => {
  const arr = Array.isArray(val) ? val : [val];
  const filtered = arr.filter((v) => v !== sentinel);
  if (filtered.length === 0) return null;
  return filtered.join(',');
};

export const fetchResultsByIsbns = async (
  serverlessUrl: string,
  isbns: string[],
  libraryCode?: string | string[],
  collectionCode?: string | string[],
): Promise<FetchIsbnResultsResponse> => {
  // Deduplicate and filter blank entries
  const dedupedIsbns = Array.from(
    new Set(isbns.map((s) => s.trim()).filter((s) => s.length > 0)),
  );

  if (dedupedIsbns.length === 0) {
    return emptyResponse();
  }

  const chunks = chunkArray(dedupedIsbns, MAX_ISBNS_PER_CHUNK);

  // Resolve optional filter params once (same for every chunk)
  const libraryParam = libraryCode ? toApiParam(libraryCode, 'ALL_LIBRARIES') : null;
  const collectionParam = collectionCode ? toApiParam(collectionCode, 'ALL') : null;

  console.log(
    `[fetchResultsByIsbns] ${dedupedIsbns.length} ISBNs in ${chunks.length} chunk(s).`,
    libraryParam ? `libraryCode=${libraryParam}` : '',
    collectionParam ? `collectionCode=${collectionParam}` : '',
  );

  const chunkResults: FetchIsbnResultsResponse[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    let url = `${serverlessUrl}/results-by-isbns?isbns=${encodeURIComponent(chunk.join(','))}`;
    if (libraryParam) url += `&libraryCode=${encodeURIComponent(libraryParam)}`;
    if (collectionParam) url += `&collectionCode=${encodeURIComponent(collectionParam)}`;

    console.log(
      `[fetchResultsByIsbns] Request ${i + 1}/${chunks.length} (${chunk.length} ISBNs):`,
      url,
    );

    const response = await fetch(url);
    await handleApiError(response);

    const data = await response.json();
    chunkResults.push(mapChunkResponse(data));
  }

  return mergeChunkResponses(chunkResults);
};
