import {
  Book,
  MonthlyCount,
  TitlePresence,
  TitlePresenceAvailability,
  TitlePresenceCheckoutHistory,
} from '../types/types';
import { mapItemFields, handleApiError } from './utils';
import { getCollectionsInGroup } from '../utils/collectionGroupings';
import { getLibrariesInGroup } from '../utils/libraryGroupings';
import type { HealthyItemsMetricKey } from './targetsCharts';
import { MAX_CROP_ITEMS } from "../constants/cropLimits";

export interface ResultsParams {
  mode: "weeding" | "find" | "transfer";
  /** Maximum number of aggregated title rows to return when the top-items mode is active. */
  top?: number;
  /** Pre-processed comma-separated library code(s). May contain ALL_LIBRARIES. */
  libraryCode?: string;
  /** Pre-processed comma-separated collection code(s). May contain GROUP_ entries that will be expanded. */
  collectionCode?: string;
  /** Pre-processed comma-separated excluded library code(s). */
  excludedLibraries?: string;
  /** Comma-separated transaction-history locations to exclude. */
  excludedPreviousLibraries?: string;
  // Shared text search
  author?: string;
  title?: string;
  subject?: string;
  bisac?: string;
  geography?: string;
  dei?: string;
  itemType?: string;
  // Weeding
  filterType?: "grubby" | "dead" | "tooold" | "doa";
  doa?: boolean;
  minCharges?: number;           // grubby min charges; also transfer
  maxCharges?: number;           // grubby max charges; also transfer
  inactiveMonths?: number;       // dead min inactive months; also transfer
  maxInactiveMonths?: number;    // dead max inactive months; also transfer
  createdYears?: number;         // tooold (yearsOld mapping) + doa → URL createdYears
  maxCreatedYears?: number;      // tooold (maxYearsOld) + doa → URL maxCreatedYears
  createdMonths?: number;        // transfer → URL createdMonths (months since creation)
  maxCreatedMonths?: number;     // transfer → URL maxCreatedMonths
  // Find
  status?: string | string[];
  inactiveWeeks?: number;        // find (maps to inactiveMonths in URL)
  maxInactiveWeeks?: number;     // find (maps to maxInactiveMonths in URL)
  /** When true, uses verbose=true on the aggregated endpoint — returns all individual copies
   *  for the selected top titles instead of the merged title rows. */
  verbose?: boolean;
}

export type ResultsByTargetParams = {
  metricType: HealthyItemsMetricKey[];
  libraryCode?: string;
  collectionCode?: string;
  /** Raise the server's default 5,000-row cap (exports only; the server clamps it to 20,000). */
  limit?: number;
};

export type ResultsByTargetResponse = {
  barcodes: string[];
  // Per-barcode matched metrics. Optional until the endpoint returns it.
  items?: { barcode: string; metrics: HealthyItemsMetricKey[] }[];
  isLimited: boolean;
};

// ---------------------------------------------------------------------------
// Private helpers
// ---------------------------------------------------------------------------

const formatDateField = (dateString: string | null | undefined): string | undefined => {
  if (!dateString) return undefined;
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return undefined;
    return date.toISOString().split('T')[0];
  } catch {
    return undefined;
  }
};

const mapItemFieldsWithDateFormatting = (item: any): Book => {
  const mappedItem = mapItemFields(item);
  if (mappedItem.humeLibraryData) {
    mappedItem.humeLibraryData = {
      ...mappedItem.humeLibraryData,
      item_last_activity_date: formatDateField(mappedItem.humeLibraryData.item_last_activity_date),
      item_created_date: formatDateField(mappedItem.humeLibraryData.item_created_date),
    };
  }
  return mappedItem;
};

export const MAX_RESULTS_BY_BARCODES = MAX_CROP_ITEMS;
const RESULTS_BY_BARCODES_CHUNK_SIZE = 300;

const extractItemsFromSectionedResponse = (data: any): any[] => {
  if (data?.titles && Array.isArray(data.titles)) {
    return data.titles.flatMap((titleGroup: any) => titleGroup.items ?? []);
  }

  return [
    ...(data?.onLoanItems?.items ?? []),
    ...(data?.availableItems?.items ?? []),
    ...(data?.missingItems?.items ?? []),
    ...(data?.lostAssumedItems?.items ?? []),
  ];
};

const mapRawItemsToBooks = (rawItems: any[]): Book[] => {
  return rawItems.map((item) => {
    const book = mapItemFieldsWithDateFormatting(item);
    book.isOnLoan = item.item_status === 'ON-LOAN';
    if (Array.isArray(item.checkoutsHistoricByMonth)) {
      book.checkoutHistory = item.checkoutsHistoricByMonth;
    }
    const titlePresence = mapTitlePresence(item.titlePresence);
    if (titlePresence) {
      book.titlePresence = titlePresence;
    }
    return book;
  });
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const mapTitlePresence = (value: unknown): TitlePresence | undefined => {
  if (!isRecord(value)) {
    return undefined;
  }

  const availability: TitlePresenceAvailability[] = Array.isArray(
    value.availability,
  )
    ? value.availability.flatMap((entry): TitlePresenceAvailability[] => {
        if (
          !isRecord(entry) ||
          typeof entry.libraryCode !== 'string' ||
          typeof entry.available !== 'number' ||
          typeof entry.onLoan !== 'number'
        ) {
          return [];
        }

        return [
          {
            libraryCode: entry.libraryCode,
            available: entry.available,
            onLoan: entry.onLoan,
          },
        ];
      })
    : [];

  const checkoutHistory: TitlePresenceCheckoutHistory[] = Array.isArray(
    value.checkoutHistory,
  )
    ? value.checkoutHistory.flatMap(
        (entry): TitlePresenceCheckoutHistory[] => {
          if (
            !isRecord(entry) ||
            typeof entry.location !== 'string' ||
            typeof entry.count !== 'number'
          ) {
            return [];
          }

          return [
            {
              location: entry.location,
              count: entry.count,
              ...(typeof entry.charges === 'number' ? { charges: entry.charges } : {}),
              ...(typeof entry.renewals === 'number' ? { renewals: entry.renewals } : {}),
            },
          ];
        },
      )
    : [];

  return { availability, checkoutHistory };
};

const chunkArray = <T,>(items: T[], chunkSize: number): T[][] => {
  const chunks: T[][] = [];

  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }

  return chunks;
};

/** Converts a comma-separated library code string to a clean, encoded URL value.
 *  Strips "ALL_LIBRARIES" and empty entries. Expands GROUP_ entries into their member libraries. */
const buildLibraryCodeParam = (libraryCode?: string): string | null => {
  if (!libraryCode) return null;
  const rawCodes = libraryCode
    .split(',')
    .map(c => c.trim())
    .filter(c => c !== '' && c !== 'ALL_LIBRARIES');
  if (rawCodes.length === 0) return null;

  const expanded: string[] = [];
  for (const code of rawCodes) {
    if (code.startsWith('GROUP_')) {
      const groupName = code.replace('GROUP_', '').replace(/_/g, ' ');
      expanded.push(...getLibrariesInGroup(groupName));
    } else {
      expanded.push(code);
    }
  }
  return expanded.length > 0 ? encodeURIComponent(expanded.join(',')) : null;
};

/** Converts a comma-separated collection code string to a clean, encoded URL value.
 *  Strips "ALL" and empty entries. Expands GROUP_ entries into their member collections. */
const buildCollectionCodeParam = (collectionCode?: string): string | null => {
  if (!collectionCode) return null;
  const rawCodes = collectionCode
    .split(',')
    .map(c => c.trim())
    .filter(c => c !== '' && c !== 'ALL');
  if (rawCodes.length === 0) return null;

  const expanded: string[] = [];
  for (const code of rawCodes) {
    if (code.startsWith('GROUP_')) {
      const groupName = code.replace('GROUP_', '').replace(/_/g, ' ');
      expanded.push(...getCollectionsInGroup(groupName));
    } else {
      expanded.push(code);
    }
  }
  return expanded.length > 0 ? encodeURIComponent(expanded.join(',')) : null;
};

/** Converts a comma-separated excluded library code string to a clean, encoded URL value.
 *  Strips "NONE" and empty entries. Expands GROUP_ entries into their member libraries. */
const buildExcludedLibrariesParam = (excludedLibraries?: string): string | null => {
  if (!excludedLibraries) return null;
  const rawCodes = excludedLibraries
    .split(',')
    .map(c => c.trim())
    .filter(c => c !== '' && c !== 'NONE');
  if (rawCodes.length === 0) return null;

  const expanded: string[] = [];
  for (const code of rawCodes) {
    if (code.startsWith('GROUP_')) {
      const groupName = code.replace('GROUP_', '').replace(/_/g, ' ');
      expanded.push(...getLibrariesInGroup(groupName));
    } else {
      expanded.push(code);
    }
  }
  return expanded.length > 0 ? encodeURIComponent(expanded.join(',')) : null;
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Unified results fetcher for all CultivateScreen modes (weeding, find, transfer).
 * All three modes hit the same /resultsnew endpoint with mode-specific query params.
 *
 * @param serverlessUrl - The serverless base URL from EndpointSettings context.
 * @param params - Mode and filter parameters.
 * @returns Array of matching Book items.
 */
export const fetchResults = async (
  serverlessUrl: string,
  params: ResultsParams,
): Promise<Book[]> => {
  let url = `${serverlessUrl}/resultsnew?`;

  // Library / collection codes (shared across all modes)
  const libCode = buildLibraryCodeParam(params.libraryCode);
  if (libCode) url += `libraryCode=${libCode}&`;

  const colCode = buildCollectionCodeParam(params.collectionCode);
  if (colCode) url += `collectionCode=${colCode}&`;

  const exclCode = buildExcludedLibrariesParam(params.excludedLibraries);
  if (exclCode) url += `excludedLibraries=${exclCode}&`;

  // Shared text search params
  if (params.author?.trim()) url += `author=${encodeURIComponent(params.author.trim())}&`;
  if (params.title?.trim()) url += `title=${encodeURIComponent(params.title.trim())}&`;
  if (params.subject?.trim()) url += `subject=${encodeURIComponent(params.subject.trim())}&`;
  if (params.bisac?.trim()) url += `bisac=${encodeURIComponent(params.bisac.trim())}&`;
  if (params.geography?.trim()) url += `geography=${encodeURIComponent(params.geography.trim())}&`;
  if (params.dei?.trim()) url += `dei=${encodeURIComponent(params.dei.trim())}&`;
  if (params.itemType?.trim()) {
    const itemTypeValues = params.itemType
      .split(',')
      .map((value) => value.trim())
      .filter((value) => value !== '' && value !== 'ALL_ITEM_TYPES');

    if (itemTypeValues.length > 0) {
      url += `itemType=${encodeURIComponent(itemTypeValues.join(','))}&`;
    }
  }

  // Mode-specific params
  if (params.mode === 'weeding') {
    if (params.filterType === 'grubby') {
      if (params.minCharges !== undefined) url += `minCharges=${params.minCharges}&`;
      if (params.maxCharges !== undefined) url += `maxCharges=${params.maxCharges}&`;
    } else if (params.filterType === 'dead') {
      if (params.inactiveMonths !== undefined) url += `inactiveMonths=${params.inactiveMonths}&`;
      if (params.maxInactiveMonths !== undefined) url += `maxInactiveMonths=${params.maxInactiveMonths}&`;
    } else if (params.filterType === 'tooold') {
      if (params.createdMonths !== undefined) url += `createdMonths=${params.createdMonths}&`;
      if (params.maxCreatedMonths !== undefined) url += `maxCreatedMonths=${params.maxCreatedMonths}&`;
    } else if (params.filterType === 'doa') {
      if (params.createdMonths !== undefined) url += `createdMonths=${params.createdMonths}&`;
      if (params.maxCreatedMonths !== undefined) url += `maxCreatedMonths=${params.maxCreatedMonths}&`;
      url += `doa=true&`;
    }
    // Support explicit doa flag when filterType is not 'doa'
    if (params.doa === true && params.filterType !== 'doa') {
      url += `doa=true&`;
    }
  } else if (params.mode === 'find') {
    if (params.status) {
      const statusArray = Array.isArray(params.status) ? params.status : [params.status];
      const valid = statusArray.filter(s => s !== '' && s != null);
      if (valid.length > 0) {
        url += `status=${valid.map(s => encodeURIComponent(s)).join(',')}&`;
      }
    }
    if (params.inactiveWeeks !== undefined) {
      url += `inactiveMonths=${Math.round(params.inactiveWeeks)}&`;
    }
    if (params.maxInactiveWeeks !== undefined) {
      url += `maxInactiveMonths=${params.maxInactiveWeeks}&`;
    }
  } else if (params.mode === 'transfer') {
    if (params.status) {
      const statusArray = Array.isArray(params.status) ? params.status : [params.status];
      const valid = statusArray.filter(s => s !== '' && s != null);
      if (valid.length > 0) {
        url += `status=${valid.map(s => encodeURIComponent(s)).join(',')}&`;
      }
    }
    if (params.minCharges !== undefined) url += `minCharges=${params.minCharges}&`;
    if (params.maxCharges !== undefined) url += `maxCharges=${params.maxCharges}&`;
    if (params.inactiveMonths !== undefined) url += `inactiveMonths=${params.inactiveMonths}&`;
    if (params.maxInactiveMonths !== undefined) url += `maxInactiveMonths=${params.maxInactiveMonths}&`;
    if (params.createdMonths !== undefined) url += `createdMonths=${params.createdMonths}&`;
    if (params.maxCreatedMonths !== undefined) url += `maxCreatedMonths=${params.maxCreatedMonths}&`;
  }

  url = url.replace(/[&?]$/, '');
  console.log(`[fetchResults] ${params.mode} URL:`, url);

  const response = await fetch(url);
  await handleApiError(response);

  const data = await response.json();

  if (data?.error) {
    throw new Error(data.error);
  }

  const allItems = [
    ...(data.onLoanItems?.items ?? []),
    ...(data.availableItems?.items ?? []),
    ...(data.missingItems?.items ?? []),
    ...(data.lostAssumedItems?.items ?? []),
  ];

  return allItems.map((item) => {
    const book = mapItemFieldsWithDateFormatting(item);
    book.isOnLoan = item.item_status === 'ON-LOAN';
    return book;
  });
};

/**
 * Aggregated results fetcher — groups items by title using the /resultsaggregated
 * endpoint. Accepts the same ResultsParams as fetchResults; each returned Book
 * represents one title group with aggregated charge/date fields and a copy_count.
 *
 * @param serverlessUrl - The serverless base URL from EndpointSettings context.
 * @param params - Mode and filter parameters.
 * @returns Array of title-aggregated Book items.
 */
export const fetchResultsAggregated = async (
  serverlessUrl: string,
  params: ResultsParams,
): Promise<Book[]> => {
  let url = `${serverlessUrl}/resultsaggregated?`;

  // Library / collection codes (shared across all modes)
  const libCode = buildLibraryCodeParam(params.libraryCode);
  if (libCode) url += `libraryCode=${libCode}&`;

  const colCode = buildCollectionCodeParam(params.collectionCode);
  if (colCode) url += `collectionCode=${colCode}&`;

  const exclCode = buildExcludedLibrariesParam(params.excludedLibraries);
  if (exclCode) url += `excludedLibraries=${exclCode}&`;

  // Shared text search params
  if (params.author?.trim()) url += `author=${encodeURIComponent(params.author.trim())}&`;
  if (params.title?.trim()) url += `title=${encodeURIComponent(params.title.trim())}&`;
  if (params.subject?.trim()) url += `subject=${encodeURIComponent(params.subject.trim())}&`;
  if (params.bisac?.trim()) url += `bisac=${encodeURIComponent(params.bisac.trim())}&`;
  if (params.geography?.trim()) url += `geography=${encodeURIComponent(params.geography.trim())}&`;
  if (params.dei?.trim()) url += `dei=${encodeURIComponent(params.dei.trim())}&`;
  if (params.itemType?.trim()) {
    const itemTypeValues = params.itemType
      .split(',')
      .map((value) => value.trim())
      .filter((value) => value !== '' && value !== 'ALL_ITEM_TYPES');

    if (itemTypeValues.length > 0) {
      url += `itemType=${encodeURIComponent(itemTypeValues.join(','))}&`;
    }
  }

  // Mode-specific params (mirrors fetchResults logic)
  if (params.mode === 'weeding') {
    if (params.filterType === 'grubby') {
      if (params.minCharges !== undefined) url += `minCharges=${params.minCharges}&`;
      if (params.maxCharges !== undefined) url += `maxCharges=${params.maxCharges}&`;
    } else if (params.filterType === 'dead') {
      if (params.inactiveMonths !== undefined) url += `inactiveMonths=${params.inactiveMonths}&`;
      if (params.maxInactiveMonths !== undefined) url += `maxInactiveMonths=${params.maxInactiveMonths}&`;
    } else if (params.filterType === 'tooold') {
      if (params.createdMonths !== undefined) url += `createdMonths=${params.createdMonths}&`;
      if (params.maxCreatedMonths !== undefined) url += `maxCreatedMonths=${params.maxCreatedMonths}&`;
    } else if (params.filterType === 'doa') {
      if (params.createdMonths !== undefined) url += `createdMonths=${params.createdMonths}&`;
      if (params.maxCreatedMonths !== undefined) url += `maxCreatedMonths=${params.maxCreatedMonths}&`;
      url += `doa=true&`;
    }
    if (params.doa === true && params.filterType !== 'doa') {
      url += `doa=true&`;
    }
  } else if (params.mode === 'find') {
    if (params.status) {
      const statusArray = Array.isArray(params.status) ? params.status : [params.status];
      const valid = statusArray.filter(s => s !== '' && s != null);
      if (valid.length > 0) {
        url += `status=${valid.map(s => encodeURIComponent(s)).join(',')}&`;
      }
    }
    if (params.inactiveWeeks !== undefined) {
      url += `inactiveMonths=${Math.round(params.inactiveWeeks)}&`;
    }
    if (params.maxInactiveWeeks !== undefined) {
      url += `maxInactiveMonths=${params.maxInactiveWeeks}&`;
    }
  } else if (params.mode === 'transfer') {
    if (params.status) {
      const statusArray = Array.isArray(params.status) ? params.status : [params.status];
      const valid = statusArray.filter(s => s !== '' && s != null);
      if (valid.length > 0) {
        url += `status=${valid.map(s => encodeURIComponent(s)).join(',')}&`;
      }
    }
    if (params.minCharges !== undefined) url += `minCharges=${params.minCharges}&`;
    if (params.maxCharges !== undefined) url += `maxCharges=${params.maxCharges}&`;
    if (params.inactiveMonths !== undefined) url += `inactiveMonths=${params.inactiveMonths}&`;
    if (params.maxInactiveMonths !== undefined) url += `maxInactiveMonths=${params.maxInactiveMonths}&`;
    if (params.createdMonths !== undefined) url += `createdMonths=${params.createdMonths}&`;
    if (params.maxCreatedMonths !== undefined) url += `maxCreatedMonths=${params.maxCreatedMonths}&`;
  }

  // Keep the request aligned with the backend contract for aggregated results:
  // pass the active filters and the selected top count only. Verbose is opt-in for full-copy results.
  if (params.top !== undefined) {
    url += `top=${params.top}&`;
  }
  if (params.verbose) {
    url += `verbose=true&`;
  }

  url = url.replace(/[&?]$/, '');
  console.log(`[fetchResultsAggregated] ${params.mode} URL:`, url);

  const response = await fetch(url);
  await handleApiError(response);

  const data = await response.json();

  if (data?.error) {
    throw new Error(data.error);
  }

  // Verbose response shape: { titles: [{ catalog_title, items: [...individual rows] }], ... }
  if (data.titles && Array.isArray(data.titles)) {
    return data.titles.flatMap((titleGroup: any) =>
      (titleGroup.items ?? []).map((item: any) => {
        const book = mapItemFieldsWithDateFormatting(item);
        book.isOnLoan = item.item_status === 'ON-LOAN';
        return book;
      })
    );
  }

  // Non-verbose response shape: { onLoanItems, availableItems, missingItems, lostAssumedItems }
  const allItems = [
    ...(data.onLoanItems?.items ?? []),
    ...(data.availableItems?.items ?? []),
    ...(data.missingItems?.items ?? []),
    ...(data.lostAssumedItems?.items ?? []),
  ];

  return allItems.map((item) => {
    const book = mapItemFieldsWithDateFormatting(item);
    book.isOnLoan = item.item_status === 'ON-LOAN';
    return book;
  });
};

/**
 * Lightweight results fetcher for preview purposes — hits the /results-lite endpoint
 * which returns only the fields needed to display the preview list (barcode, author,
 * title, status, activity date, charges, price, time_frame, average_annual_turnover).
 *
 * Use this when loading the preview in SearchResults; call fetchResults for the full
 * Book payload when saving a crop.
 *
 * @param serverlessUrl - The serverless base URL from EndpointSettings context.
 * @param params - Mode and filter parameters (same shape as fetchResults).
 * @returns Object with the mapped Book array and an `isLimited` flag (true when the
 *   server capped results at 5,000).
 */
export const fetchResultsLite = async (
  serverlessUrl: string,
  params: ResultsParams,
): Promise<{ items: Book[]; isLimited: boolean }> => {
  let url = `${serverlessUrl}/results-lite?`;

  // Library / collection codes (shared across all modes)
  const libCode = buildLibraryCodeParam(params.libraryCode);
  if (libCode) url += `libraryCode=${libCode}&`;

  const colCode = buildCollectionCodeParam(params.collectionCode);
  if (colCode) url += `collectionCode=${colCode}&`;

  const exclCode = buildExcludedLibrariesParam(params.excludedLibraries);
  if (exclCode) url += `excludedLibraries=${exclCode}&`;

  const excludedPreviousLibraries = params.excludedPreviousLibraries
    ?.split(",")
    .map((location) => location.trim())
    .filter(Boolean);
  if (excludedPreviousLibraries?.length) {
    url += `excludedPreviousLibraries=${encodeURIComponent(
      excludedPreviousLibraries.join(","),
    )}&`;
  }

  // Shared text search params
  if (params.author?.trim()) url += `author=${encodeURIComponent(params.author.trim())}&`;
  if (params.title?.trim()) url += `title=${encodeURIComponent(params.title.trim())}&`;
  if (params.subject?.trim()) url += `subject=${encodeURIComponent(params.subject.trim())}&`;
  if (params.bisac?.trim()) url += `bisac=${encodeURIComponent(params.bisac.trim())}&`;
  if (params.geography?.trim()) url += `geography=${encodeURIComponent(params.geography.trim())}&`;
  if (params.dei?.trim()) url += `dei=${encodeURIComponent(params.dei.trim())}&`;
  if (params.itemType?.trim()) {
    const itemTypeValues = params.itemType
      .split(',')
      .map((value) => value.trim())
      .filter((value) => value !== '' && value !== 'ALL_ITEM_TYPES');

    if (itemTypeValues.length > 0) {
      url += `itemType=${encodeURIComponent(itemTypeValues.join(','))}&`;
    }
  }

  // Mode-specific params (mirrors fetchResults logic)
  if (params.mode === 'weeding') {
    if (params.filterType === 'grubby') {
      if (params.minCharges !== undefined) url += `minCharges=${params.minCharges}&`;
      if (params.maxCharges !== undefined) url += `maxCharges=${params.maxCharges}&`;
    } else if (params.filterType === 'dead') {
      if (params.inactiveMonths !== undefined) url += `inactiveMonths=${params.inactiveMonths}&`;
      if (params.maxInactiveMonths !== undefined) url += `maxInactiveMonths=${params.maxInactiveMonths}&`;
    } else if (params.filterType === 'tooold') {
      if (params.createdMonths !== undefined) url += `createdMonths=${params.createdMonths}&`;
      if (params.maxCreatedMonths !== undefined) url += `maxCreatedMonths=${params.maxCreatedMonths}&`;
    } else if (params.filterType === 'doa') {
      if (params.createdMonths !== undefined) url += `createdMonths=${params.createdMonths}&`;
      if (params.maxCreatedMonths !== undefined) url += `maxCreatedMonths=${params.maxCreatedMonths}&`;
      url += `doa=true&`;
    }
    if (params.doa === true && params.filterType !== 'doa') {
      url += `doa=true&`;
    }
  } else if (params.mode === 'find') {
    if (params.status) {
      const statusArray = Array.isArray(params.status) ? params.status : [params.status];
      const valid = statusArray.filter(s => s !== '' && s != null);
      if (valid.length > 0) {
        url += `status=${valid.map(s => encodeURIComponent(s)).join(',')}&`;
      }
    }
    if (params.inactiveWeeks !== undefined) {
      url += `inactiveMonths=${Math.round(params.inactiveWeeks)}&`;
    }
    if (params.maxInactiveWeeks !== undefined) {
      url += `maxInactiveMonths=${params.maxInactiveWeeks}&`;
    }
  } else if (params.mode === 'transfer') {
    if (params.status) {
      const statusArray = Array.isArray(params.status) ? params.status : [params.status];
      const valid = statusArray.filter(s => s !== '' && s != null);
      if (valid.length > 0) {
        url += `status=${valid.map(s => encodeURIComponent(s)).join(',')}&`;
      }
    }
    if (params.minCharges !== undefined) url += `minCharges=${params.minCharges}&`;
    if (params.maxCharges !== undefined) url += `maxCharges=${params.maxCharges}&`;
    if (params.inactiveMonths !== undefined) url += `inactiveMonths=${params.inactiveMonths}&`;
    if (params.maxInactiveMonths !== undefined) url += `maxInactiveMonths=${params.maxInactiveMonths}&`;
    if (params.createdMonths !== undefined) url += `createdMonths=${params.createdMonths}&`;
    if (params.maxCreatedMonths !== undefined) url += `maxCreatedMonths=${params.maxCreatedMonths}&`;
  }

  url = url.replace(/[&?]$/, '');
  console.log(`[fetchResultsLite] ${params.mode} URL:`, url);

  const response = await fetch(url);
  await handleApiError(response);

  const data = await response.json();

  if (data?.error) {
    throw new Error(data.error);
  }

  // Response shape: { totalItems, isLimited, limitMessage, items: [...] }
  const items: Book[] = (data.items ?? []).map((item: any) => {
    const book = mapItemFieldsWithDateFormatting(item);
    book.isOnLoan = item.item_status === 'ON-LOAN';
    return book;
  });

  return { items, isLimited: data.isLimited === true };
};

export const fetchResultsByTarget = async (
  serverlessUrl: string,
  params: ResultsByTargetParams,
): Promise<ResultsByTargetResponse> => {
  if (!params.metricType.length) {
    throw new Error('At least one metric type is required for results-by-target.');
  }
  const query = new URLSearchParams({ metricType: params.metricType.join(',') });
  if (params.libraryCode) query.set('libraryCode', params.libraryCode);
  if (params.collectionCode) query.set('collectionCode', params.collectionCode);
  if (params.limit !== undefined) query.set('limit', String(params.limit));

  const url = `${serverlessUrl}/results-by-target?${query.toString()}`;
  console.log('[results-by-target] request', url);
  const response = await fetch(url);
  console.log('[results-by-target] status', response.status);
  await handleApiError(response);

  const data: unknown = await response.json();
  console.log('[results-by-target] response', {
    barcodes: isRecord(data) && Array.isArray(data.barcodes) ? data.barcodes.length : undefined,
    items: isRecord(data) && Array.isArray(data.items) ? data.items.length : undefined,
    isLimited: isRecord(data) ? data.isLimited : undefined,
  });
  if (isRecord(data) && typeof data.error === 'string') {
    throw new Error(data.error);
  }
  if (
    !isRecord(data) ||
    !Array.isArray(data.barcodes) ||
    !data.barcodes.every((barcode) => typeof barcode === 'string') ||
    typeof data.isLimited !== 'boolean'
  ) {
    throw new Error('Invalid results-by-target response.');
  }

  const items = Array.isArray(data.items)
    ? data.items.map((item) => {
        if (
          !isRecord(item) ||
          typeof item.barcode !== 'string' ||
          !Array.isArray(item.metrics) ||
          !item.metrics.every((metric) => typeof metric === 'string')
        ) {
          throw new Error('Invalid results-by-target response.');
        }
        return { barcode: item.barcode, metrics: item.metrics as HealthyItemsMetricKey[] };
      })
    : undefined;

  return {
    barcodes: data.barcodes,
    isLimited: data.isLimited,
    ...(items ? { items } : {}),
  };
};

export type SimpleSearchMatchQuality = "title_author" | "title" | "partial";

/** One work (title + author) from /simple-search, represented by one copy. */
export interface SimpleSearchResult {
  book: Book;
  /** Copies of this work within the searched library/collection scope. */
  copyCount: number;
  /** Distinct libraries holding those copies. */
  libraryCount: number;
  matchQuality: SimpleSearchMatchQuality;
}

const SIMPLE_SEARCH_MATCH_QUALITIES: SimpleSearchMatchQuality[] = [
  "title_author",
  "title",
  "partial",
];

export const DEFAULT_SIMPLE_SEARCH_LIMIT = 8;

export const fetchSimpleSearchResults = async (
  serverlessUrl: string,
  params: {
    title: string;
    author?: string;
    libraryCode?: string;
    collectionCode?: string;
    limit?: number;
  },
): Promise<{ items: SimpleSearchResult[]; isLimited: boolean }> => {
  const limit = params.limit ?? DEFAULT_SIMPLE_SEARCH_LIMIT;
  let url = `${serverlessUrl}/simple-search?`;

  const libCode = buildLibraryCodeParam(params.libraryCode);
  if (libCode) url += `libraryCode=${libCode}&`;

  const colCode = buildCollectionCodeParam(params.collectionCode);
  if (colCode) url += `collectionCode=${colCode}&`;

  url += `title=${encodeURIComponent(params.title.trim())}&`;
  if (params.author?.trim()) {
    url += `author=${encodeURIComponent(params.author.trim())}&`;
  }
  url += `limit=${limit}`;

  const response = await fetch(url);

  if (response.status === 404) {
    return { items: [], isLimited: false };
  }

  await handleApiError(response);

  const data = await response.json();

  if (data?.error) {
    throw new Error(data.error);
  }

  const items: SimpleSearchResult[] = (data.results ?? []).map((item: any) => {
    const book = mapItemFieldsWithDateFormatting(item);
    book.isOnLoan = item.item_status === 'ON-LOAN';
    const matchQuality = SIMPLE_SEARCH_MATCH_QUALITIES.includes(item.match_quality)
      ? (item.match_quality as SimpleSearchMatchQuality)
      : "partial";
    return {
      book,
      copyCount: Number(item.copy_count) || 1,
      libraryCount: Number(item.library_count) || 1,
      matchQuality,
    };
  });

  return { items, isLimited: items.length >= limit };
};

/**
 * Fetches full item rows for a barcode set using /results-by-barcodes and maps
 * the sectioned payload into Book objects.
 */
export const fetchResultsByBarcodes = async (
  serverlessUrl: string,
  barcodes: string[],
  includeTitlePresence = false,
): Promise<Book[]> => {
  const normalizedBarcodes = Array.from(
    new Set(
      barcodes
        .map((barcode) => barcode?.trim())
        .filter((barcode): barcode is string => Boolean(barcode))
    )
  );

  if (normalizedBarcodes.length === 0) {
    return [];
  }

  if (normalizedBarcodes.length > MAX_RESULTS_BY_BARCODES) {
    throw new Error(
      `Too many barcodes requested (${normalizedBarcodes.length}). Maximum is ${MAX_RESULTS_BY_BARCODES}.`
    );
  }

  const barcodeChunks = chunkArray(
    normalizedBarcodes,
    RESULTS_BY_BARCODES_CHUNK_SIZE
  );

  console.log(
    `[fetchResultsByBarcodes] Preparing ${normalizedBarcodes.length} barcodes in ${barcodeChunks.length} chunk(s).`
  );

  const books: Book[] = [];

  for (let chunkIndex = 0; chunkIndex < barcodeChunks.length; chunkIndex++) {
    const barcodeChunk = barcodeChunks[chunkIndex];
    const encodedBarcodes = encodeURIComponent(barcodeChunk.join(','));
    const titlePresenceParam = includeTitlePresence
      ? '&includeTitlePresence=true'
      : '';
    const url = `${serverlessUrl}/results-by-barcodes?barcodes=${encodedBarcodes}&detailed=true${titlePresenceParam}`;
    console.log(
      `[fetchResultsByBarcodes] Request ${chunkIndex + 1}/${barcodeChunks.length} (${barcodeChunk.length} barcodes):`,
      url
    );
    const response = await fetch(url);
    await handleApiError(response);

    const data = await response.json();
    if (data?.error) {
      throw new Error(data.error);
    }

    const rawItems = extractItemsFromSectionedResponse(data);
    books.push(...mapRawItemsToBooks(rawItems));
  }

  const barcodeOrder = new Map(
    normalizedBarcodes.map((barcode, index) => [barcode, index] as const)
  );

  return books.sort((a, b) => {
    const aBarcode = a.humeLibraryData?.item_barcode ?? '';
    const bBarcode = b.humeLibraryData?.item_barcode ?? '';
    const aIndex = barcodeOrder.get(aBarcode) ?? Number.MAX_SAFE_INTEGER;
    const bIndex = barcodeOrder.get(bBarcode) ?? Number.MAX_SAFE_INTEGER;
    return aIndex - bIndex;
  });
};

/**
 * Fetches per-book monthly checkout history for a barcode set using
 * /results-by-barcodes?detailed=true. Returns a map of barcode → MonthlyCount[].
 *
 * The ?detailed=true flag triggers the server to JOIN transaction_history and
 * return checkoutsHistoricByMonth: { month, count, charges, renewals, location }[] per item.
 * count is charges + renewals; charges and renewals are kept separately for charting.
 */
export const fetchCheckoutHistoryByBarcodes = async (
  serverlessUrl: string,
  barcodes: string[],
): Promise<Map<string, MonthlyCount[]>> => {
  const normalizedBarcodes = Array.from(
    new Set(
      barcodes
        .map((barcode) => barcode?.trim())
        .filter((barcode): barcode is string => Boolean(barcode))
    )
  );

  if (normalizedBarcodes.length === 0) {
    return new Map();
  }

  if (normalizedBarcodes.length > MAX_RESULTS_BY_BARCODES) {
    throw new Error(
      `Too many barcodes requested (${normalizedBarcodes.length}). Maximum is ${MAX_RESULTS_BY_BARCODES}.`
    );
  }

  const barcodeChunks = chunkArray(
    normalizedBarcodes,
    RESULTS_BY_BARCODES_CHUNK_SIZE
  );

  console.log(
    `[fetchCheckoutHistoryByBarcodes] Fetching history for ${normalizedBarcodes.length} barcodes in ${barcodeChunks.length} chunk(s).`
  );

  const historyMap = new Map<string, MonthlyCount[]>();

  for (let chunkIndex = 0; chunkIndex < barcodeChunks.length; chunkIndex++) {
    const barcodeChunk = barcodeChunks[chunkIndex];
    const encodedBarcodes = encodeURIComponent(barcodeChunk.join(','));
    const url = `${serverlessUrl}/results-by-barcodes?barcodes=${encodedBarcodes}&detailed=true`;
    console.log(
      `[fetchCheckoutHistoryByBarcodes] Request ${chunkIndex + 1}/${barcodeChunks.length} (${barcodeChunk.length} barcodes):`,
      url
    );
    const response = await fetch(url);
    await handleApiError(response);

    const data = await response.json();
    if (data?.error) {
      throw new Error(data.error);
    }

    const rawItems = extractItemsFromSectionedResponse(data);
    for (const item of rawItems) {
      const barcode: string = item.item_barcode;
      if (barcode) {
        historyMap.set(barcode, item.checkoutsHistoricByMonth ?? []);
      }
    }
  }

  return historyMap;
};

export interface TitleCheckoutHistoryParams {
  title: string;
  author?: string;
  libraryCode?: string;
  collectionCode?: string;
  detailed?: boolean;
}

export interface TitleCheckoutHistoryResponse {
  title: string;
  totalItems: number;
  totalCheckouts: number;
  checkoutHistory: MonthlyCount[];
  items?: Book[];
  criteria?: {
    title: string;
    author: string | null;
    libraryCode: string | null;
    collectionCode: string | null;
    detailed: boolean;
  };
}

/**
 * Fetches aggregated monthly checkout history for a book title across all copies
 * using GET /checkout-history-by-title.
 */
export const fetchCheckoutHistoryByTitle = async (
  serverlessUrl: string,
  params: TitleCheckoutHistoryParams,
): Promise<TitleCheckoutHistoryResponse> => {
  const trimmedTitle = params.title?.trim();
  if (!trimmedTitle) {
    throw new Error('Missing required title parameter');
  }

  let url = `${serverlessUrl}/checkout-history-by-title?title=${encodeURIComponent(trimmedTitle)}&`;

  if (params.author?.trim()) {
    url += `author=${encodeURIComponent(params.author.trim())}&`;
  }
  if (params.libraryCode?.trim()) {
    const libCode = buildLibraryCodeParam(params.libraryCode);
    if (libCode) url += `libraryCode=${libCode}&`;
  }
  if (params.collectionCode?.trim()) {
    const colCode = buildCollectionCodeParam(params.collectionCode);
    if (colCode) url += `collectionCode=${colCode}&`;
  }
  if (params.detailed) {
    url += `detailed=true&`;
  }

  url = url.replace(/[&?]$/, '');
  console.log('[fetchCheckoutHistoryByTitle] URL:', url);

  const response = await fetch(url);
  await handleApiError(response);

  const data = await response.json();
  if (data?.error) {
    throw new Error(data.error);
  }

  return {
    title: data.title ?? trimmedTitle,
    totalItems: Number(data.totalItems ?? 0),
    totalCheckouts: Number(data.totalCheckouts ?? 0),
    checkoutHistory: Array.isArray(data.checkoutHistory) ? data.checkoutHistory : [],
    items: Array.isArray(data.items)
      ? data.items.map((item: any) => mapItemFieldsWithDateFormatting(item))
      : undefined,
    criteria: data.criteria,
  };
};

export interface AuthorCheckoutHistoryParams {
  author: string;
  title?: string;
  libraryCode?: string;
  collectionCode?: string;
  detailed?: boolean;
}

export interface AuthorCheckoutHistoryResponse {
  author: string;
  totalItems: number;
  totalCheckouts: number;
  checkoutHistory: MonthlyCount[];
  items?: Book[];
  criteria?: {
    title: string | null;
    author: string | null;
    libraryCode: string | null;
    collectionCode: string | null;
    detailed: boolean;
  };
}

/**
 * Fetches aggregated monthly checkout history for an author across all titles/copies
 * using GET /checkout-history-by-title with author filter.
 */
export const fetchCheckoutHistoryByAuthor = async (
  serverlessUrl: string,
  params: AuthorCheckoutHistoryParams,
): Promise<AuthorCheckoutHistoryResponse> => {
  const trimmedAuthor = params.author?.trim();
  if (!trimmedAuthor) {
    throw new Error('Missing required author parameter');
  }

  // The endpoint requires `title` or `author` (or matches title when title is passed).
  // If title is passed, use it; if omitted, pass title=% or author query.
  const titleParam = params.title?.trim() || '%';
  let url = `${serverlessUrl}/checkout-history-by-title?title=${encodeURIComponent(titleParam)}&author=${encodeURIComponent(trimmedAuthor)}&`;

  if (params.libraryCode?.trim()) {
    const libCode = buildLibraryCodeParam(params.libraryCode);
    if (libCode) url += `libraryCode=${libCode}&`;
  }
  if (params.collectionCode?.trim()) {
    const colCode = buildCollectionCodeParam(params.collectionCode);
    if (colCode) url += `collectionCode=${colCode}&`;
  }
  if (params.detailed) {
    url += `detailed=true&`;
  }

  url = url.replace(/[&?]$/, '');
  console.log('[fetchCheckoutHistoryByAuthor] URL:', url);

  const response = await fetch(url);
  await handleApiError(response);

  const data = await response.json();
  if (data?.error) {
    throw new Error(data.error);
  }

  return {
    author: trimmedAuthor,
    totalItems: Number(data.totalItems ?? 0),
    totalCheckouts: Number(data.totalCheckouts ?? 0),
    checkoutHistory: Array.isArray(data.checkoutHistory) ? data.checkoutHistory : [],
    items: Array.isArray(data.items)
      ? data.items.map((item: any) => mapItemFieldsWithDateFormatting(item))
      : undefined,
    criteria: data.criteria,
  };
};

export interface BatchCheckoutHistoryOptions {
  libraryCode?: string;
  collectionCode?: string;
  detailed?: boolean;
}

export interface TargetCheckoutHistoryResult {
  title?: string;
  author?: string;
  totalItems: number;
  totalCheckouts: number;
  checkoutHistory: MonthlyCount[];
  items?: Book[];
}

const CHECKOUT_HISTORY_BATCH_SIZE = 200;

/**
 * Fetches aggregated monthly checkout history for multiple titles in a batch
 * using POST /checkout-history-by-title with JSON body `{ titles: [...] }`.
 * Returns a map from normalized (lowercase) title to checkout history result.
 */
export const fetchCheckoutHistoryByTitlesBatch = async (
  serverlessUrl: string,
  titles: string[],
  options: BatchCheckoutHistoryOptions = {},
): Promise<Map<string, TargetCheckoutHistoryResult>> => {
  const normalizedTitles = Array.from(
    new Set(
      titles
        .map((t) => t?.trim())
        .filter((t): t is string => Boolean(t)),
    ),
  );

  const resultMap = new Map<string, TargetCheckoutHistoryResult>();
  if (normalizedTitles.length === 0) return resultMap;

  const chunks = chunkArray(normalizedTitles, CHECKOUT_HISTORY_BATCH_SIZE);

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const payload: Record<string, any> = {
      titles: chunk,
      detailed: options.detailed ?? true,
    };

    if (options.libraryCode?.trim()) {
      payload.libraryCode = options.libraryCode.trim();
    }
    if (options.collectionCode?.trim()) {
      payload.collectionCode = options.collectionCode.trim();
    }

    console.log(
      `[fetchCheckoutHistoryByTitlesBatch] Batch ${i + 1}/${chunks.length} (${chunk.length} titles)`
    );

    const response = await fetch(`${serverlessUrl}/checkout-history-by-title`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    await handleApiError(response);
    const data = await response.json();
    if (data?.error) {
      throw new Error(data.error);
    }

    if (Array.isArray(data.results)) {
      for (const res of data.results) {
        const key = String(res.title || '').trim().toLowerCase();
        if (key) {
          resultMap.set(key, {
            title: res.title,
            author: res.author,
            totalItems: res.totalItems ?? 0,
            totalCheckouts: res.totalCheckouts ?? 0,
            checkoutHistory: Array.isArray(res.checkoutHistory) ? res.checkoutHistory : [],
            items: Array.isArray(res.items)
              ? res.items.map((item: any) => mapItemFieldsWithDateFormatting(item))
              : undefined,
          });
        }
      }
    } else if (data.title) {
      // Single-item fallback response shape
      const key = String(data.title).trim().toLowerCase();
      resultMap.set(key, {
        title: data.title,
        author: data.author,
        totalItems: data.totalItems ?? 0,
        totalCheckouts: data.totalCheckouts ?? 0,
        checkoutHistory: Array.isArray(data.checkoutHistory) ? data.checkoutHistory : [],
        items: Array.isArray(data.items)
          ? data.items.map((item: any) => mapItemFieldsWithDateFormatting(item))
          : undefined,
      });
    }
  }

  return resultMap;
};

/**
 * Fetches aggregated monthly checkout history for multiple authors in a batch
 * using POST /checkout-history-by-title with JSON body `{ authors: [...], mode: "author" }`.
 * Returns a map from normalized (lowercase) author to checkout history result.
 */
export const fetchCheckoutHistoryByAuthorsBatch = async (
  serverlessUrl: string,
  authors: string[],
  options: BatchCheckoutHistoryOptions = {},
): Promise<Map<string, TargetCheckoutHistoryResult>> => {
  const normalizedAuthors = Array.from(
    new Set(
      authors
        .map((a) => a?.trim())
        .filter((a): a is string => Boolean(a)),
    ),
  );

  const resultMap = new Map<string, TargetCheckoutHistoryResult>();
  if (normalizedAuthors.length === 0) return resultMap;

  const chunks = chunkArray(normalizedAuthors, CHECKOUT_HISTORY_BATCH_SIZE);

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const payload: Record<string, any> = {
      authors: chunk,
      mode: 'author',
      detailed: options.detailed ?? true,
    };

    if (options.libraryCode?.trim()) {
      payload.libraryCode = options.libraryCode.trim();
    }
    if (options.collectionCode?.trim()) {
      payload.collectionCode = options.collectionCode.trim();
    }

    console.log(
      `[fetchCheckoutHistoryByAuthorsBatch] Batch ${i + 1}/${chunks.length} (${chunk.length} authors)`
    );

    const response = await fetch(`${serverlessUrl}/checkout-history-by-title`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    await handleApiError(response);
    const data = await response.json();
    if (data?.error) {
      throw new Error(data.error);
    }

    if (Array.isArray(data.results)) {
      for (const res of data.results) {
        const key = String(res.author || '').trim().toLowerCase();
        if (key) {
          resultMap.set(key, {
            title: res.title,
            author: res.author,
            totalItems: res.totalItems ?? 0,
            totalCheckouts: res.totalCheckouts ?? 0,
            checkoutHistory: Array.isArray(res.checkoutHistory) ? res.checkoutHistory : [],
            items: Array.isArray(res.items)
              ? res.items.map((item: any) => mapItemFieldsWithDateFormatting(item))
              : undefined,
          });
        }
      }
    } else if (data.author) {
      // Single-item fallback response shape
      const key = String(data.author).trim().toLowerCase();
      resultMap.set(key, {
        title: data.title,
        author: data.author,
        totalItems: data.totalItems ?? 0,
        totalCheckouts: data.totalCheckouts ?? 0,
        checkoutHistory: Array.isArray(data.checkoutHistory) ? data.checkoutHistory : [],
        items: Array.isArray(data.items)
          ? data.items.map((item: any) => mapItemFieldsWithDateFormatting(item))
          : undefined,
      });
    }
  }

  return resultMap;
};
