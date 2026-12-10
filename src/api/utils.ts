import { Book } from "../types/types";

/**
 * API base URL for all requests
 */
//export const API_BASE_URL = 'https://libraryserver-cxa0eyeqc8ctahaf.australiaeast-01.azurewebsites.net';
 



//local server
//export const SERVERLESS_URL = 'http://192.168.1.15:3000/api';

//dev server
export const API_BASE_URL = 'https://collection-paradise-dev-server.onrender.com';

//export const SERVERLESS_URL = 'http://localhost:3000/api';
export const SERVERLESS_URL = 'https://new-tenancy-git-main-drewcydrews-projects.vercel.app/api';




//production server
//export const API_BASE_URL = 'https://collection-paradise.onrender.com';



/**
 * Maps the new API response structure to maintain backward compatibility
 * @param {any} item - Raw item data from API
 * @returns {Book} - Formatted item with both new and legacy fields
 */
export const mapItemFields = (item: any): Book => {
  // Populate openLibraryData.Item_isbn when the resultsnew endpoint returns an
  // isbn value, so the ISBN lookup in useBookEnrichment / enhanceCropBooksWithMetadata
  // is skipped for these books (only cover lookup will run).
  const prePopulatedIsbn: Book["openLibraryData"] | undefined = item["isbn"]
    ? { Item_isbn: item["isbn"] as string }
    : undefined;

  const rawCopyCount = item["quantity"] ?? item["copy_count"];
  const mappedCopyCount =
    rawCopyCount !== undefined && rawCopyCount !== null
      ? Number(rawCopyCount)
      : undefined;

  return {
    // Original new fields
    Author: item["catalog_author"],
    Title: item["catalog_title"],
    status: item["item_status"],
    ...(prePopulatedIsbn ? { openLibraryData: prePopulatedIsbn } : {}),
    humeLibraryData: {
      "item_library_code": item["item_library_code"],
    "item_barcode": item["item_barcode"],
    "item_call_number": item["item_call_number"],
    "item_collection": item["item_collection"],
    "item_type": item["item_type"],
    "item_status": item["item_status"],
    "catalog_title": item["catalog_title"],
    "catalog_author": item["catalog_author"],
    "item_category1": item["item_category1"],
    "item_category2": item["item_category2"],
    "item_category3": item["item_category3"],
    "item_category4": item["item_category4"],
    "item_category5": item["item_category5"],
    "item_created_date": item["item_created_date"],
    "item_last_activity_date": item["item_last_activity_date"],
    "item_legacy_total_charges": item["item_legacy_total_charges"],
    "time_frame": item["time_frame"],
    "average_annual_turnover": item["average_annual_turnover"],
    "item_price": item["item_price"],
    "copy_count": Number.isFinite(mappedCopyCount)
      ? mappedCopyCount
      : undefined,

    }
  };
};

/**
 * Helper function to handle API errors
 * @param response - Fetch response object
 */
export async function handleApiError(response: Response): Promise<void> {
  if (!response.ok) {
    // Handle different error responses based on status code
    if (response.status === 400) {
      const errorData = await response.json();
      throw new Error(errorData.error || 'Invalid parameters provided');
    } else if (response.status === 404) {
      const errorData = await response.json();
      throw new Error(errorData.error || 'No items found for the specified criteria');
    } else {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
  }
}