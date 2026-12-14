import { expandCollectionCodes } from '../utils/collectionGroupings';
import { mapItemFields, handleApiError } from './utils';
import { ShopBook } from './shopResults';

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

/** A single search input — at least one of isbn/author/title should be set. */
export interface AcquisitionSearchEntry {
  isbn?: string;
  author?: string;
  title?: string;
  qty?: number;
}

/** A matched catalogue item, tagged with how it was matched and the entry that matched it. */
export interface AcquisitionResultBook extends ShopBook {
  matchType: 'isbn' | 'author_title' | null;
  input: AcquisitionSearchEntry;
}

/** An input entry that had no catalogue match or unmet desired quantity — the acquisitions "shopping list". */
export interface AcquisitionMissingEntry {
  /** Stable client-side key — unique across merged chunks, used for removal/edit tracking. */
  _key: string;
  isbn?: string;
  author?: string;
  title?: string;
  desiredQty?: number;
  foundQty?: number;
  missingQty?: number;
  reason: string;
}

export interface AcquisitionMatchSummary {
  isbn: number;
  author_title: number;
  total: number;
}

export interface AcquisitionIsbnLookupSummary {
  totalIsbns: number;
  foundIsbns: number;
  notFoundIsbns: number;
}

export interface AcquisitionSearchResponse {
  totalSearched: number;
  totalMatched: number;
  totalMissing: number;
  availableItems: AcquisitionResultBook[];
  onLoanItems: AcquisitionResultBook[];
  missingItems: AcquisitionResultBook[];
  lostAssumedItems: AcquisitionResultBook[];
  allItems: AcquisitionResultBook[];
  missingEntries: AcquisitionMissingEntry[];
  matchSummary: AcquisitionMatchSummary;
  isbnLookup: AcquisitionIsbnLookupSummary;
}

// ---------------------------------------------------------------------------
// Private constants / helpers
// ---------------------------------------------------------------------------

/** Matches the server-enforced cap on entries per request (see acquisitions-search route). */
const MAX_ENTRIES_PER_CHUNK = 500;

const chunkArray = <T,>(items: T[], chunkSize: number): T[][] => {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }
  return chunks;
};

/** Returns a comma-joined filter value, or null if empty/only the "all" sentinel. */
const toApiParam = (
  val: string | string[] | undefined,
  sentinel: string,
): string | null => {
  if (!val) return null;
  const arr = Array.isArray(val) ? val : [val];
  const filtered = arr.filter((v) => v !== sentinel);
  if (filtered.length === 0) return null;
  return filtered.join(',');
};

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
    item?.matchType ?? '',
    String(index),
  ];
  return parts.join('::');
};

const mapAcquisitionItem = (item: any, index: number): AcquisitionResultBook => {
  const book = mapItemFields(item) as AcquisitionResultBook;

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
  book.matchType = item.matchType ?? null;
  book.input = {
    isbn: item.input?.isbn || undefined,
    author: item.input?.author || undefined,
    title: item.input?.title || undefined,
    qty: item.input?.qty,
  };
  // Reuse matchedIsbns so the existing getBestIsbn()/cover-lookup helpers keep working.
  book.matchedIsbns = book.input.isbn ? [book.input.isbn] : [];
  book._uniqueId = book.humeLibraryData?.item_barcode?.trim() || buildStableItemId(item, index);

  return book;
};

const emptyResponse = (): AcquisitionSearchResponse => ({
  totalSearched: 0,
  totalMatched: 0,
  totalMissing: 0,
  availableItems: [],
  onLoanItems: [],
  missingItems: [],
  lostAssumedItems: [],
  allItems: [],
  missingEntries: [],
  matchSummary: { isbn: 0, author_title: 0, total: 0 },
  isbnLookup: { totalIsbns: 0, foundIsbns: 0, notFoundIsbns: 0 },
});

/** Maps one chunk's raw JSON response into an `AcquisitionSearchResponse`. */
const mapChunkResponse = (data: any): AcquisitionSearchResponse => {
  if (data?.error) {
    throw new Error(data.error);
  }

  const mapSection = (section: any): AcquisitionResultBook[] =>
    (section?.items ?? []).map((item: any, index: number) =>
      mapAcquisitionItem(item, index),
    );

  const availableItems = mapSection(data.availableItems);
  const onLoanItems = mapSection(data.onLoanItems);
  const missingItems = mapSection(data.missingItems);
  const lostAssumedItems = mapSection(data.lostAssumedItems);

  const missingEntries: AcquisitionMissingEntry[] = (data.missingEntries ?? []).map(
    (entry: any, index: number): AcquisitionMissingEntry => ({
      _key: `${index}:${entry.isbn ?? ''}:${entry.title ?? ''}:${entry.author ?? ''}`,
      isbn: entry.isbn || undefined,
      author: entry.author || undefined,
      title: entry.title || undefined,
      reason: entry.reason ?? '',
    }),
  );

  return {
    totalSearched: data.totalSearched ?? 0,
    totalMatched: data.totalMatched ?? 0,
    totalMissing: data.totalMissing ?? 0,
    availableItems,
    onLoanItems,
    missingItems,
    lostAssumedItems,
    allItems: [...availableItems, ...onLoanItems, ...missingItems, ...lostAssumedItems],
    missingEntries,
    matchSummary: {
      isbn: data.matchSummary?.isbn ?? 0,
      author_title: data.matchSummary?.author_title ?? 0,
      total: data.matchSummary?.total ?? 0,
    },
    isbnLookup: {
      totalIsbns: data.isbnLookup?.totalIsbns ?? 0,
      foundIsbns: data.isbnLookup?.foundIsbns ?? 0,
      notFoundIsbns: data.isbnLookup?.notFoundIsbns ?? 0,
    },
  };
};

/** Merges chunk responses, re-keying `missingEntries` so `_key` stays unique across chunks. */
const mergeChunkResponses = (
  chunks: AcquisitionSearchResponse[],
): AcquisitionSearchResponse => {
  const merged = emptyResponse();
  let globalMissingIndex = 0;

  for (const chunk of chunks) {
    merged.totalSearched += chunk.totalSearched;
    merged.totalMatched += chunk.totalMatched;
    merged.totalMissing += chunk.totalMissing;

    merged.availableItems.push(...chunk.availableItems);
    merged.onLoanItems.push(...chunk.onLoanItems);
    merged.missingItems.push(...chunk.missingItems);
    merged.lostAssumedItems.push(...chunk.lostAssumedItems);

    for (const entry of chunk.missingEntries) {
      merged.missingEntries.push({
        ...entry,
        _key: `${globalMissingIndex}:${entry.isbn ?? ''}:${entry.title ?? ''}:${entry.author ?? ''}`,
      });
      globalMissingIndex += 1;
    }

    merged.matchSummary.isbn += chunk.matchSummary.isbn;
    merged.matchSummary.author_title += chunk.matchSummary.author_title;
    merged.matchSummary.total += chunk.matchSummary.total;

    merged.isbnLookup.totalIsbns += chunk.isbnLookup.totalIsbns;
    merged.isbnLookup.foundIsbns += chunk.isbnLookup.foundIsbns;
    merged.isbnLookup.notFoundIsbns += chunk.isbnLookup.notFoundIsbns;
  }

  merged.allItems = [
    ...merged.availableItems,
    ...merged.onLoanItems,
    ...merged.missingItems,
    ...merged.lostAssumedItems,
  ];

  return merged;
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Searches the catalogue by ISBN first, falling back to title search, via the
 * `/acquisitions-search` endpoint. Large entry lists are split into chunks of
 * up to 500, matching the server-enforced cap.
 */
export const fetchAcquisitionsSearch = async (
  serverlessUrl: string,
  entries: AcquisitionSearchEntry[],
  libraryCode?: string | string[],
  collectionCode?: string | string[],
): Promise<AcquisitionSearchResponse> => {
  const cleanedEntries = entries.filter(
    (entry) => (entry.isbn && entry.isbn.trim()) || (entry.title && entry.title.trim()),
  );

  if (cleanedEntries.length === 0) {
    return emptyResponse();
  }

  const libraryParam = toApiParam(libraryCode, 'ALL_LIBRARIES');
  const collectionParam = await expandCollectionCodes(
    serverlessUrl,
    toApiParam(collectionCode, 'ALL') ?? undefined,
  );

  const chunks = chunkArray(cleanedEntries, MAX_ENTRIES_PER_CHUNK);
  const chunkResults: AcquisitionSearchResponse[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const requestUrl = `${serverlessUrl}/acquisitions-search`;
    const requestBody = {
      entries: chunk,
      ...(libraryParam ? { libraryCode: libraryParam } : {}),
      ...(collectionParam ? { collectionCode: collectionParam } : {}),
    };

    console.log(
      `[fetchAcquisitionsSearch] Request ${i + 1}/${chunks.length} (${chunk.length} entries)`,
      `url=${requestUrl}`,
      {
        libraryCode: libraryParam ?? null,
        collectionCode: collectionParam ?? null,
        entryCount: chunk.length,
        firstEntry: chunk[0] ?? null,
      },
    );

    const response = await fetch(requestUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
    });
    await handleApiError(response);

    const data = await response.json();
    chunkResults.push(mapChunkResponse(data));
  }

  return mergeChunkResponses(chunkResults);
};
