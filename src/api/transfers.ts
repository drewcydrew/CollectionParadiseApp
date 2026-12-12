import { 
  Item, 
  TransferParams
} from '../types/types';
import { API_BASE_URL, SERVERLESS_URL, mapItemFields, handleApiError } from './utils';
import { Book } from '../types/types';
import { WeedingRangeResponse } from '../types/types';
import { getCollectionsInGroup } from '../utils/collectionGroupings';
import { LibraryChartDataResponse } from './analysis';

interface ChartSection {
  includedItems: number;
  excludedItems: number;
  onLoanItems: number;
  availableItems: number;
  itemsByCategory: Array<{
    category: string;
    count: number;
    onLoan: number;
    available: number;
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



// Add new interface for borrowing statistics response
export interface BorrowStatisticsResponse {
  count: number;
  charges: {
    min_charges: number;
    max_charges: number;
    charges: number[];
  };
}

export interface TransferPieChartResponse {
  totalItems: number;
  onLoanItems: number;
  availableItems: number;
  excludedItems: number; // New field
  includedItems: number; // New field
  criteria: {
    filterType?: string;
    library?: string;
    collectionCode?: string;
    params: any;
  };
  charts: {
    age?: ChartSection;
    inactivity?: ChartSection;
    charges?: ChartSection;
    library?: ChartSection;
    status?: ChartSection;
    collection?: ChartSection; // New chart type
  };
}


// Add interface for transfer results response
export interface TransferResultsResponse {
  items: any[];
  count: number;
  criteria: {
    libraryCode: string;
    collectionCode?: string;
    createdYears?: number;
    minCharges?: number;
    inactiveMonths?: number;
  };
}

// Replace with this enhanced interface with a new name
export interface EnhancedTransferResultsResponse {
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
  breakdownByStatus: {
    trulyAvailable: {
      count: number;
      percentage: number;
      description: string;
    };
    onLoan: {
      count: number;
      percentage: number;
      description: string;
    };
    problemStatuses: {
      count: number;
      percentage: number;
      description: string;
      breakdown: Array<{
        status: string;
        count: number;
        percentage: number;
        items: any[];
      }>;
    };
  };
  items: any[];
  criteria: {
    libraryCode?: string;
    collectionCode?: string;
    params: {
      minCharges: { minCharges: number } | null;
      inactiveMonths: { inactiveMonths: number } | null;
      createdYears: { createdYears: number } | null;
    };
  };
}

/**
 * Enhanced transfer parameters interface that includes createdYears
 */
export interface EnhancedTransferParams {
  libraryCode?: string;
  collectionCode?: string;
  ageYears?: number;
  minCharges?: number;
  maxCharges?: number;
  inactiveMonths?: number;
  maxInactiveMonths?: number; // ✅ ADD this
  createdYears?: number;
  maxCreatedYears?: number; // ✅ ADD this
  bisac?: string; // BISAC category filter
}

export interface AgeStatisticsResponse {
  count: number;
  age_years: {
    min_age: number;
    max_age: number;
    avg_age: string;
    current_year: number;
    distribution: number[];
  };
  year_frequency: Array<{
    year: number;
    count: number;
  }>;
  criteria: {
    libraryCode?: string;
    collectionCode?: string;
    minCharges?: number;
    inactiveMonths?: number;
    createdYears?: number;
  };
}

// Add new interface for inactivity statistics response
export interface InactivityStatisticsResponse {
  count: number;
  inactivity_months: {
    min_inactive: number;
    max_inactive: number;
    avg_inactive: string;
    current_date: string;
    distribution: number[];
  };
  activity_frequency: Array<{
    year: number;
    month: number;
    count: number;
    yearMonth: string;
  }>;
  criteria: {
    libraryCode?: string;
    collectionCode?: string;
    minCharges?: number;
    inactiveMonths?: number;
    createdYears?: number;
  };
}

export interface TransferCountResponse {
  totalItems: number;
  onLoanItems: {
    count: number;
    percentage: number;
  };
  availableItems: {
    count: number;
    percentage: number;
  };
  breakdownByStatus: {
    trulyAvailable: {
      count: number;
      percentage: number;
      description: string;
    };
    onLoan: {
      count: number;
      percentage: number;
      description: string;
    };
    problemStatuses: {
      count: number;
      percentage: number;
      description: string;
    };
  };
  criteria: {
    libraryCode?: string;
    collectionCode?: string;
    params: {
      minCharges: { minCharges: number } | null;
      inactiveMonths: { inactiveMonths: number } | null;
      createdYears: { createdYears: number } | null;
    };
  };
}

/**
 * Fetches items that could be candidates for transfer based on filtering criteria
 * @param {TransferParams} params - Parameters for filtering transfer candidates
 * @returns {Promise<Book[]>} A promise that resolves to an array of items matching the criteria
 * @throws Will throw an error if required parameters are missing or if the request fails
 */
export const fetchItemsForTransfer = async (params: TransferParams): Promise<Book[]> => {
  // Validate required input parameter
  if (!params.libraryCode || params.libraryCode.trim() === '') {
    throw new Error('Library code parameter is required');
  }

  // Build the API request URL with query parameters
  let url = `${API_BASE_URL}/items/transfer?libraryCode=${encodeURIComponent(params.libraryCode)}`;
  
  // Add optional parameters if provided
  if (params.collectionCode) {
    url += `&collectionCode=${encodeURIComponent(params.collectionCode)}`;
  }
  
  if (params.ageYears !== undefined) {
    url += `&ageYears=${params.ageYears}`;
  }
  
  if (params.minCharges !== undefined) {
    url += `&minCharges=${params.minCharges}`;
  }
  
  if (params.inactiveMonths !== undefined) {
    url += `&inactiveMonths=${params.inactiveMonths}`;
  }

  // Make the API request
  const response = await fetch(url);
  
  if (!response.ok) {
    // Handle different error responses based on status code
    if (response.status === 400) {
      const errorData = await response.json();
      throw new Error(errorData.error || 'Invalid parameters provided');
    } else {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
  }
  
  const data = await response.json();
  
  // If the API returns an error object, throw it
  if (data && data.error) {
    throw new Error(data.error);
  }
  
  return Array.isArray(data) ? data.map(mapItemFieldsWithDateFormatting) : [];
};

/**
 * Fetches statistics for transfer filtering with optional parameters
 * @param {string} serverlessUrl - The serverless URL from settings context
 * @param {string} [libraryCode] - Optional library code filter
 * @param {string} [collectionCode] - Optional collection code filter
 * @param {number} [minCharges] - Optional minimum charges filter
 * @param {number} [maxCharges] - Optional maximum charges filter
 * @param {number} [inactiveMonths] - Optional inactive months filter (minimum)
 * @param {number} [maxInactiveMonths] - Optional maximum inactive months filter
 * @param {number} [createdMonths] - Optional created months filter (minimum age in months)
 * @param {number} [maxCreatedMonths] - Optional maximum created months filter
 * @param {string} [author] - Optional author filter
 * @param {string} [title] - Optional title filter
 * @param {string} [subject] - Optional subject filter
 * @returns {Promise<WeedingRangeResponse>} A promise that resolves to transfer statistics
 * @throws Will throw an error if the request fails
 */
export const fetchTransferStatistics = async (
  serverlessUrl: string,
  libraryCode?: string,
  collectionCode?: string,
  minCharges?: number,
  maxCharges?: number,
  inactiveMonths?: number,
  maxInactiveMonths?: number,
  createdMonths?: number,
  maxCreatedMonths?: number,
  author?: string,
  title?: string,
  subject?: string, // NEW: Add subject parameter
  bisac?: string, // BISAC category filter
  status?: string | string[], // item status filter
  dei?: string, // DEI category filter
  itemType?: string, // Item type filter
  excludedLibraries?: string | string[],
  excludedPreviousLibraries?: string | string[],
  geography?: string, // geography filter (comma-separated codes)
): Promise<WeedingRangeResponse> => {
  // Build the API request URL with query parameters - NOW USES passed serverlessUrl
  let url = `${serverlessUrl}/allstatistics?`;

  if (geography && geography.trim().length > 0) {
    url += `geography=${encodeURIComponent(geography.trim())}&`;
  }
  
  // Add library code parameter if provided and not ALL_LIBRARIES
  if (libraryCode && libraryCode !== "ALL_LIBRARIES") {
    url += `libraryCode=${encodeURIComponent(libraryCode)}&`;
  }
  
  // Handle collection code with group unpacking (same as weeding functions)
  if (collectionCode && collectionCode !== "ALL") {
    if (collectionCode.startsWith("GROUP_")) {
      // Extract group name and get individual collections
      const groupName = collectionCode.replace("GROUP_", "").replace(/_/g, " ");
      console.log('Processing GROUP collection in transfer statistics:', collectionCode, 'Group name:', groupName);
      const collectionsInGroup = getCollectionsInGroup(groupName);
      console.log('Collections in group for transfer statistics:', collectionsInGroup);
      
      if (collectionsInGroup.length > 0) {
        url += `collectionCode=${encodeURIComponent(collectionsInGroup.join(','))}&`;
      }
    } else {
      url += `collectionCode=${encodeURIComponent(collectionCode)}&`;
    }
  }
  
  // Add author parameter for search operations
  if (author && author.trim().length > 0) {
    url += `author=${encodeURIComponent(author.trim())}&`;
  }

  // Add title parameter for search operations
  if (title && title.trim().length > 0) {
    url += `title=${encodeURIComponent(title.trim())}&`;
  }

  // NEW: Add subject parameter for search operations
  if (subject && subject.trim().length > 0) {
    url += `subject=${encodeURIComponent(subject.trim())}&`;
  }

  // Add BISAC filter parameter
  if (bisac && bisac.trim().length > 0) {
    url += `bisac=${encodeURIComponent(bisac.trim())}&`;
  }

  // Add item status filter parameter
  if (status) {
    const statusArray = Array.isArray(status) ? status : [status];
    const validStatuses = statusArray.filter(s => s !== "" && s !== undefined && s !== null);
    if (validStatuses.length > 0) {
      url += `status=${encodeURIComponent(validStatuses.join(','))}&`;
    }
  }

  if (dei && dei.trim().length > 0) {
    url += `dei=${encodeURIComponent(dei.trim())}&`;
  }

  if (itemType && itemType.trim().length > 0) {
    const itemTypeValues = itemType
      .split(',')
      .map((value) => value.trim())
      .filter((value) => value && value !== 'ALL_ITEM_TYPES');
    if (itemTypeValues.length > 0) {
      url += `itemType=${encodeURIComponent(itemTypeValues.join(','))}&`;
    }
  }

  const excludedLibraryValues: string[] = Array.isArray(excludedLibraries)
    ? excludedLibraries.map((value) => String(value ?? ''))
    : typeof excludedLibraries === 'string'
      ? [excludedLibraries]
      : [];

  const validExcludedLibraries = [...new Set(
    excludedLibraryValues
      .flatMap((value: string) => String(value ?? '').split(',').map((part) => part.trim()))
      .filter((value): value is string => Boolean(value && value !== 'NONE')),
  )];

  if (validExcludedLibraries.length > 0) {
    url += `excludedLibraries=${encodeURIComponent(validExcludedLibraries.join(','))}&`;
  }

  const excludedPreviousLibraryValues: string[] = Array.isArray(excludedPreviousLibraries)
    ? excludedPreviousLibraries.map((value) => String(value ?? ''))
    : typeof excludedPreviousLibraries === 'string'
      ? [excludedPreviousLibraries]
      : [];

  const validExcludedPreviousLibraries = [...new Set(
    excludedPreviousLibraryValues
      .flatMap((value: string) => String(value ?? '').split(',').map((part) => part.trim()))
      .filter((value): value is string => Boolean(value && value !== 'NONE')),
  )];

  if (validExcludedPreviousLibraries.length > 0) {
    url += `excludedPreviousLibraries=${encodeURIComponent(validExcludedPreviousLibraries.join(','))}&`;
  }
  
  // Add charges parameters if provided
  if (minCharges !== undefined && minCharges !== null) {
    url += `minCharges=${minCharges}&`;
  }
  
  if (maxCharges !== undefined && maxCharges !== null) {
    url += `maxCharges=${maxCharges}&`;
  }
  
  // Add inactivity parameters if provided
  if (inactiveMonths !== undefined && inactiveMonths !== null) {
    url += `inactiveMonths=${inactiveMonths}&`;
  }
  
  if (maxInactiveMonths !== undefined && maxInactiveMonths !== null) {
    url += `maxInactiveMonths=${maxInactiveMonths}&`;
  }
  
  // Add created months parameters if provided
  if (createdMonths !== undefined && createdMonths !== null) {
    url += `createdMonths=${createdMonths}&`;
  }
  
  if (maxCreatedMonths !== undefined && maxCreatedMonths !== null) {
    url += `maxCreatedMonths=${maxCreatedMonths}&`;
  }
  
  // Remove trailing '&' if present
  url = url.replace(/&$/, '');

  // Make the API request
  console.log("Transfer Statistics API URL:", url);
  
  try {
    const response = await fetch(url);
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
        !Array.isArray(data.inactivity_distribution) ||
        !Array.isArray(data.doa_distribution)) {
      throw new Error('Invalid response structure from transfer statistics endpoint');
    }
    
    // Return the data directly as WeedingRangeResponse since the API structure matches
    return {
      count: data.count,
      min_age: data.min_age,
      max_age: data.max_age,
      min_age_months: data.min_age_months,
      max_age_months: data.max_age_months,
      min_charges: data.min_charges,
      max_charges: data.max_charges,
      min_inactive_months: data.min_inactive_months,
      max_inactive_months: data.max_inactive_months,
      age_distribution: data.age_distribution || [],
      age_months_distribution: data.age_months_distribution || [],
      doa_distribution: data.doa_distribution || [],
      charges_distribution: data.charges_distribution || [],
      inactivity_distribution: data.inactivity_distribution || [],
      criteria: {
        filterType: "grubby", // Transfer is primarily about high-usage items
        libraryCode,
        collectionCode
      }
    } as WeedingRangeResponse;
    
  } catch (error) {
    console.error('Error fetching transfer statistics:', error);
    throw error;
  }
};

  
/**
 * Fetches age statistics for items based on filtering criteria
 * @param {EnhancedTransferParams} params - Optional parameters for filtering statistics
 * @returns {Promise<AgeStatisticsResponse>} A promise that resolves to age statistics
 * @throws Will throw an error if the request fails
 */
export const fetchAgeStatistics = async (params?: EnhancedTransferParams): Promise<AgeStatisticsResponse> => {
  // Build the API request URL with query parameters
  let url = `${API_BASE_URL}/transfers/agestatistics`;
  
  const queryParams = [];
  
  // Add optional parameters if provided
  if (params) {
    if (params.libraryCode) {
      queryParams.push(`libraryCode=${encodeURIComponent(params.libraryCode)}`);
    }
    
    if (params.collectionCode) {
      queryParams.push(`collectionCode=${encodeURIComponent(params.collectionCode)}`);
    }
    
    if (params.minCharges !== undefined) {
      queryParams.push(`minCharges=${params.minCharges}`);
    }
    
    if (params.inactiveMonths !== undefined) {
      queryParams.push(`inactiveMonths=${params.inactiveMonths}`);
    }
    
    if (params.createdYears !== undefined) {
      queryParams.push(`createdYears=${params.createdYears}`);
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
  
  return data as AgeStatisticsResponse;
};

/**
 * Fetches inactivity statistics for items based on filtering criteria
 * @param {EnhancedTransferParams} params - Optional parameters for filtering statistics
 * @returns {Promise<InactivityStatisticsResponse>} A promise that resolves to inactivity statistics
 * @throws Will throw an error if the request fails
 */
export const fetchInactivityStatistics = async (params?: EnhancedTransferParams): Promise<InactivityStatisticsResponse> => {
  // Build the API request URL with query parameters
  let url = `${API_BASE_URL}/transfers/inactivitystatistics`;
  
  const queryParams = [];
  
  // Add optional parameters if provided
  if (params) {
    if (params.libraryCode) {
      queryParams.push(`libraryCode=${encodeURIComponent(params.libraryCode)}`);
    }
    
    if (params.collectionCode) {
      queryParams.push(`collectionCode=${encodeURIComponent(params.collectionCode)}`);
    }
    
    if (params.minCharges !== undefined) {
      queryParams.push(`minCharges=${params.minCharges}`);
    }
    
    if (params.inactiveMonths !== undefined) {
      queryParams.push(`inactiveMonths=${params.inactiveMonths}`);
    }
    
    if (params.createdYears !== undefined) {
      queryParams.push(`createdYears=${params.createdYears}`);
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
  
  return data as InactivityStatisticsResponse;
};

/**
 * Fetches borrowing statistics for items based on filtering criteria
 * @param {EnhancedTransferParams} params - Optional parameters for filtering statistics
 * @returns {Promise<BorrowStatisticsResponse>} A promise that resolves to borrowing statistics
 * @throws Will throw an error if the request fails
 */
export const fetchBorrowStatistics = async (params?: EnhancedTransferParams): Promise<BorrowStatisticsResponse> => {
  // Build the API request URL with query parameters
  let url = `${API_BASE_URL}/transfers/borrowstatistics`;
  
  const queryParams = [];
  
  // Add optional parameters if provided
  if (params) {
    if (params.libraryCode) {
      queryParams.push(`libraryCode=${encodeURIComponent(params.libraryCode)}`);
    }
    
    if (params.collectionCode) {
      queryParams.push(`collectionCode=${encodeURIComponent(params.collectionCode)}`);
    }
    
    if (params.minCharges !== undefined) {
      queryParams.push(`minCharges=${params.minCharges}`);
    }
    
    if (params.inactiveMonths !== undefined) {
      queryParams.push(`inactiveMonths=${params.inactiveMonths}`);
    }
    
    if (params.createdYears !== undefined) {
      queryParams.push(`createdYears=${params.createdYears}`);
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
  
  return data as BorrowStatisticsResponse;
};


/**
 * Gets the raw transfer results response including items and detailed status breakdown
 * @param {EnhancedTransferParams} params - Parameters for filtering transfer candidates
 * @returns {Promise<EnhancedTransferResultsResponse>} A promise with items and metadata
 * @throws Will throw an error if the request fails
 */
export const getTransferResults = async (params: EnhancedTransferParams): Promise<EnhancedTransferResultsResponse> => {
  // Build the API request URL with query parameters
  let url = `${API_BASE_URL}/transfers/results`;
  
  const queryParams = [];
  
  // Add libraryCode only if provided
  if (params.libraryCode && params.libraryCode !== "ALL_LIBRARIES") {
    queryParams.push(`libraryCode=${encodeURIComponent(params.libraryCode)}`);
  }
  
  // Add optional parameters if provided
  if (params.collectionCode) {
    queryParams.push(`collectionCode=${encodeURIComponent(params.collectionCode)}`);
  }
  
  if (params.minCharges !== undefined) {
    queryParams.push(`minCharges=${params.minCharges}`);
  }
  
  if (params.inactiveMonths !== undefined) {
    queryParams.push(`inactiveMonths=${params.inactiveMonths}`);
  }

  if (params.createdYears !== undefined) {
    queryParams.push(`createdYears=${params.createdYears}`);
  }

  // Add query parameters to URL if any exist
  if (queryParams.length > 0) {
    url += `?${queryParams.join('&')}`;
  }

  console.log(`Fetching transfer results from: ${url}`);

  // Make the API request with improved error handling
  try {
    const response = await fetch(url);
    
    // Check if the response is OK
    if (!response.ok) {
      const errorText = await response.text();
      console.error("API Error Response:", errorText);
      throw new Error(`API error: ${response.status} ${response.statusText}`);
    }
    
    const data = await response.json();
    
    // If the API returns an error object, throw it
    if (data && data.error) {
      console.error("API returned error object:", data.error);
      throw new Error(data.error);
    }
    
    return data as EnhancedTransferResultsResponse;
  } catch (error) {
    console.error('Error fetching transfer results:', error);
    throw error;
  }
};


/**
 * Fetches the count of items available for transfer based on criteria
 * @param {string} serverlessUrl - The serverless URL from settings context
 * @param {EnhancedTransferParams} params - Parameters for filtering transfer candidates
 * @returns {Promise<TransferCountResponse>} A promise that resolves to detailed count data
 * @throws Will throw an error if the request fails
 */
export const fetchTransferCount = async (serverlessUrl: string, params: EnhancedTransferParams & { 
  author?: string; 
  title?: string;
  subject?: string; // NEW: Add subject parameter
  bisac?: string; // BISAC category filter
  geography?: string; // Geographic location filter
  // Add support for max range parameters
  maxCreatedYears?: number;
  maxInactiveMonths?: number;
}): Promise<TransferCountResponse> => {
  // Build the API request URL with query parameters - NOW USES passed serverlessUrl
  let url = `${serverlessUrl}/count?`;

  // UPDATED: Handle library codes that may be comma-separated strings
  if (params.libraryCode && params.libraryCode !== "ALL_LIBRARIES") {
    // Handle both single library codes and comma-separated multiple codes
    const libraryCodes = typeof params.libraryCode === 'string' 
      ? params.libraryCode.split(',').map(code => code.trim()).filter(code => code !== '')
      : [params.libraryCode];
    
    if (libraryCodes.length > 0) {
      url += `libraryCode=${encodeURIComponent(libraryCodes.join(','))}&`;
    }
  }

  // Handle collection code with group unpacking (same as fetchTransferStatistics)
  if (params.collectionCode && params.collectionCode !== "ALL") {
    // UPDATED: Handle comma-separated collection codes
    const collectionCodes = typeof params.collectionCode === 'string'
      ? params.collectionCode.split(',').map(code => code.trim()).filter(code => code !== '')
      : Array.isArray(params.collectionCode) 
        ? params.collectionCode 
        : [params.collectionCode];

    if (collectionCodes.length > 0) {
      const expandedCollections: string[] = [];
      
      for (const code of collectionCodes) {
        if (code.startsWith("GROUP_")) {
          const groupName = code.replace("GROUP_", "").replace(/_/g, " ");
          const collectionsInGroup = getCollectionsInGroup(groupName);
          expandedCollections.push(...collectionsInGroup);
        } else {
          expandedCollections.push(code);
        }
      }
      
      if (expandedCollections.length > 0) {
        url += `collectionCode=${encodeURIComponent(expandedCollections.join(','))}&`;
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

  // NEW: Add subject parameter for search operations
  if (params.subject && params.subject.trim().length > 0) {
    url += `subject=${encodeURIComponent(params.subject.trim())}&`;
  }

  // Add BISAC filter parameter
  if (params.bisac && params.bisac.trim().length > 0) {
    url += `bisac=${encodeURIComponent(params.bisac.trim())}&`;
  }

  // Add geography filter parameter
  if (params.geography && params.geography.trim().length > 0) {
    url += `geography=${encodeURIComponent(params.geography.trim())}&`;
  }

  // Add filter parameters based on what's provided
  if (params.minCharges !== undefined) {
    url += `minCharges=${params.minCharges}&`;
  }

  if (params.maxCharges !== undefined) {
    url += `maxCharges=${params.maxCharges}&`;
  }

  if (params.inactiveMonths !== undefined) {
    url += `inactiveMonths=${params.inactiveMonths}&`;
  }

  // NEW: Add max inactive months parameter
  if (params.maxInactiveMonths !== undefined) {
    url += `maxInactiveMonths=${params.maxInactiveMonths}&`;
  }

  if (params.createdYears !== undefined) {
    url += `createdYears=${params.createdYears}&`;
  }

  // NEW: Add max created years parameter
  if (params.maxCreatedYears !== undefined) {
    url += `maxCreatedYears=${params.maxCreatedYears}&`;
  }

  // Remove trailing '&' or '?' if present
  url = url.replace(/[&?]$/, '');

  console.log("Final Transfer Count API URL:", url);

  // Make the API request
  try {
    const response = await fetch(url);
    await handleApiError(response);

    const data = await response.json();

    // If the API returns an error object, throw it
    if (data && data.error) {
      throw new Error(data.error);
    }

    // Transform the response to match the expected TransferCountResponse structure
    // The analysis/count endpoint returns: { total, onLoan, missing, available }
    const transformedResponse: TransferCountResponse = {
      totalItems: data.total || 0,
      onLoanItems: {
        count: data.onLoan || 0,
        percentage: data.total > 0 ? Math.round((data.onLoan / data.total) * 100) : 0,
      },
      availableItems: {
        count: data.available || 0,
        percentage: data.total > 0 ? Math.round((data.available / data.total) * 100) : 0,
      },
      breakdownByStatus: {
        trulyAvailable: {
          count: data.available || 0,
          percentage: data.total > 0 ? Math.round((data.available / data.total) * 100) : 0,
          description: "Items available for checkout",
        },
        onLoan: {
          count: data.onLoan || 0,
          percentage: data.total > 0 ? Math.round((data.onLoan / data.total) * 100) : 0,
          description: "Items currently checked out",
        },
        problemStatuses: {
          count: data.missing || 0,
          percentage: data.total > 0 ? Math.round((data.missing || 0) / data.total * 100) : 0,
          description: "Items marked missing",
        },
      },
      criteria: {
        libraryCode: params.libraryCode,
        collectionCode: params.collectionCode,
        params: {
          minCharges: params.minCharges !== undefined ? { minCharges: params.minCharges } : null,
          inactiveMonths: params.inactiveMonths !== undefined ? { inactiveMonths: params.inactiveMonths } : null,
          createdYears: params.createdYears !== undefined ? { createdYears: params.createdYears } : null,
        },
      },
    };

    return transformedResponse;
  } catch (error) {
    console.error('Error fetching transfer count:', error);
    throw error;
  }
};


/**
 * Fetches data formatted for ALL pie chart types in a single response with excluded items tracking
 * @param {string} serverlessUrl - The serverless URL from settings context
 * @param {EnhancedTransferParams} [params] - Optional filtering parameters
 * @returns {Promise<LibraryChartDataResponse & { totalCharges?: number; earliestDate?: string; latestDate?: string; missingItems?: number; }>} A promise that resolves to data for all chart types
 * @throws Will throw an error if the request fails
 */
export const fetchAllTransferPieData = async (
  serverlessUrl: string,
  params?: EnhancedTransferParams
): Promise<LibraryChartDataResponse & {
  totalCharges?: number;
  earliestDate?: string;
  latestDate?: string;
  missingItems?: number;
}> => {
  // Build the API request URL with query parameters - NOW USES passed serverlessUrl
  let url = `${serverlessUrl}/chartdata?`;

  // Add libraryCode if provided and not "ALL_LIBRARIES"
  if (params?.libraryCode && params.libraryCode !== "ALL_LIBRARIES") {
    url += `libraryCode=${encodeURIComponent(params.libraryCode)}&`;
  }

  // Add collectionCode if provided and not "ALL"
  if (params?.collectionCode && params.collectionCode !== "ALL") {
    url += `collectionCode=${encodeURIComponent(params.collectionCode)}&`;
  }

  // Add filter parameters based on what's provided
  if (params?.minCharges !== undefined) {
    url += `minCharges=${params.minCharges}&`;
  }

  // NEW: Add maxCharges parameter for chart data
  if (params?.maxCharges !== undefined) {
    url += `maxCharges=${params.maxCharges}&`;
  }

  if (params?.inactiveMonths !== undefined) {
    url += `inactiveMonths=${params.inactiveMonths}&`;
  }

  if (params?.createdYears !== undefined) {
    url += `createdYears=${params.createdYears}&`;
  }

  // Remove trailing '&' or '?' if present
  url = url.replace(/[&?]$/, '');

  console.log(`Fetching all transfer pie chart data from: ${url}`);

  // Make the API request with improved error handling
  try {
    const response = await fetch(url);
    await handleApiError(response);
    
    const data = await response.json();
    
    // If the API returns an error object, throw it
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
    console.error('Error fetching all transfer pie chart data:', error);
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
