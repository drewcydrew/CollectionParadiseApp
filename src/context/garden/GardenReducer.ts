import { Garden, SavedCultivation } from "../../types/types";
import { SocialTileTemplate } from "../../SocialTileScreen/utils/textTileUtils";
import { SyncStatus } from "../SavedCropsTypes";
import { CropIndexEntry, GardenState, initialGardenState } from "./GardenTypes";

// ─────────────────────────────────────────────────────────────────────────────
// Action types
// ─────────────────────────────────────────────────────────────────────────────
export const GARDEN_ACTIONS = {
  SET_LOADING: "SET_LOADING",
  SET_GARDENS: "SET_GARDENS",
  SET_ACTIVE_GARDEN: "SET_ACTIVE_GARDEN",
  ADD_GARDEN: "ADD_GARDEN",
  UPDATE_GARDEN: "UPDATE_GARDEN",
  REMOVE_GARDEN: "REMOVE_GARDEN",
  SET_CROP_INDEX: "SET_CROP_INDEX",
  UPSERT_CROP_ENTRY: "UPSERT_CROP_ENTRY",
  REMOVE_CROP_ENTRY: "REMOVE_CROP_ENTRY",
  SOFT_DELETE_CROP_ENTRY: "SOFT_DELETE_CROP_ENTRY",
  RESTORE_CROP_ENTRY: "RESTORE_CROP_ENTRY",
  SET_SYNC_STATUS: "SET_SYNC_STATUS",
  SET_CULTIVATIONS: "SET_CULTIVATIONS",
  UPSERT_CULTIVATION: "UPSERT_CULTIVATION",
  SOFT_DELETE_CULTIVATION: "SOFT_DELETE_CULTIVATION",
  SET_TILE_TEMPLATES: "SET_TILE_TEMPLATES",
  UPSERT_TILE_TEMPLATE: "UPSERT_TILE_TEMPLATE",
  SOFT_DELETE_TILE_TEMPLATE: "SOFT_DELETE_TILE_TEMPLATE",
  SET_STORAGE_ERROR: "SET_STORAGE_ERROR",
} as const;

export type GardenActionType = typeof GARDEN_ACTIONS[keyof typeof GARDEN_ACTIONS];

// ─────────────────────────────────────────────────────────────────────────────
// Action shapes
// ─────────────────────────────────────────────────────────────────────────────
export type GardenAction =
  | { type: "SET_LOADING"; payload: boolean }
  | { type: "SET_GARDENS"; payload: Garden[] }
  | { type: "SET_ACTIVE_GARDEN"; payload: string | null }
  | { type: "ADD_GARDEN"; payload: Garden }
  | { type: "UPDATE_GARDEN"; payload: { id: string; updates: Partial<Garden> } }
  | { type: "REMOVE_GARDEN"; payload: string }
  | { type: "SET_CROP_INDEX"; payload: CropIndexEntry[] }
  | { type: "UPSERT_CROP_ENTRY"; payload: CropIndexEntry }
  | { type: "REMOVE_CROP_ENTRY"; payload: string }
  | { type: "SOFT_DELETE_CROP_ENTRY"; payload: string }
  | { type: "RESTORE_CROP_ENTRY"; payload: string }
  | { type: "SET_SYNC_STATUS"; payload: Partial<SyncStatus> }
  | { type: "SET_CULTIVATIONS"; payload: SavedCultivation[] }
  | { type: "UPSERT_CULTIVATION"; payload: SavedCultivation }
  | { type: "SOFT_DELETE_CULTIVATION"; payload: string }
  | { type: "SET_TILE_TEMPLATES"; payload: SocialTileTemplate[] }
  | { type: "UPSERT_TILE_TEMPLATE"; payload: SocialTileTemplate }
  | { type: "SOFT_DELETE_TILE_TEMPLATE"; payload: string }
  | { type: "SET_STORAGE_ERROR"; payload: string | null };

// ─────────────────────────────────────────────────────────────────────────────
// Reducer
// ─────────────────────────────────────────────────────────────────────────────
export function gardenReducer(
  state: GardenState,
  action: GardenAction,
): GardenState {
  switch (action.type) {
    case GARDEN_ACTIONS.SET_LOADING:
      return { ...state, isLoading: action.payload };

    case GARDEN_ACTIONS.SET_GARDENS:
      return { ...state, gardens: action.payload };

    case GARDEN_ACTIONS.SET_ACTIVE_GARDEN:
      return {
        ...state,
        activeGardenId: action.payload,
        // Clear index when changing garden — caller reloads it
        cropIndex: [],
        cultivations: [],
        tileTemplates: [],
      };

    case GARDEN_ACTIONS.ADD_GARDEN:
      // Prevent duplicates
      if (state.gardens.some((g) => g.id === action.payload.id)) {
        return state;
      }
      return { ...state, gardens: [...state.gardens, action.payload] };

    case GARDEN_ACTIONS.UPDATE_GARDEN:
      return {
        ...state,
        gardens: state.gardens.map((g) =>
          g.id === action.payload.id
            ? { ...g, ...action.payload.updates }
            : g,
        ),
      };

    case GARDEN_ACTIONS.REMOVE_GARDEN:
      return {
        ...state,
        gardens: state.gardens.filter((g) => g.id !== action.payload),
      };

    case GARDEN_ACTIONS.SET_CROP_INDEX:
      return { ...state, cropIndex: action.payload };

    case GARDEN_ACTIONS.UPSERT_CROP_ENTRY: {
      const exists = state.cropIndex.some((c) => c.id === action.payload.id);
      return {
        ...state,
        cropIndex: exists
          ? state.cropIndex.map((c) =>
              c.id === action.payload.id ? action.payload : c,
            )
          : [...state.cropIndex, action.payload],
      };
    }

    case GARDEN_ACTIONS.REMOVE_CROP_ENTRY:
      return {
        ...state,
        cropIndex: state.cropIndex.filter((c) => c.id !== action.payload),
      };

    case GARDEN_ACTIONS.SOFT_DELETE_CROP_ENTRY:
      return {
        ...state,
        cropIndex: state.cropIndex.map((c) =>
          c.id === action.payload ? { ...c, isDeleted: true, isDirty: true } : c,
        ),
      };

    case GARDEN_ACTIONS.RESTORE_CROP_ENTRY:
      return {
        ...state,
        cropIndex: state.cropIndex.map((c) =>
          c.id === action.payload ? { ...c, isDeleted: false, isDirty: true } : c,
        ),
      };

    case GARDEN_ACTIONS.SET_SYNC_STATUS:
      return {
        ...state,
        syncStatus: { ...state.syncStatus, ...action.payload },
      };

    case GARDEN_ACTIONS.SET_CULTIVATIONS:
      return { ...state, cultivations: action.payload };

    case GARDEN_ACTIONS.UPSERT_CULTIVATION: {
      const exists = state.cultivations.some(
        (c) => c.id === action.payload.id,
      );
      return {
        ...state,
        cultivations: exists
          ? state.cultivations.map((c) =>
              c.id === action.payload.id ? action.payload : c,
            )
          : [action.payload, ...state.cultivations],
      };
    }

    case GARDEN_ACTIONS.SOFT_DELETE_CULTIVATION: {
      const now = new Date().toISOString();
      return {
        ...state,
        cultivations: state.cultivations.map((c) =>
          c.id === action.payload
            ? { ...c, deleted: true, editedAt: now }
            : c,
        ),
      };
    }

    case GARDEN_ACTIONS.SET_TILE_TEMPLATES:
      return { ...state, tileTemplates: action.payload };

    case GARDEN_ACTIONS.UPSERT_TILE_TEMPLATE: {
      const exists = state.tileTemplates.some(
        (t) => t.id === action.payload.id,
      );
      return {
        ...state,
        tileTemplates: exists
          ? state.tileTemplates.map((t) =>
              t.id === action.payload.id ? action.payload : t,
            )
          : [action.payload, ...state.tileTemplates],
      };
    }

    case GARDEN_ACTIONS.SOFT_DELETE_TILE_TEMPLATE: {
      const now = new Date().toISOString();
      return {
        ...state,
        tileTemplates: state.tileTemplates.map((t) =>
          t.id === action.payload
            ? { ...t, deleted: true, editedAt: now }
            : t,
        ),
      };
    }

    case GARDEN_ACTIONS.SET_STORAGE_ERROR:
      return { ...state, storageError: action.payload };

    default:
      return state;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Typed action creators
// ─────────────────────────────────────────────────────────────────────────────
export const gardenActions = {
  setLoading: (loading: boolean): GardenAction => ({
    type: "SET_LOADING",
    payload: loading,
  }),
  setGardens: (gardens: Garden[]): GardenAction => ({
    type: "SET_GARDENS",
    payload: gardens,
  }),
  setActiveGarden: (id: string | null): GardenAction => ({
    type: "SET_ACTIVE_GARDEN",
    payload: id,
  }),
  addGarden: (garden: Garden): GardenAction => ({
    type: "ADD_GARDEN",
    payload: garden,
  }),
  updateGarden: (id: string, updates: Partial<Garden>): GardenAction => ({
    type: "UPDATE_GARDEN",
    payload: { id, updates },
  }),
  removeGarden: (id: string): GardenAction => ({
    type: "REMOVE_GARDEN",
    payload: id,
  }),
  setCropIndex: (index: CropIndexEntry[]): GardenAction => ({
    type: "SET_CROP_INDEX",
    payload: index,
  }),
  upsertCropEntry: (entry: CropIndexEntry): GardenAction => ({
    type: "UPSERT_CROP_ENTRY",
    payload: entry,
  }),
  removeCropEntry: (cropId: string): GardenAction => ({
    type: "REMOVE_CROP_ENTRY",
    payload: cropId,
  }),
  softDeleteCropEntry: (cropId: string): GardenAction => ({
    type: "SOFT_DELETE_CROP_ENTRY",
    payload: cropId,
  }),
  restoreCropEntry: (cropId: string): GardenAction => ({
    type: "RESTORE_CROP_ENTRY",
    payload: cropId,
  }),
  setSyncStatus: (status: Partial<SyncStatus>): GardenAction => ({
    type: "SET_SYNC_STATUS",
    payload: status,
  }),
  setCultivations: (cultivations: SavedCultivation[]): GardenAction => ({
    type: "SET_CULTIVATIONS",
    payload: cultivations,
  }),
  upsertCultivation: (cultivation: SavedCultivation): GardenAction => ({
    type: "UPSERT_CULTIVATION",
    payload: cultivation,
  }),
  softDeleteCultivation: (cultivationId: string): GardenAction => ({
    type: "SOFT_DELETE_CULTIVATION",
    payload: cultivationId,
  }),
  setTileTemplates: (templates: SocialTileTemplate[]): GardenAction => ({
    type: "SET_TILE_TEMPLATES",
    payload: templates,
  }),
  upsertTileTemplate: (template: SocialTileTemplate): GardenAction => ({
    type: "UPSERT_TILE_TEMPLATE",
    payload: template,
  }),
  softDeleteTileTemplate: (templateId: string): GardenAction => ({
    type: "SOFT_DELETE_TILE_TEMPLATE",
    payload: templateId,
  }),
  setStorageError: (error: string | null): GardenAction => ({
    type: "SET_STORAGE_ERROR",
    payload: error,
  }),
};
