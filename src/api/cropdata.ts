import { Book, Crop, CropCultivation, ItemCheckoutHistoryPayload, MonthlyCount, PublicData, TitlePresence } from '../types/types';
import { handleApiError } from './utils';
import { normalizeCropType } from '../utils/cropType';
import { HealthReason, normaliseHealthReasons } from '../types/healthReason';

/** Accepts a title-presence object or a JSON-encoded string, as the server may return either. */
const parseTitlePresenceFromDb = (value: unknown): TitlePresence | undefined => {
  let parsed: unknown = value;
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value);
    } catch {
      return undefined;
    }
  }
  if (!parsed || typeof parsed !== 'object') return undefined;
  const candidate = parsed as Partial<TitlePresence>;
  return {
    availability: Array.isArray(candidate.availability) ? candidate.availability : [],
    checkoutHistory: Array.isArray(candidate.checkoutHistory) ? candidate.checkoutHistory : [],
  };
};

/**
 * Reads item checkout history from the server's `title_checkout_history` column (legacy name),
 * accepting an object or a JSON-encoded string. Only `kind: "item"` blobs are read, so anything
 * else stored there (e.g. earlier title-history blobs) is ignored.
 */
const parseItemCheckoutHistoryFromDb = (value: unknown): Pick<Book, 'checkoutHistory'> => {
  let parsed: unknown = value;
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value);
    } catch {
      return {};
    }
  }
  if (!parsed || typeof parsed !== 'object') return {};
  const candidate = parsed as Partial<ItemCheckoutHistoryPayload>;
  if (candidate.kind !== 'item' || !Array.isArray(candidate.months)) return {};
  return { checkoutHistory: candidate.months as MonthlyCount[] };
};

/** Accepts a public-data object or a JSON-encoded string, as the server may return either. */
const parsePublicDataFromDb = (value: unknown): PublicData | undefined => {
  let parsed: unknown = value;
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value);
    } catch {
      return undefined;
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined;
  return parsed as PublicData;
};

/** Public data counts as rich when it carries anything beyond the ISBN. */
const hasRichPublicData = (data: PublicData | undefined): boolean =>
  !!data && Object.entries(data).some(([key, value]) => key !== 'Item_isbn' && value !== undefined && value !== null);

/** Public data worth syncing: null when the object has no defined values. */
const toPublicDataPayload = (data: PublicData | undefined): PublicData | null => {
  if (!data) return null;
  const entries = Object.entries(data).filter(([, value]) => value !== undefined && value !== null);
  return entries.length > 0 ? (Object.fromEntries(entries) as PublicData) : null;
};

/** Accepts a JSON array or a JSON-encoded array string, as the server may return either. */
const parseHealthReasonsFromDb = (value: unknown): HealthReason[] => {
  if (typeof value !== 'string') return normaliseHealthReasons(value);
  try {
    return normaliseHealthReasons(JSON.parse(value));
  } catch {
    return [];
  }
};

const getApproxPayloadSize = (payload: unknown): { chars: number; kb: string } => {
  try {
    const json = JSON.stringify(payload);
    return {
      chars: json.length,
      kb: (json.length / 1024).toFixed(2),
    };
  } catch {
    return {
      chars: 0,
      kb: '0.00',
    };
  }
};

const summarizeItem = (item: any) => ({
  crop_id: item?.crop_id,
  item_barcode: item?.item_barcode,
  title: item?.title,
  deleted: item?.deleted,
  last_edited: item?.last_edited,
});

const CROPDATA_UPSERT_CHUNK_SIZE = 2000;

const chunkArray = <T,>(items: T[], chunkSize: number): T[][] => {
  if (chunkSize <= 0) {
    return [items];
  }

  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += chunkSize) {
    chunks.push(items.slice(index, index + chunkSize));
  }
  return chunks;
};

/**
 * Statistics returned from merging local and remote books
 */
export interface BookMergeStats {
  localWins: number;      // Books where local version was newer
  remoteWins: number;     // Books where remote version was newer
  localOnly: number;      // Books only present locally
  remoteOnly: number;     // Books only present remotely (downloaded)
  unbarcoded: number;     // Books without barcodes (kept, cannot merge)
  total: number;          // Total books in merged result
}

/**
 * Result of merging local and remote book arrays
 */
export interface BookMergeResult {
  merged: Book[];         // Final merged array of books
  stats: BookMergeStats;  // Merge statistics
}

/**
 * Interface for crop data to be written to the database
 */
export interface CropDataPayload {
  crop_id: string;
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
  last_edited: string | null; // ISO timestamp of last edit for strategic merge
  user_selected: boolean | null; // Maps to Book.includeProcessing
  user_status: string | null; // Maps to Book.status
  health_reasons: string[]; // Maps to Book.healthReasons (empty array when none)
  title_presence: TitlePresence | null; // Maps to Book.titlePresence (availability and checkout history)
  title_checkout_history: ItemCheckoutHistoryPayload | null; // Legacy column name; carries Book.checkoutHistory (item history)
  public_data: PublicData | null; // Maps to Book.openLibraryData (public metadata blob)
  deleted: boolean; // Soft-delete flag for tombstone deletions (always true or false)
}

/**
 * Interface for the response from writing crop data or crop metadata
 */
export interface CropDataWriteResponse {
  success: boolean;
  message: string;
  data?: any;
  error?: string;
  operation?: 'insert' | 'update'; // For crops table: indicates if operation was insert or update
  inserted?: number; // For crops table: typically 0 or 1
  updated?: number; // For crops table: typically 0 or 1
}

/**
 * Maps a Book object to the database crop data format
 * @param {Book} book - The book object to map
 * @param {string} [cropId] - Optional crop ID to use (generates random test ID if not provided)
 * @returns {CropDataPayload} The mapped data ready for database insertion
 */
export const mapBookToCropDataFormat = (book: Book, cropId?: string): CropDataPayload => {
  // Generate random crop_id for testing purposes if not provided
  const randomCropId = cropId || `TEST_${Date.now()}_${Math.floor(Math.random() * 10000)}`;

  return {
    crop_id: randomCropId,
    author: book.Author || null,
    title: book.Title || null,
    isbn: book.openLibraryData?.Item_isbn || null,
    cover_url: book.CoverURL || null,
    notes: book.notes || null,
    status: book.status || null,
    item_library_code: book.humeLibraryData?.item_library_code || null,
    item_barcode: book.humeLibraryData?.item_barcode || null,
    item_call_number: book.humeLibraryData?.item_call_number || null,
    item_collection: book.humeLibraryData?.item_collection || null,
    item_type: book.humeLibraryData?.item_type || null,
    item_status: book.humeLibraryData?.item_status || null,
    catalog_author: book.humeLibraryData?.catalog_author || null,
    catalog_title: book.humeLibraryData?.catalog_title || null,
    item_category1: book.humeLibraryData?.item_category1 || null,
    item_category2: book.humeLibraryData?.item_category2 || null,
    item_category3: book.humeLibraryData?.item_category3 || null,
    item_category4: book.humeLibraryData?.item_category4 || null,
    item_category5: book.humeLibraryData?.item_category5 || null,
    item_created_date: book.humeLibraryData?.item_created_date || null,
    item_last_activity_date: book.humeLibraryData?.item_last_activity_date || null,
    item_legacy_total_charges: book.humeLibraryData?.item_legacy_total_charges || null,
    item_price: book.humeLibraryData?.item_price || null,
    // Convert time_frame to integer (round decimal values)
    time_frame: book.humeLibraryData?.time_frame != null 
      ? Math.round(book.humeLibraryData.time_frame) 
      : null,
    // Convert average_annual_turnover to integer (round decimal values)
    average_annual_turnover: book.humeLibraryData?.average_annual_turnover != null
      ? Math.round(book.humeLibraryData.average_annual_turnover)
      : null,
    // Include lastEdited timestamp for strategic merge (database skips if remote is newer).
    // Use null when the book has no timestamp — do NOT fabricate a fresh timestamp, as
    // that would make every upload appear "newer" and cause spurious re-sync on the next cycle.
    last_edited: book.lastEdited ?? null,
    // User selection and status fields
    user_selected: book.includeProcessing !== undefined ? book.includeProcessing : null,
    user_status: book.status || null,
    health_reasons: normaliseHealthReasons(book.healthReasons),
    title_presence: book.titlePresence ?? null,
    title_checkout_history: book.checkoutHistory
      ? { kind: 'item', months: book.checkoutHistory }
      : null,
    public_data: toPublicDataPayload(book.openLibraryData),
    // Soft-delete flag for tombstone deletions - send false for non-deleted books
    deleted: book.deleted === true ? true : false, // Explicitly send false instead of null
  };
};

/**
 * Merges local and remote book arrays based on barcode and lastEdited timestamp
 * 
 * Merge strategy:
 * - Books are matched by item_barcode (unique identifier)
 * - For matching barcodes: compare lastEdited timestamps, keep newer version
 * - Books without barcodes: always kept (no merge possible, treated as unique)
 * - Books only in local: kept (already uploaded)
 * - Books only in remote: added to result (downloaded from database)
 * 
 * @param {Book[]} localBooks - Array of local books
 * @param {Book[]} remoteBooks - Array of remote books from database
 * @returns {BookMergeResult} Merged books array and statistics
 */
export const mergeBooksByLastEdited = (
  localBooks: Book[],
  remoteBooks: Book[]
): BookMergeResult => {
  const stats: BookMergeStats = {
    localWins: 0,
    remoteWins: 0,
    localOnly: 0,
    remoteOnly: 0,
    unbarcoded: 0,
    total: 0,
  };

  // Create maps for efficient lookup
  const localBookMap = new Map<string, Book>();
  const remoteBookMap = new Map<string, Book>();
  const unbarcodedBooks: Book[] = [];

  // Index local books by barcode
  localBooks.forEach((book) => {
    const barcode = book.humeLibraryData?.item_barcode;
    if (!barcode || barcode.trim() === '') {
      // DEFENSIVE: Create defensive copy to prevent reference issues
      unbarcodedBooks.push({ ...book });
      stats.unbarcoded++;
    } else {
      localBookMap.set(barcode, book);
    }
  });

  // Index remote books by barcode
  remoteBooks.forEach((book) => {
    const barcode = book.humeLibraryData?.item_barcode;
    if (!barcode || barcode.trim() === '') {
      // DEFENSIVE: Create defensive copy to prevent reference issues
      unbarcodedBooks.push({ ...book });
      stats.unbarcoded++;
    } else {
      remoteBookMap.set(barcode, book);
    }
  });

  const mergedBooks: Book[] = [];

  // Process all unique barcodes
  const allBarcodes = new Set([
    ...localBookMap.keys(),
    ...remoteBookMap.keys(),
  ]);

  // DEFENSIVE: Log barcode distribution to debug web issues
  console.log('[Book Merge] Processing barcodes:', {
    uniqueBarcodes: allBarcodes.size,
    localBooksBarcoded: localBookMap.size,
    remoteBooksBarcoded: remoteBookMap.size,
    totalLocal: localBooks.length,
    totalRemote: remoteBooks.length,
    firstThreeBarcodes: Array.from(allBarcodes).slice(0, 3),
  });

  allBarcodes.forEach((barcode) => {
    const localBook = localBookMap.get(barcode);
    const remoteBook = remoteBookMap.get(barcode);

    if (localBook && remoteBook) {
      // Both exist - compare timestamps
      const localTimestamp = localBook.lastEdited
        ? new Date(localBook.lastEdited).getTime()
        : 0;
      const remoteTimestamp = remoteBook.lastEdited
        ? new Date(remoteBook.lastEdited).getTime()
        : 0;

      // Preserve title-presence and item checkout history from the losing side when the
      // winner has none (e.g. a device or server that has not yet received these fields).
      const preferLocal = localTimestamp >= remoteTimestamp;
      const winner = preferLocal ? localBook : remoteBook;
      const loser = preferLocal ? remoteBook : localBook;
      const merged: Book = {
        ...winner,
        ...(!winner.titlePresence && loser.titlePresence
          ? { titlePresence: loser.titlePresence }
          : {}),
        ...(!winner.checkoutHistory && loser.checkoutHistory
          ? { checkoutHistory: loser.checkoutHistory }
          : {}),
        // Keep the winner's own fields (e.g. its ISBN) over the loser's richer metadata.
        ...(!hasRichPublicData(winner.openLibraryData) && hasRichPublicData(loser.openLibraryData)
          ? { openLibraryData: { ...loser.openLibraryData, ...winner.openLibraryData } }
          : {}),
      };
      mergedBooks.push(merged);
      if (preferLocal) {
        stats.localWins++;
      } else {
        stats.remoteWins++;
        // Log when remote wins with deleted flag
        if (remoteBook.deleted && !localBook.deleted) {
          console.log(`[Book Merge] Remote deletion propagated for barcode ${barcode}: "${remoteBook.Title?.substring(0, 30)}"`);
        }
      }
    } else if (localBook) {
      // Only in local
      mergedBooks.push(localBook);
      stats.localOnly++;
    } else if (remoteBook) {
      // Only in remote
      mergedBooks.push(remoteBook);
      stats.remoteOnly++;
    }
  });

  // Add all unbarcoded books (cannot merge these)
  mergedBooks.push(...unbarcodedBooks);

  stats.total = mergedBooks.length;

  console.log('[Book Merge] Merge complete:', {
    localBooks: localBooks.length,
    remoteBooks: remoteBooks.length,
    merged: mergedBooks.length,
    deletedInMerged: mergedBooks.filter(b => b.deleted).length,
    stats,
  });

  return {
    merged: mergedBooks,
    stats,
  };
};

/**
 * Converts a database crop record to a local Crop type
 * @param {any} dbCrop - The crop record from the database
 * @param {any[]} [items] - Optional array of crop data items from database
 * @returns {Crop} The converted Crop object
 */
export const mapDatabaseCropToCropType = (dbCrop: any, items: any[] = []): Crop => {
  const parseTileTemplate = (): Record<string, unknown> | undefined => {
    const rawTileTemplate = dbCrop.tileconfig ?? dbCrop.tile_template;

    if (!rawTileTemplate) {
      return undefined;
    }

    if (typeof rawTileTemplate === 'string') {
      try {
        const parsed = JSON.parse(rawTileTemplate);
        return parsed && typeof parsed === 'object'
          ? (parsed as Record<string, unknown>)
          : undefined;
      } catch (error) {
        console.warn('[cropdata] Failed to parse crop tile template JSON:', {
          cropId: dbCrop.crop_id,
          error,
        });
        return undefined;
      }
    }

    return typeof rawTileTemplate === 'object'
      ? (rawTileTemplate as Record<string, unknown>)
      : undefined;
  };

  const parsedTileTemplate = parseTileTemplate();

  const parseCultivation = (): CropCultivation | undefined => {
    const raw = dbCrop.cultivation;
    if (!raw) return undefined;
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return parsed && typeof parsed === 'object' &&
        (parsed.query || parsed.kind === 'target' || parsed.kind === 'weeding-any')
        ? (parsed as CropCultivation)
        : undefined;
    } catch (error) {
      console.warn('[cropdata] Failed to parse crop cultivation JSON:', {
        cropId: dbCrop.crop_id,
        error,
      });
      return undefined;
    }
  };

  // Map database items to Book type
  const books: Book[] = items.map((item) => ({
    Author: item.author || '',
    Title: item.title || '',
    CoverURL: item.cover_url || '',
    notes: item.notes || '',
    ...(() => {
      // public_data is the full blob; the isbn column fills in when it carries no ISBN.
      const publicData = parsePublicDataFromDb(item.public_data);
      if (publicData) {
        return {
          openLibraryData: {
            ...publicData,
            ...(publicData.Item_isbn || !item.isbn ? {} : { Item_isbn: item.isbn }),
          },
        };
      }
      return item.isbn ? { openLibraryData: { Item_isbn: item.isbn } } : {};
    })(),
    status: item.user_status || item.status || '', // Prefer user_status, fallback to status
    lastEdited: item.last_edited || undefined, // Include lastEdited timestamp from database
    includeProcessing: item.user_selected !== undefined && item.user_selected !== null ? item.user_selected : undefined,
    deleted: item.deleted ?? undefined, // Use nullish coalescing to preserve false
    ...(() => {
      const healthReasons = parseHealthReasonsFromDb(item.health_reasons);
      return healthReasons.length > 0 ? { healthReasons } : {};
    })(),
    ...(() => {
      const titlePresence = parseTitlePresenceFromDb(item.title_presence);
      return titlePresence ? { titlePresence } : {};
    })(),
    ...parseItemCheckoutHistoryFromDb(item.title_checkout_history),
    humeLibraryData: {
      item_library_code: item.item_library_code,
      item_barcode: item.item_barcode,
      item_call_number: item.item_call_number,
      item_collection: item.item_collection,
      item_type: item.item_type,
      item_status: item.item_status,
      catalog_author: item.catalog_author,
      catalog_title: item.catalog_title,
      item_category1: item.item_category1,
      item_category2: item.item_category2,
      item_category3: item.item_category3,
      item_category4: item.item_category4,
      item_category5: item.item_category5,
      item_created_date: item.item_created_date,
      item_last_activity_date: item.item_last_activity_date,
      item_legacy_total_charges: item.item_legacy_total_charges,
      item_price: item.item_price,
      time_frame: item.time_frame,
      average_annual_turnover: item.average_annual_turnover,
    },
  }));

  console.log(`[cropdata] mapDatabaseCropToCropType: Mapped ${items.length} items to ${books.length} books for crop ${dbCrop.crop_id}`);
  
  if (books.length > 0) {
    const deletedCount = books.filter(b => b.deleted === true).length;
    const nonDeletedCount = books.filter(b => !b.deleted).length;
    console.log(`[cropdata] mapDatabaseCropToCropType: ${nonDeletedCount} non-deleted, ${deletedCount} deleted books`);
    console.log(`[cropdata] mapDatabaseCropToCropType: Sample of first 3 books:`, books.slice(0, 3).map(b => ({
      title: b.Title?.substring(0, 30),
      barcode: b.humeLibraryData?.item_barcode,
      deleted: b.deleted
    })));
  }

  return {
    id: dbCrop.crop_id,
    name: dbCrop.name || 'Unnamed Crop',
    type: normalizeCropType(dbCrop.type, 'Unknown'),
    notes: dbCrop.notes || undefined,
    notifiedTarget: dbCrop.notifytarget || undefined,
    books: books,
    dateCreated: dbCrop.created_date || new Date().toISOString(),
    remoteImageUrl: dbCrop.image_url || undefined,
    tileTemplate: parsedTileTemplate,
    cultivation: parseCultivation(),
    isDirty: false,
    isLocalOnly: false,
    isDeleted: dbCrop.deleted || false,
    lastEdited: dbCrop.edited_date || new Date().toISOString(),
    createdBy: dbCrop.created_by || undefined,
    createdByName: dbCrop.created_by_display_name || undefined,
  };
};

/**
 * Compares the timestamps of a local crop and a database crop to determine which is newer
 * @param {Crop} localCrop - The local crop object
 * @param {any} dbCrop - The database crop record (with edited_date and created_date)
 * @returns {'local-newer' | 'remote-newer' | 'equal'} Comparison result
 */
export const compareCropDates = (localCrop: Crop, dbCrop: any): 'local-newer' | 'remote-newer' | 'equal' => {
  // Get local timestamp (prefer lastEdited, fallback to dateCreated)
  const localTimestamp = new Date(localCrop.lastEdited || localCrop.dateCreated).getTime();
  
  // Get remote timestamp (prefer edited_date, fallback to created_date)
  const remoteTimestamp = new Date(dbCrop.edited_date || dbCrop.created_date).getTime();
  
  if (localTimestamp > remoteTimestamp) {
    return 'local-newer';
  } else if (remoteTimestamp > localTimestamp) {
    return 'remote-newer';
  } else {
    return 'equal';
  }
};

/**
 * Result of comparing and filtering crops for sync operations
 */
export interface CropSyncDecisions {
  toDownload: string[]; // Crop IDs to download from server (server newer or new on server)
  toUpload: string[]; // Crop IDs to upload to server (local newer or new locally)
  toDelete: string[]; // Crop IDs to delete locally (deleted on server)
  unchanged: string[]; // Crop IDs that are identical (no action needed)
}

/**
 * Compares local and remote crop lists to determine which crops need syncing
 * @param {Crop[]} localCrops - Array of local crops
 * @param {any[]} dbCrops - Array of database crop records
 * @param {boolean} prioritizeLocal - If true, local always wins on conflicts (upload mode)
 * @param {boolean} prioritizeRemote - If true, remote always wins on conflicts (download mode)
 * @returns {CropSyncDecisions} Object containing arrays of crop IDs for each action
 */
export const compareAndFilterCrops = (
  localCrops: Crop[],
  dbCrops: any[],
  prioritizeLocal: boolean = false,
  prioritizeRemote: boolean = false
): CropSyncDecisions => {
  const decisions: CropSyncDecisions = {
    toDownload: [],
    toUpload: [],
    toDelete: [],
    unchanged: [],
  };

  // Create maps for efficient lookup
  const localCropMap = new Map(localCrops.map(c => [c.id, c]));
  const dbCropMap = new Map(dbCrops.map(c => [c.crop_id, c]));

  // Process database crops
  dbCrops.forEach(dbCrop => {
    const localCrop = localCropMap.get(dbCrop.crop_id);

    if (dbCrop.deleted === true) {
      // Crop is deleted on server
      if (localCrop) {
        decisions.toDelete.push(dbCrop.crop_id);
      }
      // If not local, no action needed
    } else if (!localCrop) {
      // New crop on server (not in local storage)
      decisions.toDownload.push(dbCrop.crop_id);
    } else {
      // Crop exists in both local and remote
      // Check if local has isDirty flag - always prioritize dirty local crops
      if (localCrop.isDirty) {
        decisions.toUpload.push(dbCrop.crop_id);
      } else {
        // Compare timestamps
        const comparison = compareCropDates(localCrop, dbCrop);
        
        if (prioritizeLocal && comparison !== 'remote-newer') {
          decisions.toUpload.push(dbCrop.crop_id);
        } else if (prioritizeRemote && comparison !== 'local-newer') {
          decisions.toDownload.push(dbCrop.crop_id);
        } else if (comparison === 'local-newer') {
          decisions.toUpload.push(dbCrop.crop_id);
        } else if (comparison === 'remote-newer') {
          decisions.toDownload.push(dbCrop.crop_id);
        } else {
          // Equal timestamps - no action needed
          decisions.unchanged.push(dbCrop.crop_id);
        }
      }
    }
  });

  // Process local crops not in database (new local crops)
  localCrops.forEach(localCrop => {
    if (!dbCropMap.has(localCrop.id) && !localCrop.isDeleted) {
      decisions.toUpload.push(localCrop.id);
    }
  });

  return decisions;
};

/**
 * Batch write response interface
 * Note: The endpoint now does UPSERT (insert or update) operations based on item_barcode
 * Returns separate counts for inserts and updates
 */
export interface CropDataBatchWriteResponse {
  success: boolean;
  message: string;
  total?: number; // Total records affected
  inserted: number; // Number of records inserted
  updated: number; // Number of records updated
  skipped?: number; // Number of records skipped due to strategic merge
  data: any | any[]; // Single record or array depending on batch/single insert
}

/**
 * Sync operation response interface
 * Returned by /crops endpoint when items array is included (sync mode)
 * Combines crop metadata operation with batch items operation in single transaction
 */
export interface CropSyncResponse {
  success: boolean;
  sync: true; // Indicates this is a sync operation response
  message: string;
  crop_result?: {
    operation: 'insert' | 'update';
    data: any;
  };
  items_summary?: {
    total: number; // Total records affected
    inserted: number; // Number of items inserted
    updated: number; // Number of items updated
    deleted?: number; // Number of orphaned items deleted (if any)
    skipped?: number; // Number of items skipped due to strategic merge (remote newer)
  };
  data?: any | any[]; // Item data array
}

/**
 * Delta sync response interface
 * Returned by /cropdata/delta endpoint with enhanced conflict detection
 */
export interface CropDataDeltaSyncResponse {
  success: boolean;
  delta_mode: boolean; // Always true for delta endpoint
  message: string;
  total: number; // Total records processed
  inserted: number; // Number of records inserted
  updated: number; // Number of records updated
  skipped: number; // Number of records skipped due to strategic merge (remote newer)
  conflicts: number; // Number of conflicts detected (server had newer data)
  conflict_details?: Array<{
    crop_id: string;
    item_barcode: string;
    server_last_edited: string;
    client_last_edited: string;
    resolution: 'kept_server_version';
  }>;
  data: any[]; // Array of processed items
  error?: string;
}

/**
 * Response from GET /crop-sync/:crop_id
 * Returns crop metadata and filtered book items in a single round-trip.
 */
export interface CropSyncGetResponse {
  success: boolean;
  crop: {
    crop_id: string;
    name: string;
    type: string | null;
    created_date: string;
    edited_date: string;
    image_url: string | null;
    created_by?: string | null;
    deleted: boolean;
    garden_id: string;
  };
  books: any[];
  books_count: number;
  since: string | null;
  server_time: string;
}

/**
 * Response from POST /crop-sync/:crop_id
 * Returned after an atomic garden + crop + books write.
 */
export interface CropSyncPostResponse {
  success: boolean;
  sync_mode: 'full' | 'delta';
  garden: { operation: 'insert' | 'update'; data: any } | null;
  crop: { operation: 'insert' | 'update'; data: any };
  books: {
    inserted: number;
    updated: number;
    deleted: number;
    skipped: number;
  };
  server_time: string;
}

/**
 * Writes multiple book records to the database via the cropdata batch endpoint
 * TEST ONLY: This function is for testing purposes and will be removed later
 * @param {string} serverlessUrl - The serverless URL from settings context
 * @param {Book[]} books - Array of book objects to write to the database
 * @param {string} cropId - The crop ID to associate with all books
 * @returns {Promise<CropDataBatchWriteResponse>} A promise that resolves to the batch write response
 * @throws Will throw an error if the request fails
 */
export const writeCropDataBatchToDatabase = async (
  serverlessUrl: string,
  books: Book[],
  cropId: string
): Promise<CropDataBatchWriteResponse> => {
  // Map all books to database format
  const batchData = books.map(book => mapBookToCropDataFormat(book, cropId));
  const size = getApproxPayloadSize(batchData);

  console.log(`[CropData API] Batch writing ${books.length} books to database`);
  console.log("[CropData API] crop_id:", cropId);
  console.log("[CropData API] Target URL:", `${serverlessUrl}/cropdata`);
  console.log("[Transfer Debug][UPLOAD][cropdata] Payload summary:", {
    records: batchData.length,
    approxPayloadChars: size.chars,
    approxPayloadKB: size.kb,
    sample: batchData.slice(0, 3).map(summarizeItem),
  });

  const url = `${serverlessUrl}/cropdata`;
  const chunks = chunkArray(batchData, CROPDATA_UPSERT_CHUNK_SIZE);

  try {
    if (chunks.length === 0) {
      return {
        success: true,
        message: "No crop data records to upload",
        total: 0,
        inserted: 0,
        updated: 0,
        skipped: 0,
        data: [],
      };
    }

    console.log(
      `[CropData API] Uploading in ${chunks.length} chunk(s) of up to ${CROPDATA_UPSERT_CHUNK_SIZE} records`,
    );

    const aggregatedResult: CropDataBatchWriteResponse = {
      success: true,
      message: "",
      total: 0,
      inserted: 0,
      updated: 0,
      skipped: 0,
      data: [],
    };

    for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex += 1) {
      const chunk = chunks[chunkIndex];
      console.log(
        `[CropData API] [chunk ${chunkIndex + 1}/${chunks.length}] Sending ${chunk.length} records`,
      );

      try {
        const response = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Accept": "application/json",
          },
          body: JSON.stringify(chunk),
        });

        console.log(
          `[CropData API] [chunk ${chunkIndex + 1}/${chunks.length}] Response status: ${response.status}`,
        );

        if (!response.ok) {
          let errorData;
          try {
            errorData = await response.json();
          } catch (e) {
            errorData = { error: await response.text() };
          }
          console.log("[CropData API] Batch error response:", errorData);
          throw new Error(
            errorData.error || `HTTP ${response.status}: ${response.statusText}`,
          );
        }

        const result = await response.json();
        const chunkTotal =
          typeof result.total === "number"
            ? result.total
            : (result.inserted ?? 0) + (result.updated ?? 0);

        aggregatedResult.total = (aggregatedResult.total ?? 0) + chunkTotal;
        aggregatedResult.inserted += result.inserted ?? 0;
        aggregatedResult.updated += result.updated ?? 0;
        aggregatedResult.skipped =
          (aggregatedResult.skipped ?? 0) + (result.skipped ?? 0);

        if (Array.isArray(result.data)) {
          (aggregatedResult.data as any[]).push(...result.data);
        } else if (result.data) {
          (aggregatedResult.data as any[]).push(result.data);
        }

        console.log(
          `[CropData API] [chunk ${chunkIndex + 1}/${chunks.length}] Completed: ${result.inserted ?? 0} inserted, ${result.updated ?? 0} updated, ${result.skipped ?? 0} skipped`,
        );
      } catch (chunkError) {
        const errorMessage =
          chunkError instanceof Error ? chunkError.message : String(chunkError);
        throw new Error(
          `[CropData API] Chunk ${chunkIndex + 1}/${chunks.length} failed (size ${chunk.length}). Progress: inserted=${aggregatedResult.inserted}, updated=${aggregatedResult.updated}, skipped=${aggregatedResult.skipped ?? 0}. ${errorMessage}`,
        );
      }
    }

    aggregatedResult.message =
      chunks.length > 1
        ? `Chunked batch upsert completed across ${chunks.length} requests: ${aggregatedResult.inserted} inserted, ${aggregatedResult.updated} updated, ${aggregatedResult.skipped ?? 0} skipped`
        : `Batch upsert completed: ${aggregatedResult.inserted} inserted, ${aggregatedResult.updated} updated, ${aggregatedResult.skipped ?? 0} skipped`;

    console.log(
      `[CropData API] Batch upsert completed: ${aggregatedResult.inserted} inserted, ${aggregatedResult.updated} updated, ${aggregatedResult.skipped ?? 0} skipped (total: ${aggregatedResult.total ?? 0})`,
    );

    return aggregatedResult;
  } catch (error) {
    console.error('[CropData API] Error in batch write:', error);
    throw error;
  }
};

/**
 * Writes book records to the database via the delta sync endpoint
 * Performs partial updates with conflict detection and strategic merge
 * Only sends changed books - server preserves unchanged books (no orphan deletion)
 * 
 * @param {string} serverlessUrl - The serverless URL from settings context
 * @param {Book[]} books - Array of book objects to write to the database
 * @param {string} cropId - The crop ID to associate with all books
 * @returns {Promise<CropDataDeltaSyncResponse>} A promise that resolves to the delta sync response
 * @throws Will throw an error if the request fails
 */
export const writeCropDataDeltaToDatabase = async (
  serverlessUrl: string,
  books: Book[],
  cropId: string
): Promise<CropDataDeltaSyncResponse> => {
  // Map all books to database format
  const batchData = books.map(book => mapBookToCropDataFormat(book, cropId));
  const size = getApproxPayloadSize(batchData);

  console.log(`[CropData Delta API] Delta syncing ${books.length} books to database`);
  console.log("[CropData Delta API] crop_id:", cropId);
  console.log("[CropData Delta API] Target URL:", `${serverlessUrl}/cropdata/delta`);
  console.log("[Transfer Debug][UPLOAD][cropdata/delta] Payload summary:", {
    records: batchData.length,
    approxPayloadChars: size.chars,
    approxPayloadKB: size.kb,
    sample: batchData.slice(0, 3).map(summarizeItem),
  });

  const url = `${serverlessUrl}/cropdata/delta`;
  const chunks = chunkArray(batchData, CROPDATA_UPSERT_CHUNK_SIZE);

  try {
    if (chunks.length === 0) {
      return {
        success: true,
        delta_mode: true,
        message: "No crop data records to delta sync",
        total: 0,
        inserted: 0,
        updated: 0,
        skipped: 0,
        conflicts: 0,
        conflict_details: [],
        data: [],
      };
    }

    console.log(
      `[CropData Delta API] Uploading in ${chunks.length} chunk(s) of up to ${CROPDATA_UPSERT_CHUNK_SIZE} records`,
    );

    const aggregatedResult: CropDataDeltaSyncResponse = {
      success: true,
      delta_mode: true,
      message: "",
      total: 0,
      inserted: 0,
      updated: 0,
      skipped: 0,
      conflicts: 0,
      conflict_details: [],
      data: [],
    };

    for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex += 1) {
      const chunk = chunks[chunkIndex];
      console.log(
        `[CropData Delta API] [chunk ${chunkIndex + 1}/${chunks.length}] Sending ${chunk.length} records`,
      );

      try {
        const response = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Accept": "application/json",
          },
          body: JSON.stringify(chunk),
        });

        console.log(
          `[CropData Delta API] [chunk ${chunkIndex + 1}/${chunks.length}] Response status: ${response.status}`,
        );

        if (!response.ok) {
          let errorData;
          try {
            errorData = await response.json();
          } catch (e) {
            errorData = { error: await response.text() };
          }
          console.log("[CropData Delta API] Error response:", errorData);
          throw new Error(
            errorData.error || `HTTP ${response.status}: ${response.statusText}`,
          );
        }

        const result = await response.json();

        aggregatedResult.total += result.total ?? 0;
        aggregatedResult.inserted += result.inserted ?? 0;
        aggregatedResult.updated += result.updated ?? 0;
        aggregatedResult.skipped += result.skipped ?? 0;
        aggregatedResult.conflicts += result.conflicts ?? 0;

        if (Array.isArray(result.conflict_details)) {
          aggregatedResult.conflict_details!.push(...result.conflict_details);
        }

        if (Array.isArray(result.data)) {
          aggregatedResult.data.push(...result.data);
        }

        console.log(
          `[CropData Delta API] [chunk ${chunkIndex + 1}/${chunks.length}] Completed: ${result.inserted ?? 0} inserted, ${result.updated ?? 0} updated, ${result.skipped ?? 0} skipped, ${result.conflicts ?? 0} conflicts`,
        );
      } catch (chunkError) {
        const errorMessage =
          chunkError instanceof Error ? chunkError.message : String(chunkError);
        throw new Error(
          `[CropData Delta API] Chunk ${chunkIndex + 1}/${chunks.length} failed (size ${chunk.length}). Progress: inserted=${aggregatedResult.inserted}, updated=${aggregatedResult.updated}, skipped=${aggregatedResult.skipped}, conflicts=${aggregatedResult.conflicts}. ${errorMessage}`,
        );
      }
    }

    aggregatedResult.message =
      chunks.length > 1
        ? `Chunked delta sync completed across ${chunks.length} requests: ${aggregatedResult.inserted} inserted, ${aggregatedResult.updated} updated, ${aggregatedResult.skipped} skipped, ${aggregatedResult.conflicts} conflicts`
        : `Delta sync completed: ${aggregatedResult.inserted} inserted, ${aggregatedResult.updated} updated, ${aggregatedResult.skipped} skipped, ${aggregatedResult.conflicts} conflicts`;

    console.log(
      `[CropData Delta API] Delta sync completed: ${aggregatedResult.inserted} inserted, ${aggregatedResult.updated} updated, ${aggregatedResult.skipped} skipped, ${aggregatedResult.conflicts} conflicts (total: ${aggregatedResult.total})`,
    );

    if (aggregatedResult.conflicts > 0) {
      console.log(
        `[CropData Delta API] ⚠️ ${aggregatedResult.conflicts} conflict(s) detected - server had newer data`,
      );
      aggregatedResult.conflict_details?.forEach((conflict: any) => {
        console.log(
          `[CropData Delta API]   - Barcode ${conflict.item_barcode}: server ${conflict.server_last_edited} > client ${conflict.client_last_edited}`,
        );
      });
    }

    return aggregatedResult;
  } catch (error) {
    console.error('[CropData Delta API] Error in delta sync:', error);
    throw error;
  }
};

/**
 * Writes book data to the database via the cropdata endpoint
 * TEST ONLY: This function is for testing purposes and will be removed later
 * @param {string} serverlessUrl - The serverless URL from settings context
 * @param {Book} book - The book object to write to the database
 * @param {string} [cropId] - Optional crop ID to use (generates random test ID if not provided)
 * @returns {Promise<CropDataWriteResponse>} A promise that resolves to the write response
 * @throws Will throw an error if the request fails
 */
export const writeCropDataToDatabase = async (
  serverlessUrl: string,
  book: Book,
  cropId?: string
): Promise<CropDataWriteResponse> => {
  // Map book data to database format
  const dbData = mapBookToCropDataFormat(book, cropId);
  const size = getApproxPayloadSize(dbData);

  console.log("[CropData API] Full payload being sent to database:");
  console.log(JSON.stringify(dbData, null, 2));
  console.log("[Transfer Debug][UPLOAD][cropdata single] Payload summary:", {
    records: 1,
    approxPayloadChars: size.chars,
    approxPayloadKB: size.kb,
    sample: summarizeItem(dbData),
  });
  console.log("[CropData API] crop_id specifically:", dbData.crop_id);
  console.log("[CropData API] Target URL:", `${serverlessUrl}/cropdata`);

  // Build the API request URL
  const url = `${serverlessUrl}/cropdata`;

  try {
    // Make POST request to cropdata endpoint
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
      body: JSON.stringify(dbData),
    });

    console.log("[CropData API] Response status:", response.status);
    console.log("[CropData API] Response headers:", response.headers);

    if (!response.ok) {
      let errorData;
      try {
        errorData = await response.json();
      } catch (e) {
        errorData = { error: await response.text() };
      }
      console.log("[CropData API] Error response:", errorData);
      throw new Error(
        errorData.error || `HTTP ${response.status}: ${response.statusText}`,
      );
    }

    const result = await response.json();
    console.log("[CropData API] Database write successful:", result);

    return result as CropDataWriteResponse;
  } catch (error) {
    console.error('[CropData API] Error writing to database:', error);
    throw error;
  }
};

/**
 * Fetches crop data from the database
 * @param {string} serverlessUrl - The serverless URL from settings context
 * @returns {Promise<any[]>} A promise that resolves to an array of crop data records
 * @throws Will throw an error if the request fails
 */
export const fetchCropData = async (serverlessUrl: string): Promise<any[]> => {
  const url = `${serverlessUrl}/cropdata`;

  console.log("[CropData API] Fetching crop data from:", url);

  try {
    const response = await fetch(url);
    await handleApiError(response);

    const data = await response.json();

    if (data && data.error) {
      throw new Error(data.error);
    }

    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error('[CropData API] Error fetching crop data:', error);
    throw error;
  }
};

/**
 * Fetches the count of crop data records
 * @param {string} serverlessUrl - The serverless URL from settings context
 * @returns {Promise<{ total: number; showing: number }>} A promise that resolves to count information
 * @throws Will throw an error if the request fails
 */
export const fetchCropDataCount = async (
  serverlessUrl: string
): Promise<{ total: number; showing: number }> => {
  const url = `${serverlessUrl}/cropdata/count`;

  console.log("[CropData API] Fetching crop data count from:", url);

  try {
    const response = await fetch(url);
    await handleApiError(response);

    const data = await response.json();

    if (data && data.error) {
      throw new Error(data.error);
    }

    return data;
  } catch (error) {
    console.error('[CropData API] Error fetching crop data count:', error);
    throw error;
  }
};

/**
 * Deletes a crop data record from the database
 * @param {string} serverlessUrl - The serverless URL from settings context
 * @param {string} cropId - The crop ID to delete
 * @returns {Promise<CropDataWriteResponse>} A promise that resolves to the delete response
 * @throws Will throw an error if the request fails
 */
export const deleteCropData = async (
  serverlessUrl: string,
  cropId: string
): Promise<CropDataWriteResponse> => {
  const url = `${serverlessUrl}/cropdata/${encodeURIComponent(cropId)}`;

  console.log("[CropData API] Deleting crop data:", cropId);

  try {
    const response = await fetch(url, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
    });

    if (!response.ok) {
      let errorData;
      try {
        errorData = await response.json();
      } catch (e) {
        errorData = { error: await response.text() };
      }
      throw new Error(
        errorData.error || `HTTP ${response.status}: ${response.statusText}`,
      );
    }

    const result = await response.json();
    console.log("[CropData API] Delete successful:", result);

    return result as CropDataWriteResponse;
  } catch (error) {
    console.error('[CropData API] Error deleting crop data:', error);
    throw error;
  }
};

// ============================================================================
// CROPS TABLE ENDPOINTS
// ============================================================================

/**
 * Interface for crop metadata to be written to the crops table
 */
export interface CropPayload {
  garden_id: string | null;
  crop_id: string;
  name: string | null;
  type: string | null;
  image_url: string | null;
  /** Firebase creator ID for the crop-sync endpoint. */
  created_by?: string | null;
  notes?: string | null;
  deleted?: boolean; // Optional soft-delete flag
  edited_date: string; // ISO timestamp for strategic merge — required by server
  created_date?: string; // ISO timestamp for record creation
  /** Criteria used to regenerate the crop's books. Omitted when the crop has none so the server value is left untouched. */
  cultivation?: CropCultivation;
}

/**
 * Interface for crop record from the database
 */
export interface CropRecord {
  garden_id: string | null;
  crop_id: string;
  name: string | null;
  type: string | null;
  created_date: string;
  edited_date: string;
  image_url: string | null;
  created_by?: string | null;
  deleted?: boolean; // Soft-delete flag (optional as it may not be present in older records)
}

export interface CropSyncPlanRow {
  crop_id: string;
  last_changed: string | null;
  deleted: boolean | null;
}

export interface CropSyncPlanResponse {
  success: boolean;
  total: number;
  server_time: string;
  data: CropSyncPlanRow[];
}

// Re-export garden types from gardens.ts
export type {
  GardenRecord,
  GardenWriteResponse,
  GardenSyncResponse,
  GardenMergeResult,
  GardenMergeStats,
} from './gardens';

/**
 * Writes crop metadata to the crops table (UPSERT operation)
 * Inserts new crop or updates existing crop with matching crop_id
 * TEST ONLY: This function is for testing purposes and will be removed later
 * @param {string} serverlessUrl - The serverless URL from settings context
 * @param {string} cropId - The crop ID (used to identify existing crops)
 * @param {string} [name] - The crop name
 * @param {string} [type] - The crop type
 * @param {string} [imageUrl] - The crop image URL
 * @returns {Promise<CropDataWriteResponse>} A promise that resolves to the write response
 * @throws Will throw an error if the request fails
 */
export const writeCropToDatabase = async (
  serverlessUrl: string,
  cropId: string,
  name?: string,
  type?: string,
  imageUrl?: string,
  gardenId?: string,
  deleted?: boolean,
  editedDate?: string,
  createdDate?: string,
  notes?: string,
): Promise<CropDataWriteResponse> => {
  const cropData: CropPayload = {
    garden_id: gardenId || null,
    crop_id: cropId,
    name: name || null,
    type: type || null,
    image_url: imageUrl || null,
    notes: notes ?? null,
    deleted: deleted,
    // Server requires a valid ISO datetime — fall back to now if caller omits it
    edited_date: editedDate ?? new Date().toISOString(),
    created_date: createdDate || undefined,
  };
  const size = getApproxPayloadSize(cropData);

  console.log("[Crops API] Upserting crop to database:");
  console.log(JSON.stringify(cropData, null, 2));
  console.log("[Transfer Debug][UPLOAD][crops] Payload summary:", {
    records: 1,
    approxPayloadChars: size.chars,
    approxPayloadKB: size.kb,
    sample: {
      garden_id: cropData.garden_id,
      crop_id: cropData.crop_id,
      name: cropData.name,
      type: cropData.type,
      deleted: cropData.deleted,
      edited_date: cropData.edited_date,
      created_date: cropData.created_date,
    },
  });

  const url = `${serverlessUrl}/crops`;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
      body: JSON.stringify(cropData),
    });

    console.log("[Crops API] Response status:", response.status);

    if (!response.ok) {
      let errorData;
      try {
        errorData = await response.json();
      } catch (e) {
        errorData = { error: await response.text() };
      }
      console.log("[Crops API] Error response:", errorData);
      throw new Error(
        errorData.error || `HTTP ${response.status}: ${response.statusText}`,
      );
    }

    const result = await response.json();
    const operationType = result.operation === 'update' ? 'updated' : 'inserted';
    console.log(`[Crops API] Crop ${operationType} successfully:`, result);

    return result as CropDataWriteResponse;
  } catch (error) {
    console.error('[Crops API] Error writing crop:', error);
    throw error;
  }
};

/**
 * Writes crop metadata and items to database in a single sync operation
 * TEST ONLY: This function is for testing purposes and will be removed later
 * Uses the /crops endpoint with items array to perform atomic transaction
 * Automatically deletes orphaned items not in the provided items array
 * @param {string} serverlessUrl - The serverless URL from settings context
 * @param {string} cropId - The crop ID
 * @param {string} [name] - The crop name
 * @param {string} [type] - The crop type
 * @param {string} [imageUrl] - The crop image URL
 * @param {Book[]} [books] - Array of books to write as items
 * @param {boolean} [deleted] - Whether the crop is deleted (soft delete)
 * @param {string} [editedDate] - ISO timestamp of last edit
 * @param {string} [createdDate] - ISO timestamp of creation
 * @returns {Promise<CropSyncResponse>} A promise that resolves to the sync response with detailed operation summary
 * @throws Will throw an error if the request fails
 */
export const writeCropWithItemsToDatabase = async (
  serverlessUrl: string,
  cropId: string,
  name: string | undefined,
  type: string | undefined,
  imageUrl: string | undefined,
  books: Book[],
  deleted: boolean = false,
  editedDate: string | undefined = undefined,
  createdDate: string | undefined = undefined,
  gardenId: string | undefined = undefined,
): Promise<CropSyncResponse> => {
  // Map all books to database format (includes lastEdited for strategic merge)
  const items = books.map(book => mapBookToCropDataFormat(book, cropId));
  
  // Log book timestamps for strategic merge verification
  const booksWithTimestamps = items.filter(item => item.last_edited).length;
  const booksWithoutTimestamps = items.filter(item => !item.last_edited).length;
  console.log(
    `[Crops Sync API] Books mapped: ${items.length} total, ${booksWithTimestamps} with lastEdited, ${booksWithoutTimestamps} without (will use current time)`,
  );

  // FIX: Prefer editedDate, then createdDate, then current time as last resort
  // WARNING: Using current time means we lose the actual edit timestamp!
  const finalEditedDate = editedDate || createdDate || new Date().toISOString();
  const finalCreatedDate = createdDate || new Date().toISOString();
  
  // DIAGNOSTIC: Warn if editedDate was not provided
  if (!editedDate) {
    console.warn(
      `[Crops Sync API] WARNING - editedDate was NOT PROVIDED for crop "${name}" (${cropId})`,
    );
    console.warn(
      `[Crops Sync API] WARNING - Falling back to ${createdDate ? 'createdDate' : 'current server time'}: ${finalEditedDate}`,
    );
    console.warn(
      `[Crops Sync API] WARNING - This may cause incorrect timestamp comparisons!`,
    );
  }

  const syncPayload = {
    garden_id: gardenId || null,
    crop_id: cropId,
    name: name || null,
    type: type || null,
    image_url: imageUrl || null,
    deleted: deleted,
    created_date: finalCreatedDate,
    edited_date: finalEditedDate,
    items, // Include items array to trigger sync mode on endpoint
  };
  const size = getApproxPayloadSize(syncPayload);

  console.log("[Crops Sync API] Performing sync operation with crop and items:");
  console.log(`[Crops Sync API] Garden ID: ${gardenId || "NOT PROVIDED"}`);
  console.log(`[Crops Sync API] Crop ID: ${cropId}`);
  console.log(`[Crops Sync API] Crop Name: ${name}`);
  console.log(`[Crops Sync API] Deleted flag: ${deleted} (type: ${typeof deleted})`);
  console.log(`[Crops Sync API] Created Date Input: ${createdDate || "NOT PROVIDED"}`);
  console.log(`[Crops Sync API] Created Date Sent: ${finalCreatedDate} (using ${createdDate ? "provided value" : "current server time"})`);
  console.log(`[Crops Sync API] Edited Date Input: ${editedDate || "NOT PROVIDED"}`);
  console.log(`[Crops Sync API] Edited Date Sent: ${finalEditedDate} (using ${editedDate ? "provided value" : createdDate ? "createdDate fallback" : "current server time"})`);
  console.log(`[Crops Sync API] DIAGNOSTIC - editedDate presence: ${editedDate ? 'YES' : 'NO (MISSING!)'}`);
  console.log(`[Crops Sync API] Items count: ${items.length}`);
  console.log("[Transfer Debug][UPLOAD][crops sync] Payload summary:", {
    crop_id: syncPayload.crop_id,
    garden_id: syncPayload.garden_id,
    itemsCount: items.length,
    approxPayloadChars: size.chars,
    approxPayloadKB: size.kb,
    itemSample: items.slice(0, 3).map(summarizeItem),
  });
  console.log("[Crops Sync API] Target URL:", `${serverlessUrl}/crops`);

  const url = `${serverlessUrl}/crops`;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
      body: JSON.stringify(syncPayload),
    });

    console.log("[Crops Sync API] Response status:", response.status);

    if (!response.ok) {
      let errorData;
      try {
        errorData = await response.json();
      } catch (e) {
        errorData = { error: await response.text() };
      }
      console.log("[Crops Sync API] Error response:", errorData);
      throw new Error(
        errorData.error || `HTTP ${response.status}: ${response.statusText}`,
      );
    }

    const result = await response.json();
    console.log("[Crops Sync API] Sync operation completed:");
    console.log(`[Crops Sync API] Crop ${result.crop_result?.operation}:`, result.crop_result);
    
    // DIAGNOSTIC: Verify that edited_date was actually updated in database
    if (result.crop_result?.data?.edited_date) {
      console.log(
        `[Crops Sync API] DIAGNOSTIC - Database edited_date after sync: ${result.crop_result.data.edited_date}`,
      );
      console.log(
        `[Crops Sync API] DIAGNOSTIC - Sent edited_date: ${finalEditedDate}`,
      );
      const datesMatch = new Date(result.crop_result.data.edited_date).getTime() === new Date(finalEditedDate).getTime();
      console.log(
        `[Crops Sync API] DIAGNOSTIC - Match: ${datesMatch ? 'YES' : 'NO (MISMATCH!)'}`,
      );
      if (!datesMatch) {
        console.warn(
          `[Crops Sync API] WARNING - Timestamp mismatch! DB: ${result.crop_result.data.edited_date}, Sent: ${finalEditedDate}`,
        );
      }
    } else {
      console.warn(
        `[Crops Sync API] WARNING - No edited_date in response data. Full response:`,
        result,
      );
    }
    
    // Handle case where items_summary might be undefined (e.g., when no books)
    if (result.items_summary) {
      console.log(`[Crops Sync API] Items - Inserted: ${result.items_summary.inserted}, Updated: ${result.items_summary.updated}, Deleted: ${result.items_summary.deleted || 0}, Skipped: ${result.items_summary.skipped || 0}`);
      
      // DIAGNOSTIC: Warn if no books were skipped but we expect strategic merge
      if (items.length > 0 && result.items_summary.skipped === 0 && result.items_summary.updated > 0) {
        console.warn(
          `[Crops Sync API] DIAGNOSTIC WARNING - Strategic merge may not be working: ${result.items_summary.updated} books updated, 0 skipped`,
        );
        console.warn(
          `[Crops Sync API] DIAGNOSTIC - This means the backend is updating all books regardless of timestamps`,
        );
        console.warn(
          `[Crops Sync API] DIAGNOSTIC - Check if backend is comparing last_edited timestamps correctly`,
        );
      }
    } else {
      console.log("[Crops Sync API] No items_summary in response (crop may have no books)");
      // Provide default items_summary structure for consistency
      result.items_summary = {
        total: 0,
        inserted: 0,
        updated: 0,
        deleted: 0,
      };
    }

    return result as CropSyncResponse;
  } catch (error) {
    console.error('[Crops Sync API] Error in sync operation:', error);
    throw error;
  }
};

/**
 * Fetches crops from the database
 * @param {string} serverlessUrl - The serverless URL from settings context
 * @returns {Promise<CropRecord[]>} A promise that resolves to an array of crop records
 * @throws Will throw an error if the request fails
 */
export const fetchCrops = async (serverlessUrl: string): Promise<CropRecord[]> => {
  const url = `${serverlessUrl}/crops`;

  console.log("[Crops API] Fetching crops from:", url);

  try {
    const response = await fetch(url);
    await handleApiError(response);

    const data = await response.json();

    if (data && data.error) {
      throw new Error(data.error);
    }

    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error('[Crops API] Error fetching crops:', error);
    throw error;
  }
};

/**
 * Fetches the count of crops
 * @param {string} serverlessUrl - The serverless URL from settings context
 * @returns {Promise<{ total: number; showing: number }>} A promise that resolves to count information
 * @throws Will throw an error if the request fails
 */
export const fetchCropsCount = async (
  serverlessUrl: string
): Promise<{ total: number; showing: number }> => {
  const url = `${serverlessUrl}/crops/count`;

  console.log("[Crops API] Fetching crops count from:", url);

  try {
    const response = await fetch(url);
    await handleApiError(response);

    const data = await response.json();

    if (data && data.error) {
      throw new Error(data.error);
    }

    return data;
  } catch (error) {
    console.error('[Crops API] Error fetching crops count:', error);
    throw error;
  }
};

/**
 * Deletes a crop from the database
 * @param {string} serverlessUrl - The serverless URL from settings context
 * @param {string} cropId - The crop ID to delete
 * @returns {Promise<CropDataWriteResponse>} A promise that resolves to the delete response
 * @throws Will throw an error if the request fails
 */
export const deleteCrop = async (
  serverlessUrl: string,
  cropId: string
): Promise<CropDataWriteResponse> => {
  const url = `${serverlessUrl}/crops/${encodeURIComponent(cropId)}`;

  console.log("[Crops API] Deleting crop:", cropId);

  try {
    const response = await fetch(url, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
    });

    if (!response.ok) {
      let errorData;
      try {
        errorData = await response.json();
      } catch (e) {
        errorData = { error: await response.text() };
      }
      throw new Error(
        errorData.error || `HTTP ${response.status}: ${response.statusText}`,
      );
    }

    const result = await response.json();
    console.log("[Crops API] Delete successful:", result);

    return result as CropDataWriteResponse;
  } catch (error) {
    console.error('[Crops API] Error deleting crop:', error);
    throw error;
  }
};

/**
 * Fetches all crops from the backend database
 * @param {string} serverlessUrl - The serverless URL from settings context
 * @param {boolean} [includeDeleted=false] - Whether to include deleted crops
 * @param {string} [gardenId] - Optional garden ID to filter crops
 * @returns {Promise<any[]>} A promise that resolves to an array of crop records
 * @throws Will throw an error if the request fails
 */
export const fetchCropsFromDatabase = async (
  serverlessUrl: string,
  includeDeleted: boolean = false,
  gardenId?: string,
  sinceTimestamp?: string,
): Promise<any[]> => {
  const queryParams = new URLSearchParams();
  if (includeDeleted) {
    queryParams.append("includeDeleted", "true");
  }
  if (gardenId) {
    queryParams.append("garden", gardenId);  // Changed from "gardenId" to "garden" to match backend
  }
  if (sinceTimestamp) {
    queryParams.append("since", sinceTimestamp);
  }

  const queryString = queryParams.toString();
  const url = `${serverlessUrl}/crops${queryString ? `?${queryString}` : ""}`;

  console.log("[Crops API] Fetching crops from database:", url);

  try {
    const response = await fetch(url);
    await handleApiError(response);

    const data = await response.json();

    if (data && data.error) {
      throw new Error(data.error);
    }

    const cropCount = Array.isArray(data) ? data.length : 0;
    const size = getApproxPayloadSize(data);
    console.log(`[Crops API] Successfully fetched ${cropCount} crops from database`);
    console.log("[Transfer Debug][DOWNLOAD][crops] Response summary:", {
      records: cropCount,
      approxPayloadChars: size.chars,
      approxPayloadKB: size.kb,
      sample: (Array.isArray(data) ? data : []).slice(0, 3).map((crop: any) => ({
        garden_id: crop?.garden_id,
        crop_id: crop?.crop_id,
        name: crop?.name,
        deleted: crop?.deleted,
        edited_date: crop?.edited_date,
      })),
    });

    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error('[Crops API] Error fetching crops from database:', error);
    throw error;
  }
};

/**
 * Fetches lightweight crop sync planning data from backend
 * Returns minimal fields (crop_id, last_changed, deleted) for change detection
 */
export const fetchCropsSyncPlan = async (
  serverlessUrl: string,
  includeDeleted: boolean = true,
  gardenId?: string,
  sinceTimestamp?: string,
): Promise<CropSyncPlanResponse> => {
  const queryParams = new URLSearchParams();
  queryParams.append("includeDeleted", includeDeleted ? "true" : "false");
  if (gardenId) {
    queryParams.append("garden", gardenId);
  }
  if (sinceTimestamp) {
    queryParams.append("since", sinceTimestamp);
  }

  const queryString = queryParams.toString();
  const url = `${serverlessUrl}/crops/sync-plan${queryString ? `?${queryString}` : ""}`;

  console.log("[Crops API] Fetching crops sync plan:", url);

  try {
    const response = await fetch(url);
    await handleApiError(response);

    const data = await response.json();

    if (data && data.error) {
      throw new Error(data.error);
    }

    const rows = Array.isArray(data?.data) ? data.data : [];
    const size = getApproxPayloadSize(data);

    console.log(`[Crops API] Successfully fetched sync plan for ${rows.length} crops`);
    console.log("[Transfer Debug][DOWNLOAD][crops sync-plan] Response summary:", {
      records: rows.length,
      approxPayloadChars: size.chars,
      approxPayloadKB: size.kb,
      server_time: data?.server_time || null,
      sample: rows.slice(0, 3),
    });

    return {
      success: data?.success === true,
      total: data?.total || rows.length,
      server_time: data?.server_time || new Date().toISOString(),
      data: rows,
    };
  } catch (error) {
    console.error('[Crops API] Error fetching crops sync plan:', error);
    throw error;
  }
};

/**
 * Fetches crop data (items) for a specific crop from the backend database
 * @param {string} serverlessUrl - The serverless URL from settings context
 * @param {string} cropId - The crop ID to fetch items for
 * @param {boolean} includeDeleted - Whether to include deleted items (for sync operations)
/**
 * Fetch crop items (books) from database for a specific crop
 * 
 * @param includeDeleted - Set to true during sync to receive deleted items (for tombstone handling)
 * @param sinceTimestamp - Optional ISO timestamp to only fetch items modified since this time (delta sync optimization)
 * @returns {Promise<any[]>} A promise that resolves to an array of crop data items
 * @throws Will throw an error if the request fails
 */
export const fetchCropItemsFromDatabase = async (
  serverlessUrl: string,
  cropId: string,
  includeDeleted: boolean = false,
  sinceTimestamp?: string,
): Promise<any[]> => {
  let url = `${serverlessUrl}/cropdata?crop_id=${encodeURIComponent(cropId)}${includeDeleted ? '&includeDeleted=true' : ''}`;
  
  // Add timestamp filter for delta sync
  if (sinceTimestamp) {
    url += `&since=${encodeURIComponent(sinceTimestamp)}`;
  }

  console.log(`[CropData API] Fetching items for crop: ${cropId} (includeDeleted: ${includeDeleted}, since: ${sinceTimestamp || 'N/A'})`);

  try {
    const response = await fetch(url);
    await handleApiError(response);

    const data = await response.json();

    if (data && data.error) {
      throw new Error(data.error);
    }

    const itemCount = Array.isArray(data) ? data.length : 0;
    const size = getApproxPayloadSize(data);
    console.log(`[CropData API] Successfully fetched ${itemCount} items for crop ${cropId}${sinceTimestamp ? ' (delta sync)' : ''}`);
    console.log("[Transfer Debug][DOWNLOAD][cropdata] Response summary:", {
      crop_id: cropId,
      records: itemCount,
      includeDeleted,
      sinceTimestamp: sinceTimestamp || null,
      approxPayloadChars: size.chars,
      approxPayloadKB: size.kb,
      sample: (Array.isArray(data) ? data : []).slice(0, 3).map(summarizeItem),
    });

    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error('[CropData API] Error fetching crop items from database:', error);
    throw error;
  }
};

/**
 * Fetches crop metadata and book items in a single request using the /crop-sync endpoint.
 * Replaces the separate fetchCropsFromDatabase + fetchCropItemsFromDatabase calls used in HarvestScreen sync.
 *
 * Returns null when the crop does not yet exist on the server (HTTP 404), allowing the caller to
 * treat a missing crop as an empty baseline (no remote metadata, no remote items) and proceed
 * with an upload-only sync.
 *
 * @param sinceTimestamp - When provided, only books with last_edited strictly after this timestamp
 *   are returned (delta sync). Pass undefined for a full item download.
 * @param includeDeleted - Pass true to include soft-deleted books (required during sync for
 *   correct tombstone propagation).
 */
export const fetchCropSyncData = async (
  serverlessUrl: string,
  cropId: string,
  includeDeleted: boolean = false,
  sinceTimestamp?: string,
): Promise<CropSyncGetResponse | null> => {
  const params = new URLSearchParams();
  if (includeDeleted) params.append('includeDeleted', 'true');
  if (sinceTimestamp) params.append('since', sinceTimestamp);

  const queryString = params.toString();
  const url = `${serverlessUrl}/crop-sync/${encodeURIComponent(cropId)}${queryString ? `?${queryString}` : ''}`;

  console.log(`[Crop Sync API] Fetching crop+books: ${url}`);

  try {
    const response = await fetch(url);

    // 404 means the crop has never been synced to the server — treat as empty baseline.
    if (response.status === 404) {
      console.log(`[Crop Sync API] Crop ${cropId} not found on server (404) — treating as new crop`);
      return null;
    }

    if (!response.ok) {
      let errorData;
      try { errorData = await response.json(); } catch { errorData = { error: await response.text() }; }
      throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`);
    }

    const data: CropSyncGetResponse = await response.json();

    const size = getApproxPayloadSize(data);
    console.log(`[Crop Sync API] Received crop "${data.crop?.name}" with ${data.books_count} book(s)${sinceTimestamp ? ' (delta)' : ' (full)'}`);
    console.log('[Transfer Debug][DOWNLOAD][crop-sync] Response summary:', {
      crop_id: cropId,
      crop_name: data.crop?.name,
      books: data.books_count,
      since: sinceTimestamp || null,
      approxPayloadChars: size.chars,
      approxPayloadKB: size.kb,
      sample: (data.books || []).slice(0, 3).map(summarizeItem),
    });

    return data;
  } catch (error) {
    console.error('[Crop Sync API] Error fetching crop sync data:', error);
    throw error;
  }
};

/**
 * Atomically writes garden (optional), crop metadata, and book items (optional) via the
 * /crop-sync/:crop_id POST endpoint. Replaces the three separate calls previously made in
 * HarvestScreen: upsertGardenToDatabase, writeCropToDatabase, writeCropDataDeltaToDatabase.
 *
 * Always uses sync_mode='delta' so that books NOT in the payload are left untouched on the
 * server — matching the existing partial-update strategy.
 *
 * Large delta uploads are split into requests of CROP_SYNC_CHUNK_SIZE books, sent in order
 * (the server accepts up to 20,000 per request, but smaller bodies avoid timeouts and huge
 * JSON payloads for big crops). Results are summed. If a chunk fails the error is thrown;
 * books from earlier chunks are already on the server and are simply skipped when re-sent
 * (the server ignores rows whose last_edited is not newer). 'full' mode is never chunked
 * because the server soft-deletes books missing from a full payload.
 *
 * @param cropMeta  - Crop metadata (name, type, image_url, dates, deleted, garden_id).
 *   This is the same CropPayload type used by writeCropToDatabase.
 * @param books     - Already-mapped CropDataPayload items (use mapBookToCropDataFormat before calling).
 *   Pass an empty array when there are no dirty books.
 * @param garden    - Optional garden object. Omit (pass undefined) when the garden is not dirty,
 *   avoiding an unnecessary round-trip write to the gardens table.
 */
export const CROP_SYNC_CHUNK_SIZE = 1500;

export const writeCropSyncData = async (
  serverlessUrl: string,
  cropId: string,
  cropMeta: CropPayload,
  books: CropDataPayload[],
  garden?: { garden_id: string; name: string | null; created_date?: string; edited_date?: string; deleted?: boolean },
  syncMode: 'full' | 'delta' = 'delta',
): Promise<CropSyncPostResponse> => {
  if (syncMode === 'delta' && books.length > CROP_SYNC_CHUNK_SIZE) {
    let combined = null as CropSyncPostResponse | null;
    for (let start = 0; start < books.length; start += CROP_SYNC_CHUNK_SIZE) {
      const chunk = books.slice(start, start + CROP_SYNC_CHUNK_SIZE);
      // Garden + crop metadata go with the first chunk; later chunks repeat the
      // crop metadata (unchanged) so each request is valid on its own.
      const result = await postCropSyncData(
        serverlessUrl,
        cropId,
        cropMeta,
        chunk,
        start === 0 ? garden : undefined,
        syncMode,
      );
      const prev: CropSyncPostResponse | null = combined;
      combined = prev
        ? {
            ...prev,
            books: {
              inserted: prev.books.inserted + (result.books?.inserted || 0),
              updated: prev.books.updated + (result.books?.updated || 0),
              deleted: prev.books.deleted + (result.books?.deleted || 0),
              skipped: prev.books.skipped + (result.books?.skipped || 0),
            },
            server_time: result.server_time,
          }
        : result;
    }
    return combined!;
  }
  return postCropSyncData(serverlessUrl, cropId, cropMeta, books, garden, syncMode);
};

const postCropSyncData = async (
  serverlessUrl: string,
  cropId: string,
  cropMeta: CropPayload,
  books: CropDataPayload[],
  garden?: { garden_id: string; name: string | null; created_date?: string; edited_date?: string; deleted?: boolean },
  syncMode: 'full' | 'delta' = 'delta',
): Promise<CropSyncPostResponse> => {
  const body: Record<string, unknown> = {
    sync_mode: syncMode,
    crop: {
      name: cropMeta.name,
      type: cropMeta.type,
      image_url: cropMeta.image_url,
      created_by: cropMeta.created_by ?? undefined,
      notes: cropMeta.notes ?? null,
      garden_id: cropMeta.garden_id,
      deleted: cropMeta.deleted ?? false,
      edited_date: cropMeta.edited_date,
      created_date: cropMeta.created_date,
      ...(cropMeta.cultivation ? { cultivation: cropMeta.cultivation } : {}),
    },
  };

  if (garden) {
    body.garden = garden;
  }

  if (books.length > 0) {
    body.books = books;
  }

  const size = getApproxPayloadSize(body);
  console.log(`[Crop Sync API] POSTing crop-sync for ${cropId}: ${books.length} book(s), garden=${garden ? garden.garden_id : 'omitted'}, mode=${syncMode}`);
  console.log('[Transfer Debug][UPLOAD][crop-sync] Payload summary:', {
    crop_id: cropId,
    books: books.length,
    has_garden: !!garden,
    sync_mode: syncMode,
    approxPayloadChars: size.chars,
    approxPayloadKB: size.kb,
    sample: books.slice(0, 3).map(summarizeItem),
  });

  const url = `${serverlessUrl}/crop-sync/${encodeURIComponent(cropId)}`;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      let errorData;
      try { errorData = await response.json(); } catch { errorData = { error: await response.text() }; }
      throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`);
    }

    const result: CropSyncPostResponse = await response.json();
    console.log(
      `[Crop Sync API] POST complete — crop: ${result.crop.operation}, books: inserted=${result.books.inserted} updated=${result.books.updated} deleted=${result.books.deleted} skipped=${result.books.skipped}`,
    );
    return result;
  } catch (error) {
    console.error('[Crop Sync API] Error in crop-sync POST:', error);
    throw error;
  }
};

// Re-export garden functions from gardens.ts
export {
  fetchGardensFromDatabase,
  upsertGardenToDatabase,
  deleteGardenFromDatabase,
  compareGardenDates,
  mapDatabaseGardenToGardenType,
  mergeGardensByLastEdited,
  uploadDirtyGardensToDatabase,
} from './gardens';

