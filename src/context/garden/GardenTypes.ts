import {
  Crop,
  CropCultivation,
  Garden,
  SavedCultivation,
} from "../../types/types";
import { SearchParams, SyncStatus } from "../SavedCropsTypes";
import { SocialTileTemplate, SocialTileTemplateSettings } from "../../SocialTileScreen/utils/textTileUtils";
import { normalizeCropTypeForGrouping } from "../../utils/cropType";

// ─────────────────────────────────────────────────────────────────────────────
// CropIndexEntry
//
// A lightweight representation of a crop used for the Garden screen list.
// Does NOT include the full books[] array — keeps GardenContext memory lean.
// Full book data is only loaded into CropContext when the user opens a crop.
// ─────────────────────────────────────────────────────────────────────────────
export interface CropIndexEntry {
  id: string;
  name: string;
  notes?: string;
  notifiedTarget?: string;
  type: string;
  bookCount: number;
  dateCreated: string;
  lastEdited?: string;
  lastSyncedAt?: string;
  isDeleted?: boolean;
  isLocalOnly?: boolean;
  isDirty?: boolean;
  localImageUri?: string;
  remoteImageUrl?: string;
  imageNeedsUpload?: boolean;
  searchParams?: SearchParams;
  /** Criteria that can regenerate this crop's books (see Crop.cultivation). */
  cultivation?: CropCultivation;
  /** userId of the user who created this crop. */
  createdBy?: string;
  /** Display name of creator (denormalised). */
  createdByName?: string;
  /** userId of the user who last edited this crop. */
  lastEditedBy?: string;
  /** Display name of last editor (denormalised). */
  lastEditedByName?: string;
}

/** Build a CropIndexEntry from a full Crop (strips books[]). */
export function cropToIndexEntry(crop: Crop): CropIndexEntry {
  return {
    id: crop.id,
    name: crop.name,
    notes: crop.notes,
    notifiedTarget: crop.notifiedTarget,
    type: normalizeCropTypeForGrouping(crop.type),
    bookCount: crop.books?.filter((b) => !b.deleted).length ?? 0,
    dateCreated: crop.dateCreated,
    lastEdited: crop.lastEdited,
    lastSyncedAt: crop.lastSyncedAt,
    isDeleted: crop.isDeleted,
    isLocalOnly: crop.isLocalOnly,
    isDirty: crop.isDirty,
    localImageUri: crop.localImageUri,
    remoteImageUrl: crop.remoteImageUrl,
    imageNeedsUpload: crop.imageNeedsUpload,
    searchParams: crop.searchParams,
    cultivation: crop.cultivation,
    createdBy: crop.createdBy,
    createdByName: crop.createdByName,
    lastEditedBy: crop.lastEditedBy,
    lastEditedByName: crop.lastEditedByName,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// GardenState
// ─────────────────────────────────────────────────────────────────────────────
export interface GardenState {
  gardens: Garden[];
  activeGardenId: string | null;
  cropIndex: CropIndexEntry[];
  cultivations: SavedCultivation[];
  tileTemplates: SocialTileTemplate[];
  isLoading: boolean;
  syncStatus: SyncStatus;
  /** Non-null when a storage operation failed; shown to the user as a recovery banner. */
  storageError: string | null;
}

export const initialGardenState: GardenState = {
  gardens: [],
  activeGardenId: null,
  cropIndex: [],
  cultivations: [],
  tileTemplates: [],
  isLoading: false,
  syncStatus: {
    lastSynced: null,
    isSyncing: false,
    error: null,
  },
  storageError: null,
};

export type GardenChangeIntent = "user-switch" | "shared-link" | "system";

export type GardenChangeContext = {
  fromGardenId: string | null;
  toGardenId: string;
  displayName?: string;
  intent: GardenChangeIntent;
};

export type BeforeGardenSwitchCallback = (
  context: GardenChangeContext,
) => void | Promise<void>;

// ─────────────────────────────────────────────────────────────────────────────
// GardenContextType — public API exposed via useGarden()
// ─────────────────────────────────────────────────────────────────────────────
export interface GardenContextType {
  // State
  gardens: Garden[];
  activeGardenId: string | null;
  activeGarden: Garden | null;
  cropIndex: CropIndexEntry[];
  /** Active-garden crops, excluding soft-deleted entries. */
  activeCropIndex: CropIndexEntry[];
  /** Active-garden crops with isDeleted === true. */
  deletedCropIndex: CropIndexEntry[];
  isLoading: boolean;
  syncStatus: SyncStatus;
  /** Non-null when a storage operation failed; cleared by calling clearStorageError(). */
  storageError: string | null;
  clearStorageError: () => void;

  // Cultivations (scoped to the active garden)
  /** All non-deleted cultivations for the active garden. */
  cultivations: SavedCultivation[];
  /** Save a new cultivation against the active garden. */
  saveCultivation: (
    data: Omit<SavedCultivation, "id" | "savedAt" | "editedAt">,
  ) => Promise<void>;
  /** Soft-delete a cultivation by id. */
  deleteCultivation: (id: string) => Promise<void>;
  /** Rename a cultivation by id. */
  renameCultivation: (id: string, newName: string) => Promise<void>;
  /** Merge remote cultivations into the active garden (last-write-wins). Reserved for future server sync. */
  mergeCultivations: (remote: SavedCultivation[]) => Promise<void>;

  // Tile templates (scoped to the active garden)
  /** All non-deleted social tile templates for the active garden. */
  tileTemplates: SocialTileTemplate[];
  /** Save a new social tile template against the active garden. */
  saveTileTemplate: (name: string, settings: SocialTileTemplateSettings) => Promise<void>;
  /** Soft-delete a tile template by id. */
  deleteTileTemplate: (id: string) => Promise<void>;
  /** Rename a tile template by id. */
  renameTileTemplate: (id: string, newName: string) => Promise<void>;
  /** Merge remote tile templates into the active garden (last-write-wins). Reserved for future server sync. */
  mergeTileTemplates: (incoming: SocialTileTemplate[]) => Promise<void>;

  // Garden management
  /** Load gardens from SQLite and set the active one. */
  initGardens: () => Promise<void>;
  /** Switch to a different garden after the caller has finished unloading any
   *  loaded crop state — reloads cropIndex from SQLite.
   *  Pass displayName when switching to a database-only garden so a local stub
   *  is created and the name is immediately available without falling back to the id. */
  changeGarden: (
    gardenId: string,
    displayName?: string,
    options?: { intent?: GardenChangeIntent },
  ) => Promise<boolean>;
  /** Register a callback invoked before active garden changes. */
  registerBeforeGardenSwitchCallback: (
    callback: BeforeGardenSwitchCallback,
  ) => () => void;
  /** Create a new local-only garden (storageType: "database", isDirty: true). */
  createGarden: (
    id: string,
    displayName: string,
    visibility?: "private" | "shared",
  ) => Promise<void>;
  /** Rename a garden — updates SQLite and state. */
  renameGarden: (gardenId: string, newName: string) => Promise<boolean>;
  /** Delete a garden and all its crops from SQLite and the remote database. */
  deleteGarden: (gardenId: string) => Promise<boolean>;
  /** Persist partial garden updates to state (without a full reload). */
  updateGarden: (gardenId: string, updates: Partial<Garden>) => void;
  /** Toggle a garden's visibility between private and shared, persisting to SQLite. */
  setGardenVisibility: (gardenId: string, isPrivate: boolean) => Promise<void>;
  /** Mark garden as synced (clears isDirty, sets lastSyncedToDatabase). */
  markGardenSynced: (gardenId: string) => void;
  /** Push garden metadata to the remote database API. */
  syncGardenToDatabase: () => Promise<void>;
  /** Refresh the available gardens list from the remote database. */
  refreshAvailableGardens: () => Promise<void>;

  // Crop index management (called by CropContext to keep index in sync)
  /** Reload the full crop index from SQLite for the active garden. */
  refreshCropIndex: () => Promise<void>;
  /** Upsert a single entry in the in-memory crop index (after a crop save). */
  upsertCropEntry: (entry: CropIndexEntry) => void;
  /** Remove an entry from the in-memory crop index. */
  removeCropEntry: (cropId: string) => void;
  /** Mark a crop as soft-deleted in index + SQLite. */
  softDeleteCrop: (cropId: string) => Promise<void>;
  /** Restore a soft-deleted crop in index + SQLite. */
  restoreCrop: (cropId: string) => Promise<void>;
  /**
   * Update a crop's name and/or type in SQLite and the crop index without
   * requiring the crop to be loaded into CropContext. Used by ID-targeted
   * metadata updates from CropContext.
   */
  renameCrop: (
    cropId: string,
    updates: { name?: string; type?: string },
  ) => Promise<boolean>;
  /**
   * Copy a crop to a different garden, then soft-delete it from the active
   * garden.  Used by the move flow in CropList.
   */
  moveCrop: (cropId: string, toGardenId: string) => Promise<void>;
  /**
   * Duplicate a crop into toGardenId without removing it from the source.
   * If toGardenId equals the active garden the new entry is immediately visible
   * in the crop index.
   */
  copyCrop: (cropId: string, toGardenId: string) => Promise<void>;
  /**
   * Update a crop's image fields in SQLite and the crop index without
   * requiring the crop to be loaded into CropContext.  Used by SocialTileScreen
   * when accessed from GardenScreen (no crop in CropContext), ensuring
   * lastEdited and isDirty are stamped so the crop is picked up by sync.
   */
  updateCropImageMeta: (
    cropId: string,
    imageUpdate: {
      localImageUri?: string | null;
      remoteImageUrl?: string;
      imageNeedsUpload: boolean;
    },
  ) => Promise<void>;
  /** Persist a tile template snapshot to the crop row in SQLite (GardenScreen path). */
  updateCropTileTemplate: (
    cropId: string,
    tileTemplate: Record<string, unknown>,
  ) => Promise<void>;
}
