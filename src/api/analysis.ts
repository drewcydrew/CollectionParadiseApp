import { 
    PruneParams, 
    WeedParams, 
    WeedingRangeResponse, 
    WeedType, 
    WeedingDistributionResponse
  } from '../types/types';
  import { API_BASE_URL, SERVERLESS_URL, mapItemFields, handleApiError } from './utils';
  import { ChartData } from '../types/types'; // Adjust the import path as necessary
  import { Book } from '../types/types';
  import { ChartSection } from '../types/types';


  
  export interface WeedingPieChartResponse {
  totalItems: number;
  onLoanItems: number;  // New field
  availableItems: number; // New field
  criteria: {
    filterType: WeedType;
    libraryCode?: string;
    collectionCode?: string;
    params: {
      grubby: { threshold: number } | null;
      dead: { inactiveMonths: number } | null;
      tooold: { yearsOld: number } | null;
      doa: { createdYears: number } | null;
    };
  };
  charts: {
    // Updated chart structure with on-loan and available data
    //criteria: ChartWithAvailability;
    age: ChartWithAvailability;
    inactivity: ChartWithAvailability;
    charges: ChartWithAvailability;
    library: ChartWithAvailability;
    status: ChartWithAvailability; // New chart type
  };
}

// New interface for chart data that includes availability information
export interface ChartWithAvailability extends ChartData {
  includedItems: number;
  excludedItems: number;
  onLoanItems: number;     // New field
  availableItems: number;  // New field
  itemsByCategory: {
    category: string;
    count: number;
    onLoan?: number;       // New field
    available?: number;    // New field
    percentage: number;
    color: string;
  }[];
}

  export interface WeedingDevParams {
    filterType: "grubby" | "dead" | "tooold" | "doa";
    libraryCode?: string;
    collectionCode?: string;
    threshold?: number;
    inactiveMonths?: number;
    yearsOld?: number;
    createdYears?: number;
    chartType?: "age" | "inactivity" | "charges";
  }

export interface DetailedChartsByType {
  collection?: ChartSection;
  library?: ChartSection;
  status?: ChartSection;
  age?: ChartSection;
  inactivity?: ChartSection;
  charges?: ChartSection;
  bisac?: ChartSection;
  geography?: ChartSection;
  dei?: ChartSection;
  itemType?: ChartSection;
  top_authors?: ChartSection & { months?: number | "all" };
  top_titles?: ChartSection & { months?: number | "all" };
  [key: string]: ChartSection | undefined;
}

  
  export interface LibraryChartDataResponse {
  totalItems: number;
  onLoanItems: number;
  availableItems: number;
  missingItems?: number; // Added missing property
  charts: DetailedChartsByType;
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
    
    return Array.isArray(data) ? data.map(mapItemFields) : [];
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
    
    return Array.isArray(data) ? data.map(mapItemFields) : [];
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
    
    // Add optional collection code if provided
    if (params.collectionCode) {
      url += `&collectionCode=${encodeURIComponent(params.collectionCode)}`;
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
    //console.log(url);
    const response = await fetch(url);
    await handleApiError(response);
    
    const data = await response.json();
    
    // If the API returns an error object, throw it
    if (data && data.error) {
      throw new Error(data.error);
    }
    
    return Array.isArray(data) ? data.map(mapItemFields) : [];
  };

  

  /**
 * Fetches comprehensive chart data showing item distribution by age, inactivity, charges,
 * library, status, and collection, with on-loan vs available breakdowns
 * 
 * @param {string} [libraryCode] - Optional library code to filter data
 * @param {string | string[]} [collectionCode] - Optional collection code(s) to filter data
 * @returns {Promise<LibraryChartDataResponse>} Comprehensive chart data for visualization
 * @throws Will throw an error if the request fails
 */
export const fetchLibraryChartData = async (
  libraryCode?: string,
  collectionCode?: string | string[]
): Promise<LibraryChartDataResponse & {
  totalCharges?: number;
  earliestDate?: string;
  latestDate?: string;
  missingItems?: number;
}> => {
  // Build the API request URL with query parameters
  let url = `${SERVERLESS_URL}/chartdata?`;

  // Add libraryCode if provided and not "ALL_LIBRARIES"
  if (libraryCode && libraryCode !== "ALL_LIBRARIES") {
    url += `libraryCode=${encodeURIComponent(libraryCode)}&`;
  }

  // Handle collectionCode - can be a single string or array of strings
  if (collectionCode) {
    if (Array.isArray(collectionCode)) {
      // Multiple collection codes - combine them into a comma-separated string
      const combinedCodes = collectionCode.join(',');
      url += `collectionCode=${encodeURIComponent(combinedCodes)}&`;
      console.log('Sending multiple collection codes:', collectionCode, 'as:', combinedCodes);
    } else {
      // Single collection code
      url += `collectionCode=${encodeURIComponent(collectionCode)}&`;
      console.log('Sending single collection code:', collectionCode);
    }
  }

  // Remove trailing '&' or '?' if present
  url = url.replace(/[&?]$/, '');

  // Make the API request
  try {
    console.log(`Fetching library chart data from: ${url}`);
    const response = await fetch(url);
    await handleApiError(response);

    const data = await response.json();

    // If the API returns an error object, throw it
    if (data && data.error) {
      throw new Error(data.error);
    }

    // Unpack all additional properties from the response
    const { totalCharges, totalPrice, 
      totalTurnover, earliestDate, latestDate, missingItems, ...rest } = data;

    // For each chart, ensure itemsByCategory includes all properties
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
                totalPrice: item.totalPrice,
                totalTurnover: item.totalTurnover,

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
      totalPrice,
      totalTurnover,
      earliestDate,
      latestDate,
      missingItems,
      charts,
    };
  } catch (error) {
    console.error('Error fetching library chart data:', error);
    throw error;
  }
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


  export interface WeedingResultsResponse {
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
  criteria: {
    filterType: string;
    libraryCode?: string;
    collectionCode?: string;
    params: {
      grubby: { threshold: number } | null;
      dead: { inactiveMonths: number } | null;
      tooold: { yearsOld: number } | null;
      doa: { createdYears: number } | null;
    };
  };
}

/**
 * Fetches weeding results with separate on-loan and available items
 * @param {WeedingDevParams} params - Parameters for filtering items
 * @returns {Promise<Book[]>} A promise that resolves to an array of all matching items
 * @throws Will throw an error if required parameters are missing or if the request fails
 */
export const fetchWeedingResults = async (params: WeedingDevParams): Promise<Book[]> => {
  // Validate required input parameters
  if (!params.filterType) {
    throw new Error('Filter type parameter is required (grubby, dead, tooold, doa)');
  }

  // Build the API request URL with query parameters
  let url = `${API_BASE_URL}/weeding/results?`;

  // Add libraryCode if provided
  if (params.libraryCode && params.libraryCode !== "ALL_LIBRARIES") {
    url += `libraryCode=${encodeURIComponent(params.libraryCode)}&`;
  }

  // Add collectionCode if provided
  if (params.collectionCode) {
    url += `collectionCode=${encodeURIComponent(params.collectionCode)}&`;
  }

  // Add filterType
  url += `filterType=${encodeURIComponent(params.filterType)}&`;

  // Add filter-specific parameters based on filterType
  switch (params.filterType) {
    case 'grubby':
      if (params.threshold !== undefined) {
        url += `threshold=${params.threshold}&`;
      }
      break;

    case 'dead':
      if (params.inactiveMonths !== undefined) {
        url += `inactiveMonths=${params.inactiveMonths}&`;
      }
      break;

    case 'tooold':
      if (params.yearsOld !== undefined) {
        url += `yearsOld=${params.yearsOld}&`;
      }
      break;

    case 'doa':
      if (params.createdYears !== undefined) {
        url += `createdYears=${params.createdYears}&`;
      }
      break;

    default:
      throw new Error(
        `Invalid filter type. Valid options are: grubby, dead, tooold, doa`
      );
  }

  // Remove trailing '&' or '?' if present
  url = url.replace(/[&?]$/, '');

  // Make the API request
  try {
    console.log(`Fetching weeding results from: ${url}`);
    const response = await fetch(url);
    await handleApiError(response);

    const data = await response.json() as WeedingResultsResponse;

    // If the API returns an error object, throw it
    if (data && (data as any).error) {
      throw new Error((data as any).error);
    }

    // Combine on-loan and available items and map them to the Book type
    const allItems = [...data.onLoanItems.items, ...data.availableItems.items];
    
    // Map the items to Book objects
    const books = allItems.map((item) => {
      
      const book = mapItemFields(item);
      
      // Add a property to indicate if the book is on loan
      book.isOnLoan = item.Item_Status === 'ON-LOAN';
      
      // Add percentages for context
      //book.loanPercentage = data.onLoanItems.percentage;
      //book.availablePercentage = data.availableItems.percentage;
      
      return book;
    });
    
    return books;
  } catch (error) {
    console.error('Error fetching weeding results:', error);
    throw error;
  }
};



  // First, let's add a new interface for the updated response format
export interface WeedingCountResponse {
  totalItems: number;
  onLoanItems: {
    count: number;
    percentage: number;
  };
  availableItems: {
    count: number;
    percentage: number;
  };
  criteria: {
    filterType: string;
    libraryCode?: string;
    collectionCode?: string;
    params: {
      grubby: { threshold: number } | null;
      dead: { inactiveMonths: number } | null;
      tooold: { yearsOld: number } | null;
      doa: { createdYears: number } | null;
    };
  };
}

// Now update the function to return the new response type
export const fetchWeedingCount = async (params: WeedingDevParams): Promise<WeedingCountResponse> => {
  // Validate required input parameters
  if (!params.filterType) {
    throw new Error('Filter type parameter is required (grubby, dead, tooold, doa)');
  }

  // Build the API request URL with query parameters
  let url = `${API_BASE_URL}/weeding/count?`;

  // Add libraryCode if provided
  if (params.libraryCode) {
    url += `libraryCode=${encodeURIComponent(params.libraryCode)}&`;
  }

  // Add collectionCode if provided
  if (params.collectionCode) {
    url += `collectionCode=${encodeURIComponent(params.collectionCode)}&`;
  }

  // Add filterType
  url += `filterType=${encodeURIComponent(params.filterType)}&`;

  // Add filter-specific parameters based on filterType
  switch (params.filterType) {
    case 'grubby':
      if (params.threshold !== undefined) {
        url += `threshold=${params.threshold}&`;
      }
      break;

    case 'dead':
      if (params.inactiveMonths !== undefined) {
        url += `inactiveMonths=${params.inactiveMonths}&`;
      }
      break;

    case 'tooold':
      if (params.yearsOld !== undefined) {
        url += `yearsOld=${params.yearsOld}&`;
      }
      break;

    case 'doa':
      if (params.createdYears !== undefined) {
        url += `createdYears=${params.createdYears}&`;
      }
      break;

    default:
      throw new Error(
        `Invalid filter type. Valid options are: grubby, dead, tooold, doa`
      );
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

    // Return the full response data with the new structure
    return data as WeedingCountResponse;
  } catch (error) {
    console.error('Error fetching weeding count:', error);
    throw error;
  }
};

/**
 * Fetches comprehensive age or usage data for items based on filter type
 * @param {WeedType} filterType - The type of filter (grubby, dead, tooold, doa)
 * @param {string} [libraryCode] - Optional library code to filter by
 * @param {string} [collectionCode] - Optional collection code to further filter the results
 * @returns {Promise<WeedingRangeResponse>} A promise that resolves to weeding statistics
 * @throws Will throw an error if the request fails
 */
export const fetchWeedingStatistics = async (
  filterType: WeedType,
  libraryCode?: string,
  collectionCode?: string
): Promise<WeedingRangeResponse> => {
  // Validate the filterType parameter
  const validFilterTypes: WeedType[] = ["grubby", "dead", "tooold", "doa"];
  if (!validFilterTypes.includes(filterType)) {
    throw new Error(
      `Invalid filter type. Must be one of: ${validFilterTypes.join(", ")}`
    );
  }

  // Build the API request URL with query parameters
  let url = `${API_BASE_URL}/weeding/statistics?filterType=${encodeURIComponent(
    filterType
  )}`;

  const queryParams = [];

  // Add optional parameters if provided
  if (libraryCode && libraryCode !== "ALL_LIBRARIES") {
    queryParams.push(`libraryCode=${encodeURIComponent(libraryCode)}`);
  }



  if (collectionCode) {
    queryParams.push(`collectionCode=${encodeURIComponent(collectionCode)}`);
  }

  // Append query parameters if any exist
  if (queryParams.length > 0) {
    url += `&${queryParams.join("&")}`;
  }

  // Make the API request
  try {
    //console.log(`Fetching weeding statistics from: ${url}`);
    const response = await fetch(url);

    // Handle HTTP errors
    await handleApiError(response);

    const data = await response.json();

    // If the API returns an error object, throw it
    if (data && data.error) {
      throw new Error(data.error);
    }

    return data;
  } catch (error) {
    console.error("Error fetching weeding statistics:", error);
    throw error;
  }
};

/**
 * Fetches data formatted for ALL pie chart types in a single response, with on-loan data
 * @param {WeedingDevParams} params - Parameters for filtering items
 * @returns {Promise<WeedingPieChartResponse>} A promise that resolves to data for all chart types
 * @throws Will throw an error if required parameters are missing or if the request fails
 */
export const fetchWeedingPieData = async (params: WeedingDevParams): Promise<WeedingPieChartResponse> => {
  // Validate required input parameters
  if (!params.filterType) {
    throw new Error('Filter type parameter is required (grubby, dead, tooold, doa)');
  }

  // Build the API request URL with query parameters
  let url = `${API_BASE_URL}/analysis/allpiecharts?`;

  // Add libraryCode if provided and not "ALL_LIBRARIES"
  if (params.libraryCode && params.libraryCode !== "ALL_LIBRARIES") {
    url += `libraryCode=${encodeURIComponent(params.libraryCode)}&`;
  }

  // Add collectionCode if provided
  if (params.collectionCode) {
    url += `collectionCode=${encodeURIComponent(params.collectionCode)}&`;
  }

  // Add filterType
  url += `filterType=${encodeURIComponent(params.filterType)}&`;

  // Add filter-specific parameters based on filterType
  switch (params.filterType) {
    case 'grubby':
      if (params.threshold !== undefined) {
        url += `threshold=${params.threshold}&`;
      }
      break;

    case 'dead':
      if (params.inactiveMonths !== undefined) {
        url += `inactiveMonths=${params.inactiveMonths}&`;
      }
      break;

    case 'tooold':
      if (params.yearsOld !== undefined) {
        url += `yearsOld=${params.yearsOld}&`;
      }
      break;

    case 'doa':
      if (params.createdYears !== undefined) {
        url += `createdYears=${params.createdYears}&`;
      }
      break;

    default:
      throw new Error(
        `Invalid filter type. Valid options are: grubby, dead, tooold, doa`
      );
  }

  // Remove trailing '&' or '?' if present
  url = url.replace(/[&?]$/, '');

  // Make the API request
  try {
    console.log(`Fetching all weeding pie chart data from: ${url}`);
    const response = await fetch(url);
    await handleApiError(response);

    const data = await response.json();

    // If the API returns an error object, throw it
    if (data && data.error) {
      throw new Error(data.error);
    }

    return data;
  } catch (error) {
    console.error('Error fetching all weeding pie chart data:', error);
    throw error;
  }
};