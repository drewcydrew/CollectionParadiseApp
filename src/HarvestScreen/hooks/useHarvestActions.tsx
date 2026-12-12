import { useCallback, useEffect, useMemo } from "react";
import { Alert } from "react-native";
import { Book } from "../../types/types";
import type { LibraryAvailability } from "./useBookAvailabilityLookup";
import { HarvestState } from "./useHarvestState";
import { lookupIsbn, lookupCoverFromSyndetics } from "../../api/isbnLookup";
import { fetchIsbnMetadata } from "../../api/isbnMetadata";
import {
  fetchCheckoutHistoryByBarcodes,
  fetchCheckoutHistoryByTitlesBatch,
  fetchCheckoutHistoryByAuthorsBatch,
} from "../../api/results";
import { useCrop } from "../../context/crop/CropContext";
import { useSettings } from "../../context/EndpointSettings"; // ADD: Import useSettings
import { useGarden } from "../../context/garden/GardenContext";
import { CropIndexEntry } from "../../context/garden/GardenTypes";
import {
  BATCH_LOOKUP_CONCURRENCY,
  createPatchBuffer,
  createThrottle,
  runWithConcurrency,
} from "../../utils/concurrency";

/** How often batch lookups apply their buffered book updates / progress. */
const BATCH_FLUSH_MS = 250;
const PROGRESS_THROTTLE_MS = 150;

// Add type interfaces for progress states
interface CoverProgress {
  isActive: boolean;
  totalBooks: number;
  processedCount: number;
  isbnFoundCount: number;
  isbnFailedCount: number;
  coverFoundCount: number;
  coverFailedCount: number;
  rateLimitedCount: number;
  lastMessage: string;
}

interface MetadataProgress {
  isActive: boolean;
  totalBooks: number;
  processedCount: number;
  isbnFoundCount: number;
  isbnFailedCount: number;
  metadataFoundCount: number;
  metadataFailedCount: number;
  rateLimitedCount: number;
  lastMessage: string;
}

export interface HarvestActions {
  handleCheckboxChange: (targetBook: Book, checked: boolean) => void;
  handleSelectVisible: () => void;
  handleDeselectVisible: () => void;
  handleSelectAll: () => void;
  handleDeselectAll: () => void;
  handleDeleteSelected: () => void;
  handleDeleteDuplicates: () => void; // NEW: Add delete duplicates handler
  handleRemoveFound: () => void; // NEW: Remove found books
  handleRemoveMissing: () => void; // NEW: Remove missing books
  handleBookUpdate: (updatedBook: Book, bookIndex: number) => void;
  handleBookDeleteFromEditor: (bookIndex: number) => void;
  /**
   * Update session-only (transient) fields on a book without marking it dirty.
   * Use this for loading-state flags (isLoadingIsbn, isLoadingCover, etc.) so
   * they do NOT trigger autosave or persist to SQLite.
   */
  handleBookSessionUpdate: (uniqueId: string, updates: Partial<Book>) => void;
  /**
   * Update fields that must be persisted (e.g. CoverURL, openLibraryData,
   * attempt flags). Marks the book as dirty so autosave will write it to SQLite.
   */
  handleBookPersistUpdate: (uniqueId: string, updates: Partial<Book>) => void;
  handleGetCovers: () => Promise<void>;
  handleGetMetadata: () => Promise<void>;
  handleGetCheckoutHistory: () => Promise<void>;
  handleGetTitleCheckoutHistory: () => Promise<void>;
  handleGetAuthorCheckoutHistory: () => Promise<void>;
  handleGetIsbns: () => Promise<void>;
  handleCalculateOnlyCopyStatus: () => Promise<void>; // NEW: Calculate and persist isOnlyCopy for all books
  handleSaveChanges: (options?: {
    cropName?: string;
    cropType?: string;
    cropNotes?: string;
    cropMetadataChanged?: boolean;
    hasBookChanges?: boolean;
    cropImage?: string | null; // Add cropImage to preserve it during saves
  }) => Promise<void>;
  handleAddBooks: () => void;
  handleAddBooksFromModal: (books: Book | Book[]) => void;
  handleAddBooksModalClose: () => void;
  handleInputIsbns: () => void;
  handleBarcodeSearchResults: (book?: Book | Book[]) => void;
  handleBarcodeSearchModalClose: () => void;
  handleScanBarcodes: () => void;
}

// Add date formatting utility function (same as in API files)
const formatDateField = (
  dateString: string | null | undefined,
): string | undefined => {
  if (!dateString) return undefined;

  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return undefined;

    // Format as YYYY-MM-DD
    return date.toISOString().split("T")[0];
  } catch (error) {
    console.warn("Invalid date format:", dateString);
    return undefined;
  }
};

// Enhanced book processing function with date formatting
const processBookWithDateFormatting = (book: Book): Book => {
  // Format date fields in humeLibraryData if they exist
  if (book.humeLibraryData) {
    return {
      ...book,
      humeLibraryData: {
        ...book.humeLibraryData,
        item_last_activity_date: formatDateField(
          book.humeLibraryData.item_last_activity_date,
        ),
        item_created_date: formatDateField(
          book.humeLibraryData.item_created_date,
        ),
      },
    };
  }

  return book;
};

export const useHarvestActions = (
  state: HarvestState,
  filteredBooks: Book[],
  crop?: any,
  navigation?: any,
): HarvestActions => {
  const {
    localBooks,
    updateCropMeta,
    updateCropImage,
    updateBookByUniqueId,
    bulkUpdateBooks,
    setSelectionForBooks,
    markBooksDeleted,
    addBooks,
  } = useCrop();
  const { serverlessUrl } = useSettings();
  const { upsertCropEntry } = useGarden();

  /**
   * Build a CropIndexEntry from the current crop.
   * Pass bookCountOverride when the active book count has just changed
   * (e.g. after a deletion batch). Without it, localBooks is consulted.
   */
  const buildCropIndexEntry = useCallback(
    (bookCountOverride?: number): CropIndexEntry | null => {
      if (!crop) return null;
      return {
        id: crop.id,
        name: crop.name,
        notes: crop.notes,
        type: crop.type ?? "Display",
        bookCount:
          bookCountOverride ?? localBooks.filter((b) => !b.deleted).length,
        dateCreated: crop.dateCreated,
        lastEdited: new Date().toISOString(),
        lastSyncedAt: crop.lastSyncedAt,
        isDeleted: false,
        isLocalOnly: crop.isLocalOnly ?? true,
        isDirty: true,
        localImageUri: crop.localImageUri,
        remoteImageUrl: crop.remoteImageUrl,
        imageNeedsUpload: crop.imageNeedsUpload,
        searchParams: crop.searchParams,
      };
    },
    [crop, localBooks],
  );

  /**
   * Helper function to mark a book as manually edited by the user.
   * This sets both lastEdited timestamp and isDirty flag, which triggers database sync.
   *
   * ONLY use this for actual user-initiated changes to:
   * - includeProcessing (checkbox selection)
   * - status (Found/Missing/Unknown)
   * - notes (user comments)
   * - deleted (user deletions)
   *
   * DO NOT use for computed properties like:
   * - isOnlyCopy (calculated from API)
   * - isLoadingIsbn/isLoadingCover/isLoadingMetadata (loading states)
   * - isOnLoan (fetched from API)
   *
   * These computed properties can be recalculated each session without syncing.
   */
  const markBookAsManuallyEdited = (
    book: Book,
    updates: Partial<Book>,
  ): Book => {
    return {
      ...book,
      ...updates,
      lastEdited: new Date().toISOString(),
      isDirty: true,
    };
  };

  const handleCheckboxChange = useCallback(
    (targetBook: Book, checked: boolean) => {
      if (targetBook._uniqueId) {
        setSelectionForBooks([targetBook._uniqueId], checked);
      }
    },
    [setSelectionForBooks],
  );

  const handleSelectVisible = useCallback(() => {
    const ids = filteredBooks
      .map((b) => b._uniqueId)
      .filter(Boolean) as string[];
    if (ids.length > 0) {
      setSelectionForBooks(ids, true);
    }
  }, [filteredBooks, setSelectionForBooks]);

  const handleDeselectVisible = useCallback(() => {
    const ids = filteredBooks
      .map((b) => b._uniqueId)
      .filter(Boolean) as string[];
    if (ids.length > 0) {
      setSelectionForBooks(ids, false);
    }
  }, [filteredBooks, setSelectionForBooks]);

  const handleSelectAll = useCallback(() => {
    setSelectionForBooks(null, true);
  }, [setSelectionForBooks]);

  const handleDeselectAll = useCallback(() => {
    setSelectionForBooks(null, false);
  }, [setSelectionForBooks]);

  const handleDeleteSelected = useCallback(() => {
    // Pre-compute books to delete (selection snapshot at the moment the user presses "Delete")
    const toDelete = localBooks.filter(
      (book) =>
        !book.deleted &&
        book.includeProcessing === true &&
        book.status !== "Found" &&
        book.status !== "Missing",
    );

    if (toDelete.length === 0) {
      state.setConfirmationModalData({
        title: "No Selection",
        message:
          "Please select some books to delete first.\n\nNote: Books marked as 'Found' or 'Missing' must be removed using their respective buttons.",
        confirmText: "OK",
        confirmStyle: "default",
        onConfirm: () => {
          state.setConfirmationModalVisible(false);
        },
      });
      state.setConfirmationModalVisible(true);
      return;
    }

    const toDeleteIds = toDelete
      .map((b) => b._uniqueId)
      .filter(Boolean) as string[];
    const currentActiveCount = localBooks.filter((b) => !b.deleted).length;

    state.setConfirmationModalData({
      title: "Delete Selected Books",
      message: `Are you sure you want to delete ${
        toDelete.length
      } selected book${
        toDelete.length !== 1 ? "s" : ""
      }?\n\nThis action cannot be undone.`,
      confirmText: "Delete",
      cancelText: "Cancel",
      confirmStyle: "destructive",
      onConfirm: () => {
        markBooksDeleted(toDeleteIds);
        state.chartDataCache.current = { books: null, chartSections: null };
        const entry = buildCropIndexEntry(
          Math.max(0, currentActiveCount - toDeleteIds.length),
        );
        if (entry) upsertCropEntry(entry);
      },
    });
    state.setConfirmationModalVisible(true);
  }, [state, crop, markBooksDeleted, buildCropIndexEntry, upsertCropEntry]);

  const handleRemoveFound = useCallback(() => {
    const toDelete = localBooks.filter(
      (book) => !book.deleted && book.status === "Found",
    );
    if (toDelete.length === 0) {
      state.setConfirmationModalData({
        title: "No Found Books",
        message: "There are no books marked as 'Found' to remove.",
        confirmText: "OK",
        confirmStyle: "default",
        onConfirm: () => {
          state.setConfirmationModalVisible(false);
        },
      });
      state.setConfirmationModalVisible(true);
      return;
    }
    const toDeleteIds = toDelete
      .map((b) => b._uniqueId)
      .filter(Boolean) as string[];
    const currentActiveCount = localBooks.filter((b) => !b.deleted).length;
    state.setConfirmationModalData({
      title: "Remove Found Books",
      message: `Are you sure you want to remove ${toDelete.length} book${
        toDelete.length !== 1 ? "s" : ""
      } marked as 'Found'?\n\nThis action cannot be undone.`,
      confirmText: "Remove",
      cancelText: "Cancel",
      confirmStyle: "destructive",
      onConfirm: () => {
        markBooksDeleted(toDeleteIds);
        state.chartDataCache.current = { books: null, chartSections: null };
        const entry = buildCropIndexEntry(
          Math.max(0, currentActiveCount - toDeleteIds.length),
        );
        if (entry) upsertCropEntry(entry);
      },
    });
    state.setConfirmationModalVisible(true);
  }, [state, crop, markBooksDeleted, buildCropIndexEntry, upsertCropEntry]);

  const handleRemoveMissing = useCallback(() => {
    const toDelete = localBooks.filter(
      (book) => !book.deleted && book.status === "Missing",
    );
    if (toDelete.length === 0) {
      state.setConfirmationModalData({
        title: "No Missing Books",
        message: "There are no books marked as 'Missing' to remove.",
        confirmText: "OK",
        confirmStyle: "default",
        onConfirm: () => {
          state.setConfirmationModalVisible(false);
        },
      });
      state.setConfirmationModalVisible(true);
      return;
    }
    const toDeleteIds = toDelete
      .map((b) => b._uniqueId)
      .filter(Boolean) as string[];
    const currentActiveCount = localBooks.filter((b) => !b.deleted).length;
    state.setConfirmationModalData({
      title: "Remove Missing Books",
      message: `Are you sure you want to remove ${toDelete.length} book${
        toDelete.length !== 1 ? "s" : ""
      } marked as 'Missing'?\n\nThis action cannot be undone.`,
      confirmText: "Remove",
      cancelText: "Cancel",
      confirmStyle: "destructive",
      onConfirm: () => {
        markBooksDeleted(toDeleteIds);
        state.chartDataCache.current = { books: null, chartSections: null };
        const entry = buildCropIndexEntry(
          Math.max(0, currentActiveCount - toDeleteIds.length),
        );
        if (entry) upsertCropEntry(entry);
      },
    });
    state.setConfirmationModalVisible(true);
  }, [state, crop, markBooksDeleted, buildCropIndexEntry, upsertCropEntry]);

  const handleBookUpdate = useCallback(
    (updatedBook: Book, _bookIndex: number) => {
      if (!updatedBook._uniqueId) return;
      // The reducer merges updates onto the CURRENT live state of the matching book,
      // so there is no stale-closure risk. Pass the full updatedBook; the reducer
      // stamps isDirty + lastEdited automatically.
      updateBookByUniqueId(updatedBook._uniqueId, updatedBook);
      state.chartDataCache.current = { books: null, chartSections: null };
    },
    [updateBookByUniqueId, state.chartDataCache],
  );

  /**
   * Update session-only (transient) fields without marking the book dirty.
   * Never calls this for data that must survive a reload (CoverURL, ISBN, etc.).
   */
  const handleBookSessionUpdate = useCallback(
    (uniqueId: string, updates: Partial<Book>) => {
      if (!uniqueId) return;
      updateBookByUniqueId(uniqueId, updates, { skipDirty: true });
    },
    [updateBookByUniqueId],
  );

  /**
   * Update persistent fields on a book by its _uniqueId.
   * Marks the book dirty so the autosave cycle will flush it to SQLite.
   */
  const handleBookPersistUpdate = useCallback(
    (uniqueId: string, updates: Partial<Book>) => {
      if (!uniqueId) return;
      updateBookByUniqueId(uniqueId, updates);
      state.chartDataCache.current = { books: null, chartSections: null };
    },
    [updateBookByUniqueId, state.chartDataCache],
  );

  const handleBookDeleteFromEditor = useCallback(
    (bookIndex: number) => {
      const book = localBooks[bookIndex];
      if (!book) return;
      const uniqueId = book._uniqueId;
      const wasActive = !book.deleted;
      const currentActiveCount = localBooks.filter((b) => !b.deleted).length;

      if (uniqueId) {
        markBooksDeleted([uniqueId]);
      } else {
        // Fallback: use index-based removal (legacy)
        // removeBook(bookIndex); — kept as fallback but _uniqueId should always exist
      }
      state.chartDataCache.current = { books: null, chartSections: null };
      const entry = buildCropIndexEntry(
        Math.max(0, currentActiveCount - (wasActive ? 1 : 0)),
      );
      if (entry) upsertCropEntry(entry);
    },
    [state, crop, markBooksDeleted, buildCropIndexEntry, upsertCropEntry],
  );

  // Helper function for cleaning ISBN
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

  const handleGetCovers = useCallback(async () => {
    const selectedBooks = localBooks.filter(
      (book) => book.includeProcessing === true,
    );
    if (selectedBooks.length === 0) {
      Alert.alert("No Selection", "Please select some books first.");
      return;
    }

    const booksToProcess = selectedBooks;
    const booksAlreadyHaveCovers = selectedBooks.filter(
      (book) => book.CoverURL,
    );

    state.setIsLoadingCovers(true);

    // Initialize progress tracking
    const initialProgress = {
      isActive: true,
      totalBooks: booksToProcess.length,
      processedCount: 0,
      isbnFoundCount: 0,
      isbnFailedCount: 0,
      coverFoundCount: 0,
      coverFailedCount: 0,
      rateLimitedCount: 0,
      lastMessage: "Starting cover lookup...",
    };
    state.setCoverProgress(initialProgress);

    // Book results are buffered and applied in batches, and progress updates
    // are throttled: one reducer dispatch per book re-rendered the whole list
    // for every book in the selection.
    const bookPatches = createPatchBuffer<Partial<Book>>(
      bulkUpdateBooks,
      BATCH_FLUSH_MS,
    );
    const progressThrottle = createThrottle(PROGRESS_THROTTLE_MS);

    try {
      let isbnFoundCount = 0;
      let isbnFailedCount = 0;
      let coverFoundCount = 0;
      let coverFailedCount = 0;
      let rateLimitedCount = 0;
      let processedCount = 0;
      let coverReplacedCount = 0;

      // Function to update progress in real-time (throttled)
      const updateProgress = (message: string) => {
        progressThrottle.run(() =>
          state.setCoverProgress((prev: CoverProgress | null) =>
            prev
              ? {
                  ...prev,
                  processedCount,
                  isbnFoundCount,
                  isbnFailedCount,
                  coverFoundCount,
                  coverFailedCount,
                  rateLimitedCount,
                  lastMessage: message,
                }
              : null,
          ),
        );
      };

      // Queue an update for a single book (applied in the next batch)
      const updateBookRealTime = (
        bookToUpdate: Book,
        updates: Partial<Book>,
      ) => {
        if (bookToUpdate._uniqueId) {
          bookPatches.queue(bookToUpdate._uniqueId, updates);
        }
      };

      // Look up covers with a bounded number of requests in flight
      const allProcessingPromises = runWithConcurrency(
        booksToProcess,
        BATCH_LOOKUP_CONCURRENCY,
        async (book) => {
          try {
            const currentProcessed = ++processedCount;
            const hadExistingCover = !!book.CoverURL;
            updateProgress(
              `Processing book ${currentProcessed}/${booksToProcess.length}${
                hadExistingCover ? " (re-checking existing cover)" : ""
              }...`,
            );

            // First, get all available ISBNs
            let availableIsbns: string[] = [];

            // Start with existing ISBN if available
            if (book.openLibraryData?.Item_isbn) {
              availableIsbns.push(book.openLibraryData.Item_isbn);
            }

            // Fetch additional ISBNs if we have a barcode
            if (book.humeLibraryData?.item_barcode) {
              try {
                updateProgress(
                  `Looking up ISBNs for book ${currentProcessed}/${booksToProcess.length}...`,
                );
                const result = await lookupIsbn(
                  serverlessUrl, // ADD: Pass serverlessUrl as first parameter
                  book.humeLibraryData.item_barcode,
                );

                if (result?.success && result.isbns?.length > 0) {
                  // Extract all ISBNs and clean them
                  const fetchedIsbns = result.isbns
                    .map((entry) => cleanIsbn(entry.isbn))
                    .filter((isbn) => isbn && isbn.length > 0);

                  // Combine with existing ISBN and remove duplicates
                  const allIsbns = [
                    ...new Set([...availableIsbns, ...fetchedIsbns]),
                  ];
                  availableIsbns = allIsbns;
                }
              } catch (error) {
                if (
                  error instanceof Error &&
                  (error.message.includes("rate") ||
                    error.message.includes("429"))
                ) {
                  rateLimitedCount++;
                  updateProgress(`Rate limited on book ${currentProcessed}...`);
                  return {
                    book,
                    success: false,
                    reason: "rate_limited",
                    hadExistingCover,
                  };
                }
              }
            }

            // If no ISBNs available, fail early
            if (availableIsbns.length === 0) {
              isbnFailedCount++;
              updateProgress(
                `No ISBNs available for book ${currentProcessed}...`,
              );
              return {
                book,
                success: false,
                reason: "no_isbn",
                hadExistingCover,
              };
            }

            isbnFoundCount++;

            // Try each ISBN until we find a valid cover
            let foundValidCover = false;
            let coverUrl: string | undefined;
            let successfulIsbn: string | undefined;

            for (let i = 0; i < availableIsbns.length && !foundValidCover; i++) {
              const isbn = availableIsbns[i];

              try {
                updateProgress(
                  `Trying ISBN ${i + 1}/${
                    availableIsbns.length
                  } for book ${currentProcessed}/${booksToProcess.length}...`,
                );

                const coverResult = await lookupCoverFromSyndetics(isbn);

                if (coverResult && coverResult.coverImages?.syndetics) {
                  // Skip validation and just use the URL directly
                  foundValidCover = true;
                  coverUrl = coverResult.coverImages.syndetics;
                  successfulIsbn = isbn;
                  break;
                }
              } catch (coverError) {
                // Continue to next ISBN
              }
            }

            // Process results after trying all ISBNs
            if (foundValidCover && coverUrl && successfulIsbn) {
              coverFoundCount++;
              if (hadExistingCover) {
                coverReplacedCount++;
                updateProgress(
                  `Replaced existing cover for book ${currentProcessed} using ISBN ${successfulIsbn}!`,
                );
              } else {
                updateProgress(
                  `Found valid cover for book ${currentProcessed} using ISBN ${successfulIsbn}!`,
                );
              }

              // Update book with successful ISBN and cover
              updateBookRealTime(book, {
                openLibraryData: {
                  ...book.openLibraryData,
                  Item_isbn: successfulIsbn,
                },
                CoverURL: coverUrl,
                dataSource: "syndetics",
                coverLookupAttempted: true,
              });

              return {
                book,
                success: true,
                reason: "cover_found",
                hadExistingCover,
              };
            } else {
              coverFailedCount++;
              updateProgress(
                `No valid cover found for book ${currentProcessed} after trying ${
                  availableIsbns.length
                } ISBN${availableIsbns.length !== 1 ? "s" : ""}...`,
              );

              // Update with the first valid ISBN even if no cover found
              const primaryIsbn = availableIsbns[0];
              updateBookRealTime(book, {
                openLibraryData: {
                  ...book.openLibraryData,
                  Item_isbn: primaryIsbn,
                },
                coverLookupAttempted: true,
                // If no cover found and book had no existing cover, clear cover data
                ...(hadExistingCover
                  ? {}
                  : { CoverURL: undefined, dataSource: undefined }),
              });

              return {
                book,
                success: false,
                reason: "no_valid_cover_found",
                hadExistingCover,
              };
            }
          } catch (error) {
            return {
              book,
              success: false,
              reason: "processing_error",
              hadExistingCover: !!book.CoverURL,
            };
          }
        },
      );

      // Wait for all processing to complete
      const results = await allProcessingPromises;
      bookPatches.flush();
      progressThrottle.flush();

      // Process results
      results.forEach((result) => {
        if (result.status === "rejected") {
          // Handle rejected promises silently
        }
      });

      // Clear chart cache since data has changed
      state.chartDataCache.current = { books: null, chartSections: null };

      // Mark progress as complete
      state.setCoverProgress((prev: CoverProgress | null) =>
        prev
          ? {
              ...prev,
              isActive: false,
              processedCount: booksToProcess.length,
              lastMessage: "Cover lookup completed!",
            }
          : null,
      );

      // Set completion data and show modal
      state.setCoverCompletionData({
        totalProcessed: booksToProcess.length,
        skippedCount: 0,
        isbnFoundCount,
        isbnFailedCount,
        coverFoundCount,
        coverFailedCount,
        rateLimitedCount,
        coverReplacedCount,
        hadExistingCovers: booksAlreadyHaveCovers.length,
      });
      state.setCoverCompletionModalVisible(true);
    } catch (error) {
      bookPatches.flush();
      progressThrottle.cancel();
      // Mark progress as failed
      state.setCoverProgress((prev: CoverProgress | null) =>
        prev
          ? {
              ...prev,
              isActive: false,
              lastMessage: "Cover lookup failed!",
            }
          : null,
      );

      let errorMessage = "Failed to lookup covers. Please try again.";
      if (error instanceof Error) {
        if (error.message.includes("rate") || error.message.includes("429")) {
          errorMessage =
            "API rate limit exceeded. Please wait a moment and try again.";
        } else {
          errorMessage = `Error: ${error.message}`;
        }
      }

      Alert.alert("Cover Lookup Failed", errorMessage);
    } finally {
      state.setIsLoadingCovers(false);
      // Clear progress after a delay
      setTimeout(() => {
        state.setCoverProgress(null);
      }, 5000);
    }
  }, [localBooks, state, cleanIsbn, serverlessUrl, bulkUpdateBooks]); // covers

  const handleGetMetadata = useCallback(async () => {
    const selectedBooks = localBooks.filter(
      (book) => book.includeProcessing === true,
    );

    if (selectedBooks.length === 0) {
      // Show "no selection" using confirmation modal as info dialog
      state.setConfirmationModalData({
        title: "No Selection",
        message: "Please select some books to get metadata for first.",
        confirmText: "OK",
        confirmStyle: "default",
        onConfirm: () => {
          state.setConfirmationModalVisible(false);
        },
      });
      state.setConfirmationModalVisible(true);
      return;
    }

    // Filter out books that already have descriptions
    const booksNeedingMetadata = selectedBooks.filter(
      (book) => !book.openLibraryData?.Description?.trim(),
    );

    if (booksNeedingMetadata.length === 0) {
      // Show info that all selected books already have metadata
      state.setConfirmationModalData({
        title: "All Books Have Metadata",
        message: `All ${selectedBooks.length} selected books already have descriptions. No metadata lookup needed.`,
        confirmText: "OK",
        confirmStyle: "default",
        onConfirm: () => {
          state.setConfirmationModalVisible(false);
        },
      });
      state.setConfirmationModalVisible(true);
      return;
    }

    state.setIsLoadingMetadata(true);

    // Initialize progress tracking
    const initialProgress = {
      isActive: true,
      totalBooks: booksNeedingMetadata.length,
      processedCount: 0,
      isbnFoundCount: 0,
      isbnFailedCount: 0,
      metadataFoundCount: 0,
      metadataFailedCount: 0,
      rateLimitedCount: 0,
      lastMessage: "Starting metadata lookup...",
    };
    state.setMetadataProgress(initialProgress);

    // Buffered book updates + throttled progress (see handleGetCovers).
    const bookPatches = createPatchBuffer<Partial<Book>>(
      bulkUpdateBooks,
      BATCH_FLUSH_MS,
    );
    const progressThrottle = createThrottle(PROGRESS_THROTTLE_MS);

    try {
      let processedCount = 0;
      let isbnFoundCount = 0;
      let isbnFailedCount = 0;
      let metadataFoundCount = 0;
      let metadataFailedCount = 0;
      let rateLimitedCount = 0;

      // Function to update progress in real-time (throttled)
      const updateProgress = (message: string) => {
        progressThrottle.run(() =>
          state.setMetadataProgress((prev: MetadataProgress | null) =>
            prev
              ? {
                  ...prev,
                  processedCount,
                  isbnFoundCount,
                  isbnFailedCount,
                  metadataFoundCount,
                  metadataFailedCount,
                  rateLimitedCount,
                  lastMessage: message,
                }
              : null,
          ),
        );
      };

      // Queue an update for a single book (applied in the next batch)
      const updateBookRealTime = (
        bookToUpdate: Book,
        updates: Partial<Book>,
      ) => {
        if (bookToUpdate._uniqueId) {
          bookPatches.queue(bookToUpdate._uniqueId, updates);
        }
      };

      // Enhance books with a bounded number of requests in flight
      const enhancementPromises = runWithConcurrency(
        booksNeedingMetadata,
        BATCH_LOOKUP_CONCURRENCY,
        async (book, index) => {
          try {
            const currentProcessed = ++processedCount;
            updateProgress(
              `Processing book ${currentProcessed}/${booksNeedingMetadata.length}...`,
            );

            // Step 1: Get ISBN if needed
            let isbn = book.openLibraryData?.Item_isbn;

            if (!isbn && book.humeLibraryData?.item_barcode) {
              try {
                const result = await lookupIsbn(
                  serverlessUrl, // ADD: Pass serverlessUrl as first parameter
                  book.humeLibraryData.item_barcode,
                );

                if (result?.success && result.isbns?.length > 0) {
                  const rawIsbn = result.isbns[0].isbn;
                  const cleanedIsbn = cleanIsbn(rawIsbn);

                  if (cleanedIsbn) {
                    isbn = cleanedIsbn;
                    isbnFoundCount++;

                    // Update book with ISBN immediately
                    updateBookRealTime(book, {
                      openLibraryData: {
                        ...book.openLibraryData,
                        Item_isbn: cleanedIsbn,
                      },
                    });
                  } else {
                    isbnFailedCount++;
                    return {
                      index,
                      book,
                      success: false,
                      reason: "invalid_isbn_after_cleaning",
                    };
                  }
                } else {
                  isbnFailedCount++;
                  return {
                    index,
                    book,
                    success: false,
                    reason: "no_isbn_found",
                  };
                }
              } catch (isbnError) {
                isbnFailedCount++;

                if (
                  isbnError instanceof Error &&
                  (isbnError.message.includes("rate") ||
                    isbnError.message.includes("429"))
                ) {
                  rateLimitedCount++;
                  return {
                    index,
                    book,
                    success: false,
                    reason: "isbn_rate_limited",
                  };
                }
                return {
                  index,
                  book,
                  success: false,
                  reason: "isbn_lookup_error",
                };
              }
            } else if (!isbn) {
              isbnFailedCount++;
              return {
                index,
                book,
                success: false,
                reason: "no_barcode_for_isbn",
              };
            }

            // Step 2: Fetch metadata via serverless isbn-metadata endpoint
            if (isbn) {
              try {
                const meta = await fetchIsbnMetadata(serverlessUrl, isbn);

                metadataFoundCount++;

                const metaSource =
                  meta._source === "google_books"
                    ? "googleBooks"
                    : "openLibrary";

                const enhancedBook = {
                  ...book,
                  // Only update cover if book doesn't already have a Syndetics cover
                  CoverURL: book.CoverURL
                    ? book.CoverURL
                    : meta.coverUrl || book.CoverURL,
                  dataSource:
                    book.dataSource === "syndetics" && book.CoverURL
                      ? book.dataSource
                      : meta.coverUrl
                        ? (metaSource as Book["dataSource"])
                        : book.dataSource,
                  Title: !book.Title?.trim()
                    ? (meta.title ?? book.Title)
                    : book.Title,
                  Author: !book.Author?.trim()
                    ? meta.authors?.join(", ") || book.Author
                    : book.Author,
                  openLibraryData: {
                    ...book.openLibraryData,
                    Item_isbn: isbn,
                    Published_Date: meta.publishedDate || "",
                    Publisher: meta.publisher || "",
                    Author: meta.authors?.join(", ") || "",
                    Description: meta.description || "",
                    Page_Count: meta.pageCount || 0,
                    Subjects: meta.categories || [],
                  },
                };

                updateBookRealTime(book, enhancedBook);

                return {
                  index,
                  book: enhancedBook,
                  success: true,
                  reason: "isbn_metadata_enhanced",
                };
              } catch (metadataError) {
                metadataFailedCount++;

                if (
                  metadataError instanceof Error &&
                  (metadataError.message.includes("rate") ||
                    metadataError.message.includes("429") ||
                    metadataError.message.includes("Too Many Requests"))
                ) {
                  rateLimitedCount++;
                  return {
                    index,
                    book,
                    success: false,
                    reason: "isbn_metadata_rate_limited",
                  };
                }
                return {
                  index,
                  book,
                  success: false,
                  reason: "isbn_metadata_error",
                };
              }
            } else {
              return {
                index,
                book,
                success: false,
                reason: "no_isbn_available",
              };
            }
          } catch (error) {
            return {
              index,
              book,
              success: false,
              reason: "complete_enhancement_error",
            };
          }
        },
      );

      // WAIT FOR ALL ENHANCEMENT PROMISES TO COMPLETE
      const results = await enhancementPromises;
      bookPatches.flush();
      progressThrottle.flush();

      // Process results
      results.forEach((result, index) => {
        if (result.status === "rejected") {
          metadataFailedCount++;
        }
      });

      // Mark as having unsaved changes after successful metadata updates
      // (CropContext autosave handles persistence; no explicit call needed)

      // Set completion data and show modal
      state.setMetadataCompletionData({
        totalProcessed: booksNeedingMetadata.length,
        skippedCount: selectedBooks.length - booksNeedingMetadata.length,
        isbnFoundCount,
        isbnFailedCount,
        metadataFoundCount,
        metadataFailedCount,
        rateLimitedCount,
      });
      state.setMetadataCompletionModalVisible(true);
    } catch (error) {
      // Show error using confirmation modal
      state.setConfirmationModalData({
        title: "Metadata Lookup Failed",
        message: `Error: ${
          error instanceof Error ? error.message : "Unknown error"
        }`,
        confirmText: "OK",
        confirmStyle: "default",
        onConfirm: () => {
          state.setConfirmationModalVisible(false);
        },
      });
      state.setConfirmationModalVisible(true);
    } finally {
      bookPatches.flush();
      progressThrottle.cancel();
      state.setIsLoadingMetadata(false);
      state.setMetadataProgress(null);
    }
  }, [localBooks, state, cleanIsbn, serverlessUrl, bulkUpdateBooks]); // metadata

  const handleGetIsbns = useCallback(async () => {
    // Process ALL books, not just selected ones
    const allBooks = localBooks;

    if (allBooks.length === 0) {
      Alert.alert("No Books", "No books available to process.");
      return;
    }

    // Filter out books that already have ISBN data
    const booksNeedingIsbns = allBooks.filter(
      (book) =>
        !book.openLibraryData?.Item_isbn && book.humeLibraryData?.item_barcode,
    );

    if (booksNeedingIsbns.length === 0) {
      Alert.alert(
        "No ISBNs to Lookup",
        "All books either already have ISBN data or don't have barcodes for lookup.",
      );
      return;
    }

    state.setIsLoadingIsbns(true);
    const bookPatches = createPatchBuffer<Partial<Book>>(
      bulkUpdateBooks,
      BATCH_FLUSH_MS,
    );

    try {
      // Queue an update for a single book (applied in the next batch)
      const updateBookRealTime = (
        bookToUpdate: Book,
        updates: Partial<Book>,
      ) => {
        if (bookToUpdate._uniqueId) {
          bookPatches.queue(bookToUpdate._uniqueId, updates);
        }
      };

      // ISBN lookups with a bounded number of requests in flight
      const allProcessingPromises = runWithConcurrency(
        booksNeedingIsbns,
        BATCH_LOOKUP_CONCURRENCY,
        async (book) => {
          // Get ISBN for this book
          if (!book.humeLibraryData?.item_barcode) {
            return { book, success: false, reason: "no_barcode_available" };
          }

          try {
            const result = await lookupIsbn(
              serverlessUrl, // ADD: Pass serverlessUrl as first parameter
              book.humeLibraryData.item_barcode,
            );

            if (result?.success && result.isbns?.length > 0) {
              const rawIsbn = result.isbns[0].isbn;
              const cleanedIsbn = cleanIsbn(rawIsbn);

              if (cleanedIsbn) {
                // Construct Syndetics cover URL
                const syndeticsUrl = `https://syndetics.com/index.aspx?isbn=${cleanedIsbn}/MC.GIF`;

                // Update book with ISBN and cover URL IMMEDIATELY
                updateBookRealTime(book, {
                  openLibraryData: {
                    ...book.openLibraryData,
                    Item_isbn: cleanedIsbn,
                  },
                  // Set cover URL only if book doesn't already have one
                  CoverURL: book.CoverURL || syndeticsUrl,
                  // Set data source to syndetics if we're adding the cover
                  dataSource: book.CoverURL ? book.dataSource : "syndetics",
                });

                return { book, success: true, reason: "isbn_found" };
              } else {
                return { book, success: false, reason: "invalid_isbn" };
              }
            } else {
              return { book, success: false, reason: "no_isbn" };
            }
          } catch (error) {
            if (
              error instanceof Error &&
              (error.message.includes("rate") || error.message.includes("429"))
            ) {
              return { book, success: false, reason: "rate_limited" };
            }
            return { book, success: false, reason: "isbn_error" };
          }
        },
      );

      // Wait for all processing to complete and THEN turn off loading
      const results = await allProcessingPromises;
      bookPatches.flush();

      // Process results for logging
      let isbnFoundCount = 0;
      let isbnFailedCount = 0;
      let rateLimitedCount = 0;

      results.forEach((result) => {
        if (result.status === "fulfilled") {
          const value = result.value;
          if (value.success && value.reason === "isbn_found") {
            isbnFoundCount++;
          } else if (value.reason === "rate_limited") {
            rateLimitedCount++;
          } else {
            isbnFailedCount++;
          }
        } else {
          isbnFailedCount++;
        }
      });

      // Clear chart cache since data has changed
      state.chartDataCache.current = { books: null, chartSections: null };
    } catch (error) {
      Alert.alert(
        "ISBN Lookup Failed",
        `Error: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    } finally {
      bookPatches.flush();
      // NOW turn off loading after everything is complete
      state.setIsLoadingIsbns(false);
    }
  }, [localBooks, cleanIsbn, state, serverlessUrl, bulkUpdateBooks]); // isbns

  // Calculate and persist isOnlyCopy status for all books in the crop.
  // Uses the batch endpoint so all books are looked up in as few HTTP requests
  // as possible (max 100 entries per request).  Results are applied in a single
  // dispatch so the filter counts update atomically rather than book-by-book.
  const handleCalculateOnlyCopyStatus = useCallback(async () => {
    if (!crop) return;

    state.setIsCalculatingOnlyCopy(true);

    try {
      // Look up books missing isOnlyCopy or missing session per-library
      // availability (which feeds the Current Location chart).
      // A title alone is sufficient — the server accepts title-only queries,
      // and some items (DVDs, picture books) legitimately have no author field.
      const booksToCheck = localBooks.filter((book) => {
        if (book.deleted) return false;
        const needsCalculation =
          book.isOnlyCopy === undefined ||
          book.isOnlyCopy === null ||
          !book._uniqueId ||
          !state.libraryAvailabilityByBookId.has(book._uniqueId);
        const hasRequiredData = !!(
          book.Title || book.humeLibraryData?.catalog_title
        );
        return needsCalculation && hasRequiredData;
      });

      console.log(
        `[handleCalculateOnlyCopyStatus] ${booksToCheck.length} / ${localBooks.length} books need isOnlyCopy calculation`,
      );

      if (booksToCheck.length === 0) return;

      // Accumulate all results before dispatching so the filter updates in one
      // render once every book has been resolved.
      const pendingUpdates: {
        uniqueId: string;
        patch: { isOnlyCopy: boolean };
      }[] = [];
      const availabilityEntries: [string, LibraryAvailability[]][] = [];

      // The batch endpoint accepts up to 100 entries per request.
      const BATCH_SIZE = 100;
      let successCount = 0;
      let failCount = 0;

      for (let i = 0; i < booksToCheck.length; i += BATCH_SIZE) {
        const chunk = booksToCheck.slice(i, i + BATCH_SIZE);

        // Build the entries array expected by POST /availabilityLookupBatch.
        // collection is intentionally omitted: isOnlyCopy is a system-wide count
        // (does only one copy exist anywhere?) so restricting by collection would
        // cause copies held in a different collection to be invisible.
        const entries = chunk.map((book) => ({
          author: book.Author || book.humeLibraryData?.catalog_author || "",
          title: book.Title || book.humeLibraryData?.catalog_title || "",
        }));

        let chunkResults: any[] = [];

        try {
          const response = await fetch(
            `${serverlessUrl}/availabilityLookupBatch`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ entries }),
            },
          );

          if (!response.ok) {
            console.warn(
              `[handleCalculateOnlyCopyStatus] Batch request failed (HTTP ${response.status}) — chunk books will remain undefined (unknown)`,
            );
            // Fall through with empty chunkResults; books in this chunk will not
            // be written so they stay undefined and can be retried next time.
          } else {
            const data = await response.json();
            chunkResults = data.results ?? [];
            console.log(
              `[handleCalculateOnlyCopyStatus] Batch chunk ${i / BATCH_SIZE + 1}: ${data.successCount} succeeded, ${data.failureCount} failed`,
            );
          }
        } catch (fetchError) {
          console.error(
            "[handleCalculateOnlyCopyStatus] Fetch error for batch chunk:",
            fetchError,
          );
          // chunkResults stays empty; books in this chunk are not written,
          // leaving isOnlyCopy as undefined so they appear in the "unknown"
          // bucket and will be retried on the next calculation run.
        }

        // Map results back to books by their position in the chunk (index field).
        // Only push confirmed results — failures are skipped so the book stays
        // undefined (unknown) and will be retried on the next calculation run.
        chunk.forEach((book, chunkIdx) => {
          if (!book._uniqueId) return;

          const result = chunkResults.find((r: any) => r.index === chunkIdx);

          if (result?.success) {
            // Prefer the pre-summed totalQuantity the server provides; fall back
            // to summing the libraries array in case the server omits the field.
            const totalQuantity: number =
              result.totalQuantity ??
              result.libraries?.reduce(
                (sum: number, lib: any) => sum + (lib.totalQuantity || 0),
                0,
              ) ??
              0;

            if (Array.isArray(result.libraries)) {
              availabilityEntries.push([book._uniqueId, result.libraries]);
            }

            // Don't overwrite a persisted isOnlyCopy value.
            if (book.isOnlyCopy === undefined || book.isOnlyCopy === null) {
              pendingUpdates.push({
                uniqueId: book._uniqueId,
                patch: { isOnlyCopy: totalQuantity === 1 },
              });
            }
            successCount++;
          } else {
            // No result or lookup failed — leave isOnlyCopy undefined.
            failCount++;
          }
        });
      }

      // Single dispatch — one re-render, filter counts update all at once.
      // Uses dirty-marking so values are saved to SQLite by the next autosave cycle.
      if (pendingUpdates.length > 0) {
        bulkUpdateBooks(pendingUpdates);
      }
      state.mergeLibraryAvailability(availabilityEntries);

      console.log(
        `[handleCalculateOnlyCopyStatus] ✓ Done — ${successCount} succeeded, ${failCount} failed`,
      );

      // Clear chart cache since data has changed
      state.chartDataCache.current = { books: null, chartSections: null };
    } catch (error) {
      console.error("[handleCalculateOnlyCopyStatus] Unexpected error:", error);
    } finally {
      state.setIsCalculatingOnlyCopy(false);
    }
  }, [crop, localBooks, state, serverlessUrl, bulkUpdateBooks]);

  const handleSaveChanges = useCallback(
    async (options?: {
      cropName?: string;
      cropType?: string;
      cropNotes?: string;
      cropMetadataChanged?: boolean;
      hasBookChanges?: boolean;
      cropImage?: string | null;
    }) => {
      if (!crop) return;

      // Check what metadata has changed
      const nameChanged =
        options?.cropName !== undefined && options.cropName !== crop.name;
      const typeChanged =
        options?.cropType !== undefined && options.cropType !== crop.type;
      const imageChanged =
        options?.cropImage !== undefined &&
        options.cropImage !== (crop.localImageUri || null);

      if (!nameChanged && !typeChanged && !imageChanged) {
        console.log("[handleSaveChanges] No metadata changes to persist");
        return;
      }

      // Push metadata changes into CropContext (autosave or forceSave will
      // write them to SQLite; no legacy dual-write via SavedCrops).
      const ctxUpdates: Record<string, unknown> = {};
      if (nameChanged) ctxUpdates.name = options!.cropName!;
      if (typeChanged) ctxUpdates.type = options!.cropType!;
      if (Object.keys(ctxUpdates).length > 0) {
        updateCropMeta(ctxUpdates as any);
      }
      if (imageChanged) {
        updateCropImage(options!.cropImage ?? null);
      }

      // Keep GardenContext index in sync immediately
      const metaEntry = buildCropIndexEntry();
      if (metaEntry) {
        upsertCropEntry({
          ...metaEntry,
          name: nameChanged ? options!.cropName! : crop.name,
          notes:
            options?.cropNotes !== undefined ? options.cropNotes : crop.notes,
          type: typeChanged ? options!.cropType! : (crop.type ?? "Display"),
          localImageUri: imageChanged
            ? (options!.cropImage ?? undefined)
            : crop.localImageUri,
        });
      }

      console.log(
        `[handleSaveChanges] ✓ Metadata dispatched to CropContext: ${nameChanged ? "name " : ""}${typeChanged ? "type " : ""}${imageChanged ? "image" : ""}`,
      );
    },
    [
      crop,
      updateCropMeta,
      updateCropImage,
      buildCropIndexEntry,
      upsertCropEntry,
    ],
  );

  const handleAddBooks = useCallback(() => {
    state.setAddBooksModalVisible(true);
  }, [state]);

  const handleAddBooksFromModal = useCallback(
    (books: Book | Book[]) => {
      // Convert single book to array for consistent handling
      const booksArray = Array.isArray(books) ? books : [books];

      const now = new Date().toISOString();

      // Add unique IDs and processing status to new books, plus date formatting
      const newBooksWithIds = booksArray.map((book, index) => {
        const processedBook = processBookWithDateFormatting(book);
        return {
          ...processedBook,
          _uniqueId: `new-${Date.now()}-${index}-${Math.random()}`,
          _originalIndex: -1, // Mark as new book
          includeProcessing: false, // Default to not selected for processing
          lastEdited: now,
          isDirty: true,
        };
      });

      // Add books to the beginning of the local books array via CropContext
      addBooks(newBooksWithIds);

      // Clear chart cache since data has changed
      state.chartDataCache.current = { books: null, chartSections: null };

      // Close the modal
      state.setAddBooksModalVisible(false);

      // Update GardenContext crop index with new book count so CropList reflects it instantly
      const addedBookCount =
        localBooks.filter((b) => !b.deleted).length + newBooksWithIds.length;
      const newEntry = buildCropIndexEntry(addedBookCount);
      if (newEntry) upsertCropEntry(newEntry);
    },
    [state, crop, addBooks, localBooks, buildCropIndexEntry, upsertCropEntry],
  );

  const handleAddBooksModalClose = useCallback(() => {
    state.setAddBooksModalVisible(false);
  }, [state]);

  const handleInputIsbns = useCallback(() => {
    state.setBarcodeSearchModalVisible(true);
  }, [state]);

  const handleBarcodeSearchResults = useCallback(
    (book?: Book | Book[]) => {
      // Handle undefined case
      if (!book) {
        state.setBarcodeSearchModalVisible(false);
        return;
      }

      // Convert single book to array for consistent handling
      const booksArray = Array.isArray(book) ? book : [book];

      if (booksArray.length === 0) {
        state.setBarcodeSearchModalVisible(false);
        return;
      }

      const now = new Date().toISOString();

      // Add unique IDs and processing status to new books, plus date formatting
      const newBooksWithIds = booksArray.map((bookItem, index) => {
        const processedBook = processBookWithDateFormatting(bookItem);
        return {
          ...processedBook,
          _uniqueId: `barcode-${Date.now()}-${index}-${Math.random()}`,
          _originalIndex: -1, // Mark as new book
          includeProcessing: false, // Default to not selected for processing
          lastEdited: now,
          isDirty: true, // Ensure barcode-added books are captured by the next sync/upload cycle
        };
      });

      // Add books to the beginning of the local books array via CropContext
      addBooks(newBooksWithIds);

      // Clear chart cache since data has changed
      state.chartDataCache.current = { books: null, chartSections: null };

      // Close the modal
      state.setBarcodeSearchModalVisible(false);

      // Update GardenContext crop index with new book count
      const barcodeBookCount =
        localBooks.filter((b) => !b.deleted).length + newBooksWithIds.length;
      const barcodeEntry = buildCropIndexEntry(barcodeBookCount);
      if (barcodeEntry) upsertCropEntry(barcodeEntry);
    },
    [state, crop, addBooks, localBooks, buildCropIndexEntry, upsertCropEntry],
  );

  const handleBarcodeSearchModalClose = useCallback(() => {
    state.setBarcodeSearchModalVisible(false);
  }, [state]);

  const handleScanBarcodes = useCallback(() => {
    state.setBarcodeScannerModalVisible(true);
  }, [state]);

  const handleDeleteDuplicates = useCallback(() => {
    // Only check selected books for duplicates
    const selectedBooks = localBooks.filter(
      (book) => book.includeProcessing === true,
    );

    if (selectedBooks.length === 0) {
      // Show "no selection" using confirmation modal as info dialog
      state.setConfirmationModalData({
        title: "No Selection",
        message: "Please select some books to check for duplicates first.",
        confirmText: "OK",
        confirmStyle: "default",
        onConfirm: () => {
          state.setConfirmationModalVisible(false);
        },
      });
      state.setConfirmationModalVisible(true);
      return;
    }

    // Create a map to track unique books by Author + Title combination within selected books only
    const uniqueBooks = new Map<string, Book>();
    const duplicatesToRemove = new Set<string>();

    selectedBooks.forEach((book) => {
      // Normalize author and title for comparison (trim and lowercase)
      const author = (book.Author || book.humeLibraryData?.catalog_author || "")
        .trim()
        .toLowerCase();
      const title = (book.Title || book.humeLibraryData?.catalog_title || "")
        .trim()
        .toLowerCase();

      // Create a unique key from author + title
      const uniqueKey = `${author}|||${title}`;

      if (uniqueBooks.has(uniqueKey)) {
        // This is a duplicate within selected books - mark for removal
        duplicatesToRemove.add(book._uniqueId || "");
      } else {
        // This is the first occurrence - keep it
        uniqueBooks.set(uniqueKey, book);
      }
    });

    if (duplicatesToRemove.size === 0) {
      // Show "no duplicates" using confirmation modal as info dialog
      state.setConfirmationModalData({
        title: "No Duplicates Found",
        message: "No duplicate books were found among the selected books.",
        confirmText: "OK",
        confirmStyle: "default",
        onConfirm: () => {
          state.setConfirmationModalVisible(false);
        },
      });
      state.setConfirmationModalVisible(true);
      return;
    }

    // Show confirmation dialog using modal
    state.setConfirmationModalData({
      title: "Delete Selected Duplicates",
      message: `Found ${duplicatesToRemove.size} duplicate book${
        duplicatesToRemove.size !== 1 ? "s" : ""
      } among the ${
        selectedBooks.length
      } selected books. This will keep the first occurrence of each unique book (based on Author + Title) and remove the duplicates.\n\nThis action cannot be undone.`,
      confirmText: "Delete Duplicates",
      cancelText: "Cancel",
      confirmStyle: "destructive",
      onConfirm: () => {
        const now = new Date().toISOString();
        const currentActiveCount = localBooks.filter((b) => !b.deleted).length;

        // Soft-delete duplicates (tombstone) via MARK_DELETED reducer action
        const booksById = new Map(
          localBooks.map((bk) => [bk._uniqueId, bk] as const),
        );
        const softDeletedIds = Array.from(duplicatesToRemove).filter((id) => {
          const b = booksById.get(id);
          return b && !b.deleted;
        });

        if (softDeletedIds.length > 0) {
          markBooksDeleted(softDeletedIds);
        }

        // Clear chart cache since data has changed
        state.chartDataCache.current = { books: null, chartSections: null };

        if (softDeletedIds.length > 0) {
          const dedupEntry = buildCropIndexEntry(
            Math.max(0, currentActiveCount - softDeletedIds.length),
          );
          if (dedupEntry) upsertCropEntry(dedupEntry);
        }
      },
    });
    state.setConfirmationModalVisible(true);
  }, [state, crop, markBooksDeleted, buildCropIndexEntry, upsertCropEntry]);

  // DISABLED: Auto-clear filters effect - causes severe performance issues with large crops
  // This effect was causing cascading re-renders when managing thousands of books
  /*
  useEffect(() => {
    // Only clear filters if we have books in the collection but none are showing due to filters
    if (state.localBooks.length > 0 && filteredBooks.length === 0) {
      // Check if collection filter is causing the issue
      if (state.selectedCollections.length > 0) {
        const availableCollections = new Set<string>();
        state.localBooks.forEach((book) => {
          if (book.humeLibraryData?.item_collection) {
            availableCollections.add(book.humeLibraryData.item_collection);
          }
        });

        // If none of the selected collections exist in current books, clear collection filter
        const validCollections = state.selectedCollections.filter(
          (collection) => availableCollections.has(collection),
        );

        if (validCollections.length === 0) {
          state.setSelectedCollections([]);
          return; // Return early to let the effect run again with cleared filters
        } else if (validCollections.length < state.selectedCollections.length) {
          state.setSelectedCollections(validCollections);
          return;
        }
      }

      // Check if library filter is causing the issue
      if (state.selectedLibraries.length > 0) {
        const availableLibraries = new Set<string>();
        state.localBooks.forEach((book) => {
          if (book.humeLibraryData?.item_library_code) {
            availableLibraries.add(book.humeLibraryData.item_library_code);
          }
        });

        // If none of the selected libraries exist in current books, clear library filter
        const validLibraries = state.selectedLibraries.filter((library) =>
          availableLibraries.has(library),
        );

        if (validLibraries.length === 0) {
          state.setSelectedLibraries([]);
          return;
        } else if (validLibraries.length < state.selectedLibraries.length) {
          state.setSelectedLibraries(validLibraries);
          return;
        }
      }

      // Check if status filter is causing the issue
      if (state.selectedStatuses.length > 0) {
        const availableStatuses = new Set<string>();
        state.localBooks.forEach((book) => {
          if (book.status) {
            availableStatuses.add(book.status);
          }
        });

        // If none of the selected statuses exist in current books, clear status filter
        const validStatuses = state.selectedStatuses.filter((status) =>
          availableStatuses.has(status),
        );

        if (validStatuses.length === 0) {
          state.setSelectedStatuses([]);
          return;
        } else if (validStatuses.length < state.selectedStatuses.length) {
          state.setSelectedStatuses(validStatuses);
          return;
        }
      }

      // Check if location filter is causing the issue
      if (state.selectedLocations.length > 0) {
        const ON_LOAN_STATUSES = new Set(["ON-LOAN", "IN-TRANSIT", "INTRANSIT", "HOLDS"]);
        const UNKNOWN_STATUSES = new Set(["MISSING", "LOST-ASSUM", "LOST-CLAIM", "AVAIL_SOON"]);

        const availableLocations = new Set<string>();
        let hasOnLoan = false;
        let hasUnknown = false;
        let hasOnShelf = false;

        state.localBooks.forEach((book) => {
          const status = book.humeLibraryData?.item_status;
          if (status && ON_LOAN_STATUSES.has(status)) {
            hasOnLoan = true;
          } else if (status && UNKNOWN_STATUSES.has(status)) {
            hasUnknown = true;
          } else {
            hasOnShelf = true;
          }
        });

        if (hasOnLoan) availableLocations.add("On Loan");
        if (hasUnknown) availableLocations.add("Unknown");
        if (hasOnShelf) availableLocations.add("On Shelf");

        // If none of the selected locations exist in current books, clear location filter
        const validLocations = state.selectedLocations.filter((location) =>
          availableLocations.has(location),
        );

        if (validLocations.length === 0) {
          state.setSelectedLocations([]);
          return;
        } else if (validLocations.length < state.selectedLocations.length) {
          state.setSelectedLocations(validLocations);
          return;
        }
      }

      // NEW: Check if hide filters are causing empty results - clear them if so
      if (state.hideFoundItems || state.hideMissingItems) {
        const hasFoundBooks = state.localBooks.some(
          (book) => book.status === "Found",
        );
        const hasMissingBooks = state.localBooks.some(
          (book) => book.status === "Missing",
        );

        if (state.hideFoundItems && !hasFoundBooks) {
          state.setHideFoundItems(false);
          return;
        }

        if (state.hideMissingItems && !hasMissingBooks) {
          state.setHideMissingItems(false);
          return;
        }
      }
    }
  }, [
    state.localBooks.length,
    filteredBooks.length,
    state.selectedCollections,
    state.selectedLibraries,
    state.selectedStatuses,
    state.selectedLocations,
    state.hideFoundItems, // NEW: Add to dependencies
    state.hideMissingItems, // NEW: Add to dependencies
    state.setSelectedCollections,
    state.setSelectedLibraries,
    state.setSelectedStatuses,
    state.setSelectedLocations,
    state.setHideFoundItems, // NEW: Add setter to dependencies
    state.setHideMissingItems, // NEW: Add setter to dependencies
  ]);
  */

  const handleGetCheckoutHistory = useCallback(async () => {
    const selectedBooks = localBooks.filter(
      (book) => !book.deleted && book.includeProcessing === true,
    );

    const barcodes = selectedBooks
      .map((book) => book.humeLibraryData?.item_barcode)
      .filter((barcode): barcode is string => !!barcode);

    if (barcodes.length === 0) return;

    state.setIsLoadingCheckoutHistory(true);

    // Mark each book as loading (session-only) — one batched update
    bulkUpdateBooks(
      selectedBooks
        .filter((book) => book._uniqueId && book.humeLibraryData?.item_barcode)
        .map((book) => ({
          uniqueId: book._uniqueId!,
          patch: { isLoadingCheckoutHistory: true },
          skipDirty: true,
        })),
    );

    try {
      const historyMap = await fetchCheckoutHistoryByBarcodes(
        serverlessUrl,
        barcodes,
      );

      const updates: { uniqueId: string; patch: Partial<Book> }[] = [];
      for (const book of selectedBooks) {
        const barcode = book.humeLibraryData?.item_barcode;
        if (!book._uniqueId || !barcode) continue;
        const history = historyMap.get(barcode.trim().toLowerCase());
        updates.push({
          uniqueId: book._uniqueId,
          patch: {
            checkoutHistory: history ?? [],
            isLoadingCheckoutHistory: false,
          },
        });
      }
      bulkUpdateBooks(updates);
    } finally {
      state.setIsLoadingCheckoutHistory(false);
    }
  }, [localBooks, serverlessUrl, state, bulkUpdateBooks]);

  const handleGetTitleCheckoutHistory = useCallback(async () => {
    const selectedBooks = localBooks.filter(
      (book) => !book.deleted && book.includeProcessing === true,
    );

    if (selectedBooks.length === 0 || !serverlessUrl) return;

    state.setIsLoadingTitleCheckoutHistory(true);

    // Extract unique titles from selected books
    const uniqueTitles = Array.from(
      new Set(
        selectedBooks
          .map((b) => (b.Title || b.humeLibraryData?.catalog_title)?.trim())
          .filter((t): t is string => Boolean(t)),
      ),
    );

    if (uniqueTitles.length === 0) {
      state.setIsLoadingTitleCheckoutHistory(false);
      return;
    }

    try {
      const historyMap = await fetchCheckoutHistoryByTitlesBatch(
        serverlessUrl,
        uniqueTitles,
        { detailed: true },
      );

      const pendingUpdates: {
        uniqueId: string;
        patch: Partial<Book>;
      }[] = [];

      for (const book of selectedBooks) {
        if (!book._uniqueId) continue;
        const rawTitle = book.Title || book.humeLibraryData?.catalog_title;
        if (!rawTitle?.trim()) continue;

        const key = rawTitle.trim().toLowerCase();
        const res = historyMap.get(key);
        if (res) {
          pendingUpdates.push({
            uniqueId: book._uniqueId,
            patch: {
              titleCheckoutHistory: res.checkoutHistory || [],
              titleCheckoutTotalItems: res.totalItems || undefined,
            },
          });
        }
      }

      if (pendingUpdates.length > 0) {
        bulkUpdateBooks(pendingUpdates);
        state.chartDataCache.current = { books: null, chartSections: null };
      }
    } catch (error) {
      console.error(
        "[handleGetTitleCheckoutHistory] Batch fetch error:",
        error,
      );
      Alert.alert(
        "Fetch Failed",
        error instanceof Error
          ? error.message
          : "Could not fetch batch title checkout history.",
      );
    } finally {
      state.setIsLoadingTitleCheckoutHistory(false);
    }
  }, [localBooks, serverlessUrl, state, bulkUpdateBooks]);

  const handleGetAuthorCheckoutHistory = useCallback(async () => {
    const selectedBooks = localBooks.filter(
      (book) => !book.deleted && book.includeProcessing === true,
    );

    if (selectedBooks.length === 0 || !serverlessUrl) return;

    state.setIsLoadingAuthorCheckoutHistory(true);

    // Extract unique authors from selected books
    const uniqueAuthors = Array.from(
      new Set(
        selectedBooks
          .map((b) => (b.Author || b.humeLibraryData?.catalog_author)?.trim())
          .filter((a): a is string => Boolean(a)),
      ),
    );

    if (uniqueAuthors.length === 0) {
      state.setIsLoadingAuthorCheckoutHistory(false);
      return;
    }

    try {
      const historyMap = await fetchCheckoutHistoryByAuthorsBatch(
        serverlessUrl,
        uniqueAuthors,
        { detailed: true },
      );

      const pendingUpdates: {
        uniqueId: string;
        patch: Partial<Book>;
      }[] = [];

      for (const book of selectedBooks) {
        if (!book._uniqueId) continue;
        const rawAuthor = book.Author || book.humeLibraryData?.catalog_author;
        if (!rawAuthor?.trim()) continue;

        const key = rawAuthor.trim().toLowerCase();
        const res = historyMap.get(key);
        if (res) {
          pendingUpdates.push({
            uniqueId: book._uniqueId,
            patch: {
              authorCheckoutHistory: res.checkoutHistory || [],
              authorCheckoutTotalItems: res.totalItems || undefined,
            },
          });
        }
      }

      if (pendingUpdates.length > 0) {
        bulkUpdateBooks(pendingUpdates);
        state.chartDataCache.current = { books: null, chartSections: null };
      }
    } catch (error) {
      console.error(
        "[handleGetAuthorCheckoutHistory] Batch fetch error:",
        error,
      );
      Alert.alert(
        "Fetch Failed",
        error instanceof Error
          ? error.message
          : "Could not fetch batch author checkout history.",
      );
    } finally {
      state.setIsLoadingAuthorCheckoutHistory(false);
    }
  }, [localBooks, serverlessUrl, state, bulkUpdateBooks]);

  return {
    handleCheckboxChange,
    handleSelectVisible,
    handleDeselectVisible,
    handleSelectAll,
    handleDeselectAll,
    handleDeleteSelected,
    handleDeleteDuplicates, // NEW: Export the new handler
    handleRemoveFound, // NEW: Export remove found handler
    handleRemoveMissing, // NEW: Export remove missing handler
    handleBookUpdate,
    handleBookDeleteFromEditor,
    handleBookSessionUpdate,
    handleBookPersistUpdate,
    handleGetCovers,
    handleGetMetadata,
    handleGetCheckoutHistory,
    handleGetTitleCheckoutHistory,
    handleGetAuthorCheckoutHistory,
    handleGetIsbns,
    handleCalculateOnlyCopyStatus, // NEW: Export calculate only copy handler
    handleSaveChanges,
    handleAddBooks,
    handleAddBooksFromModal,
    handleAddBooksModalClose,
    handleInputIsbns,
    handleBarcodeSearchResults,
    handleBarcodeSearchModalClose,
    handleScanBarcodes,
  };
};
export default useHarvestActions;
