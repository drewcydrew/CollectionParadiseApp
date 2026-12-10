import { useReducer, useCallback } from 'react';
import { DrawingPath } from '../utils/canvasObjectTypes';

export type { DrawingPath } from '../utils/canvasObjectTypes';

// Sticker type - matches StickerPanel interface
export interface Sticker {
  id: string;
  type: 'emoji' | 'icon' | 'shape';
  content: string; // emoji character or icon name
  x: number;
  y: number;
  size: number;
  rotation: number;
  color?: string; // for icons and shapes
}

// Text label type - for text stamp overlays placed on the canvas
export interface TextLabel {
  id: string;
  text: string;
  x: number; // canvas-relative center X
  y: number; // canvas-relative center Y
  fontSize: number;
  fontWeight: 'normal' | 'bold' | 'italic';
  color: string;
  backgroundColor: string | null;
  backgroundOpacity: number;
  padding: number;
  borderRadius: number;
  rotation: number;
}

// Drawing state
interface DrawingState {
  enabled: boolean;
  tool: 'brush' | 'circle' | 'rectangle' | 'arrow' | 'bucket' | 'sticker';
  brushSize: number;
  color: string;
  opacity: number;
  paths: DrawingPath[];
  inputDisabled: boolean;
  selectedSticker: string;
  stickers: Sticker[];
  selectedStickerId: string | undefined;
  textLabels: TextLabel[];
  selectedTextLabelId: string | undefined;
}

// Action types
type DrawingAction =
  | { type: 'SET_ENABLED'; payload: boolean }
  | { type: 'SET_TOOL'; payload: DrawingState['tool'] }
  | { type: 'SET_BRUSH_SIZE'; payload: number }
  | { type: 'SET_COLOR'; payload: string }
  | { type: 'SET_OPACITY'; payload: number }
  | { type: 'SET_PATHS'; payload: DrawingPath[] }
  | { type: 'ADD_PATH'; payload: DrawingPath }
  | { type: 'UNDO_PATH' }
  | { type: 'CLEAR_PATHS' }
  | { type: 'SET_INPUT_DISABLED'; payload: boolean }
  | { type: 'SET_SELECTED_STICKER'; payload: string }
  | { type: 'SET_STICKERS'; payload: Sticker[] }
  | { type: 'ADD_STICKER'; payload: Sticker }
  | { type: 'REMOVE_STICKER'; payload: string }
  | { type: 'CLEAR_STICKERS' }
  | { type: 'SET_SELECTED_STICKER_ID'; payload: string | undefined }
  | { type: 'ADD_TEXT_LABEL'; payload: TextLabel }
  | { type: 'REMOVE_TEXT_LABEL'; payload: string }
  | { type: 'UPDATE_TEXT_LABEL'; payload: { id: string; changes: Partial<TextLabel> } }
  | { type: 'CLEAR_TEXT_LABELS' }
  | { type: 'SET_SELECTED_TEXT_LABEL_ID'; payload: string | undefined }
  | { type: 'RESET' };

// Initial state
const initialState: DrawingState = {
  enabled: false,
  tool: 'brush',
  brushSize: 5,
  color: '#000000',
  opacity: 1,
  paths: [],
  inputDisabled: false,
  selectedSticker: '😊',
  stickers: [],
  selectedStickerId: undefined,
  textLabels: [],
  selectedTextLabelId: undefined,
};

// Reducer
const drawingReducer = (state: DrawingState, action: DrawingAction): DrawingState => {
  switch (action.type) {
    case 'SET_ENABLED':
      return { ...state, enabled: action.payload };
    
    case 'SET_TOOL':
      return { ...state, tool: action.payload };
    
    case 'SET_BRUSH_SIZE':
      return { ...state, brushSize: action.payload };
    
    case 'SET_COLOR':
      return { ...state, color: action.payload };
    
    case 'SET_OPACITY':
      return { ...state, opacity: action.payload };
    
    case 'SET_PATHS':
      return { ...state, paths: action.payload };
    
    case 'ADD_PATH':
      return { ...state, paths: [...state.paths, action.payload] };
    
    case 'UNDO_PATH':
      return { ...state, paths: state.paths.slice(0, -1) };
    
    case 'CLEAR_PATHS':
      return { ...state, paths: [] };
    
    case 'SET_INPUT_DISABLED':
      return { ...state, inputDisabled: action.payload };
    
    case 'SET_SELECTED_STICKER':
      return { ...state, selectedSticker: action.payload };
    
    case 'SET_STICKERS':
      return { ...state, stickers: action.payload };
    
    case 'ADD_STICKER':
      return { ...state, stickers: [...state.stickers, action.payload] };
    
    case 'REMOVE_STICKER':
      return {
        ...state,
        stickers: state.stickers.filter(s => s.id !== action.payload),
        selectedStickerId: state.selectedStickerId === action.payload ? undefined : state.selectedStickerId,
      };
    
    case 'CLEAR_STICKERS':
      return { ...state, stickers: [], selectedStickerId: undefined };
    
    case 'SET_SELECTED_STICKER_ID':
      return { ...state, selectedStickerId: action.payload };

    case 'ADD_TEXT_LABEL':
      return { ...state, textLabels: [...state.textLabels, action.payload] };

    case 'REMOVE_TEXT_LABEL':
      return {
        ...state,
        textLabels: state.textLabels.filter(l => l.id !== action.payload),
        selectedTextLabelId:
          state.selectedTextLabelId === action.payload ? undefined : state.selectedTextLabelId,
      };

    case 'UPDATE_TEXT_LABEL':
      return {
        ...state,
        textLabels: state.textLabels.map(l =>
          l.id === action.payload.id ? { ...l, ...action.payload.changes } : l,
        ),
      };

    case 'CLEAR_TEXT_LABELS':
      return { ...state, textLabels: [], selectedTextLabelId: undefined };

    case 'SET_SELECTED_TEXT_LABEL_ID':
      return { ...state, selectedTextLabelId: action.payload };

    case 'RESET':
      return initialState;
    
    default:
      return state;
  }
};

/**
 * Hook to manage drawing state with useReducer
 * Consolidates 10+ drawing-related state variables
 */
export const useDrawingState = () => {
  const [state, dispatch] = useReducer(drawingReducer, initialState);

  const setEnabled = useCallback((enabled: boolean) => {
    dispatch({ type: 'SET_ENABLED', payload: enabled });
  }, []);

  const setTool = useCallback((tool: DrawingState['tool']) => {
    dispatch({ type: 'SET_TOOL', payload: tool });
  }, []);

  const setBrushSize = useCallback((size: number) => {
    dispatch({ type: 'SET_BRUSH_SIZE', payload: size });
  }, []);

  const setColor = useCallback((color: string) => {
    dispatch({ type: 'SET_COLOR', payload: color });
  }, []);

  const setOpacity = useCallback((opacity: number) => {
    dispatch({ type: 'SET_OPACITY', payload: opacity });
  }, []);

  const setPaths = useCallback((paths: DrawingPath[]) => {
    dispatch({ type: 'SET_PATHS', payload: paths });
  }, []);

  const addPath = useCallback((path: DrawingPath) => {
    dispatch({ type: 'ADD_PATH', payload: path });
  }, []);

  const undoPath = useCallback(() => {
    dispatch({ type: 'UNDO_PATH' });
  }, []);

  const clearPaths = useCallback(() => {
    dispatch({ type: 'CLEAR_PATHS' });
  }, []);

  const setInputDisabled = useCallback((disabled: boolean) => {
    dispatch({ type: 'SET_INPUT_DISABLED', payload: disabled });
  }, []);

  const setSelectedSticker = useCallback((sticker: string) => {
    dispatch({ type: 'SET_SELECTED_STICKER', payload: sticker });
  }, []);

  const setStickers = useCallback((stickers: Sticker[]) => {
    dispatch({ type: 'SET_STICKERS', payload: stickers });
  }, []);

  const addSticker = useCallback((sticker: Sticker) => {
    dispatch({ type: 'ADD_STICKER', payload: sticker });
  }, []);

  const removeSticker = useCallback((id: string) => {
    dispatch({ type: 'REMOVE_STICKER', payload: id });
  }, []);

  const clearStickers = useCallback(() => {
    dispatch({ type: 'CLEAR_STICKERS' });
  }, []);

  const setSelectedStickerId = useCallback((id: string | undefined) => {
    dispatch({ type: 'SET_SELECTED_STICKER_ID', payload: id });
  }, []);

  const reset = useCallback(() => {
    dispatch({ type: 'RESET' });
  }, []);

  const addTextLabel = useCallback((label: TextLabel) => {
    dispatch({ type: 'ADD_TEXT_LABEL', payload: label });
  }, []);

  const removeTextLabel = useCallback((id: string) => {
    dispatch({ type: 'REMOVE_TEXT_LABEL', payload: id });
  }, []);

  const updateTextLabel = useCallback((id: string, changes: Partial<TextLabel>) => {
    dispatch({ type: 'UPDATE_TEXT_LABEL', payload: { id, changes } });
  }, []);

  const clearTextLabels = useCallback(() => {
    dispatch({ type: 'CLEAR_TEXT_LABELS' });
  }, []);

  const setSelectedTextLabelId = useCallback((id: string | undefined) => {
    dispatch({ type: 'SET_SELECTED_TEXT_LABEL_ID', payload: id });
  }, []);

  return {
    // State
    ...state,
    
    // Actions
    setEnabled,
    setTool,
    setBrushSize,
    setColor,
    setOpacity,
    setPaths,
    addPath,
    undoPath,
    clearPaths,
    setInputDisabled,
    setSelectedSticker,
    setStickers,
    addSticker,
    removeSticker,
    clearStickers,
    setSelectedStickerId,
    addTextLabel,
    removeTextLabel,
    updateTextLabel,
    clearTextLabels,
    setSelectedTextLabelId,
    reset,

    // Computed
    canUndo: state.paths.length > 0,
  };
};
