import { 
    PruneParams, 
    WeedParams, 
    WeedingRangeResponse, 
    WeedType, 
    WeedingDistributionResponse
  } from '../types/types';
  import { API_BASE_URL, SERVERLESS_URL, mapItemFields, handleApiError } from './utils';
  import { ChartData, ChartSection } from '../types/types'; // Adjust the import path as necessary
  import { Book } from '../types/types';
import { getCollectionsInGroup } from "../utils/collectionGroupings";
import { LibraryChartDataResponse } from './analysis';


  
  // Remove the old WeedingPieChartResponse and ChartWithAvailability interfaces
  // They are no longer needed since we're using the shared types

  export interface WeedingDevParams {
    filterType: "grubby" | "dead" | "tooold" | "doa";
    libraryCode?: string;
    collectionCode?: string | string[];
    threshold?: number;
    maxThreshold?: number; // NEW: Add max threshold parameter
    inactiveMonths?: number;
    yearsOld?: number;
    createdYears?: number;
    maxCreatedYears?: number; // NEW: Add max created years parameter
    createdMonths?: number; // NEW: Add createdMonths for DOA filtering
    maxCreatedMonths?: number; // NEW: Add maxCreatedMonths for DOA filtering
    author?: string;
    title?: string;
    bisac?: string; // BISAC category filter
    chartType?: "age" | "inactivity" | "charges";
  }


  
  /**
   * Fetches items for pruning based on activity date and library code
   * @param {PruneParams} params - Parameters for filtering items for pruning
   * @returns {Promise<Book[]>} A promise that resolves to an array of items matching the criteria
   * @throws Will throw an error if required parameters are missing or if the request fails
   */
  export const fetchPrunableItems = async (params: PruneParams): Promise<Book[]> => {
    // Validate input parameters
    if (!params.date || params.date.trim() === '') {
      throw new Error('Date parameter is required (format: YYYY-MM-DD)');
    }
  
    if (!params.libraryCode || params.libraryCode.trim() === '') {
      throw new Error('Library code parameter is required');
    }
  
    // Build the API request URL with query parameters
    const url = `${API_BASE_URL}/items/prune?date=${encodeURIComponent(params.date)}&libraryCode=${encodeURIComponent(params.libraryCode)}`;

  
    // Make the API request
    const response = await fetch(url);
    await handleApiError(response);
    
    const data = await response.json();
    
    // If the API returns an error object, throw it
    if (data && data.error) {
      throw new Error(data.error);
    }
    
    return Array.isArray(data) ? data.map(mapItemFieldsWithDateFormatting) : [];
  };
  
  /**
   * Fetches items for weeding based on activity date, library code, and minimum charges
   * @param {WeedParams} params - Parameters for filtering items for weeding
   * @returns {Promise<Item[]>} A promise that resolves to an array of items matching the criteria
   * @throws Will throw an error if required parameters are missing or if the request fails
   */
  export const fetchWeedableItems = async (params: WeedParams): Promise<Book[]> => {
    // Validate input parameters
    if (!params.date || params.date.trim() === '') {
      throw new Error('Date parameter is required (format: YYYY-MM-DD)');
    }
  

  
    // Build the API request URL with query parameters
    let url = `${API_BASE_URL}/items/weed?date=${encodeURIComponent(params.date)}&libraryCode=${encodeURIComponent(params.libraryCode)}`;
    
    // Add optional minCharges parameter if provided
    if (params.minCharges !== undefined) {
      url += `&minCharges=${params.minCharges}`;
    }
  
    // Make the API request
    const response = await fetch(url);
    await handleApiError(response);
    
    const data = await response.json();
    
    // If the API returns an error object, throw it
    if (data && data.error) {
      throw new Error(data.error);
    }
    
    return Array.isArray(data) ? data.map(mapItemFieldsWithDateFormatting) : [];
  };
  
  /**
   * Fetches items for weeding based on advanced filtering criteria
   * @param {WeedingDevParams} params - Parameters for filtering items
   * @returns {Promise<Item[]>} A promise that resolves to an array of items matching the criteria
   * @throws Will throw an error if required parameters are missing or if the request fails
   */
  export const fetchWeedableItemsNew = async (params: WeedingDevParams): Promise<Book[]> => {
    // Validate required input parameters

  
    if (!params.filterType) {
      throw new Error('Filter type parameter is required (grubby, dead, tooold, doa)');
    }
  
    // Build the API request URL with query parameters
    let url = `${API_BASE_URL}/items/weedingdev?`;//libraryCode=${encodeURIComponent(params.libraryCode)}`;

        // Add optional collection code if provided
        if (params.libraryCode) {
          url += `&libraryCode=${encodeURIComponent(params.libraryCode)}`;
        }
    
    // Add optional collection code if provided - handle both string and string[]
    if (params.collectionCode) {
      if (Array.isArray(params.collectionCode)) {
        // Join multiple collection codes with comma
        url += `&collectionCode=${encodeURIComponent(params.collectionCode.join(','))}`;
      } else {
        url += `&collectionCode=${encodeURIComponent(params.collectionCode)}`;
      }
    }
    
    // Add filter type
    url += `&filterType=${encodeURIComponent(params.filterType)}`;
    
    // Add filter-specific parameters based on filter type
    switch (params.filterType) {
      case 'grubby':
        if (params.threshold !== undefined) {
          url += `&threshold=${params.threshold}`;
        }
        break;
      case 'dead':
        if (params.inactiveMonths !== undefined) {
          url += `&inactiveMonths=${params.inactiveMonths}`;
        }
        break;
      case 'tooold':
        if (params.yearsOld !== undefined) {
          url += `&yearsOld=${params.yearsOld}`;
        }
        break;
      case 'doa':
        if (params.createdYears !== undefined) {
          url += `&createdYears=${params.createdYears}`;
        }
        break;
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
    
    return Array.isArray(data) ? data.map(mapItemFieldsWithDateFormatting) : [];
  };
  
  /**
   * Fetches the ranges for weeding parameters (activity dates and charges)
   * @param {string} [libraryCode] - Optional library code to filter the ranges
   * @param {string} [collectionCode] - Optional collection code to further filter the ranges
   * @returns {Promise<WeedingRangeResponse>} A promise that resolves to the range values
   * @throws Will throw an error if the request fails
   */
  export const fetchWeedingRanges = async (
    libraryCode?: string,
    collectionCode?: string
  ): Promise<WeedingRangeResponse> => {
    let url = `${API_BASE_URL}/items/weed/ranges`;
    
    const params = [];
    if (libraryCode) {
      params.push(`libraryCode=${encodeURIComponent(libraryCode)}`);
    }
    
    if (collectionCode) {
      params.push(`collectionCode=${encodeURIComponent(collectionCode)}`);
    }
    
    if (params.length > 0) {
      url += `?${params.join('&')}`;
    }
  
    const response = await fetch(url);
    await handleApiError(response);
    
    const data = await response.json();
    
    if (data && data.error) {
      throw new Error(data.error);
    }
    
    return data;
  };
  
  /**
   * Fetches the distribution of values for different weeding criteria
   * @param {WeedType} weedType - The type of weeding distribution to fetch ('grubby', 'inactive', 'old', 'doa')
   * @param {string} [libraryCode] - Optional library code to filter by
   * @param {string} [collectionCode] - Optional collection code to further filter the results
   * @returns {Promise<WeedingDistributionResponse>} A promise that resolves to the distribution data
   * @throws Will throw an error if the request fails or if weedType is invalid
   */
  export const fetchWeedingDistribution = async (
    weedType: WeedType,
    libraryCode?: string,
    collectionCode?: string
  ): Promise<WeedingDistributionResponse> => {
    // Validate weed type parameter
    const validTypes: WeedType[] = ['grubby', 'tooold', 'dead', 'doa'];
    if (!validTypes.includes(weedType)) {
      throw new Error(`Invalid weed type. Must be one of: ${validTypes.join(', ')}`);
    }
  
    // Build the API request URL with query parameters
    let url = `${API_BASE_URL}/items/weed/distributions?weedType=${encodeURIComponent(weedType)}`;
    
    // Add optional parameters if provided
    if (libraryCode) {
      url += `&libraryCode=${encodeURIComponent(libraryCode)}`;
    }
    if (collectionCode) {
      url += `&collectionCode=${encodeURIComponent(collectionCode)}`;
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





  // Update the interface to match the new endpoint response
export interface WeedingCountResponse {
  total: number;
  onLoan: number;
  missing: number;
  available: number;
  criteria?: {
    libraryCode?: string;
    collectionCode?: string;
    params: {
      minCharges: number | null;
      inactiveMonths: number | null;
      createdYears: number | null;
    };
  };
}

// Now update the function to use the analysis/count endpoint
export const fetchWeedingCount = async (params: WeedingDevParams & { 
  author?: string; 
  title?: string;
  // NEW: Add weeding-specific max range parameters
  maxWeedingInactiveMonths?: number;
  maxYearsOld?: number;
  maxWeedingCreatedYears?: number;
  createdMonths?: number; // NEW: Add createdMonths parameter
  maxCreatedMonths?: number; // NEW: Add maxCreatedMonths parameter
}): Promise<WeedingCountResponse> => {
  // Build the API request URL with query parameters - using the same endpoint as fetchItemsCount
  let url = `${SERVERLESS_URL}/count?`;

  // Add libraryCode if provided
  if (params.libraryCode && params.libraryCode !== "ALL_LIBRARIES") {
    url += `libraryCode=${encodeURIComponent(params.libraryCode)}&`;
  }

  // Handle collectionCode with group unpacking
  if (params.collectionCode) {
    let processedCollectionCode: string | string[] | undefined;

    if (Array.isArray(params.collectionCode)) {
      // Handle array of collection codes
      const expandedCollections: string[] = [];
      
      for (const code of params.collectionCode) {
        if (code.startsWith("GROUP_")) {
          const groupName = code.replace("GROUP_", "").replace(/_/g, " ");
          //console.log('Processing GROUP collection in count:', code, 'Group name:', groupName);
          const collectionsInGroup = getCollectionsInGroup(groupName);
          //console.log('Collections in group for count:', collectionsInGroup);
          expandedCollections.push(...collectionsInGroup);
        } else {
          expandedCollections.push(code);
        }
      }
      
      if (expandedCollections.length > 0) {
        url += `collectionCode=${encodeURIComponent(expandedCollections.join(','))}&`;
      }
    } else {
      // Handle single collection code
      if (params.collectionCode.startsWith("GROUP_")) {
        const groupName = params.collectionCode.replace("GROUP_", "").replace(/_/g, " ");
        //console.log('Processing GROUP collection in count:', params.collectionCode, 'Group name:', groupName);
        const collectionsInGroup = getCollectionsInGroup(groupName);
        //console.log('Collections in group for count:', collectionsInGroup);
        
        if (collectionsInGroup.length > 0) {
          url += `collectionCode=${encodeURIComponent(collectionsInGroup.join(','))}&`;
        }
      } else {
        url += `collectionCode=${encodeURIComponent(params.collectionCode)}&`;
      }
    }
  }

  // Add author parameter for search operations
  if (params.author && params.author.trim().length > 0) {
    url += `author=${encodeURIComponent(params.author.trim())}&`;
  }

  // Add title parameter for search operations
  if (params.title && params.title.trim().length > 0) {
    url += `title=${encodeURIComponent(params.title.trim())}&`;
  }

  // Add filter parameters directly based on which ones are provided
  // Map from filterType-specific parameters to the endpoint parameters
  if (params.filterType === 'grubby' && params.threshold !== undefined) {
    url += `minCharges=${params.threshold}&`;
    // Add maxCharges parameter for grubby filter
    if (params.maxThreshold !== undefined) {
      url += `maxCharges=${params.maxThreshold}&`;
    }
  }

  if (params.filterType === 'dead' && params.inactiveMonths !== undefined) {
    url += `inactiveMonths=${params.inactiveMonths}&`;
    // NEW: Add max inactive months for dead filter
    if (params.maxWeedingInactiveMonths !== undefined) {
      url += `maxInactiveMonths=${params.maxWeedingInactiveMonths}&`;
    }
  }

  if (params.filterType === 'tooold' && params.yearsOld !== undefined) {
    url += `createdYears=${params.yearsOld}&`;
    // NEW: Add max created years for tooold filter
    if (params.maxYearsOld !== undefined) {
      url += `maxCreatedYears=${params.maxYearsOld}&`;
    }
  }

  if (params.filterType === 'doa' && params.createdMonths !== undefined) {
    // NEW: Use createdMonths directly instead of converting from years
    url += `createdMonths=${params.createdMonths}&`;
    // NEW: Add max created months for doa filter
    if (params.maxCreatedMonths !== undefined) {
      url += `maxCreatedMonths=${params.maxCreatedMonths}&`;
    }
  }

  // Remove trailing '&' or '?' if present
  url = url.replace(/[&?]$/, '');

  console.log("Final API URL:", url); 

  // Make the API request
  try {
    const response = await fetch(url);
    await handleApiError(response);

    const data = await response.json();

    // If the API returns an error object, throw it
    if (data && data.error) {
      throw new Error(data.error);
    }

    const countData = { ...data };
    delete countData.lostAssumed;
    return countData as WeedingCountResponse;
  } catch (error) {
    console.error('Error fetching weeding count:', error);
    throw error;
  }
};

/**
 * Fetches comprehensive age or usage data for items based on library and collection
 * @param {string} [libraryCode] - Optional library code to filter by
 * @param {string} [collectionCode] - Optional collection code to further filter the results
 * @returns {Promise<WeedingRangeResponse>} A promise that resolves to weeding statistics with distribution data
 * @throws Will throw an error if the request fails
 */
export const fetchWeedingStatistics = async (
  libraryCode?: string,
  collectionCode?: string
): Promise<WeedingRangeResponse> => {
  // Build the API request URL with query parameters
  let url = `${SERVERLESS_URL}/allstatistics?`;

  // Add optional parameters if provided
  if (libraryCode && libraryCode !== "ALL_LIBRARIES") {
    url += `libraryCode=${encodeURIComponent(libraryCode)}&`;
  }

  if (collectionCode) {
    url += `collectionCode=${encodeURIComponent(collectionCode)}&`;
  }

  // Remove trailing '&' or '?' if present
  url = url.replace(/[&?]$/, '');

  // Make the API request
  try {
    const response = await fetch(url);

    // Handle HTTP errors
    await handleApiError(response);

    const data = await response.json();

    // If the API returns an error object, throw it
    if (data && data.error) {
      throw new Error(data.error);
    }

    // Validate the response structure
    if (!data.hasOwnProperty('count') || 
        !Array.isArray(data.age_distribution) ||
        !Array.isArray(data.charges_distribution) ||
        !Array.isArray(data.inactivity_distribution)) {
      throw new Error('Invalid response structure from weeding statistics endpoint');
    }

    // Return the data with proper typing
    return {
      count: data.count,
      min_age: data.min_age,
      max_age: data.max_age,
      min_charges: data.min_charges,
      max_charges: data.max_charges,
      min_inactive_months: data.min_inactive_months,
      max_inactive_months: data.max_inactive_months,
      age_distribution: data.age_distribution,
      doa_distribution: data.doa_distribution, // Ensure this is included
      charges_distribution: data.charges_distribution,
      inactivity_distribution: data.inactivity_distribution,
      criteria: data.criteria
    } as WeedingRangeResponse;
  } catch (error) {
    console.error("Error fetching weeding statistics:", error);
    throw error;
  }
};

/**
 * Fetches data formatted for ALL pie chart types in a single response, with on-loan and excluded data
 * @param {WeedingDevParams} params - Parameters for filtering items
 * @returns {Promise<LibraryChartDataResponse & { totalCharges?: number; earliestDate?: string; latestDate?: string; missingItems?: number; }>} A promise that resolves to data for all chart types
 * @throws Will throw an error if required parameters are missing or if the request fails
 */
export const fetchWeedingPieData = async (params: WeedingDevParams & { collectionCode?: string | string[] }): Promise<LibraryChartDataResponse & {
  totalCharges?: number;
  earliestDate?: string;
  latestDate?: string;
  missingItems?: number;
}> => {
  // Build the API request URL with query parameters - using the same endpoint as fetchLibraryChartData
  let url = `${SERVERLESS_URL}/chartdata?`;

  // Add libraryCode if provided and not "ALL_LIBRARIES"
  if (params.libraryCode && params.libraryCode !== "ALL_LIBRARIES") {
    url += `libraryCode=${encodeURIComponent(params.libraryCode)}&`;
  }

  // Handle collectionCode - can be a single string or array of strings (same as fetchLibraryChartData)
  if (params.collectionCode) {
    if (Array.isArray(params.collectionCode)) {
      // Multiple collection codes - combine them into a comma-separated string
      const combinedCodes = params.collectionCode.join(',');
      url += `collectionCode=${encodeURIComponent(combinedCodes)}&`;
      //console.log('Sending multiple collection codes:', params.collectionCode, 'as:', combinedCodes);
    } else {
      // Single collection code
      url += `collectionCode=${encodeURIComponent(params.collectionCode)}&`;
      //console.log('Sending single collection code:', params.collectionCode);
    }
  }

  // Add filter parameters directly (no filterType needed)
  // minCharges parameter
  if (params.threshold !== undefined) {
    url += `minCharges=${params.threshold}&`;
  }

  // inactiveMonths parameter  
  if (params.inactiveMonths !== undefined) {
    url += `inactiveMonths=${params.inactiveMonths}&`;
  }

  // yearsOld -> createdYears parameter
  if (params.yearsOld !== undefined) {
    url += `createdYears=${params.yearsOld}&`;
  }

  // DOA filter - use the new doa parameter with createdMonths
  if (params.filterType === "doa") {
    console.log('Using DOA filter for weeding pie chart data');
    url += `doa=true&`; // Enable DOA filtering
    if (params.createdMonths !== undefined) {
      // NEW: Use createdMonths directly instead of converting from years
      url += `createdMonths=${params.createdMonths}&`;
    }
    if (params.maxCreatedMonths !== undefined) {
      // NEW: Add max created months for DOA filter
      url += `maxCreatedMonths=${params.maxCreatedMonths}&`;
    }
  }

  // Remove trailing '&' or '?' if present
  url = url.replace(/[&?]$/, '');

  // Make the API request
  try {
    const response = await fetch(url);
    await handleApiError(response);

    const data = await response.json();

    // If the API returns an error object, throw it
    if (data && data.error) {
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
    console.error('Error fetching weeding pie chart data:', error);
    throw error;
  }
};

// Helper function to generate consistent colors for categories
function generateColorForCategory(category: string, chartType: string): string {
  // This is a placeholder - you can implement your own color logic
  // Based on the category and chart type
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
