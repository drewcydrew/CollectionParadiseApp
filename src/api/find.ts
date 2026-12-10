import { Book } from '../types/types';
import { API_BASE_URL, SERVERLESS_URL, mapItemFields, handleApiError } from './utils';
import { getCollectionsInGroup } from '../utils/collectionGroupings';
import { LibraryChartDataResponse } from './analysis';

export interface FindPieChartResponse {
  totalItems: number;
  itemsByCategory: Array<{
    status?: string;
    databaseValue?: string;
    category?: string;
    count: number;
    percentage: number;
    color: string;
  }>;
  pieChartData: {
    labels: string[];
    datasets: Array<{
      data: number[];
      backgroundColor: string[];
      hoverBackgroundColor: string[];
    }>;
  };
  pieChartType: 'status-distribution' | 'inactive-distribution' | 'single-status';
  criteria: {
    chartType?: 'status' | 'age' | 'location'; // Add chartType to criteria
    statuses: string[];
    libraryCode?: string;
    collectionCode?: string;
    inactiveWeeks?: number;
  };
}

import { WeedingRangeResponse } from '../types/types';



// Interface for search results response
export interface SearchResultsResponse {
  items: any[];
  count: number;
  criteria: {
    query?: string;
    status?: string;
    location?: string;
    itemType?: string;
    sortBy?: string;
    page?: number;
    limit?: number;
  };
}

// Interface for status statistics response
export interface StatusStatisticsResponse {
  count: number;
  statuses: {
    distribution: Array<{
      status: string;
      count: number;
      percentage: number;
    }>;
  };
  criteria: {
    query?: string;
    location?: string;
    itemType?: string;
  };
}

// Enhanced search parameters interface
export interface EnhancedSearchParams {
  query?: string;
  status?: string;
  location?: string;
  itemType?: string;
  sortBy?: string;
  page?: number;
  limit?: number;
}

/**
 * Fetches search results based on the provided criteria
 * @param {EnhancedSearchParams} params - Parameters for searching items
 * @returns {Promise<SearchResultsResponse>} A promise with items and metadata
 * @throws Will throw an error if the request fails
 */
export const getSearchResults = async (params?: EnhancedSearchParams): Promise<SearchResultsResponse> => {
  // Build the API request URL with query parameters
  let url = `${API_BASE_URL}/find/search`;
  
  const queryParams = [];
  
  // Add optional parameters if provided
  if (params) {
    if (params.query) {
      queryParams.push(`query=${encodeURIComponent(params.query)}`);
    }
    
    if (params.status) {
      queryParams.push(`status=${encodeURIComponent(params.status)}`);
    }
    
    if (params.location) {
      queryParams.push(`location=${encodeURIComponent(params.location)}`);
    }
    
    if (params.itemType) {
      queryParams.push(`itemType=${encodeURIComponent(params.itemType)}`);
    }
    
    if (params.sortBy) {
      queryParams.push(`sortBy=${encodeURIComponent(params.sortBy)}`);
    }
    
    if (params.page !== undefined) {
      queryParams.push(`page=${params.page}`);
    }
    
    if (params.limit !== undefined) {
      queryParams.push(`limit=${params.limit}`);
    }
  }
  
  // Add query parameters to URL if any exist
  if (queryParams.length > 0) {
    url += `?${queryParams.join('&')}`;
  }

  // Make the API request
  console.log(url);
  const response = await fetch(url);
  await handleApiError(response);
  
  const data = await response.json();
  
  // If the API returns an error object, throw it
  if (data && data.error) {
    throw new Error(data.error);
  }
  
  return data as SearchResultsResponse;
};

/**
 * Fetches items based on search criteria
 * @param {EnhancedSearchParams} params - Parameters for searching items
 * @returns {Promise<Item[]>} A promise that resolves to an array of items matching the criteria
 * @throws Will throw an error if the request fails
 */
export const findItems = async (params?: EnhancedSearchParams): Promise<Book[]> => {
  const data = await getSearchResults(params);
  return Array.isArray(data.items) ? data.items.map(mapItemFields) : [];
};

/**
 * Fetches item status statistics based on search criteria
 * @param {EnhancedSearchParams} params - Parameters for filtering statistics
 * @returns {Promise<StatusStatisticsResponse>} A promise that resolves to status statistics
 * @throws Will throw an error if the request fails
 */
export const fetchStatusStatistics = async (params?: EnhancedSearchParams): Promise<StatusStatisticsResponse> => {
  // Build the API request URL with query parameters
  let url = `${API_BASE_URL}/find/statusstatistics`;
  
  const queryParams = [];
  
  // Add optional parameters if provided
  if (params) {
    if (params.query) {
      queryParams.push(`query=${encodeURIComponent(params.query)}`);
    }
    
    if (params.location) {
      queryParams.push(`location=${encodeURIComponent(params.location)}`);
    }
    
    if (params.itemType) {
      queryParams.push(`itemType=${encodeURIComponent(params.itemType)}`);
    }
  }
  
  // Add query parameters to URL if any exist
  if (queryParams.length > 0) {
    url += `?${queryParams.join('&')}`;
  }

  // Make the API request
  const response = await fetch(url);
  await handleApiError(response);
  
  const data = await response.json();
  
  // If the API returns an error object, throw it
  if (data && data.error) {
    throw new Error(data.error);
  }
  
  return data as StatusStatisticsResponse;
};

export type FindStatusType = "" | "missing" | "lost" | "claimed" | "intransit";

export interface FindStatisticsResponse {
  count: number;
  min_inactive_weeks: number;  // Changed from min_age
  max_inactive_weeks: number;  // Changed from max_age
  inactive_periods_weeks: number[]; // Changed from ages
  criteria: {
    status: string;
    databaseValue: string;
    libraryCode?: string;
    collectionCode?: string;
    inactiveWeeks?: number;
  };
}

export interface FindParams {
  status: FindStatusType | FindStatusType[];
  libraryCode?: string;
  collectionCode?: string;
  inactiveWeeks?: number;
  bisac?: string; // BISAC category filter
  geography?: string; // Geographic location filter
  chartType?: 'status' | 'age' | 'inactivity'; 
}

// Interface for find statistics response


/**
 * Fetches statistics for items with specific statuses
 * @param {string|string[]} statuses - Single status or array of statuses (missing, lost, claimed, intransit)
 * @param {string} [libraryCode] - Optional library code filter
 * @param {string} [collectionCode] - Optional collection code filter
 * @param {number} [inactiveWeeks] - Optional number of weeks with no activity (not used in API call)
 * @returns {Promise<WeedingRangeResponse>} A promise that resolves to weeding statistics
 * @throws Will throw an error if the request fails
 */
export const fetchFindStatistics = async (
  statuses: FindStatusType | FindStatusType[], 
  libraryCode?: string,
  collectionCode?: string,
  inactiveWeeks?: number
): Promise<WeedingRangeResponse> => {
  // Convert single status to array for consistent handling
  const statusArray = Array.isArray(statuses) ? statuses : [statuses];
  
  // Validate status parameters
  const validStatuses = ['missing', 'lost', 'claimed', 'intransit'];
  const invalidStatuses = statusArray.filter(s => !validStatuses.includes(s));
  
  if (statusArray.length === 0 || invalidStatuses.length > 0) {
    throw new Error('Status parameter is required and must contain one or more of: missing, lost, claimed, intransit');
  }
  
  // Build the API request URL with query parameters - join multiple statuses with commas
  let url = `${SERVERLESS_URL}/allstatistics?status=${statusArray.map(s => encodeURIComponent(s)).join(',')}`;
  
  // Add library code parameter if provided and not ALL_LIBRARIES
  if (libraryCode && libraryCode !== "ALL_LIBRARIES") {
    url += `&libraryCode=${encodeURIComponent(libraryCode)}`;
  }
  
  // Add optional collection code if provided
  if (collectionCode) {
    url += `&collectionCode=${encodeURIComponent(collectionCode)}`;
  }

  // Make the API request
  console.log("Find Statistics API URL:", url);
  
  try {
    const response = await fetch(url);
    await handleApiError(response);
    
    const data = await response.json();
    
    // If the API returns an error object, throw it
    if (data && data.error) {
      throw new Error(data.error);
    }
    
    // Return the data directly as WeedingRangeResponse since the API structure matches
    return {
      count: data.count,
      min_age: data.min_age,
      max_age: data.max_age,
      min_charges: data.min_charges,
      max_charges: data.max_charges,
      min_inactive_months: data.min_inactive_months,
      max_inactive_months: data.max_inactive_months,
      age_distribution: data.age_distribution || [],
      doa_distribution: data.doa_distribution || [],
      charges_distribution: data.charges_distribution || [],
      inactivity_distribution: data.inactivity_distribution || [],
      criteria: {
        filterType: "dead", // Since find is primarily about inactive items
        libraryCode,
        collectionCode
      }
    } as WeedingRangeResponse;
    
  } catch (error) {
    console.error('Error fetching find statistics:', error);
    throw error;
  }
};


// Define an interface for the new response structure
export interface FindResultsResponse {
  totalItems: number;
  onLoanItems: {
    count: number;
    percentage: number;
    items: any[];
  };
  availableItems: {
    count: number;
    percentage: number;
    items: any[];
  };
  statusBreakdown: Array<{
    status: string;
    displayName: string;
    count: number;
    percentage: number;
    items: any[];
  }>;
  criteria: {
    statuses: string[];
    databaseValues: string[];
    libraryCode?: string;
    collectionCode?: string;
    inactiveWeeks?: number | null;
  };
}


/**
 * Fetches items with specific statuses and returns the full structured response
 * @param {FindParams} params - Search parameters
 * @returns {Promise<FindResultsResponse>} A promise that resolves to the structured response
 * @throws Will throw an error if the request fails
 */
export const fetchFindResultsWithBreakdown = async (params: FindParams): Promise<FindResultsResponse> => {
  // Convert single status to array for consistent handling
  const statusArray = Array.isArray(params.status) ? params.status : [params.status];
  
  // Validate status parameters
  const validStatuses = ['missing', 'lost', 'claimed', 'intransit'];
  const invalidStatuses = statusArray.filter(s => !validStatuses.includes(s));
  
  if (statusArray.length === 0 || invalidStatuses.length > 0) {
    throw new Error('Status parameter is required and must contain one or more of: missing, lost, claimed, intransit');
  }

  // Build the API request URL with query parameters
  let url = `${API_BASE_URL}/find/results?status=${statusArray.map(s => encodeURIComponent(s)).join(',')}`;
  
  // Add library code parameter if not ALL_LIBRARIES
  if (params.libraryCode && params.libraryCode !== "ALL_LIBRARIES") {
    url += `&libraryCode=${encodeURIComponent(params.libraryCode)}`;
  }
  
  // Add optional collection code if provided and not ALL
  if (params.collectionCode && params.collectionCode !== "ALL") {
    url += `&collectionCode=${encodeURIComponent(params.collectionCode)}`;
  }
  
  // Add optional inactive weeks if provided
  if (params.inactiveWeeks !== undefined) {
    url += `&inactiveWeeks=${params.inactiveWeeks}`;
  }

  // Make the API request
  console.log("Find Results with Breakdown API URL:", url);
  const response = await fetch(url);
  await handleApiError(response);
  
  const data = await response.json() as FindResultsResponse;
  
  // If the API returns an error object, throw it
  if ((data as any).error) {
    throw new Error((data as any).error);
  }
  
  // Map the items in the response to Book objects
  return {
    ...data,
    availableItems: {
      ...data.availableItems,
      items: data.availableItems.items.map(mapItemFields)
    },
    onLoanItems: {
      ...data.onLoanItems,
      items: data.onLoanItems.items.map(mapItemFields)
    },
    statusBreakdown: data.statusBreakdown.map(group => ({
      ...group,
      items: group.items.map(mapItemFields)
    }))
  };
};

/**
 * Fetches data formatted for pie charts showing status distribution
 * @param {Object} params - Search parameters
 * @param {string|string[]} params.status - Single status or array of statuses (missing, lost, claimed, intransit)
 * @param {string} [params.libraryCode] - Optional library code filter
 * @param {string} [params.collectionCode] - Optional collection code filter
 * @param {number} [params.inactiveWeeks] - Optional number of weeks with no activity
 * @returns {Promise<FindAllPieChartResponse>} A promise that resolves to formatted pie chart data for all chart types
 * @throws Will throw an error if the request fails
 */
export const fetchFindPieData = async (params: FindParams): Promise<FindAllPieChartResponse> => {
  // Validate and filter input
  const rawStatuses = Array.isArray(params.status) ? params.status : [params.status];
  
  // Ensure we're only using valid, non-empty statuses
  const statusArray = rawStatuses.filter(s => 
    s !== "" && s !== undefined && s !== null && 
    ['missing', 'lost', 'claimed', 'intransit'].includes(s)
  );
  
  console.log("fetchFindPieData called with filtered statuses:", statusArray);
  
  // If no valid statuses, default to 'missing' to ensure the API call succeeds
  if (statusArray.length === 0) {
    console.log("No valid statuses found, defaulting to 'missing'");
    statusArray.push('missing');
  }

  // Updated URL to use the new allpiecharts endpoint
  let url = `${API_BASE_URL}/find/allpiecharts?status=${statusArray.map(s => encodeURIComponent(s)).join(',')}`;
  
  // Add library code if provided
  if (params.libraryCode && params.libraryCode !== "ALL_LIBRARIES") {
    url += `&libraryCode=${encodeURIComponent(params.libraryCode)}`;
  }
  
  // Add collection code if provided
  if (params.collectionCode) {
    url += `&collectionCode=${encodeURIComponent(params.collectionCode)}`;
  }
  
  // Add optional inactive weeks if provided
  if (params.inactiveWeeks !== undefined) {
    url += `&inactiveWeeks=${params.inactiveWeeks}`;
  }

  console.log("Find pie chart API URL:", url);

  // Make the API request with detailed logging
  try {
    const response = await fetch(url);
    console.log("Response status:", response.status);
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error("API Error Response:", errorText);
      throw new Error(`API error: ${response.status} ${response.statusText}`);
    }
    
    const data = await response.json();
    
    // If the API returns an error object, throw it with details
    if (data && data.error) {
      console.error("API returned error object:", data.error);
      throw new Error(data.error);
    }
    
    return data as FindAllPieChartResponse;
  } catch (error) {
    console.error('Error fetching find pie chart data:', error);
    throw error;
  }
}

// Add this new interface for the response type
export interface FindAllPieChartResponse {
  totalItems: number;
  onLoanItems: number; // New field (will be 0 for Find items)
  availableItems: number; // New field
  excludedItems: number; // New field
  includedItems: number; // New field
  criteria: {
    statuses: string[];
    databaseValues: string[];
    libraryCode?: string;
    collectionCode?: string;
    inactiveWeeks?: number;
  };
  charts: {
    status?: ChartSection;
    age: ChartSection;
    inactivity: ChartSection;
    library?: ChartSection; // New chart type
    collection?: ChartSection; // New chart type
  };
}


interface ChartSection {
  includedItems: number;
  excludedItems: number;
  itemsByCategory: Array<{
    category: string;
    count: number;
    percentage: number;
    color: string;
  }>;
  pieChartData: {
    labels: string[];
    datasets: Array<{
      data: number[];
      backgroundColor: string[];
      hoverBackgroundColor: string[];
    }>;
  };
}

/**
 * Fetches data formatted for ALL pie chart types in a single response with excluded items tracking
 * @param {string} serverlessUrl - The serverless URL from settings context
 * @param {FindParams} params - Search parameters
 * @returns {Promise<LibraryChartDataResponse & { totalCharges?: number; earliestDate?: string; latestDate?: string; missingItems?: number; }>} A promise that resolves to formatted data for all chart types
 * @throws Will throw an error if required parameters are missing or if the request fails
 */
export const fetchAllFindPieData = async (serverlessUrl: string, params: FindParams): Promise<LibraryChartDataResponse & {
  totalCharges?: number;
  earliestDate?: string;
  latestDate?: string;
  missingItems?: number;
}> => {
  // Validate and filter input
  const rawStatuses = Array.isArray(params.status) ? params.status : [params.status];
  
  // Ensure we're only using valid, non-empty statuses
  const statusArray = rawStatuses.filter(s => 
    s !== "" && s !== undefined && s !== null && 
    ['missing', 'lost', 'claimed', 'intransit'].includes(s)
  );
  
  console.log("fetchAllFindPieData called with filtered statuses:", statusArray);
  
  // If no valid statuses, throw an error
  if (statusArray.length === 0) {
    throw new Error('Status parameter is required and must contain one or more of: missing, lost, claimed, intransit');
  }

  // Build the API request URL with query parameters - NOW USES passed serverlessUrl
  let url = `${serverlessUrl}/chartdata?`;

  // Add status parameter - join multiple statuses with commas
  url += `status=${statusArray.map(s => encodeURIComponent(s)).join(',')}&`;
  
  // Add libraryCode if provided and not "ALL_LIBRARIES"
  if (params.libraryCode && params.libraryCode !== "ALL_LIBRARIES") {
    url += `libraryCode=${encodeURIComponent(params.libraryCode)}&`;
  }
  
  // Add collectionCode if provided and not "ALL"
  if (params.collectionCode && params.collectionCode !== "ALL") {
    url += `collectionCode=${encodeURIComponent(params.collectionCode)}&`;
  }
  
  // Convert inactiveWeeks to inactiveMonths and add to URL
  if (params.inactiveWeeks !== undefined) {
    const inactiveMonths = Math.round(params.inactiveWeeks); // Convert weeks to months (4.33 weeks per month)
    url += `inactiveMonths=${inactiveMonths}&`;
  }

  // Remove trailing '&' or '?' if present
  url = url.replace(/[&?]$/, '');

  console.log("Find all pie charts API URL:", url);

  // Make the API request with detailed logging
  try {
    const response = await fetch(url);
    console.log("Response status:", response.status);
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error("API Error Response:", errorText);
      throw new Error(`API error: ${response.status} ${response.statusText}`);
    }
    
    const data = await response.json();
    
    // If the API returns an error object, throw it with details
    if (data && data.error) {
      console.error("API returned error object:", data.error);
      throw new Error(data.error);
    }

    // Unpack all additional properties from the response (same as fetchLibraryChartData)
    const { totalCharges, earliestDate, latestDate, missingItems, ...rest } = data;

    // For each chart, ensure itemsByCategory includes all properties (same as fetchLibraryChartData)
    const charts: Record<string, ChartSection> = {};
    if (rest.charts) {
      Object.entries(rest.charts).forEach(([key, chart]) => {
        const chartObj = chart as any;
        charts[key] = {
          ...(typeof chartObj === "object" && chartObj ? chartObj : {}),
          itemsByCategory: Array.isArray(chartObj.itemsByCategory)
            ? chartObj.itemsByCategory.map((item: any) => ({
                ...item,
                totalCharges: item.totalCharges,
                earliestDate: item.earliestDate,
                latestDate: item.latestDate,
                missing: item.missing,
              }))
            : [],
        };
      });
    }

    return {
      ...rest,
      totalCharges,
      earliestDate,
      latestDate,
      missingItems,
      charts,
    };
  } catch (error) {
    console.error('Error fetching all find pie chart data:', error);
    throw error;
  }
};

// Helper function to generate consistent colors for categories
function generateColorForCategory(category: string, chartType: string): string {
  const colors = [
    '#4e79a7', '#f28e2c', '#e15759', '#76b7b2', 
    '#59a14f', '#edc949', '#af7aa1', '#ff9da7', 
    '#9c755f', '#bab0ab'
  ];
  
  // Generate a deterministic index based on category string
  const index = Math.abs(
    Array.from(category + chartType).reduce((acc, char) => {
      return acc + char.charCodeAt(0);
    }, 0) % colors.length
  );
  
  return colors[index];
}


// Add date formatting utility function
const formatDateField = (dateString: string | null | undefined): string | undefined => {
  if (!dateString) return undefined;
  
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return undefined;
    
    // Format as YYYY-MM-DD
    return date.toISOString().split('T')[0];
  } catch (error) {
    console.warn('Invalid date format:', dateString);
    return undefined;
  }
};

// Enhanced mapItemFields function with date formatting
const mapItemFieldsWithDateFormatting = (item: any): Book => {
  const mappedItem = mapItemFields(item);
  
  // Format date fields in humeLibraryData if they exist
  if (mappedItem.humeLibraryData) {
    mappedItem.humeLibraryData = {
      ...mappedItem.humeLibraryData,
      item_last_activity_date: formatDateField(mappedItem.humeLibraryData.item_last_activity_date),
      item_created_date: formatDateField(mappedItem.humeLibraryData.item_created_date),
    };
  }
  
  return mappedItem;
};
