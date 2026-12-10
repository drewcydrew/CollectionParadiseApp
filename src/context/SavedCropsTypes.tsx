import { Book, Crop, Garden } from "../types/types";

// Add the EndpointConfig type here to avoid circular imports
export interface EndpointConfig {
  label: string;
  apiUrl: string;
  borrowUrl?: string;
  description: string;
  dataPortalUrl: string;
  firebaseConfig: {
    apiKey: string;
    authDomain: string;
    projectId: string;
    storageBucket: string;
    messagingSenderId: string;
    appId: string;
  };
}

export type FindStatusType = "" | "missing" | "lost" | "claimed" | "intransit";

export type SearchParams = {
  libraryCode: string;
  collectionCode: string;
  ageYears?: string;
  minCharges?: string;
  inactiveMonths?: string;
  filterType?: "" | "grubby" | "dead" | "tooold" | "doa";
  threshold?: string;
  yearsOld?: string;
  createdYears?: string;
  statusType?: FindStatusType | FindStatusType[];
  inactiveWeeks?: string;
  source?: "Transfer" | "Weed" | "Find";
};

export type EnhancementProgress = {
  cropId: string;
  isEnhancing: boolean;
  totalBooks: number;
  processedCount: number;
  successCount: number;
  failureCount: number;
  skippedCount: number;
  noIsbnCount: number;
  noBarcodeCount: number;
  openLibraryCount: number;
  googleBooksCount: number;
  syndeticsCount: number;
  rateLimitedCount: number;
  openLibraryRateLimitedCount: number;
  googleBooksRateLimitedCount: number;
  lastMessage: string;
};

export interface SyncProgress {
  currentStep: "loading" | "merging" | "uploading" | "finalizing";
  processedCrops: number;
  totalCrops: number;
  addedCrops: number;
  updatedCrops: number;
  removedCrops: number;
  // Enhanced progress tracking
  localCrops: number;
  remoteCrops: number;
  conflictsResolved: number;
  localWins: number;
  remoteWins: number;
  // NEW: More granular operation tracking
  addedToRemote: number; // Local-only crops uploaded to cloud
  addedToLocal: number; // Remote-only crops downloaded locally
  updatedOnRemote: number; // Local changes uploaded (conflicts won by local)
  updatedOnLocal: number; // Remote changes downloaded (conflicts won by remote)
  softDeleted: number; // Crops marked as deleted
  unchanged: number; // Crops that were identical and unchanged
  // Failed crop tracking
  oversizedCount: number; // Crops that exceed the 1000 book sync limit
  failedCrops: Array<{
    id: string;
    name: string;
    bookCount: number;
    reason: string;
  }>; // Details of crops that failed to sync
}

export interface SyncStatus {
  lastSynced: Date | null;
  isSyncing: boolean;
  error: string | null;
  progress?: SyncProgress | null; // NEW: Add progress tracking
}

export interface GardensContextType {
  // Crop data
  crops: Crop[];
  isLoading: boolean;

  // Garden data
  documentId: string;
  collectionName: string;
  availableCollections: string[];
  collectionDisplayNames: Record<string, string>;
  gardens: Garden[];
  activeGarden: Garden | null;

  // Firebase operations
  loadFromFirestore: () => Promise<Crop[]>;
  saveToFirestore: () => Promise<void>;
  syncStatus: SyncStatus;
  syncCrop: (cropId: string) => Promise<void>;
  resetLocalChanges: () => Promise<void>;

  // Garden management
  changeGarden: (gardenId: string, displayName?: string) => Promise<boolean>;
  createNewGarden: (
    id: string,
    displayName: string,
    password?: string,
  ) => Promise<void>;
  createLocalGarden: (id: string, displayName: string) => Promise<void>;
  renameGarden: (oldId: string, newName: string) => Promise<boolean>;
  deleteGarden: (gardenId: string) => Promise<boolean>;
  updateGardenSyncStatus: (gardenId: string, updates: Partial<Garden>) => void;
  updateGardenAfterSync: (gardenId: string) => void;
  verifyGardenPassword: (
    gardenId: string,
    password: string,
  ) => Promise<boolean>;
  refreshAvailableCollections: () => Promise<void>;

  // Crop operations
  createLocalCrop: (
    name: string,
    books?: Book[],
    searchParams?: SearchParams,
    type?: string,
  ) => Crop;
  addSavedCrop: (crop: Crop, targetCollection: string) => Promise<Crop>;
  updateSavedCropLocal: (
    id: string,
    name?: string,
    items?: Book[],
    searchParams?: SearchParams,
    localImageUri?: string | null,
    type?: string,
    remoteImageUrl?: string | null,
  ) => Promise<void>;
  updateSavedCropAfterSync: (
    id: string,
    updates: Partial<Crop>,
  ) => Promise<void>;
  updateSavedCrop: (
    id: string,
    name?: string,
    items?: Book[],
    searchParams?: SearchParams,
    localImageUri?: string | null,
  ) => Promise<void>;
  removeSavedCrop: (id: string) => Promise<void>;
  removeSavedCrops: (ids: string[]) => Promise<void>;
  uploadCropToFirestore: (cropId: string) => Promise<Crop | null>;
  renameCrop: (cropId: string, newName: string) => Promise<boolean>;
  updateCropType: (cropId: string, newType: string) => Promise<boolean>;
  updateCropImage: (
    cropId: string,
    localUri: string | null,
  ) => Promise<string | null>;
  uploadCropImageToFirebase: (
    cropId: string,
  ) => Promise<{ success: boolean; remoteImageUrl?: string }>;

  // Soft deletion
  softDeleteCrop: (id: string) => Promise<void>;
  restoreCrop: (id: string) => Promise<void>;
  markCropClean: (cropId: string) => Promise<void>;
  getActiveCrops: () => Crop[];
  getDeletedCrops: () => Crop[];
  getAllCrops: () => Crop[];

  // Individual crop save (for preventing bulk save issues)
  saveIndividualCrop: (crop: Crop) => Promise<void>;

  // Immediate delta-write for user-driven book changes (bypasses autosave debounce)
  saveBooksImmediate: (cropId: string, books: Book[]) => Promise<void>;

  // Book operations
  addBook: (cropId: string, bookInput: Book | Book[]) => Promise<number | void>;
  removeBook: (cropId: string, bookIndex: number) => Promise<void>;
  updateBook: (
    cropId: string,
    bookIndex: number,
    updatedBook: Book,
  ) => Promise<void>;

  // Book enhancement
  enhancementProgress: EnhancementProgress | null;
  enhanceCropBooksWithMetadata: (
    cropId: string,
    cropOverride?: Crop,
    preferredSource?: "hybrid" | "openLibrary" | "googleBooks" | "syndetics",
  ) => Promise<void>;
  enhanceBooksWithMetadata: (crop: Crop) => Promise<void>;
  updateBookWithMetadata: (
    cropId: string,
    bookIndex: number,
  ) => Promise<{
    success: boolean;
    source?: "Google Books" | "Public Library" | null;
    message?: string;
  }>;
  updateAllBooksWithMetadata: (cropId: string) => Promise<{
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
  }>;
  enhanceAllBooks: (cropId: string) => Promise<number>;
  getBookCover: (
    cropId: string,
    bookIndex: number,
    title: string,
    author: string,
  ) => Promise<string | null>;
  fetchPublicLibraryData: (
    cropId: string,
    bookIndex: number,
  ) => Promise<boolean>;
  fetchGoogleBooksData: (cropId: string, bookIndex: number) => Promise<boolean>;

  // Utility functions
  hasPendingChanges: () => boolean;
  getCropById: (id: string) => Crop | undefined;
}
