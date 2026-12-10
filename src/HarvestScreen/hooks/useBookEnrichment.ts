/**
 * useBookEnrichment
 *
 * Screen-level hook that performs ISBN and cover-URL enrichment for books
 * that were created without this information (e.g. straight from a weed/find query).
 *
 * Design goals:
 *  - Run at the screen level (not per-component) so there is exactly one
 *    enrichment pipeline per crop session.
 *  - Never spread a stale-closure book object as update payload.  All updates
 *    target books by _uniqueId so the reducer always merges onto live state.
 *  - Route transient loading flags through handleBookSessionUpdate (skipDirty)
 *    so they never mark books dirty or trigger spurious autosave cycles.
 *  - Route final results (ISBN, CoverURL, attempt flags) through
 *    handleBookPersistUpdate (dirty = true) so they are flushed to SQLite and
 *    do not need to be re-fetched on future sessions.
 *  - Persist "lookup attempted" flags even on failure, so permanently-failing
 *    books are skipped on every subsequent session.
 *  - Guard against concurrent duplicate processing with a processingIds Set ref.
 */

import { useRef, useCallback } from "react";
import { Book } from "../../types/types";
import { lookupIsbn } from "../../api/isbnLookup";

interface UseBookEnrichmentOptions {
  localBooks: Book[];
  serverlessUrl: string;
  /** Update session-only fields without marking book dirty (skipDirty: true). */
  handleBookSessionUpdate: (uniqueId: string, updates: Partial<Book>) => void;
  /** Update persistent fields and mark book dirty so autosave persists them. */
  handleBookPersistUpdate: (uniqueId: string, updates: Partial<Book>) => void;
}

export interface UseBookEnrichmentResult {
  /**
   * Run enrichment for all books in localBooks that are still pending.
   * Path A: barcode → ISBN lookup (async, server call).
   * Path B: ISBN already present → assign Syndetics URL immediately.
   * Safe to call multiple times; already-processing books are skipped.
   */
  triggerEnrichment: () => void;
}

export function useBookEnrichment({
  localBooks,
  serverlessUrl,
  handleBookSessionUpdate,
  handleBookPersistUpdate,
}: UseBookEnrichmentOptions): UseBookEnrichmentResult {
  /** Books currently being enriched — prevents duplicate concurrent work. */
  const processingIds = useRef(new Set<string>());

  // ── Helpers ────────────────────────────────────────────────────────────────

  const cleanIsbn = useCallback((isbn: string): string => {
    if (!isbn) return "";
    let cleaned = isbn
      .replace(/\s*\(.*?\).*$/i, "")
      .replace(/\s*-\s*paperback.*$/i, "")
      .replace(/\s*-\s*hardcover.*$/i, "")
      .replace(/\s*paperback.*$/i, "")
      .replace(/\s*hardcover.*$/i, "")
      .replace(/\s*\[.*?\].*$/i, "")
      .trim();
    cleaned = cleaned.replace(/[^0-9X-]/gi, "");
    cleaned = cleaned.replace(/-/g, "");
    return cleaned;
  }, []);

  // ── Per-book enrichment pipeline ───────────────────────────────────────────

  /**
   * Shared Syndetics cover-lookup loop used by both enrichBook and
   * enrichBookCoverOnly.  Tries each ISBN in order and persists the first
   * cover found.  Always persists coverLookupAttempted on exit.
   */
  const fetchAndPersistCover = useCallback(
    (uniqueId: string, isbns: string[]): void => {
      if (isbns.length === 0) {
        handleBookPersistUpdate(uniqueId, { coverLookupAttempted: true });
        return;
      }

      // Construct the Syndetics URL immediately from the first ISBN —
      // no network check needed. The Image component will silently show
      // nothing if Syndetics returns a 1×1 placeholder or 404.
      const coverUrl = `https://syndetics.com/index.aspx?isbn=${isbns[0]}/LC.GIF`;

      handleBookPersistUpdate(uniqueId, {
        CoverURL: coverUrl,
        dataSource: "syndetics",
        coverLookupAttempted: true,
      });
    },
    [handleBookPersistUpdate],
  );

  /**
   * Cover-only enrichment for books that already have openLibraryData.Item_isbn
   * (e.g. pre-populated from the resultsnew endpoint) but no CoverURL yet.
   * Skips the ISBN lookup step entirely.
   */
  const enrichBookCoverOnly = useCallback(
    async (book: Book): Promise<void> => {
      const uniqueId = book._uniqueId;
      const isbn = book.openLibraryData?.Item_isbn;
      if (!uniqueId || !isbn) return;

      processingIds.current.add(uniqueId);
      try {
        // Clean the ISBN the same way enrichBook does
        const cleanedIsbn = cleanIsbn(isbn);
        const isbns = cleanedIsbn.length > 0 ? [cleanedIsbn] : [isbn];
        await fetchAndPersistCover(uniqueId, isbns);
      } finally {
        processingIds.current.delete(uniqueId);
      }
    },
    [cleanIsbn, fetchAndPersistCover],
  );

  /**
   * Enrich a single book:
   *   1. Lookup ISBN(s) from barcode
   *   2. Lookup Syndetics cover for the best available ISBN
   *
   * All updates target `uniqueId` — never the stale book closure — so the
   * reducer merges onto whatever the book's live state is at that moment.
   */
  const enrichBook = useCallback(
    async (book: Book): Promise<void> => {
      const uniqueId = book._uniqueId;
      const barcode = book.humeLibraryData?.item_barcode;

      if (!uniqueId || !barcode) return;
      // No processingIds guard here — deduplication is handled in the useEffect
      // before the setTimeout, so by the time enrichBook runs the ID is already
      // in the set and the effect won't queue it again.

      // processingIds was already set in the effect, but re-add defensively
      // in case enrichBook is ever called directly.
      processingIds.current.add(uniqueId);

      // Mark as loading + attempted immediately (session-only — won't dirty the book)
      handleBookSessionUpdate(uniqueId, {
        isLoadingIsbn: true,
        isbnLookupAttempted: true,
      });

      try {
        const result = await lookupIsbn(serverlessUrl, barcode);

        if (result?.success && result.isbns?.length > 0) {
          // Collect and deduplicate cleaned ISBNs
          const availableIsbns = [
            ...new Set(
              result.isbns
                .map((entry) => cleanIsbn(entry.isbn))
                .filter((isbn) => isbn.length > 0),
            ),
          ];

          if (availableIsbns.length > 0) {
            // Persist the primary ISBN.
            // We only set Item_isbn here; any other openLibraryData fields
            // (populated later by metadata lookup) are left untouched because
            // the partial update merges at the Book level, not deep inside
            // openLibraryData. At this stage openLibraryData is typically
            // undefined (new crop), so the spread is safe.
            handleBookPersistUpdate(uniqueId, {
              openLibraryData: {
                ...(book.openLibraryData ?? {}),
                Item_isbn: availableIsbns[0],
              },
              isLoadingIsbn: false,
              isbnLookupAttempted: true,
            });

            // ── Cover lookup (shared helper) ───────────────────────────────
            await fetchAndPersistCover(uniqueId, availableIsbns);
          } else {
            // ISBNs returned but all were invalid after cleaning
            handleBookPersistUpdate(uniqueId, {
              isLoadingIsbn: false,
              isbnLookupAttempted: true,
            });
          }
        } else {
          // API returned no results — persist attempt so we don't retry
          handleBookPersistUpdate(uniqueId, {
            isLoadingIsbn: false,
            isbnLookupAttempted: true,
          });
        }
      } catch {
        // Network or server error — persist attempt flag
        handleBookPersistUpdate(uniqueId, {
          isLoadingIsbn: false,
          isbnLookupAttempted: true,
        });
      } finally {
        processingIds.current.delete(uniqueId);
      }
    },
    [
      serverlessUrl,
      handleBookSessionUpdate,
      handleBookPersistUpdate,
      cleanIsbn,
      fetchAndPersistCover,
    ],
  );

  // ── Manual trigger ────────────────────────────────────────────────────────

  /**
   * Process all books in localBooks that are still pending enrichment.
   * Called explicitly by the user rather than firing automatically on mount.
   *
   * Path A (no ISBN): barcode → server lookup → persist ISBN, then Syndetics URL.
   * Path B (ISBN present, no cover): assign Syndetics URL immediately (synchronous).
   *
   * Calling this multiple times is safe — already-processing books are skipped
   * via processingIds. Books that have already been enriched (isbnLookupAttempted
   * or coverLookupAttempted set) are also skipped.
   */
  const triggerEnrichment = useCallback(() => {
    // Path B first: synchronous, zero network cost — covers appear immediately.
    const booksNeedingCoverOnly = localBooks.filter(
      (book) =>
        book._uniqueId &&
        book.openLibraryData?.Item_isbn &&
        !book.CoverURL &&
        !book.coverLookupAttempted &&
        !book.isLoadingCover &&
        !processingIds.current.has(book._uniqueId),
    );

    for (const book of booksNeedingCoverOnly) {
      processingIds.current.add(book._uniqueId!);
      enrichBookCoverOnly(book);
    }

    // Path A: async ISBN lookups — stagger to avoid server request storms.
    const booksNeedingFullEnrichment = localBooks.filter(
      (book) =>
        book._uniqueId &&
        book.humeLibraryData?.item_barcode &&
        !book.openLibraryData?.Item_isbn &&
        !book.isbnLookupAttempted &&
        !book.isLoadingIsbn &&
        !processingIds.current.has(book._uniqueId),
    );

    for (const book of booksNeedingFullEnrichment) {
      processingIds.current.add(book._uniqueId!);
      const delay = Math.random() * 1000;
      setTimeout(() => enrichBook(book), delay);
    }
  }, [localBooks, enrichBook, enrichBookCoverOnly]);

  return { triggerEnrichment };
}
