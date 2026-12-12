import React, {
  createContext,
  useReducer,
  useContext,
  ReactNode,
  useEffect,
  useRef,
  useCallback,
} from "react";
import { Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

// Import types
import { Book, Garden, Crop } from "../types/types";
import {
  SearchParams,
  EnhancementProgress,
  SyncStatus,
  GardensContextType,
  FindStatusType,
  EndpointConfig, // Import from local types file
} from "./SavedCropsTypes";

// Import utilities
import { SavedCropsStorage } from "./SavedCropsStorage";
import { SavedCropsEnhancement } from "./SavedCropsEnhancement";

// Import existing dependencies
import { bookService } from "./BookService";
import { useSettings } from "./EndpointSettings"; // Remove EndpointConfig from this import
import {
  savedCropsReducerWithStorage,
  initialState,
  actions,
  SavedCropsState,
  Action,
  markCropsForBatchDeletion,
} from "./SavedCropsReducer";

// Import Firebase operations
import {
  loadCropsFromFirestore,
  loadCropsFromFirestoreForSync,
  saveCropsToFirestore,
  addCropToFirestore,
  updateCropInFirestore,
  deleteCropFromFirestore,
  batchDeleteCropsFromFirestore,
  uploadCropImageGlobal,
  removeCropImage,
  getOnlineGardens,
  createOnlineGarden,
  getGardenMetadata,
  renameOnlineGarden,
  deleteOnlineGarden,
  verifyPassword,
} from "../api/firebase/FirebaseService";

import {
  writeCropToDatabase,
  deleteGardenFromDatabase,
  deleteCrop,
  upsertGardenToDatabase,
} from "../api/cropdata";
import { getDefaultCropImage } from "../utils/defaultimages";

// Export types for external use
export type { FindStatusType, SearchParams, EnhancementProgress, SyncStatus };

const DEFAULT_DOCUMENT = "Demo";
const STORAGE_KEY_PREFIX = "library-lookup-crops-new-dev";
const GardenContext = createContext<GardensContextType | undefined>(undefined);

const console: Console = {
  ...globalThis.console,
  log: () => undefined,
};

export const SavedCropsProvider = ({ children }: { children: ReactNode }) => {
  const isInitializing = useRef(true); // NEW: Flag to prevent saves during initialization

  // Create a wrapped reducer that uses the initialization flag
  const wrappedReducerWithInitFlag = useCallback(
    (state: SavedCropsState, action: Action) => {
      return savedCropsReducerWithStorage(state, action, isInitializing);
    },
    [],
  );

  const [reducerState, dispatch] = useReducer(
    wrappedReducerWithInitFlag,
    initialState,
  );
  const { serverlessUrl, registerEndpointChangeCallback } = useSettings();

  const {
    crops,
    availableDocuments,
    syncStatus,
    enhancementProgress,
    isLoading,
    documentId,
    collectionName: currentDisplayName,
    collectionDisplayNames,
    gardens,
    activeGardenId,
  } = reducerState;

  const activeGarden = gardens.find((g) => g.id === activeGardenId) || null;
  const isChangingGarden = useRef(false);
  const isBulkSaving = useRef(false);

  // Note: ensureCropHasImage removed - crops without images now show placeholders

  const sanitizeForFirestore = (data: any): any => {
    if (data === undefined) {
      return null;
    }

    if (data === null || typeof data !== "object") {
      return data;
    }

    if (Array.isArray(data)) {
      return data.map((item) => sanitizeForFirestore(item));
    }

    const sanitized: Record<string, any> = {};
    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined) {
        sanitized[key] = sanitizeForFirestore(value);
      }
    }

    return sanitized;
  };

  // Initialize gardens and active garden
  useEffect(() => {
    const initialize = async () => {
      try {
        isChangingGarden.current = true; // Set flag at start

        // Initialize SQLite database first
        console.log("[SavedCrops] Starting database initialization...");
        await SavedCropsStorage.initializeDatabase();
        console.log("[SavedCrops] Database initialization completed");

        const savedId = await SavedCropsStorage.loadDocumentId();
        let storedGardens: Garden[] = [];
        let finalGardenId = DEFAULT_DOCUMENT;
        let finalGardenName = DEFAULT_DOCUMENT;

        try {
          console.log("[SavedCrops] Loading gardens from storage...");
          storedGardens = await SavedCropsStorage.loadGardensFromStorage();
          if (storedGardens.length > 0) {
            dispatch(actions.setGardens(storedGardens));
            console.log(
              `[SavedCrops] Loaded ${storedGardens.length} gardens from storage:`,
              storedGardens.map(
                (g) => `${g.id} (${g.storageType || "unknown"})`,
              ),
            );
          } else {
            // No gardens in storage - ensure initial state gardens get saved
            console.log(
              "[SavedCrops] No gardens in storage, saving initial gardens",
            );
            await SavedCropsStorage.saveGardensToStorage(gardens);
          }
        } catch (error) {
          console.error(
            "[SavedCrops] Error loading gardens from storage:",
            error,
          );
        }

        if (savedId) {
          try {
            const localGarden = storedGardens.find((g) => g.id === savedId);

            if (localGarden) {
              finalGardenId = savedId;
              finalGardenName = localGarden.name;
              dispatch(actions.setActiveGarden(savedId));
              dispatch(actions.changeGarden(savedId, localGarden.name));
            } else {
              // Garden not found locally - create a basic garden entry
              console.log(
                `Garden ${savedId} not found in local storage, creating basic entry`,
              );

              const garden: Garden = {
                id: savedId,
                name: savedId, // Use ID as name for now
                isProtected: false,
                lastModified: new Date().toISOString(),
              };

              finalGardenId = savedId;
              finalGardenName = savedId;
              dispatch(actions.addGarden(garden));
              dispatch(actions.setActiveGarden(savedId));
              dispatch(actions.changeGarden(savedId, savedId));
            }
          } catch (err) {
            console.error("Error setting saved garden:", err);
            dispatch(actions.setActiveGarden(DEFAULT_DOCUMENT));
            dispatch(actions.changeGarden(DEFAULT_DOCUMENT, DEFAULT_DOCUMENT));
          }
        } else {
          dispatch(actions.setActiveGarden(DEFAULT_DOCUMENT));
          dispatch(actions.changeGarden(DEFAULT_DOCUMENT, DEFAULT_DOCUMENT));
        }

        // Crops are NOT preloaded here any more. Loading every crop with all
        // of its books kept the whole garden in memory for the session, but
        // nothing on the live screens reads this legacy state: crops are
        // loaded through CropContext / GardenContext, and the remaining legacy
        // helpers fall back to reading the single crop they need from storage.

        console.log(
          `[SavedCrops] Initialization complete. Active garden: ${finalGardenId}`,
        );
        // Mark initialization as complete
        isInitializing.current = false;
      } catch (error) {
        console.error("[SavedCrops] Error during initialization:", error);
        isInitializing.current = false; // Ensure flag is reset even on error
        dispatch(actions.setActiveGarden(DEFAULT_DOCUMENT));
        dispatch(actions.changeGarden(DEFAULT_DOCUMENT, DEFAULT_DOCUMENT));
      } finally {
        // Mark initialization as complete and clear changing flag
        isInitializing.current = false;
        // Clear flag after crops are loaded
        setTimeout(() => {
          isChangingGarden.current = false;
        }, 100); // Reduced timeout since we've already loaded crops
      }
    };

    initialize();
  }, []);

  // REMOVED: Automatic crop loading when active garden changes
  // Crops should only load on explicit user action (download, sync, etc.)
  // useEffect(() => {
  //   if (!isChangingGarden.current && activeGardenId) {
  //     loadGardenCrops(activeGardenId);
  //   }
  // }, [activeGardenId]);

  const loadGardenCrops = async (gardenId: string) => {
    try {
      console.log(
        `[SavedCrops.loadGardenCrops] Loading crops from SQLite storage for garden: ${gardenId}`,
      );
      const localCrops = await SavedCropsStorage.loadFromStorage(gardenId);

      // Log what images were loaded before processing
      localCrops.forEach((crop) => {
        console.log(
          `[SavedCrops.loadGardenCrops] Loaded crop ${crop.id} with images: local=${crop.localImageUri?.substring(0, 60) || "null"}, remote=${crop.remoteImageUrl?.substring(0, 60) || "null"}`,
        );
      });

      // No need to add default images - let crops display placeholders
      dispatch(actions.setCrops(localCrops));
      console.log(
        `[SavedCrops.loadGardenCrops] ✓ Successfully loaded ${localCrops.length} crops from local storage`,
      );
    } catch (error) {
      console.error(
        `[SavedCrops.loadGardenCrops] ✗ CRITICAL ERROR loading garden crops from SQLite:`,
        error,
      );
      // DO NOT dispatch empty array - this would overwrite existing crops
      // Instead, keep current state and notify user of the error
      console.error(
        `[SavedCrops.loadGardenCrops] Keeping existing crops in state to prevent data loss. Current crop count: ${crops.length}`,
      );
      // Could show user notification here if needed
    }
  };

  // Garden management functions
  const changeGarden = async (
    gardenId: string,
    displayName?: string,
  ): Promise<boolean> => {
    if (!gardenId || gardenId === activeGardenId) return false;

    try {
      dispatch(actions.setLoading(true));
      isChangingGarden.current = true;

      let garden = gardens.find((g) => g.id === gardenId);
      const finalDisplayName = displayName || (garden ? garden.name : gardenId);

      if (!garden) {
        garden = {
          id: gardenId,
          name: finalDisplayName,
          lastModified: new Date().toISOString(),
          cropCount: 0,
        };
        dispatch(actions.addGarden(garden));
      }

      dispatch(actions.setActiveGarden(gardenId));
      dispatch(actions.changeGarden(gardenId, finalDisplayName));

      await SavedCropsStorage.saveDocumentId(gardenId);

      try {
        const updatedGardens = gardens.find((g) => g.id === gardenId)
          ? gardens
          : [...gardens, garden];
        await SavedCropsStorage.saveGardensToStorage(updatedGardens);
      } catch (storageError) {
        console.warn("Failed to save gardens to storage:", storageError);
      }

      // Load crops from local storage (SQLite/AsyncStorage) - no network calls
      await loadGardenCrops(gardenId);

      console.log(
        `[SavedCrops.changeGarden] Switched to garden ${gardenId}, loaded ${crops.length} crops from local storage`,
      );
      return true;
    } catch (error) {
      console.error("Error changing garden:", error);
      return false;
    } finally {
      dispatch(actions.setLoading(false));
      setTimeout(() => {
        isChangingGarden.current = false;
      }, 300);
    }
  };

  const createNewGarden = async (
    id: string,
    displayName: string,
    password?: string,
  ): Promise<void> => {
    try {
      if (!id || !displayName) {
        throw new Error("Garden ID and display name are required");
      }

      // Check if garden already exists locally
      const existingGarden = gardens.find((g) => g.id === id);
      if (existingGarden) {
        throw new Error(
          `A garden with ID "${id}" already exists. Please choose a different name.`,
        );
      }

      isChangingGarden.current = true;

      // Create the garden online first
      const result = await createOnlineGarden(id, displayName, password);
      if (result.error) {
        throw result.error;
      }

      // Only add to local state after successful online creation
      const newGarden: Garden = {
        id,
        name: displayName,
        isProtected: !!password,
        lastModified: new Date().toISOString(),
        cropCount: 0,
        storageType: "firebase", // Firebase-backed garden
        source: "firebase",
        needsSync: false,
        createdDate: new Date().toISOString(),
      };

      // Add garden to state - reducer automatically saves to storage
      dispatch(actions.addGarden(newGarden));
      dispatch(actions.setActiveGarden(id));
      dispatch(actions.changeGarden(id, displayName));

      // Clear crops for the new garden
      dispatch(actions.setCrops([]));

      // Refresh to sync with online state
      await refreshAvailableCollections();
    } catch (error) {
      console.error("Failed to create new garden:", error);
      throw error;
    } finally {
      setTimeout(() => {
        isChangingGarden.current = false;
      }, 500);
    }
  };

  /**
   * Create a new garden in local storage only (database-backed, not Firebase)
   * This is the local-first approach that doesn't touch Firebase.
   * The garden will be synced to the database on first explicit sync.
   */
  const createLocalGarden = async (
    id: string,
    displayName: string,
  ): Promise<void> => {
    try {
      if (!id || !displayName) {
        throw new Error("Garden ID and display name are required");
      }

      // Check if garden already exists locally
      const existingGarden = gardens.find((g) => g.id === id);
      if (existingGarden) {
        throw new Error(
          `A garden with ID "${id}" already exists. Please choose a different name.`,
        );
      }

      isChangingGarden.current = true;

      // Create the garden locally only (no Firebase call)
      const timestamp = new Date().toISOString();
      const newGarden: Garden = {
        id,
        name: displayName,
        isProtected: false,
        lastModified: timestamp,
        cropCount: 0,
        storageType: "database", // Use database storage, not Firebase
        source: "local", // Exists locally only until first sync
        needsSync: true, // Needs to be synced to database (legacy)
        isDirty: true, // Mark as dirty for delta sync
        createdDate: timestamp,
        lastEditedDate: timestamp, // Track edit timestamp for conflict resolution
      };

      console.log(
        `[SavedCrops.createLocalGarden] Creating local garden: ${id} (${displayName})`,
      );

      // Add garden to state - reducer automatically saves to SQLite storage
      dispatch(actions.addGarden(newGarden));
      dispatch(actions.setActiveGarden(id));
      dispatch(actions.changeGarden(id, displayName));

      // Clear crops for the new garden
      dispatch(actions.setCrops([]));

      console.log(
        `[SavedCrops.createLocalGarden] ✓ Garden created locally: ${id}`,
      );
    } catch (error) {
      console.error("Failed to create local garden:", error);
      throw error;
    } finally {
      setTimeout(() => {
        isChangingGarden.current = false;
      }, 500);
    }
  };

  const renameGarden = async (
    oldId: string,
    newName: string,
  ): Promise<boolean> => {
    try {
      const garden = gardens.find((g) => g.id === oldId);
      if (!garden) {
        console.error(`Garden with ID ${oldId} not found`);
        return false;
      }

      const result = await renameOnlineGarden(oldId, newName);

      const timestamp = new Date().toISOString();
      const updatedGarden: Garden = {
        ...garden,
        name: newName.trim(),
        lastModified: timestamp,
        lastEditedDate: timestamp, // Track edit timestamp for conflict resolution
        isDirty: true, // Mark as dirty for delta sync
      };

      dispatch(actions.updateGarden(updatedGarden));

      const updatedDisplayNames = {
        ...collectionDisplayNames,
        [oldId]: newName.trim(),
      };
      dispatch(actions.setCollectionDisplayNames(updatedDisplayNames));

      if (oldId === activeGardenId) {
        dispatch(actions.changeGarden(oldId, newName.trim()));
      }

      return true;
    } catch (error) {
      console.error("Failed to rename garden:", error);
      return false;
    }
  };

  const deleteGarden = async (gardenId: string): Promise<boolean> => {
    const timestamp = new Date().toISOString();
    let onlineDeletionSucceeded = false;
    let localDeletionSucceeded = false;
    let garden: Garden | undefined;

    try {
      console.log(
        `[${timestamp}][SavedCrops.deleteGarden] Starting deletion of garden: ${gardenId}`,
      );
      console.log(
        `[SavedCrops.deleteGarden] Current gardens before deletion:`,
        gardens.map((g) => g.id),
      );
      console.log(
        `[SavedCrops.deleteGarden] Using serverlessUrl: ${serverlessUrl}`,
      );

      dispatch(actions.setLoading(true));

      // Validation: Check if Demo garden
      if (gardenId === DEFAULT_DOCUMENT) {
        Alert.alert("Error", "The default garden cannot be deleted.");
        return false;
      }

      // Validation: Find garden in state
      garden = gardens.find((g) => g.id === gardenId);
      if (!garden) {
        console.error(
          `[SavedCrops.deleteGarden] Garden ${gardenId} not found in state`,
        );
        Alert.alert("Error", "Garden not found in local state.");
        return false;
      }

      console.log(
        `[SavedCrops.deleteGarden] Found garden:`,
        `${garden.id} (storageType: ${garden.storageType}, source: ${garden.source})`,
      );

      // Validation: Check serverless URL configuration
      if (!serverlessUrl) {
        console.warn(
          `[SavedCrops.deleteGarden] No serverlessUrl configured - can only delete locally`,
        );
      }

      // Handle database-backed gardens
      if (garden?.storageType === "database") {
        console.log(
          `[SavedCrops.deleteGarden] Deleting database-backed garden: ${gardenId}`,
        );

        // Delete from online database if it exists there
        if (
          (garden.source === "both" || garden.source === "database") &&
          serverlessUrl
        ) {
          try {
            console.log(
              `[SavedCrops.deleteGarden] Calling DELETE endpoint for garden: ${gardenId}`,
            );
            console.log(
              `[SavedCrops.deleteGarden] Request URL: ${serverlessUrl}/gardens/${encodeURIComponent(gardenId)}`,
            );

            const deleteResult = await deleteGardenFromDatabase(
              serverlessUrl,
              gardenId,
            );

            console.log(
              `[SavedCrops.deleteGarden] ✓ DELETE endpoint response:`,
              JSON.stringify(deleteResult, null, 2),
            );

            if (deleteResult.success) {
              onlineDeletionSucceeded = true;
              console.log(
                `[SavedCrops.deleteGarden] ✓ Garden marked as deleted in online database: ${gardenId}`,
              );
            } else {
              throw new Error(
                deleteResult.error || "DELETE endpoint returned success: false",
              );
            }
          } catch (error: any) {
            console.error(
              `[SavedCrops.deleteGarden] ❌ Failed to delete garden from online database:`,
              error,
            );

            // Prompt user for action
            const shouldContinue = await new Promise<boolean>((resolve) => {
              Alert.alert(
                "Online Deletion Failed",
                `Failed to delete garden "${garden?.name || gardenId}" from online database.\n\nError: ${error?.message || "Unknown error"}\n\nWould you like to delete it locally only? You can try syncing the deletion later when online.`,
                [
                  {
                    text: "Cancel",
                    style: "cancel",
                    onPress: () => resolve(false),
                  },
                  {
                    text: "Delete Locally Only",
                    style: "destructive",
                    onPress: () => resolve(true),
                  },
                ],
              );
            });

            if (!shouldContinue) {
              console.log(
                `[SavedCrops.deleteGarden] User cancelled deletion after online failure`,
              );
              return false;
            }

            console.log(
              `[SavedCrops.deleteGarden] Continuing with local-only deletion`,
            );
          }
        } else if (garden.source === "local") {
          console.log(
            `[SavedCrops.deleteGarden] Garden is local-only, no online deletion needed`,
          );
          onlineDeletionSucceeded = true; // Mark as succeeded since there's nothing to delete online
        } else {
          console.warn(
            `[SavedCrops.deleteGarden] No serverlessUrl configured, skipping online deletion`,
          );
        }

        // Delete crops from local SQLite storage
        console.log(
          `[SavedCrops.deleteGarden] Deleting crops from local storage...`,
        );
        const cropsInGarden = crops.filter((c) => !c.isDeleted);
        let cropsDeleted = 0;
        let cropsFailed = 0;

        for (const crop of cropsInGarden) {
          try {
            await SavedCropsStorage.hardDeleteCrop(crop.id);
            cropsDeleted++;
          } catch (error) {
            console.error(
              `Failed to delete crop ${crop.id} from local storage:`,
              error,
            );
            cropsFailed++;
          }
        }

        console.log(
          `[SavedCrops.deleteGarden] Crops deletion: ${cropsDeleted} deleted, ${cropsFailed} failed`,
        );
      } else {
        // Handle Firebase-backed gardens (existing behavior)
        console.log(
          `[SavedCrops.deleteGarden] Deleting Firebase-backed garden: ${gardenId}`,
        );
        try {
          const result = await deleteOnlineGarden(gardenId);
          if (result.error) {
            throw result.error;
          }
          onlineDeletionSucceeded = true;
        } catch (error) {
          console.error(
            `[SavedCrops.deleteGarden] Firebase deletion failed:`,
            error,
          );
          throw error;
        }
      }

      // Clean up local storage
      console.log(
        `[SavedCrops.deleteGarden] Cleaning up local storage for: ${gardenId}`,
      );
      const storageKey = `${STORAGE_KEY_PREFIX}${gardenId}`;
      await AsyncStorage.removeItem(storageKey);

      // Delete from SQLite/AsyncStorage BEFORE dispatching to React state
      console.log(
        `[SavedCrops.deleteGarden] Deleting garden from storage: ${gardenId}`,
      );
      await SavedCropsStorage.deleteGardenFromStorage(gardenId);
      console.log(`[SavedCrops.deleteGarden] ✓ Deleted garden from storage`);

      // Now dispatch to update React state
      console.log(
        `[SavedCrops.deleteGarden] Dispatching removeGarden to update state`,
      );
      dispatch(actions.removeGarden(gardenId));

      // Verify the deletion by reading back from storage
      const verifyGardens = await SavedCropsStorage.loadGardensFromStorage();
      console.log(
        `[SavedCrops.deleteGarden] Verification - read back from storage:`,
        verifyGardens.map((g) => g.id),
      );

      if (verifyGardens.some((g) => g.id === gardenId)) {
        const errorMsg = `Deleted garden ${gardenId} still exists in storage after deletion!`;
        console.error(`[SavedCrops.deleteGarden] ❌ ERROR: ${errorMsg}`);
        throw new Error(errorMsg);
      } else {
        console.log(
          `[SavedCrops.deleteGarden] ✓ Verified: garden ${gardenId} not in storage`,
        );
        localDeletionSucceeded = true;
      }

      // Switch to default garden if we deleted the active one
      if (gardenId === activeGardenId) {
        console.log(
          `[SavedCrops.deleteGarden] Switching to default garden (was active garden)`,
        );

        dispatch(actions.setActiveGarden(DEFAULT_DOCUMENT));
        dispatch(actions.changeGarden(DEFAULT_DOCUMENT, DEFAULT_DOCUMENT));
        await SavedCropsStorage.saveDocumentId(DEFAULT_DOCUMENT);

        console.log(
          `[SavedCrops.deleteGarden] ✓ Switched to default garden (crops not auto-loaded)`,
        );
      }

      console.log(
        `[SavedCrops.deleteGarden] ✓ Garden deleted successfully: ${gardenId}`,
      );
      console.log(
        `[SavedCrops.deleteGarden] Deletion status - Online: ${onlineDeletionSucceeded ? "✓" : "✗"}, Local: ${localDeletionSucceeded ? "✓" : "✗"}`,
      );
      console.log(
        `[SavedCrops.deleteGarden] Remaining gardens:`,
        gardens.filter((g) => g.id !== gardenId).map((g) => g.id),
      );

      return true;
    } catch (error: any) {
      console.error(
        `[SavedCrops.deleteGarden] ❌ Error deleting garden:`,
        error,
      );
      console.error(
        `[SavedCrops.deleteGarden] Error message: ${error?.message || "Unknown error"}`,
      );
      console.error(
        `[SavedCrops.deleteGarden] Deletion status - Online: ${onlineDeletionSucceeded ? "✓" : "✗"}, Local: ${localDeletionSucceeded ? "✓" : "✗"}`,
      );

      // Show error to user
      Alert.alert(
        "Deletion Failed",
        `Failed to delete garden "${garden?.name || gardenId}".\n\nError: ${error?.message || "Unknown error"}\n\nThe garden was not deleted. Please try again.`,
      );

      return false;
    } finally {
      dispatch(actions.setLoading(false));
    }
  };

  /**
   * Update a garden's sync-related fields after successful database sync
   */
  const updateGardenSyncStatus = (
    gardenId: string,
    updates: Partial<Garden>,
  ) => {
    const garden = gardens.find((g) => g.id === gardenId);
    if (!garden) {
      console.warn(
        `[SavedCrops.updateGardenSyncStatus] Garden not found: ${gardenId}`,
      );
      return;
    }

    const updatedGarden: Garden = {
      ...garden,
      ...updates,
      lastModified: new Date().toISOString(),
    };

    dispatch(actions.updateGarden(updatedGarden));
    console.log(
      `[SavedCrops.updateGardenSyncStatus] Updated garden: ${gardenId}`,
      updates,
    );
  };

  /**
   * Clear isDirty flag and update lastSyncedToDatabase after successful sync
   * Use this after uploading garden metadata to database
   */
  const updateGardenAfterSync = (gardenId: string) => {
    const garden = gardens.find((g) => g.id === gardenId);
    if (!garden) {
      console.warn(
        `[SavedCrops.updateGardenAfterSync] Garden not found: ${gardenId}`,
      );
      return;
    }

    const timestamp = new Date().toISOString();
    const updatedGarden: Garden = {
      ...garden,
      isDirty: false, // Clear dirty flag after successful sync
      lastSyncedToDatabase: timestamp,
      source: garden.source === "local" ? "both" : garden.source, // Upgrade from local to both
    };

    dispatch(actions.updateGarden(updatedGarden));
    console.log(
      `[SavedCrops.updateGardenAfterSync] Cleared dirty flag for garden: ${gardenId}`,
    );
  };

  const verifyGardenPassword = async (
    gardenId: string,
    password: string,
  ): Promise<boolean> => {
    try {
      const result = await verifyPassword(gardenId, password);

      if (result.error) {
        console.error("Error verifying password:", result.error);
        return false;
      }

      return result.data === true;
    } catch (error) {
      console.error("Error verifying password:", error);
      return false;
    }
  };

  const refreshAvailableCollections = async () => {
    try {
      dispatch(actions.setLoading(true));

      const result = await getOnlineGardens();
      if (result.data) {
        const firebaseGardens = result.data;

        // IMPORTANT: Merge Firebase gardens with existing local gardens
        // Do NOT replace all gardens - preserve local-only gardens
        const existingGardens = gardens;
        const mergedGardens: Garden[] = [];
        const firebaseGardenIds = new Set(firebaseGardens.map((g) => g.id));

        // 1. Keep all local-only gardens (database-backed, not in Firebase)
        existingGardens.forEach((garden) => {
          if (
            garden.storageType === "database" &&
            !firebaseGardenIds.has(garden.id)
          ) {
            // This is a local-only garden, preserve it
            console.log(
              `[refreshAvailableCollections] Preserving local garden: ${garden.id}`,
            );
            mergedGardens.push(garden);
          }
        });

        // 2. Add/update Firebase gardens
        firebaseGardens.forEach((firebaseGarden) => {
          const existingGarden = existingGardens.find(
            (g) => g.id === firebaseGarden.id,
          );
          if (existingGarden && existingGarden.storageType === "database") {
            // Garden exists locally with database storage - preserve local metadata
            mergedGardens.push({
              ...existingGarden,
              name: firebaseGarden.name, // Update name from Firebase
              isProtected: firebaseGarden.isProtected,
              lastModified:
                firebaseGarden.lastModified || existingGarden.lastModified,
            });
          } else {
            // Add Firebase garden (new or Firebase-backed)
            mergedGardens.push({
              ...firebaseGarden,
              storageType: firebaseGarden.storageType || "firebase", // Default to Firebase storage
            });
          }
        });

        console.log(
          `[refreshAvailableCollections] Merged gardens: ${mergedGardens.length} (${existingGardens.length} local + ${firebaseGardens.length} Firebase)`,
        );

        const gardenIds = mergedGardens.map((garden) => garden.id);
        dispatch(actions.setAvailableCollections(gardenIds));
        dispatch(actions.setGardens(mergedGardens));

        const displayNames: Record<string, string> = {};
        mergedGardens.forEach((garden) => {
          displayNames[garden.id] = garden.name;
        });
        dispatch(actions.setCollectionDisplayNames(displayNames));
      }
    } catch (error) {
      console.error("Failed to refresh available documents:", error);
    } finally {
      dispatch(actions.setLoading(false));
    }
  };

  const loadFromFirestore = async () => {
    dispatch(actions.setLoading(true));
    dispatch(actions.setSyncStatus({ isSyncing: true, error: null }));

    try {
      await new Promise((resolve) => setTimeout(resolve, 200));

      isChangingGarden.current = true;

      let gardenName = currentDisplayName;
      try {
        const metaResult = await getGardenMetadata(documentId);
        if (metaResult.data?.name) {
          gardenName = metaResult.data.name;
        }
      } catch (err) {
        console.warn(`Failed to get metadata for ${documentId}:`, err);
      }

      const result = await loadCropsFromFirestoreForSync(documentId);

      if (result.error) {
        throw result.error;
      }

      const safeData = result.data || [];

      // Mark crops as dirty with updated timestamps so they'll be uploaded to database
      // This ensures Firebase data can be transferred to the new database system
      const now = new Date().toISOString();
      const processedCrops = safeData.map((crop) => ({
        ...crop,
        isDirty: true, // Mark as dirty so database upload recognizes changes
        isLocalOnly: false,
        lastEdited: now, // Update timestamp so sync plan detects changes
        // Also mark all books as dirty to ensure they're uploaded
        books: (crop.books || []).map((book) => ({
          ...book,
          isDirty: true,
          lastEdited: now,
        })),
      }));

      dispatch(actions.setCrops(processedCrops));

      if (gardenName !== currentDisplayName) {
        dispatch(actions.changeGarden(documentId, gardenName));
      }

      dispatch(
        actions.setSyncStatus({
          lastSynced: new Date(),
          isSyncing: false,
          error: null,
        }),
      );

      try {
        await SavedCropsStorage.saveToStorage(processedCrops, documentId);
      } catch (storageError) {
        console.error("Error saving to AsyncStorage:", storageError);
      }

      return processedCrops;
    } catch (error) {
      console.error("Error loading crops from Firestore:", error);

      dispatch(
        actions.setSyncStatus({
          isSyncing: false,
          error: "Failed to load from cloud",
        }),
      );

      try {
        const fallbackCrops =
          await SavedCropsStorage.loadFromStorage(documentId);
        if (fallbackCrops.length > 0) {
          dispatch(actions.setCrops(fallbackCrops));
          return fallbackCrops;
        }
      } catch (storageError) {
        console.error("Fallback storage load failed:", storageError);
      }

      dispatch(actions.setCrops([]));
      return [];
    } finally {
      dispatch(actions.setLoading(false));

      setTimeout(() => {
        isChangingGarden.current = false;
      }, 300);
    }
  };

  const saveToFirestore = async (): Promise<void> => {
    // Guard: Skip Firebase sync for database-backed gardens
    if (activeGarden?.storageType === "database") {
      console.warn(
        "[SavedCrops.saveToFirestore] Skipping Firebase sync for database-backed garden:",
        activeGarden.id,
      );
      dispatch(
        actions.setSyncStatus({
          isSyncing: false,
          error:
            "This garden uses database storage. Use 'Sync to Database' instead.",
        }),
      );
      return;
    }

    dispatch(actions.setLoading(true));
    dispatch(actions.setSyncStatus({ isSyncing: true, error: null }));

    try {
      console.log(`Starting two-way sync for garden ${documentId}`);

      // Step 1: Loading from Firestore
      dispatch(
        actions.setSyncStatus({
          isSyncing: true,
          progress: {
            currentStep: "loading",
            processedCrops: 0,
            totalCrops: 0,
            addedCrops: 0,
            updatedCrops: 0,
            removedCrops: 0,
            localCrops: reducerState.crops.length,
            remoteCrops: 0,
            conflictsResolved: 0,
            localWins: 0,
            remoteWins: 0,
            addedToRemote: 0,
            addedToLocal: 0,
            updatedOnRemote: 0,
            updatedOnLocal: 0,
            softDeleted: 0,
            unchanged: 0,
            oversizedCount: 0,
            failedCrops: [],
          },
        }),
      );

      const remoteResult = await loadCropsFromFirestoreForSync(documentId);
      let remoteCrops: Crop[] = [];

      if (remoteResult.data && Array.isArray(remoteResult.data)) {
        remoteCrops = remoteResult.data;
      }

      console.log(
        `Found ${reducerState.crops.length} local crops and ${remoteCrops.length} remote crops`,
      );

      const remoteCropsMap = new Map(
        remoteCrops.map((crop) => [crop.id, crop]),
      );
      const localCropsMap = new Map(
        reducerState.crops.map((crop) => [crop.id, crop]),
      );

      const mergedCrops: Crop[] = [];
      const allCropIds = new Set([
        ...reducerState.crops.map((c) => c.id),
        ...remoteCrops.map((c) => c.id),
      ]);

      // Step 2: Merging changes with DETAILED operation tracking
      // Pre-validate crop sizes and identify oversized crops
      const MAX_SYNC_SIZE = 1000;
      const oversizedCrops: Array<{
        id: string;
        name: string;
        bookCount: number;
        reason: string;
      }> = [];

      reducerState.crops.forEach((crop) => {
        const bookCount = crop.books?.length || 0;
        if (bookCount > MAX_SYNC_SIZE && !crop.isDeleted) {
          oversizedCrops.push({
            id: crop.id,
            name: crop.name,
            bookCount,
            reason: `Crop has ${bookCount} books (max ${MAX_SYNC_SIZE} for sync)`,
          });
          console.warn(
            `[SavedCrops.saveToFirestore] Crop "${crop.name}" has ${bookCount} books and will not be synced (max ${MAX_SYNC_SIZE})`,
          );
        }
      });

      // Exclude deleted crops from counts for cleaner UX
      const activeLocalCrops = reducerState.crops.filter(
        (crop) => !crop.isDeleted,
      );
      const activeRemoteCrops = remoteCrops.filter((crop) => !crop.isDeleted);
      // Only count active crops in total (exclude any crop that's deleted in either local or remote)
      const activeCropIds = new Set([
        ...activeLocalCrops.map((c) => c.id),
        ...activeRemoteCrops.map((c) => c.id),
      ]);
      const totalCrops = activeCropIds.size;
      let processedCrops = 0;
      let addedCrops = 0;
      let updatedCrops = 0;
      let removedCrops = 0;
      let conflictsResolved = 0;
      let localWins = 0;
      let remoteWins = 0;
      // NEW: Detailed operation counters
      let addedToRemote = 0;
      let addedToLocal = 0;
      let updatedOnRemote = 0;
      let updatedOnLocal = 0;
      let unchanged = 0;

      dispatch(
        actions.setSyncStatus({
          isSyncing: true,
          progress: {
            currentStep: "merging",
            processedCrops: 0,
            totalCrops,
            addedCrops: 0,
            updatedCrops: 0,
            removedCrops: 0,
            localCrops: activeLocalCrops.length,
            remoteCrops: activeRemoteCrops.length,
            conflictsResolved: 0,
            localWins: 0,
            remoteWins: 0,
            addedToRemote: 0,
            addedToLocal: 0,
            updatedOnRemote: 0,
            updatedOnLocal: 0,
            softDeleted: 0,
            unchanged: 0,
            oversizedCount: oversizedCrops.length,
            failedCrops: oversizedCrops,
          },
        }),
      );

      for (const cropId of allCropIds) {
        const localCrop = localCropsMap.get(cropId);
        const remoteCrop = remoteCropsMap.get(cropId);

        if (localCrop && remoteCrop) {
          // Both exist - check if there's actually a conflict
          const localLastEdited = new Date(
            localCrop.lastEdited || localCrop.dateCreated,
          );
          const remoteLastEdited = new Date(
            remoteCrop.lastEdited || remoteCrop.dateCreated,
          );

          // Check for soft deletion first - handle deleted crops separately
          if (localCrop.isDeleted || remoteCrop.isDeleted) {
            // If local crop is deleted AND dirty, it means user just deleted it
            // Always keep the deletion regardless of remote timestamp
            if (localCrop.isDeleted && localCrop.isDirty) {
              mergedCrops.push(localCrop);
              console.log(
                `Deleted crop (local dirty): Keeping local deletion for ${cropId}`,
              );
            }
            // If remote is deleted, use remote version
            else if (remoteCrop.isDeleted) {
              mergedCrops.push({
                ...remoteCrop,
                isDirty: false,
                isLocalOnly: false,
              });
              console.log(
                `Deleted crop (remote): Using remote deletion for ${cropId}`,
              );
            }
            // Local is deleted but not dirty (synced before), use most recent
            else if (localLastEdited >= remoteLastEdited) {
              mergedCrops.push(localCrop);
              console.log(`Deleted crop: Using local version for ${cropId}`);
            } else {
              mergedCrops.push({
                ...remoteCrop,
                isDirty: false,
                isLocalOnly: false,
              });
              console.log(`Deleted crop: Using remote version for ${cropId}`);
            }
            // Don't count deleted crops in stats at all
            continue;
          }

          // Only count as conflict if timestamps are different OR crop is marked as dirty
          const hasConflict =
            localLastEdited.getTime() !== remoteLastEdited.getTime() ||
            localCrop.isDirty === true;

          if (hasConflict) {
            conflictsResolved++;

            if (localLastEdited >= remoteLastEdited || localCrop.isDirty) {
              mergedCrops.push(localCrop);
              localWins++;
              updatedOnRemote++;
              console.log(
                `Conflict resolved: Local version wins for crop ${cropId} (will be uploaded) - local: ${localLastEdited.toISOString()}, remote: ${remoteLastEdited.toISOString()}, dirty: ${
                  localCrop.isDirty
                }`,
              );
            } else {
              mergedCrops.push({
                ...remoteCrop,
                isDirty: false,
                isLocalOnly: false,
              });
              remoteWins++;
              updatedOnLocal++;
              console.log(
                `Conflict resolved: Remote version wins for crop ${cropId} (downloaded) - local: ${localLastEdited.toISOString()}, remote: ${remoteLastEdited.toISOString()}`,
              );
            }
            updatedCrops++;
          } else {
            // No conflict - crops are identical, use local version but mark as clean
            mergedCrops.push({
              ...localCrop,
              isDirty: false,
              isLocalOnly: false,
            });
            unchanged++;
            console.log(`No conflict for crop ${cropId} - crops are identical`);
          }
        } else if (localCrop) {
          // Local-only crop (will be uploaded)
          mergedCrops.push(localCrop);
          addedCrops++;
          addedToRemote++;
          console.log(`Adding local-only crop ${cropId} to remote`);
        } else if (remoteCrop) {
          // Remote-only crop - only add if not deleted
          if (!remoteCrop.isDeleted) {
            mergedCrops.push({
              ...remoteCrop,
              isDirty: false,
              isLocalOnly: false,
            });
            addedCrops++;
            addedToLocal++;
            console.log(`Adding remote-only crop ${cropId} to local`);
          } else {
            console.log(
              `Skipping remote-deleted crop ${cropId} - not adding to local`,
            );
          }
        }

        processedCrops++;

        // Update progress every few crops
        if (processedCrops % 3 === 0 || processedCrops === totalCrops) {
          dispatch(
            actions.setSyncStatus({
              isSyncing: true,
              progress: {
                currentStep: "merging",
                processedCrops,
                totalCrops,
                addedCrops,
                updatedCrops,
                removedCrops,
                localCrops: activeLocalCrops.length,
                remoteCrops: activeRemoteCrops.length,
                conflictsResolved,
                localWins,
                remoteWins,
                addedToRemote,
                addedToLocal,
                updatedOnRemote,
                updatedOnLocal,
                softDeleted: 0,
                unchanged,
                oversizedCount: oversizedCrops.length,
                failedCrops: oversizedCrops,
              },
            }),
          );
        }
      }

      console.log(
        `Merge complete: ${conflictsResolved} conflicts resolved (${localWins} local wins, ${remoteWins} remote wins), ` +
          `${addedToRemote} uploaded, ${addedToLocal} downloaded, ${updatedOnRemote} updated remotely, ` +
          `${updatedOnLocal} updated locally, ${unchanged} unchanged`,
      );

      // Step 3: Only upload crops that need syncing (dirty, deleted, or new)
      const cropsToUpload = mergedCrops.filter(
        (crop) => crop.isDirty || crop.isLocalOnly || crop.isDeleted,
      );

      const hasChanges = cropsToUpload.length > 0;

      // Track which crop IDs failed to sync (oversized)
      const failedCropIds = new Set(oversizedCrops.map((crop) => crop.id));

      // Track successfully deleted crops that can be cleaned up
      const successfullyDeletedIds = new Set<string>();
      // Also track crops that were already deleted on remote
      const remoteDeletedIds = new Set<string>(
        remoteCrops.filter((c) => c.isDeleted).map((c) => c.id),
      );

      if (hasChanges) {
        console.log(
          `Changes detected, uploading ${cropsToUpload.length} modified crops to Firestore (${oversizedCrops.length} oversized will be skipped)...`,
        );

        dispatch(
          actions.setSyncStatus({
            isSyncing: true,
            progress: {
              currentStep: "uploading",
              processedCrops: totalCrops,
              totalCrops,
              addedCrops,
              updatedCrops,
              removedCrops,
              localCrops: activeLocalCrops.length,
              remoteCrops: activeRemoteCrops.length,
              conflictsResolved,
              localWins,
              remoteWins,
              addedToRemote,
              addedToLocal,
              updatedOnRemote,
              updatedOnLocal,
              softDeleted: 0,
              unchanged,
              oversizedCount: oversizedCrops.length,
              failedCrops: oversizedCrops,
            },
          }),
        );

        const sanitizedCrops = sanitizeForFirestore(cropsToUpload);

        if (!activeGarden) {
          throw new Error("No active garden to save to");
        }

        // Upload only the changed crops and track successful operations
        for (const crop of sanitizedCrops) {
          try {
            // Skip oversized crops (but allow oversized crops to be marked deleted)
            const bookCount = crop.books?.length || 0;
            if (bookCount > MAX_SYNC_SIZE && !crop.isDeleted) {
              console.log(
                `[SavedCrops.saveToFirestore] Skipping oversized crop ${crop.id} (${crop.name}) with ${bookCount} books`,
              );
              continue;
            }

            if (crop.isDeleted) {
              // Mark the crop as deleted in Firestore
              const result = await updateCropInFirestore(crop, documentId);
              if (result.error) {
                console.error(
                  `Failed to mark crop ${crop.id} as deleted:`,
                  result.error,
                );
              } else {
                successfullyDeletedIds.add(crop.id);
                console.log(
                  `✓ Successfully marked crop ${crop.id} as deleted on server`,
                );
              }
            } else if (crop.isLocalOnly) {
              const result = await addCropToFirestore(crop, documentId);
              if (result.error) {
                console.error(`Failed to add crop ${crop.id}:`, result.error);
              }
            } else {
              const result = await updateCropInFirestore(crop, documentId);
              if (result.error) {
                console.error(
                  `Failed to update crop ${crop.id}:`,
                  result.error,
                );
              }
            }
          } catch (error) {
            console.error(`Error syncing crop ${crop.id}:`, error);
            // Continue with other crops
          }
        }

        console.log(
          `Successfully uploaded ${cropsToUpload.length - oversizedCrops.length} crops (${successfullyDeletedIds.size} deletions marked, ${oversizedCrops.length} oversized skipped)`,
        );
      } else {
        console.log("No changes detected, skipping Firestore upload");
      }

      // Step 4: Finalizing - always update local state to ensure clean flags
      dispatch(
        actions.setSyncStatus({
          isSyncing: true,
          progress: {
            currentStep: "finalizing",
            processedCrops: totalCrops,
            totalCrops,
            addedCrops,
            updatedCrops,
            removedCrops,
            localCrops: activeLocalCrops.length,
            remoteCrops: activeRemoteCrops.length,
            conflictsResolved,
            localWins,
            remoteWins,
            addedToRemote,
            addedToLocal,
            updatedOnRemote,
            updatedOnLocal,
            softDeleted: 0,
            unchanged,
            oversizedCount: oversizedCrops.length,
            failedCrops: oversizedCrops,
          },
        }),
      );

      // Mark crops as clean, but keep deleted crops AND oversized crops dirty
      const finalCrops = mergedCrops.map((crop) => ({
        ...crop,
        isDirty: crop.isDeleted || failedCropIds.has(crop.id) ? true : false, // Keep deleted and oversized crops dirty
        isLocalOnly: false,
      }));

      // Keep ALL crops in state (including deleted) until cleanup phase removes them
      // This ensures hasPendingChanges() can see them and sync tracking works properly
      dispatch(actions.setCrops(finalCrops));

      const activeCount = finalCrops.filter((c) => !c.isDeleted).length;
      const deletedCount = finalCrops.filter((c) => c.isDeleted).length;
      console.log(
        `[SavedCrops.saveToFirestore] State updated with ${finalCrops.length} total crops (${activeCount} active, ${deletedCount} deleted pending cleanup)...`,
      );

      // Save ALL crops (including deleted ones) to storage
      // We'll clean them up after confirming successful sync
      try {
        // Add timeout to prevent hanging forever
        const savePromise = SavedCropsStorage.saveToStorage(
          finalCrops,
          documentId,
        );
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(
            () => reject(new Error("Storage save timeout after 10s")),
            10000,
          ),
        );

        await Promise.race([savePromise, timeoutPromise]);
        const deletedInStorage = finalCrops.filter((c) => c.isDeleted).length;
        console.log(
          `[SavedCrops.saveToFirestore] ✓ Successfully saved ${finalCrops.length} crops to SQLite (including ${deletedInStorage} deleted)`,
        );
      } catch (storageError) {
        console.error(
          "[SavedCrops.saveToFirestore] ✗ CRITICAL: Error saving to SQLite after sync:",
          storageError,
        );
        // Don't throw - we still want to mark sync as complete even if local save fails
        // The data is already in Firestore and in React state
      }

      // Cleanup phase: Permanently delete soft-deleted crops that were successfully synced
      // Only delete crops that were confirmed deleted on the server OR already existed as deleted on remote
      const cropsToCleanup = Array.from(
        new Set([
          ...Array.from(successfullyDeletedIds),
          ...Array.from(remoteDeletedIds),
        ]),
      );

      if (cropsToCleanup.length > 0) {
        console.log(
          `[SavedCrops.saveToFirestore] Cleaning up ${cropsToCleanup.length} deleted crops (${successfullyDeletedIds.size} newly synced, ${remoteDeletedIds.size} from remote)...`,
        );

        try {
          // Delete from local SQLite storage only
          // Keep deleted crops in Firestore as tombstones so future syncs know they were deleted
          await SavedCropsStorage.hardDeleteCrops(cropsToCleanup);
          console.log(
            `[SavedCrops.saveToFirestore] ✓ Removed ${cropsToCleanup.length} deleted crops from local storage`,
          );
          console.log(
            `[SavedCrops.saveToFirestore] ℹ Keeping deleted crops in Firestore as deletion records`,
          );

          // Now remove cleaned up crops from state as well
          const cropsAfterCleanup = finalCrops.filter(
            (crop) => !cropsToCleanup.includes(crop.id),
          );
          dispatch(actions.setCrops(cropsAfterCleanup));
          console.log(
            `[SavedCrops.saveToFirestore] ✓ Removed ${cropsToCleanup.length} crops from state after cleanup`,
          );
        } catch (localError) {
          console.error(
            "[SavedCrops.saveToFirestore] Error cleaning up local storage:",
            localError,
          );
        }
      } else {
        console.log(
          "[SavedCrops.saveToFirestore] No deleted crops to clean up",
        );
      }

      console.log(
        `[SavedCrops.saveToFirestore] Setting sync status to complete...`,
      );

      dispatch(
        actions.setSyncStatus({
          lastSynced: new Date(),
          isSyncing: false,
          error: null,
          progress: {
            currentStep: "finalizing",
            processedCrops: totalCrops,
            totalCrops,
            addedCrops,
            updatedCrops,
            removedCrops,
            localCrops: activeLocalCrops.length,
            remoteCrops: activeRemoteCrops.length,
            conflictsResolved,
            localWins,
            remoteWins,
            addedToRemote,
            addedToLocal,
            updatedOnRemote,
            updatedOnLocal,
            softDeleted: 0,
            unchanged,
            oversizedCount: oversizedCrops.length,
            failedCrops: oversizedCrops,
          },
        }),
      );

      console.log(
        `[SavedCrops.saveToFirestore] ✓ Sync status marked as complete`,
      );

      const activeCropsCount = activeLocalCrops.length;
      const changesSummary = hasChanges
        ? `${activeCropsCount} active crops: ${addedToRemote} uploaded, ${addedToLocal} downloaded, ${updatedOnRemote} updated remotely, ${updatedOnLocal} updated locally, ${unchanged} unchanged`
        : `${activeCropsCount} active crops, no changes needed`;

      console.log(
        `[SavedCrops.saveToFirestore] Two-way sync completed successfully: ${changesSummary}`,
      );
    } catch (error) {
      console.error(
        "[SavedCrops.saveToFirestore] ✗ Error during sync with Firestore:",
        error,
      );

      dispatch(
        actions.setSyncStatus({
          isSyncing: false,
          error: `Sync failed: ${
            error instanceof Error ? error.message : String(error)
          }`,
          progress: null,
        }),
      );

      throw error;
    } finally {
      dispatch(actions.setLoading(false));

      // SAFETY NET: Always ensure isSyncing is set to false
      // This prevents the modal from getting stuck open
      dispatch(
        actions.setSyncStatus({
          isSyncing: false,
        }),
      );

      console.log(
        "[SavedCrops.saveToFirestore] Finally block executed, sync flag cleared",
      );
    }
  };

  const resetLocalChanges = async (): Promise<void> => {
    try {
      dispatch(actions.setLoading(true));
      dispatch(
        actions.setSyncStatus({
          isSyncing: true,
          error: null,
          progress: {
            currentStep: "loading",
            processedCrops: 0,
            totalCrops: 0,
            addedCrops: 0,
            updatedCrops: 0,
            removedCrops: 0,
            localCrops: reducerState.crops.length,
            remoteCrops: 0,
            conflictsResolved: 0,
            localWins: 0,
            remoteWins: 0,
            addedToRemote: 0,
            addedToLocal: 0,
            updatedOnRemote: 0,
            updatedOnLocal: 0,
            softDeleted: 0,
            unchanged: 0,
            oversizedCount: 0,
            failedCrops: [],
          },
        }),
      );

      console.log(`Resetting local changes for garden ${documentId}`);

      const result = await loadCropsFromFirestoreForSync(documentId);

      if (result.error) {
        throw result.error;
      }

      const safeData = result.data || [];
      const activeSafeData = safeData.filter((crop) => !crop.isDeleted);

      dispatch(
        actions.setSyncStatus({
          isSyncing: true,
          progress: {
            currentStep: "finalizing",
            processedCrops: activeSafeData.length,
            totalCrops: activeSafeData.length,
            addedCrops: 0,
            updatedCrops: activeSafeData.length,
            removedCrops: 0,
            localCrops: reducerState.crops.length,
            remoteCrops: activeSafeData.length,
            conflictsResolved: 0,
            localWins: 0,
            remoteWins: activeSafeData.length,
            addedToRemote: 0,
            addedToLocal: activeSafeData.length,
            updatedOnRemote: 0,
            updatedOnLocal: 0,
            softDeleted: 0,
            unchanged: 0,
            oversizedCount: 0,
            failedCrops: [],
          },
        }),
      );

      const processedCrops = activeSafeData.map((crop) => ({
        ...crop,
        isDirty: false,
        isLocalOnly: false,
      }));

      dispatch(actions.setCrops(processedCrops));

      try {
        await SavedCropsStorage.saveToStorage(processedCrops, documentId);
      } catch (storageError) {
        console.error("Error saving reset data to AsyncStorage:", storageError);
      }

      dispatch(
        actions.setSyncStatus({
          lastSynced: new Date(),
          isSyncing: false,
          error: null,
          progress: {
            currentStep: "finalizing",
            processedCrops: activeSafeData.length,
            totalCrops: activeSafeData.length,
            addedCrops: 0,
            updatedCrops: activeSafeData.length,
            removedCrops: 0,
            localCrops: reducerState.crops.length,
            remoteCrops: activeSafeData.length,
            conflictsResolved: 0,
            localWins: 0,
            remoteWins: activeSafeData.length,
            addedToRemote: 0,
            addedToLocal: activeSafeData.length,
            updatedOnRemote: 0,
            updatedOnLocal: 0,
            softDeleted: 0,
            unchanged: 0,
            oversizedCount: 0,
            failedCrops: [],
          },
        }),
      );

      console.log(`Successfully reset local changes for garden ${documentId}`);
    } catch (error) {
      console.error("Error resetting local changes:", error);

      dispatch(
        actions.setSyncStatus({
          isSyncing: false,
          error: `Reset failed: ${
            error instanceof Error ? error.message : String(error)
          }`,
          progress: null,
        }),
      );

      throw error;
    } finally {
      dispatch(actions.setLoading(false));
    }
  };

  const syncCrop = async (cropId: string) => {
    try {
      const crop = crops.find((c) => c.id === cropId);
      if (!crop) {
        console.error(`Cannot sync crop: Crop with ID ${cropId} not found`);
        return;
      }

      dispatch(actions.setSyncStatus({ isSyncing: true, error: null }));

      // No automatic image upload - use remoteImageUrl if available, otherwise don't include image
      const cropToSync = {
        ...crop,
        // Use remote URL for Firestore, fallback to nothing (let Firebase use default)
        ...(crop.remoteImageUrl && { image: crop.remoteImageUrl }),
      };

      const result = await updateCropInFirestore(cropToSync, documentId);

      if (result.error) {
        throw result.error;
      }

      dispatch(actions.markCropClean(cropId));

      dispatch(
        actions.setSyncStatus({
          lastSynced: new Date(),
          isSyncing: false,
          error: null,
        }),
      );

      console.log(`Successfully synced crop ${cropId} to Firestore`);
    } catch (error) {
      console.error("Error syncing crop to Firestore:", error);
      dispatch(
        actions.setSyncStatus({
          isSyncing: false,
          error: `Sync failed: ${
            error instanceof Error ? error.message : String(error)
          }`,
        }),
      );
    }
  };

  // Crop operations
  const createLocalCrop = (
    name: string,
    books: Book[] = [],
    searchParams?: SearchParams,
    type?: string,
    defaultImage?: string,
  ): Crop => {
    // Determine type with proper fallback logic
    const cropType = type
      ? type
      : searchParams?.source
        ? searchParams.source
        : "Display";

    // Ensure all books have lastEdited timestamps and are marked dirty so they
    // are included in the first upload/sync cycle after the crop is created.
    const booksWithTimestamps = (books || []).map((book) => ({
      ...book,
      lastEdited: book.lastEdited || new Date().toISOString(),
      isDirty: true,
    }));

    const newCrop: Crop = {
      id: Date.now().toString(),
      name,
      books: booksWithTimestamps,
      dateCreated: new Date().toISOString(),
      lastEdited: new Date().toISOString(),
      searchParams,
      isDirty: true,
      isLocalOnly: true,
      isDeleted: false,
      type: cropType,
      // No default image - let crops show placeholders
    };

    dispatch(actions.addCrop(newCrop));
    console.log(
      `[SavedCrops.createLocalCrop] Crop ${newCrop.id} (${name}) created in state, now saving to storage...`,
    );

    // CRITICAL: Save immediately after creating to ensure it persists
    // Use setTimeout to avoid blocking the UI, but the promise will still complete
    setTimeout(async () => {
      try {
        await SavedCropsStorage.saveCrop(newCrop, activeGardenId);
        console.log(
          `[SavedCrops.createLocalCrop] ✓ Crop ${newCrop.id} successfully saved to storage`,
        );
      } catch (error) {
        console.error(
          `[SavedCrops.createLocalCrop] ✗ Failed to save crop ${newCrop.id}:`,
          error,
        );
      }
    }, 0);

    return newCrop;
  };

  const addSavedCrop = async (
    crop: Crop,
    targetCollection?: string,
  ): Promise<Crop> => {
    // IMPORTANT: If this is a downloaded/synced crop (isLocalOnly === false),
    // preserve the server's crop_id. Otherwise, generate ID from crop name.
    // This ensures downloaded crops maintain their server identity and don't duplicate
    let cropId: string;
    if (crop.isLocalOnly === false && crop.id) {
      // Downloaded crop - preserve the server ID
      cropId = crop.id;
      console.log(
        `[SavedCrops.addSavedCrop] Preserving server ID for downloaded crop: ${cropId}`,
      );
    } else {
      // Local crop - generate ID from name
      cropId = crop.name
        ? crop.name
            .trim()
            .replace(/[^a-zA-Z0-9-_]/g, "-")
            .toLowerCase()
        : Date.now().toString();
      console.log(
        `[SavedCrops.addSavedCrop] Generated local ID from crop name: ${cropId}`,
      );
    }

    const newCrop: Crop = {
      id: cropId,
      name: crop.name || "Untitled Crop",
      books: crop.books ? crop.books : [],
      dateCreated: crop.dateCreated || new Date().toISOString(),
      lastEdited: crop.lastEdited || new Date().toISOString(),
      isDirty: false,
      type: crop.type || "Display",
      localImageUri: crop.localImageUri,
      remoteImageUrl: crop.remoteImageUrl,
      imageNeedsUpload: crop.imageNeedsUpload || false,
      isLocalOnly: crop.isLocalOnly ?? true,
      isDeleted: crop.isDeleted ?? false,
      ...(crop.searchParams && { searchParams: crop.searchParams }),
    };

    console.log(
      `[SavedCrops.addSavedCrop] Adding crop "${newCrop.name}" with ${newCrop.books.length} books (deleted: ${newCrop.books.filter((b) => b.deleted).length})`,
    );

    const targetDocumentId = targetCollection || documentId;

    try {
      // Save to Firebase (deprecated, will be removed)
      const result = await addCropToFirestore(newCrop, targetDocumentId);

      if (result.error) {
        throw result.error;
      }

      if (targetDocumentId === documentId) {
        dispatch(actions.addCrop(newCrop));

        // CRITICAL: Save to local storage (SQLite/AsyncStorage) so crop persists
        // This ensures crops are available when switching gardens without re-syncing
        console.log(
          `[SavedCrops.addSavedCrop] Saving crop "${newCrop.name}" (id: ${newCrop.id}) to local storage for garden: ${targetDocumentId}`,
        );
        await SavedCropsStorage.saveCrop(newCrop, targetDocumentId);
        console.log(
          `[SavedCrops.addSavedCrop] ✓ Crop "${newCrop.name}" saved to local storage`,
        );
      }

      return newCrop;
    } catch (error) {
      console.error("Error adding saved crop:", error);
      throw error;
    }
  };

  const saveIndividualCrop = async (
    crop: Crop,
    dirtyBooksOnly: boolean = false,
  ): Promise<void> => {
    // Skip individual saves if bulk save is in progress
    if (isBulkSaving.current) {
      console.log(
        `[SavedCrops] Skipping individual save for crop ${crop.id} - bulk save in progress`,
      );
      return;
    }

    try {
      await SavedCropsStorage.saveCrop(crop, activeGardenId, dirtyBooksOnly);
      console.log(
        `[SavedCrops] Saved individual crop ${crop.id} (${crop.name}) to storage (dirtyBooksOnly=${dirtyBooksOnly})`,
      );
    } catch (error) {
      console.error(`[SavedCrops] Failed to save crop ${crop.id}:`, error);
      throw error;
    }
  };

  /**
   * Immediately persist a set of dirty books to SQLite without going through
   * the full crop save path. Intended for user-driven book edits (checkbox,
   * status, notes, deletes) where we want zero-latency local persistence.
   *
   * - Skips write silently when a bulk sync is in progress (isBulkSaving guard).
   * - Swallows transaction-conflict errors so callers don't need to handle them.
   */
  const saveBooksImmediate = async (
    cropId: string,
    books: Book[],
  ): Promise<void> => {
    if (isBulkSaving.current) {
      console.log(
        `[SavedCrops.saveBooksImmediate] Skipping – bulk save in progress for crop ${cropId}`,
      );
      return;
    }
    if (books.length === 0) return;
    try {
      await SavedCropsStorage.saveDirtyBooks(cropId, books);
    } catch (error: any) {
      const isTransactionConflict =
        error?.message === "TRANSACTION_ACTIVE" ||
        error?.message === "NESTED_TRANSACTION" ||
        error?.message?.includes("transaction within a transaction");
      if (isTransactionConflict) {
        console.log(
          `[SavedCrops.saveBooksImmediate] ⚠ Transaction conflict for crop ${cropId} – will be saved on next autosave cycle`,
        );
        return;
      }
      console.error(
        `[SavedCrops.saveBooksImmediate] ✗ Failed to save books for crop ${cropId}:`,
        error,
      );
      // Don't re-throw – caller shouldn't need to handle storage errors for
      // user-driven edits; the React state is already updated.
    }
  };

  const updateSavedCropLocal = async (
    id: string,
    name?: string,
    books?: Book[],
    searchParams?: SearchParams,
    localImageUri?: string | null,
    type?: string,
    remoteImageUrl?: string | null,
  ) => {
    const existingCrop = crops.find((crop) => crop.id === id);

    if (!existingCrop) {
      // Crop is not in old SavedCrops state (e.g. created via new CropContext path).
      // Fall back to a direct SQLite load → merge → save so the metadata changes
      // are still persisted correctly without touching old-context state.
      console.log(
        `[SavedCrops.updateSavedCropLocal] Crop ${id} not in context state — attempting direct SQLite fallback`,
      );
      try {
        // Load just this crop rather than every crop in the garden.
        const sqliteCrop = await SavedCropsStorage.loadCropById(
          id,
          activeGardenId,
        );
        if (!sqliteCrop) {
          console.error(
            `[SavedCrops.updateSavedCropLocal] Crop ${id} not found in SQLite either — cannot update`,
          );
          return;
        }
        const sqliteUpdates: Partial<Crop> = {
          isDirty: true,
          lastEdited: new Date().toISOString(),
        };
        if (name !== undefined) sqliteUpdates.name = name;
        if (type !== undefined) sqliteUpdates.type = type;
        if (books !== undefined) sqliteUpdates.books = books;
        if (remoteImageUrl !== undefined) {
          sqliteUpdates.remoteImageUrl = remoteImageUrl || undefined;
          if (localImageUri === undefined)
            sqliteUpdates.imageNeedsUpload = false;
        }
        if (localImageUri === null) {
          sqliteUpdates.localImageUri = undefined;
          sqliteUpdates.imageNeedsUpload = false;
        } else if (localImageUri !== undefined) {
          sqliteUpdates.localImageUri = localImageUri;
          sqliteUpdates.imageNeedsUpload = true;
        }
        if (searchParams !== undefined) {
          const filteredP = Object.fromEntries(
            Object.entries(searchParams).filter(([_, v]) => v !== undefined),
          );
          sqliteUpdates.searchParams =
            Object.keys(filteredP).length > 0
              ? (filteredP as SearchParams)
              : undefined;
        }
        const mergedCrop: Crop = { ...sqliteCrop, ...sqliteUpdates };
        await SavedCropsStorage.saveCrop(mergedCrop, activeGardenId);
        console.log(
          `[SavedCrops.updateSavedCropLocal] ✓ SQLite fallback save complete for crop ${id}`,
        );
      } catch (err) {
        console.error(
          `[SavedCrops.updateSavedCropLocal] SQLite fallback failed for crop ${id}:`,
          err,
        );
      }
      return;
    }

    console.log(
      `[SavedCrops.updateSavedCropLocal] Updating crop ${id} with localImageUri param: ${localImageUri?.substring(0, 80) || "undefined/null"}`,
    );

    const updates: Partial<Crop> = {
      isDirty: true,
      lastEdited: new Date().toISOString(),
    };

    if (name !== undefined) updates.name = name;
    if (type !== undefined) updates.type = type;
    if (books !== undefined) updates.books = books;

    if (remoteImageUrl !== undefined) {
      updates.remoteImageUrl = remoteImageUrl || undefined;
      if (localImageUri === undefined) {
        updates.imageNeedsUpload = false;
      }
    }

    let filteredParams: Record<string, any> = {};

    // Handle local image updates
    if (localImageUri === null) {
      updates.localImageUri = undefined;
      updates.imageNeedsUpload = false; // No image to upload
      console.log(
        `[SavedCrops.updateSavedCropLocal] Image is null, clearing local image`,
      );
    } else if (localImageUri !== undefined) {
      updates.localImageUri = localImageUri;
      updates.imageNeedsUpload = true; // New/changed image needs upload
      console.log(
        `[SavedCrops.updateSavedCropLocal] Image is defined, setting as local: ${localImageUri?.substring(0, 80)} (needs upload)`,
      );
    }

    if (searchParams !== undefined) {
      filteredParams = Object.fromEntries(
        Object.entries(searchParams).filter(
          ([_, value]) => value !== undefined,
        ),
      );

      if (Object.keys(filteredParams).length > 0) {
        updates.searchParams = filteredParams as SearchParams;
      } else {
        updates.searchParams = undefined;
      }
    }

    dispatch(actions.updateCrop(id, updates));
    console.log(
      `[SavedCrops.updateSavedCropLocal] Crop ${id} updated in state, now saving to storage...`,
    );
    console.log(
      `[SavedCrops.updateSavedCropLocal] DIAGNOSTIC - lastEdited being set to: ${updates.lastEdited}`,
    );

    // CRITICAL: Explicitly save to storage after updating state via saveIndividualCrop
    // This ensures data persists even if app closes and respects isBulkSaving guard
    // FIX: Await completion to prevent race conditions where crops are read before save completes
    const updatedCrop = { ...existingCrop, ...updates };
    try {
      // Use differential save (dirtyBooksOnly=true) for performance
      await saveIndividualCrop(updatedCrop, true);
      console.log(
        `[SavedCrops.updateSavedCropLocal] ✓ Crop ${id} successfully saved to storage (differential)`,
      );
      console.log(
        `[SavedCrops.updateSavedCropLocal] DIAGNOSTIC - Saved with lastEdited: ${updatedCrop.lastEdited}`,
      );
    } catch (error: any) {
      // Handle transaction conflicts gracefully
      const isTransactionConflict =
        error?.message === "TRANSACTION_ACTIVE" ||
        error?.message === "NESTED_TRANSACTION";

      if (isTransactionConflict) {
        console.log(
          `[SavedCrops.updateSavedCropLocal] ⚠ Transaction conflict for crop ${id}, will retry later`,
        );
        // Don't throw - let autosave retry later
        return;
      }

      console.error(
        `[SavedCrops.updateSavedCropLocal] ✗ Failed to save crop ${id}:`,
        error,
      );
      throw error; // Re-throw so caller knows save failed
    }
  };

  /**
   * Updates a crop after a successful sync operation WITHOUT marking it as dirty.
   *
   * Unlike updateSavedCropLocal, this function:
   * - Does NOT set isDirty: true
   * - Does NOT update lastEdited timestamp
   * - Preserves sync-related timestamps (lastEdited, lastSyncedAt)
   *
   * Use this after syncing to database/server to avoid immediately marking
   * the crop as needing another sync.
   *
   * @param id - Crop ID
   * @param updates - Partial crop updates (books, name, type, etc.)
   */
  const updateSavedCropAfterSync = async (
    id: string,
    updates: Partial<Crop>,
  ) => {
    const existingCrop = crops.find((crop) => crop.id === id);

    if (!existingCrop) {
      // Crop is not in old SavedCrops state (e.g. created via new CropContext path).
      // Fall back to a direct SQLite load → merge → save so the post-sync metadata
      // (isDirty=false, lastSyncedAt, isLocalOnly=false) is still persisted correctly.
      console.log(
        `[SavedCrops.updateSavedCropAfterSync] Crop ${id} not in context state — attempting direct SQLite fallback`,
      );
      try {
        // Load just this crop rather than every crop in the garden.
        const sqliteCrop = await SavedCropsStorage.loadCropById(
          id,
          activeGardenId,
        );
        if (sqliteCrop) {
          const mergedCrop: Crop = {
            ...sqliteCrop,
            ...updates,
            isDirty: updates.isDirty !== undefined ? updates.isDirty : false,
            lastEdited: updates.lastEdited || sqliteCrop.lastEdited,
          };
          await SavedCropsStorage.saveCrop(mergedCrop, activeGardenId);
          console.log(
            `[SavedCrops.updateSavedCropAfterSync] ✓ Direct SQLite fallback succeeded for crop ${id}`,
          );
        } else {
          console.error(
            `[SavedCrops.updateSavedCropAfterSync] Crop ${id} not found in SQLite either`,
          );
        }
      } catch (err) {
        console.error(
          `[SavedCrops.updateSavedCropAfterSync] ✗ Direct SQLite fallback failed for crop ${id}:`,
          err,
        );
      }
      return;
    }

    console.log(
      `[SavedCrops.updateSavedCropAfterSync] Updating crop ${id} after sync (preserving isDirty=false)`,
    );

    // Apply updates without modifying isDirty or lastEdited unless explicitly provided
    const cropUpdates: Partial<Crop> = {
      ...updates,
      // Only override isDirty/lastEdited if explicitly provided in updates
      isDirty: updates.isDirty !== undefined ? updates.isDirty : false,
      lastEdited: updates.lastEdited || existingCrop.lastEdited,
    };

    dispatch(actions.updateCrop(id, cropUpdates));
    console.log(
      `[SavedCrops.updateSavedCropAfterSync] Crop ${id} updated in state, now saving to storage...`,
    );

    // Save to storage
    const updatedCrop = { ...existingCrop, ...cropUpdates };
    try {
      // Use full save (dirtyBooksOnly=false) after sync to persist complete state
      await saveIndividualCrop(updatedCrop, false);
      console.log(
        `[SavedCrops.updateSavedCropAfterSync] ✓ Crop ${id} successfully saved to storage (full save, isDirty: ${updatedCrop.isDirty})`,
      );
    } catch (error: any) {
      // Handle transaction conflicts gracefully
      const isTransactionConflict =
        error?.message === "TRANSACTION_ACTIVE" ||
        error?.message === "NESTED_TRANSACTION";

      if (isTransactionConflict) {
        console.log(
          `[SavedCrops.updateSavedCropAfterSync] ⚠ Transaction conflict for crop ${id}, will retry later`,
        );
        return;
      }

      console.error(
        `[SavedCrops.updateSavedCropAfterSync] ✗ Failed to save crop ${id}:`,
        error,
      );
      throw error;
    }
  };

  const updateSavedCrop = async (
    id: string,
    name?: string,
    books?: Book[],
    searchParams?: SearchParams,
    localImageUri?: string | null,
  ) => {
    dispatch(actions.setLoading(true));

    try {
      await updateSavedCropLocal(id, name, books, searchParams, localImageUri);

      if (
        name !== undefined ||
        books !== undefined ||
        searchParams !== undefined ||
        localImageUri !== undefined
      ) {
        await syncCrop(id);
      }
    } catch (error) {
      console.error("Error updating crop:", error);
    } finally {
      dispatch(actions.setLoading(false));
    }
  };

  const removeSavedCrop = async (id: string) => {
    console.log("Permanently removing crop:", id);
    dispatch(actions.removeCrop(id));
  };

  const removeSavedCrops = async (ids: string[]) => {
    console.log(`Soft deleting ${ids.length} crops:`, ids);

    try {
      dispatch(actions.setLoading(true));

      // Soft delete each crop
      for (const id of ids) {
        const cropToDelete = crops.find((c) => c.id === id);
        if (!cropToDelete) {
          console.error(`Cannot delete crop: Crop with ID ${id} not found`);
          continue;
        }

        // Dispatch soft delete and mark as dirty
        dispatch(actions.softDeleteCrop(id));
        dispatch(actions.markCropDirty(id));

        // Persist the deletion to storage immediately
        const deletedCrop = {
          ...cropToDelete,
          isDeleted: true,
          isDirty: true,
          lastEdited: new Date().toISOString(),
        };

        await SavedCropsStorage.saveCrop(deletedCrop, activeGardenId);
      }

      console.log(
        `${ids.length} crops marked for deletion. Use sync to apply changes to cloud.`,
      );
    } catch (error) {
      console.error("Error soft deleting crops:", error);
      throw error;
    } finally {
      dispatch(actions.setLoading(false));
    }
  };

  const uploadCropToFirestore = async (
    cropId: string,
  ): Promise<Crop | null> => {
    const crop = crops.find((c) => c.id === cropId);
    if (!crop) return null;

    try {
      if (crop.isLocalOnly) {
        const firestoreId = crop.id;

        // Use remote URL if available, otherwise no image
        // (Manual upload should happen before Firestore sync if image is needed)
        const remoteImageUrl = crop.remoteImageUrl;

        const cleanCrop: Crop = {
          id: firestoreId,
          name: crop.name || "Untitled Crop",
          books: crop.books || [],
          dateCreated: crop.dateCreated || new Date().toISOString(),
          type: crop.type || "Display",
          ...(remoteImageUrl && { localImageUri: remoteImageUrl }), // Note: Firebase still expects 'image' field, handled in FirebaseService
          ...(crop.searchParams && { searchParams: crop.searchParams }),
        };

        const result = await addCropToFirestore(cleanCrop, documentId);

        if (result.error) {
          throw result.error;
        }

        const newFirestoreCrop: Crop = {
          ...crop,
          isLocalOnly: false,
          isDirty: false,
          ...(remoteImageUrl && { remoteImageUrl }),
        };

        return newFirestoreCrop;
      } else {
        await syncCrop(cropId);
        return crop;
      }
    } catch (error) {
      console.error("Error uploading crop to Firestore:", error);
      throw error;
    }
  };

  const renameCrop = async (
    cropId: string,
    newName: string,
  ): Promise<boolean> => {
    try {
      dispatch(actions.setLoading(true));

      if (!cropId || !newName.trim()) {
        console.error("Invalid crop ID or name for rename operation");
        return false;
      }

      const cropToUpdate = reducerState.crops.find((c) => c.id === cropId);
      if (!cropToUpdate) {
        console.error(`Cannot rename crop: crop with ID ${cropId} not found`);
        return false;
      }

      const updatedCrop = {
        ...cropToUpdate,
        name: newName.trim(),
        isDirty: true,
        lastEdited: new Date().toISOString(),
      };

      dispatch(actions.renameCrop(cropId, newName.trim()));
      dispatch(actions.markCropDirty(cropId));

      try {
        await updateCropInFirestore(updatedCrop, documentId);
        dispatch(actions.markCropClean(cropId));
      } catch (syncError) {
        console.error("Error syncing rename to Firebase:", syncError);
      }

      // Note: SQLite persistence happens via updateSavedCropLocal in the save flow

      return true;
    } catch (error) {
      console.error("Error renaming crop:", error);
      return false;
    } finally {
      dispatch(actions.setLoading(false));
    }
  };

  const updateCropType = async (
    cropId: string,
    newType: string,
  ): Promise<boolean> => {
    try {
      dispatch(actions.setLoading(true));

      if (!cropId || !newType.trim()) {
        console.error("Invalid crop ID or type for update operation");
        return false;
      }

      const cropToUpdate = reducerState.crops.find((c) => c.id === cropId);
      if (!cropToUpdate) {
        console.error(
          `Cannot update crop type: crop with ID ${cropId} not found`,
        );
        return false;
      }

      dispatch(actions.updateCropType(cropId, newType.trim()));
      dispatch(actions.markCropDirty(cropId));

      try {
        const updatedCrop = {
          ...cropToUpdate,
          type: newType.trim(),
          isDirty: true,
          lastEdited: new Date().toISOString(),
        };

        await updateCropInFirestore(updatedCrop, documentId);
        dispatch(actions.markCropClean(cropId));
      } catch (syncError) {
        console.error("Error syncing type update to Firebase:", syncError);
      }

      // Note: SQLite persistence happens via updateSavedCropLocal in the save flow

      return true;
    } catch (error) {
      console.error("Error updating crop type:", error);
      return false;
    } finally {
      dispatch(actions.setLoading(false));
    }
  };

  const updateCropImage = async (cropId: string, localUri: string | null) => {
    dispatch(actions.setLoading(true));

    try {
      // Note: updateSavedCropLocal already handles the SQLite fallback for crops
      // that are not in the old SavedCrops context state (e.g. newly created crops).
      // No need to guard here — allow it to fall through to the correct path.
      console.log(
        `[SavedCrops.updateCropImage] Updating crop ${cropId} localImageUri to:`,
        localUri,
      );

      // Use updateSavedCropLocal to persist the image to storage (already saves to SQLite)
      await updateSavedCropLocal(
        cropId,
        undefined,
        undefined,
        undefined,
        localUri,
      );

      console.log(
        `[SavedCrops.updateCropImage] Successfully updated crop image and saved to SQLite`,
      );

      return localUri;
    } catch (error) {
      console.error("Failed to update crop image:", error);
      throw error;
    } finally {
      dispatch(actions.setLoading(false));
    }
  };

  /**
   * Manually upload a crop's local image to Firebase Storage
   * Returns true on success, false on failure
   */
  const uploadCropImageToFirebase = async (
    cropId: string,
  ): Promise<{ success: boolean; remoteImageUrl?: string }> => {
    const crop = crops.find((c) => c.id === cropId);
    if (!crop || !crop.localImageUri || !crop.imageNeedsUpload) {
      console.warn(
        `[SavedCrops.uploadCropImageToFirebase] Cannot upload: crop ${cropId} has no local image or doesn't need upload`,
      );
      return { success: false };
    }

    try {
      dispatch(actions.setLoading(true));

      console.log(
        `[SavedCrops.uploadCropImageToFirebase] Uploading image for crop ${cropId}...`,
      );

      // Upload image to Firebase Storage
      const remoteImageUrl = await uploadCropImageGlobal(
        documentId,
        cropId,
        crop.localImageUri,
      );

      console.log(
        `[SavedCrops.uploadCropImageToFirebase] Upload successful, URL: ${remoteImageUrl}`,
      );

      // Update crop with remote URL and clear upload flag
      dispatch(
        actions.updateCrop(cropId, {
          remoteImageUrl,
          imageNeedsUpload: false,
        }),
      );

      // Save to local storage
      const updatedCrop = {
        ...crop,
        remoteImageUrl,
        imageNeedsUpload: false,
      };
      await SavedCropsStorage.saveCrop(updatedCrop, activeGardenId);

      // Also update the database endpoint with the new remote image URL
      try {
        console.log(
          `[SavedCrops.uploadCropImageToFirebase] Syncing remote URL to database endpoint...`,
        );
        await writeCropToDatabase(
          serverlessUrl,
          cropId,
          crop.name,
          crop.type,
          remoteImageUrl,
          activeGardenId,
          crop.isDeleted,
          crop.lastEdited || new Date().toISOString(),
          crop.dateCreated,
          crop.notes,
        );
        console.log(
          `[SavedCrops.uploadCropImageToFirebase] Successfully synced remote URL to database`,
        );
      } catch (dbError) {
        console.warn(
          `[SavedCrops.uploadCropImageToFirebase] Failed to sync to database (non-critical):`,
          dbError,
        );
        // Don't fail the upload operation if database sync fails
      }

      console.log(
        `[SavedCrops.uploadCropImageToFirebase] Successfully updated crop ${cropId} with remote URL`,
      );

      return { success: true, remoteImageUrl };
    } catch (error) {
      console.error(
        `[SavedCrops.uploadCropImageToFirebase] Failed to upload image for crop ${cropId}:`,
        error,
      );
      return { success: false };
    } finally {
      dispatch(actions.setLoading(false));
    }
  };

  const softDeleteCrop = async (id: string) => {
    try {
      dispatch(actions.setLoading(true));

      const cropToDelete = crops.find((c) => c.id === id);
      if (!cropToDelete) {
        console.error(`Cannot delete crop: Crop with ID ${id} not found`);
        return;
      }

      dispatch(actions.softDeleteCrop(id));
      dispatch(actions.markCropDirty(id));

      // Persist the deletion to storage immediately
      const deletedCrop = {
        ...cropToDelete,
        isDeleted: true,
        isDirty: true,
        lastEdited: new Date().toISOString(),
      };

      try {
        await SavedCropsStorage.saveCrop(deletedCrop, activeGardenId);
        console.log(
          `Crop ${id} marked for deletion and saved to storage. Use sync to apply changes to cloud.`,
        );
      } catch (storageError) {
        console.error(
          `Failed to persist soft delete for crop ${id}:`,
          storageError,
        );
        throw storageError;
      }
    } catch (error) {
      console.error("Error soft deleting crop:", error);
    } finally {
      dispatch(actions.setLoading(false));
    }
  };

  /**
   * Mark a crop as clean (not dirty) after successful sync to database.
   * This clears the isDirty flag so the crop won't be redundantly uploaded.
   */
  const markCropClean = async (cropId: string) => {
    const crop = crops.find((c) => c.id === cropId);
    if (!crop) {
      console.error(`Cannot mark crop clean: Crop with ID ${cropId} not found`);
      return;
    }

    console.log(
      `[SavedCrops.markCropClean] Marking crop ${cropId} as clean (clearing isDirty flag)`,
    );
    dispatch(actions.markCropClean(cropId));

    // Persist to storage
    try {
      const cleanCrop = {
        ...crop,
        isDirty: false,
        isLocalOnly: false,
      };
      await SavedCropsStorage.saveCrop(cleanCrop, activeGardenId);
      console.log(
        `[SavedCrops.markCropClean] ✓ Crop ${cropId} marked clean and saved to storage`,
      );
    } catch (error) {
      console.error(
        `[SavedCrops.markCropClean] Failed to persist clean state for crop ${cropId}:`,
        error,
      );
    }
  };

  const restoreCrop = async (id: string) => {
    try {
      dispatch(actions.setLoading(true));

      const cropToRestore = crops.find((c) => c.id === id);
      if (!cropToRestore) {
        console.error(`Cannot restore crop: Crop with ID ${id} not found`);
        return;
      }

      dispatch(actions.restoreCrop(id));
      dispatch(actions.markCropDirty(id));

      console.log(
        `Crop ${id} restored locally. Use sync to apply changes to cloud.`,
      );
    } catch (error) {
      console.error("Error restoring crop:", error);
    } finally {
      dispatch(actions.setLoading(false));
    }
  };

  // Book operations
  const addBook = async (cropId: string, bookInput: Book | Book[]) => {
    try {
      const cropToUpdate = crops.find((crop) => crop.id === cropId);
      if (!cropToUpdate) {
        console.error(`Cannot add book: Crop with ID ${cropId} not found`);
        return;
      }

      if (Array.isArray(bookInput)) {
        if (bookInput.length > 0) {
          dispatch(actions.addBooks(cropId, bookInput));
          dispatch(actions.markCropDirty(cropId));
        }
      } else {
        dispatch(actions.addBook(cropId, bookInput));
        dispatch(actions.markCropDirty(cropId));
      }

      return Array.isArray(bookInput) ? bookInput.length : 1;
    } catch (error) {
      console.error("Error adding book(s):", error);
      return 0;
    }
  };

  const removeBook = async (cropId: string, bookIndex: number) => {
    try {
      const cropToUpdate = crops.find((crop) => crop.id === cropId);
      if (!cropToUpdate) {
        console.error(`Cannot remove book: Crop with ID ${cropId} not found`);
        return;
      }

      if (bookIndex < 0 || bookIndex >= cropToUpdate.books.length) {
        console.error(`Book index ${bookIndex} out of bounds`);
        return;
      }

      dispatch(actions.removeBook(cropId, bookIndex));
      dispatch(actions.markCropDirty(cropId));
    } catch (error) {
      console.error("Error removing book:", error);
    }
  };

  const updateBook = async (
    cropId: string,
    bookIndex: number,
    updatedBook: Book,
  ) => {
    try {
      const cropToUpdate = crops.find((crop) => crop.id === cropId);

      if (!cropToUpdate) {
        console.error(`Cannot update book: Crop with ID ${cropId} not found`);
        return;
      }

      if (bookIndex < 0 || bookIndex >= cropToUpdate.books.length) {
        console.error(`Book index ${bookIndex} out of bounds`);
        return;
      }

      dispatch(actions.updateBook(cropId, bookIndex, updatedBook));
      dispatch(actions.markCropDirty(cropId));
    } catch (error) {
      console.error("Error updating book:", error);
    }
  };

  // Enhancement function using the extracted utility
  const enhanceCropBooksWithMetadata = async (
    cropId: string,
    cropOverride?: Crop,
    preferredSource:
      "hybrid" | "openLibrary" | "googleBooks" | "syndetics" = "hybrid",
  ): Promise<void> => {
    const crop = cropOverride || crops.find((c) => c.id === cropId);
    if (!crop) {
      console.warn(`Enhancement skipped — no crop found for ID ${cropId}`);
      return;
    }

    const { updatedBooks, finalProgress } =
      await SavedCropsEnhancement.enhanceCropBooksWithMetadata(
        crop,
        serverlessUrl,
        preferredSource,
        (progress) => dispatch(actions.setEnhancementProgress(progress)),
      );

    if (updatedBooks.length > 0) {
      dispatch(actions.updateCrop(cropId, { books: updatedBooks }));
    }

    dispatch(actions.setEnhancementProgress(finalProgress));
  };

  const enhanceBooksWithMetadata = async (crop: Crop) => {
    for (let i = 0; i < crop.books.length; i++) {
      try {
        const book = crop.books[i];
        if (!book.CoverURL && !book.openLibraryData?.Description) {
          await fetchGoogleBooksData(crop.id, i);
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
      } catch (error) {
        console.error(`Error enhancing book ${i} in crop ${crop.id}:`, error);
      }
    }
  };

  const fetchGoogleBooksData = async (
    cropId: string,
    bookIndex: number,
  ): Promise<boolean> => {
    dispatch(actions.setLoading(true));

    try {
      const cropToUpdate = crops.find((crop) => crop.id === cropId);
      if (!cropToUpdate) {
        throw new Error(`Crop with ID ${cropId} not found`);
      }

      if (bookIndex < 0 || bookIndex >= cropToUpdate.books.length) {
        throw new Error(`Invalid book index ${bookIndex}`);
      }

      const book = cropToUpdate.books[bookIndex];
      const { updatedBook, success } =
        await SavedCropsEnhancement.fetchGoogleBooksData(book);

      if (success) {
        await updateBook(cropId, bookIndex, updatedBook);
      }

      return success;
    } catch (error) {
      console.error("Error in fetchGoogleBooksData:", error);
      return false;
    } finally {
      dispatch(actions.setLoading(false));
    }
  };

  const fetchPublicLibraryData = async (
    cropId: string,
    bookIndex: number,
  ): Promise<boolean> => {
    dispatch(actions.setLoading(true));

    try {
      const cropToUpdate = crops.find((crop) => crop.id === cropId);
      if (!cropToUpdate) {
        throw new Error(`Crop with ID ${cropId} not found`);
      }

      if (bookIndex < 0 || bookIndex >= cropToUpdate.books.length) {
        throw new Error(`Invalid book index ${bookIndex}`);
      }

      const book = cropToUpdate.books[bookIndex];
      const { updatedBook, success } =
        await SavedCropsEnhancement.fetchPublicLibraryData(book);

      if (success) {
        await updateBook(cropId, bookIndex, updatedBook);
      }

      return success;
    } catch (error) {
      console.error("Error in fetchPublicLibraryData:", error);
      return false;
    } finally {
      dispatch(actions.setLoading(false));
    }
  };

  const updateBookWithMetadata = async (
    cropId: string,
    bookIndex: number,
  ): Promise<{
    success: boolean;
    source?: "Google Books" | "Public Library" | null;
    message?: string;
  }> => {
    try {
      const cropToUpdate = crops.find((crop) => crop.id === cropId);
      if (!cropToUpdate) {
        return {
          success: false,
          message: `Crop with ID ${cropId} not found`,
        };
      }

      if (bookIndex < 0 || bookIndex >= cropToUpdate.books.length) {
        return {
          success: false,
          message: `Invalid book index ${bookIndex}`,
        };
      }

      const book = cropToUpdate.books[bookIndex];
      if (!book.Title) {
        return {
          success: false,
          message: "A book title is required to fetch metadata",
        };
      }

      const googleSuccess = await fetchGoogleBooksData(cropId, bookIndex);

      if (googleSuccess) {
        return {
          success: true,
          source: "Google Books",
          message: "Book metadata updated from Google Books!",
        };
      }

      const publicSuccess = await fetchPublicLibraryData(cropId, bookIndex);

      if (publicSuccess) {
        return {
          success: true,
          source: "Public Library",
          message: "Book metadata updated from public library data!",
        };
      }

      return {
        success: false,
        source: null,
        message: "No additional metadata could be found for this book.",
      };
    } catch (error) {
      console.error("Error in updateBookWithMetadata:", error);
      return {
        success: false,
        message: "An error occurred while fetching metadata",
      };
    }
  };

  const updateAllBooksWithMetadata = async (
    cropId: string,
  ): Promise<{
    totalBooks: number;
    updatedBooks: number;
    failedBooks: number;
    details: Array<{
      index: number;
      title: string;
      success: boolean;
      source?: "Google Books" | "Public Library" | null;
      message?: string;
    }>;
  }> => {
    dispatch(actions.setLoading(true));

    try {
      const crop = crops.find((c) => c.id === cropId);
      if (!crop) {
        return {
          totalBooks: 0,
          updatedBooks: 0,
          failedBooks: 0,
          details: [],
        };
      }

      const results = {
        totalBooks: crop.books.length,
        updatedBooks: 0,
        failedBooks: 0,
        details: [] as Array<{
          index: number;
          title: string;
          success: boolean;
          source?: "Google Books" | "Public Library" | null;
          message?: string;
        }>,
      };

      let updatedBooks = [...crop.books];

      for (let i = 0; i < crop.books.length; i++) {
        const book = crop.books[i];
        try {
          const result = await updateBookWithMetadata(cropId, i);

          results.details.push({
            index: i,
            title: book.Title || "Untitled",
            success: result.success,
            source: result.source,
            message: result.message || "",
          });

          if (result.success) {
            results.updatedBooks++;

            const currentCrop = crops.find((c) => c.id === cropId);
            if (currentCrop && i < currentCrop.books.length) {
              updatedBooks[i] = currentCrop.books[i];
            }
          } else {
            results.failedBooks++;
          }

          if (i < crop.books.length - 1) {
            await new Promise((resolve) => setTimeout(resolve, 500));
          }
        } catch (error) {
          console.error(`Error processing book at index ${i}:`, error);
          results.details.push({
            index: i,
            title: book.Title || "Untitled",
            success: false,
            message: `Error: ${
              error instanceof Error ? error.message : String(error)
            }`,
          });
          results.failedBooks++;
        }
      }

      return results;
    } finally {
      dispatch(actions.setLoading(false));
    }
  };

  const enhanceAllBooks = async (cropId: string): Promise<number> => {
    const crop = crops.find((c) => c.id === cropId);
    if (!crop) return 0;

    let updatedCount = 0;

    for (let i = 0; i < crop.books.length; i++) {
      const success = await fetchGoogleBooksData(cropId, i);
      if (!success) {
        const fallback = await fetchPublicLibraryData(cropId, i);
        if (fallback) updatedCount++;
      } else {
        updatedCount++;
      }

      await new Promise((r) => setTimeout(r, 400));
    }

    return updatedCount;
  };

  const getBookCover = async (
    cropId: string,
    bookIndex: number,
    title: string,
    author: string,
  ): Promise<string | null> => {
    return null;
  };

  // Utility functions
  const hasPendingChanges = () => {
    // Check all crops including deleted ones for pending changes
    return reducerState.crops.some((crop) => crop.isDirty === true);
  };

  // Wrap getCropById in useCallback to optimize HarvestScreen's crop memoization
  const getCropById = useCallback(
    (id: string) => {
      return crops.find((crop) => crop.id === id);
    },
    [crops],
  );

  const getActiveCrops = () => {
    return crops.filter((crop) => !crop.isDeleted);
  };

  const getDeletedCrops = () => {
    return crops.filter((crop) => crop.isDeleted === true);
  };

  const getAllCrops = () => {
    // DIAGNOSTIC: Log sample crops to verify lastEdited is preserved
    if (crops.length > 0) {
      const sample = crops[0];
      console.log(
        `[SavedCrops.getAllCrops] DIAGNOSTIC - Returning ${crops.length} crops. Sample crop "${sample.name}" has lastEdited: ${sample.lastEdited}`,
      );
    }
    return crops; // Returns all crops, both active and deleted
  };

  // NEW: Add function to handle endpoint changes
  const handleEndpointChange = useCallback(
    async (newConfig: EndpointConfig, oldConfig: EndpointConfig) => {
      try {
        console.log(
          `[SavedCrops] Handling endpoint change from ${oldConfig.label} to ${newConfig.label}`,
        );

        dispatch(actions.setLoading(true));
        isChangingGarden.current = true;

        // Clear ALL local storage (gardens, crops, metadata) to prevent race conditions
        console.log(
          "[SavedCrops] Clearing all local storage for tenancy switch",
        );
        await SavedCropsStorage.clearAllData();

        // Set up fresh Demo garden for the new tenancy
        const freshDemoGarden: Garden = {
          id: "Demo",
          name: "Demo",
          cropCount: 0,
          lastModified: new Date().toISOString(),
          storageType: "firebase",
          source: "firebase",
          needsSync: false,
          createdDate: new Date().toISOString(),
        };

        // Update state with fresh Demo garden and no crops
        dispatch(actions.setGardens([freshDemoGarden]));
        dispatch(actions.setActiveGarden("Demo"));
        dispatch(actions.changeGarden("Demo", "Demo"));
        dispatch(actions.setCrops([]));

        // Save fresh state to storage
        await SavedCropsStorage.saveGardensToStorage([freshDemoGarden]);
        await SavedCropsStorage.saveDocumentId("Demo");

        // Refresh available collections from new endpoint
        await refreshAvailableCollections();

        console.log(
          `[SavedCrops] Successfully switched to ${newConfig.label} endpoint (local storage cleared, no crops auto-loaded)`,
        );
      } catch (error) {
        console.error("Error handling endpoint change:", error);
        // Fallback: ensure we're at least in a clean Demo state
        dispatch(actions.setActiveGarden("Demo"));
        dispatch(actions.changeGarden("Demo", "Demo"));
        dispatch(actions.setCrops([]));
      } finally {
        dispatch(actions.setLoading(false));
        setTimeout(() => {
          isChangingGarden.current = false;
        }, 300);
      }
    },
    [], // Empty deps - dispatch and refs are stable, avoid changeGarden to prevent infinite loop
  );

  // NEW: Register the endpoint change callback
  useEffect(() => {
    const unregister = registerEndpointChangeCallback(handleEndpointChange);

    return unregister;
  }, [handleEndpointChange, registerEndpointChangeCallback]);

  return (
    <GardenContext.Provider
      value={{
        // State
        crops,
        isLoading,
        gardens,
        activeGarden,
        syncStatus,
        collectionName: currentDisplayName || documentId,
        availableCollections: availableDocuments,
        collectionDisplayNames,
        enhancementProgress,
        documentId,

        // Garden operations
        changeGarden,
        createNewGarden,
        createLocalGarden,
        renameGarden,
        deleteGarden,
        updateGardenSyncStatus,
        updateGardenAfterSync,
        verifyGardenPassword,
        refreshAvailableCollections,

        // Firebase operations
        loadFromFirestore,
        saveToFirestore,
        syncCrop,
        resetLocalChanges,

        // Crop operations
        createLocalCrop,
        addSavedCrop,
        updateSavedCropLocal,
        updateSavedCropAfterSync,
        updateSavedCrop,
        removeSavedCrop,
        removeSavedCrops,
        uploadCropToFirestore,
        renameCrop,
        updateCropType,
        updateCropImage,
        uploadCropImageToFirebase,
        softDeleteCrop,
        restoreCrop,
        markCropClean,
        getActiveCrops,
        getDeletedCrops,
        getAllCrops,
        getCropById,
        hasPendingChanges,
        saveIndividualCrop,
        saveBooksImmediate,

        // Book operations
        addBook,
        removeBook,
        updateBook,
        enhanceCropBooksWithMetadata,
        enhanceBooksWithMetadata,
        updateBookWithMetadata,
        updateAllBooksWithMetadata,
        enhanceAllBooks,
        getBookCover,
        fetchPublicLibraryData,
        fetchGoogleBooksData,
      }}
    >
      {children}
    </GardenContext.Provider>
  );
};

export const useSavedCrops = () => {
  const context = useContext(GardenContext);
  if (context === undefined) {
    throw new Error("useSavedCrops must be used within a SavedCropsProvider");
  }
  return context;
};
