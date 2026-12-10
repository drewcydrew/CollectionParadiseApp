import axios from "axios";
import { applyCoverImageSizeToUrl } from "../../api/coverImageUrl";
import { Item } from "../../types/types";
import { mapItemFields } from "../../api/utils";
import { Book } from "../../types/types";
import { getCollectionsInGroup } from "../../utils/collectionGroupings";

/**
 * Interface for the detailed book response
 */
export interface BookDetailResponse {
  item: any;
  barcode: string;
  callNumber: string;
  error?: string;
}

/**
 * Interface for the book status response
 */
export interface BookStatusResponse {
  barcode: string;
  title: string;
  status: string;
  location: {
    library: string;
    collection: string;
  };
  metrics: {
    age_years: number;
    inactive_months: number;
    total_charges: number;
  };
  dates: {
    created: string;
    last_activity: string;
  };
}

/**
 * Fetches detailed information for a book by its barcode
 * @param {string} apiBaseUrl - The base URL for the API endpoint
 * @param {string} barcode - The barcode of the book to fetch
 * @returns {Promise<Book>} A promise that resolves to the book details
 * @throws Will throw an error if the barcode is empty or if the request fails
 */
export const fetchBook = async (
  apiBaseUrl: string,
  barcode: string,
): Promise<Book> => {
  // Validate input
  if (!barcode || barcode.trim() === "") {
    throw new Error("Barcode is required");
  }

  console.log(
    `${apiBaseUrl}/bookLookup/details?barcode=${encodeURIComponent(barcode)}`,
  );

  try {
    // Make the API request using axios instead of fetch
    const response = await axios.get(
      `${apiBaseUrl}/bookLookup/details?barcode=${encodeURIComponent(barcode)}`,
      {
        timeout: 5000,
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
      },
    );

    const data: BookDetailResponse = response.data;

    // If the API returns an error object, throw it
    if (data && data.error) {
      throw new Error(data.error);
    }

    // Map the item fields to ensure consistency
    return mapItemFields(data.item);
  } catch (error: any) {
    // Improved error handling like in openLibrary
    if (error.response) {
      // The request was made and the server responded with a status code outside of 2xx
      console.error(
        `API error ${error.response.status}: ${
          error.response.data?.message || error.message
        }`,
      );
      throw new Error(
        `Failed to fetch book: ${error.response.data?.message || error.message}`,
      );
    } else if (error.request) {
      // The request was made but no response was received
      console.error("No response received from server:", error.request);
      throw new Error("Server did not respond. Please try again later.");
    } else {
      // Something happened in setting up the request
      console.error("Error setting up request:", error.message);
      throw error;
    }
  }
};

/**
 * Fetches the status information for a book by its barcode
 * @param {string} apiBaseUrl - The base URL for the API endpoint
 * @param {string} barcode - The barcode of the book to fetch status for
 * @returns {Promise<BookStatusResponse>} A promise that resolves to the book status
 * @throws Will throw an error if the barcode is empty or if the request fails
 */
export const fetchBookStatus = async (
  apiBaseUrl: string,
  barcode: string,
): Promise<BookStatusResponse> => {
  // Validate input
  if (!barcode || barcode.trim() === "") {
    throw new Error("Barcode is required");
  }

  try {
    // Make the API request using axios
    const response = await axios.get(
      `${apiBaseUrl}/bookLookup/status?barcode=${encodeURIComponent(barcode)}`,
      {
        timeout: 5000,
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
      },
    );

    const data = response.data;

    // If the API returns an error object, throw it
    if (data && data.error) {
      throw new Error(data.error);
    }

    return data as BookStatusResponse;
  } catch (error: any) {
    // Similar error handling as fetchBook
    if (error.response) {
      console.error(
        `API error ${error.response.status}: ${
          error.response.data?.message || error.message
        }`,
      );
      throw new Error(
        `Failed to fetch book status: ${
          error.response.data?.message || error.message
        }`,
      );
    } else if (error.request) {
      console.error("No response received from server:", error.request);
      throw new Error("Server did not respond. Please try again later.");
    } else {
      console.error("Error setting up request:", error.message);
      throw error;
    }
  }
};

/**
 * Checks if a book exists by barcode without fetching full details
 * @param {string} apiBaseUrl - The base URL for the API endpoint
 * @param {string} barcode - The barcode to check
 * @returns {Promise<boolean>} A promise that resolves to true if the book exists
 */
export const checkBookExists = async (
  apiBaseUrl: string,
  barcode: string,
): Promise<boolean> => {
  try {
    // Validate input
    if (!barcode || barcode.trim() === "") {
      return false;
    }

    // Try to fetch the book status using axios (lighter than full details)
    const response = await axios.get(
      `${apiBaseUrl}/bookLookup/status?barcode=${encodeURIComponent(barcode)}`,
      {
        timeout: 3000,
        validateStatus: (status) => {
          // Consider 404 as a valid response for this function
          return (status >= 200 && status < 300) || status === 404;
        },
      },
    );

    // If status is 404, book doesn't exist
    if (response.status === 404) {
      return false;
    }

    // If we got here, the book exists
    return true;
  } catch (error) {
    console.error("Error checking if book exists:", error);
    return false;
  }
};

export interface BookSearchParams {
  author?: string;
  title?: string;
  libraryCode?: string;
  collectionCode?: string;
  sortBy?:
    "total_checkouts" | "last_activity" | "created_date" | "title" | "author";
  sortOrder?: "ASC" | "DESC";
}

/**
 * Updated interface for book search response
 */
export interface BookSearchResponse {
  count: number;
  search: {
    author: string | null;
    title: string | null;
    libraryCode: string | null;
    collectionCode: string | null;
    sortBy?: string;
    sortOrder?: string;
  };
  validSortOptions?: {
    sortBy: string[];
    sortOrder: string[];
    examples?: string[];
  };
  results: any[];
  error?: string;
}

/**
 * Searches for books by author, title, library code, and/or collection code
 * @param {string} serverlessUrl - The base URL for the serverless API endpoint
 * @param {BookSearchParams} params - Search parameters
 * @returns {Promise<BookSearchResponse>} A promise that resolves to the search results
 * @throws Will throw an error if the request fails
 */
export const searchBooks = async (
  serverlessUrl: string,
  params: BookSearchParams,
): Promise<BookSearchResponse> => {
  const { author, title, libraryCode, collectionCode, sortBy, sortOrder } =
    params;

  try {
    // Build query parameters
    const queryParams = new URLSearchParams();
    if (author && author.trim() !== "") {
      queryParams.append("author", author.trim());
    }
    if (title && title.trim() !== "") {
      queryParams.append("title", title.trim());
    }
    if (libraryCode && libraryCode.trim() !== "") {
      queryParams.append("libraryCode", libraryCode.trim());
    }

    // Handle collectionCode with group unpacking
    if (
      collectionCode &&
      collectionCode.trim() !== "" &&
      collectionCode !== "ALL" &&
      collectionCode !== "ALL_COLLECTIONS"
    ) {
      // Check if it's a collection group
      if (collectionCode.startsWith("GROUP_")) {
        const groupName = collectionCode
          .replace("GROUP_", "")
          .replace(/_/g, " ");
        const collectionsInGroup = getCollectionsInGroup(groupName);

        if (collectionsInGroup.length > 0) {
          queryParams.append("collectionCode", collectionsInGroup.join(","));
        }
      } else {
        queryParams.append("collectionCode", collectionCode.trim());
      }
    }

    // Add sorting parameters
    if (sortBy) {
      queryParams.append("sortBy", sortBy);
    }
    if (sortOrder) {
      queryParams.append("sortOrder", sortOrder);
    }

    // Build the complete URL
    const fullUrl = `${serverlessUrl}/booksearch?${queryParams.toString()}`;

    // Make the API request using axios
    const response = await axios.get(fullUrl, {
      timeout: 10000, // Slightly longer timeout for search operations
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      validateStatus: (status) => {
        // Accept both success and 404 as valid responses
        return (status >= 200 && status < 300) || status === 404;
      },
    });

    const data = response.data;

    // Handle 404 response (no books found)
    if (response.status === 404) {
      return {
        count: 0,
        search: {
          author: author || null,
          title: title || null,
          libraryCode: libraryCode || null,
          collectionCode: collectionCode || null,
          sortBy: sortBy || undefined,
          sortOrder: sortOrder || undefined,
        },
        results: [],
      };
    }

    // If the API returns an error object in success response, throw it
    if (data && data.error && response.status !== 404) {
      throw new Error(data.error);
    }

    return data as BookSearchResponse;
  } catch (error: any) {
    // Log the error details
    console.error(`Search request failed:`, error);

    // Consistent error handling pattern
    if (error.response) {
      // The request was made and the server responded with a status code outside of 2xx
      console.error(
        `API error ${error.response.status}: ${
          error.response.data?.message ||
          error.response.data?.error ||
          error.message
        }`,
      );

      // Special handling for 404 - no books found (fallback in case validateStatus didn't catch it)
      if (error.response.status === 404) {
        return {
          count: 0,
          search: {
            author: author || null,
            title: title || null,
            libraryCode: libraryCode || null,
            collectionCode: collectionCode || null,
          },
          results: [],
        };
      }

      throw new Error(
        `Search failed: ${
          error.response.data?.error ||
          error.response.data?.message ||
          error.message
        }`,
      );
    } else if (error.request) {
      // The request was made but no response was received
      console.error("No response received from server:", error.request);
      throw new Error("Server did not respond. Please try again later.");
    } else {
      // Something happened in setting up the request
      console.error("Error setting up the request:", error.message);
      throw error;
    }
  }
};

/**
 * Interface for the bulk book lookup response
 */
export interface BulkBookLookupResponse {
  found: any[];
  notFound: string[];
  errors: { barcode: string; error: string }[];
  summary: {
    total: number;
    found: number;
    notFound: number;
    errors: number;
  };
}

/**
 * Fetches multiple books by their barcodes in a single request
 * @param {string} serverlessUrl - The base URL for the API endpoint
 * @param {string[]} barcodes - Array of barcodes to fetch
 * @returns {Promise<Book[]>} A promise that resolves to an array of book details
 * @throws Will throw an error if the barcodes array is empty or if the request fails
 */
export const getBooksByBarcodes = async (
  serverlessUrl: string,
  barcodes: string[],
): Promise<Book[]> => {
  // Validate input
  if (!barcodes || barcodes.length === 0) {
    throw new Error("At least one barcode is required");
  }

  // Filter out empty/invalid barcodes
  const validBarcodes = barcodes
    .filter((barcode) => barcode && barcode.trim() !== "")
    .map((barcode) => barcode.trim());

  if (validBarcodes.length === 0) {
    throw new Error("No valid barcodes provided");
  }

  try {
    const url = `${serverlessUrl}/barcodeLookup?barcodes=${encodeURIComponent(validBarcodes.join(","))}`;

    console.log("[getBooksByBarcodes]", url);

    const response = await axios.get(url, {
      timeout: 10000,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
    });

    const data = response.data;

    // If the API returns an error object, throw it
    if (data && data.error) {
      throw new Error(data.error);
    }

    // Handle the specific structure returned by the barcodeLookup endpoint
    let itemsArray: any[] = [];

    if (data.results && Array.isArray(data.results)) {
      // Extract items from the nested structure: results[].items[]
      // Also inject the best ISBN from results[].isbns[] onto each item so that
      // mapItemFields can pick it up via item["isbn"].
      itemsArray = data.results.flatMap((result: any) => {
        if (result.items && Array.isArray(result.items)) {
          // Pick the best ISBN: prefer a clean value (no parenthetical suffix) first
          let bestIsbn: string | undefined;
          if (
            result.isbns &&
            Array.isArray(result.isbns) &&
            result.isbns.length > 0
          ) {
            const cleanIsbn = result.isbns.find(
              (entry: any) => entry.isbn && !/\(/.test(entry.isbn),
            );
            bestIsbn = (cleanIsbn ?? result.isbns[0])?.isbn ?? undefined;
          }

          return result.items.map((item: any) =>
            bestIsbn ? { ...item, isbn: bestIsbn } : item,
          );
        }
        return [];
      });
    } else if (data.found && Array.isArray(data.found)) {
      // Fallback: If response has a 'found' property with array of items
      itemsArray = data.found;
    } else if (Array.isArray(data)) {
      // Fallback: If response is directly an array of items
      itemsArray = data;
    } else if (data.items && Array.isArray(data.items)) {
      // Fallback: If response has an 'items' property with array
      itemsArray = data.items;
    } else {
      // If we can't find a recognizable array structure, return empty array
      console.warn("Unexpected response structure from barcode lookup:", data);
      return [];
    }

    // Map the items to Book objects using the same pattern as fetchWeedingResults
    const books: Book[] = itemsArray.map((item) => {
      try {
        const book = mapItemFields(item);

        // Mirror AddBook: if the item has an isbn, pre-populate CoverURL and dataSource
        // mapItemFields already sets openLibraryData.Item_isbn from item["isbn"], so we
        // just need to construct the cover URL from the same value.
        const isbn = book.openLibraryData?.Item_isbn;
        if (isbn) {
          book.CoverURL = applyCoverImageSizeToUrl(
            `${serverlessUrl}/coverimages?isbn=${encodeURIComponent(isbn)}`,
            "medium",
          );
          book.dataSource = "syndetics";
        }

        return book;
      } catch (mappingError) {
        console.warn("Error mapping book item:", item, mappingError);
        // Return a basic book structure if mapping fails
        return {
          Title: item.catalog_title || item.title || "Unknown Title",
          Author: item.catalog_author || item.author || "Unknown Author",
          notes: "",
          status: undefined,
          humeLibraryData: item,
        };
      }
    });

    return books;
  } catch (error: any) {
    if (error.response) {
      console.error(
        `[getBooksByBarcodes] API error ${error.response.status}:`,
        error.response.data,
      );
      throw new Error(
        `Barcode lookup failed (${error.response.status}): ${
          error.response.data?.error || error.message
        }`,
      );
    } else if (error.request) {
      console.error(
        "[getBooksByBarcodes] No response received:",
        error.message,
      );
      throw new Error("Server did not respond. Please try again later.");
    } else {
      console.error("[getBooksByBarcodes] Request error:", error.message);
      throw error;
    }
  }
};

/**
 * Looks up books by ISBN via the isbnSearch endpoint.
 *
 * The endpoint JOINs the ISBN table to the library book table and returns
 * full book rows (same columns as barcodeLookup), so mapItemFields handles
 * the mapping identically.  Multiple library copies of the same title are
 * deduplicated so only one Book per scanned ISBN is returned.
 *
 * @param serverlessUrl - Base URL for the serverless API
 * @param isbn          - A single ISBN string (e.g. "9780141439518")
 * @returns             - Promise resolving to an array of Book objects (may be empty)
 */
export const getBooksByIsbn = async (
  serverlessUrl: string,
  isbn: string,
): Promise<Book[]> => {
  if (!isbn || isbn.trim() === "") {
    throw new Error("ISBN is required");
  }

  const cleanIsbn = isbn.trim();

  try {
    const url = `${serverlessUrl}/isbnSearch?isbn=${encodeURIComponent(cleanIsbn)}`;
    console.log("[getBooksByIsbn]", url);

    const response = await axios.get(url, {
      timeout: 10000,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
    });

    const data = response.data;

    if (data && data.error) {
      throw new Error(data.error);
    }

    const items: any[] = Array.isArray(data.items) ? data.items : [];

    if (items.length === 0) {
      return [];
    }

    // Deduplicate by catalog_title + catalog_author so scanning a single ISBN
    // doesn't add multiple copies of the same title (one per library copy).
    const seen = new Set<string>();
    const uniqueItems = items.filter((item) => {
      const key = `${item.catalog_title ?? ""}|${item.catalog_author ?? ""}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    const books: Book[] = uniqueItems.map((item) => {
      try {
        const book = mapItemFields(item);

        // item already has isbn from the JOIN; mapItemFields sets
        // openLibraryData.Item_isbn from it, so we just build the cover URL.
        const resolvedIsbn = book.openLibraryData?.Item_isbn ?? cleanIsbn;
        book.CoverURL = applyCoverImageSizeToUrl(
          `${serverlessUrl}/coverimages?isbn=${encodeURIComponent(resolvedIsbn)}`,
          "medium",
        );
        book.dataSource = "syndetics";

        return book;
      } catch (mappingError) {
        console.warn(
          "[getBooksByIsbn] Error mapping item:",
          item,
          mappingError,
        );
        return {
          Title: item.catalog_title || item.title || "Unknown Title",
          Author: item.catalog_author || item.author || "Unknown Author",
          notes: "",
          status: undefined,
          openLibraryData: { Item_isbn: cleanIsbn },
          humeLibraryData: item,
        };
      }
    });

    return books;
  } catch (error: any) {
    if (error.response) {
      console.error(
        `[getBooksByIsbn] API error ${error.response.status}:`,
        error.response.data,
      );
      throw new Error(
        `ISBN lookup failed (${error.response.status}): ${
          error.response.data?.error || error.message
        }`,
      );
    } else if (error.request) {
      console.error("[getBooksByIsbn] No response received:", error.message);
      throw new Error("Server did not respond. Please try again later.");
    } else {
      console.error("[getBooksByIsbn] Request error:", error.message);
      throw error;
    }
  }
};
