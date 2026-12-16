import { SavedCultivation } from '../types/types';
import { handleApiError } from './utils';

const CULTIVATIONS_ENDPOINT = 'cultivations';

// ---------------------------------------------------------------------------
// Response interfaces
// ---------------------------------------------------------------------------

export interface CultivationRecord {
  cultivation_id: string;
  garden_id: string;
  name: string;
  mode: 'weeding' | 'find' | 'transfer';
  library_code: string | null;
  collection_code: string | null;
  bisac_code: string | null;
  author: string | null;
  title: string | null;
  subject: string | null;
  filter_params: string | null; // JSON string
  created_date: string | null;
  edited_date: string | null;
  deleted: boolean;
}

export interface CultivationWriteResponse {
  success: boolean;
  message: string;
  operation?: 'insert' | 'update';
  data?: CultivationRecord;
  error?: string;
}

export interface CultivationBatchWriteResponse {
  success: boolean;
  uploaded: number;
  failed: number;
  errors: string[];
}

// ---------------------------------------------------------------------------
// Mapping helpers
// ---------------------------------------------------------------------------

/** The first weeding filter, in the format used before filters could be combined. */
const buildSingleFilterParams = (c: SavedCultivation): object => {
  switch (c.filterType) {
    case 'grubby':
      return { filterType: c.filterType, threshold: c.threshold, maxThreshold: c.maxThreshold };
    case 'dead':
      return { filterType: c.filterType, inactiveMonths: c.inactiveMonths, maxWeedingInactiveMonths: c.maxWeedingInactiveMonths };
    case 'tooold':
      return {
        filterType: c.filterType,
        weedingCreatedMonths: c.weedingCreatedMonths ?? c.yearsOld,
        maxWeedingCreatedMonths: c.maxWeedingCreatedMonths ?? c.maxYearsOld,
      };
    case 'doa':
      return {
        filterType: c.filterType,
        weedingCreatedMonths: c.weedingCreatedMonths ?? c.createdYears,
        maxWeedingCreatedMonths: c.maxWeedingCreatedMonths ?? c.maxWeedingCreatedYears,
      };
    default:
      return { filterType: c.filterType };
  }
};

/**
 * Extracts mode-specific filter params from a SavedCultivation into a JSON-serialisable object.
 */
const buildFilterParams = (c: SavedCultivation): object => {
  if (c.mode === 'weeding') {
    return {
      ...buildSingleFilterParams(c),
      ...(c.weedingFilters && { weedingFilters: c.weedingFilters }),
      ...(c.weedingMatch && { weedingMatch: c.weedingMatch }),
      ...(c.statusType && { statusType: c.statusType }),
    };
  }
  if (c.mode === 'find') {
    return {
      statusType: c.statusType,
      inactiveWeeks: c.inactiveWeeks,
      maxInactiveWeeks: c.maxInactiveWeeks,
    };
  }
  if (c.mode === 'transfer') {
    return {
      minCharges: c.minCharges,
      maxCharges: c.maxCharges,
      createdMonths: c.createdMonths,
      maxCreatedMonths: c.maxCreatedMonths,
      inactiveMonths: c.inactiveMonths,
      maxInactiveMonths: c.maxInactiveMonths,
      ...(c.transferStatusEnabled && { transferStatusEnabled: true, statusType: c.statusType }),
    };
  }
  return {};
};

/**
 * Maps a SavedCultivation to the database record format expected by the POST endpoint.
 */
export const mapSavedCultivationToRecord = (
  cultivation: SavedCultivation,
  gardenId: string,
): object => ({
  cultivation_id: cultivation.id,
  garden_id: gardenId,
  name: cultivation.name,
  mode: cultivation.mode,
  // Scope fields are not saved with cultivations — pass null so the endpoint
  // schema is satisfied. These columns will be removed from the endpoint later.
  library_code: null,
  collection_code: null,
  bisac_code: null,
  author: null,
  title: null,
  subject: null,
  filter_params: JSON.stringify(buildFilterParams(cultivation)),
  created_date: cultivation.savedAt || new Date().toISOString(),
  edited_date: cultivation.editedAt ?? cultivation.savedAt ?? new Date().toISOString(),
  deleted: cultivation.deleted ?? false,
});

/**
 * Parses a JSON column that may be a JSON string or already an array/string.
 */
const parseJsonColumn = (value: string | null): string | string[] => {
  if (!value) return [];
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

/**
 * Maps a database CultivationRecord back to the local SavedCultivation format.
 */
export const mapDatabaseCultivationToSavedCultivation = (
  record: CultivationRecord,
): SavedCultivation => {
  let filterParams: Record<string, any> = {};
  if (record.filter_params) {
    try {
      filterParams = JSON.parse(record.filter_params);
    } catch {
      filterParams = {};
    }
  }

  return {
    id: record.cultivation_id,
    name: record.name,
    savedAt: record.created_date || new Date().toISOString(),
    editedAt: record.edited_date || undefined,
    mode: record.mode,
    // Scope fields (libraryCode, collectionCode, bisacCode, author, title, subject) are
    // intentionally omitted — they are no longer saved with cultivations and must not
    // be restored when loading one. Old records in the DB may have them but they are ignored.
    // Weeding params
    filterType: filterParams.filterType,
    threshold: filterParams.threshold,
    maxThreshold: filterParams.maxThreshold,
    inactiveMonths: filterParams.inactiveMonths,
    maxWeedingInactiveMonths: filterParams.maxWeedingInactiveMonths,
    weedingCreatedMonths: filterParams.weedingCreatedMonths,
    maxWeedingCreatedMonths: filterParams.maxWeedingCreatedMonths,
    yearsOld: filterParams.yearsOld,         // backward-compat with old saves
    maxYearsOld: filterParams.maxYearsOld,   // backward-compat with old saves
    createdYears: filterParams.createdYears, // backward-compat with old saves
    maxWeedingCreatedYears: filterParams.maxWeedingCreatedYears, // backward-compat with old saves
    weedingFilters: filterParams.weedingFilters,
    weedingMatch: filterParams.weedingMatch,
    // Item statuses (any mode)
    statusType: filterParams.statusType,
    // Find params
    inactiveWeeks: filterParams.inactiveWeeks,
    maxInactiveWeeks: filterParams.maxInactiveWeeks,
    // Transfer params
    minCharges: filterParams.minCharges,
    maxCharges: filterParams.maxCharges,
    createdMonths: filterParams.createdMonths,
    maxCreatedMonths: filterParams.maxCreatedMonths,
    maxCreatedYears: filterParams.maxCreatedYears, // backward-compat with old saves
    //inactiveMonths: filterParams.inactiveMonths,
    maxInactiveMonths: filterParams.maxInactiveMonths,
    transferStatusEnabled: filterParams.transferStatusEnabled,
    // Sync deleted flag so server-side soft-deletes propagate locally
    deleted: record.deleted || undefined,
  };
};

// ---------------------------------------------------------------------------
// API functions
// ---------------------------------------------------------------------------

/**
 * Fetches all cultivations for a given garden from the database.
 * @param serverlessUrl - The serverless URL from settings context
 * @param gardenId - The garden ID to fetch cultivations for
 * @returns Array of CultivationRecord rows
 */
export const fetchCultivationsFromDatabase = async (
  serverlessUrl: string,
  gardenId: string,
  includeDeleted = false,
  since?: string,
): Promise<CultivationRecord[]> => {
  const params = new URLSearchParams({ garden: gardenId });
  if (includeDeleted) params.set('includeDeleted', 'true');
  if (since) params.set('since', since);
  const url = `${serverlessUrl}/${CULTIVATIONS_ENDPOINT}?${params.toString()}`;

  console.log(`[CultivationData API] Fetching cultivations for garden: ${gardenId} (includeDeleted: ${includeDeleted})`);
  console.log(`[CultivationData API] Target URL: ${url}`);

  const response = await fetch(url, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  });

  await handleApiError(response);

  const data: CultivationRecord[] = await response.json();
  console.log(`[CultivationData API] Fetched ${data.length} cultivation(s)`);
  return data;
};

/**
 * Fetches the total count of cultivations for a garden.
 * @param serverlessUrl - The serverless URL from settings context
 * @param gardenId - The garden ID to count cultivations for
 * @returns Total count
 */
export const fetchCultivationCountFromDatabase = async (
  serverlessUrl: string,
  gardenId: string,
): Promise<number> => {
  const url = `${serverlessUrl}/${CULTIVATIONS_ENDPOINT}/count?garden=${encodeURIComponent(gardenId)}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  });

  await handleApiError(response);

  const data: { total: number } = await response.json();
  return data.total;
};

/**
 * Upserts a single cultivation to the database.
 * @param serverlessUrl - The serverless URL from settings context
 * @param cultivation - The SavedCultivation to upsert
 * @param gardenId - The garden ID to associate the cultivation with
 * @returns The write response
 */
export const upsertCultivationToDatabase = async (
  serverlessUrl: string,
  cultivation: SavedCultivation,
  gardenId: string,
): Promise<CultivationWriteResponse> => {
  const url = `${serverlessUrl}/${CULTIVATIONS_ENDPOINT}`;
  const payload = mapSavedCultivationToRecord(cultivation, gardenId);

  console.log(`[CultivationData API] Upserting cultivation: ${cultivation.name} (${cultivation.id})`);

  console.log(`URL:`, url);

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  await handleApiError(response);

  return response.json();
};

/**
 * Uploads all provided cultivations to the database in individual upserts.
 * Returns a summary of how many succeeded or failed.
 * @param serverlessUrl - The serverless URL from settings context
 * @param cultivations - Array of SavedCultivation objects to upload
 * @param gardenId - The garden ID to associate all cultivations with
 * @returns Batch write response with success/failure counts
 */
export const upsertCultivationsBatchToDatabase = async (
  serverlessUrl: string,
  cultivations: SavedCultivation[],
  gardenId: string,
): Promise<CultivationBatchWriteResponse> => {
  console.log(
    `[CultivationData API] Uploading ${cultivations.length} cultivation(s) for garden: ${gardenId}`,
  );

  const result: CultivationBatchWriteResponse = {
    success: false,
    uploaded: 0,
    failed: 0,
    errors: [],
  };

  for (const cultivation of cultivations) {
    try {
      await upsertCultivationToDatabase(serverlessUrl, cultivation, gardenId);
      result.uploaded++;
    } catch (err: any) {
      result.failed++;
      result.errors.push(
        `${cultivation.name}: ${err?.message ?? 'Unknown error'}`,
      );
      console.warn(
        `[CultivationData API] Failed to upload cultivation "${cultivation.name}":`,
        err,
      );
    }
  }

  result.success = result.failed === 0;
  console.log(
    `[CultivationData API] Batch upload complete — uploaded: ${result.uploaded}, failed: ${result.failed}`,
  );
  return result;
};

/**
 * Soft-deletes a cultivation record in the database.
 * @param serverlessUrl - The serverless URL from settings context
 * @param cultivationId - The ID of the cultivation to delete
 * @returns The write response
 */
export const softDeleteCultivationFromDatabase = async (
  serverlessUrl: string,
  cultivationId: string,
): Promise<CultivationWriteResponse> => {
  const url = `${serverlessUrl}/${CULTIVATIONS_ENDPOINT}/${encodeURIComponent(cultivationId)}`;

  console.log(`[CultivationData API] Soft-deleting cultivation: ${cultivationId}`);

  const response = await fetch(url, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
  });

  await handleApiError(response);

  return response.json();
};
