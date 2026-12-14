// Self-contained types for the statistics API
import { expandCollectionCodes } from '../utils/collectionGroupings';
import { getLibrariesInGroup } from '../utils/libraryGroupings';
export interface StatisticsResponse {
  count: number;
  min_age: number | null;
  max_age: number | null;
  min_age_months?: number | null;
  max_age_months?: number | null;
  min_charges: number | null;
  max_charges: number | null;
  min_inactive_months: number | null;
  max_inactive_months: number | null;
  age_distribution: [number, number][]; // [age, count] pairs
  age_months_distribution?: [number, number][]; // [age_months, count] pairs
  doa_distribution: [number, number][]; // [age_years, count] pairs
  doa_months_distribution?: [number, number][]; // [age_months, count] pairs for DOA items
  charges_distribution: [number, number][]; // [charges, count] pairs
  inactivity_distribution: [number, number][]; // [months, count] pairs
  criteria?: {
    libraryCode?: string;
    collectionCode?: string;
    [key: string]: any; // Allow for additional criteria fields
  };
}

export interface StatisticsParams {
  libraryCode?: string;
  collectionCode?: string;
  author?: string;
  title?: string;
  subject?: string; // NEW: Add subject parameter
  bisac?: string; // BISAC category filter
  geography?: string; // Geographic location filter
  dei?: string; // DEI category filter
  itemType?: string | string[]; // Item type filter
  excludedLibraries?: string | string[];
  excludedLibrary?: string | string[]; // Back-compat alias
  excludedPreviousLibraries?: string | string[];
  // NEW: Add status parameter to match endpoint
  status?: string | string[];
  // NEW: Add filter parameters
  minCharges?: number;
  maxCharges?: number;
  inactiveMonths?: number;
  maxInactiveMonths?: number;
  createdYears?: number; // Note: For DOA filtering, this represents months since creation
  maxCreatedYears?: number; // Note: For DOA filtering, this represents months since creation
  createdMonths?: number; // Transfer mode: months since creation (min)
  maxCreatedMonths?: number; // Transfer mode: months since creation (max)
}

// Error handling utility
const handleApiError = async (response: Response): Promise<void> => {
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`HTTP ${response.status}: ${errorText || response.statusText}`);
  }
};

/**
 * Fetches comprehensive age or usage data for items based on library and collection
 * @param {string} serverlessUrl - The serverless URL from settings context
 * @param {StatisticsParams} params - Parameters for filtering statistics
 * @returns {Promise<StatisticsResponse>} A promise that resolves to statistics with distribution data
 * @throws Will throw an error if the request fails
 */
export const fetchStatistics = async (
  serverlessUrl: string,
  params: StatisticsParams = {}
): Promise<StatisticsResponse> => {
  const { 
    libraryCode, 
    collectionCode, 
    author, 
    title,
    subject, // NEW: Destructure subject parameter
    bisac, // BISAC category filter
    geography, // Geographic location filter
    dei, // DEI category filter
    itemType,
    excludedLibraries,
    excludedLibrary,
    excludedPreviousLibraries,
    // NEW: Destructure status parameter
    status,
    // NEW: Destructure filter parameters
    minCharges,
    maxCharges,
    inactiveMonths,
    maxInactiveMonths,
    createdYears,
    maxCreatedYears
  } = params;

  // Build the API request URL with query parameters - NOW USES passed serverlessUrl
  let url = `${serverlessUrl}/allstatistics?`;

  // Handle library codes - support both single strings and comma-separated strings from arrays
  if (libraryCode) {
    // Expand any GROUP_* virtual values into their member library codes
    const rawCodes = libraryCode.split(',').map(c => c.trim()).filter(c => c !== '' && c !== 'ALL_LIBRARIES');
    const expanded: string[] = [];
    for (const code of rawCodes) {
      if (code.startsWith('GROUP_')) {
        expanded.push(...getLibrariesInGroup(code.replace('GROUP_', '').replace(/_/g, ' ')));
      } else {
        expanded.push(code);
      }
    }
    if (expanded.length > 0) {
      url += `libraryCode=${encodeURIComponent(expanded.join(','))}&`;
    }
  }

  // Handle collection codes - support both single and comma-separated strings
  const collectionCodes = await expandCollectionCodes(serverlessUrl, collectionCode);
  if (collectionCodes) {
    url += `collectionCode=${encodeURIComponent(collectionCodes)}&`;
  }

  // NEW: Add status parameter handling
  if (status) {
    const statusArray = Array.isArray(status) ? status : [status];
    // Filter out empty/invalid statuses
    const validStatuses = statusArray.filter(s => 
      s !== "" && s !== undefined && s !== null
    );
    if (validStatuses.length > 0) {
      url += `status=${validStatuses.map(s => encodeURIComponent(s)).join(',')}&`;
    }
  }

  if (author && author.trim()) {
    url += `author=${encodeURIComponent(author.trim())}&`;
  }

  if (title && title.trim()) {
    url += `title=${encodeURIComponent(title.trim())}&`;
  }

  // NEW: Add subject parameter for search operations
  if (subject && subject.trim()) {
    url += `subject=${encodeURIComponent(subject.trim())}&`;
  }

  // Add BISAC filter parameter
  if (bisac && bisac.trim()) {
    url += `bisac=${encodeURIComponent(bisac.trim())}&`;
  }

  // Add geography filter parameter
  if (geography && geography.trim()) {
    url += `geography=${encodeURIComponent(geography.trim())}&`;
  }

  if (dei && dei.trim()) {
    url += `dei=${encodeURIComponent(dei.trim())}&`;
  }

  if (itemType) {
    const itemTypeValues = Array.isArray(itemType) ? itemType : [itemType];
    const validItemTypes = itemTypeValues
      .flatMap((value) => value.split(',').map((part) => part.trim()))
      .filter((value) => value && value !== 'ALL_ITEM_TYPES');
    if (validItemTypes.length > 0) {
      url += `itemType=${encodeURIComponent(validItemTypes.join(','))}&`;
    }
  }

  const excludedLibraryValues: string[] = Array.isArray(excludedLibraries)
    ? excludedLibraries.map((value) => String(value ?? ''))
    : Array.isArray(excludedLibrary)
      ? excludedLibrary.map((value) => String(value ?? ''))
      : typeof excludedLibraries === 'string'
        ? [excludedLibraries]
        : typeof excludedLibrary === 'string'
          ? [excludedLibrary]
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

  // NEW: Add filter parameters
  if (minCharges !== undefined && minCharges !== null) {
    url += `minCharges=${minCharges}&`;
  }

  if (maxCharges !== undefined && maxCharges !== null) {
    url += `maxCharges=${maxCharges}&`;
  }

  if (inactiveMonths !== undefined && inactiveMonths !== null) {
    url += `inactiveMonths=${inactiveMonths}&`;
  }

  if (maxInactiveMonths !== undefined && maxInactiveMonths !== null) {
    url += `maxInactiveMonths=${maxInactiveMonths}&`;
  }

  if (createdYears !== undefined && createdYears !== null) {
    url += `createdYears=${createdYears}&`;
  }

  if (maxCreatedYears !== undefined && maxCreatedYears !== null) {
    url += `maxCreatedYears=${maxCreatedYears}&`;
  }

  const { createdMonths, maxCreatedMonths } = params;

  if (createdMonths !== undefined && createdMonths !== null) {
    url += `createdMonths=${createdMonths}&`;
  }

  if (maxCreatedMonths !== undefined && maxCreatedMonths !== null) {
    url += `maxCreatedMonths=${maxCreatedMonths}&`;
  }

  // Remove trailing '&' or '?' if present
  url = url.replace(/[&?]$/, '');

  console.log('Fetching statistics with URL:', url);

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
      throw new Error('Invalid response structure from statistics endpoint');
    }

    // Return the data with proper typing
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
      age_distribution: data.age_distribution,
      age_months_distribution: data.age_months_distribution,
      doa_distribution: data.doa_distribution, // Ensure this is included
      doa_months_distribution: data.doa_months_distribution,
      charges_distribution: data.charges_distribution,
      inactivity_distribution: data.inactivity_distribution,
      criteria: data.criteria
    } as StatisticsResponse;
  } catch (error) {
    console.error("Error fetching statistics:", error);
    throw error;
  }
};

// Export default for convenience
export default fetchStatistics;