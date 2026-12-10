export type CanvasObjectType =
  | "brush"
  | "circle"
  | "rectangle"
  | "arrow"
  | "bucket"
  | "sticker"
  | "text"
  | "image";

export type StickerObjectData =
  | { x: number; y: number; emoji: string; rotation?: number }
  | { x: number; y: number; svgKey: string; rotation?: number };

export interface TextObjectData {
  /** Canvas-space centre point. Normalised to 0-1 while stored in context. */
  x: number;
  y: number;
  text: string;
  fontSize: number;
  fontWeight: "normal" | "bold" | "italic";
  backgroundColor: string | null;
  backgroundOpacity: number;
  padding: number;
  borderRadius: number;
  rotation?: number;
}

export type PortableImageSource =
  | { kind: "builtin"; key: string }
  | { kind: "svg"; key: string };

export interface ImageObjectData {
  /** Canvas-space centre point. Normalised to 0-1 while stored in context. */
  x: number;
  y: number;
  width: number;
  aspectRatio: number;
  source: PortableImageSource;
  backgroundColor: string | null;
  backgroundOpacity: number;
  rotation?: number;
}

export type CanvasObjectData =
  | string
  | { x: number; y: number; width: number; height: number }
  | { centerX: number; centerY: number; radius: number }
  | { points: Array<{ x: number; y: number }> }
  | StickerObjectData
  | TextObjectData
  | ImageObjectData;

/**
 * Ordered canvas entry. Existing drawing and sticker fields remain unchanged so
 * v1/v2 snapshots continue to deserialize while v3 adds text and image entries.
 */
export interface CanvasObject {
  id: string;
  type: CanvasObjectType;
  color: string;
  opacity: number;
  strokeWidth: number;
  filled?: boolean;
  fillColor?: string;
  fillOpacity?: number;
  data: CanvasObjectData;
}

/** Compatibility name retained while existing drawing callers are migrated. */
export type DrawingPath = CanvasObject;

export const isStickerObjectData = (
  data: CanvasObjectData,
): data is StickerObjectData =>
  typeof data === "object" &&
  data !== null &&
  "x" in data &&
  "y" in data &&
  (("emoji" in data && typeof data.emoji === "string") ||
    ("svgKey" in data && typeof data.svgKey === "string"));

export const isTextObjectData = (
  data: CanvasObjectData,
): data is TextObjectData =>
  typeof data === "object" &&
  data !== null &&
  "text" in data &&
  typeof data.text === "string" &&
  "fontSize" in data &&
  typeof data.fontSize === "number";

export const isImageObjectData = (
  data: CanvasObjectData,
): data is ImageObjectData =>
  typeof data === "object" &&
  data !== null &&
  "source" in data &&
  "width" in data &&
  typeof data.width === "number";