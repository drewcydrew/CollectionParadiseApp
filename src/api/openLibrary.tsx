// utils/bookLookup.ts
import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";

const GOOGLE_KEY = process.env.GOOGLE_BOOKS_KEY!;

export interface BookMeta {
  title: string;
  authors: string[];
  description?: string;
  pageCount?: number;
  published?: string;
  coverUrl?: string;
  source: "openlibrary" | "google";

  openLibraryId?: string;
  openLibraryEditionKey?: string;
  openLibraryWorkKey?: string;
  openLibraryCoverId?: string;
  openLibraryPublisher?: string;
  openLibraryAuthor?: string;
  openLibraryPublishDate?: string;
  openLibrarySubjects?: string[];
  openLibraryPageCount?: number;
  openLibrarySource?: "openlibrary" | "google" | null;
  openLibraryDescription?: string;
}

export interface IsbnLookupResult {
  isbn: string;
  coverUrl?: string;
  source: "openlibrary" | "google";
}

export async function fetchBookByIsbn(isbn: string): Promise<BookMeta | null> {
  let bookData: BookMeta | null = null;
  let hasCover = false;

  // 1️⃣ try Open Library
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

      // Check if there's a valid cover image by looking at entry.cover
      const coverExists = entry.cover?.large || entry.cover?.medium;

      bookData = {
        title: entry.title,
        authors: entry.authors?.map((a: any) => a.name) ?? [],
        description: entry.notes,
        published: entry.publish_date,
        pageCount: entry.number_of_pages,
        coverUrl: coverExists
          ? entry.cover.large || entry.cover.medium
          : `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg`,
        source: "openlibrary",

        openLibraryId: entry.identifiers?.openlibrary?.[0],
        openLibraryEditionKey: entry.key,
        openLibraryWorkKey: entry.works?.[0]?.key,
        openLibraryCoverId: entry.cover?.large?.match(
          /\/b\/id\/(\d+)-L\.jpg$/
        )?.[1],
        openLibraryPublisher: entry.publishers?.[0]?.name,
        openLibraryPublishDate: entry.publish_date,
        openLibrarySubjects: subjects,
        openLibraryPageCount: entry.number_of_pages,
        openLibrarySource: "openlibrary",
        openLibraryAuthor: entry.authors?.[0]?.name,
        openLibraryDescription: entry.subtitle,
      };

      // Check if we need to look for a cover image fallback
      hasCover = coverExists;
    }
  } catch (error) {
    console.error("Error fetching from OpenLibrary:", error);
    /* swallow – we'll fall back */
  }

  // 3️⃣ If we still don't have data, fall back to full Google Books lookup
  if (!bookData) {
    try {
      const gb = await axios.get(
        `https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}`,
        { timeout: 4_000 }
      );
      const volume = gb.data.items?.[0]?.volumeInfo;
      if (volume) {
        console.log("Google query succeeded for full book data");
        return {
          title: volume.title,
          authors: volume.authors ?? [],
          description: volume.description,
          published: volume.publishedDate,
          pageCount: volume.pageCount,
          coverUrl: volume.imageLinks?.thumbnail?.replace("http:", "https:"),
          source: "google",
        };
      }
    } catch (err: any) {
      if (err.response?.status === 429) {
        // implement exponential back-off or queue for later retry
      }
    }
  }

  return bookData;
}

/**
 * Look up the first ISBN by author + title, then (if no hit) by author only.
 * Preference order: ISBN-13 → ISBN-10.
 * Returns `null` when neither Open Library nor Google Books yields an ISBN.
 */
export async function fetchIsbnByAuthorTitle(
  author: string,
  title: string
): Promise<IsbnLookupResult | null> {
  const pickIsbn = (isbns?: string[]) =>
    isbns?.find((x) => x.length === 13) ?? isbns?.[0] ?? null;

  /* ------------ 1️⃣  Open Library ------------ */
  const olSearch = async (qs: URLSearchParams) => {
    const { data } = await axios.get(
      `https://openlibrary.org/search.json?${qs.toString()}`,
      {
        timeout: 4_000,
        headers: {
          "User-Agent": "LibraryLookup/1.0 (andrewjovaras@gmail.com)",
        },
      }
    );
    const doc = data.docs?.[0];
    const isbn = pickIsbn(doc?.isbn);
    if (!isbn) return null;

    // Prefer an explicit cover ID, else build one from ISBN
    const coverUrl = doc?.cover_i
      ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`
      : `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg`;

    return { isbn, coverUrl, source: "openlibrary" } as IsbnLookupResult;
  };

  // (a) author + title; (b) author only
  for (const query of [{ author, title }, { author }]) {
    // Create a properly typed object with only defined properties
    const searchParams: Record<string, string> = {
      fields: "isbn,cover_i",
      limit: "1",
    };

    // Only add properties that exist
    if (query.author) searchParams.author = query.author;
    if ("title" in query && query.title) searchParams.title = query.title;

    const params = new URLSearchParams(searchParams);
    const res = await olSearch(params);
    if (res) return res;
  }

  /* ------------ 2️⃣  Google Books fallback ------------ */
  const gbSearch = async (q: string) => {
    const { data } = await axios.get(
      `https://www.googleapis.com/books/v1/volumes?q=${q}&maxResults=1&key=${GOOGLE_KEY}`,
      { timeout: 4_000 }
    );
    const info = data.items?.[0]?.volumeInfo;
    if (!info) return null;

    const identifiers: { type: string; identifier: string }[] =
      info.industryIdentifiers ?? [];
    const isbn =
      identifiers.find((id) => id.type === "ISBN_13")?.identifier ??
      identifiers.find((id) => id.type === "ISBN_10")?.identifier ??
      null;
    if (!isbn) return null;

    const coverUrl = info.imageLinks?.thumbnail?.replace("http:", "https:");
    return { isbn, coverUrl, source: "google" } as IsbnLookupResult;
  };

  // (a) author + title; (b) author only
  const fullQuery =
    `intitle:${encodeURIComponent(title)}+` +
    `inauthor:${encodeURIComponent(author)}`;
  for (const q of [fullQuery, `inauthor:${encodeURIComponent(author)}`]) {
    const res = await gbSearch(q);
    if (res) return res;
  }

  return null;
}

/**
 * Look up a book by author and title, first finding its ISBN, then fetching full details.
 * Returns null if no match is found or if an error occurs during lookup.
 */
export async function fetchBookByAuthorTitle(
  author: string,
  title: string
): Promise<BookMeta | null> {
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

    // Step 2: Use the ISBN to fetch complete book details
    const bookDetails = await fetchBookByIsbn(isbnResult.isbn);

    // If no details found even with ISBN, return null with a message
    if (!bookDetails) {
      console.log(
        `Found ISBN ${isbnResult.isbn} but couldn't fetch full details`
      );
      return null;
    }

    // Return the complete book details
    return bookDetails;
  } catch (error) {
    console.error(`Error fetching book by author/title:`, error);
    return null;
  }
}

/**
 * Simple function to lookup an ISBN by author and title.
 * Returns the ISBN string if found, or null if not found.
 */
export async function fetchISBN(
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
