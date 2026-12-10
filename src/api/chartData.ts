import { SERVERLESS_URL, handleApiError } from './utils';
import { LibraryChartDataResponse } from './analysis';
import { FindParams } from './find';
import { WeedingDevParams } from '../types/types'; // Updated import to use types file
import { EnhancedTransferParams } from './transfers';
import { getCollectionsInGroup } from '../utils/collectionGroupings';

export interface ChartDataParams {
  // Library and collection filters - UPDATED to support arrays
  libraryCode?: string | string[];
  collectionCode?: string | string[];
  
  // Author and title filters
  author?: string;
  title?: string;
  subject?: string; // NEW: Add subject parameter
  
  // Weeding-specific parameters
  filterType?: "grubby" | "dead" | "tooold" | "doa";
  threshold?: number;           // For grubby filter (minCharges)
  maxThreshold?: number;        // For grubby filter (maxCharges)
  inactiveMonths?: number;      // For dead filter
  yearsOld?: number;           // For tooold filter (maps to createdYears)
  createdYears?: number;       // For doa filter
  
  // Transfer-specific parameters
  minCharges?: number;
  maxCharges?: number;
  // NEW: Add max range parameters for transfer mode
  maxCreatedYears?: number;
  maxInactiveMonths?: number;
  
  // Find-specific parameters
  status?: string | string[];
  inactiveWeeks?: number;      // Will be converted to inactiveMonths
  // NEW: Add max inactive weeks parameter
  maxInactiveWeeks?: number;   // Will be converted to maxInactiveMonths
  
  // DOA specific flag
  doa?: boolean;

  // BISAC filter
  bisacCode?: string | string[];

  // Geography filter
  geographyCode?: string | string[];

  // DEI filter
  deiCode?: string | string[];

  // Item type filter
  itemTypeCode?: string | string[];

  // Location exclusions used by the detailed chart endpoint
  excludedLibraries?: string | string[];
  excludedPreviousLibraries?: string | string[];
}

export interface ChartDataResponse extends LibraryChartDataResponse {
  totalCharges?: number;
  totalPrice?: number;
  totalTurnover?: number;
  earliestDate?: string;
  latestDate?: string;
  missingItems?: number;
}

/**
 * Universal chart data fetcher that combines functionality from multiple chart endpoints
 * @param {string} serverlessUrl - The serverless URL from settings context
 * @param {ChartDataParams} params - Parameters for filtering and chart configuration
 * @returns {Promise<ChartDataResponse>} A promise that resolves to comprehensive chart data
 * @throws Will throw an error if the request fails
 */
export const getChartData = async (serverlessUrl: string, params: ChartDataParams = {}): Promise<ChartDataResponse> => {
  // Build the API request URL with query parameters - NOW USES passed serverlessUrl
  let url = `${serverlessUrl}/chartdata?`;

  // UPDATED: Handle libraryCode - can be a single string or array of strings
  if (params.libraryCode) {
    if (Array.isArray(params.libraryCode)) {
      // Multiple library codes - filter out ALL_LIBRARIES and combine into comma-separated string
      const validLibraryCodes = params.libraryCode.filter(
        code => code !== "ALL_LIBRARIES" && code !== ""
      );
      if (validLibraryCodes.length > 0) {
        const combinedCodes = validLibraryCodes.join(',');
        url += `libraryCode=${encodeURIComponent(combinedCodes)}&`;
      }
    } else if (params.libraryCode !== "ALL_LIBRARIES" && params.libraryCode !== "") {
      // Single library code
      url += `libraryCode=${encodeURIComponent(params.libraryCode)}&`;
    }
  }

  // Handle collectionCode - can be a single string or array of strings
  if (params.collectionCode) {
    if (Array.isArray(params.collectionCode)) {
      // Multiple collection codes - combine them into a comma-separated string
      const combinedCodes = params.collectionCode.join(',');
      url += `collectionCode=${encodeURIComponent(combinedCodes)}&`;
      // NEW: Add console logging for multiple collections
      console.log(`[ChartData] Multiple collection codes being sent:`, params.collectionCode);
    } else {
      // Single collection code
      url += `collectionCode=${encodeURIComponent(params.collectionCode)}&`;
      // NEW: Add console logging for single collection
      console.log(`[ChartData] Single collection code being sent:`, params.collectionCode);
    }
  } else {
    console.log(`[ChartData] No collection codes specified - using all collections`);
  }

  // Add status parameter for Find operations (join multiple statuses with commas)
  if (params.status) {
    const statusArray = Array.isArray(params.status) ? params.status : [params.status];
    // Filter out empty/invalid statuses
    const validStatuses = statusArray.filter(s => 
      s !== "" && s !== undefined && s !== null
    );
    if (validStatuses.length > 0) {
      url += `status=${validStatuses.map(s => encodeURIComponent(s)).join(',')}&`;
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

  // Add bisacCode parameter
  if (params.bisacCode) {
    if (Array.isArray(params.bisacCode)) {
      const validCodes = params.bisacCode.filter(
        (code) => code !== "ALL_BISAC" && code !== ""
      );
      if (validCodes.length > 0) {
        url += `bisac=${encodeURIComponent(validCodes.join(","))}&`;
      }
    } else if (params.bisacCode !== "ALL_BISAC" && params.bisacCode !== "") {
      url += `bisac=${encodeURIComponent(params.bisacCode)}&`;
    }
  }

  // Add geographyCode parameter
  if (params.geographyCode) {
    if (Array.isArray(params.geographyCode)) {
      const validCodes = params.geographyCode.filter(
        (code) => code !== "ALL_GEO" && code !== ""
      );
      if (validCodes.length > 0) {
        url += `geography=${encodeURIComponent(validCodes.join(","))}&`;
      }
    } else if (params.geographyCode !== "ALL_GEO" && params.geographyCode !== "") {
      url += `geography=${encodeURIComponent(params.geographyCode)}&`;
    }
  }

  // Add itemTypeCode parameter
  if (params.itemTypeCode) {
    if (Array.isArray(params.itemTypeCode)) {
      const validCodes = params.itemTypeCode.filter(
        (code) => code !== "ALL_ITEM_TYPES" && code !== ""
      );
      if (validCodes.length > 0) {
        url += `itemType=${encodeURIComponent(validCodes.join(","))}&`;
      }
    } else if (
      params.itemTypeCode !== "ALL_ITEM_TYPES" &&
      params.itemTypeCode !== ""
    ) {
      url += `itemType=${encodeURIComponent(params.itemTypeCode)}&`;
    }
  }

  // Handle weeding filter parameters
  if (params.threshold !== undefined) {
    url += `minCharges=${params.threshold}&`;
  }
  
  // NEW: Add max charges parameter
  if (params.maxThreshold !== undefined) {
    url += `maxCharges=${params.maxThreshold}&`;
  }
  
  if (params.minCharges !== undefined) {
    url += `minCharges=${params.minCharges}&`;
  }

  // NEW: Add maxCharges parameter
  if (params.maxCharges !== undefined) {
    url += `maxCharges=${params.maxCharges}&`;
  }

  if (params.inactiveMonths !== undefined) {
    url += `inactiveMonths=${params.inactiveMonths}&`;
  }

  // Handle yearsOld (from weeding tooold filter) -> createdYears
  if (params.yearsOld !== undefined) {
    url += `createdYears=${params.yearsOld}&`;
  }

  // Handle createdYears (from weeding doa filter and transfer filter)
  if (params.createdYears !== undefined) {
    url += `createdYears=${params.createdYears}&`;
  }

  // NEW: Add max range parameters
  if (params.maxCreatedYears !== undefined) {
    url += `maxCreatedYears=${params.maxCreatedYears}&`;
  }

  if (params.maxInactiveMonths !== undefined) {
    url += `maxInactiveMonths=${params.maxInactiveMonths}&`;
  }

  // Convert inactiveWeeks to inactiveMonths for Find operations
  if (params.inactiveWeeks !== undefined) {
    const inactiveMonths = Math.round(params.inactiveWeeks);
    url += `inactiveMonths=${inactiveMonths}&`;
  }

  // NEW: Convert maxInactiveWeeks to maxInactiveMonths for Find operations
  if (params.maxInactiveWeeks !== undefined) {
    const maxInactiveMonths = Math.round(params.maxInactiveWeeks);
    url += `maxInactiveMonths=${maxInactiveMonths}&`;
  }

  // Handle DOA filter - use the DOA parameter
  if (params.filterType === "doa" || params.doa === true) {
    url += `doa=true&`;
  }

  // Remove trailing '&' or '?' if present
  url = url.replace(/[&?]$/, '');

  // NEW: Add console logging to show the URL being used
  console.log(`[ChartData] Fetching chart data from: ${url}`);

  // Make the API request
  try {
    const response = await fetch(url);
    await handleApiError(response);

    const data = await response.json();
    
    // NEW: Add console logging for response data structure
    console.log(`[ChartData] Response received with keys:`, Object.keys(data));
    if (data.charts) {
      console.log(`[ChartData] Chart types available:`, Object.keys(data.charts));
    }
    
    // If the API returns an error object, throw it
    if (data && data.error) {
      throw new Error(data.error);
    }

    // Unpack all additional properties from the response
    const { 
      totalCharges, 
      totalPrice, 
      totalTurnover, 
      earliestDate, 
      latestDate, 
      missingItems, 
      ...rest 
    } = data;

    // For each chart, transform the new nested structure to the flat structure expected by frontend
    const charts: Record<string, any> = {};
    if (rest.charts) {
      Object.entries(rest.charts).forEach(([key, chart]) => {
        const chartObj = chart as any;
        charts[key] = {
          ...(typeof chartObj === "object" && chartObj ? chartObj : {}),
          itemsByCategory: Array.isArray(chartObj.itemsByCategory)
            ? chartObj.itemsByCategory.map((item: any) => {
                // Extract nested structure and flatten it
                const onLoan = item.onLoan || {};
                const missing = item.missing || {};
                const notAvailable = item.notAvailable || {};
                const available = item.available || {};
                
                const transformedItem = {
                  // Basic category info
                  category: item.category,
                  count: item.count,
                  color: item.color,
                  percentage: item.percentage,
                  excluded: item.excluded || 0,
                  
                  // Flatten nested counts (backward compatibility)
                  onLoan: typeof onLoan === 'object' ? onLoan.count || 0 : (onLoan || 0),
                  missing: typeof missing === 'object' ? missing.count || 0 : (missing || 0), 
                  notAvailable: typeof notAvailable === 'object' ? notAvailable.count || 0 : (notAvailable || 0),
                  available: typeof available === 'object' ? available.count || 0 : (available || 0),
                  
                  // Overall totals
                  totalCharges: item.totalCharges || 0,
                  totalPrice: item.totalPrice || 0,
                  totalTurnover: item.totalTurnover || 0,
                  earliestDate: item.earliestDate,
                  latestDate: item.latestDate,
                  
                  // NEW: Detailed breakdown by status with separate totals
                  onLoanDetails: {
                    count: typeof onLoan === 'object' ? onLoan.count || 0 : (onLoan || 0),
                    totalPrice: typeof onLoan === 'object' ? onLoan.totalPrice || 0 : 0,
                    totalCharges: typeof onLoan === 'object' ? onLoan.totalCharges || 0 : 0,
                    totalTurnover: typeof onLoan === 'object' ? onLoan.totalTurnover || 0 : 0,
                    earliestDate: typeof onLoan === 'object' && onLoan.earliestDate ? onLoan.earliestDate : undefined,
                    latestDate: typeof onLoan === 'object' && onLoan.latestDate ? onLoan.latestDate : undefined,
                  },
                  missingDetails: {
                    count: typeof missing === 'object' ? missing.count || 0 : (missing || 0),
                    totalPrice: typeof missing === 'object' ? missing.totalPrice || 0 : 0,
                    totalCharges: typeof missing === 'object' ? missing.totalCharges || 0 : 0,
                    totalTurnover: typeof missing === 'object' ? missing.totalTurnover || 0 : 0,
                    earliestDate: typeof missing === 'object' && missing.earliestDate ? missing.earliestDate : undefined,
                    latestDate: typeof missing === 'object' && missing.latestDate ? missing.latestDate : undefined,
                  },
                  notAvailableDetails: {
                    count: typeof notAvailable === 'object' ? notAvailable.count || 0 : (notAvailable || 0),
                    totalPrice: typeof notAvailable === 'object' ? notAvailable.totalPrice || 0 : 0,
                    totalCharges: typeof notAvailable === 'object' ? notAvailable.totalCharges || 0 : 0,
                    totalTurnover: typeof notAvailable === 'object' ? notAvailable.totalTurnover || 0 : 0,
                    earliestDate: typeof notAvailable === 'object' && notAvailable.earliestDate ? notAvailable.earliestDate : undefined,
                    latestDate: typeof notAvailable === 'object' && notAvailable.latestDate ? notAvailable.latestDate : undefined,
                  },
                  availableDetails: {
                    count: typeof available === 'object' ? available.count || 0 : (available || 0),
                    totalPrice: typeof available === 'object' ? available.totalPrice || 0 : 0,
                    totalCharges: typeof available === 'object' ? available.totalCharges || 0 : 0,
                    totalTurnover: typeof available === 'object' ? available.totalTurnover || 0 : 0,
                    earliestDate: typeof available === 'object' && available.earliestDate ? available.earliestDate : undefined,
                    latestDate: typeof available === 'object' && available.latestDate ? available.latestDate : undefined,
                  },
                };

                return transformedItem;
              })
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
    console.error('[ChartData] Error fetching chart data:', error);
    throw error;
  }
};

// Convenience functions that wrap getChartData for backward compatibility

/**
 * Fetches chart data for library analysis (replaces fetchLibraryChartData)
 * UPDATED: Now supports multiple library codes and subject parameter
 */
export const fetchLibraryChartData = async (
  serverlessUrl: string,
  libraryCode?: string | string[],
  collectionCode?: string | string[],
  author?: string,
  title?: string,
  subject?: string,
  bisacCode?: string | string[], // BISAC filter
  geographyCode?: string | string[], // Geography filter
): Promise<ChartDataResponse> => {
  return getChartData(serverlessUrl, { 
    libraryCode, 
    collectionCode, 
    author, 
    title, 
    subject,
    bisacCode,
    geographyCode,
  });
};

/**
 * Fetches chart data for weeding analysis (replaces fetchWeedingPieData)
 */
export const fetchWeedingPieData = async (
  serverlessUrl: string,
  params: WeedingDevParams & { 
    collectionCode?: string | string[]; 
    author?: string; 
    title?: string;
    // NEW: Add all weeding max range parameters
    maxWeedingInactiveMonths?: number;
    maxYearsOld?: number;
    maxWeedingCreatedYears?: number;
  }
): Promise<ChartDataResponse> => {
  return getChartData(serverlessUrl, {
    libraryCode: params.libraryCode,
    collectionCode: params.collectionCode,
    filterType: params.filterType,
    threshold: params.threshold,
    maxThreshold: params.maxThreshold,
    inactiveMonths: params.inactiveMonths,
    // NEW: Map weeding max inactive months to API parameter
    maxInactiveMonths: params.maxWeedingInactiveMonths,
    yearsOld: params.yearsOld,
    // NEW: Map weeding max years old to API parameter
    maxCreatedYears: params.maxYearsOld,
    createdYears: params.createdYears,
    // NEW: Handle DOA max created years (use maxWeedingCreatedYears when filterType is doa)
    ...(params.filterType === "doa" && params.maxWeedingCreatedYears && {
      maxCreatedYears: params.maxWeedingCreatedYears,
    }),
    author: params.author,
    title: params.title,
    doa: params.filterType === "doa"
  });
};

/**
 * Fetches chart data for transfer analysis (replaces fetchAllTransferPieData)
 */
export const fetchAllTransferPieData = async (
  serverlessUrl: string,
  params?: EnhancedTransferParams & { 
    author?: string; 
    title?: string; 
    maxCharges?: number;
    // NEW: Add max range parameters
    maxCreatedYears?: number;
    maxInactiveMonths?: number;
  }
): Promise<ChartDataResponse> => {
  return getChartData(serverlessUrl, {
    libraryCode: params?.libraryCode,
    collectionCode: params?.collectionCode,
    minCharges: params?.minCharges,
    maxCharges: params?.maxCharges,
    // NEW: Add max range parameters to chart data call
    maxCreatedYears: params?.maxCreatedYears,
    maxInactiveMonths: params?.maxInactiveMonths,
    inactiveMonths: params?.inactiveMonths,
    createdYears: params?.createdYears,
    author: params?.author,
    title: params?.title
  });
};

/**
 * Fetches chart data for find analysis (replaces fetchAllFindPieData)
 */
export const fetchAllFindPieData = async (
  serverlessUrl: string,
  params: FindParams & { 
    author?: string; 
    title?: string;
    // NEW: Add max inactive weeks parameter
    maxInactiveWeeks?: number;
  }
): Promise<ChartDataResponse> => {
  return getChartData(serverlessUrl, {
    libraryCode: params.libraryCode,
    collectionCode: params.collectionCode,
    status: params.status,
    inactiveWeeks: params.inactiveWeeks,
    // NEW: Add max inactive weeks parameter
    maxInactiveWeeks: params.maxInactiveWeeks,
    author: params.author,
    title: params.title
  });
};

/**
 * Fetches chart data from the detailed chart endpoint with support for
 * requesting a single chart type at a time (lazy loading).
 * Uses /api/chartdata-detailed which accepts a `charts=<type>` parameter.
 */
const buildDetailedQueryParams = (
  params: ChartDataParams & { charts?: string },
): URLSearchParams => {
  const queryParams = new URLSearchParams();

  if (params.libraryCode) {
    if (Array.isArray(params.libraryCode)) {
      queryParams.set("libraryCode", params.libraryCode.join(","));
    } else {
      queryParams.set("libraryCode", params.libraryCode);
    }
  }

  if (params.collectionCode) {
    if (Array.isArray(params.collectionCode)) {
      queryParams.set("collectionCode", params.collectionCode.join(","));
    } else {
      queryParams.set("collectionCode", params.collectionCode);
    }
  }

  if (params.author?.trim()) queryParams.set("author", params.author.trim());
  if (params.title?.trim()) queryParams.set("title", params.title.trim());
  if (params.subject?.trim()) queryParams.set("subject", params.subject.trim());

  // Filter out sentinel "ALL_BISAC" values before sending
  if (params.bisacCode) {
    const rawBisac = Array.isArray(params.bisacCode)
      ? params.bisacCode.filter((c) => c !== "ALL_BISAC" && c !== "")
      : params.bisacCode !== "ALL_BISAC" && params.bisacCode !== ""
        ? [params.bisacCode]
        : [];
    if (rawBisac.length > 0) {
      queryParams.set("bisac", rawBisac.join(","));
    }
  }

  // Filter out sentinel "ALL_GEO" values before sending
  if (params.geographyCode) {
    const rawGeo = Array.isArray(params.geographyCode)
      ? params.geographyCode.filter((c) => c !== "ALL_GEO" && c !== "")
      : params.geographyCode !== "ALL_GEO" && params.geographyCode !== ""
        ? [params.geographyCode]
        : [];
    if (rawGeo.length > 0) {
      queryParams.set("geography", rawGeo.join(","));
    }
  }

  // Filter out sentinel "ALL_DEI" values before sending
  if (params.deiCode) {
    const rawDei = Array.isArray(params.deiCode)
      ? params.deiCode.filter((c) => c !== "ALL_DEI" && c !== "")
      : params.deiCode !== "ALL_DEI" && params.deiCode !== ""
        ? [params.deiCode]
        : [];
    if (rawDei.length > 0) {
      queryParams.set("dei", rawDei.join(","));
    }
  }

  // Filter out sentinel "ALL_ITEM_TYPES" values before sending
  if (params.itemTypeCode) {
    const rawItemTypes = Array.isArray(params.itemTypeCode)
      ? params.itemTypeCode.filter((c) => c !== "ALL_ITEM_TYPES" && c !== "")
      : params.itemTypeCode !== "ALL_ITEM_TYPES" && params.itemTypeCode !== ""
        ? [params.itemTypeCode]
        : [];
    if (rawItemTypes.length > 0) {
      queryParams.set("itemType", rawItemTypes.join(","));
    }
  }

  const appendExclusionParam = (
    name: string,
    values?: string | string[],
  ) => {
    const normalizedValues = [...new Set(
      (Array.isArray(values) ? values : values ? [values] : [])
        .flatMap((value) => String(value ?? "").split(","))
        .map((value) => value.trim())
        .filter((value) => value && value !== "NONE"),
    )].sort();

    if (normalizedValues.length > 0) {
      queryParams.set(name, normalizedValues.join(","));
    }
  };

  appendExclusionParam("excludedLibraries", params.excludedLibraries);
  appendExclusionParam(
    "excludedPreviousLibraries",
    params.excludedPreviousLibraries,
  );

  if (params.charts) {
    queryParams.set("charts", params.charts);
  }

  return queryParams;
};

const fetchChartEndpoint = async (url: string, label: string): Promise<ChartDataResponse> => {
  console.log(`[ChartData ${label}] Fetching from: ${url}`);

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }
  return response.json();
};

/**
 * Fetches chart data from the detailed chart endpoint with support for
 * requesting a single chart type at a time (lazy loading).
 * Uses /api/chartdata-detailed which accepts a `charts=<type>` parameter.
 */
export const fetchDetailedChartData = async (
  serverlessUrl: string,
  params: ChartDataParams & { charts?: string },
): Promise<ChartDataResponse> => {
  const queryParams = buildDetailedQueryParams(params);
  return fetchChartEndpoint(
    `${serverlessUrl}/chartdata-detailed?${queryParams.toString()}`,
    "Detailed",
  );
};

/**
 * Fetches top titles for a timeframe.
 * `months` is a positive whole number of months, or "all" for all time.
 * Uses /api/chartdata-top-titles.
 */
export const fetchTopTitlesChartData = async (
  serverlessUrl: string,
  params: ChartDataParams & { months: number | "all" },
): Promise<ChartDataResponse> => {
  const queryParams = buildDetailedQueryParams(params);
  queryParams.set("months", String(params.months));
  return fetchChartEndpoint(
    `${serverlessUrl}/chartdata-top-titles?${queryParams.toString()}`,
    "TopTitles",
  );
};

/**
 * Fetches top authors for a timeframe.
 * `months` is a positive whole number of months, or "all" for all time.
 * Uses /api/chartdata-top-authors.
 */
export const fetchTopAuthorsChartData = async (
  serverlessUrl: string,
  params: ChartDataParams & { months: number | "all" },
): Promise<ChartDataResponse> => {
  const queryParams = buildDetailedQueryParams(params);
  queryParams.set("months", String(params.months));
  return fetchChartEndpoint(
    `${serverlessUrl}/chartdata-top-authors?${queryParams.toString()}`,
    "TopAuthors",
  );
};