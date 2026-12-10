// utils/bookLookup.ts
import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Book } from "../types/types";
import { bookService } from "../context/BookService";
import { API_BASE_URL, SERVERLESS_URL, mapItemFields } from "../api/utils";

interface IsbnLookupResult {
  isbn: string;
  coverUrl?: string;
  source: "openlibrary" | "google";
}

export async function fetchBookByIsbn(isbn: string): Promise<Book | null> {
  // First try OpenLibrary
  try {
    const query = `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`;
    console.log("Open Library query:", query);
    const ol = await axios.get(query, {
      timeout: 4_000,
      headers: {
        "User-Agent": "LibraryLookup/1.0 (andrewjovaras@gmail.com)",
      },
    });
    const entry = ol.data[`ISBN:${isbn}`];
    if (entry?.title) {
      let subjects: string[] = [];
      try {
        subjects = Array.isArray(entry.subjects)
          ? entry.subjects.map((s: any) => s.name || String(s)).filter(Boolean)
          : [];
      } catch (e) {
        console.error("Error mapping subjects:", e);
      }

      // Check if there's a valid cover image
      const coverExists = entry.cover?.large || entry.cover?.medium;
      const coverUrl = coverExists
        ? entry.cover.large || entry.cover.medium
        : `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg`;

      // Extract cover ID if available
      const coverIdMatch = coverUrl.match(/\/b\/id\/(\d+)-L\.jpg$/);
      const coverId = coverIdMatch?.[1];

      // Create book object directly
      const book: Book = {
        Title: entry.title,
        Author: entry.authors?.[0]?.name || "",
        CoverURL: coverUrl,
        //Item_isbn: isbn,
        notes: entry.notes,
        status: "Unknown",

        // Create the openLibraryData structure directly
        openLibraryData: {
          Item_isbn: isbn,
          ID: entry.identifiers?.openlibrary?.[0],
          Edition_Key: entry.key,
          Work_Key: entry.works?.[0]?.key,
          Cover_ID: coverId,
          Published_Date: entry.publish_date,
          Publisher: entry.publishers?.[0]?.name,
          Author: entry.authors?.[0]?.name,
          Subjects: subjects,
          Description: entry.subtitle || entry.notes,
          Page_Count: entry.number_of_pages,
        },
      };

      return book;
    }
  } catch (error) {
    console.error("Error fetching from OpenLibrary:", error);
    /* swallow – we'll fall back */
  }

  // If OpenLibrary fails, fall back to Google Books
  try {
    const gb = await axios.get(
      `https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}`,
      { timeout: 4_000 }
    );
    const volume = gb.data.items?.[0]?.volumeInfo;
    if (volume) {
      console.log("Google query succeeded for full book data");

      // Create book object directly from Google Books data
      const book: Book = {
        Title: volume.title,
        Author: volume.authors?.[0] || "",
        CoverURL: volume.imageLinks?.thumbnail?.replace("http:", "https:"),
        //Item_isbn: isbn,
        notes: volume.description,
        status: "Unknown",

        // Create openLibraryData with Google Books data
        openLibraryData: {
          Item_isbn: isbn,
          Published_Date: volume.publishedDate,
          Publisher: volume.publisher,
          Author: volume.authors?.join(", "),
          Description: volume.description,
          Page_Count: volume.pageCount,
        },
      };

      return book;
    }
  } catch (err: any) {
    if (err.response?.status === 429) {
      console.error("Google Books API rate limit reached");
      // Would implement exponential back-off or queue for later retry in production
    } else {
      console.error("Error fetching from Google Books:", err);
    }
  }

  // If all methods fail, return null
  return null;
}
export const fetchBookByLibraryCode = async (
  barcode: string
): Promise<Book> => {
  // Validate input
  if (!barcode || barcode.trim() === "") {
    // Create minimal book instead of throwing error
    return createMinimalBook("Invalid barcode provided", barcode);
  }

  try {
    // Make the API request using axios
    const networkQuery = `${SERVERLESS_URL}/booklookupdetails?barcode=${encodeURIComponent(
      barcode
    )}`;

    console.log("Fetching book details from API:", networkQuery);
    const response = await axios.get(
      `${SERVERLESS_URL}/booklookupdetails?barcode=${encodeURIComponent(
        barcode
      )}`,
      {
        timeout: 5000,
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
      }
    );

    // Check for API error response
    if (response.data?.error) {
      // Instead of throwing, log and continue to fallback
      console.log(`API reported an issue: ${response.data.error}`);
      return handleFallbackStrategies(barcode);
    }

    // Map the item fields to ensure consistency
    const libraryItem = mapItemFields(response.data.item);

    // Create initial Book object from the library data
    const book: Book = {
      // Core book properties
      Title:
        libraryItem.humeLibraryData?.catalog_title || `Library Item ${barcode}`,
      Author: libraryItem.humeLibraryData?.catalog_author || "Unknown Author",
      status: "Found",

      // Store all library-specific data in the humeLibraryData property
      humeLibraryData: {
        item_library_code: libraryItem.humeLibraryData?.item_library_code,
        item_barcode: libraryItem.humeLibraryData?.item_barcode || barcode,
        item_call_number:
          libraryItem.humeLibraryData?.item_call_number ||
          response.data.callNumber,
        item_collection: libraryItem.humeLibraryData?.item_collection,
        item_type: libraryItem.humeLibraryData?.item_type,
        item_status: libraryItem.humeLibraryData?.item_status,

        // Catalog information
        catalog_title: libraryItem.humeLibraryData?.catalog_title,
        catalog_author: libraryItem.humeLibraryData?.catalog_author,

        // Categories
        item_category1: libraryItem.humeLibraryData?.item_category1,
        item_category2: libraryItem.humeLibraryData?.item_category2,
        item_category3: libraryItem.humeLibraryData?.item_category3,
        item_category4: libraryItem.humeLibraryData?.item_category4,
        item_category5: libraryItem.humeLibraryData?.item_category5,

        // Dates and usage
        item_created_date: libraryItem.humeLibraryData?.item_created_date,
        item_last_activity_date:
          libraryItem.humeLibraryData?.item_last_activity_date,
        item_legacy_total_charges:
          libraryItem.humeLibraryData?.item_legacy_total_charges,
      },
    };

    // ENHANCE: Try to enrich the book with Google Books data
    console.log("Enhancing library book with Google Books data...");
    try {
      // Use the bookService to fetch Google Books data
      const { updatedBook, success } = await bookService.fetchPublicDataGoogle(
        book
      );

      if (success) {
        console.log("Successfully enhanced book with Google Books data");
        return updatedBook;
      } else {
        console.log("No Google Books data found, using library data only");
      }
    } catch (googleError) {
      console.warn("Could not fetch Google Books data:", googleError);
      // Continue with just the library data
    }

    // If we have an ISBN, also try OpenLibrary as a fallback
    if (libraryItem.openLibraryData?.Item_isbn) {
      try {
        const olBook = await fetchBookByIsbn(
          libraryItem.openLibraryData?.Item_isbn
        );
        if (olBook) {
          // Merge OpenLibrary data
          book.openLibraryData = olBook.openLibraryData;
          book.CoverURL = olBook.CoverURL || book.CoverURL;
          book.notes = olBook.notes || book.notes;
        }
      } catch (error) {
        console.log("Could not fetch additional OpenLibrary data:", error);
        // Continue with just the enhanced book data
      }
    }

    return book;
  } catch (error: any) {
    // Change error to info log
    console.log("Library lookup incomplete, trying alternative sources");

    return handleFallbackStrategies(barcode);
  }
};

// Helper function to handle fallback strategies
const handleFallbackStrategies = async (barcode: string): Promise<Book> => {
  // FALLBACK 1: Try to treat the barcode as an ISBN if it looks like one
  if (barcode.length >= 10 && /^(97(8|9))?\d{9}[\dX]$/.test(barcode)) {
    try {
      console.log(`Barcode ${barcode} looks like an ISBN, trying ISBN lookup`);
      const isbnBook = await fetchBookByIsbn(barcode);
      if (isbnBook) {
        console.log("Successfully found book via ISBN lookup");
        // Add the barcode to the data so we can reference it
        return {
          ...isbnBook,
          status: "Unknown",
          humeLibraryData: {
            ...isbnBook.humeLibraryData,
            item_barcode: barcode,
          },
        };
      }
    } catch (isbnError) {
      console.log("ISBN lookup didn't find a match");
    }
  }

  // FALLBACK 2: Create a minimal book entry with just the barcode
  return createMinimalBook("Book not found in library system", barcode);
};

// Helper function to create a minimal book and enhance it if possible
const createMinimalBook = async (
  reason: string,
  barcode: string
): Promise<Book> => {
  console.log(`Creating minimal book entry: ${reason}`);

  const minimalBook: Book = {
    Title: `Library Item (${barcode})`,
    Author: "Unknown",
    status: "Unknown",
    humeLibraryData: {
      item_barcode: barcode,
    },
    notes: `This item was recorded with barcode only. ${reason}. You can edit details later.`,
  };

  // Try to enhance with Google search by barcode
  try {
    const { updatedBook, success } = await bookService.fetchPublicDataGoogle(
      minimalBook
    );
    if (success) {
      console.log("Enhanced minimal book with Google Books data");
      return {
        ...updatedBook,
        status: "Unknown", // Keep partial status even with Google data
        notes: updatedBook.notes || minimalBook.notes,
      };
    }
  } catch (enhanceError) {
    console.log("Could not enhance minimal book");
  }

  return minimalBook;
};
