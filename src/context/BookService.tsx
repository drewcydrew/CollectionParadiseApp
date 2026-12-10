import AsyncStorage from "@react-native-async-storage/async-storage";

import axios from "axios";
import { Book } from "../types/types";
import { PublicData } from "../types/types";
const GOOGLE_KEY = process.env.GOOGLE_BOOKS_KEY!;

interface IndustryIdentifier {
  type: string;
  identifier: string;
}

interface IsbnLookupResult {
  isbn: string;
  coverUrl?: string;
  source: "openlibrary" | "google";
}

// Book operations class
class BookService {
  /**
   * Fetch and attach a cover image for a book
   */
  async getBookCover(title: string, author: string): Promise<string | null> {
    try {
      // Try to get a cover URL from OpenLibrary using the title and author
      const coverUrl = await fetchOpenLibraryCover(title, author);

      if (!coverUrl) {
        return null;
      }

      return coverUrl;
    } catch (error) {
      console.error("Error fetching book cover:", error);
      return null;
    }
  }

  async fetchPublicDataGoogle(
    book: Book
  ): Promise<{ updatedBook: Book; success: boolean }> {
    try {
      const title = book.Title;
      const author = book.Author;

      if (!title) {
        console.log("Cannot fetch Google Books data: Title is required");
        return { updatedBook: book, success: false };
      }

      // Prepare query using title and author if available
      const cleanTitle = title.replace(/\/+$/, "").trim();
      let query = encodeURIComponent(`intitle:${cleanTitle}`);

      if (author) {
        // Format author name if it's in "Last, First" format
        let formattedAuthor = author;
        const parts = author.split(",").map((part) => part.trim());
        if (parts.length >= 2) {
          formattedAuthor = `${parts[1]} ${parts[0]}`;
        }
        query += encodeURIComponent(` inauthor:${formattedAuthor}`);
      }

      console.log(
        `Fetching Google Books data for "${title}" by ${author || "unknown"}`
      );
      console.log("Google Books API query:", query);

      // Make the API request
      const response = await fetch(
        `https://www.googleapis.com/books/v1/volumes?q=${query}&maxResults=1`
      );
      const data = await response.json();

      if (!data.items?.length) {
        console.log(`No Google Books data found for "${title}"`);
        return { updatedBook: book, success: false };
      }

      const volumeInfo = data.items[0].volumeInfo;

      // Extract cover image URL and ensure it uses HTTPS
      let coverUrl = volumeInfo.imageLinks?.thumbnail;
      if (coverUrl?.startsWith("http:")) {
        coverUrl = coverUrl.replace("http:", "https:");
      }

      // Extract ISBN information (prioritize ISBN-13 over ISBN-10)
      let isbn = null;
      if (
        volumeInfo.industryIdentifiers &&
        volumeInfo.industryIdentifiers.length > 0
      ) {
        // Try to find ISBN-13 first
        const isbn13 = volumeInfo.industryIdentifiers.find(
          (id: IndustryIdentifier) => id.type === "ISBN_13"
        );

        // Fall back to ISBN-10 if ISBN-13 not found
        const isbn10 = volumeInfo.industryIdentifiers.find(
          (id: IndustryIdentifier) => id.type === "ISBN_10"
        );

        // Use whichever ISBN was found, preferring ISBN-13
        isbn = isbn13?.identifier || isbn10?.identifier || null;

        if (isbn) {
          console.log(`Found ISBN: ${isbn} for "${title}"`);
        }
      }

      // Map Google Books data to our PublicData structure
      const googleData: PublicData = {
        Published_Date: volumeInfo.publishedDate,
        Publisher: volumeInfo.publisher,
        Author: volumeInfo.authors?.[0],
        Description: volumeInfo.description,
        Page_Count: volumeInfo.pageCount,
        Subjects: volumeInfo.categories,
        // Add the ISBN if found
        Item_isbn: isbn || undefined,
      };

      // Create updated book object with Google data
      const updatedBook: Book = {
        ...book,
        openLibraryData: {
          ...(book.openLibraryData || {}),
          ...googleData,
        },
      };

      // Add cover URL if one was found and book doesn't already have one
      if (coverUrl && !book.CoverURL) {
        updatedBook.CoverURL = coverUrl;
      }

      return { updatedBook, success: true };
    } catch (error) {
      console.error("Error fetching Google Books data:", error);
      return { updatedBook: book, success: false };
    }
  }

  /**
   * Fetch metadata from public libraries for a book
   */
  async fetchPublicLibraryData(
    book: Book
  ): Promise<{ updatedBook: Book; success: boolean }> {
    try {
      // Use author and title for lookup instead of ISBN
      const author = book.Author;
      const title = book.Title;

      if (!author || !title) {
        console.log("Cannot fetch metadata: Author and title are required");
        return { updatedBook: book, success: false };
      }

      console.log(`Fetching metadata for "${title}" by ${author}`);

      // Try to fetch book data using author and title
      const fetchedBook = await fetchBookByAuthorTitle(author, title);

      if (!fetchedBook) {
        console.log(`No public data found for "${title}" by ${author}`);
        return { updatedBook: book, success: false };
      }

      // Since fetchBookByAuthorTitle now returns a Book object with properly structured
      // openLibraryData, we can extract that data directly

      // Create or update the openLibraryData object by merging existing data with new data
      const updatedOpenLibraryData: PublicData = {
        ...(book.openLibraryData || {}),
        ...(fetchedBook.openLibraryData || {}),
      };

      // Update the book with the enriched data
      const updatedBook: Book = {
        ...book,
        openLibraryData: updatedOpenLibraryData,
      };

      // If we don't have a cover URL yet, try to get one from the fetched book
      if (!book.CoverURL && fetchedBook.CoverURL) {
        updatedBook.CoverURL = fetchedBook.CoverURL;
      }

      return { updatedBook, success: true };
    } catch (error) {
      console.error("Error fetching public library data:", error);
      return { updatedBook: book, success: false };
    }
  }
  /**
   * Apply a cover URL to a book and update OpenLibrary data if needed
   */
  updateBookWithCover(book: Book, coverUrl: string): Book {
    const updatedBook = { ...book, CoverURL: coverUrl };

    // If there's an openLibraryData object, update the Cover_ID
    if (updatedBook.openLibraryData) {
      // Extract cover ID from URL if possible
      const coverIdMatch = coverUrl.match(/\/([^\/]+)-[LMS]\.jpg$/);
      if (coverIdMatch && coverIdMatch[1]) {
        updatedBook.openLibraryData = {
          ...updatedBook.openLibraryData,
          Cover_ID: coverIdMatch[1],
        };
      }
    }

    return updatedBook;
  }
}

export const fetchOpenLibraryCover = async (
  title: string,
  author: string | null
): Promise<string | null> => {
  try {
    if (!title) return null;

    // Create search query with title and author if available
    const searchQuery = encodeURIComponent(`${title} ${author || ""}`);
    const cacheKey = `book_cover_${searchQuery}`; // Changed cache key prefix

    // Check cache first
    const cachedImage = await AsyncStorage.getItem(cacheKey);
    if (cachedImage && cachedImage !== "null") {
      console.log("Using cached Google Books cover");
      return cachedImage;
    }

    // Fetch from Google Books API if not in cache
    const apiKey = "AIzaSyATC0kIUD1ef_VVKXQUv4z3v06otT6M5h4";
    const apiUrl = `https://www.googleapis.com/books/v1/volumes?q=${searchQuery}&maxResults=1`;
    console.log("Fetching book cover from Google Books API:", apiUrl);

    const response = await fetch(apiUrl);
    const data = await response.json();

    // Extract thumbnail URL from the first result
    const thumbnail =
      data.items?.[0]?.volumeInfo?.imageLinks?.thumbnail || null;

    if (thumbnail) {
      // Make sure we use HTTPS
      const secureUrl = thumbnail.replace("http://", "https://");

      // Cache the result
      await AsyncStorage.setItem(cacheKey, secureUrl);
      return secureUrl;
    }

    // No cover found, cache null result to avoid repeated failed lookups
    await AsyncStorage.setItem(cacheKey, "null");
    return null;
  } catch (error) {
    console.error("Error fetching Google Books cover:", error);
    return null;
  }
};

/**
 * Look up the first ISBN by author + title, then (if no hit) by author only.
 * Preference order: ISBN-13 → ISBN-10.
 * Returns `null` when neither Open Library nor Google Books yields an ISBN.
 */
async function fetchIsbnByAuthorTitle(
  author: string,
  title: string
): Promise<IsbnLookupResult | null> {
  console.log(`\n📚 ISBN LOOKUP FOR: "${title}" by ${author}`);

  const pickIsbn = (isbns?: string[]) => {
    if (!isbns || isbns.length === 0) {
      console.log(`  - No ISBNs found in result`);
      return null;
    }

    console.log(`  - Available ISBNs: ${isbns.join(", ")}`);
    const isbn13 = isbns.find((x) => x.length === 13);
    const isbn10 = isbns.find((x) => x.length === 10);

    if (isbn13) {
      console.log(`  - Selected ISBN-13: ${isbn13} (preferred)`);
      return isbn13;
    } else if (isbn10) {
      console.log(`  - Selected ISBN-10: ${isbn10} (fallback)`);
      return isbn10;
    }

    console.log(`  - Selected first available ISBN: ${isbns[0]}`);
    return isbns[0] ?? null;
  };

  /* ------------ 1️⃣  Open Library ------------ */
  console.log(`\n[1/2] 📖 Trying OpenLibrary...`);

  const olSearch = async (qs: URLSearchParams) => {
    const queryUrl = `https://openlibrary.org/search.json?${qs.toString()}`;
    console.log(`  🔍 Query: ${queryUrl}`);

    try {
      const { data } = await axios.get(queryUrl, {
        timeout: 4_000,
        headers: {
          "User-Agent": "LibraryLookup/1.0 (andrewjovaras@gmail.com)",
        },
      });

      console.log(`  ✓ Got response with ${data.numFound || 0} results`);

      const doc = data.docs?.[0];
      if (!doc) {
        console.log(`  ❌ No results found`);
        return null;
      }

      console.log(
        `  ✓ Top result: "${doc.title}" by ${doc.author_name?.[0] || "Unknown"}`
      );

      const isbn = pickIsbn(doc?.isbn);
      if (!isbn) {
        console.log(`  ❌ No ISBN found in top result`);
        return null;
      }

      // Prefer an explicit cover ID, else build one from ISBN
      const coverUrl = doc?.cover_i
        ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`
        : `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg`;

      console.log(`  ✅ SUCCESS: Found ISBN ${isbn} via OpenLibrary`);
      console.log(`  📸 Cover URL: ${coverUrl}`);

      return { isbn, coverUrl, source: "openlibrary" } as IsbnLookupResult;
    } catch (error) {
      console.error(`  ❌ OpenLibrary query failed:`, error);
      return null;
    }
  };

  // (a) author + title; (b) author only
  // (a) author + title; (b) author only
  for (const query of [{ author, title }, { author }]) {
    // Create debug string to show what we're searching for
    const searchDesc = query.title
      ? `author="${query.author}" AND title="${query.title}"`
      : `author="${query.author}" (title omitted)`;
    console.log(`\n  🔎 Searching OpenLibrary with ${searchDesc}`);

    // Create a properly typed object with only defined properties
    const searchParams: Record<string, string> = {
      fields: "isbn,cover_i,title,author_name",
      limit: "1",
    };

    // Fix: Ensure title is properly added when it exists
    if (query.author) searchParams.author = query.author;
    if (query.title) searchParams.title = query.title;

    console.log("  ⚙️ Search params:", searchParams);

    const params = new URLSearchParams(searchParams);
    console.log("  📋 Final query string:", params.toString());

    const res = await olSearch(params);
    if (res) return res;
  }

  /* ------------ 2️⃣  Google Books fallback ------------ */
  console.log(`\n[2/2] 📚 Trying Google Books API...`);

  const gbSearch = async (q: string) => {
    const queryUrl = `https://www.googleapis.com/books/v1/volumes?q=${q}&maxResults=1`;
    console.log(`  🔍 Query: ${queryUrl}`);

    try {
      const { data } = await axios.get(`${queryUrl}&key=${GOOGLE_KEY}`, {
        timeout: 4_000,
      });

      if (!data.items || data.items.length === 0) {
        console.log(`  ❌ No results found`);
        return null;
      }

      const info = data.items[0]?.volumeInfo;
      if (!info) {
        console.log(`  ❌ Result missing volumeInfo`);
        return null;
      }

      console.log(
        `  ✓ Top result: "${info.title}" by ${info.authors?.[0] || "Unknown"}`
      );

      const identifiers: { type: string; identifier: string }[] =
        info.industryIdentifiers ?? [];

      console.log(`  - Available identifiers: ${JSON.stringify(identifiers)}`);

      const isbn =
        identifiers.find((id) => id.type === "ISBN_13")?.identifier ??
        identifiers.find((id) => id.type === "ISBN_10")?.identifier ??
        null;

      if (!isbn) {
        console.log(`  ❌ No ISBN found in Google Books result`);
        return null;
      }

      console.log(`  ✓ Selected ISBN: ${isbn}`);

      const coverUrl = info.imageLinks?.thumbnail?.replace("http:", "https:");
      console.log(`  📸 Cover URL: ${coverUrl || "None available"}`);

      console.log(`  ✅ SUCCESS: Found ISBN ${isbn} via Google Books`);
      return { isbn, coverUrl, source: "google" } as IsbnLookupResult;
    } catch (error) {
      console.error(`  ❌ Google Books query failed:`, error);
      return null;
    }
  };

  // (a) author + title; (b) author only
  const fullQuery = `intitle:${encodeURIComponent(
    title
  )}+inauthor:${encodeURIComponent(author)}`;
  const authorQuery = `inauthor:${encodeURIComponent(author)}`;

  for (const q of [fullQuery, authorQuery]) {
    const searchDesc = q === fullQuery ? `title AND author` : `author only`;
    console.log(`\n  🔎 Searching Google Books with ${searchDesc}`);

    const res = await gbSearch(q);
    if (res) return res;
  }

  console.log(
    `\n❌ ISBN LOOKUP FAILED: No ISBN found for "${title}" by ${author}`
  );
  return null;
}

/**
 * Look up a book by author and title, first finding its ISBN, then fetching full details.
 * Returns null if no match is found or if an error occurs during lookup.
 */
export async function fetchBookByAuthorTitle(
  author: string,
  title: string
): Promise<Book | null> {
  try {
    // Step 1: Find the ISBN using existing function
    console.log(`Looking up ISBN for "${title}" by ${author}...`);
    const isbnResult = await fetchIsbnByAuthorTitle(author, title);

    // If no ISBN found, return null
    if (!isbnResult) {
      console.log(`No ISBN found for "${title}" by ${author}`);
      return null;
    }

    console.log(
      `Found ISBN ${isbnResult.isbn} for "${title}" by ${author}, fetching full details...`
    );

    // Step 2: Use the ISBN to fetch complete book details as a Book object
    const book = await fetchBookByIsbn(isbnResult.isbn);

    // If no details found even with ISBN, return null with a message
    if (!book) {
      console.log(
        `Found ISBN ${isbnResult.isbn} but couldn't fetch full details`
      );
      return null;
    }

    // Return the complete book details
    return book;
  } catch (error) {
    console.error(`Error fetching book by author/title:`, error);
    return null;
  }

  /**
   * Simple function to lookup an ISBN by author and title.
   * Returns the ISBN string if found, or null if not found.
   */
  async function fetchISBN(
    author: string,
    title: string
  ): Promise<string | null> {
    try {
      console.log(`Looking up ISBN for "${title}" by ${author}...`);

      // Use the existing function but extract just the ISBN
      const result = await fetchIsbnByAuthorTitle(author, title);

      if (result) {
        console.log(`Found ISBN: ${result.isbn}`);
        return result.isbn;
      } else {
        console.log(`No ISBN found for "${title}" by ${author}`);
        return null;
      }
    } catch (error) {
      console.error(`Error fetching ISBN for "${title}" by ${author}:`, error);
      return null;
    }
  }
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

// Export a singleton instance
export const bookService = new BookService();
