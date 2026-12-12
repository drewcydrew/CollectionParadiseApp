import { Book, Crop } from "../types/types";
import { EnhancementProgress } from "./SavedCropsTypes";
import { bookService } from "./BookService";
import {
  lookupBookDetailsByIsbn,
  lookupIsbn,
  BookDetails,
  lookupBookDetailsFromOpenLibrary,
  lookupCoverFromSyndetics,
} from "../api/isbnLookup";
import {
  BATCH_LOOKUP_CONCURRENCY,
  runWithConcurrency,
} from "../utils/concurrency";

export class SavedCropsEnhancement {
  static enrichBookWithDetails(
    book: Book,
    bookDetails: BookDetails,
    source?: "openLibrary" | "googleBooks" | "syndetics",
  ): Book {
    return {
      ...book,
      Title: book.Title || bookDetails.title || "",
      Author:
        book.Author ||
        (bookDetails.authors ? bookDetails.authors.join(", ") : ""),
      CoverURL: book.CoverURL || bookDetails.coverImages?.thumbnail || "",
      dataSource: source || "googleBooks",
      includeProcessing: book.includeProcessing || false,
      lastEdited: new Date().toISOString(),
      openLibraryData: {
        ...book.openLibraryData,
        Item_isbn: book.openLibraryData?.Item_isbn || bookDetails.isbn13 || "",
        Published_Date:
          book.openLibraryData?.Published_Date ||
          bookDetails.publishedDate ||
          "",
        Publisher:
          book.openLibraryData?.Publisher || bookDetails.publisher || "",
        Author:
          book.openLibraryData?.Author ||
          (bookDetails.authors ? bookDetails.authors.join(", ") : ""),
        Description:
          book.openLibraryData?.Description || bookDetails.description || "",
        Page_Count: book.openLibraryData?.Page_Count || bookDetails.pageCount,
        Subjects:
          book.openLibraryData?.Subjects || bookDetails.categories || [],
      },
    };
  }

  static async enhanceCropBooksWithMetadata(
    crop: Crop,
    serverlessUrl: string,
    preferredSource:
      | "hybrid"
      | "openLibrary"
      | "googleBooks"
      | "syndetics" = "hybrid",
    onProgressUpdate: (progress: EnhancementProgress) => void,
  ): Promise<{ updatedBooks: Book[]; finalProgress: EnhancementProgress }> {
    const initialProgress: EnhancementProgress = {
      cropId: crop.id,
      isEnhancing: true,
      totalBooks: crop.books.length,
      processedCount: 0,
      successCount: 0,
      failureCount: 0,
      skippedCount: 0,
      noIsbnCount: 0,
      noBarcodeCount: 0,
      openLibraryCount: 0,
      googleBooksCount: 0,
      syndeticsCount: 0,
      rateLimitedCount: 0,
      openLibraryRateLimitedCount: 0,
      googleBooksRateLimitedCount: 0,
      lastMessage: `Starting ${preferredSource} enhancement...`,
    };

    onProgressUpdate(initialProgress);

    let successCount = 0;
    let failureCount = 0;
    let skippedCount = 0;
    let noIsbnCount = 0;
    let noBarcodeCount = 0;
    let openLibraryCount = 0;
    let googleBooksCount = 0;
    let syndeticsCount = 0;
    let rateLimitedCount = 0;
    let openLibraryRateLimitedCount = 0;
    let googleBooksRateLimitedCount = 0;
    let processedCount = 0;

    // Bounded concurrency: previously one lookup per book was started at once
    // (thousands of simultaneous requests for a large crop).
    const enhancementPromises = runWithConcurrency(
      crop.books,
      BATCH_LOOKUP_CONCURRENCY,
      async (book: Book, index: number) => {
        try {
          processedCount++;

          if (processedCount % 10 === 0 || processedCount === 1) {
            const progressUpdate = {
              ...initialProgress,
              processedCount,
              successCount,
              failureCount,
              skippedCount,
              noIsbnCount,
              noBarcodeCount,
              openLibraryCount,
              googleBooksCount,
              syndeticsCount,
              rateLimitedCount,
              openLibraryRateLimitedCount,
              googleBooksRateLimitedCount,
              lastMessage: `Processing book ${processedCount}/${crop.books.length}...`,
            };
            onProgressUpdate(progressUpdate);
          }

          if (
            book.dataSource &&
            (preferredSource !== "hybrid" ||
              (book.dataSource !== "syndetics" && book.dataSource !== "manual"))
          ) {
            skippedCount++;
            return { index, book, success: false, reason: "already_enhanced" };
          }

          if (!book.humeLibraryData?.item_barcode) {
            noBarcodeCount++;
            return { index, book, success: false, reason: "no_barcode" };
          }

          let isbn = book.openLibraryData?.Item_isbn;

          // Step 1: Get ISBN if we don't have one
          if (!isbn) {
            try {
              console.log(
                `[EnhanceCrop] Looking up ISBN for barcode: ${book.humeLibraryData.item_barcode}`,
              );
              const isbnResult = await lookupIsbn(
                serverlessUrl,
                book.humeLibraryData.item_barcode,
              );

              if (isbnResult?.success && isbnResult.isbns?.length > 0) {
                isbn = isbnResult.isbns[0].isbn.replace(/[^0-9X]/gi, "");
                console.log(
                  `[EnhanceCrop] Found ISBN ${isbn} for barcode ${book.humeLibraryData.item_barcode}`,
                );

                const bookWithIsbn = {
                  ...book,
                  openLibraryData: {
                    ...book.openLibraryData,
                    Item_isbn: isbn,
                  },
                };

                return {
                  index,
                  book: bookWithIsbn,
                  isbn,
                  success: false,
                  reason: "isbn_found_continue",
                };
              } else {
                noIsbnCount++;
                console.log(
                  `[EnhanceCrop] No ISBN found for barcode ${book.humeLibraryData.item_barcode}`,
                );
                return { index, book, success: false, reason: "no_isbn" };
              }
            } catch (isbnError) {
              console.warn(
                `[EnhanceCrop] ISBN lookup failed for barcode ${book.humeLibraryData.item_barcode}:`,
                isbnError,
              );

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

              noIsbnCount++;
              return {
                index,
                book,
                success: false,
                reason: "isbn_lookup_failed",
              };
            }
          } else {
            isbn = isbn.replace(/[^0-9X]/gi, "");
          }

          // Step 2: Enhance with metadata using the ISBN
          if (isbn) {
            try {
              console.log(
                `[EnhanceCrop] Looking up book details for ISBN: ${isbn}`,
              );

              let bookDetails: BookDetails | null = null;
              let enhancementSource:
                | "openLibrary"
                | "googleBooks"
                | "syndetics" = "googleBooks";

              if (preferredSource === "syndetics") {
                try {
                  const coverResult = await lookupCoverFromSyndetics(isbn);
                  if (coverResult && coverResult.coverImages?.syndetics) {
                    const syndeticsBook = {
                      ...book,
                      CoverURL: coverResult.coverImages.syndetics,
                      dataSource: "syndetics" as const,
                      lastEdited: new Date().toISOString(),
                      openLibraryData: {
                        ...book.openLibraryData,
                        Item_isbn: isbn,
                      },
                    };
                    syndeticsCount++;
                    successCount++;
                    return {
                      index,
                      book: syndeticsBook,
                      success: true,
                      reason: "syndetics_enhanced",
                    };
                  }
                } catch (syndeticsError) {
                  console.warn(
                    `[EnhanceCrop] Syndetics lookup failed for ISBN ${isbn}:`,
                    syndeticsError,
                  );
                }

                failureCount++;
                return {
                  index,
                  book,
                  success: false,
                  reason: "syndetics_failed",
                };
              } else {
                try {
                  bookDetails = await lookupBookDetailsByIsbn(isbn);
                  if (bookDetails) {
                    enhancementSource = "googleBooks";
                    googleBooksCount++;
                  } else {
                    try {
                      bookDetails =
                        await lookupBookDetailsFromOpenLibrary(isbn);
                      if (bookDetails) {
                        enhancementSource = "openLibrary";
                        openLibraryCount++;
                      }
                    } catch (openLibraryError) {
                      console.warn(
                        `[EnhanceCrop] OpenLibrary lookup failed for ISBN ${isbn}:`,
                        openLibraryError,
                      );

                      if (
                        openLibraryError instanceof Error &&
                        (openLibraryError.message.includes("rate") ||
                          openLibraryError.message.includes("429"))
                      ) {
                        openLibraryRateLimitedCount++;
                      }
                    }
                  }
                } catch (googleBooksError) {
                  console.warn(
                    `[EnhanceCrop] Google Books lookup failed for ISBN ${isbn}:`,
                    googleBooksError,
                  );

                  if (
                    googleBooksError instanceof Error &&
                    (googleBooksError.message.includes("rate") ||
                      googleBooksError.message.includes("429"))
                  ) {
                    googleBooksRateLimitedCount++;
                  }

                  try {
                    bookDetails = await lookupBookDetailsFromOpenLibrary(isbn);
                    if (bookDetails) {
                      enhancementSource = "openLibrary";
                      openLibraryCount++;
                    }
                  } catch (openLibraryError) {
                    console.warn(
                      `[EnhanceCrop] OpenLibrary fallback failed for ISBN ${isbn}:`,
                      openLibraryError,
                    );

                    if (
                      openLibraryError instanceof Error &&
                      (openLibraryError.message.includes("rate") ||
                        openLibraryError.message.includes("429"))
                    ) {
                      openLibraryRateLimitedCount++;
                    }
                  }
                }

                if (bookDetails) {
                  const enhancedBook = this.enrichBookWithDetails(
                    book,
                    bookDetails,
                    enhancementSource,
                  );
                  enhancedBook.openLibraryData = {
                    ...enhancedBook.openLibraryData,
                    Item_isbn: isbn,
                  };

                  successCount++;
                  console.log(
                    `[EnhanceCrop] Successfully enhanced book with ${enhancementSource}: ${enhancedBook.Title}`,
                  );
                  return {
                    index,
                    book: enhancedBook,
                    success: true,
                    reason: `${enhancementSource}_enhanced`,
                  };
                } else {
                  failureCount++;
                  console.log(
                    `[EnhanceCrop] No book details found for ISBN ${isbn}`,
                  );
                  return {
                    index,
                    book,
                    success: false,
                    reason: "no_book_details",
                  };
                }
              }
            } catch (enhancementError) {
              failureCount++;
              console.warn(
                `[EnhanceCrop] Book enhancement failed for ISBN ${isbn}:`,
                enhancementError,
              );
              return {
                index,
                book,
                success: false,
                reason: "enhancement_failed",
              };
            }
          } else {
            noIsbnCount++;
            return { index, book, success: false, reason: "no_isbn_available" };
          }
        } catch (err) {
          failureCount++;
          console.error(
            `[EnhanceCrop] Unexpected error processing book at index ${index}:`,
            err,
          );
          return { index, book, success: false, reason: "unexpected_error" };
        }
      },
    );

    const results = await enhancementPromises;
    const booksToUpdate: { index: number; book: Book }[] = [];

    results.forEach((result: PromiseSettledResult<any>, index: number) => {
      if (result.status === "fulfilled") {
        const { book, success, isbn, reason } = result.value;

        if (reason === "isbn_found_continue" && isbn) {
          booksToUpdate.push({
            index,
            book: {
              ...book,
              openLibraryData: {
                ...book.openLibraryData,
                Item_isbn: isbn,
              },
            },
          });
        } else if (success) {
          booksToUpdate.push({ index, book });
        }
      } else {
        console.error(
          `[EnhanceCrop] Promise rejected at index ${index}:`,
          result.reason,
        );
      }
    });

    // Apply updates to create final books array
    const finalBooks = [...crop.books];
    booksToUpdate.forEach(({ index, book }) => {
      finalBooks[index] = book;
    });

    const totalRateLimited =
      openLibraryRateLimitedCount + googleBooksRateLimitedCount;
    const totalFailed = noBarcodeCount + noIsbnCount + failureCount;

    let completionMessage = `${
      preferredSource.charAt(0).toUpperCase() + preferredSource.slice(1)
    } enhancement complete: `;

    if (successCount > 0) {
      const enhancedParts = [];
      if (openLibraryCount > 0)
        enhancedParts.push(`${openLibraryCount} OpenLibrary`);
      if (googleBooksCount > 0)
        enhancedParts.push(`${googleBooksCount} Google Books`);
      if (syndeticsCount > 0)
        enhancedParts.push(`${syndeticsCount} Syndetics covers`);
      completionMessage += `${successCount} enhanced (${enhancedParts.join(
        ", ",
      )})`;
    } else {
      completionMessage += `0 enhanced`;
    }

    if (skippedCount > 0) {
      completionMessage += `, ${skippedCount} skipped`;
    }

    if (totalFailed > 0) {
      const failedParts = [];
      if (noBarcodeCount > 0) failedParts.push(`${noBarcodeCount} no barcode`);
      if (noIsbnCount > 0) failedParts.push(`${noIsbnCount} no ISBN`);
      if (failureCount > 0) failedParts.push(`${failureCount} no results`);
      completionMessage += `, ${totalFailed} failed (${failedParts.join(
        ", ",
      )})`;
    }

    if (totalRateLimited > 0) {
      const rateLimitParts = [];
      if (openLibraryRateLimitedCount > 0)
        rateLimitParts.push(`${openLibraryRateLimitedCount} OpenLibrary`);
      if (googleBooksRateLimitedCount > 0)
        rateLimitParts.push(`${googleBooksRateLimitedCount} Google Books`);
      completionMessage += `, ${totalRateLimited} rate limited (${rateLimitParts.join(
        ", ",
      )})`;
    }

    const finalProgress = {
      cropId: crop.id,
      isEnhancing: false,
      totalBooks: crop.books.length,
      processedCount: crop.books.length,
      successCount,
      failureCount,
      skippedCount,
      noIsbnCount,
      noBarcodeCount,
      openLibraryCount,
      googleBooksCount,
      syndeticsCount,
      rateLimitedCount: totalRateLimited,
      openLibraryRateLimitedCount,
      googleBooksRateLimitedCount,
      lastMessage: completionMessage,
    };

    return { updatedBooks: finalBooks, finalProgress };
  }

  static async fetchGoogleBooksData(
    book: Book,
  ): Promise<{ updatedBook: Book; success: boolean }> {
    return await bookService.fetchPublicDataGoogle(book);
  }

  static async fetchPublicLibraryData(
    book: Book,
  ): Promise<{ updatedBook: Book; success: boolean }> {
    return await bookService.fetchPublicLibraryData(book);
  }
}
