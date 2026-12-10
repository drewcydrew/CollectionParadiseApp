import { Garden } from "../types/types";
import { getAuthHeaders, hasAuthToken } from "./httpClient";

/**
 * Statistics returned from merging local and remote gardens
 */
export interface GardenMergeStats {
  localWins: number;
  remoteWins: number;
  conflicts: number;
  added: number;
  removed: number;
}

/**
 * Result of merging local and remote garden arrays
 */
export interface GardenMergeResult {
  gardens: Garden[];
  stats: GardenMergeStats;
}

/**
 * Garden record from database (backend format)
 */
export interface GardenRecord {
  garden_id: string;
  name: string;
  /** Privacy flag from backend: true = private, false = public/shared. */
  private?: boolean | null;
  created_date: string;
  edited_date: string;
  deleted?: boolean;
  /** Number of crops in this garden. The API returns this as a string. */
  crop_count?: number | string | null;
  /** userId of the creator — from the created_by column added in latest schema migration. */
  created_by?: string | null;
  /** Human-readable display name of the creator. */
  created_by_display_name?: string | null;
}

export interface GardenSyncPlanRow {
  garden_id: string;
  last_changed: string | null;
  deleted: boolean | null;
}

export interface GardenSyncPlanResponse {
  success: boolean;
  total: number;
  server_time: string;
  data: GardenSyncPlanRow[];
}

/**
 * Response from garden write operations (insert/update/delete)
 */
export interface GardenWriteResponse {
  success: boolean;
  message: string;
  operation?: "insert" | "update" | "delete";
  inserted?: number;
  updated?: number;
  data?: GardenRecord;
  error?: string;
}

/**
 * Response from garden sync operations
 */
export interface GardenSyncResponse {
  success: boolean;
  message: string;
  uploaded: number;
  skipped: number;
  conflicts: number;
  conflict_details?: Array<{
    garden_id: string;
    server_edited: string;
    client_edited: string;
    resolution: "kept_server" | "kept_client";
  }>;
}

export class GardenApiError extends Error {
  status: number;
  code: "conflict" | "forbidden" | "unauthorized" | "not-found" | "http";

  constructor(
    message: string,
    status: number,
    code: GardenApiError["code"] = "http",
  ) {
    super(message);
    this.name = "GardenApiError";
    this.status = status;
    this.code = code;
  }
}

const mapStatusToGardenErrorCode = (
  status: number,
): GardenApiError["code"] => {
  if (status === 409) return "conflict";
  if (status === 403) return "forbidden";
  if (status === 401) return "unauthorized";
  if (status === 404) return "not-found";
  return "http";
};

const parseErrorPayload = async (response: Response): Promise<string> => {
  try {
    const payload = await response.json();
    if (typeof payload?.error === "string" && payload.error.trim().length > 0) {
      return payload.error;
    }
    if (
      typeof payload?.message === "string" &&
      payload.message.trim().length > 0
    ) {
      return payload.message;
    }
  } catch {
    // Fall back to plain text below.
  }

  try {
    const rawText = await response.text();
    if (rawText.trim().length > 0) {
      return rawText;
    }
  } catch {
    // Fall back to status text below.
  }

  return `HTTP ${response.status}: ${response.statusText}`;
};

const throwGardenApiError = async (response: Response): Promise<never> => {
  const message = await parseErrorPayload(response);
  throw new GardenApiError(
    message,
    response.status,
    mapStatusToGardenErrorCode(response.status),
  );
};

/**
 * Fetches all gardens from the backend database
 * @param {string} serverlessUrl - The serverless URL from settings context
 * @param {boolean} includeDeleted - Whether to include soft-deleted gardens (for sync)
 * @returns {Promise<GardenRecord[]>} A promise that resolves to an array of garden records
 * @throws Will throw an error if the request fails
 */
export const fetchGardensFromDatabase = async (
  serverlessUrl: string,
  includeDeleted: boolean = false,
  userId?: string,
): Promise<GardenRecord[]> => {
  const params = new URLSearchParams();
  if (includeDeleted) params.append('includeDeleted', 'true');
  if (userId) params.append('user', userId);
  const queryString = params.toString();
  const url = `${serverlessUrl}/gardens${queryString ? `?${queryString}` : ''}`;

  console.log("[Gardens API] Fetching gardens from database:", url);

  try {
    const response = await fetch(url);
    
    if (!response.ok) {
      await throwGardenApiError(response);
    }

    const data = await response.json();

    if (data && data.error) {
      throw new Error(data.error);
    }

    const gardenCount = Array.isArray(data) ? data.length : 0;
    console.log(`[Gardens API] Successfully fetched ${gardenCount} gardens from database`);

    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error('[Gardens API] Error fetching gardens from database:', error);
    throw error;
  }
};

/**
 * Fetches lightweight garden sync planning data from backend
 * Returns minimal fields (garden_id, last_changed, deleted) for change detection
 */
export const fetchGardensSyncPlan = async (
  serverlessUrl: string,
  includeDeleted: boolean = true,
  sinceTimestamp?: string,
): Promise<GardenSyncPlanResponse> => {
  const queryParams = new URLSearchParams();
  queryParams.append("includeDeleted", includeDeleted ? "true" : "false");
  if (sinceTimestamp) {
    queryParams.append("since", sinceTimestamp);
  }

  const queryString = queryParams.toString();
  const url = `${serverlessUrl}/gardens/sync-plan${queryString ? `?${queryString}` : ""}`;

  console.log("[Gardens API] Fetching gardens sync plan:", url);

  try {
    const response = await fetch(url);

    if (!response.ok) {
      await throwGardenApiError(response);
    }

    const data = await response.json();

    if (data && data.error) {
      throw new Error(data.error);
    }

    const rows = Array.isArray(data?.data) ? data.data : [];
    console.log(`[Gardens API] Successfully fetched sync plan for ${rows.length} gardens`);

    return {
      success: data?.success === true,
      total: data?.total || rows.length,
      server_time: data?.server_time || new Date().toISOString(),
      data: rows,
    };
  } catch (error) {
    console.error('[Gardens API] Error fetching gardens sync plan:', error);
    throw error;
  }
};

/**
 * Inserts or updates a garden record in the database
 * @param {string} serverlessUrl - The serverless URL from settings context
 * @param {string} gardenId - The garden ID
 * @param {string} [name] - The garden name
 * @param {string} [createdDate] - ISO timestamp of creation
 * @param {string} [editedDate] - ISO timestamp of last edit
 * @param {boolean} [deleted] - Whether the garden is deleted (tombstone)
 * @param {string} [createdByFirebaseId] - Garden owner identity for ownership metadata.
 * @param {string} [actorUserId] - Signed-in Firebase UID used for auth checks on write.
 * @returns {Promise<GardenWriteResponse>} A promise that resolves to the upsert response
 * @throws Will throw an error if the request fails
 */
export const upsertGardenToDatabase = async (
  serverlessUrl: string,
  gardenId: string,
  name?: string,
  createdDate?: string,
  editedDate?: string,
  deleted?: boolean,
  createdByFirebaseId?: string,
  actorUserId?: string,
): Promise<GardenWriteResponse> => {
  const normalizedActor = String(actorUserId || "").trim();
  const queryParams = new URLSearchParams();
  if (normalizedActor) {
    queryParams.set("user", normalizedActor);
  }
  const qs = queryParams.toString();
  const url = `${serverlessUrl}/gardens${qs ? `?${qs}` : ""}`;
  const payload: Record<string, unknown> = {
    garden_id: gardenId,
    name: name || null,
    created_date: createdDate || new Date().toISOString(),
    edited_date: editedDate || new Date().toISOString(),
    deleted: deleted || false,
  };
  const normalizedOwner = String(createdByFirebaseId || "").trim();
  if (normalizedOwner) {
    payload.created_by_firebase_id = normalizedOwner;
  }

  console.log("[Gardens API] Upserting garden:");
  console.log(JSON.stringify(payload, null, 2));

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
      body: JSON.stringify(payload),
    });

    console.log("[Gardens API] Response status:", response.status);

    if (!response.ok) {
      await throwGardenApiError(response);
    }

    const result = await response.json();
    console.log("[Gardens API] Upsert successful:", result);

    return result as GardenWriteResponse;
  } catch (error) {
    console.error('[Gardens API] Error upserting garden:', error);
    throw error;
  }
};

/**
 * Deletes a garden from the database
 * Note: This does not use tombstone functionality - the garden is permanently removed
 * and may be revived if another user syncs it
 * @param {string} serverlessUrl - The serverless URL from settings context
 * @param {string} gardenId - The garden ID to delete
 * @returns {Promise<GardenWriteResponse>} A promise that resolves to the delete response
 * @throws Will throw an error if the request fails
 */
export const deleteGardenFromDatabase = async (
  serverlessUrl: string,
  gardenId: string,
): Promise<GardenWriteResponse> => {
  const url = `${serverlessUrl}/gardens/${encodeURIComponent(gardenId)}`;

  console.log("[Gardens API] Deleting garden:", gardenId);

  try {
    const response = await fetch(url, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
    });

    if (!response.ok) {
      await throwGardenApiError(response);
    }

    const result = await response.json();
    console.log("[Gardens API] Delete successful:", result);

    return result as GardenWriteResponse;
  } catch (error) {
    console.error('[Gardens API] Error deleting garden:', error);
    throw error;
  }
};

/**
 * Compare garden dates to determine precedence
 * Returns which version is newer: local, remote, or they're equal
 * 
 * @param {Garden} localGarden - Local garden from app state
 * @param {GardenRecord} remoteGarden - Remote garden from database
 * @returns {'local-newer' | 'remote-newer' | 'equal'}
 */
export const compareGardenDates = (
  localGarden: Garden,
  remoteGarden: GardenRecord
): 'local-newer' | 'remote-newer' | 'equal' => {
  const localDate = localGarden.lastEditedDate || localGarden.lastModified || localGarden.createdDate || '';
  const remoteDate = remoteGarden.edited_date || remoteGarden.created_date || '';

  if (!localDate && !remoteDate) return 'equal';
  if (!localDate) return 'remote-newer';
  if (!remoteDate) return 'local-newer';

  const localTime = new Date(localDate).getTime();
  const remoteTime = new Date(remoteDate).getTime();

  if (localTime > remoteTime) return 'local-newer';
  if (remoteTime > localTime) return 'remote-newer';
  return 'equal';
};

/**
 * Map database garden record to Garden type
 * 
 * @param {GardenRecord} dbGarden - Garden from database
 * @returns {Garden} Garden in app format
 */
export const mapDatabaseGardenToGardenType = (dbGarden: GardenRecord): Garden => {
  return {
    id: dbGarden.garden_id,
    name: dbGarden.name || dbGarden.garden_id,
    visibility: dbGarden.private === true ? "private" : "shared",
    createdDate: dbGarden.created_date,
    lastModified: dbGarden.edited_date,
    lastEditedDate: dbGarden.edited_date,
    lastSyncedToDatabase: new Date().toISOString(),
    storageType: "database",
    source: "database",
    isDirty: false,
    cropCount: Number(dbGarden.crop_count ?? 0),
    ownedBy: dbGarden.created_by ?? undefined,
    createdBy: dbGarden.created_by ?? undefined,
    createdByName: dbGarden.created_by_display_name ?? undefined,
  };
};

/**
 * Merge local and remote gardens by last edited timestamp
 * Uses strategic merge - newer version wins for conflicts
 * 
 * Similar to mergeBooksByLastEdited but for gardens
 * 
 * @param {Garden[]} localGardens - Gardens from local state
 * @param {GardenRecord[]} remoteGardens - Gardens from database
 * @returns {GardenMergeResult} Merged gardens with statistics
 */
export const mergeGardensByLastEdited = (
  localGardens: Garden[],
  remoteGardens: GardenRecord[]
): GardenMergeResult => {
  console.log('[Gardens API] Merging gardens...');
  console.log(`Local gardens: ${localGardens.length}, Remote gardens: ${remoteGardens.length}`);

  const stats: GardenMergeStats = {
    localWins: 0,
    remoteWins: 0,
    conflicts: 0,
    added: 0,
    removed: 0,
  };

  // Index gardens by ID
  const localMap = new Map<string, Garden>();
  const remoteMap = new Map<string, GardenRecord>();

  localGardens.forEach(garden => {
    localMap.set(garden.id, garden);
  });

  remoteGardens.forEach(garden => {
    remoteMap.set(garden.garden_id, garden);
  });

  const mergedGardens: Garden[] = [];

  // Process all local gardens
  for (const [gardenId, localGarden] of localMap.entries()) {
    const remoteGarden = remoteMap.get(gardenId);

    if (!remoteGarden) {
      // Garden only exists locally - keep it (needs upload)
      mergedGardens.push({
        ...localGarden,
        source: "local",
      });
      console.log(`[Gardens API] Garden "${localGarden.name}" exists only locally`);
    } else {
      // Garden exists in both - compare timestamps
      const comparison = compareGardenDates(localGarden, remoteGarden);

      if (comparison === 'local-newer') {
        // Local is newer - keep local (will upload later)
        stats.localWins++;
        stats.conflicts++;
        mergedGardens.push({
          ...localGarden,
          source: "both",
        });
        console.log(`[Gardens API] Local version of "${localGarden.name}" is newer`);
      } else if (comparison === 'remote-newer') {
        // Remote is newer - use remote data
        stats.remoteWins++;
        stats.conflicts++;
        const mappedGarden = mapDatabaseGardenToGardenType(remoteGarden);
        mergedGardens.push({
          ...mappedGarden,
          source: "both",
          // Preserve local-only fields if they exist
          isProtected: localGarden.isProtected,
        });
        console.log(`[Gardens API] Remote version of "${remoteGarden.name}" is newer`);
      } else {
        // Equal or no timestamps - keep local but mark as synced
        mergedGardens.push({
          ...localGarden,
          source: "both",
          lastSyncedToDatabase: new Date().toISOString(),
        });
        console.log(`[Gardens API] Garden "${localGarden.name}" is in sync`);
      }

      // Mark this remote garden as processed
      remoteMap.delete(gardenId);
    }
  }

  // Process remaining remote gardens (not in local)
  for (const [gardenId, remoteGarden] of remoteMap.entries()) {
    // Check if garden is deleted on remote
    if (remoteGarden.deleted) {
      stats.removed++;
      console.log(`[Gardens API] Garden "${remoteGarden.name}" is deleted on remote - skipping`);
      continue;
    }

    // Garden only exists remotely - add it
    stats.added++;
    const mappedGarden = mapDatabaseGardenToGardenType(remoteGarden);
    mergedGardens.push(mappedGarden);
    console.log(`[Gardens API] Adding garden "${remoteGarden.name}" from remote`);
  }

  console.log('[Gardens API] Merge complete:', stats);

  return {
    gardens: mergedGardens,
    stats,
  };
};

/**
 * Upload dirty gardens to database (delta sync)
 * Only uploads gardens where isDirty === true or source === 'local'
 * 
 * @param {string} serverlessUrl - The serverless URL
 * @param {Garden[]} gardens - All gardens (will filter for dirty ones)
 * @returns {Promise<GardenSyncResponse>} Upload result with conflict details
 */
export const uploadDirtyGardensToDatabase = async (
  serverlessUrl: string,
  gardens: Garden[],
  userId?: string,
): Promise<GardenSyncResponse> => {
  console.log('[Gardens API] Starting delta upload for gardens...');

  const dirtyGardens = gardens.filter(g => g.isDirty === true || g.source === 'local');
  console.log(`[Gardens API] Found ${dirtyGardens.length} dirty gardens to upload`);

  if (dirtyGardens.length === 0) {
    return {
      success: true,
      message: 'No gardens need uploading',
      uploaded: 0,
      skipped: 0,
      conflicts: 0,
    };
  }

  // Fetch current remote state for comparison
  const remoteGardens = await fetchGardensFromDatabase(serverlessUrl, false, userId);
  const remoteMap = new Map<string, GardenRecord>();
  remoteGardens.forEach(g => remoteMap.set(g.garden_id, g));

  let uploaded = 0;
  let skipped = 0;
  let conflicts = 0;
  const conflictDetails: Array<{
    garden_id: string;
    server_edited: string;
    client_edited: string;
    resolution: "kept_server" | "kept_client";
  }> = [];

  for (const garden of dirtyGardens) {
    const remoteGarden = remoteMap.get(garden.id);

    if (remoteGarden) {
      // Garden exists remotely - check if we should upload
      const comparison = compareGardenDates(garden, remoteGarden);

      if (comparison === 'remote-newer') {
        // Server has newer data - skip upload
        skipped++;
        conflicts++;
        conflictDetails.push({
          garden_id: garden.id,
          server_edited: remoteGarden.edited_date,
          client_edited: garden.lastEditedDate || garden.lastModified || '',
          resolution: 'kept_server',
        });
        console.log(`[Gardens API] Skipping upload for "${garden.name}" - server has newer data`);
        continue;
      }
    }

    // Upload garden
    try {
      await upsertGardenToDatabase(
        serverlessUrl,
        garden.id,
        garden.name,
        garden.createdDate,
        garden.lastEditedDate || garden.lastModified || new Date().toISOString(),
        false, // Don't mark as deleted during regular upload
        garden.ownedBy,
        userId,
      );
      uploaded++;
      console.log(`[Gardens API] Uploaded garden "${garden.name}"`);
    } catch (error) {
      console.error(`[Gardens API] Failed to upload garden "${garden.name}":`, error);
      throw error;
    }
  }

  console.log(`[Gardens API] Upload complete: ${uploaded} uploaded, ${skipped} skipped, ${conflicts} conflicts`);

  return {
    success: true,
    message: `Uploaded ${uploaded} gardens, skipped ${skipped}`,
    uploaded,
    skipped,
    conflicts,
    conflict_details: conflictDetails.length > 0 ? conflictDetails : undefined,
  };
};

/**
 * Fetches a single garden by ID from the backend database.
 * Uses GET /gardens/:garden_id to avoid the LIMIT 50 constraint on the list endpoint.
 *
 * @param {string} serverlessUrl - The serverless URL from settings context
 * @param {string} gardenId - The garden ID to fetch
 * @param {boolean} includeDeleted - Whether to include soft-deleted gardens
 * @returns {Promise<GardenRecord | null>} The garden record, or null if not found
 */
export const fetchGardenById = async (
  serverlessUrl: string,
  gardenId: string,
  includeDeleted: boolean = false,
): Promise<GardenRecord | null> => {
  const queryParam = includeDeleted ? '?includeDeleted=true' : '';
  const url = `${serverlessUrl}/gardens/${encodeURIComponent(gardenId)}${queryParam}`;

  console.log('[Gardens API] Fetching single garden by ID:', url);

  try {
    const response = await fetch(url);

    if (response.status === 404) {
      console.log(`[Gardens API] Garden "${gardenId}" not found on server`);
      return null;
    }

    if (!response.ok) {
      let errorData;
      try {
        errorData = await response.json();
      } catch (e) {
        errorData = { error: await response.text() };
      }
      throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();

    if (data && data.error) {
      throw new Error(data.error);
    }

    // The /:garden_id endpoint returns { success, data: GardenRecord }
    const record: GardenRecord = data?.data ?? data;
    console.log(`[Gardens API] Fetched garden "${gardenId}":`, record?.name);
    return record ?? null;
  } catch (error) {
    console.error('[Gardens API] Error fetching garden by ID:', error);
    throw error;
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// Garden sharing (user_gardens)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A row from the user_gardens join table, as returned by GET /user-gardens
 * or the share creation response from POST /user-gardens.
 */
export interface GardenShareRecord {
  /** Integer primary key of the user_gardens row — used to revoke access. */
  id: number;
  user_id: string;
  user_firebase_id?: string;
  garden_id: string;
  email?: string;
  display_name?: string;
  display_label?: string;
}

/**
 * Fetch all users who have been granted access to a private garden.
 * GET /user-gardens?garden_id=<gardenId>
 */
export const fetchGardenShares = async (
  serverlessUrl: string,
  gardenId: string,
): Promise<GardenShareRecord[]> => {
  const url = `${serverlessUrl}/user-gardens?garden_id=${encodeURIComponent(gardenId)}`;
  console.log('[Gardens API] Fetching garden shares:', url);

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },
    });
    if (!response.ok) {
      await throwGardenApiError(response);
    }
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error('[Gardens API] Error fetching garden shares:', error);
    throw error;
  }
};

/**
 * Grant a user access to a private garden.
 * POST /user-gardens { garden_id, user_id }
 * No authentication headers required.
 */
export const shareGardenWithUser = async (
  serverlessUrl: string,
  gardenId: string,
  userId: string,
): Promise<{ success: boolean; share: GardenShareRecord }> => {
  const url = `${serverlessUrl}/user-gardens`;
  console.log('[Gardens API] Sharing garden with user:', gardenId, userId);

  try {
    const authHeaders = getAuthHeaders();
    console.log('[Gardens API] shareGardenWithUser debug', {
      hasToken: hasAuthToken(),
      authHeader: authHeaders.Authorization ?? null,
      gardenId,
      userId,
    });

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        ...authHeaders,
      },
      body: JSON.stringify({ garden_id: gardenId, user_id: userId }),
    });
    if (!response.ok) {
      await throwGardenApiError(response);
    }
    return await response.json();
  } catch (error) {
    console.error('[Gardens API] Error sharing garden:', error);
    throw error;
  }
};

/**
 * Revoke a user's access to a garden.
 * DELETE /user-gardens/:id
 * @param shareId - The integer PK of the user_gardens row.
 */
export const revokeGardenShare = async (
  serverlessUrl: string,
  shareId: number,
): Promise<{ success: boolean }> => {
  const url = `${serverlessUrl}/user-gardens/${shareId}`;
  console.log('[Gardens API] Revoking garden share:', shareId);

  try {
    const response = await fetch(url, {
      method: 'DELETE',
      headers: {
        ...getAuthHeaders(),
      },
    });
    if (!response.ok) {
      await throwGardenApiError(response);
    }
    return await response.json();
  } catch (error) {
    console.error('[Gardens API] Error revoking garden share:', error);
    throw error;
  }
};
