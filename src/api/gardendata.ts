/**
 * gardendata.ts
 *
 * API client for the /garden-sync/:gardenId endpoint.
 *
 * GET  /:garden_id?since=<ISO>&includeDeleted=true
 *   → Returns the garden record, all its crops, and each crop's books nested inside.
 *
 * POST /:garden_id
 *   → Atomically upserts the garden (optional), multiple crops, and their nested books.
 *
 * This replaces the per-crop multi-round-trip sync pattern (fetchCropsSyncPlan →
 * fetchCropsFromDatabase → N×fetchCropItemsFromDatabase + writeCropToDatabase +
 * writeCropDataDeltaToDatabase) with two single-call operations: one GET and one POST.
 */

import { Book, Crop, CropCultivation, SavedCultivation, ItemCheckoutHistoryPayload, PublicData, TitlePresence } from '../types/types';
import { SocialTileTemplate } from '../SocialTileScreen/utils/textTileUtils';
import { mapBookToCropDataFormat, mapDatabaseCropToCropType } from './cropdata';
import { mapSavedCultivationToRecord } from './cultivationdata';
import { mapSocialTileTemplateToRecord } from './tileTemplateData';

// ─────────────────────────────────────────────────────────────────────────────
// Types — GET response
// ─────────────────────────────────────────────────────────────────────────────

/** A single book as returned/accepted by the garden-sync endpoint (snake_case). */
export interface GardenSyncBook {
  author: string | null;
  title: string | null;
  isbn?: string | null;
  cover_url: string | null;
  notes: string | null;
  status: string | null;
  item_library_code: string | null;
  item_barcode: string | null;
  item_call_number: string | null;
  item_collection: string | null;
  item_type: string | null;
  item_status: string | null;
  catalog_author: string | null;
  catalog_title: string | null;
  item_category1: string | null;
  item_category2: string | null;
  item_category3: string | null;
  item_category4: string | null;
  item_category5: string | null;
  item_created_date: string | null;
  item_last_activity_date: string | null;
  item_legacy_total_charges: number | null;
  item_price: number | null;
  time_frame: number | null;
  average_annual_turnover: number | null;
  last_edited: string | null;
  user_selected: boolean | null;
  user_status: string | null;
  health_reasons: string[] | null;
  title_presence: TitlePresence | null;
  title_checkout_history: ItemCheckoutHistoryPayload | null; // Legacy column name; carries item history
  public_data: PublicData | null;
  deleted: boolean;
}

/** A crop entry including nested books, as returned by the garden-sync GET endpoint. */
export interface GardenSyncCrop {
  crop_id: string;
  name?: string | null;
  type?: string | null;
  image_url?: string | null;
  /** Creator ID for this crop (Firebase UID in current app-side identity model). */
  created_by?: string | null;
  /** Display name of the creator, denormalized for direct UI hydration. */
  created_by_display_name?: string | null;
  tileconfig?: string | Record<string, unknown> | null;
  /** Criteria used to regenerate this crop's books (JSON object or string). */
  cultivation?: CropCultivation | string | null;
  notes?: string | null;
  notifytarget?: string | null;
  created_date?: string | null;
  edited_date?: string | null;
  deleted?: boolean;
  garden_id?: string | null;
  books?: GardenSyncBook[];
}

/** The garden record inside a garden-sync GET response. */
export interface GardenSyncRecord {
  garden_id: string;
  name: string;
  created_date: string;
  edited_date: string;
  deleted: boolean;
  private?: boolean;
  /** userId of the garden creator, from the created_by column. */
  created_by?: string;
  /** Firebase UID of the garden creator during the owner-ID migration. */
  created_by_firebase_id?: string;
  /** Display name of the garden creator from created_by_display_name. */
  created_by_display_name?: string;
}

/** A cultivation record as returned/accepted by the garden-sync endpoint (snake_case). */
export interface GardenSyncCultivation {
  cultivation_id: string;
  garden_id: string;
  name: string | null;
  mode: string | null;
  library_code: string | null;
  collection_code: string | null;
  bisac_code: string | null;
  author: string | null;
  title: string | null;
  subject: string | null;
  filter_params: string | null;
  created_date: string | null;
  edited_date: string | null;
  deleted: boolean;
}

/** A tile template record as returned/accepted by the garden-sync endpoint (snake_case). */
export interface GardenSyncTileTemplate {
  tile_id: string;
  garden_id: string;
  name: string;
  settings: string; // JSON string
  created_date: string | null;
  edited_date: string | null;
  deleted: boolean;
}

/** Full response from GET /garden-sync/:gardenId */
export interface GardenSyncGetResponse {
  success: boolean;
  garden: GardenSyncRecord;
  crops: GardenSyncCrop[];
  crops_count: number;
  cultivations: GardenSyncCultivation[];
  cultivations_count: number;
  tile_templates: GardenSyncTileTemplate[];
  tile_templates_count: number;
  since: string | null;
  server_time: string;
  error?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Types — POST payload and response
// ─────────────────────────────────────────────────────────────────────────────

/** Optional garden metadata to upsert as part of the batch POST. */
export interface GardenSyncGardenPayload {
  garden_id: string;
  name?: string;
  created_date?: string;
  edited_date?: string;
  deleted?: boolean;
  private?: boolean;
  /** userId of the creator. Immutable once set on the server (COALESCE semantics). */
  created_by?: string;
  /** Preferred owner field while Firebase UID remains the app-side identity. */
  created_by_firebase_id?: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** The request body for POST /garden-sync/:gardenId */
export interface GardenSyncPostPayload {
  /** Optional: include to upsert the garden record in the same transaction. */
  garden?: GardenSyncGardenPayload;
  /**
   * Array of crops to upsert.  Each crop may include nested `books`.
   * crop_id is required on every crop.
   */
  crops: GardenSyncCrop[];
  /** Optional array of cultivations to upsert. cultivation_id is required per item. */
  cultivations?: GardenSyncCultivation[];
  /** Optional array of tile templates to upsert. tile_id is required per item. */
  tile_templates?: GardenSyncTileTemplate[];
  /**
   * 'delta' (default) — books NOT in the payload are left untouched on the server.
   * 'full'            — books NOT in the payload are soft-deleted per crop.
   */
  sync_mode?: 'full' | 'delta';
}

/** Per-crop result returned by the POST endpoint. */
export interface GardenSyncCropResult {
  crop_id: string;
  operation: 'insert' | 'update';
  data: any;
}

/** Full response from POST /garden-sync/:gardenId */
export interface GardenSyncPostResponse {
  success: boolean;
  sync_mode: 'full' | 'delta';
  garden?: { operation: string; data: any } | null;
  crops: GardenSyncCropResult[];
  books: {
    inserted: number;
    updated: number;
    deleted: number;
    skipped: number;
  };
  cultivations?: {
    inserted: number;
    updated: number;
    deleted: number;
    skipped: number;
  };
  tile_templates?: {
    inserted: number;
    updated: number;
    deleted: number;
    skipped: number;
  };
  server_time: string;
  error?: string;
  message?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Mapper: Book → GardenSyncBook
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Maps a Book to the nested-book format expected by the garden-sync endpoint.
 *
 * Delegates to `mapBookToCropDataFormat` (same field names / snake_case convention)
 * and drops crop_id, which is implied by the parent crop object in the payload.
 */
export const mapBookToGardenSyncFormat = (book: Book): GardenSyncBook => {
  const { crop_id: _unused, ...rest } = mapBookToCropDataFormat(book, '');
  return rest as GardenSyncBook;
};

// ─────────────────────────────────────────────────────────────────────────────
// Payload builder
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Assembles the POST payload for /garden-sync/:gardenId.
 *
 * @param gardenId          Route parameter — the garden being synced.
 * @param garden            Local Garden object (metadata).  Pass undefined to omit.
 * @param crops             Dirty crops to include.  Full Crop objects; books are
 *                          filtered to dirty-only by `dirtyBooksByCropId`.
 * @param dirtyBooksByCropId  Map from cropId → books that should be uploaded.
 *                            Use all books for 'full' mode, dirty-only for 'delta'.
 * @param syncMode          Default 'delta'.
 * @param cultivations      All local cultivations to include in the payload.  Optional.
 * @param tileTemplates     All local tile templates to include in the payload.  Optional.
 * @param currentUserId     Firebase UID used as a first-sync fallback for crops
 *                          that do not yet have createdBy stamped locally.
 * @param currentUserDisplayName  Display-name fallback used only for first-sync crops
 *                                that do not yet have createdByName stamped locally.
 */
export const buildGardenSyncUploadPayload = (
  gardenId: string,
  garden:
    | {
        name: string;
        createdDate?: string;
        lastEditedDate?: string;
        lastModified?: string;
        visibility?: "private" | "shared";
        ownedBy?: string;
        createdBy?: string;
      }
    | undefined,
  crops: Crop[],
  dirtyBooksByCropId: Map<string, Book[]>,
  syncMode: 'full' | 'delta' = 'delta',
  cultivations?: SavedCultivation[],
  tileTemplates?: SocialTileTemplate[],
  currentUserId?: string,
  currentUserDisplayName?: string,
): GardenSyncPostPayload => {
  const normalizedOwnerId =
    String(garden?.ownedBy || garden?.createdBy || '').trim() || undefined;
  const createdByUuid =
    normalizedOwnerId && UUID_REGEX.test(normalizedOwnerId)
      ? normalizedOwnerId
      : undefined;
  const createdByFirebaseId =
    normalizedOwnerId && !UUID_REGEX.test(normalizedOwnerId)
      ? normalizedOwnerId
      : undefined;

  const gardenPayload: GardenSyncGardenPayload | undefined = garden
    ? {
        garden_id: gardenId,
        name: garden.name,
        created_date: garden.createdDate,
        edited_date:
          garden.lastEditedDate ||
          garden.lastModified ||
          new Date().toISOString(),
        deleted: false,
        private: garden.visibility === "private",
        created_by: createdByUuid,
        created_by_firebase_id: createdByFirebaseId,
      }
    : undefined;

  const cropPayloads: GardenSyncCrop[] = crops.map((crop) => {
    const books = dirtyBooksByCropId.get(crop.id) ?? [];
    const normalizedCropCreator = String(crop.createdBy || '').trim();
    const normalizedCropCreatorName = String(crop.createdByName || '').trim();
    const fallbackCropCreator =
      !normalizedCropCreator && (crop.isLocalOnly || !crop.lastSyncedAt)
        ? String(currentUserId || '').trim()
        : '';
    const fallbackCropCreatorName =
      !normalizedCropCreatorName && (crop.isLocalOnly || !crop.lastSyncedAt)
        ? String(currentUserDisplayName || '').trim()
        : '';
    const cropCreatedBy = normalizedCropCreator || fallbackCropCreator || undefined;
    const cropCreatedByDisplayName =
      normalizedCropCreatorName || fallbackCropCreatorName || undefined;

    // Deduplicate barcodes — the database has a unique constraint on (crop_id, item_barcode)
    const deduped: Book[] = [];
    const seen = new Set<string>();
    for (const book of books) {
      const barcode = book.humeLibraryData?.item_barcode;
      if (!barcode || barcode.trim() === '') {
        deduped.push(book);
      } else if (!seen.has(barcode)) {
        seen.add(barcode);
        deduped.push(book);
      }
    }

    return {
      crop_id: crop.id,
      name: crop.name,
      type: crop.type,
      image_url: crop.remoteImageUrl ?? null,
      created_by: cropCreatedBy,
      created_by_display_name: cropCreatedByDisplayName,
      tileconfig: crop.tileTemplate ?? null,
      ...(crop.cultivation ? { cultivation: crop.cultivation } : {}),
      notes: crop.notes ?? null,
      notifytarget: crop.notifiedTarget?.trim() ? crop.notifiedTarget : null,
      created_date: crop.dateCreated,
      edited_date:
        crop.lastEdited || crop.dateCreated || new Date().toISOString(),
      deleted: crop.isDeleted ?? false,
      garden_id: gardenId,
      books: deduped.map(mapBookToGardenSyncFormat),
    };
  });

  const cultivationPayloads: GardenSyncCultivation[] | undefined =
    cultivations && cultivations.length > 0
      ? cultivations.map(
          (c) => mapSavedCultivationToRecord(c, gardenId) as GardenSyncCultivation,
        )
      : undefined;

  const tileTemplatePayloads: GardenSyncTileTemplate[] | undefined =
    tileTemplates && tileTemplates.length > 0
      ? tileTemplates.map(
          (t) => mapSocialTileTemplateToRecord(t, gardenId) as GardenSyncTileTemplate,
        )
      : undefined;

  return {
    garden: gardenPayload,
    crops: cropPayloads,
    cultivations: cultivationPayloads,
    tile_templates: tileTemplatePayloads,
    sync_mode: syncMode,
  };
};

// ─────────────────────────────────────────────────────────────────────────────
// API: GET
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /garden-sync/:gardenId
 *
 * Fetches the garden record, all its crops, and each crop's books in one request.
 * Pass `since` to receive only resources that changed after that ISO timestamp (delta mode).
 *
 * @param serverlessUrl  Base URL of the serverless API (no trailing slash).
 * @param gardenId       The garden to fetch.
 * @param since          Optional ISO timestamp watermark for delta fetching.
 * @param includeDeleted Whether to include soft-deleted records (default true for sync).
 */
export const fetchGardenSync = async (
  serverlessUrl: string,
  gardenId: string,
  since?: string,
  includeDeleted = true,
): Promise<GardenSyncGetResponse> => {
  const params = new URLSearchParams();
  if (since) params.set('since', since);
  if (includeDeleted) params.set('includeDeleted', 'true');
  const qs = params.toString();
  const url = `${serverlessUrl}/garden-sync/${encodeURIComponent(gardenId)}${qs ? `?${qs}` : ''}`;

  console.log(
    `[gardendata] fetchGardenSync GET ${url}${since ? ` (since ${since})` : ' (full)'}`,
  );

  const response = await fetch(url, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => response.statusText);
    throw new Error(
      `fetchGardenSync failed (${response.status}): ${errorText}`,
    );
  }

  const data: GardenSyncGetResponse = await response.json();

  if (!data.success) {
    throw new Error(
      `fetchGardenSync server error: ${data.error ?? 'Unknown error'}`,
    );
  }

  console.log(
    `[gardendata] fetchGardenSync: received ${data.crops_count} crops, server_time=${data.server_time}`,
  );

  return data;
};

// ─────────────────────────────────────────────────────────────────────────────
// API: POST (internal single-request helper)
// ─────────────────────────────────────────────────────────────────────────────

async function _postGardenSync(
  serverlessUrl: string,
  gardenId: string,
  payload: GardenSyncPostPayload,
): Promise<GardenSyncPostResponse> {
  const url = `${serverlessUrl}/garden-sync/${encodeURIComponent(gardenId)}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => response.statusText);
    throw new Error(
      `pushGardenSync failed (${response.status}): ${errorText}`,
    );
  }

  const data: GardenSyncPostResponse = await response.json();

  if (!data.success) {
    throw new Error(
      `pushGardenSync server error: ${data.error ?? data.message ?? 'Unknown error'}`,
    );
  }

  return data;
}

// ─────────────────────────────────────────────────────────────────────────────
// API: POST (with automatic chunking for large payloads)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * POST /garden-sync/:gardenId
 *
 * Atomically upserts the garden (optional), all provided crops, and their nested
 * books.  Uses 'delta' mode by default — books NOT in the payload are left untouched.
 *
 * Automatically chunks the payload into multiple requests when the total book count
 * exceeds the server's 2 000-book limit.  Crops are never split across chunks.
 *
 * @param serverlessUrl  Base URL of the serverless API (no trailing slash).
 * @param gardenId       The garden to sync (route param and payload must agree).
 * @param payload        Built via `buildGardenSyncUploadPayload`.
 */
export const pushGardenSync = async (
  serverlessUrl: string,
  gardenId: string,
  payload: GardenSyncPostPayload,
): Promise<GardenSyncPostResponse> => {
  const MAX_BOOKS_PER_REQUEST = 2000;

  const totalBooks = payload.crops.reduce(
    (sum, c) => sum + (c.books?.length ?? 0),
    0,
  );

  console.log(
    `[gardendata] pushGardenSync: ${payload.crops.length} crops, ${totalBooks} books, mode=${payload.sync_mode ?? 'delta'}`,
  );

  if (totalBooks <= MAX_BOOKS_PER_REQUEST) {
    return _postGardenSync(serverlessUrl, gardenId, payload);
  }

  // Chunk crops so each batch stays under the limit
  console.warn(
    `[gardendata] pushGardenSync: ${totalBooks} books exceeds ${MAX_BOOKS_PER_REQUEST} — chunking into batches`,
  );

  const chunks: GardenSyncCrop[][] = [];
  let currentChunk: GardenSyncCrop[] = [];
  let currentCount = 0;

  for (const crop of payload.crops) {
    const bookCount = crop.books?.length ?? 0;
    if (
      currentCount + bookCount > MAX_BOOKS_PER_REQUEST &&
      currentChunk.length > 0
    ) {
      chunks.push(currentChunk);
      currentChunk = [];
      currentCount = 0;
    }
    currentChunk.push(crop);
    currentCount += bookCount;
  }
  if (currentChunk.length > 0) chunks.push(currentChunk);

  // Send chunks sequentially; garden metadata + cultivations + tile templates only in first chunk
  const aggregated: GardenSyncPostResponse = {
    success: true,
    sync_mode: payload.sync_mode ?? 'delta',
    garden: null,
    crops: [],
    books: { inserted: 0, updated: 0, deleted: 0, skipped: 0 },
    cultivations: { inserted: 0, updated: 0, deleted: 0, skipped: 0 },
    tile_templates: { inserted: 0, updated: 0, deleted: 0, skipped: 0 },
    server_time: '',
  };

  for (let i = 0; i < chunks.length; i++) {
    const chunkPayload: GardenSyncPostPayload = {
      crops: chunks[i],
      sync_mode: payload.sync_mode,
      garden: i === 0 ? payload.garden : undefined,
      // Cultivations + tile templates only in first chunk — server orphan-deletion is guarded by hasCultivations/hasTileTemplates
      cultivations: i === 0 ? payload.cultivations : undefined,
      tile_templates: i === 0 ? payload.tile_templates : undefined,
    };
    const result = await _postGardenSync(serverlessUrl, gardenId, chunkPayload);
    aggregated.success = aggregated.success && result.success;
    aggregated.crops.push(...result.crops);
    aggregated.books.inserted += result.books.inserted;
    aggregated.books.updated += result.books.updated;
    aggregated.books.deleted += result.books.deleted;
    aggregated.books.skipped += result.books.skipped;
    aggregated.cultivations = {
      inserted: (aggregated.cultivations?.inserted ?? 0) + (result.cultivations?.inserted ?? 0),
      updated:  (aggregated.cultivations?.updated  ?? 0) + (result.cultivations?.updated  ?? 0),
      deleted:  (aggregated.cultivations?.deleted  ?? 0) + (result.cultivations?.deleted  ?? 0),
      skipped:  (aggregated.cultivations?.skipped  ?? 0) + (result.cultivations?.skipped  ?? 0),
    };
    aggregated.tile_templates = {
      inserted: (aggregated.tile_templates?.inserted ?? 0) + (result.tile_templates?.inserted ?? 0),
      updated:  (aggregated.tile_templates?.updated  ?? 0) + (result.tile_templates?.updated  ?? 0),
      deleted:  (aggregated.tile_templates?.deleted  ?? 0) + (result.tile_templates?.deleted  ?? 0),
      skipped:  (aggregated.tile_templates?.skipped  ?? 0) + (result.tile_templates?.skipped  ?? 0),
    };
    aggregated.server_time = result.server_time;
    if (i === 0) aggregated.garden = result.garden ?? null;
  }

  return aggregated;
};

// ─────────────────────────────────────────────────────────────────────────────
// Re-export: convert a GardenSyncCrop (from GET response) to the app's Crop type
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Converts a crop entry from the garden-sync GET response into the app's Crop type.
 * Delegates to `mapDatabaseCropToCropType` from cropdata.ts (identical field names).
 */
export { mapDatabaseCropToCropType as mapGardenSyncCropToType } from './cropdata';
