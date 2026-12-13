import { 
    Item, 
    PruneParams, 
    WeedParams, 
    WeedingRangeResponse, 
    WeedType, 
    WeedingDistributionResponse,
    TransferParams,
    CountParams
  } from '../types/types';
  import { WeedingDevParams } from './weeding';
  import { API_BASE_URL, mapItemFields, handleApiError } from './utils';
  import { getLibrariesInGroup } from '../utils/libraryGroupings';
  

  
export interface CountOption {
  label: string;
  value: string;
  count?: number;
}

const normalizeLibraryCodes = (libraryCode?: string | string[]): string[] => {
  const rawValues = Array.isArray(libraryCode)
    ? libraryCode
    : libraryCode
      ? [libraryCode]
      : [];

  const expandedValues = rawValues.flatMap((entry) =>
    String(entry ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );

  const resolvedValues = expandedValues.flatMap((entry) => {
    if (!entry || entry === "ALL_LIBRARIES") {
      return [];
    }

    if (entry.startsWith("GROUP_")) {
      const groupName = entry.replace(/^GROUP_/, "").replace(/_/g, " ");
      return getLibrariesInGroup(groupName);
    }

    return [entry];
  });

  return [...new Set(resolvedValues.filter((value) => value && value !== "ALL_LIBRARIES"))];
};

const normalizeCountOption = (entry: unknown): CountOption => {
  if (typeof entry === "string") {
    const value = entry.trim();
    return { label: value, value };
  }

  if (Array.isArray(entry) && entry.length >= 2) {
    const [name, count] = entry as [string, number | string];
    const value = String(name ?? "").trim();
    const normalizedCount = Number(count ?? 0);

    return {
      label: `${value} (${Number.isFinite(normalizedCount) ? normalizedCount : 0})`,
      value,
      count: Number.isFinite(normalizedCount) ? normalizedCount : 0,
    };
  }

  if (entry && typeof entry === "object") {
    const maybeValue =
      "value" in entry
        ? entry.value
        : "name" in entry
          ? entry.name
          : "label" in entry
            ? entry.label
            : "itemType" in entry
              ? entry.itemType
              : "libraryCode" in entry
                ? entry.libraryCode
                : "collectionCode" in entry
                  ? entry.collectionCode
                  : "code" in entry
                    ? entry.code
                    : "";

    const maybeCount =
      "count" in entry
        ? entry.count
        : "itemCount" in entry
          ? entry.itemCount
          : "total" in entry
            ? entry.total
            : undefined;

    const value = String(maybeValue ?? "").trim();
    const countNumber = Number(maybeCount ?? 0);

    if (!value) {
      return { label: "", value: "" };
    }

    return {
      label: `${value} (${Number.isFinite(countNumber) ? countNumber : 0})`,
      value,
      count: Number.isFinite(countNumber) ? countNumber : 0,
    };
  }

  return { label: "", value: "" };
};

/**
 * Fetches all unique library codes from the API
 * @param {string} serverlessUrl - The serverless URL from context
 * @returns {Promise<CountOption[]>} A promise that resolves to an array of library codes
 * @throws Will throw an error if the request fails
 */
export const fetchLibraryCodes = async (
  serverlessUrl: string,
  includeCount = false,
): Promise<CountOption[]> => {
    let url = `${serverlessUrl}/library-codes`;
    const queryParams: string[] = [];

    if (includeCount) {
      queryParams.push("includeCount=true");
    }

    if (queryParams.length > 0) {
      url += `?${queryParams.join("&")}`;
    }

    const response = await fetch(url);
    
    if (!response.ok) {
      // Handle error responses based on status code
      if (response.status === 500) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Server error while fetching library codes');
      } else {
        throw new Error(`HTTP error! Status: ${response.status}`);
      }
    }
    
    const data = await response.json();
    
    if (data && data.error) {
      throw new Error(data.error);
    }

    if (!Array.isArray(data)) {
      return [];
    }

    return data.map(normalizeCountOption).filter((option) => option.value.length > 0);
  };

/**
 * Fetches transaction-history location codes for exclusion pickers.
 */
export const fetchTransactionLocationCodes = async (
  serverlessUrl: string,
): Promise<CountOption[]> => {
  const response = await fetch(`${serverlessUrl}/transaction-location-codes`);
  if (!response.ok) {
    let message = `HTTP error! Status: ${response.status}`;
    try {
      const errorData = await response.json();
      if (typeof errorData?.error === "string" && errorData.error.trim()) {
        message = errorData.error;
      }
    } catch {
      // Keep the HTTP status message when the response is not JSON.
    }
    throw new Error(message);
  }

  const data: unknown = await response.json();
  if (
    data &&
    typeof data === "object" &&
    "error" in data &&
    typeof data.error === "string"
  ) {
    throw new Error(data.error);
  }
  if (!Array.isArray(data)) {
    throw new Error("Invalid response while fetching transaction location codes.");
  }

  return data
    .map(normalizeCountOption)
    .filter((option) => option.value.length > 0);
};
  
  
  /**
   * Fetches all unique collection codes from the API
   * @param {string} serverlessUrl - The serverless URL from context
   * @param {string} [libraryCode] - Optional library code to filter the collections
   * @returns {Promise<CountOption[]>} A promise that resolves to an array of collection codes
   * @throws Will throw an error if the request fails
   */
  export const fetchCollectionCodes = async (
    serverlessUrl: string,
    libraryCode?: string | string[],
    includeCount = false,
  ): Promise<CountOption[]> => {
    // Build the API request URL with optional query parameter
    let url = `${serverlessUrl}/collection-codes`;
    const queryParams: string[] = [];
    const normalizedLibraryCodes = normalizeLibraryCodes(libraryCode);

    if (normalizedLibraryCodes.length > 0) {
      queryParams.push(
        `libraryCode=${encodeURIComponent(normalizedLibraryCodes.join(","))}`,
      );
    }

    if (includeCount) {
      queryParams.push("includeCount=true");
    }

    if (queryParams.length > 0) {
      url += `?${queryParams.join("&")}`;
    }
    
    const response = await fetch(url);
    
    if (!response.ok) {
      // Handle error responses based on status code
      if (response.status === 500) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Server error while fetching collection codes');
      } else {
        throw new Error(`HTTP error! Status: ${response.status}`);
      }
    }
    
    const data = await response.json();
    
    if (data && data.error) {
      throw new Error(data.error);
    }

    if (!Array.isArray(data)) {
      return [];
    }
    
    return data.map(normalizeCountOption).filter((option) => option.value.length > 0);
  };


/**
 * Fetches collection codes together with the fixed collection groups defined
 * server-side (`collection_groupings` table), so the caller never has to
 * derive/aggregate groups locally.
 * @param {string} serverlessUrl - The serverless URL from context
 * @param {string} [libraryCode] - Optional library code to filter the collections
 * @returns {Promise<{ collections: CountOption[]; groups: CountOption[] }>}
 * @throws Will throw an error if the request fails
 */
export const fetchCollectionCodesWithGroups = async (
  serverlessUrl: string,
  libraryCode?: string | string[],
  includeCount = true,
): Promise<{ collections: CountOption[]; groups: CountOption[] }> => {
  let url = `${serverlessUrl}/collection-codes`;
  const queryParams: string[] = ["includeGroups=true"];
  const normalizedLibraryCodes = normalizeLibraryCodes(libraryCode);

  if (normalizedLibraryCodes.length > 0) {
    queryParams.push(
      `libraryCode=${encodeURIComponent(normalizedLibraryCodes.join(","))}`,
    );
  }
  if (includeCount) {
    queryParams.push("includeCount=true");
  }
  url += `?${queryParams.join("&")}`;

  console.log("Fetching collection codes with groups from URL:", url);

  const response = await fetch(url);

  if (!response.ok) {
    if (response.status === 500) {
      const errorData = await response.json();
      throw new Error(errorData.error || 'Server error while fetching collection codes');
    } else {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
  }

  const data = await response.json();

  if (data && data.error) {
    throw new Error(data.error);
  }

  const rawCollections = Array.isArray(data?.collections) ? data.collections : [];
  const rawGroups = Array.isArray(data?.groups) ? data.groups : [];

  return {
    collections: rawCollections
      .map(normalizeCountOption)
      .filter((option: CountOption) => option.value.length > 0),
    // 'Uncategorized' isn't a real DB-backed group, so it can't be resolved by collectionGroup filters
    groups: rawGroups
      .map(normalizeCountOption)
      .filter(
        (option: CountOption) =>
          option.value.length > 0 && option.value.toLowerCase() !== "uncategorized",
      ),
  };
};


/**
 * Fetches all distinct non-null BISAC values from the API
 * @param {string} serverlessUrl - The serverless URL from context
 * @param {string} [libraryCode] - Optional library code to filter results
 * @param {string} [collectionCode] - Optional collection code to filter results
 * @returns {Promise<string[]>} A promise that resolves to an array of BISAC codes
 * @throws Will throw an error if the request fails
 */
export const fetchBisacCodes = async (
  serverlessUrl: string,
  libraryCode?: string | string[],
  collectionCode?: string | string[],
  includeCount = false,
  itemTypeCode?: string | string[],
  collectionGroup?: string | string[],
): Promise<CountOption[]> => {
  // Build the API request URL with optional query parameters
  let url = `${serverlessUrl}/bisac-codes`;
  const queryParams: string[] = [];
  const normalizedLibraryCodes = normalizeLibraryCodes(libraryCode);

  if (normalizedLibraryCodes.length > 0) {
    queryParams.push(
      `libraryCode=${encodeURIComponent(normalizedLibraryCodes.join(","))}`,
    );
  }
  if (collectionCode) {
    if (Array.isArray(collectionCode)) {
      const valid = collectionCode.filter((c) => c !== "ALL" && c !== "");
      if (valid.length > 0) {
        queryParams.push(`collection=${encodeURIComponent(valid.join(","))}`);
      }
    } else if (collectionCode !== "ALL") {
      queryParams.push(`collection=${encodeURIComponent(collectionCode)}`);
    }
  }

  if (collectionGroup) {
    const validGroups = (Array.isArray(collectionGroup) ? collectionGroup : [collectionGroup])
      .map((value) => String(value ?? "").trim())
      .filter((value) => value.length > 0);
    if (validGroups.length > 0) {
      queryParams.push(`collectionGroup=${encodeURIComponent(validGroups.join(","))}`);
    }
  }

  if (itemTypeCode) {
    const validItemTypes = (Array.isArray(itemTypeCode) ? itemTypeCode : [itemTypeCode])
      .map((value) => String(value ?? "").trim())
      .filter((value) => value.length > 0 && value !== "ALL_ITEM_TYPES");

    if (validItemTypes.length > 0) {
      const paramName = validItemTypes.length === 1 ? "itemType" : "itemTypes";
      queryParams.push(
        `${paramName}=${encodeURIComponent(validItemTypes.join(","))}`,
      );
    }
  }

  if (includeCount) {
    queryParams.push("includeCount=true");
  }
  if (queryParams.length > 0) {
    url += `?${queryParams.join("&")}`;
  }

  console.log('[BisacCodes] Fetching BISAC codes with URL:', url);

  const response = await fetch(url);

  if (!response.ok) {
    if (response.status === 500) {
      const errorData = await response.json();
      throw new Error(errorData.error || "Server error while fetching BISAC codes");
    } else {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
  }

  const data = await response.json();

  if (data && data.error) {
    throw new Error(data.error);
  }

  if (!Array.isArray(data)) {
    return [];
  }

  return data.map(normalizeCountOption).filter((option) => option.value.length > 0);
};

/**
 * Fetches all distinct non-null item types from the API.
 * Supports optional count metadata via includeCount=true.
 */
export interface ItemTypeOption {
  label: string;
  value: string;
  count?: number;
}

export const fetchItemTypes = async (
  serverlessUrl: string,
  libraryCode?: string | string[],
  collectionCode?: string | string[],
  includeCount = false,
  collectionGroup?: string | string[],
): Promise<ItemTypeOption[]> => {
  let url = `${serverlessUrl}/item-types`;
  const queryParams: string[] = [];
  const normalizedLibraryCodes = normalizeLibraryCodes(libraryCode);

  if (normalizedLibraryCodes.length > 0) {
    queryParams.push(
      `libraryCode=${encodeURIComponent(normalizedLibraryCodes.join(","))}`,
    );
  }

  if (collectionCode) {
    if (Array.isArray(collectionCode)) {
      const valid = collectionCode.filter((c) => c !== "ALL" && c !== "");
      if (valid.length > 0) {
        queryParams.push(`collection=${encodeURIComponent(valid.join(","))}`);
      }
    } else if (collectionCode !== "ALL") {
      queryParams.push(`collection=${encodeURIComponent(collectionCode)}`);
    }
  }

  if (collectionGroup) {
    const validGroups = (Array.isArray(collectionGroup) ? collectionGroup : [collectionGroup])
      .map((value) => String(value ?? "").trim())
      .filter((value) => value.length > 0);
    if (validGroups.length > 0) {
      queryParams.push(`collectionGroup=${encodeURIComponent(validGroups.join(","))}`);
    }
  }

  if (includeCount) {
    queryParams.push("includeCount=true");
  }

  if (queryParams.length > 0) {
    url += `?${queryParams.join("&")}`;
  }

  console.log("[ItemTypes] Fetching item types with URL:", url);

  const response = await fetch(url);

  if (!response.ok) {
    if (response.status === 500) {
      const errorData = await response.json();
      throw new Error(
        errorData.error || "Server error while fetching item types",
      );
    } else {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
  }

  const data = await response.json();

  if (data && data.error) {
    throw new Error(data.error);
  }

  if (!Array.isArray(data)) {
    return [];
  }

  return data.map((entry) => {
    if (typeof entry === "string") {
      return { label: entry, value: entry };
    }

    if (Array.isArray(entry) && entry.length >= 2) {
      const [itemType, count] = entry as [string, number | string];
      const value = String(itemType ?? "").trim();
      const normalizedCount = Number(count ?? 0);
      return {
        label: `${value} (${Number.isFinite(normalizedCount) ? normalizedCount : 0})`,
        value,
        count: Number.isFinite(normalizedCount) ? normalizedCount : 0,
      };
    }

    if (entry && typeof entry === "object") {
      const maybeValue =
        "itemType" in entry
          ? entry.itemType
          : "value" in entry
            ? entry.value
            : "name" in entry
              ? entry.name
              : "";
      const maybeCount =
        "count" in entry
          ? entry.count
          : "itemCount" in entry
            ? entry.itemCount
            : undefined;
      const value = String(maybeValue ?? "").trim();
      const countNumber = Number(maybeCount ?? 0);

      if (!value) {
        return { label: "", value: "" };
      }

      return {
        label: `${value} (${Number.isFinite(countNumber) ? countNumber : 0})`,
        value,
        count: Number.isFinite(countNumber) ? countNumber : 0,
      };
    }

    return { label: "", value: "" };
  }).filter((entry) => entry.value.length > 0);
};

// First, add this new interface to represent the count response
interface ItemsCountResponse {
  total: number;
  onLoan: number;
  available: number;
}

/**
 * Fetches the count of items in the database with availability information
 * @param {string} serverlessUrl - The serverless URL from context
 * @param {CountParams} [params] - Optional parameters to filter the count
 * @returns {Promise<ItemsCountResponse>} A promise that resolves to an object with total, onLoan, and available counts
 * @throws Will throw an error if the request fails
 */
export type ItemsCountParams = CountParams & { 
  collectionCodes?: string[];
  libraryCodes?: string[]; // NEW: Add support for multiple library codes
  author?: string;
  title?: string;
  subject?: string; // NEW: Add subject parameter
  // NEW: Add filter parameters for weeding, find, and transfer modes
  filterType?: string;
  threshold?: number;
  maxThreshold?: number;
  inactiveMonths?: number;
  maxInactiveMonths?: number;
  yearsOld?: number;
  maxYearsOld?: number;
  createdYears?: number;
  maxCreatedYears?: number;
  createdMonths?: number;        // transfer mode: months since creation (min)
  maxCreatedMonths?: number;     // transfer mode: months since creation (max)
  minCharges?: number;
  maxCharges?: number;
  statusType?: string | string[];
  inactiveWeeks?: number;
  maxInactiveWeeks?: number;
  // Weeding-specific max range parameters
  maxWeedingInactiveMonths?: number;
  maxWeedingCreatedYears?: number;
  bisacCodes?: string[]; // BISAC category filter
  geographyCodes?: string[]; // Geographic location filter
  deiCodes?: string[]; // DEI category filter
  itemTypeCodes?: string[]; // Item type filter
  collectionGroups?: string[]; // Fixed collection group names, resolved server-side
  excludedLibraries?: string[]; // Excluded library filter values
  excludedLibrary?: string[]; // Back-compat alias for excluded-library filter values
  excludedPreviousLibraries?: string[]; // Excluded transaction-history locations
  // NEW: Add doa parameter
  doa?: boolean;
};

/** Builds the /count URL (shared by fetchItemsCount, fetchItemTypeCounts and fetchStatusCounts). */
const buildItemsCountUrl = (serverlessUrl: string, params?: ItemsCountParams, extraParams: string[] = []): string => {
  // Build the API request URL with optional query parameters
  let url = `${serverlessUrl}/count`;
  
  // Add query parameters if provided
  if (params) {
    const queryParams = [];
    
    // Handle multiple library codes by combining them into a comma-separated string
    if (params.libraryCodes && params.libraryCodes.length > 0) {
      const validLibraryCodes = params.libraryCodes
        .filter(code => code !== "ALL_LIBRARIES" && code !== "")
        .flatMap(code =>
          code.startsWith('GROUP_')
            ? getLibrariesInGroup(code.replace('GROUP_', '').replace(/_/g, ' '))
            : [code]
        );
      if (validLibraryCodes.length > 0) {
        const combinedCodes = validLibraryCodes.join(',');
        queryParams.push(`libraryCode=${encodeURIComponent(combinedCodes)}`);
      }
    } else if (params.libraryCode && params.libraryCode !== "ALL_LIBRARIES") {
      queryParams.push(`libraryCode=${encodeURIComponent(params.libraryCode)}`);
    }
    
    // Handle multiple collection codes by combining them into a comma-separated string
    if (params.collectionCodes && params.collectionCodes.length > 0) {
      // Filter out "ALL" and empty values
      const validCollectionCodes = params.collectionCodes.filter(code => code !== "ALL" && code !== "");
      if (validCollectionCodes.length > 0) {
        const combinedCodes = validCollectionCodes.join(',');
        queryParams.push(`collectionCode=${encodeURIComponent(combinedCodes)}`);
      }
    } else if (params.collectionCode && params.collectionCode !== "ALL") {
      queryParams.push(`collectionCode=${encodeURIComponent(params.collectionCode)}`);
    }

    // Fixed collection group names (resolved server-side against collection_groupings)
    if (params.collectionGroups && params.collectionGroups.length > 0) {
      const validGroups = params.collectionGroups.filter(group => group && group.trim() !== "");
      if (validGroups.length > 0) {
        queryParams.push(`collectionGroup=${encodeURIComponent(validGroups.join(','))}`);
      }
    }

    // Add author parameter for search operations
    if (params.author && params.author.trim().length > 0) {
      queryParams.push(`author=${encodeURIComponent(params.author.trim())}`);
    }

    // Add title parameter for search operations
    if (params.title && params.title.trim().length > 0) {
      queryParams.push(`title=${encodeURIComponent(params.title.trim())}`);
    }

    // NEW: Add subject parameter for search operations
    if (params.subject && params.subject.trim().length > 0) {
      queryParams.push(`subject=${encodeURIComponent(params.subject.trim())}`);
    }

    // Add BISAC filter parameter
    if (params.bisacCodes && params.bisacCodes.length > 0) {
      const validBisac = params.bisacCodes.filter(c => c !== 'ALL_BISAC' && c !== '');
      if (validBisac.length > 0) {
        queryParams.push(`bisac=${encodeURIComponent(validBisac.join(','))}`);
      }
    }

    // Add geography filter parameter
    if (params.geographyCodes && params.geographyCodes.length > 0) {
      const validGeo = params.geographyCodes.filter(c => c !== 'ALL_GEO' && c !== '');
      if (validGeo.length > 0) {
        queryParams.push(`geography=${encodeURIComponent(validGeo.join(','))}`);
      }
    }

    // Add DEI filter parameter
    if (params.deiCodes && params.deiCodes.length > 0) {
      const validDei = params.deiCodes.filter(c => c !== 'ALL_DEI' && c !== '');
      if (validDei.length > 0) {
        queryParams.push(`dei=${encodeURIComponent(validDei.join(','))}`);
      }
    }

    // Add item type filter parameter
    if (params.itemTypeCodes && params.itemTypeCodes.length > 0) {
      const validItemTypes = params.itemTypeCodes.filter(
        (c) => c !== 'ALL_ITEM_TYPES' && c !== '',
      );
      if (validItemTypes.length > 0) {
        queryParams.push(`itemType=${encodeURIComponent(validItemTypes.join(','))}`);
      }
    }

    const excludedLibraryValues = Array.isArray(params.excludedLibraries)
      ? params.excludedLibraries
      : Array.isArray(params.excludedLibrary)
        ? params.excludedLibrary
        : params.excludedLibraries || params.excludedLibrary
          ? [String(params.excludedLibraries ?? params.excludedLibrary)]
          : [];

    if (excludedLibraryValues.length > 0) {
      const validExcludedLibraries = excludedLibraryValues
        .map((value) => String(value ?? '').trim())
        .filter((value) => value && value !== 'NONE');

      if (validExcludedLibraries.length > 0) {
        queryParams.push(
          `excludedLibraries=${encodeURIComponent(validExcludedLibraries.join(','))}`,
        );
      }
    }

    const excludedPreviousLibraryValues = Array.isArray(params.excludedPreviousLibraries)
      ? params.excludedPreviousLibraries
      : [];

    if (excludedPreviousLibraryValues.length > 0) {
      const validExcludedPreviousLibraries = [...new Set(
        excludedPreviousLibraryValues
          .flatMap((value) => String(value ?? '').split(','))
          .map((value) => value.trim())
          .filter((value) => value && value !== 'NONE'),
      )];

      if (validExcludedPreviousLibraries.length > 0) {
        queryParams.push(
          `excludedPreviousLibraries=${encodeURIComponent(validExcludedPreviousLibraries.join(','))}`,
        );
      }
    }

    // NEW: Add filter parameters based on mode - match SearchPanel's approach exactly
    // Status type for find mode
    if (params.statusType) {
      const allowedStatuses = new Set([
        "missing",
        "claimed",
        "intransit",
        "lost",
        "on-loan",
        "available",
        "holds",
        "avail-soon",
      ]);
      const statusArray = Array.isArray(params.statusType)
        ? params.statusType
        : [params.statusType];
      const validStatuses = [...new Set(
        statusArray
          .map((s) => (s ?? "").toString().trim().toLowerCase())
          .filter((s) => allowedStatuses.has(s)),
      )];
      if (validStatuses.length > 0) {
        queryParams.push(`status=${validStatuses.map(s => encodeURIComponent(s)).join(',')}`);
      }
    }

    // Weeding filter parameters - map exactly like SearchPanel does for fetchWeedingCount
    if (params.filterType) {
      switch (params.filterType) {
        case 'grubby':
          if (params.threshold !== undefined) {
            queryParams.push(`minCharges=${params.threshold}`);
          }
          if (params.maxThreshold !== undefined) {
            queryParams.push(`maxCharges=${params.maxThreshold}`);
          }
          break;
        case 'dead':
          if (params.inactiveMonths !== undefined) {
            queryParams.push(`inactiveMonths=${params.inactiveMonths}`);
          }
          if (params.maxWeedingInactiveMonths !== undefined) {
            queryParams.push(`maxInactiveMonths=${params.maxWeedingInactiveMonths}`);
          }
          break;
        case 'tooold':
          if (params.yearsOld !== undefined) {
            queryParams.push(`createdMonths=${params.yearsOld}`);
          }
          if (params.maxYearsOld !== undefined) {
            queryParams.push(`maxCreatedMonths=${params.maxYearsOld}`);
          }
          break;
        case 'doa':
          if (params.createdMonths !== undefined) {
            queryParams.push(`createdMonths=${params.createdMonths}`);
          }
          if (params.maxCreatedMonths !== undefined) {
            queryParams.push(`maxCreatedMonths=${params.maxCreatedMonths}`);
          }
          break;
      }
    } else {
      // Fallback for direct parameter mapping (for transfer mode)
      // Transfer filter parameters
      if (params.minCharges !== undefined) {
        queryParams.push(`minCharges=${params.minCharges}`);
      }
      if (params.maxCharges !== undefined) {
        queryParams.push(`maxCharges=${params.maxCharges}`);
      }
      if (params.createdMonths !== undefined) {
        queryParams.push(`createdMonths=${params.createdMonths}`);
      }
      if (params.maxCreatedMonths !== undefined) {
        queryParams.push(`maxCreatedMonths=${params.maxCreatedMonths}`);
      }
      if (params.maxInactiveMonths !== undefined) {
        queryParams.push(`maxInactiveMonths=${params.maxInactiveMonths}`);
      }
      if (params.inactiveMonths !== undefined) {
        queryParams.push(`inactiveMonths=${params.inactiveMonths}`);
      }

      // Find filter parameters (convert weeks to months)
      if (params.inactiveWeeks !== undefined) {
        queryParams.push(`inactiveMonths=${params.inactiveWeeks}`);
      }
      if (params.maxInactiveWeeks !== undefined) {
        queryParams.push(`maxInactiveMonths=${params.maxInactiveWeeks}`);
      }
    }
    
    // NEW: Handle DOA filter - add doa parameter similar to chartData.ts
    if (params.filterType === "doa" || params.doa === true) {
      queryParams.push(`doa=true`);
    }
    
    queryParams.push(...extraParams);
    if (queryParams.length > 0) {
      url += `?${queryParams.join('&')}`;
    }
  } else if (extraParams.length > 0) {
    url += `?${extraParams.join('&')}`;
  }

  return url;
};

export const fetchItemsCount = async (serverlessUrl: string, params?: ItemsCountParams): Promise<ItemsCountResponse> => {
  const url = buildItemsCountUrl(serverlessUrl, params);
  console.log('Fetching items count with URL:', url);
  
  // Make the API request
  const response = await fetch(url);
  await handleApiError(response);
  
  const data = await response.json();
  
  // If the API returns an error object, throw it
  if (data && typeof data === 'object' && data.error) {
    throw new Error(data.error);
  }
  
  // Return the structured count response with defaults if any values are missing
  return {
    total: typeof data.total === 'number' ? data.total : 0,
    onLoan: typeof data.onLoan === 'number' ? data.onLoan : 0,
    available: typeof data.available === 'number' ? data.available : 0
  };
};
/**
 * Fetches per-item-type counts under the same filters as fetchItemsCount
 * (any item type selection is ignored so every type keeps a count).
 */
export const fetchItemTypeCounts = async (
  serverlessUrl: string,
  params?: ItemsCountParams,
  signal?: AbortSignal,
): Promise<ItemTypeOption[]> => {
  const { itemTypeCodes: _ignored, ...rest } = params ?? {};
  const url = buildItemsCountUrl(serverlessUrl, rest, ["groupBy=itemType"]);
  const response = await fetch(url, { signal });
  await handleApiError(response);
  const data = await response.json();
  if (data && typeof data === "object" && data.error) {
    throw new Error(data.error);
  }
  const rows: unknown[] = Array.isArray(data?.itemTypes) ? data.itemTypes : [];
  return rows.flatMap((entry) => {
    if (!Array.isArray(entry) || entry.length < 2) return [];
    const value = String(entry[0] ?? "").trim();
    const count = Number(entry[1] ?? 0);
    if (!value) return [];
    const safeCount = Number.isFinite(count) ? count : 0;
    return [{ label: `${value} (${safeCount})`, value, count: safeCount }];
  });
};

/**
 * Fetches per-status counts under the same filters as fetchItemsCount (any
 * status selection is ignored so every status keeps a count). Returns null if
 * the server doesn't support the breakdown.
 */
export const fetchStatusCounts = async (
  serverlessUrl: string,
  params?: ItemsCountParams,
  signal?: AbortSignal,
): Promise<Record<string, number> | null> => {
  const { statusType: _ignored, ...rest } = params ?? {};
  const url = buildItemsCountUrl(serverlessUrl, rest, ["groupBy=status"]);
  const response = await fetch(url, { signal });
  await handleApiError(response);
  const data = await response.json();
  if (data && typeof data === "object" && data.error) {
    throw new Error(data.error);
  }
  if (!Array.isArray(data?.statuses)) return null;
  return Object.fromEntries(
    data.statuses.map(([status, count]: [string, number]) => [
      status,
      Number(count) || 0,
    ]),
  );
};
