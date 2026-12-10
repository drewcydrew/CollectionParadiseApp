import { Book } from "../types/types";
import {
  SearchParams,
  EnhancementProgress,
  SyncStatus,
} from "./SavedCropsTypes"; // Import from types file
import { Crop } from "../types/types";
import { Garden } from "../types/types";
import { SavedCropsStorage } from "./SavedCropsStorage";

const console: Console = {
  ...globalThis.console,
  log: () => undefined,
};

const STORAGE_KEY_PREFIX = "library-lookup-crops-";
const DOCUMENT_ID_STORAGE_KEY = "library-lookup-active-document";
const GARDENS_STORAGE_KEY = "library-lookup-gardens-dev";

// Track crops being batch-deleted to avoid double-deletion
const batchDeletingCrops = new Set<string>();

// Helper function to save crops using new SQLite storage
const saveToStorage = async (crops: Crop[], documentId: string) => {
  try {
    await SavedCropsStorage.saveToStorage(crops, documentId);
    console.log(
      `Successfully saved ${crops.length} crops to storage for garden ${documentId}`,
    );
  } catch (error) {
    console.error("Error saving crops to storage:", error);
    throw error;
  }
};

// Helper function to save document ID using new SQLite storage
const saveDocumentId = async (documentId: string) => {
  try {
    await SavedCropsStorage.saveDocumentId(documentId);
  } catch (error) {
    console.error("Error saving document ID to storage:", error);
  }
};

// Helper function to save gardens using new SQLite storage
const saveGardensToStorage = async (gardens: Garden[]) => {
  try {
    await SavedCropsStorage.saveGardensToStorage(gardens);
  } catch (error) {
    console.error("Error saving gardens to storage:", error);
  }
};

// Update the savedCropsReducerWithStorage function to use the storage utility
export const savedCropsReducerWithStorage = (
  state: SavedCropsState,
  action: Action,
  isInitializing?: React.MutableRefObject<boolean>,
): SavedCropsState => {
  const nextState = savedCropsReducer(state, action);

  switch (action.type) {
    case ACTIONS.REMOVE_CROP:
      // Skip saves during initialization to prevent database conflicts
      if (isInitializing?.current) {
        console.log(
          `[SavedCropsReducer] Skipping hard delete for ${action.type} - initialization in progress`,
        );
        break;
      }

      const typedAction = action as {
        type: typeof ACTIONS.REMOVE_CROP;
        payload: string;
      };

      // Skip database deletion if crop is being batch-deleted
      if (batchDeletingCrops.has(typedAction.payload)) {
        console.log(
          `[SavedCropsReducer] Skipping individual delete for ${typedAction.payload} - part of batch deletion`,
        );
        batchDeletingCrops.delete(typedAction.payload);
        break;
      }

      // Soft-delete is sufficient — crops are kept in SQLite as tombstones so
      // the sync system can propagate the deletion to the server.  Hard-deleting
      // by crop_id (no garden_id filter) was previously called here but caused
      // data loss when the same crop_id existed in a second garden after a move.
      break;

    case ACTIONS.SET_CROPS:
    case ACTIONS.ADD_CROP:
    case ACTIONS.UPDATE_CROP:
    case ACTIONS.ADD_BOOK:
    case ACTIONS.ADD_BOOKS:
    case ACTIONS.REMOVE_BOOK:
    case ACTIONS.UPDATE_BOOK:
    case ACTIONS.MARK_CROP_CLEAN:
    case ACTIONS.MARK_CROP_DIRTY:
    case ACTIONS.UPDATE_CROP_IMAGE:
    case ACTIONS.RENAME_CROP:
    case ACTIONS.UPDATE_CROP_TYPE:
      // Skip saves during initialization to prevent database conflicts
      if (isInitializing?.current) {
        console.log(
          `[SavedCropsReducer] Skipping save for ${action.type} - initialization in progress`,
        );
        break;
      }

      // All these actions modify the crops array
      // NOTE: Saves are now explicit in context functions, not auto-triggered from reducer
      console.log(
        `[SavedCropsReducer] State updated for action: ${action.type}, crops count: ${nextState.crops.length}`,
      );
      break;

    case ACTIONS.SET_GARDENS:
    case ACTIONS.ADD_GARDEN:
    case ACTIONS.UPDATE_GARDEN:
    case ACTIONS.REMOVE_GARDEN:
      // Save gardens to AsyncStorage
      console.log(
        `[SavedCropsReducer] Saving gardens to storage: ${action.type}, count: ${nextState.gardens.length}`,
      );
      if (action.type === ACTIONS.REMOVE_GARDEN) {
        console.log(
          `[SavedCropsReducer] Garden removed, remaining gardens:`,
          nextState.gardens.map((g) => g.id),
        );
      }
      setTimeout(() => {
        SavedCropsStorage.saveGardensToStorage(nextState.gardens).catch(
          (error) => {
            console.error("[SavedCropsReducer] Failed to save gardens:", error);
          },
        );
      }, 0);
      break;

    case ACTIONS.SET_ACTIVE_GARDEN:
      // When setting active garden, save the document ID
      setTimeout(() => {
        SavedCropsStorage.saveDocumentId(nextState.activeGardenId);
      }, 0);
      break;
  }

  // Return the next state
  return nextState;
};

// Define action types as constants
export const ACTIONS = {
  SET_LOADING: "SET_LOADING",
  SET_CROPS: "SET_CROPS",
  ADD_CROP: "ADD_CROP",
  UPDATE_CROP: "UPDATE_CROP",
  REMOVE_CROP: "REMOVE_CROP",
  SET_COLLECTION_NAME: "SET_COLLECTION_NAME",
  SET_SYNC_STATUS: "SET_SYNC_STATUS",
  SET_AVAILABLE_COLLECTIONS: "SET_AVAILABLE_COLLECTIONS",
  SET_ENHANCEMENT_PROGRESS: "SET_ENHANCEMENT_PROGRESS",
  ADD_BOOK: "ADD_BOOK",
  ADD_BOOKS: "ADD_BOOKS",
  REMOVE_BOOK: "REMOVE_BOOK",
  UPDATE_BOOK: "UPDATE_BOOK",
  MARK_CROP_CLEAN: "MARK_CROP_CLEAN",
  MARK_CROP_DIRTY: "MARK_CROP_DIRTY",
  UPDATE_CROP_IMAGE: "UPDATE_CROP_IMAGE",
  CHANGE_GARDEN: "CHANGE_GARDEN",
  SET_COLLECTION_DISPLAY_NAMES: "SET_COLLECTION_DISPLAY_NAMES",
  UPDATE_COLLECTION_DISPLAY_NAME: "UPDATE_COLLECTION_DISPLAY_NAME",
  RENAME_CROP: "RENAME_CROP",
  UPDATE_CROP_TYPE: "UPDATE_CROP_TYPE",
  SET_GARDENS: "SET_GARDENS",
  ADD_GARDEN: "ADD_GARDEN",
  UPDATE_GARDEN: "UPDATE_GARDEN",
  REMOVE_GARDEN: "REMOVE_GARDEN",
  SET_ACTIVE_GARDEN: "SET_ACTIVE_GARDEN",
  SOFT_DELETE_CROP: "SOFT_DELETE_CROP",
  RESTORE_CROP: "RESTORE_CROP",
  UPDATE_LAST_EDITED: "UPDATE_LAST_EDITED",
  SET_RATE_LIMITED_COUNT: "SET_RATE_LIMITED_COUNT",
};

// Define the state interface
export interface SavedCropsState {
  crops: Crop[];
  isLoading: boolean;
  documentId: string;
  collectionName: string;
  enhancementProgress: EnhancementProgress | null;
  availableDocuments: string[];
  syncStatus: SyncStatus;
  collectionDisplayNames: Record<string, string>;

  gardens: Garden[];
  activeGardenId: string;
  rateLimitedCount: number;
  openLibraryRateLimitedCount: number;
  googleBooksRateLimitedCount: number;
  syndeticsCount: number; // NEW
}

// Define initial state
export const initialState: SavedCropsState = {
  crops: [],
  isLoading: false,
  documentId: "Demo",
  collectionName: "Demo",
  enhancementProgress: null,
  availableDocuments: ["Demo"],
  syncStatus: {
    lastSynced: null,
    isSyncing: false,
    error: null,
  },
  collectionDisplayNames: {},

  gardens: [
    {
      id: "Demo",
      name: "Demo",
      cropCount: 0,
      lastModified: new Date().toISOString(),
      storageType: "firebase", // Demo garden uses Firebase (for backward compatibility)
      source: "firebase",
      needsSync: false,
      createdDate: new Date().toISOString(),
    },
  ],
  activeGardenId: "Demo",
  rateLimitedCount: 0,
  openLibraryRateLimitedCount: 0,
  googleBooksRateLimitedCount: 0,
  syndeticsCount: 0, // NEW
};

// Define action types
export type Action =
  | { type: typeof ACTIONS.SET_LOADING; payload: boolean }
  | { type: typeof ACTIONS.SET_CROPS; payload: Crop[] }
  | { type: typeof ACTIONS.ADD_CROP; payload: Crop }
  | {
      type: typeof ACTIONS.UPDATE_CROP;
      payload: { id: string; updates: Partial<Crop> };
    }
  | { type: typeof ACTIONS.REMOVE_CROP; payload: string }
  | { type: typeof ACTIONS.SET_COLLECTION_NAME; payload: string }
  | { type: typeof ACTIONS.SET_SYNC_STATUS; payload: Partial<SyncStatus> }
  | { type: typeof ACTIONS.SET_AVAILABLE_COLLECTIONS; payload: string[] }
  | {
      type: typeof ACTIONS.SET_ENHANCEMENT_PROGRESS;
      payload: EnhancementProgress | null;
    }
  | { type: typeof ACTIONS.ADD_BOOK; payload: { cropId: string; book: Book } }
  | {
      type: typeof ACTIONS.ADD_BOOKS;
      payload: { cropId: string; books: Book[] };
    }
  | {
      type: typeof ACTIONS.REMOVE_BOOK;
      payload: { cropId: string; bookIndex: number };
    }
  | {
      type: typeof ACTIONS.UPDATE_BOOK;
      payload: { cropId: string; bookIndex: number; book: Book };
    }
  | { type: typeof ACTIONS.MARK_CROP_CLEAN; payload: string }
  | { type: typeof ACTIONS.MARK_CROP_DIRTY; payload: string }
  | {
      type: typeof ACTIONS.CHANGE_GARDEN;
      payload: { gardenId: string; displayName: string };
    }
  | {
      type: typeof ACTIONS.UPDATE_CROP_IMAGE;
      payload: { cropId: string; imageUrl: string };
    }
  | {
      type: typeof ACTIONS.RENAME_CROP;
      payload: { cropId: string; newName: string };
    }
  | {
      type: typeof ACTIONS.UPDATE_CROP_TYPE;
      payload: { cropId: string; newType: string };
    }
  | { type: typeof ACTIONS.SET_GARDENS; payload: Garden[] }
  | { type: typeof ACTIONS.ADD_GARDEN; payload: Garden }
  | { type: typeof ACTIONS.UPDATE_GARDEN; payload: Garden }
  | { type: typeof ACTIONS.REMOVE_GARDEN; payload: string }
  | { type: typeof ACTIONS.SET_ACTIVE_GARDEN; payload: string }
  | { type: typeof ACTIONS.SOFT_DELETE_CROP; payload: string }
  | { type: typeof ACTIONS.RESTORE_CROP; payload: string }
  | { type: typeof ACTIONS.UPDATE_LAST_EDITED; payload: string }
  | { type: typeof ACTIONS.SET_RATE_LIMITED_COUNT; payload: number }; // Add rate limited action type

// Create the reducer
// Create the reducer
export const savedCropsReducer = (
  state: SavedCropsState,
  action: Action,
): SavedCropsState => {
  switch (action.type) {
    case ACTIONS.SET_GARDENS: {
      const typedAction = action as {
        type: typeof ACTIONS.SET_GARDENS;
        payload: Garden[];
      };
      return {
        ...state,
        gardens: typedAction.payload,
      };
    }

    case ACTIONS.ADD_GARDEN: {
      const typedAction = action as {
        type: typeof ACTIONS.ADD_GARDEN;
        payload: Garden;
      };
      return {
        ...state,
        gardens: [...state.gardens, typedAction.payload],
      };
    }

    case ACTIONS.UPDATE_CROP_TYPE: {
      const typedAction = action as {
        type: typeof ACTIONS.UPDATE_CROP_TYPE;
        payload: { cropId: string; newType: string };
      };
      const { cropId, newType } = typedAction.payload;

      return {
        ...state,
        crops: state.crops.map((crop) =>
          crop.id === cropId
            ? {
                ...crop,
                type: newType,
                lastEdited: new Date().toISOString(),
                isDirty: true,
              }
            : crop,
        ),
      };
    }

    case ACTIONS.SOFT_DELETE_CROP: {
      const typedAction = action as {
        type: typeof ACTIONS.SOFT_DELETE_CROP;
        payload: string;
      };
      return {
        ...state,
        crops: state.crops.map((crop) =>
          crop.id === typedAction.payload
            ? {
                ...crop,
                isDeleted: true,
                lastEdited: new Date().toISOString(),
                isDirty: true,
              }
            : crop,
        ),
      };
    }

    case ACTIONS.RESTORE_CROP: {
      const typedAction = action as {
        type: typeof ACTIONS.RESTORE_CROP;
        payload: string;
      };
      return {
        ...state,
        crops: state.crops.map((crop) =>
          crop.id === typedAction.payload
            ? {
                ...crop,
                isDeleted: false,
                lastEdited: new Date().toISOString(),
                isDirty: true,
              }
            : crop,
        ),
      };
    }

    case ACTIONS.UPDATE_LAST_EDITED: {
      const typedAction = action as {
        type: typeof ACTIONS.UPDATE_LAST_EDITED;
        payload: string;
      };
      return {
        ...state,
        crops: state.crops.map((crop) =>
          crop.id === typedAction.payload
            ? {
                ...crop,
                lastEdited: new Date().toISOString(),
                isDirty: true,
              }
            : crop,
        ),
      };
    }

    case ACTIONS.UPDATE_GARDEN: {
      const typedAction = action as {
        type: typeof ACTIONS.UPDATE_GARDEN;
        payload: Garden;
      };
      return {
        ...state,
        gardens: state.gardens.map((garden) =>
          garden.id === typedAction.payload.id ? typedAction.payload : garden,
        ),
      };
    }

    case ACTIONS.REMOVE_GARDEN: {
      const typedAction = action as {
        type: typeof ACTIONS.REMOVE_GARDEN;
        payload: string;
      };
      return {
        ...state,
        gardens: state.gardens.filter(
          (garden) => garden.id !== typedAction.payload,
        ),
      };
    }

    case ACTIONS.SET_ACTIVE_GARDEN: {
      const typedAction = action as {
        type: typeof ACTIONS.SET_ACTIVE_GARDEN;
        payload: string;
      };

      // Find the garden to get its name
      const garden = state.gardens.find((g) => g.id === typedAction.payload);

      return {
        ...state,
        activeGardenId: typedAction.payload,
        // Update legacy fields for backward compatibility
        documentId: typedAction.payload,
        collectionName: garden?.name || typedAction.payload,
      };
    }

    case ACTIONS.SET_LOADING: {
      // Use type assertion to tell TypeScript this is a SET_LOADING action
      const typedAction = action as {
        type: typeof ACTIONS.SET_LOADING;
        payload: boolean;
      };
      return { ...state, isLoading: typedAction.payload };
    }

    case ACTIONS.SET_CROPS: {
      const typedAction = action as {
        type: typeof ACTIONS.SET_CROPS;
        payload: Crop[];
      };
      return { ...state, crops: typedAction.payload };
    }

    case ACTIONS.ADD_CROP: {
      const typedAction = action as {
        type: typeof ACTIONS.ADD_CROP;
        payload: Crop;
      };
      return { ...state, crops: [...state.crops, typedAction.payload] };
    }

    case ACTIONS.UPDATE_CROP: {
      const typedAction = action as {
        type: typeof ACTIONS.UPDATE_CROP;
        payload: { id: string; updates: Partial<Crop> };
      };
      const { id, updates } = typedAction.payload;
      return {
        ...state,
        crops: state.crops.map((crop) =>
          crop.id === id
            ? {
                ...crop,
                ...updates,
                lastEdited: new Date().toISOString(),
                isDirty: true,
              }
            : crop,
        ),
      };
    }

    case ACTIONS.RENAME_CROP: {
      const typedAction = action as {
        type: typeof ACTIONS.RENAME_CROP;
        payload: { cropId: string; newName: string };
      };
      const { cropId, newName } = typedAction.payload;

      return {
        ...state,
        crops: state.crops.map((crop) =>
          crop.id === cropId
            ? {
                ...crop,
                name: newName,
                lastEdited: new Date().toISOString(),
                isDirty: true,
              }
            : crop,
        ),
      };
    }

    case ACTIONS.REMOVE_CROP: {
      const typedAction = action as {
        type: typeof ACTIONS.REMOVE_CROP;
        payload: string;
      };
      return {
        ...state,
        crops: state.crops.filter((crop) => crop.id !== typedAction.payload),
      };
    }

    case ACTIONS.SET_COLLECTION_DISPLAY_NAMES: {
      const typedAction = action as {
        type: typeof ACTIONS.SET_COLLECTION_DISPLAY_NAMES;
        payload: Record<string, string>;
      };
      return {
        ...state,
        collectionDisplayNames: typedAction.payload,
      };
    }

    case ACTIONS.UPDATE_COLLECTION_DISPLAY_NAME: {
      const typedAction = action as {
        type: typeof ACTIONS.UPDATE_COLLECTION_DISPLAY_NAME;
        payload: { id: string; name: string };
      };
      const { id, name } = typedAction.payload;
      return {
        ...state,
        collectionDisplayNames: {
          ...state.collectionDisplayNames,
          [id]: name,
        },
      };
    }

    case ACTIONS.SET_COLLECTION_NAME: {
      const typedAction = action as {
        type: typeof ACTIONS.SET_COLLECTION_NAME;
        payload: string;
      };
      return { ...state, documentId: typedAction.payload };
    }

    case ACTIONS.SET_SYNC_STATUS: {
      const typedAction = action as {
        type: typeof ACTIONS.SET_SYNC_STATUS;
        payload: Partial<SyncStatus>;
      };
      return {
        ...state,
        syncStatus: { ...state.syncStatus, ...typedAction.payload },
      };
    }

    case ACTIONS.SET_AVAILABLE_COLLECTIONS: {
      const typedAction = action as {
        type: typeof ACTIONS.SET_AVAILABLE_COLLECTIONS;
        payload: string[];
      };
      return { ...state, availableDocuments: typedAction.payload };
    }

    case ACTIONS.SET_ENHANCEMENT_PROGRESS: {
      const typedAction = action as {
        type: typeof ACTIONS.SET_ENHANCEMENT_PROGRESS;
        payload: EnhancementProgress | null;
      };
      return { ...state, enhancementProgress: typedAction.payload };
    }

    case ACTIONS.ADD_BOOK: {
      const typedAction = action as {
        type: typeof ACTIONS.ADD_BOOK;
        payload: { cropId: string; book: Book };
      };
      const { cropId, book } = typedAction.payload;
      const bookWithTimestamp = {
        ...book,
        lastEdited: new Date().toISOString(),
      };
      return {
        ...state,
        crops: state.crops.map((crop) => {
          if (crop.id !== cropId) return crop;
          return {
            ...crop,
            books: [...crop.books, bookWithTimestamp],
            lastEdited: new Date().toISOString(),
            isDirty: true,
          };
        }),
      };
    }

    case ACTIONS.ADD_BOOKS: {
      const typedAction = action as {
        type: typeof ACTIONS.ADD_BOOKS;
        payload: { cropId: string; books: Book[] };
      };
      const { cropId, books } = typedAction.payload;
      const booksWithTimestamps = books.map((book) => ({
        ...book,
        lastEdited: new Date().toISOString(),
      }));
      return {
        ...state,
        crops: state.crops.map((crop) => {
          if (crop.id !== cropId) return crop;
          return {
            ...crop,
            books: [...crop.books, ...booksWithTimestamps],
            lastEdited: new Date().toISOString(),
            isDirty: true,
          };
        }),
      };
    }

    case ACTIONS.REMOVE_BOOK: {
      const typedAction = action as {
        type: typeof ACTIONS.REMOVE_BOOK;
        payload: { cropId: string; bookIndex: number };
      };
      const { cropId, bookIndex } = typedAction.payload;
      return {
        ...state,
        crops: state.crops.map((crop) => {
          if (crop.id !== cropId) return crop;
          const updatedBooks = [...crop.books];
          updatedBooks.splice(bookIndex, 1);
          return {
            ...crop,
            books: updatedBooks,
            lastEdited: new Date().toISOString(),
            isDirty: true,
          };
        }),
      };
    }

    case ACTIONS.UPDATE_BOOK: {
      const typedAction = action as {
        type: typeof ACTIONS.UPDATE_BOOK;
        payload: { cropId: string; bookIndex: number; book: Book };
      };
      const { cropId, bookIndex, book } = typedAction.payload;
      const bookWithTimestamp = {
        ...book,
        lastEdited: new Date().toISOString(),
      };
      return {
        ...state,
        crops: state.crops.map((crop) => {
          if (crop.id !== cropId) return crop;
          const updatedBooks = [...crop.books];
          updatedBooks[bookIndex] = bookWithTimestamp;
          return {
            ...crop,
            books: updatedBooks,
            lastEdited: new Date().toISOString(),
            isDirty: true,
          };
        }),
      };
    }

    case ACTIONS.MARK_CROP_CLEAN: {
      const typedAction = action as {
        type: typeof ACTIONS.MARK_CROP_CLEAN;
        payload: string;
      };
      return {
        ...state,
        crops: state.crops.map((crop) =>
          crop.id === typedAction.payload
            ? { ...crop, isDirty: false, isLocalOnly: false }
            : crop,
        ),
      };
    }

    case ACTIONS.MARK_CROP_DIRTY: {
      const typedAction = action as {
        type: typeof ACTIONS.MARK_CROP_DIRTY;
        payload: string;
      };
      return {
        ...state,
        crops: state.crops.map((crop) =>
          crop.id === typedAction.payload ? { ...crop, isDirty: true } : crop,
        ),
      };
    }

    case ACTIONS.CHANGE_GARDEN: {
      const typedAction = action as {
        type: typeof ACTIONS.CHANGE_GARDEN;
        payload: { gardenId: string; displayName: string };
      };
      const { gardenId, displayName } = typedAction.payload;

      // Save to storage
      setTimeout(() => {
        SavedCropsStorage.saveDocumentId(gardenId);
      }, 0);

      return {
        ...state,
        documentId: gardenId,
        collectionName: displayName,
        activeGardenId: gardenId,
      };
    }

    case ACTIONS.UPDATE_CROP_IMAGE: {
      const typedAction = action as {
        type: typeof ACTIONS.UPDATE_CROP_IMAGE;
        payload: {
          cropId: string;
          localImageUri?: string | null;
          remoteImageUrl?: string | null;
          imageNeedsUpload?: boolean;
        };
      };
      const { cropId, localImageUri, remoteImageUrl, imageNeedsUpload } =
        typedAction.payload;
      return {
        ...state,
        crops: state.crops.map((crop) =>
          crop.id === cropId
            ? {
                ...crop,
                ...(localImageUri !== undefined && {
                  localImageUri: localImageUri || undefined,
                }),
                ...(remoteImageUrl !== undefined && {
                  remoteImageUrl: remoteImageUrl || undefined,
                }),
                ...(imageNeedsUpload !== undefined && { imageNeedsUpload }),
                lastEdited: new Date().toISOString(),
                isDirty: true,
              }
            : crop,
        ),
      };
    }

    case ACTIONS.SET_RATE_LIMITED_COUNT: {
      const typedAction = action as {
        type: typeof ACTIONS.SET_RATE_LIMITED_COUNT;
        payload: number;
      };
      return { ...state, rateLimitedCount: typedAction.payload };
    }

    default:
      return state;
  }
};

// Action creators
export const actions = {
  setGardens: (gardens: Garden[]) => ({
    type: ACTIONS.SET_GARDENS,
    payload: gardens,
  }),

  updateCropType: (cropId: string, newType: string) => ({
    type: ACTIONS.UPDATE_CROP_TYPE,
    payload: { cropId, newType },
  }),

  softDeleteCrop: (cropId: string) => ({
    type: ACTIONS.SOFT_DELETE_CROP,
    payload: cropId,
  }),

  restoreCrop: (cropId: string) => ({
    type: ACTIONS.RESTORE_CROP,
    payload: cropId,
  }),

  updateLastEdited: (cropId: string) => ({
    type: ACTIONS.UPDATE_LAST_EDITED,
    payload: cropId,
  }),

  addGarden: (garden: Garden) => ({
    type: ACTIONS.ADD_GARDEN,
    payload: garden,
  }),

  updateGarden: (garden: Garden) => ({
    type: ACTIONS.UPDATE_GARDEN,
    payload: garden,
  }),

  removeGarden: (gardenId: string) => ({
    type: ACTIONS.REMOVE_GARDEN,
    payload: gardenId,
  }),

  setActiveGarden: (gardenId: string) => ({
    type: ACTIONS.SET_ACTIVE_GARDEN,
    payload: gardenId,
  }),

  setLoading: (isLoading: boolean) => ({
    type: ACTIONS.SET_LOADING,
    payload: isLoading,
  }),

  setCrops: (crops: Crop[]) => ({
    type: ACTIONS.SET_CROPS,
    payload: crops,
  }),

  addCrop: (crop: Crop) => ({
    type: ACTIONS.ADD_CROP,
    payload: crop,
  }),

  updateCrop: (id: string, updates: Partial<Crop>) => ({
    type: ACTIONS.UPDATE_CROP,
    payload: { id, updates },
  }),

  removeCrop: (id: string) => ({
    type: ACTIONS.REMOVE_CROP,
    payload: id,
  }),

  setCollectionName: (name: string) => ({
    type: ACTIONS.SET_COLLECTION_NAME,
    payload: name,
  }),

  changeGarden: (gardenId: string, displayName: string) => ({
    type: ACTIONS.CHANGE_GARDEN,
    payload: { gardenId, displayName },
  }),

  setSyncStatus: (updates: Partial<SyncStatus>) => ({
    type: ACTIONS.SET_SYNC_STATUS,
    payload: updates,
  }),

  setAvailableCollections: (collections: string[]) => ({
    type: ACTIONS.SET_AVAILABLE_COLLECTIONS,
    payload: collections,
  }),

  setEnhancementProgress: (progress: EnhancementProgress | null) => ({
    type: ACTIONS.SET_ENHANCEMENT_PROGRESS,
    payload: progress,
  }),

  addBook: (cropId: string, book: Book) => ({
    type: ACTIONS.ADD_BOOK,
    payload: { cropId, book },
  }),

  setCollectionDisplayNames: (displayNames: Record<string, string>) => ({
    type: ACTIONS.SET_COLLECTION_DISPLAY_NAMES,
    payload: displayNames,
  }),

  updateCollectionDisplayName: (id: string, name: string) => ({
    type: ACTIONS.UPDATE_COLLECTION_DISPLAY_NAME,
    payload: { id, name },
  }),

  addBooks: (cropId: string, books: Book[]) => ({
    type: ACTIONS.ADD_BOOKS,
    payload: { cropId, books },
  }),

  renameCrop: (cropId: string, newName: string) => ({
    type: ACTIONS.RENAME_CROP,
    payload: { cropId, newName },
  }),

  removeBook: (cropId: string, bookIndex: number) => ({
    type: ACTIONS.REMOVE_BOOK,
    payload: { cropId, bookIndex },
  }),

  updateBook: (cropId: string, bookIndex: number, book: Book) => ({
    type: ACTIONS.UPDATE_BOOK,
    payload: { cropId, bookIndex, book },
  }),

  markCropClean: (cropId: string) => ({
    type: ACTIONS.MARK_CROP_CLEAN,
    payload: cropId,
  }),

  markCropDirty: (cropId: string) => ({
    type: ACTIONS.MARK_CROP_DIRTY,
    payload: cropId,
  }),

  updateCropImage: (
    cropId: string,
    localImageUri?: string | null,
    remoteImageUrl?: string | null,
    imageNeedsUpload?: boolean,
  ) => ({
    type: ACTIONS.UPDATE_CROP_IMAGE,
    payload: { cropId, localImageUri, remoteImageUrl, imageNeedsUpload },
  }),

  setRateLimitedCount: (count: number) => ({
    type: ACTIONS.SET_RATE_LIMITED_COUNT,
    payload: count,
  }),
};

// Helper function to mark crops as being batch-deleted
export const markCropsForBatchDeletion = (cropIds: string[]) => {
  cropIds.forEach((id) => batchDeletingCrops.add(id));
};
