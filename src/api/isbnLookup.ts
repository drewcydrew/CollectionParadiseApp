import { API_BASE_URL, SERVERLESS_URL, handleApiError } from './utils';

/**
 * Represents a single ISBN entry
 */
export interface IsbnEntry {
  isbn: string;
  catalogFlexId: string;
}

/**
 * Response from the single ISBN lookup endpoint
 */
export interface IsbnLookupResponse {
  success: boolean;
  barcode: string;
  totalResults: number;
  isbns: IsbnEntry[];
  lookupTime: string;
}

/**
 * Response for a single barcode in bulk lookup
 */
export interface BarcodeResult {
  barcode: string;
  totalResults: number;
  isbns: IsbnEntry[];
}

/**
 * Response from the bulk ISBN lookup endpoint
 */
export interface BulkIsbnLookupResponse {
  success: boolean;
  totalBarcodes: number;
  foundBarcodes: number;
  notFoundBarcodes: string[];
  results: BarcodeResult[];
  lookupTime: string;
}

/**
 * Looks up ISBN information for a single barcode
 * @param {string} serverlessUrl - The serverless URL from context
 * @param {string} barcode - The barcode to look up
 * @returns {Promise<IsbnLookupResponse>} A promise that resolves to ISBN information
 * @throws Will throw an error if the barcode is empty or if the request fails
 */
export const lookupIsbn = async (serverlessUrl: string, barcode: string): Promise<IsbnLookupResponse> => {
  // Validate input
  if (!barcode || barcode.trim() === '') {
    throw new Error('Barcode is required');
  }

  // Make the API request with the barcode as a query parameter
  const response = await fetch(`${serverlessUrl}/isbns?barcode=${encodeURIComponent(barcode)}`);
  await handleApiError(response);
  
  const data = await response.json();
  
  // If the API returns an error object, throw it
  if (data && data.error) {
    throw new Error(data.error);
  }
  
  return data;
};

/**
 * Looks up ISBN information for multiple barcodes in bulk
 * @param {string} serverlessUrl - The serverless URL from context
 * @param {string[]} barcodes - Array of barcodes to look up
 * @returns {Promise<BulkIsbnLookupResponse>} A promise that resolves to bulk ISBN information
 * @throws Will throw an error if barcodes array is empty or if the request fails
 */
export const bulkLookupIsbn = async (serverlessUrl: string, barcodes: string[]): Promise<BulkIsbnLookupResponse> => {
  // Validate input
  if (!barcodes || barcodes.length === 0) {
    throw new Error('At least one barcode is required');
  }

  // Filter out any empty barcodes
  const validBarcodes = barcodes.filter(code => code && code.trim() !== '');
  if (validBarcodes.length === 0) {
    throw new Error('At least one valid barcode is required');
  }

  // Convert array to comma-separated string
  const barcodesParam = validBarcodes.join(',');

  console.log(`${API_BASE_URL}/isbnLookup/bulk?barcodes=${encodeURIComponent(barcodesParam)}`)

  // Make the API request with the barcodes as a query parameter
  const response = await fetch(`${API_BASE_URL}/isbnLookup/bulk?barcodes=${encodeURIComponent(barcodesParam)}`);
  await handleApiError(response);
  
  const data = await response.json();
  
  // If the API returns an error object, throw it
  if (data && data.error) {
    throw new Error(data.error);
  }
  
  return data;
};


// Add these new interfaces after the existing ones

/**
 * Response structure from Google Books API
 */
interface GoogleBooksVolume {
    id: string;
    volumeInfo: {
      title: string;
      subtitle?: string;
      authors?: string[];
      publisher?: string;
      publishedDate?: string;
      description?: string;
      industryIdentifiers?: Array<{
        type: string;
        identifier: string;
      }>;
      pageCount?: number;
      categories?: string[];
      imageLinks?: {
        smallThumbnail?: string;
        thumbnail?: string;
        small?: string;
        medium?: string;
        large?: string;
      };
      language?: string;
    };
  }
  
  /**
   * Structured book details returned by our function
   */
  export interface BookDetails {
    title: string;
    subtitle?: string;
    authors: string[];
    publisher?: string;
    publishedDate?: string;
    description?: string;
    pageCount?: number;
    categories?: string[];
    coverImages?: {
      thumbnail?: string;
      small?: string;
      medium?: string;
      large?: string;
    };
    isbn10?: string;
    isbn13?: string;
    language?: string;
  }
  
  /**
   * Looks up book details from Google Books API using an ISBN
   * @param {string} isbn - The ISBN to look up (can be ISBN-10 or ISBN-13)
   * @returns {Promise<BookDetails | null>} Book details or null if not found
   * @throws Will throw an error if the ISBN is invalid or the request fails
   */
  export const lookupBookDetailsByIsbn = async (isbn: string): Promise<BookDetails | null> => {
    // Validate input
    if (!isbn || isbn.trim() === '') {
      throw new Error('ISBN is required');
    }
  
    // Clean up the ISBN (remove hyphens, spaces, etc.)
    const cleanIsbn = isbn.replace(/[- ]/g, '');
  
    try {
      // Make the API request to Google Books
      const response = await fetch(`https://www.googleapis.com/books/v1/volumes?q=isbn:${cleanIsbn}`);
      
      if (!response.ok) {
        // NEW: Better rate limit detection for Google Books
        if (response.status === 429) {
          throw new Error(`Google Books API rate limit exceeded (429)`);
        } else if (response.status === 403) {
          throw new Error(`Google Books API quota exceeded - rate limiting (403)`);
        } else {
          throw new Error(`Google Books API error: ${response.status}`);
        }
      }
  
      const data = await response.json();
  
      // Check if any books were found
      if (!data.items || data.items.length === 0) {
        return null;
      }
  
      // Get the first (most relevant) result
      const book: GoogleBooksVolume = data.items[0];
      const volumeInfo = book.volumeInfo;
  
      // Extract ISBN-10 and ISBN-13 if available
      let isbn10: string | undefined;
      let isbn13: string | undefined;
  
      if (volumeInfo.industryIdentifiers) {
        for (const identifier of volumeInfo.industryIdentifiers) {
          if (identifier.type === 'ISBN_10') {
            isbn10 = identifier.identifier;
          } else if (identifier.type === 'ISBN_13') {
            isbn13 = identifier.identifier;
          }
        }
      }
  
      // Build the book details object
      const bookDetails: BookDetails = {
        title: volumeInfo.title,
        subtitle: volumeInfo.subtitle,
        authors: volumeInfo.authors || [],
        publisher: volumeInfo.publisher,
        publishedDate: volumeInfo.publishedDate,
        description: volumeInfo.description,
        pageCount: volumeInfo.pageCount,
        categories: volumeInfo.categories,
        coverImages: volumeInfo.imageLinks,
        isbn10,
        isbn13,
        language: volumeInfo.language
      };
  
      return bookDetails;
    } catch (error) {
      // If it's already an Error object, re-throw it
      if (error instanceof Error) {
        throw error;
      }
      // Otherwise wrap it in an Error object
      throw new Error(`Failed to fetch book details from Google Books: ${error}`);
    }
  };


  // Add this interface for OpenLibrary API response

/**
 * Interface for OpenLibrary API response structure
 */
interface OpenLibraryResponse {
    [key: string]: {
      url?: string;
      title?: string;
      subtitle?: string;
      authors?: Array<{
        url?: string;
        name?: string;
      }>;
      publishers?: Array<{
        name?: string;
      }>;
      publish_date?: string;
      number_of_pages?: number;
      identifiers?: {
        isbn_10?: string[];
        isbn_13?: string[];
      };
      cover?: {
        small?: string;
        medium?: string;
        large?: string;
      };
      subjects?: Array<{
        name?: string;
        url?: string;
      }>;
      excerpts?: Array<{
        text?: string;
      }>;
    };
  }
  
  /**
   * Looks up book details from OpenLibrary using an ISBN
   * @param {string} isbn - The ISBN to look up (can be ISBN-10 or ISBN-13)
   * @returns {Promise<BookDetails | null>} Book details or null if not found
   * @throws Will throw an error if the ISBN is invalid or the request fails
   */
  export const lookupBookDetailsFromOpenLibrary = async (isbn: string): Promise<BookDetails | null> => {
    // Validate input
    if (!isbn || isbn.trim() === '') {
      throw new Error('ISBN is required');
    }
  
    const cleanIsbn = isbn.replace(/[- ]/g, '');
  
    try {
      // Construct the API URL
      const url = `https://openlibrary.org/api/books?bibkeys=ISBN:${cleanIsbn}&format=json&jscmd=data`;
      
      // Make the API request
      const response = await fetch(url);
      
      if (!response.ok) {
        // NEW: Better rate limit detection for OpenLibrary
        if (response.status === 429) {
          throw new Error(`OpenLibrary API rate limit exceeded (429)`);
        } else if (response.status === 503) {
          throw new Error(`OpenLibrary API service unavailable - possible rate limiting (503)`);
        } else {
          throw new Error(`OpenLibrary API error: ${response.status}`);
        }
      }
  
      const data: OpenLibraryResponse = await response.json();
      const bookKey = `ISBN:${cleanIsbn}`;
      
      // Check if the book was found
      if (!data[bookKey]) {
        return null;
      }
      
      const bookData = data[bookKey];
      
      // Extract authors
      const authors = bookData.authors?.map(author => author.name || "").filter(Boolean) || [];
      
      // Extract categories/subjects
      const categories = bookData.subjects?.map(subject => subject.name || "").filter(Boolean) || [];
      
      // Extract ISBN-10 and ISBN-13
      const isbn10 = bookData.identifiers?.isbn_10?.[0];
      const isbn13 = bookData.identifiers?.isbn_13?.[0];
      
      // Extract description from excerpts if available
      const description = bookData.excerpts?.map(excerpt => excerpt.text || "").filter(Boolean).join('\n\n') || undefined;
  
      // Map the OpenLibrary data to our BookDetails interface
      const bookDetails: BookDetails = {
        title: bookData.title || "Unknown Title",
        subtitle: bookData.subtitle,
        authors: authors,
        publisher: bookData.publishers?.[0]?.name,
        publishedDate: bookData.publish_date,
        description: description,
        pageCount: bookData.number_of_pages,
        categories: categories,
        coverImages: {
          small: bookData.cover?.small,
          medium: bookData.cover?.medium,
          large: bookData.cover?.large,
          thumbnail: bookData.cover?.small // Use small as thumbnail for consistency
        },
        isbn10,
        isbn13,
        language: undefined // OpenLibrary doesn't provide language in this API call
      };
  
      return bookDetails;
    } catch (error) {
      // If it's already an Error object, re-throw it
      if (error instanceof Error) {
        throw error;
      }
      // Otherwise wrap it in an Error object
      throw new Error(`Failed to fetch book details from OpenLibrary: ${error}`);
    }
  };
  
  /**
   * Looks up book details using multiple APIs, trying OpenLibrary first and falling back to Google Books
   * @param {string} isbn - The ISBN to look up (can be ISBN-10 or ISBN-13)
   * @returns {Promise<BookDetails | null>} Book details or null if not found in any API
   */
  export const lookupBookDetailsFromMultipleApis = async (isbn: string): Promise<BookDetails | null> => {
    try {
      // Try OpenLibrary first
      const openLibraryResult = await lookupBookDetailsFromOpenLibrary(isbn);
      if (openLibraryResult) {
        return openLibraryResult;
      }
      
      // If OpenLibrary doesn't have the book, try Google Books
      return await lookupBookDetailsByIsbn(isbn);
    } catch (error) {
      // If OpenLibrary fails, try Google Books
      try {
        return await lookupBookDetailsByIsbn(isbn);
      } catch (secondError) {
        // If both APIs fail, throw the original error
        throw error;
      }
    }
  };

  /**
 * Looks up book details from OpenLibrary using an ISBN, with Google Books fallback for cover images
 * @param {string} isbn - The ISBN to look up (can be ISBN-10 or ISBN-13)
 * @returns {Promise<BookDetails | null>} Book details or null if not found
 * @throws Will throw an error if the ISBN is invalid or the request fails
 */
export const lookupBookDetailsWithCoverFallback = async (isbn: string): Promise<BookDetails | null> => {
  // Validate input
  if (!isbn || isbn.trim() === '') {
    throw new Error('ISBN is required');
  }

  let openLibraryError: Error | null = null;
  let googleBooksError: Error | null = null;

  try {
    // First try OpenLibrary
    const openLibraryResult = await lookupBookDetailsFromOpenLibrary(isbn);
    
    if (openLibraryResult) {
      // Check if OpenLibrary result has cover images
      const hasCoverImages = openLibraryResult.coverImages && (
        openLibraryResult.coverImages.thumbnail ||
        openLibraryResult.coverImages.small ||
        openLibraryResult.coverImages.medium ||
        openLibraryResult.coverImages.large
      );

      if (hasCoverImages) {
        // OpenLibrary has good data including cover images
        return openLibraryResult;
      }

      // OpenLibrary has book data but no cover images, try Google Books for cover
      try {
        const googleBooksResult = await lookupBookDetailsByIsbn(isbn);
        
        if (googleBooksResult && googleBooksResult.coverImages) {
          // Merge OpenLibrary data with Google Books cover images
          return {
            ...openLibraryResult,
            coverImages: googleBooksResult.coverImages,
            // Also merge description if OpenLibrary doesn't have one but Google Books does
            description: openLibraryResult.description || googleBooksResult.description,
            // Merge categories if OpenLibrary doesn't have any but Google Books does
            categories: (openLibraryResult.categories && openLibraryResult.categories.length > 0) 
              ? openLibraryResult.categories 
              : googleBooksResult.categories
          };
        }
      } catch (googleError) {
        // If Google Books fails for cover enhancement, just return the OpenLibrary result
        console.warn('Google Books cover enhancement failed:', googleError);
      }

      // Return OpenLibrary result even without cover images
      return openLibraryResult;
    }
  } catch (error) {
    openLibraryError = error instanceof Error ? error : new Error(String(error));
    
    // Check if it's a rate limit error
    if (openLibraryError.message.toLowerCase().includes('rate') || 
        openLibraryError.message.toLowerCase().includes('429') ||
        openLibraryError.message.toLowerCase().includes('503')) {
      // OpenLibrary is rate limited, but still try Google Books
      console.warn('OpenLibrary rate limited, trying Google Books:', openLibraryError.message);
    }
  }

  // If OpenLibrary failed or has no data, try Google Books
  try {
    return await lookupBookDetailsByIsbn(isbn);
  } catch (error) {
    googleBooksError = error instanceof Error ? error : new Error(String(error));
    
    // If both APIs failed, throw the most relevant error
    if (openLibraryError && googleBooksError) {
      // If either failed due to rate limiting, throw a combined rate limit error
      const openLibraryRateLimited = openLibraryError.message.toLowerCase().includes('rate') ||
                                   openLibraryError.message.toLowerCase().includes('429') ||
                                   openLibraryError.message.toLowerCase().includes('503');
      const googleBooksRateLimited = googleBooksError.message.toLowerCase().includes('rate') ||
                                    googleBooksError.message.toLowerCase().includes('429') ||
                                    googleBooksError.message.toLowerCase().includes('403');
      
      if (openLibraryRateLimited && googleBooksRateLimited) {
        throw new Error('Both OpenLibrary and Google Books APIs are rate limited');
      } else if (openLibraryRateLimited) {
        throw new Error(`OpenLibrary API rate limited: ${openLibraryError.message}`);
      } else if (googleBooksRateLimited) {
        throw new Error(`Google Books API rate limited: ${googleBooksError.message}`);
      }
    }
    
    // If it's not a rate limit issue, throw the original OpenLibrary error
    throw openLibraryError || googleBooksError;
  }
};

  /**
 * Syndetics-only book details with just cover image
 */
export interface SyndeticsBookDetails {
  coverImages?: {
    syndetics?: string;
  };
  usedSyndetics: true;
}

/**
 * Looks up cover image from Syndetics.
 * Issues a HEAD request and returns null if the server responds with an error.
 * @param {string} isbn - The ISBN to look up (can be ISBN-10 or ISBN-13)
 * @returns {Promise<SyndeticsBookDetails | null>} Cover image URL or null if not found
 */
export const lookupCoverFromSyndetics = async (isbn: string): Promise<SyndeticsBookDetails | null> => {
  if (!isbn || isbn.trim() === '') return null;

  const cleanIsbn = isbn.replace(/[- ]/g, '');
  const syndeticsUrl = `https://syndetics.com/index.aspx?isbn=${cleanIsbn}/LC.GIF`;

  try {
    const response = await fetch(syndeticsUrl, { method: 'HEAD' });
    if (!response.ok) return null;
    return { coverImages: { syndetics: syndeticsUrl }, usedSyndetics: true };
  } catch {
    return null;
  }
};

/**
 * Looks up book details with optional Syndetics-only mode
 * @param {string} isbn - The ISBN to look up (can be ISBN-10 or ISBN-13)
 * @param {boolean} useSyndeticsOnly - If true, only fetch cover from Syndetics
 * @returns {Promise<BookDetails | SyndeticsBookDetails | null>} Book details or null if not found
 */
export const lookupBookDetailsWithOptions = async (
  isbn: string, 
  useSyndeticsOnly: boolean = false
): Promise<BookDetails | SyndeticsBookDetails | null> => {
  if (useSyndeticsOnly) {
    return await lookupCoverFromSyndetics(isbn);
  } else {
    return await lookupBookDetailsWithCoverFallback(isbn);
  }
};


/**
 * Simple batch Google Books lookup - uses the exact same function as IsbnWizard
 * Now skips books that already have populated descriptions and marks cover source
 * @param {string[]} isbns - Array of ISBNs to look up
 * @returns {Promise<Array<{isbn: string, bookDetails: BookDetails | null, success: boolean}>>}
 */
export const batchLookupGoogleBooks = async (isbns: string[]): Promise<Array<{
  isbn: string;
  bookDetails: BookDetails | null;
  success: boolean;
  error?: string;
  skipped?: boolean;
}>> => {
  console.log(`[batchLookupGoogleBooks] Starting lookup for ${isbns.length} ISBNs using lookupBookDetailsWithCoverFallback`);
  
  // Create promises for all lookups simultaneously
  const lookupPromises = isbns.map(async (isbn) => {
    try {
      console.log(`[batchLookupGoogleBooks] Looking up ISBN: ${isbn} using lookupBookDetailsWithCoverFallback`);
      // Use the exact same function that actually works in IsbnWizard
      const bookDetails = await lookupBookDetailsWithCoverFallback(isbn);
      
      // If we got book details with cover images, mark them as from Google Books
      if (bookDetails && bookDetails.coverImages) {
        const enhancedBookDetails = {
          ...bookDetails,
          // Mark cover images as coming from Google Books for proper attribution
          coverImages: {
            ...bookDetails.coverImages,
            // Add a flag to indicate this came from Google Books API
            source: 'googleBooks' as const
          }
        };
        
        console.log(`[batchLookupGoogleBooks] Result for ISBN ${isbn}:`, 'Found data with Google Books covers');
        
        return {
          isbn,
          bookDetails: enhancedBookDetails,
          success: true,
        };
      }
      
      console.log(`[batchLookupGoogleBooks] Result for ISBN ${isbn}:`, bookDetails ? 'Found data' : 'No data');
      
      return {
        isbn,
        bookDetails,
        success: bookDetails !== null,
      };
    } catch (error) {
      console.warn(`[batchLookupGoogleBooks] Failed for ISBN ${isbn}:`, error);
      return {
        isbn,
        bookDetails: null,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  });

  // Wait for all lookups to complete
  const results = await Promise.allSettled(lookupPromises);
  
  // Process results
  return results.map((result, index) => {
    if (result.status === 'fulfilled') {
      return result.value;
    } else {
      return {
        isbn: isbns[index],
        bookDetails: null,
        success: false,
        error: result.reason instanceof Error ? result.reason.message : 'Promise rejected',
      };
    }
  });
};