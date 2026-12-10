import { Item, CountParams, RangeParams } from '../types/types';
import { API_BASE_URL, mapItemFields, handleApiError } from './utils';

/**
 * Fetches all library items from the API
 * @returns {Promise<Item[]>} A promise that resolves to an array of items
 */
export const fetchItems = async (): Promise<Item[]> => {
  const response = await fetch(`${API_BASE_URL}/items`);
  await handleApiError(response);
  
  const data = await response.json();
  return Array.isArray(data) ? data.map(mapItemFields) : [];
};

/**
 * Fetches items by collection name
 * @param {string} collectionName - The name of the collection to search for
 * @returns {Promise<Item[]>} A promise that resolves to an array of items in that collection
 * @throws Will throw an error if the collection name is empty or if the request fails
 */
export const fetchItemsByCollection = async (collectionName: string): Promise<Item[]> => {
  // Validate input
  if (!collectionName || collectionName.trim() === '') {
    throw new Error('Collection name is required');
  }

  // Make the API request with the collection name as a query parameter
  const response = await fetch(`${API_BASE_URL}/items/collection?name=${encodeURIComponent(collectionName)}`);
  await handleApiError(response);
  
  const data = await response.json();
  
  // If the API returns an error object, throw it
  if (data && data.error) {
    throw new Error(data.error);
  }
  
  return Array.isArray(data) ? data.map(mapItemFields) : [];
};



/**
 * Response types for different column ranges
 */
export interface CreatedDateRange {
  min_age: number;
  max_age: number;
  criteria: {
    libraryCode?: string;
    collectionCode?: string;
    column: string;
  };
}

export interface LastActivityDateRange {
  min_months_inactive: number;
  max_months_inactive: number;
  current_date: string;
  criteria: {
    libraryCode?: string;
    collectionCode?: string;
    column: string;
  };
}

export interface NumericRange {
  min_value: number;
  max_value: number;
  criteria: {
    libraryCode?: string;
    collectionCode?: string;
    column: string;
  };
}

export type RangeResponse = CreatedDateRange | LastActivityDateRange | NumericRange;

/**
 * Fetches the range (min/max values) for a specified column
 * @param {RangeParams} params - Parameters for fetching range values
 * @returns {Promise<RangeResponse>} A promise that resolves to the range values
 * @throws Will throw an error if the request fails or if parameters are invalid
 */
export const fetchColumnRange = async (params: RangeParams): Promise<RangeResponse> => {
  // Validate required column parameter
  if (!params.column) {
    throw new Error('Column parameter is required');
  }

  // Build the API request URL with query parameters
  let url = `${API_BASE_URL}/items/range?column=${encodeURIComponent(params.column)}`;
  
  // Add optional parameters if provided
  if (params.libraryCode) {
    url += `&libraryCode=${encodeURIComponent(params.libraryCode)}`;
  }
  
  if (params.collectionCode) {
    url += `&collectionCode=${encodeURIComponent(params.collectionCode)}`;
  }

  // Make the API request
  const response = await fetch(url);
  await handleApiError(response);
  
  const data = await response.json();
  
  // If the API returns an error object, throw it
  if (data && data.error) {
    throw new Error(data.error);
  }
  
  return data;
};