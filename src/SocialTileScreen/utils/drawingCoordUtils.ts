/**
 * drawingCoordUtils.ts
 *
 * Utilities for converting DrawingPath coordinates between:
 *   - Device-pixel format: coordinates in actual canvas pixels (legacy; v1 templates)
 *   - Normalised format:   coordinates in 0-1 range (v2 templates)
 *
 * The normalised format is device-agnostic, allowing templates to be shared
 * across platforms (phone, tablet, web) without significant layout drift.
 *
 * Template version gate:
 *   settingsVersion === 2  → normalised 0-1 coords  (this file produces these)
 *   settingsVersion 1 / undefined → pixel coords (legacy; snapshotCanvasDims used for scaling)
 */

import { Dimensions } from "react-native";
import {
  DrawingPath,
  ImageObjectData,
  TextObjectData,
  isImageObjectData,
  isTextObjectData,
} from "./canvasObjectTypes";

// ── Constants — kept in sync with useStepPreviewGeometry.ts ──────────────────
const WIDE_BREAKPOINT = 700;
const CHROME_HEIGHT_ESTIMATE = 120;
const MOBILE_HORIZONTAL_PADDING = 32;
const WIDE_COL_PADDING = 40;

/** Maps the AspectRatio enum used by SocialMediaPreset to a w/h number. */
const ASPECT_RATIO_NUM: Record<string, number> = {
  portrait: 3 / 4,
  square: 1,
  landscape: 4 / 3,
};

/**
 * Returns the canvas pixel dimensions the social tile wizard would render for
 * a given AspectRatio string on the current device screen.
 *
 * This is the non-hook counterpart to useStepPreviewGeometry — safe to call
 * from callbacks and context methods.
 *
 * @param aspectRatio  "portrait" | "square" | "landscape"
 */
export function computeTemplateCanvasDims(
  aspectRatio: string,
): { width: number; height: number } {
  const { width: screenWidth, height: screenHeight } = Dimensions.get("window");
  const safeRatio = ASPECT_RATIO_NUM[aspectRatio] ?? 1;

  if (screenWidth >= WIDE_BREAKPOINT) {
    const previewColWidth = Math.floor(screenWidth * 0.5);
    const availableWidth = previewColWidth - WIDE_COL_PADDING;
    const maxPreviewHeight = Math.floor(screenHeight * 0.75);
    const naturalHeight = Math.floor(availableWidth / safeRatio);
    const previewHeight = Math.min(naturalHeight, maxPreviewHeight);
    const previewWidth =
      previewHeight < naturalHeight
        ? Math.floor(previewHeight * safeRatio)
        : availableWidth;
    return { width: previewWidth, height: previewHeight };
  } else {
    const usableHeight = Math.max(200, screenHeight - CHROME_HEIGHT_ESTIMATE);
    const targetHeight = Math.floor(usableHeight * 0.5);
    const maxWidth = screenWidth - MOBILE_HORIZONTAL_PADDING;
    const naturalWidth = Math.floor(targetHeight * safeRatio);
    const previewWidth = Math.min(naturalWidth, maxWidth);
    const previewHeight =
      naturalWidth > maxWidth ? Math.floor(maxWidth / safeRatio) : targetHeight;
    return { width: previewWidth, height: Math.floor(previewHeight) };
  }
}

// ── Brush SVG path helpers ────────────────────────────────────────────────────
// DrawingLayer records brush strokes as: "M x,y L x,y L x,y ..."
// Supports both integer pixel coords (legacy) and float 0-1 coords (normalised).
const PATH_CMD_RE = /([ML])(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g;

function normaliseBrushPath(
  svgPath: string,
  canvasW: number,
  canvasH: number,
): string {
  return svgPath.replace(
    PATH_CMD_RE,
    (_: string, cmd: string, xStr: string, yStr: string) =>
      `${cmd}${parseFloat(xStr) / canvasW},${parseFloat(yStr) / canvasH}`,
  );
}

function denormaliseBrushPath(
  svgPath: string,
  canvasW: number,
  canvasH: number,
): string {
  return svgPath.replace(
    PATH_CMD_RE,
    (_: string, cmd: string, xStr: string, yStr: string) =>
      `${cmd}${Math.round(parseFloat(xStr) * canvasW)},${Math.round(parseFloat(yStr) * canvasH)}`,
  );
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Converts pixel-coordinate DrawingPaths to normalised 0-1 form for storage.
 *
 * - X coordinates divided by canvasW, Y by canvasH.
 * - strokeWidth divided by min(canvasW, canvasH) so visual weight is preserved
 *   when the canvas is reconstructed at a different size.
 */
export function normaliseDrawingPaths(
  paths: DrawingPath[],
  canvasW: number,
  canvasH: number,
): DrawingPath[] {
  if (canvasW <= 0 || canvasH <= 0) return paths;
  const minDim = Math.min(canvasW, canvasH);

  return paths.map((path) => {
    let normData: DrawingPath["data"];

    if (path.type === "text" && isTextObjectData(path.data)) {
      const data: TextObjectData = path.data;
      normData = {
        ...data,
        x: data.x / canvasW,
        y: data.y / canvasH,
        fontSize: data.fontSize / minDim,
        padding: data.padding / minDim,
        borderRadius: data.borderRadius / minDim,
      };
    } else if (path.type === "image" && isImageObjectData(path.data)) {
      const data: ImageObjectData = path.data;
      normData = {
        ...data,
        x: data.x / canvasW,
        y: data.y / canvasH,
        width: data.width / minDim,
      };
    } else if (typeof path.data === "string") {
      // Brush — SVG path string
      normData = normaliseBrushPath(path.data, canvasW, canvasH);
    } else if ("centerX" in path.data) {
      // Circle
      const d = path.data as { centerX: number; centerY: number; radius: number };
      normData = {
        centerX: d.centerX / canvasW,
        centerY: d.centerY / canvasH,
        radius: d.radius / minDim,
      };
    } else if ("width" in path.data) {
      // Rectangle
      const d = path.data as { x: number; y: number; width: number; height: number };
      normData = {
        x: d.x / canvasW,
        y: d.y / canvasH,
        width: d.width / canvasW,
        height: d.height / canvasH,
      };
    } else if ("points" in path.data) {
      // Arrow
      const d = path.data as { points: Array<{ x: number; y: number }> };
      normData = {
        points: d.points.map((pt) => ({ x: pt.x / canvasW, y: pt.y / canvasH })),
      };
    } else if ("emoji" in path.data) {
      // Emoji sticker
      const d = path.data as { x: number; y: number; emoji: string; rotation?: number };
      normData = { x: d.x / canvasW, y: d.y / canvasH, emoji: d.emoji, rotation: d.rotation };
    } else if ("svgKey" in path.data) {
      // SVG sticker
      const d = path.data as { x: number; y: number; svgKey: string; rotation?: number };
      normData = { x: d.x / canvasW, y: d.y / canvasH, svgKey: d.svgKey, rotation: d.rotation };
    } else {
      // Bucket fill — no positional coordinates to normalise
      normData = path.data;
    }

    return { ...path, strokeWidth: path.strokeWidth / minDim, data: normData };
  });
}

/**
 * Converts normalised 0-1 DrawingPaths back to pixel coordinates for a
 * specific canvas size. Inverse of normaliseDrawingPaths.
 */
export function denormaliseDrawingPaths(
  paths: DrawingPath[],
  canvasW: number,
  canvasH: number,
): DrawingPath[] {
  if (canvasW <= 0 || canvasH <= 0) return paths;
  const minDim = Math.min(canvasW, canvasH);

  return paths.map((path) => {
    let pixelData: DrawingPath["data"];

    if (path.type === "text" && isTextObjectData(path.data)) {
      const data: TextObjectData = path.data;
      pixelData = {
        ...data,
        x: data.x * canvasW,
        y: data.y * canvasH,
        fontSize: Math.max(1, data.fontSize * minDim),
        padding: Math.max(0, data.padding * minDim),
        borderRadius: Math.max(0, data.borderRadius * minDim),
      };
    } else if (path.type === "image" && isImageObjectData(path.data)) {
      const data: ImageObjectData = path.data;
      pixelData = {
        ...data,
        x: data.x * canvasW,
        y: data.y * canvasH,
        width: Math.max(1, data.width * minDim),
      };
    } else if (typeof path.data === "string") {
      pixelData = denormaliseBrushPath(path.data, canvasW, canvasH);
    } else if ("centerX" in path.data) {
      const d = path.data as { centerX: number; centerY: number; radius: number };
      pixelData = {
        centerX: Math.round(d.centerX * canvasW),
        centerY: Math.round(d.centerY * canvasH),
        radius: Math.round(d.radius * minDim),
      };
    } else if ("width" in path.data) {
      const d = path.data as { x: number; y: number; width: number; height: number };
      pixelData = {
        x: Math.round(d.x * canvasW),
        y: Math.round(d.y * canvasH),
        width: Math.round(d.width * canvasW),
        height: Math.round(d.height * canvasH),
      };
    } else if ("points" in path.data) {
      const d = path.data as { points: Array<{ x: number; y: number }> };
      pixelData = {
        points: d.points.map((pt) => ({
          x: Math.round(pt.x * canvasW),
          y: Math.round(pt.y * canvasH),
        })),
      };
    } else if ("emoji" in path.data) {
      const d = path.data as { x: number; y: number; emoji: string; rotation?: number };
      pixelData = {
        x: Math.round(d.x * canvasW),
        y: Math.round(d.y * canvasH),
        emoji: d.emoji,
        rotation: d.rotation,
      };
    } else if ("svgKey" in path.data) {
      const d = path.data as { x: number; y: number; svgKey: string; rotation?: number };
      pixelData = {
        x: Math.round(d.x * canvasW),
        y: Math.round(d.y * canvasH),
        svgKey: d.svgKey,
        rotation: d.rotation,
      };
    } else {
      // Bucket fill
      pixelData = path.data;
    }

    return {
      ...path,
      strokeWidth: Math.max(1, Math.round(path.strokeWidth * minDim)),
      data: pixelData,
    };
  });
}
