import { Book, Crop, CropCultivation, CropRefreshResult } from "../../types/types";
import { SearchParams } from "../SavedCropsTypes";

// ─────────────────────────────────────────────────────────────────────────────
// CropState
//
// Holds the single currently-loaded crop and its working book list.
// `localBooks` is the mutable source-of-truth while a crop is open;
// `crop.books` is only populated at the persistence boundary (load / save).
// ─────────────────────────────────────────────────────────────────────────────
export interface CropState {
  /** Metadata for the loaded crop (id, name, type, image fields…). null when no crop is open. */
  crop: Omit<Crop, "books"> | null;
  /** Working mutable copy of the crop's books. */
  localBooks: Book[];
  /** True when localBooks or crop metadata differs from what is saved in SQLite. */
  hasChanges: boolean;
  /**
   * Monotonic counter bumped on every persisted edit. Autosave debounces on it
   * (a true trailing debounce) and SET_SAVED compares it so edits made while a
   * save is in flight keep `hasChanges` true.
   */
  changeVersion: number;
  /** True while an autosave (or forceSave) is writing to SQLite. */
  isSaving: boolean;
  /** Timestamp of the last successful SQLite save. */
  lastSaved: Date | null;
  /** Non-null when loadCrop fails. */
  loadError: string | null;
}

export const initialCropState: CropState = {
  crop: null,
  localBooks: [],
  hasChanges: false,
  changeVersion: 0,
  isSaving: false,
  lastSaved: null,
  loadError: null,
};

// ─────────────────────────────────────────────────────────────────────────────
// Crop context API — split into state / status / actions slices.
// useCrop() returns all three combined.
// ─────────────────────────────────────────────────────────────────────────────
/** Loaded crop data — changes on every book edit. */
export interface CropStateContextType {
  crop: Omit<Crop, "books"> | null;
  localBooks: Book[];
  loadError: string | null;
  /** IDs of crops with a refresh currently in flight. */
  refreshingCropIds: string[];
}

/** Save bookkeeping — changes around every autosave. */
export interface CropStatusContextType {
  hasChanges: boolean;
  isSaving: boolean;
  lastSaved: Date | null;
}

/** Combined view returned by useCrop(). */
export type CropContextType = CropStateContextType &
  CropStatusContextType &
  CropActionsContextType;

/** Stable action functions. */
export interface CropActionsContextType {
  // Lifecycle
  /** Load a crop (metadata + books) from SQLite into context.
   *  Pass `force: true` to bypass the same-crop guard and reload from storage.
   *  Resolves true when the crop is loaded (or already was), false when it
   *  could not be found or failed to load. */
  loadCrop: (cropId: string, gardenId: string, force?: boolean) => Promise<boolean>;
  /**
   * Load a crop from local storage first, then fallback to remote crop-sync fetch
   * when it does not exist locally. Returns true when a crop is resolved.
   */
  loadCropWithRemoteFallback: (
    cropId: string,
    gardenId: string,
    force?: boolean,
  ) => Promise<boolean>;
  /**
   * Flush any pending autosave then clear state.
   * Call when the user navigates away from the crop screen.
   */
  unloadCrop: () => Promise<void>;
  /**
   * Create a new crop in SQLite, load it into context, and emit an
   * `upsertCropEntry` event so GardenContext keeps its index in sync.
   */
  createAndLoadCrop: (
    gardenId: string,
    name: string,
    searchParams?: SearchParams,
    type?: string,
    initialBooks?: Book[],
    options?: { cultivation?: CropCultivation },
  ) => Promise<Crop>;

  // Metadata updates (mark `hasChanges = true`)
  updateCropMeta: (updates: Partial<Omit<Crop, "books" | "id">>) => void;
  /** Update a crop's name and/or type by ID without replacing the loaded crop. */
  updateCropMetaById: (
    cropId: string,
    updates: Partial<Pick<Crop, "name" | "type">>,
  ) => Promise<boolean>;
  /** Update tileTemplate and eagerly patch stateRef so forceSave() picks it up. */
  updateCropTileTemplate: (tileTemplate: Record<string, unknown> | null) => void;

  // Image
  /** Set localImageUri and mark imageNeedsUpload = true. */
  updateCropImage: (localUri: string | null) => void;
  /**
   * Store a remote URL that has already been uploaded (e.g. web immediate-upload path).
   * Clears localImageUri and sets imageNeedsUpload = false.
   */
  updateCropImageRemote: (remoteUrl: string) => void;
  /** Upload localImageUri to Firebase Storage, set remoteImageUrl, clear imageNeedsUpload. */
  uploadImage: () => Promise<{ success: boolean; remoteImageUrl?: string }>;

  // Book operations (each marks `hasChanges = true`, autosave fires ~5 s later)
  addBooks: (books: Book[]) => void;
  updateBook: (index: number, updates: Partial<Book>) => void;
  removeBook: (index: number) => void;
  /** Replace the entire localBooks array (e.g. after a bulk operation). */
  setBooks: (books: Book[]) => void;

  // ── Specific book mutation actions (safe for concurrent use) ─────────────
  /**
   * Merge `updates` onto the book with matching `_uniqueId`.
   * Pass `skipDirty: true` for computed/session-only fields (e.g. isOnLoan, loading flags)
   * that should not be persisted to SQLite.
   */
  updateBookByUniqueId: (
    uniqueId: string,
    updates: Partial<Book>,
    opts?: { skipDirty?: boolean },
  ) => void;
  /**
   * Apply patches to multiple books atomically in a single render cycle.
   * Matched books are marked dirty (saved by the next autosave) unless the
   * entry sets `skipDirty: true` (session-only fields such as loading flags).
   * Use this instead of looping `updateBookByUniqueId` to avoid incremental re-renders.
   */
  bulkUpdateBooks: (
    updates: {
      uniqueId: string;
      patch: Partial<Book>;
      skipDirty?: boolean;
    }[],
  ) => void;
  /**
   * Set `includeProcessing` on a specific set of books.
   * Pass `uniqueIds: null` to apply to all non-deleted books.
   */
  setSelectionForBooks: (uniqueIds: string[] | null, selected: boolean) => void;
  /** Soft-delete books by their `_uniqueId` (sets deleted:true, isDirty:true). */
  markBooksDeleted: (uniqueIds: string[]) => void;
  /** Undo a soft-delete by `_uniqueId` (sets deleted:false, isDirty:true). */
  restoreDeletedBooks: (uniqueIds: string[]) => void;

  // Save control
  /** Bypass the autosave debounce and write dirty books to SQLite immediately. */
  forceSave: () => Promise<void>;
  /**
   * Re-run the crop's saved cultivation criteria and update its books in place
   * (works whether or not the crop is currently loaded). New matches are added,
   * books that no longer match are soft-deleted, and by default user edits are
   * preserved. Pass `preserveUserEdits: false` to reset status / notes /
   * selection and restore deleted books so the crop looks freshly cultivated.
   * Throws `EmptyRefreshError` when the criteria now match nothing — retry with
   * `{ allowEmpty: true }` (and the same `preserveUserEdits`) after confirming.
   */
  refreshCrop: (
    cropId: string,
    gardenId: string,
    options?: { allowEmpty?: boolean; preserveUserEdits?: boolean },
  ) => Promise<CropRefreshResult>;
  /** Push the loaded crop + dirty books to the remote database API. */
  syncToDatabase: () => Promise<void>;
  /**
   * Write the currently-loaded crop to SQLite with all dirty flags cleared and
   * the given metadata overrides applied (e.g. isDirty:false, lastSyncedAt).
   *
   * Pass `books` when the caller has already computed a clean book list (e.g.
   * after a sync that removes soft-deleted entries).  When omitted, the
   * current `localBooks` are used with their isDirty flags cleared.
   *
   * Does NOT set `hasChanges = true` and does NOT re-arm the autosave
   * debounce — use this after a successful remote sync.
   */
  markCropSynced: (
    updates?: Partial<Omit<Crop, "books" | "id">>,
    books?: Book[],
  ) => Promise<void>;
}
