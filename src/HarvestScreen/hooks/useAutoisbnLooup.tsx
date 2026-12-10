/**
 * @deprecated
 * useAutoIsbnLookup is no longer used. It was replaced by the screen-level
 * useBookEnrichment hook (src/HarvestScreen/hooks/useBookEnrichment.ts) to
 * eliminate stale-closure race conditions and spurious autosave cycles.
 *
 * Do NOT add new usages of this hook. It may be removed in a future cleanup.
 */
import { useEffect, useCallback } from "react";
import { Book } from "../../types/types";
import { lookupIsbn, lookupCoverFromSyndetics } from "../../api/isbnLookup";
import { useSettings } from "../../context/EndpointSettings";

export const useAutoIsbnLookup = (
  book: Book,
  index: number,
  onBookUpdate: (book: Book, index: number) => void,
) => {
  const { serverlessUrl } = useSettings();

  const shouldLookupIsbn =
    !book.openLibraryData?.Item_isbn &&
    book.humeLibraryData?.item_barcode &&
    !book.isLoadingIsbn &&
    !book.isbnLookupAttempted;

  const updateBookById = useCallback(
    (updatedBook: Book) => {
      // Pass the updated book with its unique ID
      onBookUpdate(updatedBook, index);
    },
    [onBookUpdate, index],
  );

  // Define cleanIsbn function directly in this hook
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

  // Helper function to validate image URL
  const validateImageUrl = useCallback(
    async (url: string): Promise<boolean> => {
      return true;
    },
    [],
  );

  // Updated function to try multiple ISBNs for cover validation
  const checkAndSetCoverWithFallback = useCallback(
    async (bookData: Book, availableIsbns: string[]): Promise<Book> => {
      const bookWithLoadingCover = {
        ...bookData,
        isLoadingCover: true,
      };

      // Update using the book's unique ID
      updateBookById(bookWithLoadingCover);

      // Try each ISBN until we find a cover
      let foundCover = false;
      let coverUrl: string | undefined;
      let successfulIsbn: string | undefined;

      for (let i = 0; i < availableIsbns.length && !foundCover; i++) {
        const isbn = availableIsbns[i];

        try {
          const coverResult = await lookupCoverFromSyndetics(isbn);

          if (coverResult && coverResult.coverImages?.syndetics) {
            // Skip validation and just use the URL directly
            foundCover = true;
            coverUrl = coverResult.coverImages.syndetics;
            successfulIsbn = isbn;
            break;
          }
        } catch (coverError) {
          // Continue to next ISBN
        }
      }

      // Process results after trying all ISBNs
      if (foundCover && coverUrl && successfulIsbn) {
        return {
          ...bookWithLoadingCover,
          isLoadingCover: false,
          CoverURL: coverUrl,
          dataSource: "syndetics",
          coverLookupAttempted: true,
          // Update the primary ISBN to the one that worked
          openLibraryData: {
            ...bookWithLoadingCover.openLibraryData,
            Item_isbn: successfulIsbn,
          },
        };
      } else {
        return {
          ...bookWithLoadingCover,
          isLoadingCover: false,
          CoverURL: undefined,
          dataSource: undefined,
          coverLookupAttempted: true,
          // Keep the first ISBN as primary even if no cover found
          openLibraryData: {
            ...bookWithLoadingCover.openLibraryData,
            Item_isbn: availableIsbns[0],
          },
        };
      }
    },
    [index, onBookUpdate],
  );

  const lookupIsbnForBook = useCallback(async () => {
    if (
      !book.humeLibraryData?.item_barcode ||
      book.isLoadingIsbn ||
      book.isbnLookupAttempted
    )
      return;

    // Set loading state AND mark attempt at the start
    onBookUpdate(
      {
        ...book,
        isLoadingIsbn: true,
        isbnLookupAttempted: true,
      },
      index,
    );

    try {
      const result = await lookupIsbn(
        serverlessUrl,
        book.humeLibraryData.item_barcode,
      );

      if (result?.success && result.isbns?.length > 0) {
        // Extract all ISBNs and clean them
        const allIsbns = result.isbns
          .map((entry) => cleanIsbn(entry.isbn))
          .filter((isbn) => isbn && isbn.length > 0);

        // Remove duplicates
        const availableIsbns = [...new Set(allIsbns)];

        if (availableIsbns.length > 0) {
          // First update with primary ISBN only
          const bookWithIsbn = {
            ...book,
            openLibraryData: {
              ...book.openLibraryData,
              Item_isbn: availableIsbns[0], // Use first ISBN as primary
            },
            isLoadingIsbn: false,
            isbnLookupAttempted: true,
          };

          // Update with ISBN first
          onBookUpdate(bookWithIsbn, index);

          // Only check and set cover if book doesn't already have one
          if (!book.CoverURL) {
            // Try all available ISBNs for cover lookup with fallback
            const finalBook = await checkAndSetCoverWithFallback(
              bookWithIsbn,
              availableIsbns,
            );
            onBookUpdate(finalBook, index);
          }
        } else {
          // No valid ISBNs after cleaning
          onBookUpdate(
            {
              ...book,
              isLoadingIsbn: false,
              isbnLookupAttempted: true,
            },
            index,
          );
        }
      } else {
        // Clear loading state but keep attempt flag
        onBookUpdate(
          {
            ...book,
            isLoadingIsbn: false,
            isbnLookupAttempted: true,
          },
          index,
        );
      }
    } catch (error) {
      // Clear loading state but keep attempt flag
      onBookUpdate(
        {
          ...book,
          isLoadingIsbn: false,
          isbnLookupAttempted: true,
        },
        index,
      );
    }
  }, [
    book,
    index,
    onBookUpdate,
    cleanIsbn,
    checkAndSetCoverWithFallback,
    serverlessUrl,
  ]);

  useEffect(() => {
    if (shouldLookupIsbn) {
      // Small delay to avoid overwhelming the API
      const timer = setTimeout(lookupIsbnForBook, Math.random() * 1000);
      return () => clearTimeout(timer);
    }
  }, [book._uniqueId, shouldLookupIsbn, lookupIsbnForBook]);
};
