import type {
  AnySearchCropCultivation,
  Book,
  CropCultivation,
  CropRefreshResult,
  SearchCropCultivation,
} from "../types/types";
import {
  fetchResultsAggregated,
  fetchResultsByBarcodes,
  fetchResultsByTarget,
  fetchResultsLite,
} from "./results";
import { fetchWeedingAnyResults } from "./weedingSearch";
import { prepareBooksForCropSave } from "./cropSavePreprocessing";
import { isHiddenByStatus, passesCopyFilter } from "../CultivateScreen/cultivateUtils";
import { fetchMetricCropBooksByTarget } from "../AnalysisTargetsScreen/grubbyCrop";
import { MAX_CROP_ITEMS } from "../constants/cropLimits";

export const MAX_BOOKS_PER_CROP = MAX_CROP_ITEMS;

const normalizeBarcode = (barcode: string | null | undefined): string | null => {
  const trimmed = barcode?.trim();
  return trimmed ? trimmed.toLowerCase() : null;
};

/**
 * Identity of a book across refreshes: its barcode, or title + author for
 * merged title rows / books stored with a generated UUID barcode.
 * Returns null when the book cannot be identified.
 */
export const getBookKey = (book: Book, keyByTitle = false): string | null => {
  if (!keyByTitle) {
    const barcode = normalizeBarcode(book.humeLibraryData?.item_barcode);
    if (barcode && !barcode.startsWith("uuid-")) return `b:${barcode}`;
  }

  const title = book.Title?.trim().toLowerCase();
  if (!title) return null;
  return `t:${title}|${(book.Author ?? "").trim().toLowerCase()}`;
};

/** Merged top-N title rows have no stable barcode, so they are matched by title + author. */
export const usesTitleKeys = (cultivation: CropCultivation): boolean =>
  cultivation.kind !== "target" &&
  cultivation.fetchMode === "aggregated" &&
  (cultivation.kind === "weeding-any" ? cultivation.anyQuery : cultivation.query)
    .verbose !== true;

const withClientFilters = (
  books: Book[],
  cultivation: SearchCropCultivation | AnySearchCropCultivation,
): Book[] => {
  const { hiddenStatuses, copyFilters } = cultivation.clientFilters;
  return books.filter(
    (book) =>
      !isHiddenByStatus(book, hiddenStatuses) && passesCopyFilter(book, copyFilters),
  );
};

/**
 * Re-runs a crop's cultivation against the server and returns the full set of
 * books that currently match (same shape the crop was originally saved with).
 * Throws rather than returning a partial set, so a refresh never removes books
 * because of a truncated or failed response.
 */
/** Splits the comma-joined codes stored in a target query back into a list. */
const splitCodes = (value: string | undefined): string[] =>
  value ? value.split(",") : [];

export const fetchCultivationBooks = async (
  serverlessUrl: string,
  cultivation: CropCultivation,
): Promise<Book[]> => {
  if (cultivation.kind === "target") {
    const { targetQuery, fetchCheckoutHistory } = cultivation;
    // BISAC and DEI narrowing the crop was saved with (absent on older crops).
    const categoryFilters = {
      ...(targetQuery.bisac ? { bisac: targetQuery.bisac } : {}),
      ...(targetQuery.dei ? { dei: targetQuery.dei } : {}),
    };
    const matching = await fetchMetricCropBooksByTarget(
      targetQuery.metricType,
      splitCodes(targetQuery.libraryCode),
      splitCodes(targetQuery.collectionCode),
      (params) => fetchResultsByTarget(serverlessUrl, { ...params, ...categoryFilters }),
      (barcodes) => fetchResultsByBarcodes(serverlessUrl, barcodes, true),
    );
    return prepareBooksForCropSave(serverlessUrl, matching, {
      includeCheckoutHistory: fetchCheckoutHistory,
    });
  }

  const { fetchMode, fetchCheckoutHistory } = cultivation;
  let matching: Book[];

  if (fetchMode === "aggregated") {
    const items =
      cultivation.kind === "weeding-any"
        ? (await fetchWeedingAnyResults(serverlessUrl, cultivation.anyQuery)).items
        : await fetchResultsAggregated(serverlessUrl, cultivation.query);
    matching = withClientFilters(items, cultivation);
  } else {
    const { items, isLimited } =
      cultivation.kind === "weeding-any"
        ? await fetchWeedingAnyResults(serverlessUrl, cultivation.anyQuery)
        : await fetchResultsLite(serverlessUrl, cultivation.query);
    if (isLimited) {
      throw new Error(
        "The criteria match more items than can be refreshed at once. Narrow the criteria in Cultivate and save a new crop.",
      );
    }
    const preview = withClientFilters(items, cultivation);
    const barcodes = Array.from(
      new Set(
        preview
          .map((item) => item.humeLibraryData?.item_barcode?.trim())
          .filter((barcode): barcode is string => Boolean(barcode)),
      ),
    );

    // The lite endpoint omits fields required for a crop, so hydrate by barcode.
    // Anything the hydration call doesn't return falls back to the lite row
    // so a partial response can't make still-matching books look removed.
    const hydrated = barcodes.length
      ? await fetchResultsByBarcodes(serverlessUrl, barcodes, true)
      : [];
    const hydratedByBarcode = new Map<string, Book>();
    for (const book of hydrated) {
      const key = normalizeBarcode(book.humeLibraryData?.item_barcode);
      if (key) hydratedByBarcode.set(key, book);
    }
    matching = preview.map(
      (item) =>
        hydratedByBarcode.get(
          normalizeBarcode(item.humeLibraryData?.item_barcode) ?? "",
        ) ?? item,
    );
  }

  if (matching.length > MAX_BOOKS_PER_CROP) {
    throw new Error(
      `The criteria now match ${matching.length} items; a crop can hold at most ${MAX_BOOKS_PER_CROP}.`,
    );
  }

  return prepareBooksForCropSave(serverlessUrl, matching, {
    includeCheckoutHistory: fetchCheckoutHistory,
  });
};

/** Thrown when the criteria now match nothing but the crop still has books. */
export class EmptyRefreshError extends Error {
  readonly existingCount: number;
  constructor(existingCount: number) {
    super(
      `The criteria no longer match any items. Refreshing would remove all ${existingCount} books from this crop.`,
    );
    this.name = "EmptyRefreshError";
    Object.setPrototypeOf(this, EmptyRefreshError.prototype);
    this.existingCount = existingCount;
  }
}

/**
 * Fetches the current matches for a cultivation and merges them into the
 * crop's books. Pure with respect to storage — the caller persists the result.
 */
export const runCultivationRefresh = async (
  serverlessUrl: string,
  cultivation: CropCultivation,
  getExistingBooks: () => Book[] | Promise<Book[]>,
  options: { allowEmpty?: boolean; preserveUserEdits?: boolean } = {},
): Promise<RefreshMergeResult & { cultivation: CropCultivation }> => {
  const fresh = await fetchCultivationBooks(serverlessUrl, cultivation);

  // Read the crop's books only after the (slow) fetch so edits made meanwhile are kept.
  const existingBooks = await getExistingBooks();
  const existingLive = existingBooks.filter((b) => !b.deleted).length;
  if (fresh.length === 0 && existingLive > 0 && !options.allowEmpty) {
    throw new EmptyRefreshError(existingLive);
  }

  const now = new Date().toISOString();
  const { books, result } = mergeRefreshedBooks(existingBooks, fresh, now, {
    keyByTitle: usesTitleKeys(cultivation),
    preserveUserEdits: options.preserveUserEdits,
  });

  return {
    books,
    result,
    cultivation: {
      ...cultivation,
      lastRefreshedAt: now,
      lastRefreshResult: result,
    },
  };
};

export interface RefreshMergeResult {
  books: Book[];
  result: CropRefreshResult;
}

const libraryFieldsChanged = (existing: Book, fresh: Book): boolean =>
  JSON.stringify(existing.humeLibraryData ?? null) !==
  JSON.stringify(fresh.humeLibraryData ?? null);

const healthReasonsDiffer = (existing: Book, fresh: Book): boolean =>
  JSON.stringify(existing.healthReasons ?? null) !==
  JSON.stringify(fresh.healthReasons?.length ? fresh.healthReasons : null);

/** True when any user-editable field differs from what a freshly fetched book holds. */
const userEditsDiffer = (existing: Book, fresh: Book): boolean =>
  (existing.status ?? "") !== (fresh.status ?? "") ||
  (existing.notes ?? "") !== (fresh.notes ?? "") ||
  Boolean(existing.includeProcessing) !== Boolean(fresh.includeProcessing);

/**
 * Merges freshly fetched books into a crop's existing books.
 *
 * preserveUserEdits = true (default):
 *  - Books in both: user data (status, notes, selection, covers, metadata) is
 *    kept; library data is refreshed. Only marked dirty when library data changed
 *    (loan state is session-only and never dirties a book).
 *  - Books the user already deleted stay deleted and are not re-added.
 *
 * preserveUserEdits = false (reset):
 *  - Books in both: status, notes and selection are reset to the freshly fetched
 *    values; covers, ISBNs, metadata and checkout history are kept.
 *  - Books the user deleted that still match are restored.
 *
 * In both modes:
 *  - New books: added.
 *  - Live books no longer matching: soft-deleted so the removal syncs.
 *  - Books that can't be identified (no barcode or title) are left untouched.
 */
export const mergeRefreshedBooks = (
  existing: Book[],
  fresh: Book[],
  now: string,
  options: { keyByTitle?: boolean; preserveUserEdits?: boolean } = {},
): RefreshMergeResult => {
  const keyByTitle = options.keyByTitle ?? false;
  const preserveUserEdits = options.preserveUserEdits ?? true;
  const freshByKey = new Map<string, Book>();
  for (const book of fresh) {
    const key = getBookKey(book, keyByTitle);
    if (key && !freshByKey.has(key)) freshByKey.set(key, book);
  }

  // A deleted book is only restored when no live book already holds its key.
  const liveKeys = new Set<string>();
  for (const book of existing) {
    const key = getBookKey(book, keyByTitle);
    if (key && !book.deleted) liveKeys.add(key);
  }

  const seenKeys = new Set<string>();
  let kept = 0;
  let removed = 0;
  let restored = 0;
  let reset = 0;

  const merged = existing.map((book): Book => {
    const key = getBookKey(book, keyByTitle);
    if (!key) return book;

    const match = freshByKey.get(key);

    if (book.deleted) {
      const canRestore =
        !preserveUserEdits &&
        !!match &&
        !liveKeys.has(key) &&
        !seenKeys.has(key);
      seenKeys.add(key);
      if (!canRestore) return book;

      restored++;
      return {
        ...book,
        humeLibraryData: match.humeLibraryData ?? book.humeLibraryData,
        isOnLoan: match.isOnLoan,
        status: match.status,
        notes: match.notes,
        includeProcessing: match.includeProcessing,
        deleted: false,
        isDirty: true,
        isSynced: false,
        lastEdited: now,
      };
    }

    seenKeys.add(key);

    if (!match) {
      removed++;
      return {
        ...book,
        deleted: true,
        isDirty: true,
        isSynced: false,
        lastEdited: now,
      };
    }

    kept++;
    const refreshed: Book = {
      ...book,
      humeLibraryData: match.humeLibraryData ?? book.humeLibraryData,
      isOnLoan: match.isOnLoan,
      ...(match.checkoutHistory ? { checkoutHistory: match.checkoutHistory } : {}),
      ...(match.titlePresence ? { titlePresence: match.titlePresence } : {}),
    };

    // Health stamps are derived by the server, so they follow the fresh result in both modes.
    const healthChanged = healthReasonsDiffer(book, match);
    if (match.healthReasons?.length) {
      refreshed.healthReasons = match.healthReasons;
    } else {
      delete refreshed.healthReasons;
    }

    const editsCleared = !preserveUserEdits && userEditsDiffer(book, match);
    if (editsCleared) {
      reset++;
      refreshed.status = match.status;
      refreshed.notes = match.notes;
      refreshed.includeProcessing = match.includeProcessing;
    }

    return editsCleared || healthChanged || libraryFieldsChanged(book, match)
      ? { ...refreshed, isDirty: true, isSynced: false, lastEdited: now }
      : refreshed;
  });

  const additions: Book[] = [];
  freshByKey.forEach((book, key) => {
    if (seenKeys.has(key)) return;
    additions.push({
      ...book,
      deleted: false,
      isDirty: true,
      isSynced: false,
      lastEdited: now,
    });
  });

  const books = [...merged, ...additions];
  return {
    books,
    result: {
      added: additions.length,
      removed,
      kept,
      total: books.filter((b) => !b.deleted).length,
      ...(restored > 0 ? { restored } : {}),
      ...(reset > 0 ? { reset } : {}),
    },
  };
};

/**
 * Summarises how many books a refresh added or removed, e.g. "2 books added, 1 book removed".
 * Returns null when the crop's book count did not change.
 */
export const describeRefreshChange = (result: CropRefreshResult): string | null => {
  const plural = (n: number) => `${n} book${n === 1 ? "" : "s"}`;
  const added = result.added + (result.restored ?? 0);
  const parts = [
    added > 0 ? `${plural(added)} added` : "",
    result.removed > 0 ? `${plural(result.removed)} removed` : "",
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
};
