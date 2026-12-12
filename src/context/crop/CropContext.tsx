import React, {
  createContext,
  useContext,
  useReducer,
  useCallback,
  useRef,
  useState,
  useEffect,
  useMemo,
  ReactNode,
} from "react";

import { Book, Crop, CropCultivation, CropRefreshResult } from "../../types/types";
import { runCultivationRefresh } from "../../api/cultivationRefresh";
import { SearchParams } from "../SavedCropsTypes";
import { SavedCropsStorage } from "../SavedCropsStorage";
import { uploadCropImageGlobal } from "../../api/firebase/FirebaseService";
import {
  writeCropWithItemsToDatabase,
  fetchCropSyncData,
  mapDatabaseCropToCropType,
} from "../../api/cropdata";
import {
  fetchGardenById,
  mapDatabaseGardenToGardenType,
} from "../../api/gardens";
import { useSettings } from "../EndpointSettings";
import { useUser } from "../UserContext";
import { useAutosave } from "../../HarvestScreen/hooks/useAutosave";
import { makeSyntheticBooks } from "../../dev/makeSyntheticCrop";

import {
  CropActionsContextType,
  CropContextType,
  CropStateContextType,
  CropStatusContextType,
  initialCropState,
} from "./CropTypes";
import { cropActions, cropReducer } from "./CropReducer";
import { cropToIndexEntry } from "../garden/GardenTypes";
import { useGarden } from "../garden/GardenContext";
import { DEFAULT_CROP_TYPE, normalizeCropType } from "../../utils/cropType";

// ─────────────────────────────────────────────────────────────────────────────
// The crop context is split three ways so components only re-render for the
// slice they read:
//  - state:   the loaded crop + books (changes on every edit)
//  - status:  save bookkeeping (changes on every autosave)
//  - actions: stable functions (practically never changes)
const CropStateCtx = createContext<CropStateContextType | undefined>(undefined);
const CropStatusCtx = createContext<CropStatusContextType | undefined>(
  undefined,
);
const CropActionsCtx = createContext<CropActionsContextType | undefined>(
  undefined,
);
const AUTOSAVE_DELAY_MS = 5000;
/** Longest edits may wait unsaved while the user keeps editing. */
const AUTOSAVE_MAX_WAIT_MS = 20000;

// ─────────────────────────────────────────────────────────────────────────────
// Provider
// ─────────────────────────────────────────────────────────────────────────────
export function CropProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(cropReducer, initialCropState);
  const { serverlessUrl } = useSettings();
  const { user } = useUser();
  const {
    activeGardenId,
    upsertCropEntry,
    changeGarden,
    renameCrop: renameCropInGarden,
  } = useGarden();

  // Keep ref to activeGardenId so async callbacks always read the latest value
  const gardenIdRef = useRef(activeGardenId);
  gardenIdRef.current = activeGardenId;

  // Keep ref to state so _persist always reads the latest committed state,
  // even when called synchronously right after a dispatch (before React re-renders).
  const stateRef = useRef(state);
  stateRef.current = state;

  // True after unloadCrop dispatches UNLOAD_CROP (or queues it) but before the
  // next loadCrop call has started its SQLite read.  loadCrop clears this flag
  // once it decides to proceed, so it must NOT be reset inside unloadCrop.
  // This breaks the race where createAndLoadCrop pre-populates stateRef with
  // the new crop, the effect cleanup calls unloadCrop (clears state on next
  // render), and loadCrop's guard mis-fires because stateRef still looks loaded.
  const pendingUnloadRef = useRef(false);

  // Book objects known to match what is in local storage. The reducer creates
  // a new object for every book it changes and keeps the rest, so "dirty and
  // not in this set" means "changed since it was last written". Autosave then
  // writes only those books, instead of every book still awaiting a server
  // sync on every cycle.
  const persistedBooksRef = useRef<WeakSet<Book>>(new WeakSet());
  // Set when a crop is (re)loaded from storage; the effect below then marks
  // the freshly loaded book objects as persisted.
  const freshLoadRef = useRef(false);
  const dispatchLoad = useCallback(
    (meta: Omit<Crop, "books">, books: Book[]) => {
      freshLoadRef.current = true;
      dispatch(cropActions.loadCrop(meta, books));
    },
    [],
  );
  useEffect(() => {
    if (!freshLoadRef.current) return;
    freshLoadRef.current = false;
    persistedBooksRef.current = new WeakSet(state.localBooks);
  }, [state.localBooks]);

  // Crops with a refresh in flight (ref guards re-entry; state drives spinners).
  const refreshingRef = useRef<Set<string>>(new Set());
  const [refreshingCropIds, setRefreshingCropIds] = useState<string[]>([]);

  // ── Internal save ─────────────────────────────────────────────────────────

  /**
   * Write dirty books (and crop metadata) to SQLite.
   * Used by both the autosave debounce and forceSave().
   *
   * @param force When true (forceSave / unmount), save ALL dirty books
   *   including those whose cover lookup is still in progress.
   *   When false (normal autosave), defer books with isLoadingCover=true
   *   to the next autosave cycle so each book is written once with its
   *   completed cover data rather than twice (once mid-lookup, once after).
   */
  const _persist = useCallback(
    async (force = false) => {
      const { crop, localBooks, changeVersion } = stateRef.current;
      if (!crop) return;

      const gardenId = gardenIdRef.current;
      if (!gardenId) return;

      const persisted = persistedBooksRef.current;
      dispatch(cropActions.setSaving(true));
      try {
        const dirtyBooks = localBooks.filter(
          (b) =>
            (b.isDirty === true || b.deleted === true) &&
            // Already written in this exact state — nothing to do.
            !persisted.has(b) &&
            // During normal autosave, defer books whose cover lookup is still
            // in-flight. They keep isDirty:true for the next cycle.
            (force || !b.isLoadingCover),
        );
        // Books mid-cover-lookup are deferred to the next autosave cycle.
        // They keep isDirty: true so forceSave() can still write them, and
        // when the cover arrives handleBookPersistUpdate will set hasChanges=true
        // again, re-arming the debounce for the next cycle.

        if (dirtyBooks.length > 0) {
          await SavedCropsStorage.saveDirtyBooks(crop.id, dirtyBooks);
          dirtyBooks.forEach((b) => persisted.add(b));
        }

        // Persist crop metadata (name, type, image fields, etc.) only — the
        // changed books were written above, so don't rewrite them again.
        // Storage now matches localBooks unless a book was deferred above, so
        // the active count can be cached on the crop row (web crop index).
        const anyDeferred =
          !force &&
          localBooks.some(
            (b) =>
              (b.isDirty === true || b.deleted === true) &&
              !persisted.has(b) &&
              b.isLoadingCover,
          );
        let activeBookCount: number | undefined;
        if (!anyDeferred) {
          activeBookCount = 0;
          for (const b of localBooks) if (!b.deleted) activeBookCount++;
        }
        await SavedCropsStorage.saveCropMeta(
          {
            ...crop,
            type: normalizeCropType(crop.type, DEFAULT_CROP_TYPE),
          },
          gardenId,
          activeBookCount,
        );

        // Keep GardenContext crop index in sync
        upsertCropEntry(cropToIndexEntry({ ...crop, books: localBooks }));

        // NOTE: We intentionally do NOT clear isDirty here.
        // isDirty is the upload-to-server flag and is only cleared by MARK_SYNCED
        // after a successful remote sync (performSyncOperation → markCropSynced).
        // Setting hasChanges=false (via setSaved) is enough to disarm the autosave
        // debounce without wiping the flag that the sync phase depends on.
        // Passing the version keeps hasChanges true if edits landed while
        // this save was running, so autosave goes round again.
        dispatch(cropActions.setSaved(new Date(), changeVersion));
      } catch (err) {
        dispatch(cropActions.setSaving(false));
        throw err;
      }
    },
    [upsertCropEntry],
  );

  // ── Autosave ──────────────────────────────────────────────────────────────

  const autosave = useCallback(() => _persist(false), [_persist]);
  useAutosave({
    changeVersion: state.changeVersion,
    hasChanges: state.hasChanges,
    onSave: autosave,
    delay: AUTOSAVE_DELAY_MS,
    maxWait: AUTOSAVE_MAX_WAIT_MS,
    enabled: !!state.crop,
  });

  // ── Public API ────────────────────────────────────────────────────────────

  const loadCrop = useCallback(
    async (cropId: string, gardenId: string, force = false): Promise<boolean> => {
      // If this crop is already loaded AND no unload is pending, skip the SQLite
      // reload.  This prevents GardenContext / navigation events from replacing
      // localBooks (and losing in-flight ISBN/cover enrichment) when the same
      // crop is still active.
      //
      // We must NOT skip when pendingUnloadRef is true: that means unloadCrop()
      // was called just before this (React runs the cleanup synchronously before
      // the new effect).  The UNLOAD_CROP dispatch it queued will clear
      // state.crop on the next render, so we must reload from SQLite now even
      // though stateRef still shows the old crop.
      //
      // When `force` is true (e.g. after a GardenScreen sync writes merged data
      // to SQLite), always reload so in-memory state reflects the latest storage.
      if (
        !force &&
        !pendingUnloadRef.current &&
        stateRef.current.crop?.id === cropId
      )
        return true;
      pendingUnloadRef.current = false; // Consume the flag — we're loading now

      dispatch(cropActions.setLoadError(null));
      dispatch(cropActions.setSaving(false));
      try {
        // First try the fast, queue-safe single-crop loader.  This serialises the
        // read behind any in-progress saveCrop transaction so we never see a
        // half-committed write (which would return 0 books on a freshly created
        // crop).  It also avoids loading every other crop in the garden.
        // loadCropById works on both native (SQLite) and web (IndexedDB), so
        // there is no need to fall back to loading every crop in the garden.
        const found = await SavedCropsStorage.loadCropById(cropId, gardenId);

        if (!found) {
          dispatch(cropActions.setLoadError(`Crop ${cropId} not found.`));
          return false;
        }
        const { books, ...meta } = found;
        dispatchLoad(meta, books);
        return true;
      } catch (err: any) {
        dispatch(
          cropActions.setLoadError(err?.message ?? "Failed to load crop."),
        );
        return false;
      }
    },
    [dispatchLoad],
  );

  const loadCropWithRemoteFallback = useCallback(
    async (
      cropId: string,
      gardenId: string,
      force = false,
    ): Promise<boolean> => {
      // First attempt local load.
      await loadCrop(cropId, gardenId, force);

      const loadedLocally = stateRef.current.crop?.id === cropId;
      if (loadedLocally) {
        return true;
      }

      if (!serverlessUrl) {
        return false;
      }

      try {
        const remote = await fetchCropSyncData(serverlessUrl, cropId, true);
        if (!remote?.crop) {
          return false;
        }

        const remoteGardenId = remote.crop.garden_id || gardenId;
        if (remoteGardenId !== gardenId) {
          console.warn(
            `[CropContext] Shared crop garden mismatch: expected ${gardenId}, got ${remoteGardenId}`,
          );
        }

        try {
          const remoteGarden = await fetchGardenById(
            serverlessUrl,
            remoteGardenId,
            true,
          );
          if (remoteGarden) {
            const mappedGarden = mapDatabaseGardenToGardenType(remoteGarden);
            await changeGarden(remoteGardenId, mappedGarden.name, {
              intent: "shared-link",
            });
          }
        } catch (gardenError) {
          console.warn(
            `[CropContext] Failed to materialize shared garden ${remoteGardenId}:`,
            gardenError,
          );
        }

        const mapped = mapDatabaseCropToCropType(
          remote.crop,
          remote.books || [],
        );
        const hydrated: Crop = {
          ...mapped,
          type: normalizeCropType(mapped.type, DEFAULT_CROP_TYPE),
          isDirty: false,
          isLocalOnly: false,
          lastSyncedAt: mapped.lastEdited || new Date().toISOString(),
        };

        await SavedCropsStorage.saveCrop(hydrated, remoteGardenId);
        upsertCropEntry(cropToIndexEntry(hydrated));

        const { books, ...meta } = hydrated;
        dispatchLoad(meta, books);
        return true;
      } catch (error: any) {
        dispatch(
          cropActions.setLoadError(
            error?.message ?? "Failed to load shared crop from server.",
          ),
        );
        return false;
      }
    },
    [changeGarden, loadCrop, serverlessUrl, upsertCropEntry, dispatchLoad],
  );

  const unloadCrop = useCallback(async () => {
    // Set flag before ANY async work so loadCrop can detect the pending unload
    // even in the synchronous (hasChanges=false) path.  The flag is intentionally
    // NOT reset here — loadCrop resets it when it decides to proceed with loading.
    pendingUnloadRef.current = true;
    // Flush any pending autosave before clearing context
    if (stateRef.current.hasChanges && stateRef.current.crop) {
      try {
        // Force-save on unload so all dirty books (including mid-cover-lookup)
        // are written before the context is cleared.
        await _persist(true);
      } catch (err) {
        console.warn("[CropContext] Flush on unload failed:", err);
      }
    }
    dispatch(cropActions.unloadCrop());
  }, [_persist]);

  const createAndLoadCrop = useCallback(
    async (
      gardenId: string,
      name: string,
      searchParams?: SearchParams,
      type?: string,
      initialBooks: Book[] = [],
      options?: { cultivation?: CropCultivation },
    ): Promise<Crop> => {
      const cropType = normalizeCropType(
        type ?? searchParams?.source,
        DEFAULT_CROP_TYPE,
      );
      const now = new Date().toISOString();

      const newCrop: Crop = {
        id: Date.now().toString(),
        name,
        books: initialBooks.map((b) => ({
          ...b,
          lastEdited: b.lastEdited ?? now,
          isDirty: true,
        })),
        dateCreated: now,
        lastEdited: now,
        type: cropType,
        searchParams,
        cultivation: options?.cultivation,
        isDirty: true,
        isLocalOnly: true,
        isDeleted: false,
        // Ownership — set when a user is logged in
        createdBy: user?.userId,
        createdByName: user?.displayName,
        lastEditedBy: user?.userId,
        lastEditedByName: user?.displayName,
      };

      await SavedCropsStorage.saveCrop(newCrop, gardenId);

      // Register in GardenContext index
      upsertCropEntry(cropToIndexEntry(newCrop));

      // Load into CropContext
      const { books, ...meta } = newCrop;
      dispatchLoad(meta, books);

      return newCrop;
    },
    [upsertCropEntry, user, dispatchLoad],
  );

  // DEV ONLY (web): window.__createSyntheticCrop(n) creates and opens an
  // n-book crop in the active garden for performance testing.
  useEffect(() => {
    if (!__DEV__ || typeof window === "undefined") return;
    (window as any).__createSyntheticCrop = async (count = 2000) => {
      const gardenId = gardenIdRef.current;
      if (!gardenId) throw new Error("No active garden.");
      const crop = await createAndLoadCrop(
        gardenId,
        `Synthetic ${count.toLocaleString()} (${new Date().toLocaleTimeString()})`,
        undefined,
        undefined,
        makeSyntheticBooks(count),
      );
      return crop.id;
    };
    return () => {
      delete (window as any).__createSyntheticCrop;
    };
  }, [createAndLoadCrop]);

  const updateCropMeta = useCallback(
    (updates: Partial<Omit<Crop, "books" | "id">>) => {
      const normalizedUpdates =
        updates.type !== undefined
          ? {
              ...updates,
              type: normalizeCropType(updates.type, DEFAULT_CROP_TYPE),
            }
          : updates;

      // Stamp the current user as the last editor whenever metadata changes
      const withEditor: Partial<Omit<Crop, "books" | "id">> = user
        ? {
            ...normalizedUpdates,
            lastEditedBy: user.userId,
            lastEditedByName: user.displayName,
          }
        : normalizedUpdates;
      dispatch(cropActions.updateCropMeta(withEditor));
    },
    [user],
  );

  const updateCropMetaById = useCallback(
    async (
      cropId: string,
      updates: Partial<Pick<Crop, "name" | "type">>,
    ): Promise<boolean> => {
      const loaded = stateRef.current.crop;
      if (loaded?.id === cropId) {
        updateCropMeta(updates);

        // Mirror into stateRef so the immediate persist below sees the new
        // values (dispatch is not reflected until the next render).
        const mirrored: typeof loaded = {
          ...loaded,
          ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
          ...(updates.type !== undefined
            ? { type: normalizeCropType(updates.type, DEFAULT_CROP_TYPE) }
            : {}),
          isDirty: true,
          lastEdited: new Date().toISOString(),
          ...(user
            ? {
                lastEditedBy: user.userId,
                lastEditedByName: user.displayName,
              }
            : {}),
        };
        stateRef.current = {
          ...stateRef.current,
          crop: mirrored,
          hasChanges: true,
          changeVersion: stateRef.current.changeVersion + 1,
        };

        // Update the garden index right away so the UI reflects the change,
        // then persist to storage without waiting for the autosave debounce.
        upsertCropEntry(
          cropToIndexEntry({ ...mirrored, books: stateRef.current.localBooks }),
        );
        try {
          await _persist(true);
          return true;
        } catch (err) {
          console.error("[CropContext] updateCropMetaById persist failed", err);
          return false;
        }
      }

      return renameCropInGarden(cropId, updates);
    },
    [renameCropInGarden, updateCropMeta, upsertCropEntry, _persist, user],
  );

  const updateCropImage = useCallback((localUri: string | null) => {
    dispatch(cropActions.updateCropImage(localUri, true));
    // Eagerly mirror the change into stateRef so that forceSave() called
    // synchronously right after (before the next render) reads the new URI.
    if (stateRef.current.crop) {
      stateRef.current = {
        ...stateRef.current,
        crop: {
          ...stateRef.current.crop,
          localImageUri: localUri ?? undefined,
          imageNeedsUpload: true,
        },
        hasChanges: true,
        changeVersion: stateRef.current.changeVersion + 1,
      };
    }
  }, []);

  const updateCropTileTemplate = useCallback(
    (tileTemplate: Record<string, unknown> | null) => {
      dispatch(
        cropActions.updateCropMeta({ tileTemplate: tileTemplate ?? undefined }),
      );
      // Eagerly mirror into stateRef so forceSave() called synchronously picks it up.
      if (stateRef.current.crop) {
        stateRef.current = {
          ...stateRef.current,
          crop: {
            ...stateRef.current.crop,
            tileTemplate: tileTemplate ?? undefined,
          },
          hasChanges: true,
          changeVersion: stateRef.current.changeVersion + 1,
        };
      }
    },
    [],
  );

  /**
   * Store an already-uploaded remote URL (web immediate-upload path).
   * Clears localImageUri and imageNeedsUpload so the data URI is never
   * written to IndexedDB and the bulk-upload sync skips the upload step.
   */
  const updateCropImageRemote = useCallback((remoteUrl: string) => {
    dispatch(cropActions.updateCropImage(null, false, remoteUrl));
    // Eagerly mirror into stateRef so forceSave() (called synchronously before
    // the next render) writes the correct values to IDB.
    // lastEdited must be set here — the reducer also sets it, but dispatch is
    // async and stateRef won't reflect it until after the next render, which is
    // after forceSave() has already run.
    // isDirty:true ensures the bulk-upload sync plan includes this crop even
    // though imageNeedsUpload is false (the image is already on Firebase).
    if (stateRef.current.crop) {
      const now = new Date().toISOString();
      stateRef.current = {
        ...stateRef.current,
        crop: {
          ...stateRef.current.crop,
          localImageUri: undefined,
          imageNeedsUpload: false,
          remoteImageUrl: remoteUrl,
          lastEdited: now,
          isDirty: true,
        },
        hasChanges: true,
        changeVersion: stateRef.current.changeVersion + 1,
      };
    }
  }, []);

  const uploadImage = useCallback(async () => {
    const { crop } = stateRef.current;
    if (!crop?.localImageUri) return { success: false };
    try {
      // uploadCropImageGlobal(docId, cropId, uri) returns the remote URL string
      const gardenId = gardenIdRef.current ?? "";
      const remoteUrl = await uploadCropImageGlobal(
        gardenId,
        crop.id,
        crop.localImageUri,
      );
      dispatch(
        cropActions.updateCropImage(crop.localImageUri, false, remoteUrl),
      );
      return { success: true, remoteImageUrl: remoteUrl };
    } catch (err: any) {
      console.error("[CropContext] uploadImage error:", err);
      return { success: false };
    }
  }, []);

  const addBooks = useCallback((books: Book[]) => {
    dispatch(cropActions.addBooks(books));
  }, []);

  const updateBook = useCallback((index: number, updates: Partial<Book>) => {
    dispatch(cropActions.updateBook(index, updates));
  }, []);

  const removeBook = useCallback((index: number) => {
    dispatch(cropActions.removeBook(index));
  }, []);

  const setBooks = useCallback((books: Book[]) => {
    dispatch(cropActions.setLocalBooks(books));
  }, []);

  const updateBookByUniqueId = useCallback(
    (
      uniqueId: string,
      updates: Partial<Book>,
      opts?: { skipDirty?: boolean },
    ) => {
      dispatch(
        cropActions.updateBookByUniqueId(uniqueId, updates, opts?.skipDirty),
      );
    },
    [],
  );

  const bulkUpdateBooks = useCallback(
    (updates: { uniqueId: string; patch: Partial<Book> }[]) => {
      dispatch(cropActions.bulkUpdateBooks(updates));
    },
    [],
  );

  const setSelectionForBooks = useCallback(
    (uniqueIds: string[] | null, selected: boolean) => {
      dispatch(cropActions.setSelection(uniqueIds, selected));
    },
    [],
  );

  const markBooksDeleted = useCallback((uniqueIds: string[]) => {
    dispatch(cropActions.markDeleted(uniqueIds));
  }, []);

  const restoreDeletedBooks = useCallback((uniqueIds: string[]) => {
    dispatch(cropActions.restoreDeleted(uniqueIds));
  }, []);

  const forceSave = useCallback(async () => {
    await _persist(true);
  }, [_persist]);

  const refreshCrop = useCallback(
    async (
      cropId: string,
      gardenId: string,
      options: { allowEmpty?: boolean; preserveUserEdits?: boolean } = {},
    ): Promise<CropRefreshResult> => {
      if (!serverlessUrl) {
        throw new Error("No server is configured, so this crop can't be refreshed.");
      }
      if (refreshingRef.current.has(cropId)) {
        throw new Error("This crop is already being refreshed.");
      }

      refreshingRef.current.add(cropId);
      setRefreshingCropIds(Array.from(refreshingRef.current));

      const isLoaded = () => stateRef.current.crop?.id === cropId;
      let stored: Crop | null = null;
      const loadStored = async (): Promise<Crop> => {
        if (!stored) {
          // loadCropById works on native and web, so no full-garden fallback.
          stored = await SavedCropsStorage.loadCropById(cropId, gardenId);
        }
        if (!stored) throw new Error("Crop not found.");
        return stored;
      };

      try {
        const cultivation = isLoaded()
          ? stateRef.current.crop?.cultivation
          : (await loadStored()).cultivation;
        if (!cultivation) {
          throw new Error("This crop has no cultivation criteria to refresh.");
        }

        // Whether the merge was computed from the open crop or from storage.
        let mergedFromLoaded = false;
        const refreshed = await runCultivationRefresh(
          serverlessUrl,
          cultivation,
          async () => {
            mergedFromLoaded = isLoaded();
            return mergedFromLoaded
              ? stateRef.current.localBooks
              : (await loadStored()).books;
          },
          options,
        );

        const now = new Date().toISOString();
        const editor = user
          ? { lastEditedBy: user.userId, lastEditedByName: user.displayName }
          : {};

        if (mergedFromLoaded && isLoaded() && stateRef.current.crop) {
          dispatch(cropActions.setLocalBooks(refreshed.books));
          dispatch(
            cropActions.updateCropMeta({
              cultivation: refreshed.cultivation,
              ...editor,
            }),
          );
          // Mirror into stateRef so the immediate persist below sees the new
          // values (dispatch is not reflected until the next render).
          stateRef.current = {
            ...stateRef.current,
            crop: {
              ...stateRef.current.crop,
              cultivation: refreshed.cultivation,
              isDirty: true,
              lastEdited: now,
              ...editor,
            },
            localBooks: refreshed.books,
            hasChanges: true,
            // setLocalBooks + updateCropMeta each bump the version once.
            changeVersion: stateRef.current.changeVersion + 2,
          };
          await _persist(true);
        } else {
          const base = await loadStored();
          const updated: Crop = {
            ...base,
            books: refreshed.books,
            cultivation: refreshed.cultivation,
            isDirty: true,
            lastEdited: now,
            ...editor,
          };
          await SavedCropsStorage.saveCrop(updated, gardenId, true);
          upsertCropEntry(cropToIndexEntry(updated));
        }

        return refreshed.result;
      } finally {
        refreshingRef.current.delete(cropId);
        setRefreshingCropIds(Array.from(refreshingRef.current));
      }
    },
    [serverlessUrl, user, _persist, upsertCropEntry],
  );

  const markCropSynced = useCallback(
    async (
      updates: Partial<Omit<Crop, "books" | "id">> = {},
      books?: Book[],
    ) => {
      const { crop, localBooks } = stateRef.current;
      if (!crop) return;
      const gardenId = gardenIdRef.current;
      if (!gardenId) return;

      const now = new Date().toISOString();
      const finalMeta: Omit<Crop, "books"> = {
        ...crop,
        type: normalizeCropType(crop.type, DEFAULT_CROP_TYPE),
        isDirty: false,
        isLocalOnly: false,
        lastSyncedAt: now,
        ...(updates.type !== undefined
          ? {
              ...updates,
              type: normalizeCropType(updates.type, DEFAULT_CROP_TYPE),
            }
          : updates),
      };

      // Use caller-supplied books (clean, post-sync), or clear isDirty on
      // current localBooks if no replacement list was provided.
      const booksToSave = books ?? localBooks;
      const cleanBooks = booksToSave.map((b) =>
        b.isDirty ? { ...b, isDirty: false } : b,
      );

      const fullCrop: Crop = { ...finalMeta, books: cleanBooks };

      // Full (non-dirty-only) save so all books are written with isDirty:false
      await SavedCropsStorage.saveCrop(fullCrop, gardenId);
      // Every book is now on disk as-is; MARK_SYNCED may still copy some of
      // them to flip isSynced, which only changes session flags.
      const persisted = new WeakSet<Book>(cleanBooks);
      persistedBooksRef.current = persisted;

      // Keep the GardenContext index current
      upsertCropEntry(cropToIndexEntry(fullCrop));

      // Rehydrate in-memory state atomically.  hasChanges is set to false
      // so the autosave debounce is NOT re-armed.
      dispatch(cropActions.markSynced(updates, cleanBooks));
    },
    [upsertCropEntry],
  );

  const syncToDatabase = useCallback(async () => {
    const { crop, localBooks } = stateRef.current;
    if (!crop || !serverlessUrl) return;

    const gardenId = gardenIdRef.current;
    dispatch(cropActions.setSaving(true));
    try {
      await writeCropWithItemsToDatabase(
        serverlessUrl,
        crop.id,
        crop.name,
        normalizeCropType(crop.type, DEFAULT_CROP_TYPE),
        crop.remoteImageUrl ?? undefined,
        localBooks.filter((b) => !b.deleted),
        crop.isDeleted ?? false,
        crop.lastEdited ?? undefined,
        crop.dateCreated,
        gardenId ?? undefined,
      );

      const now = new Date().toISOString();
      // Use MARK_SYNCED (not UPDATE_CROP_META) so we don't re-stamp lastEdited
      // or re-arm the autosave debounce after a successful remote push.
      dispatch(
        cropActions.markSynced({
          isDirty: false,
          isLocalOnly: false,
          lastSyncedAt: now,
        }),
      );

      // Update GardenContext index entry
      upsertCropEntry(
        cropToIndexEntry({
          ...crop,
          books: localBooks,
          isDirty: false,
          isLocalOnly: false,
          lastSyncedAt: now,
        }),
      );

      dispatch(cropActions.setSaved(new Date()));
    } catch (err) {
      dispatch(cropActions.setSaving(false));
      throw err;
    }
  }, [serverlessUrl, upsertCropEntry]);

  // ── Context values ────────────────────────────────────────────────────────
  const stateValue = useMemo<CropStateContextType>(
    () => ({
      crop: state.crop,
      localBooks: state.localBooks,
      loadError: state.loadError,
      refreshingCropIds,
    }),
    [state.crop, state.localBooks, state.loadError, refreshingCropIds],
  );

  const statusValue = useMemo<CropStatusContextType>(
    () => ({
      hasChanges: state.hasChanges,
      isSaving: state.isSaving,
      lastSaved: state.lastSaved,
    }),
    [state.hasChanges, state.isSaving, state.lastSaved],
  );

  const actionsValue = useMemo<CropActionsContextType>(
    () => ({
      loadCrop,
      loadCropWithRemoteFallback,
      unloadCrop,
      createAndLoadCrop,
      updateCropMeta,
      updateCropMetaById,
      updateCropTileTemplate,
      updateCropImage,
      updateCropImageRemote,
      uploadImage,
      addBooks,
      updateBook,
      removeBook,
      setBooks,
      updateBookByUniqueId,
      bulkUpdateBooks,
      setSelectionForBooks,
      markBooksDeleted,
      restoreDeletedBooks,
      forceSave,
      refreshCrop,
      markCropSynced,
      syncToDatabase,
    }),
    [
      loadCrop,
      loadCropWithRemoteFallback,
      unloadCrop,
      createAndLoadCrop,
      updateCropMeta,
      updateCropMetaById,
      updateCropTileTemplate,
      updateCropImage,
      updateCropImageRemote,
      uploadImage,
      addBooks,
      updateBook,
      removeBook,
      setBooks,
      updateBookByUniqueId,
      bulkUpdateBooks,
      setSelectionForBooks,
      markBooksDeleted,
      restoreDeletedBooks,
      forceSave,
      refreshCrop,
      markCropSynced,
      syncToDatabase,
    ],
  );

  return (
    <CropActionsCtx.Provider value={actionsValue}>
      <CropStatusCtx.Provider value={statusValue}>
        <CropStateCtx.Provider value={stateValue}>
          {children}
        </CropStateCtx.Provider>
      </CropStatusCtx.Provider>
    </CropActionsCtx.Provider>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Hook
// ─────────────────────────────────────────────────────────────────────────────
/** Loaded crop + books. Re-renders on every book edit. */
export function useCropState(): CropStateContextType {
  const ctx = useContext(CropStateCtx);
  if (!ctx) {
    throw new Error("useCropState() must be called inside <CropProvider>.");
  }
  return ctx;
}

/** Save status (hasChanges / isSaving / lastSaved). Re-renders on autosave. */
export function useCropStatus(): CropStatusContextType {
  const ctx = useContext(CropStatusCtx);
  if (!ctx) {
    throw new Error("useCropStatus() must be called inside <CropProvider>.");
  }
  return ctx;
}

/**
 * Stable crop actions only. Components that just call actions (e.g. create a
 * crop) should use this so they don't re-render on every book edit or save.
 */
export function useCropActions(): CropActionsContextType {
  const ctx = useContext(CropActionsCtx);
  if (!ctx) {
    throw new Error("useCropActions() must be called inside <CropProvider>.");
  }
  return ctx;
}

/**
 * Everything at once (state + status + actions). Kept for compatibility —
 * prefer the narrower hooks above in components that render often.
 */
export function useCrop(): CropContextType {
  const state = useContext(CropStateCtx);
  const status = useContext(CropStatusCtx);
  const actions = useContext(CropActionsCtx);
  if (!state || !status || !actions) {
    throw new Error("useCrop() must be called inside <CropProvider>.");
  }
  return useMemo(
    () => ({ ...state, ...status, ...actions }),
    [state, status, actions],
  );
}
