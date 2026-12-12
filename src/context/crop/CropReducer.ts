import { Book, Crop } from "../../types/types";
import { CropState, initialCropState } from "./CropTypes";

// ─────────────────────────────────────────────────────────────────────────────
// Action types
// ─────────────────────────────────────────────────────────────────────────────
export const CROP_ACTIONS = {
  LOAD_CROP: "LOAD_CROP",
  UNLOAD_CROP: "UNLOAD_CROP",
  UPDATE_CROP_META: "UPDATE_CROP_META",
  UPDATE_CROP_IMAGE: "UPDATE_CROP_IMAGE",
  SET_LOCAL_BOOKS: "SET_LOCAL_BOOKS",
  ADD_BOOKS: "ADD_BOOKS",
  UPDATE_BOOK: "UPDATE_BOOK",
  REMOVE_BOOK: "REMOVE_BOOK",
  // ── Specific book mutation actions (preferred over SET_LOCAL_BOOKS for single-book ops) ──
  /** Merge updates onto the book matching _uniqueId. skipDirty=true for computed fields. */
  UPDATE_BOOK_BY_UNIQUE_ID: "UPDATE_BOOK_BY_UNIQUE_ID",
  /** Set includeProcessing for a set of books (null uniqueIds = all non-deleted books). */
  SET_SELECTION: "SET_SELECTION",
  /** Soft-delete books by _uniqueId (sets deleted:true, isDirty:true). */
  MARK_DELETED: "MARK_DELETED",
  /** Undo a soft-delete by _uniqueId (sets deleted:false, isDirty:true). */
  RESTORE_DELETED: "RESTORE_DELETED",
  SET_HAS_CHANGES: "SET_HAS_CHANGES",
  SET_SAVING: "SET_SAVING",
  SET_SAVED: "SET_SAVED",
  SET_LOAD_ERROR: "SET_LOAD_ERROR",
  /**
   * Clears isDirty on all books after a successful persist.
   * Unlike SET_LOCAL_BOOKS, this does NOT set hasChanges = true,
   * so it won't re-arm the autosave debounce immediately after a save.
   */
  CLEAR_DIRTY_FLAGS: "CLEAR_DIRTY_FLAGS",
  /**
   * Clears isDirty only on the books with the given _uniqueIds.
   * Used when some books are deferred from a save cycle (e.g. still loading
   * cover), so their dirty flag is preserved for the next autosave cycle.
   */
  CLEAR_DIRTY_FLAGS_FOR_IDS: "CLEAR_DIRTY_FLAGS_FOR_IDS",
  /**
   * Atomically applies post-sync metadata to crop, replaces localBooks with
   * the provided clean books (or clears isDirty on existing books), and sets
   * hasChanges = false.  Does NOT set isDirty on any field, so the autosave
   * debounce is not re-armed.
   */
  MARK_SYNCED: "MARK_SYNCED",
  /**
   * Apply patches to multiple books in a single state update.
   * All matched books are marked dirty so they are flushed by the next autosave.
   * Use this instead of looping updateBookByUniqueId to avoid N incremental renders.
   */
  BULK_UPDATE_BOOKS: "BULK_UPDATE_BOOKS",
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// Action shapes
// ─────────────────────────────────────────────────────────────────────────────
export type CropAction =
  | {
      type: "LOAD_CROP";
      payload: { crop: Omit<Crop, "books">; books: Book[] };
    }
  | { type: "UNLOAD_CROP" }
  | { type: "UPDATE_CROP_META"; payload: Partial<Omit<Crop, "books" | "id">> }
  | {
      type: "UPDATE_CROP_IMAGE";
      payload: {
        localImageUri: string | null;
        imageNeedsUpload: boolean;
        remoteImageUrl?: string;
      };
    }
  | { type: "SET_LOCAL_BOOKS"; payload: Book[] }
  | { type: "ADD_BOOKS"; payload: Book[] }
  | { type: "UPDATE_BOOK"; payload: { index: number; updates: Partial<Book> } }
  | { type: "REMOVE_BOOK"; payload: number }
  | {
      type: "UPDATE_BOOK_BY_UNIQUE_ID";
      payload: { uniqueId: string; updates: Partial<Book>; skipDirty?: boolean };
    }
  | {
      type: "SET_SELECTION";
      /** null means all non-deleted books */
      payload: { uniqueIds: string[] | null; selected: boolean };
    }
  | { type: "MARK_DELETED"; payload: { uniqueIds: string[] } }
  | { type: "RESTORE_DELETED"; payload: { uniqueIds: string[] } }
  | { type: "SET_HAS_CHANGES"; payload: boolean }
  | { type: "SET_SAVING"; payload: boolean }
  | {
      type: "SET_SAVED";
      /**
       * `version` is the changeVersion captured when the save started. When
       * edits happened during the save, hasChanges stays true so autosave
       * runs again. Omit it to clear hasChanges unconditionally.
       */
      payload: { at: Date; version?: number };
    }
  | { type: "SET_LOAD_ERROR"; payload: string | null }
  | { type: "CLEAR_DIRTY_FLAGS" }
  | { type: "CLEAR_DIRTY_FLAGS_FOR_IDS"; payload: string[] }
  | {
      type: "MARK_SYNCED";
      payload: {
        meta: Partial<Omit<Crop, "books" | "id">>;
        /** Replacement book list. All books will have isDirty cleared. */
        books?: Book[];
      };
    }
  | {
      type: "BULK_UPDATE_BOOKS";
      payload: { updates: BookPatch[] };
    };

/** One entry of a BULK_UPDATE_BOOKS batch. */
export interface BookPatch {
  uniqueId: string;
  patch: Partial<Book>;
  /** Session-only fields (loading flags…): don't mark dirty or arm autosave. */
  skipDirty?: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Ensure every book in the array has a stable `_uniqueId`.
 * Books loaded from SQLite may not have one; this is the single place where
 * they are assigned so that all targeted reducer actions can locate them.
 */
function ensureUniqueIds(books: Book[]): Book[] {
  return books.map((b, i) =>
    b._uniqueId ? b : { ...b, _uniqueId: `loaded-${Date.now()}-${i}-${Math.random()}` },
  );
}

function touchCropMeta(
  crop: Omit<Crop, "books"> | null,
  editedAt: string,
): Omit<Crop, "books"> | null {
  if (!crop) return crop;
  return {
    ...crop,
    isDirty: true,
    lastEdited: editedAt,
  };
}

/**
 * Apply a persisted edit: sets hasChanges and bumps changeVersion so the
 * autosave debounce restarts.
 */
function markEdited(state: CropState, next: Partial<CropState>): CropState {
  return {
    ...state,
    ...next,
    hasChanges: true,
    changeVersion: state.changeVersion + 1,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Reducer
// ─────────────────────────────────────────────────────────────────────────────
export function cropReducer(state: CropState, action: CropAction): CropState {
  switch (action.type) {
    case CROP_ACTIONS.LOAD_CROP:
      return {
        ...initialCropState, // reset transient flags on fresh load
        // Keep the counter monotonic so an in-flight save from the previous
        // crop can never match a version of the new one.
        changeVersion: state.changeVersion,
        crop: action.payload.crop,
        localBooks: ensureUniqueIds(action.payload.books),
      };

    case CROP_ACTIONS.UNLOAD_CROP:
      return { ...initialCropState, changeVersion: state.changeVersion };

    case CROP_ACTIONS.UPDATE_CROP_META:
      if (!state.crop) return state;
      return markEdited(state, {
        crop: {
          ...state.crop,
          ...action.payload,
          isDirty: true,
          lastEdited: new Date().toISOString(),
        },
      });

    case CROP_ACTIONS.UPDATE_CROP_IMAGE:
      if (!state.crop) return state;
      return markEdited(state, {
        crop: {
          ...state.crop,
          localImageUri:
            action.payload.localImageUri ?? undefined,
          imageNeedsUpload: action.payload.imageNeedsUpload,
          remoteImageUrl:
            action.payload.remoteImageUrl ?? state.crop.remoteImageUrl,
          isDirty: true,
          lastEdited: new Date().toISOString(),
        },
      });

    case CROP_ACTIONS.SET_LOCAL_BOOKS:
      return markEdited(state, {
        crop: touchCropMeta(state.crop, new Date().toISOString()),
        localBooks: ensureUniqueIds(action.payload),
      });

    case CROP_ACTIONS.ADD_BOOKS: {
      const now = new Date().toISOString();
      const stamped = ensureUniqueIds(action.payload).map((b) => ({
        ...b,
        isDirty: true,
        isSynced: false,
        lastEdited: now,
      }));
      return markEdited(state, {
        crop: touchCropMeta(state.crop, now),
        localBooks: [...state.localBooks, ...stamped],
      });
    }

    case CROP_ACTIONS.UPDATE_BOOK: {
      if (action.payload.index < 0 || action.payload.index >= state.localBooks.length) {
        return state;
      }
      const books = [...state.localBooks];
      books[action.payload.index] = {
        ...books[action.payload.index],
        ...action.payload.updates,
        isDirty: true,
        isSynced: false,
        lastEdited: new Date().toISOString(),
      };
      return markEdited(state, {
        crop: touchCropMeta(state.crop, books[action.payload.index].lastEdited || new Date().toISOString()),
        localBooks: books,
      });
    }

    case CROP_ACTIONS.REMOVE_BOOK: {
      if (
        action.payload < 0 ||
        action.payload >= state.localBooks.length
      ) {
        return state;
      }
      const books = [...state.localBooks];
      const now = new Date().toISOString();
      books[action.payload] = {
        ...books[action.payload],
        deleted: true,
        isDirty: true,
        isSynced: false,
        lastEdited: now,
      };
      return markEdited(state, {
        crop: touchCropMeta(state.crop, now),
        localBooks: books,
      });
    }

    case CROP_ACTIONS.UPDATE_BOOK_BY_UNIQUE_ID: {
      const { uniqueId, updates, skipDirty } = action.payload;
      const now = new Date().toISOString();
      const index = state.localBooks.findIndex((b) => b._uniqueId === uniqueId);
      if (index < 0) return state;
      const books = state.localBooks.slice();
      const b = books[index];
      books[index] = skipDirty
        ? { ...b, ...updates }
        : { ...b, ...updates, isDirty: true, isSynced: false, lastEdited: now };
      if (skipDirty) return { ...state, localBooks: books };
      return markEdited(state, {
        crop: touchCropMeta(state.crop, now),
        localBooks: books,
      });
    }

    case CROP_ACTIONS.SET_SELECTION: {
      const { uniqueIds, selected } = action.payload;
      const idSet = uniqueIds ? new Set(uniqueIds) : null;
      const now = new Date().toISOString();
      const books = state.localBooks.map((b) => {
        const shouldChange = idSet ? idSet.has(b._uniqueId ?? "") : !b.deleted;
        if (!shouldChange) return b;
        return {
          ...b,
          includeProcessing: selected,
          isDirty: true,
          isSynced: false,
          lastEdited: now,
        };
      });
      return markEdited(state, {
        crop: touchCropMeta(state.crop, now),
        localBooks: books,
      });
    }

    case CROP_ACTIONS.MARK_DELETED: {
      const idSet = new Set(action.payload.uniqueIds);
      const now = new Date().toISOString();
      const books = state.localBooks.map((b) => {
        if (!idSet.has(b._uniqueId ?? "") || b.deleted) return b;
        return { ...b, deleted: true, isDirty: true, isSynced: false, lastEdited: now };
      });
      return markEdited(state, {
        crop: touchCropMeta(state.crop, now),
        localBooks: books,
      });
    }

    case CROP_ACTIONS.RESTORE_DELETED: {
      const idSet = new Set(action.payload.uniqueIds);
      const now = new Date().toISOString();
      const books = state.localBooks.map((b) => {
        if (!idSet.has(b._uniqueId ?? "") || !b.deleted) return b;
        return { ...b, deleted: false, isDirty: true, isSynced: false, lastEdited: now };
      });
      return markEdited(state, {
        crop: touchCropMeta(state.crop, now),
        localBooks: books,
      });
    }

    case CROP_ACTIONS.SET_HAS_CHANGES:
      return action.payload
        ? markEdited(state, {})
        : { ...state, hasChanges: false };

    case CROP_ACTIONS.SET_SAVING:
      return { ...state, isSaving: action.payload };

    case CROP_ACTIONS.SET_SAVED:
      return {
        ...state,
        isSaving: false,
        lastSaved: action.payload.at,
        hasChanges:
          action.payload.version === undefined
            ? false
            : state.changeVersion !== action.payload.version,
      };

    case CROP_ACTIONS.SET_LOAD_ERROR:
      return { ...state, loadError: action.payload };

    case CROP_ACTIONS.CLEAR_DIRTY_FLAGS:
      // Clear isDirty on saved books without setting hasChanges = true.
      // Called by _persist() after a successful SQLite write so the autosave
      // debounce is not re-armed by the cleanup dispatch.
      return {
        ...state,
        localBooks: state.localBooks.map((b) =>
          b.isDirty ? { ...b, isDirty: false } : b,
        ),
      };

    case CROP_ACTIONS.CLEAR_DIRTY_FLAGS_FOR_IDS: {
      // Clear isDirty only on the specified book IDs.
      // Books not in the list keep their dirty flag (e.g. deferred because
      // their cover lookup is still in progress).
      const idSet = new Set(action.payload);
      return {
        ...state,
        localBooks: state.localBooks.map((b) =>
          b.isDirty && b._uniqueId && idSet.has(b._uniqueId)
            ? { ...b, isDirty: false }
            : b,
        ),
      };
    }

    case CROP_ACTIONS.BULK_UPDATE_BOOKS: {
      const patchMap = new Map<string, BookPatch>();
      for (const entry of action.payload.updates) {
        const existing = patchMap.get(entry.uniqueId);
        patchMap.set(
          entry.uniqueId,
          existing
            ? {
                uniqueId: entry.uniqueId,
                patch: { ...existing.patch, ...entry.patch },
                // A persisted patch anywhere in the merge makes the book dirty.
                skipDirty: !!existing.skipDirty && !!entry.skipDirty,
              }
            : entry,
        );
      }
      if (patchMap.size === 0) return state;
      const now = new Date().toISOString();
      let anyPersisted = false;
      let anyMatched = false;
      const books = state.localBooks.map((b) => {
        const entry = b._uniqueId ? patchMap.get(b._uniqueId) : undefined;
        if (!entry) return b;
        anyMatched = true;
        if (entry.skipDirty) return { ...b, ...entry.patch };
        anyPersisted = true;
        return {
          ...b,
          ...entry.patch,
          isDirty: true,
          isSynced: false,
          lastEdited: now,
        };
      });
      if (!anyMatched) return state;
      if (!anyPersisted) return { ...state, localBooks: books };
      return markEdited(state, {
        crop: touchCropMeta(state.crop, now),
        localBooks: books,
      });
    }

    case CROP_ACTIONS.MARK_SYNCED: {
      if (!state.crop) return state;
      const sourceBooks = action.payload.books ?? state.localBooks;
      return {
        ...state,
        crop: {
          ...state.crop,
          isDirty: false,
          ...action.payload.meta,
        },
        // Only copy books whose flags actually change, so unchanged book
        // objects keep their identity (memoized rows skip re-rendering).
        localBooks: sourceBooks.map((b) =>
          b.isDirty === false && b.isSynced === true
            ? b
            : { ...b, isDirty: false, isSynced: true },
        ),
        hasChanges: false,
      };
    }

    default:
      return state;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Typed action creators
// ─────────────────────────────────────────────────────────────────────────────
export const cropActions = {
  loadCrop: (crop: Omit<Crop, "books">, books: Book[]): CropAction => ({
    type: "LOAD_CROP",
    payload: { crop, books },
  }),
  unloadCrop: (): CropAction => ({ type: "UNLOAD_CROP" }),
  updateCropMeta: (
    updates: Partial<Omit<Crop, "books" | "id">>,
  ): CropAction => ({
    type: "UPDATE_CROP_META",
    payload: updates,
  }),
  updateCropImage: (
    localImageUri: string | null,
    imageNeedsUpload: boolean,
    remoteImageUrl?: string,
  ): CropAction => ({
    type: "UPDATE_CROP_IMAGE",
    payload: { localImageUri, imageNeedsUpload, remoteImageUrl },
  }),
  setLocalBooks: (books: Book[]): CropAction => ({
    type: "SET_LOCAL_BOOKS",
    payload: books,
  }),
  addBooks: (books: Book[]): CropAction => ({
    type: "ADD_BOOKS",
    payload: books,
  }),
  updateBook: (index: number, updates: Partial<Book>): CropAction => ({
    type: "UPDATE_BOOK",
    payload: { index, updates },
  }),
  removeBook: (index: number): CropAction => ({
    type: "REMOVE_BOOK",
    payload: index,
  }),
  updateBookByUniqueId: (
    uniqueId: string,
    updates: Partial<Book>,
    skipDirty = false,
  ): CropAction => ({
    type: "UPDATE_BOOK_BY_UNIQUE_ID",
    payload: { uniqueId, updates, skipDirty },
  }),
  setSelection: (
    uniqueIds: string[] | null,
    selected: boolean,
  ): CropAction => ({
    type: "SET_SELECTION",
    payload: { uniqueIds, selected },
  }),
  markDeleted: (uniqueIds: string[]): CropAction => ({
    type: "MARK_DELETED",
    payload: { uniqueIds },
  }),
  restoreDeleted: (uniqueIds: string[]): CropAction => ({
    type: "RESTORE_DELETED",
    payload: { uniqueIds },
  }),
  setHasChanges: (value: boolean): CropAction => ({
    type: "SET_HAS_CHANGES",
    payload: value,
  }),
  setSaving: (value: boolean): CropAction => ({
    type: "SET_SAVING",
    payload: value,
  }),
  setSaved: (at: Date, version?: number): CropAction => ({
    type: "SET_SAVED",
    payload: { at, version },
  }),
  setLoadError: (error: string | null): CropAction => ({
    type: "SET_LOAD_ERROR",
    payload: error,
  }),
  clearDirtyFlags: (): CropAction => ({ type: "CLEAR_DIRTY_FLAGS" }),
  clearDirtyFlagsForIds: (uniqueIds: string[]): CropAction => ({
    type: "CLEAR_DIRTY_FLAGS_FOR_IDS",
    payload: uniqueIds,
  }),
  markSynced: (
    meta: Partial<Omit<Crop, "books" | "id">> = {},
    books?: Book[],
  ): CropAction => ({
    type: "MARK_SYNCED",
    payload: { meta, books },
  }),
  bulkUpdateBooks: (updates: BookPatch[]): CropAction => ({
    type: "BULK_UPDATE_BOOKS",
    payload: { updates },
  }),
};
