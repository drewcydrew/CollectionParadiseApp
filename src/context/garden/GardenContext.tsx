import React, {
  createContext,
  useContext,
  useReducer,
  useCallback,
  useEffect,
  useRef,
  ReactNode,
  useMemo,
} from "react";
import { Alert } from "react-native";

import { Garden, Crop, Book, SavedCultivation } from "../../types/types";
import {
  SocialTileTemplate,
  SocialTileTemplateSettings,
} from "../../SocialTileScreen/utils/textTileUtils";
import { SavedCropsStorage } from "../SavedCropsStorage";
import { useSettings } from "../EndpointSettings";
import { useUser } from "../UserContext";

import {
  getOnlineGardens,
  renameOnlineGarden,
  deleteOnlineGarden,
} from "../../api/firebase/FirebaseService";
import { upsertGardenToDatabase } from "../../api/cropdata";
import {
  buildGardenSyncUploadPayload,
  pushGardenSync,
} from "../../api/gardendata";

import {
  CropIndexEntry,
  BeforeGardenSwitchCallback,
  cropToIndexEntry,
  GardenChangeContext,
  GardenContextType,
  initialGardenState,
} from "./GardenTypes";
import { gardenActions, gardenReducer } from "./GardenReducer";
import {
  DEFAULT_CROP_TYPE,
  normalizeCropType,
  normalizeCropTypeForGrouping,
} from "../../utils/cropType";

// ─────────────────────────────────────────────────────────────────────────────
const GardenCtx = createContext<GardenContextType | undefined>(undefined);
const DEFAULT_GARDEN_ID = "Demo";

// ─────────────────────────────────────────────────────────────────────────────
// Provider
// ─────────────────────────────────────────────────────────────────────────────
export function GardenProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(gardenReducer, initialGardenState);
  const { serverlessUrl } = useSettings();
  const { user } = useUser();
  const isInitialized = useRef(false);
  const prevUserRef = useRef<typeof user>(user);
  const beforeGardenSwitchCallbacksRef = useRef<
    Set<BeforeGardenSwitchCallback>
  >(new Set());

  // ── Derived ──────────────────────────────────────────────────────────────
  const activeGarden = useMemo(
    () => state.gardens.find((g) => g.id === state.activeGardenId) ?? null,
    [state.gardens, state.activeGardenId],
  );

  const activeCropIndex = useMemo(
    () => state.cropIndex.filter((c) => !c.isDeleted),
    [state.cropIndex],
  );

  const deletedCropIndex = useMemo(
    () => state.cropIndex.filter((c) => c.isDeleted),
    [state.cropIndex],
  );

  // ── Bootstrap ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (isInitialized.current) return;
    isInitialized.current = true;

    const init = async () => {
      dispatch(gardenActions.setLoading(true));
      try {
        await SavedCropsStorage.initializeDatabase();

        // Load persisted gardens
        let storedGardens: Garden[] =
          await SavedCropsStorage.loadGardensFromStorage();

        if (storedGardens.length === 0) {
          // First run – seed with the default Demo garden
          const demo: Garden = {
            id: DEFAULT_GARDEN_ID,
            name: DEFAULT_GARDEN_ID,
            storageType: "database",
            source: "local",
            createdDate: new Date().toISOString(),
            isDirty: false,
          };
          storedGardens = [demo];
          await SavedCropsStorage.saveGardensToStorage(storedGardens);
        }

        dispatch(gardenActions.setGardens(storedGardens));

        // Restore last active garden
        const savedId =
          (await SavedCropsStorage.loadDocumentId()) ?? DEFAULT_GARDEN_ID;
        const targetId = storedGardens.some((g) => g.id === savedId)
          ? savedId
          : DEFAULT_GARDEN_ID;

        dispatch(gardenActions.setActiveGarden(targetId));
        await _loadCropIndex(targetId);
        await _loadCultivations(targetId);
        await _loadTileTemplates(targetId);
      } catch (err) {
        console.error("[GardenContext] Init error:", err);
        dispatch(gardenActions.setActiveGarden(DEFAULT_GARDEN_ID));
        dispatch(
          gardenActions.setStorageError(
            "Failed to load your gardens. Please refresh to try again.",
          ),
        );
      } finally {
        dispatch(gardenActions.setLoading(false));
      }
    };

    init();
  }, []);

  // ── Sign-out cleanup — remove private gardens from local storage ──────────
  useEffect(() => {
    const wasLoggedIn = prevUserRef.current !== null;
    const isNowLoggedOut = user === null;
    prevUserRef.current = user;

    if (!wasLoggedIn || !isNowLoggedOut) return;

    const privateGardens = state.gardens.filter(
      (g) => g.visibility === "private",
    );

    if (privateGardens.length === 0) return;

    (async () => {
      const deletedIds = new Set<string>();
      for (const garden of privateGardens) {
        try {
          await SavedCropsStorage.deleteGardenFromStorage(garden.id);
          dispatch(gardenActions.removeGarden(garden.id));
          deletedIds.add(garden.id);
          console.log(
            `[GardenContext] Removed private garden on sign-out: ${garden.id}`,
          );
        } catch (err) {
          console.warn(
            `[GardenContext] Failed to remove private garden ${garden.id} on sign-out:`,
            err,
          );
        }
      }

      if (
        state.activeGardenId !== null &&
        deletedIds.has(state.activeGardenId)
      ) {
        await changeGarden(DEFAULT_GARDEN_ID, DEFAULT_GARDEN_ID, {
          intent: "system",
        });
      }
    })();
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Internal helpers ──────────────────────────────────────────────────────

  /** Load slim crop index (no books) from SQLite for a garden. */
  const _loadCropIndex = useCallback(async (gardenId: string) => {
    try {
      // One-time migration per garden so legacy "shop" persists as canonical "Acquisitions".
      await SavedCropsStorage.migrateLegacyShopTypeToAcquisitions(gardenId);

      // Use lightweight index-only query (no books loaded) for fast startup
      const index = await SavedCropsStorage.loadCropIndexOnly(gardenId);
      const normalizedIndex = index.map((entry) => ({
        ...entry,
        type: normalizeCropTypeForGrouping(entry.type),
      }));
      dispatch(gardenActions.setCropIndex(normalizedIndex));
    } catch (err) {
      console.error("[GardenContext] Failed to load crop index:", err);
      dispatch(gardenActions.setCropIndex([]));
    }
  }, []);

  /** Load cultivations from SQLite for a garden and populate state. */
  const _loadCultivations = useCallback(async (gardenId: string) => {
    try {
      const cultivations = await SavedCropsStorage.loadCultivations(gardenId);
      dispatch(gardenActions.setCultivations(cultivations));
    } catch (err) {
      console.error("[GardenContext] Failed to load cultivations:", err);
      dispatch(gardenActions.setCultivations([]));
    }
  }, []);

  /** Load tile templates from SQLite for a garden and populate state. */
  const _loadTileTemplates = useCallback(async (gardenId: string) => {
    try {
      const templates = await SavedCropsStorage.loadTileTemplates(gardenId);
      dispatch(gardenActions.setTileTemplates(templates));
    } catch (err) {
      console.error("[GardenContext] Failed to load tile templates:", err);
      dispatch(gardenActions.setTileTemplates([]));
    }
  }, []);

  // ── Public API ────────────────────────────────────────────────────────────

  const initGardens = useCallback(async () => {
    // Re-run initialisation (e.g. after an endpoint switch)
    isInitialized.current = false;
    // The effect only fires once, so call init logic inline:
    dispatch(gardenActions.setLoading(true));
    try {
      // Re-open the database — required on native after a clearAllData() call.
      await SavedCropsStorage.initializeDatabase();
      const stored = await SavedCropsStorage.loadGardensFromStorage();
      if (stored.length > 0) dispatch(gardenActions.setGardens(stored));
      const id =
        (await SavedCropsStorage.loadDocumentId()) ?? DEFAULT_GARDEN_ID;
      dispatch(gardenActions.setActiveGarden(id));
      await _loadCropIndex(id);
      await _loadCultivations(id);
      await _loadTileTemplates(id);
    } catch (err) {
      console.error("[GardenContext] initGardens error:", err);
      dispatch(
        gardenActions.setStorageError(
          "Failed to reload gardens. Please try again.",
        ),
      );
    } finally {
      dispatch(gardenActions.setLoading(false));
    }
  }, [_loadCropIndex, _loadCultivations, _loadTileTemplates]);

  const registerBeforeGardenSwitchCallback = useCallback(
    (callback: BeforeGardenSwitchCallback) => {
      beforeGardenSwitchCallbacksRef.current.add(callback);
      return () => {
        beforeGardenSwitchCallbacksRef.current.delete(callback);
      };
    },
    [],
  );

  const runBeforeGardenSwitchCallbacks = useCallback(
    async (context: GardenChangeContext) => {
      for (const callback of beforeGardenSwitchCallbacksRef.current) {
        await callback(context);
      }
    },
    [],
  );

  const changeGarden = useCallback(
    async (
      gardenId: string,
      displayName?: string,
      options?: { intent?: GardenChangeContext["intent"] },
    ): Promise<boolean> => {
      const previousGardenId = state.activeGardenId;
      let gardenChangeDispatched = false;
      const intent = options?.intent ?? "user-switch";
      try {
        // If the garden isn't known locally yet (database-only) and we have a name,
        // create a local stub so the display name is available without falling back to the id.
        const alreadyLocal = state.gardens.some((g) => g.id === gardenId);
        let materializedLocalGarden = false;
        if (!alreadyLocal && displayName) {
          const now = new Date().toISOString();
          const stub: Garden = {
            id: gardenId,
            name: displayName,
            storageType: "database",
            source: "database",
            createdDate: now,
            isDirty: false,
          };
          dispatch(gardenActions.addGarden(stub));
          const updated = [...state.gardens, stub];
          await SavedCropsStorage.saveGardensToStorage(updated);
          console.log(
            `[GardenContext] Created local stub for database garden "${displayName}" (${gardenId})`,
          );
          materializedLocalGarden = true;
        }

        if (!gardenId) return false;

        if (gardenId === state.activeGardenId) {
          return materializedLocalGarden;
        }

        try {
          await runBeforeGardenSwitchCallbacks({
            fromGardenId: state.activeGardenId,
            toGardenId: gardenId,
            displayName,
            intent,
          });
        } catch (callbackError) {
          console.warn(
            "[GardenContext] before-garden-switch callback failed:",
            callbackError,
          );
        }

        dispatch(gardenActions.setLoading(true));
        // Persist the new active garden to storage BEFORE updating in-memory state.
        // This way, if storage fails we haven't cleared the old crop index yet and can
        // roll back without the UI entering a blank state.
        await SavedCropsStorage.saveDocumentId(gardenId);
        dispatch(gardenActions.setActiveGarden(gardenId));
        gardenChangeDispatched = true;
        await _loadCropIndex(gardenId);
        await _loadCultivations(gardenId);
        await _loadTileTemplates(gardenId);
        return true;
      } catch (err) {
        console.error("[GardenContext] changeGarden error:", err);
        // Roll back in-memory state if we already switched the active garden.
        if (gardenChangeDispatched) {
          dispatch(gardenActions.setActiveGarden(previousGardenId));
          try {
            await SavedCropsStorage.saveDocumentId(previousGardenId ?? "");
          } catch {
            /* best-effort rollback */
          }
        }
        dispatch(
          gardenActions.setStorageError(
            "Failed to switch garden. Please try again.",
          ),
        );
        return false;
      } finally {
        dispatch(gardenActions.setLoading(false));
      }
    },
    [
      state.activeGardenId,
      state.gardens,
      _loadCropIndex,
      _loadCultivations,
      _loadTileTemplates,
      runBeforeGardenSwitchCallbacks,
    ],
  );

  const createGarden = useCallback(
    async (
      id: string,
      displayName: string,
      visibility: "private" | "shared" = "shared",
    ): Promise<void> => {
      if (!id || !displayName)
        throw new Error("ID and display name are required.");
      if (state.gardens.some((g) => g.id === id)) {
        throw new Error(`Garden "${id}" already exists.`);
      }

      const now = new Date().toISOString();
      const creatorId = String(user?.userId || "").trim() || undefined;
      const creatorName = String(user?.displayName || "").trim() || undefined;
      const garden: Garden = {
        id,
        name: displayName,
        storageType: "database",
        source: "local",
        createdDate: now,
        lastModified: now,
        isDirty: true,
        cropCount: 0,
        // Keep all local creator identity fields aligned from first create.
        ownedBy: creatorId,
        createdBy: creatorId,
        createdByName: creatorName,
        visibility,
      };

      dispatch(gardenActions.addGarden(garden));

      const updated = [...state.gardens, garden];
      await SavedCropsStorage.saveGardensToStorage(updated);
    },
    [state.gardens, user?.displayName, user?.userId],
  );

  const setGardenVisibility = useCallback(
    async (gardenId: string, isPrivate: boolean): Promise<void> => {
      const visibility: "private" | "shared" = isPrivate ? "private" : "shared";
      const now = new Date().toISOString();
      dispatch(
        gardenActions.updateGarden(gardenId, {
          visibility,
          lastEditedDate: now,
          isDirty: true,
        }),
      );
      const updated = state.gardens.map((g) =>
        g.id === gardenId
          ? { ...g, visibility, lastEditedDate: now, isDirty: true }
          : g,
      );
      await SavedCropsStorage.saveGardensToStorage(updated);
    },
    [state.gardens],
  );

  const renameGarden = useCallback(
    async (gardenId: string, newName: string): Promise<boolean> => {
      try {
        const garden = state.gardens.find((g) => g.id === gardenId);
        if (!garden) return false;

        // Best-effort remote rename
        try {
          if (garden.storageType !== "database") {
            await renameOnlineGarden(gardenId, newName);
          }
        } catch (err) {
          console.warn("[GardenContext] Remote rename failed:", err);
        }

        const now = new Date().toISOString();
        dispatch(
          gardenActions.updateGarden(gardenId, {
            name: newName,
            lastModified: now,
            lastEditedDate: now,
            isDirty: true,
          }),
        );

        // Persist updated list
        const updated = state.gardens.map((g) =>
          g.id === gardenId
            ? { ...g, name: newName, lastEditedDate: now, isDirty: true }
            : g,
        );
        await SavedCropsStorage.saveGardensToStorage(updated);
        return true;
      } catch (err) {
        console.error("[GardenContext] renameGarden error:", err);
        return false;
      }
    },
    [state.gardens],
  );

  const deleteGarden = useCallback(
    async (gardenId: string): Promise<boolean> => {
      if (gardenId === DEFAULT_GARDEN_ID) {
        Alert.alert("Error", "The default garden cannot be deleted.");
        return false;
      }

      const garden = state.gardens.find((g) => g.id === gardenId);
      if (!garden) return false;

      const isRemoteManagedGarden =
        garden.storageType === "database" &&
        (garden.source === "both" || garden.source === "database");
      const ownerForRemote = garden.ownedBy ?? garden.createdBy;

      dispatch(gardenActions.setLoading(true));
      try {
        // Remote deletion
        if (isRemoteManagedGarden) {
          if (!serverlessUrl) {
            Alert.alert(
              "Endpoint Required",
              "This garden exists online. Configure an endpoint to complete online deletion.",
            );
            return false;
          }

          try {
            // Tombstone soft-deletion: mark deleted=true on the server so other devices sync the removal
            await upsertGardenToDatabase(
              serverlessUrl,
              gardenId,
              garden.name,
              garden.createdDate,
              new Date().toISOString(), // editedDate = now
              true, // deleted = true (tombstone)
              ownerForRemote,
              user?.userId,
            );
          } catch (err: any) {
            const proceed = await new Promise<boolean>((resolve) =>
              Alert.alert(
                "Online Deletion Failed",
                `Delete locally only?\n\nError: ${err?.message ?? "Unknown error"}`,
                [
                  { text: "Cancel", onPress: () => resolve(false) },
                  {
                    text: "Delete Locally",
                    style: "destructive",
                    onPress: () => resolve(true),
                  },
                ],
              ),
            );
            if (!proceed) return false;
          }
        } else if (garden.storageType !== "database") {
          // Legacy Firebase path
          try {
            await deleteOnlineGarden(gardenId);
          } catch (err) {
            console.warn("[GardenContext] Firebase deleteGarden failed:", err);
          }
        }

        // Local cleanup
        await SavedCropsStorage.deleteGardenFromStorage(gardenId);
        dispatch(gardenActions.removeGarden(gardenId));

        // Switch away if this was the active garden
        if (gardenId === state.activeGardenId) {
          const switched = await changeGarden(
            DEFAULT_GARDEN_ID,
            DEFAULT_GARDEN_ID,
            { intent: "system" },
          );
          if (!switched) {
            dispatch(gardenActions.setActiveGarden(DEFAULT_GARDEN_ID));
            await SavedCropsStorage.saveDocumentId(DEFAULT_GARDEN_ID);
            await _loadCropIndex(DEFAULT_GARDEN_ID);
          }
        }

        return true;
      } catch (err: any) {
        Alert.alert("Error", `Failed to delete garden: ${err?.message ?? err}`);
        return false;
      } finally {
        dispatch(gardenActions.setLoading(false));
      }
    },
    [
      changeGarden,
      state.gardens,
      state.activeGardenId,
      serverlessUrl,
      _loadCropIndex,
    ],
  );

  const updateGarden = useCallback(
    (gardenId: string, updates: Partial<Garden>) => {
      dispatch(gardenActions.updateGarden(gardenId, updates));
    },
    [],
  );

  const markGardenSynced = useCallback((gardenId: string) => {
    const now = new Date().toISOString();
    dispatch(
      gardenActions.updateGarden(gardenId, {
        isDirty: false,
        lastSyncedToDatabase: now,
        source: "both",
      }),
    );
  }, []);

  const syncGardenToDatabase = useCallback(async () => {
    if (!serverlessUrl || !state.activeGardenId) return;
    const garden = state.gardens.find((g) => g.id === state.activeGardenId);
    if (!garden) return;

    // Fallback owner assignment is first-sync only for locally created gardens.
    // Existing synced gardens should not attempt creator reassignment.
    const isNewGardenForEndpoint =
      garden.source === "local" || !garden.lastSyncedToDatabase;
    const ownedByForSync =
      garden.ownedBy ?? (isNewGardenForEndpoint ? user?.userId : undefined);

    dispatch(gardenActions.setSyncStatus({ isSyncing: true, error: null }));
    try {
      await upsertGardenToDatabase(
        serverlessUrl,
        garden.id,
        garden.name,
        garden.createdDate,
        garden.lastEditedDate ?? garden.lastModified,
        false,
        ownedByForSync,
        user?.userId,
      );
      markGardenSynced(state.activeGardenId);
      dispatch(
        gardenActions.setSyncStatus({
          isSyncing: false,
          lastSynced: new Date(),
          error: null,
        }),
      );
    } catch (err: any) {
      dispatch(
        gardenActions.setSyncStatus({
          isSyncing: false,
          error: err?.message ?? "Sync failed",
        }),
      );
      throw err;
    }
  }, [
    serverlessUrl,
    state.activeGardenId,
    state.gardens,
    markGardenSynced,
    user?.userId,
  ]);

  const refreshAvailableGardens = useCallback(async () => {
    try {
      dispatch(gardenActions.setLoading(true));
      // Fetch from online source (combines Firebase + database gardens)
      const result = await getOnlineGardens();
      if (!result.data) return;

      const remoteGardens: Garden[] = result.data;
      // Merge: keep local-only (database type), merge in remote ones
      const merged = [...state.gardens];
      remoteGardens.forEach((remote) => {
        const idx = merged.findIndex((g) => g.id === remote.id);
        if (idx === -1) {
          merged.push({ ...remote, source: "both" });
        } else {
          merged[idx] = {
            ...merged[idx],
            ...remote,
            source: "both",
          };
        }
      });
      dispatch(gardenActions.setGardens(merged));
      await SavedCropsStorage.saveGardensToStorage(merged);
    } catch (err) {
      console.error("[GardenContext] refreshAvailableGardens error:", err);
    } finally {
      dispatch(gardenActions.setLoading(false));
    }
  }, [state.gardens]);

  // ── Crop index management ─────────────────────────────────────────────────

  const refreshCropIndex = useCallback(async () => {
    if (!state.activeGardenId) return;
    await _loadCropIndex(state.activeGardenId);
  }, [state.activeGardenId, _loadCropIndex]);

  const upsertCropEntry = useCallback((entry: CropIndexEntry) => {
    dispatch(gardenActions.upsertCropEntry(entry));
  }, []);

  const removeCropEntry = useCallback((cropId: string) => {
    dispatch(gardenActions.removeCropEntry(cropId));
  }, []);

  const softDeleteCrop = useCallback(
    async (cropId: string) => {
      dispatch(gardenActions.softDeleteCropEntry(cropId));
      // Targeted flag update — avoids loading the full crop list.
      try {
        await SavedCropsStorage.updateCropFlags(
          cropId,
          state.activeGardenId ?? DEFAULT_GARDEN_ID,
          { isDeleted: true, isDirty: true },
        );
      } catch (err) {
        console.error("[GardenContext] softDeleteCrop error:", err);
      }
    },
    [state.activeGardenId],
  );

  const restoreCrop = useCallback(
    async (cropId: string) => {
      dispatch(gardenActions.restoreCropEntry(cropId));
      try {
        await SavedCropsStorage.updateCropFlags(
          cropId,
          state.activeGardenId ?? DEFAULT_GARDEN_ID,
          { isDeleted: false, isDirty: true },
        );
      } catch (err) {
        console.error("[GardenContext] restoreCrop error:", err);
      }
    },
    [state.activeGardenId],
  );
  const renameCrop = useCallback(
    async (
      cropId: string,
      updates: { name?: string; type?: string },
    ): Promise<boolean> => {
      try {
        const gardenId = state.activeGardenId ?? DEFAULT_GARDEN_ID;
        const crop = await SavedCropsStorage.loadCropById(cropId, gardenId);
        if (!crop) {
          console.error(`[GardenContext] renameCrop: crop ${cropId} not found`);
          return false;
        }
        const now = new Date().toISOString();
        const updated: Crop = {
          ...crop,
          ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
          ...(updates.type !== undefined
            ? {
                type: normalizeCropType(
                  updates.type,
                  normalizeCropType(crop.type, DEFAULT_CROP_TYPE),
                ),
              }
            : {}),
          isDirty: true,
          lastEdited: now,
          ...(user
            ? {
                lastEditedBy: user.userId,
                lastEditedByName: user.displayName,
              }
            : {}),
        };
        // Persist to SQLite (dirty-books-only = true since books haven't changed)
        await SavedCropsStorage.saveCrop(updated, gardenId, true);
        dispatch(
          gardenActions.upsertCropEntry(
            cropToIndexEntry({ ...updated, books: updated.books ?? [] }),
          ),
        );
        console.log(`[GardenContext] renameCrop: updated crop ${cropId}`);
        return true;
      } catch (err) {
        console.error("[GardenContext] renameCrop error:", err);
        return false;
      }
    },
    [state.activeGardenId, user],
  );

  const updateCropImageMeta = useCallback(
    async (
      cropId: string,
      imageUpdate: {
        localImageUri?: string | null;
        remoteImageUrl?: string;
        imageNeedsUpload: boolean;
      },
    ): Promise<void> => {
      try {
        const gardenId = state.activeGardenId ?? DEFAULT_GARDEN_ID;
        const crop = await SavedCropsStorage.loadCropById(cropId, gardenId);
        if (!crop) {
          console.error(
            `[GardenContext] updateCropImageMeta: crop ${cropId} not found`,
          );
          return;
        }
        const now = new Date().toISOString();
        const updated: Crop = {
          ...crop,
          ...(imageUpdate.localImageUri !== undefined
            ? { localImageUri: imageUpdate.localImageUri ?? undefined }
            : {}),
          ...(imageUpdate.remoteImageUrl !== undefined
            ? { remoteImageUrl: imageUpdate.remoteImageUrl }
            : {}),
          imageNeedsUpload: imageUpdate.imageNeedsUpload,
          isDirty: true,
          lastEdited: now,
        };
        // Persist to SQLite (dirty-books-only = true since books haven't changed)
        await SavedCropsStorage.saveCrop(updated, gardenId, true);
        dispatch(
          gardenActions.upsertCropEntry(
            cropToIndexEntry({ ...updated, books: updated.books ?? [] }),
          ),
        );
        console.log(
          `[GardenContext] updateCropImageMeta: updated crop ${cropId}`,
        );
      } catch (err) {
        console.error("[GardenContext] updateCropImageMeta error:", err);
      }
    },
    [state.activeGardenId],
  );

  const updateCropTileTemplate = useCallback(
    async (
      cropId: string,
      tileTemplate: Record<string, unknown>,
    ): Promise<void> => {
      try {
        const gardenId = state.activeGardenId ?? DEFAULT_GARDEN_ID;
        const crop = await SavedCropsStorage.loadCropById(cropId, gardenId);
        if (!crop) {
          console.error(
            `[GardenContext] updateCropTileTemplate: crop ${cropId} not found`,
          );
          return;
        }
        const now = new Date().toISOString();
        const updated: Crop = {
          ...crop,
          tileTemplate,
          isDirty: true,
          lastEdited: now,
        };
        await SavedCropsStorage.saveCrop(updated, gardenId, true);
        dispatch(
          gardenActions.upsertCropEntry(
            cropToIndexEntry({ ...updated, books: updated.books ?? [] }),
          ),
        );
      } catch (err) {
        console.error("[GardenContext] updateCropTileTemplate error:", err);
      }
    },
    [state.activeGardenId],
  );

  const moveCrop = useCallback(
    async (cropId: string, toGardenId: string): Promise<void> => {
      const fromGardenId = state.activeGardenId ?? DEFAULT_GARDEN_ID;
      const crop = await SavedCropsStorage.loadCropById(cropId, fromGardenId);
      if (!crop)
        throw new Error(`[GardenContext] moveCrop: crop ${cropId} not found.`);

      const now = new Date().toISOString();

      // Assign a new ID so the destination row is completely independent of the
      // source tombstone.  This prevents the sync cleanup (which operates on
      // crop_id without a garden_id filter) from accidentally removing the just-
      // created destination entry when it encounters the soft-deleted source.
      const newId = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

      const movedCrop: Crop = {
        ...crop,
        id: newId,
        isDirty: true,
        isLocalOnly: true,
        isDeleted: false,
        lastEdited: now,
        // Reset sync timestamps — this is a brand-new entry in the target garden.
        lastSyncedAt: undefined,
        // Mark every book dirty+unsynced so the next sync for the target garden
        // includes the full book list.  Books copied from the original crop carry
        // isSynced:true from their previous upload, which causes the delta-sync
        // dirty-books filter (books.filter(b => !b.isSynced)) to exclude them,
        // resulting in the crop being pushed to the server with 0 books.
        books: (crop.books ?? []).map((b) => ({
          ...b,
          isDirty: true,
          isSynced: false,
        })),
      };

      // Write destination first, then tombstone the source.
      // With a new ID the two rows are always distinct, so order no longer matters.
      await SavedCropsStorage.saveCrop(movedCrop, toGardenId);
      const sourceTombstone: Crop = {
        ...crop,
        isDeleted: true,
        isDirty: true,
        lastEdited: now,
      };
      await SavedCropsStorage.saveCrop(sourceTombstone, fromGardenId);

      dispatch(gardenActions.softDeleteCropEntry(cropId));

      // If target is the active garden, surface the new entry immediately
      if (toGardenId === (state.activeGardenId ?? DEFAULT_GARDEN_ID)) {
        dispatch(gardenActions.upsertCropEntry(cropToIndexEntry(movedCrop)));
      }

      console.log(
        `[GardenContext] moveCrop: moved "${crop.name}" (${cropId} → ${newId}) from ${fromGardenId} to ${toGardenId}`,
      );

      // ── Immediate push to endpoint ──────────────────────────────────────
      // When a serverless URL is available and the target garden is synced
      // (not local-only), push the new crop and the source tombstone straight
      // to the server.  This makes the change visible on other devices
      // immediately without requiring a manual sync of the target garden.
      // Both pushes are best-effort — on failure, auto-sync will handle it.
      if (serverlessUrl) {
        const targetGardenMeta = state.gardens.find((g) => g.id === toGardenId);
        const isTargetLocalOnly = targetGardenMeta?.source === "local";
        const sourceGardenMeta = state.gardens.find(
          (g) => g.id === fromGardenId,
        );
        const isSourceLocalOnly = sourceGardenMeta?.source === "local";

        // Push new crop to target garden (only when the target is synced)
        if (!isTargetLocalOnly) {
          try {
            const dirtyBooks = new Map<string, Book[]>([
              [movedCrop.id, movedCrop.books ?? []],
            ]);
            const targetPayload = buildGardenSyncUploadPayload(
              toGardenId,
              undefined,
              [movedCrop],
              dirtyBooks,
              "delta",
              undefined,
              undefined,
              user?.userId,
              user?.displayName,
            );
            await pushGardenSync(serverlessUrl, toGardenId, targetPayload);

            // Mark as synced in SQLite so auto-sync doesn't re-upload
            const syncedNow = new Date().toISOString();
            const syncedCrop: Crop = {
              ...movedCrop,
              isDirty: false,
              isLocalOnly: false,
              lastSyncedAt: syncedNow,
              books: (movedCrop.books ?? []).map((b: Book) => ({
                ...b,
                isDirty: false,
                isSynced: true,
              })),
            };
            await SavedCropsStorage.saveCrop(syncedCrop, toGardenId);

            if (toGardenId === (state.activeGardenId ?? DEFAULT_GARDEN_ID)) {
              dispatch(
                gardenActions.upsertCropEntry(cropToIndexEntry(syncedCrop)),
              );
            }
            console.log(
              `[GardenContext] moveCrop: immediate push succeeded for "${crop.name}" → ${toGardenId}`,
            );
          } catch (pushErr) {
            console.warn(
              `[GardenContext] moveCrop: push to ${toGardenId} failed — auto-sync will retry:`,
              pushErr,
            );
          }
        }

        // Push tombstone to source garden — runs regardless of whether the
        // target is online or local-only.  When a crop is moved to a local
        // garden the target push is skipped, but the source still needs to be
        // removed from the endpoint immediately.
        if (!isSourceLocalOnly) {
          try {
            const tombstoneBooks = new Map<string, Book[]>([[cropId, []]]);
            const sourcePayload = buildGardenSyncUploadPayload(
              fromGardenId,
              undefined,
              [sourceTombstone],
              tombstoneBooks,
              "delta",
              undefined,
              undefined,
              user?.userId,
              user?.displayName,
            );
            await pushGardenSync(serverlessUrl, fromGardenId, sourcePayload);

            // Clear dirty flag so auto-sync skips this tombstone
            await SavedCropsStorage.saveCrop(
              { ...sourceTombstone, isDirty: false },
              fromGardenId,
            );
            console.log(
              `[GardenContext] moveCrop: tombstone pushed for ${cropId} from ${fromGardenId}`,
            );
          } catch (tombErr) {
            console.warn(
              `[GardenContext] moveCrop: tombstone push to ${fromGardenId} failed — auto-sync will retry:`,
              tombErr,
            );
          }
        }
      }
    },
    [state.activeGardenId, state.gardens, serverlessUrl, user?.userId],
  );

  const copyCrop = useCallback(
    async (cropId: string, toGardenId: string): Promise<void> => {
      const fromGardenId = state.activeGardenId ?? DEFAULT_GARDEN_ID;
      const crop = await SavedCropsStorage.loadCropById(cropId, fromGardenId);
      if (!crop)
        throw new Error(`[GardenContext] copyCrop: crop ${cropId} not found.`);

      const now = new Date().toISOString();
      const newId = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
      const copiedCrop: Crop = {
        ...crop,
        id: newId,
        name: `${crop.name} (copy)`,
        isDirty: true,
        isLocalOnly: true,
        isDeleted: false,
        dateCreated: now,
        lastEdited: now,
        lastSyncedAt: undefined,
        remoteImageUrl: undefined,
        imageNeedsUpload: crop.localImageUri ? true : false,
        // Mark books dirty+unsynced so sync includes the full book list
        books: (crop.books ?? []).map((b) => ({
          ...b,
          isDirty: true,
          isSynced: false,
        })),
      };
      await SavedCropsStorage.saveCrop(copiedCrop, toGardenId);

      // If the copy targets the active garden, surface it in the index immediately
      if (toGardenId === (state.activeGardenId ?? DEFAULT_GARDEN_ID)) {
        dispatch(gardenActions.upsertCropEntry(cropToIndexEntry(copiedCrop)));
      }
      console.log(
        `[GardenContext] copyCrop: copied crop ${cropId} to ${toGardenId} as ${newId}`,
      );

      // ── Immediate push to endpoint ──────────────────────────────────────
      if (serverlessUrl) {
        const targetGardenMeta = state.gardens.find((g) => g.id === toGardenId);
        const isTargetLocalOnly = targetGardenMeta?.source === "local";

        if (!isTargetLocalOnly) {
          try {
            const dirtyBooks = new Map<string, Book[]>([
              [copiedCrop.id, copiedCrop.books ?? []],
            ]);
            const targetPayload = buildGardenSyncUploadPayload(
              toGardenId,
              undefined,
              [copiedCrop],
              dirtyBooks,
              "delta",
              undefined,
              undefined,
              user?.userId,
              user?.displayName,
            );
            await pushGardenSync(serverlessUrl, toGardenId, targetPayload);

            // Mark as synced in SQLite so auto-sync doesn't re-upload
            const syncedNow = new Date().toISOString();
            const syncedCopy: Crop = {
              ...copiedCrop,
              isDirty: false,
              isLocalOnly: false,
              lastSyncedAt: syncedNow,
              books: (copiedCrop.books ?? []).map((b: Book) => ({
                ...b,
                isDirty: false,
                isSynced: true,
              })),
            };
            await SavedCropsStorage.saveCrop(syncedCopy, toGardenId);

            if (toGardenId === (state.activeGardenId ?? DEFAULT_GARDEN_ID)) {
              dispatch(
                gardenActions.upsertCropEntry(cropToIndexEntry(syncedCopy)),
              );
            }
            console.log(
              `[GardenContext] copyCrop: immediate push succeeded for "${crop.name}" copy → ${toGardenId}`,
            );
          } catch (pushErr) {
            console.warn(
              `[GardenContext] copyCrop: push to ${toGardenId} failed — auto-sync will retry:`,
              pushErr,
            );
          }
        }
      }
    },
    [state.activeGardenId, state.gardens, serverlessUrl, user?.userId],
  );

  // ── Cultivation management ──────────────────────────────────────────

  const saveCultivation = useCallback(
    async (
      data: Omit<SavedCultivation, "id" | "savedAt" | "editedAt">,
    ): Promise<void> => {
      const gardenId = state.activeGardenId ?? DEFAULT_GARDEN_ID;
      const now = new Date().toISOString();
      const entry: SavedCultivation = {
        ...data,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        savedAt: now,
        editedAt: now,
      };
      await SavedCropsStorage.upsertCultivation(gardenId, entry);
      dispatch(gardenActions.upsertCultivation(entry));
      dispatch(
        gardenActions.updateGarden(gardenId, {
          isDirty: true,
          lastEditedDate: now,
        }),
      );
    },
    [state.activeGardenId],
  );

  const deleteCultivation = useCallback(
    async (id: string): Promise<void> => {
      const gardenId = state.activeGardenId ?? DEFAULT_GARDEN_ID;
      const now = new Date().toISOString();
      // Stamp the editedAt on the row so soft-delete timestamp is persisted
      const existing = state.cultivations.find((c) => c.id === id);
      if (existing) {
        await SavedCropsStorage.upsertCultivation(gardenId, {
          ...existing,
          deleted: true,
          editedAt: now,
        });
      } else {
        await SavedCropsStorage.softDeleteCultivation(id);
      }
      dispatch(gardenActions.softDeleteCultivation(id));
      dispatch(
        gardenActions.updateGarden(gardenId, {
          isDirty: true,
          lastEditedDate: now,
        }),
      );
    },
    [state.activeGardenId, state.cultivations],
  );

  const renameCultivation = useCallback(
    async (id: string, newName: string): Promise<void> => {
      const gardenId = state.activeGardenId ?? DEFAULT_GARDEN_ID;
      const existing = state.cultivations.find((c) => c.id === id);
      if (!existing) return;
      const now = new Date().toISOString();
      const updated: SavedCultivation = {
        ...existing,
        name: newName,
        editedAt: now,
      };
      await SavedCropsStorage.upsertCultivation(gardenId, updated);
      dispatch(gardenActions.upsertCultivation(updated));
      dispatch(
        gardenActions.updateGarden(gardenId, {
          isDirty: true,
          lastEditedDate: now,
        }),
      );
    },
    [state.activeGardenId, state.cultivations],
  );

  const mergeCultivations = useCallback(
    async (remote: SavedCultivation[]): Promise<void> => {
      const gardenId = state.activeGardenId ?? DEFAULT_GARDEN_ID;
      const localById = new Map(state.cultivations.map((c) => [c.id, c]));
      remote.forEach((r) => {
        const local = localById.get(r.id);
        if (!local) {
          localById.set(r.id, r);
          return;
        }
        const localTs = new Date(local.editedAt ?? local.savedAt).getTime();
        const remoteTs = new Date(r.editedAt ?? r.savedAt).getTime();
        if (remoteTs >= localTs) {
          localById.set(r.id, r);
        }
      });
      const merged = Array.from(localById.values());
      for (const entry of merged) {
        await SavedCropsStorage.upsertCultivation(gardenId, entry);
      }
      const visible = merged.filter((c) => !c.deleted);
      dispatch(gardenActions.setCultivations(visible));
    },
    [state.activeGardenId, state.cultivations],
  );

  // ── Tile template management ──────────────────────────────────────────────

  const saveTileTemplate = useCallback(
    async (
      name: string,
      settings: SocialTileTemplateSettings,
    ): Promise<void> => {
      const gardenId = state.activeGardenId ?? DEFAULT_GARDEN_ID;
      const now = new Date().toISOString();
      const template: SocialTileTemplate = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: name.trim(),
        createdAt: now,
        editedAt: now,
        settings,
      };
      await SavedCropsStorage.upsertTileTemplate(gardenId, template);
      dispatch(gardenActions.upsertTileTemplate(template));
      dispatch(
        gardenActions.updateGarden(gardenId, {
          isDirty: true,
          lastEditedDate: now,
        }),
      );
    },
    [state.activeGardenId],
  );

  const deleteTileTemplate = useCallback(
    async (id: string): Promise<void> => {
      const gardenId = state.activeGardenId ?? DEFAULT_GARDEN_ID;
      const now = new Date().toISOString();
      const existing = state.tileTemplates.find((t) => t.id === id);
      if (existing) {
        await SavedCropsStorage.upsertTileTemplate(gardenId, {
          ...existing,
          deleted: true,
          editedAt: now,
        });
      } else {
        await SavedCropsStorage.softDeleteTileTemplate(id);
      }
      dispatch(gardenActions.softDeleteTileTemplate(id));
      dispatch(
        gardenActions.updateGarden(gardenId, {
          isDirty: true,
          lastEditedDate: now,
        }),
      );
    },
    [state.activeGardenId, state.tileTemplates],
  );

  const renameTileTemplate = useCallback(
    async (id: string, newName: string): Promise<void> => {
      const gardenId = state.activeGardenId ?? DEFAULT_GARDEN_ID;
      const existing = state.tileTemplates.find((t) => t.id === id);
      if (!existing) return;
      const now = new Date().toISOString();
      const updated: SocialTileTemplate = {
        ...existing,
        name: newName.trim(),
        editedAt: now,
      };
      await SavedCropsStorage.upsertTileTemplate(gardenId, updated);
      dispatch(gardenActions.upsertTileTemplate(updated));
      dispatch(
        gardenActions.updateGarden(gardenId, {
          isDirty: true,
          lastEditedDate: now,
        }),
      );
    },
    [state.activeGardenId, state.tileTemplates],
  );

  const mergeTileTemplates = useCallback(
    async (incoming: SocialTileTemplate[]): Promise<void> => {
      const gardenId = state.activeGardenId ?? DEFAULT_GARDEN_ID;
      const localById = new Map(state.tileTemplates.map((t) => [t.id, t]));
      incoming.forEach((r) => {
        const local = localById.get(r.id);
        if (!local) {
          localById.set(r.id, r);
          return;
        }
        const localTs = new Date(local.editedAt ?? local.createdAt).getTime();
        const remoteTs = new Date(r.editedAt ?? r.createdAt).getTime();
        if (remoteTs >= localTs) {
          localById.set(r.id, r);
        }
      });
      const merged = Array.from(localById.values());
      for (const entry of merged) {
        await SavedCropsStorage.upsertTileTemplate(gardenId, entry);
      }
      const visible = merged.filter((t) => !t.deleted);
      dispatch(gardenActions.setTileTemplates(visible));
    },
    [state.activeGardenId, state.tileTemplates],
  );

  // ── Context value ─────────────────────────────────────────────────────────
  const clearStorageError = useCallback(() => {
    dispatch(gardenActions.setStorageError(null));
  }, []);

  const visibleTileTemplates = useMemo(
    () => state.tileTemplates.filter((t) => !t.deleted),
    [state.tileTemplates],
  );

  // Memoized so consumers only re-render when something they can see changes.
  const value = useMemo<GardenContextType>(
    () => ({
      gardens: state.gardens,
      activeGardenId: state.activeGardenId,
      activeGarden,
      cropIndex: state.cropIndex,
      activeCropIndex,
      deletedCropIndex,
      isLoading: state.isLoading,
      syncStatus: state.syncStatus,
      storageError: state.storageError,
      clearStorageError,
      cultivations: state.cultivations,
      saveCultivation,
      deleteCultivation,
      renameCultivation,
      mergeCultivations,
      tileTemplates: visibleTileTemplates,
      saveTileTemplate,
      deleteTileTemplate,
      renameTileTemplate,
      mergeTileTemplates,
      initGardens,
      registerBeforeGardenSwitchCallback,
      changeGarden,
      createGarden,
      renameGarden,
      deleteGarden,
      updateGarden,
      setGardenVisibility,
      markGardenSynced,
      syncGardenToDatabase,
      refreshAvailableGardens,
      refreshCropIndex,
      upsertCropEntry,
      removeCropEntry,
      softDeleteCrop,
      restoreCrop,
      renameCrop,
      updateCropImageMeta,
      updateCropTileTemplate,
      moveCrop,
      copyCrop,
    }),
    [
      state.gardens,
      state.activeGardenId,
      activeGarden,
      state.cropIndex,
      activeCropIndex,
      deletedCropIndex,
      state.isLoading,
      state.syncStatus,
      state.storageError,
      clearStorageError,
      state.cultivations,
      saveCultivation,
      deleteCultivation,
      renameCultivation,
      mergeCultivations,
      visibleTileTemplates,
      saveTileTemplate,
      deleteTileTemplate,
      renameTileTemplate,
      mergeTileTemplates,
      initGardens,
      registerBeforeGardenSwitchCallback,
      changeGarden,
      createGarden,
      renameGarden,
      deleteGarden,
      updateGarden,
      setGardenVisibility,
      markGardenSynced,
      syncGardenToDatabase,
      refreshAvailableGardens,
      refreshCropIndex,
      upsertCropEntry,
      removeCropEntry,
      softDeleteCrop,
      restoreCrop,
      renameCrop,
      updateCropImageMeta,
      updateCropTileTemplate,
      moveCrop,
      copyCrop,
    ],
  );

  return <GardenCtx.Provider value={value}>{children}</GardenCtx.Provider>;
}

// ─────────────────────────────────────────────────────────────────────────────
// Hook
// ─────────────────────────────────────────────────────────────────────────────
export function useGarden(): GardenContextType {
  const ctx = useContext(GardenCtx);
  if (!ctx) {
    throw new Error("useGarden() must be called inside <GardenProvider>.");
  }
  return ctx;
}
