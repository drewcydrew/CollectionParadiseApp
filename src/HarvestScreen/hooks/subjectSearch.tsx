import axios from "axios";
import {
  getCollectionsInGroup,
  getAllCollectionGroups,
} from "../../utils/collectionGroupings";

/**
 * Interface for subject search parameters
 */
export interface SubjectSearchParams {
  author?: string;
  text?: string; // This maps to title in the endpoint
  subject?: string;
  library?: string; // NEW: Library code filter
  collection?: string; // NEW: Collection code filter (supports comma-separated values)
  sortBy?:
    | "title"
    | "author"
    | "subject"
    | "barcode"
    | "library"
    | "collection"; // Updated with new sort options
  sortOrder?: "ASC" | "DESC";
}

/**
 * Interface for subject search response details
 */
export interface SubjectSearchDetail {
  item_barcode: string;
  catalog_title: string;
  catalog_author: string;
  isbn?: string;
  item_call_number?: string;
  subject: string;
  item_library_code?: string;
  item_collection?: string;
  item_legacy_total_charges?: number;
  item_last_activity_date?: string;
  item_created_date?: string;
  // Add missing category fields
  item_category1?: string;
  item_category2?: string;
  item_category3?: string;
  item_category4?: string;
  item_category5?: string;
  // Add missing fields that are actually returned by the API
  item_price?: string; // This was missing!
  item_type?: string;
  item_status?: string;
  time_frame?: number;
  average_annual_turnover?: string;
  rn?: string;
}

/**
 * Interface for subject search response
 */
export interface SubjectSearchResponse {
  count: number;
  search: {
    author: string | null;
    text: string | null;
    subject: string | null;
    library?: string | null; // NEW: Library filter used
    collection?: string | null; // NEW: Collection filter used
    sortBy?: string;
    sortOrder?: string;
  };
  validSortOptions?: {
    sortBy: string[];
    sortOrder: string[];
    examples?: string[];
  };
  barcodes: string[];
  details: SubjectSearchDetail[];
  error?: string;
}

/**
 * Searches for books by author, title/text, and/or subject using the barcode search endpoint
 * @param {string} serverlessUrl - The base URL for the API endpoint
 * @param {SubjectSearchParams} params - Search parameters
 * @returns {Promise<SubjectSearchResponse>} A promise that resolves to the search results
 * @throws Will throw an error if the request fails
 */
export const searchBooksBySubject = async (
  serverlessUrl: string,
  params: SubjectSearchParams,
): Promise<SubjectSearchResponse> => {
  const { author, text, subject, library, collection, sortBy, sortOrder } =
    params;

  try {
    // Build query parameters
    const queryParams = new URLSearchParams();
    if (author && author.trim() !== "") {
      queryParams.append("author", author.trim());
    }
    if (text && text.trim() !== "") {
      queryParams.append("text", text.trim());
    }
    if (subject && subject.trim() !== "") {
      queryParams.append("subject", subject.trim());
    }

    // NEW: Add library parameter
    if (library && library.trim() !== "") {
      queryParams.append("library", library.trim());
    }

    // NEW: Handle collection groups - expand group selections to individual collections
    if (collection && collection.trim() !== "") {
      const collectionValue = collection.trim();

      // Check if this is a collection group
      const allGroups = getAllCollectionGroups();
      const isCollectionGroup = allGroups.includes(collectionValue);

      if (isCollectionGroup) {
        // Expand the group to individual collections
        const collectionsInGroup = getCollectionsInGroup(collectionValue);

        if (collectionsInGroup.length > 0) {
          // Join multiple collections with commas (API supports this)
          queryParams.append("collection", collectionsInGroup.join(","));
        }
      } else {
        // Single collection or comma-separated list
        queryParams.append("collection", collectionValue);
      }
    }

    // Add sorting parameters
    if (sortBy) {
      queryParams.append("sortBy", sortBy);
    }
    if (sortOrder) {
      queryParams.append("sortOrder", sortOrder);
    }

    // Build the complete URL - using provided serverlessUrl
    const fullUrl = `${serverlessUrl}/barcodesearch?${queryParams.toString()}`;

    // Make the API request using axios
    const response = await axios.get(fullUrl, {
      timeout: 10000, // 10 second timeout for search operations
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
          text: text || null,
          subject: subject || null,
          library: library || null, // NEW: Include in 404 response
          collection: collection || null, // NEW: Include in 404 response
          sortBy: sortBy || undefined,
          sortOrder: sortOrder || undefined,
        },
        barcodes: [],
        details: [],
      };
    }

    // If the API returns an error object in success response, throw it
    if (data && data.error && response.status !== 404) {
      throw new Error(data.error);
    }

    return data as SubjectSearchResponse;
  } catch (error: any) {
    // Consistent error handling pattern
    if (error.response) {
      // The request was made and the server responded with a status code outside of 2xx

      // Special handling for 404 - no books found (fallback)
      if (error.response.status === 404) {
        return {
          count: 0,
          search: {
            author: author || null,
            text: text || null,
            subject: subject || null,
            library: library || null, // NEW: Include in fallback response
            collection: collection || null, // NEW: Include in fallback response
          },
          barcodes: [],
          details: [],
        };
      }

      throw new Error(
        `Subject search failed: ${
          error.response.data?.error ||
          error.response.data?.message ||
          error.message
        }`,
      );
    } else if (error.request) {
      // The request was made but no response was received
      throw new Error("Server did not respond. Please try again later.");
    } else {
      // Something happened in setting up the request
      throw error;
    }
  }
};
