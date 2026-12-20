import { useCallback, useEffect, useMemo, useState } from "react";
import { useSocialTile } from "../../SocialTileScreen/context/SocialTileContext";
import { DrawingPath } from "../../SocialTileScreen/components/DrawingLayer";
import { TextObjectDraft } from "../../SocialTileScreen/components/FreeDrawTextControls";
import {
  PortableImageSource,
  ImageObjectData,
  isImageObjectData,
  isTextObjectData,
} from "../../SocialTileScreen/utils/canvasObjectTypes";
import {
  normaliseDrawingPaths,
  denormaliseDrawingPaths,
} from "../../SocialTileScreen/utils/drawingCoordUtils";
import { DrawingTool } from "../../SocialTileScreen/components/freeDraw/freeDrawControlConfig";

/**
 * Draw-mode state shared by the canvas and the Draw panel.
 *
 * Canvas objects live in SocialTileContext with normalised (0-1) geometry;
 * this hook exposes them in canvas pixels and re-normalises on every change.
 */
export function useDrawTools(canvasWidth: number, canvasHeight: number) {
  const { drawingPaths, setDrawingPaths } = useSocialTile();

  const [tool, setTool] = useState<DrawingTool>("brush");
  const [color, setColor] = useState("#000000");
  const [strokeSize, setStrokeSize] = useState(8);
  const [opacity, setOpacity] = useState(1);
  const [sticker, setSticker] = useState("😊");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const paths = useMemo(
    () => denormaliseDrawingPaths(drawingPaths, canvasWidth, canvasHeight),
    [drawingPaths, canvasWidth, canvasHeight],
  );

  const setPaths = useCallback(
    (next: DrawingPath[]) => {
      if (canvasWidth <= 0 || canvasHeight <= 0) return;
      setDrawingPaths(normaliseDrawingPaths(next, canvasWidth, canvasHeight));
    },
    [setDrawingPaths, canvasWidth, canvasHeight],
  );

  const selectedObject = useMemo(
    () => paths.find((p) => p.id === selectedId),
    [paths, selectedId],
  );

  const stickerCount = useMemo(
    () => paths.filter((p) => p.type === "sticker").length,
    [paths],
  );

  // Drop a selection whose object no longer exists (undo, clear, template load).
  useEffect(() => {
    if (selectedId && !paths.some((p) => p.id === selectedId)) {
      setSelectedId(null);
    }
  }, [paths, selectedId]);

  // Only the select and sticker tools can hold a selection.
  useEffect(() => {
    if (tool !== "sticker" && tool !== "select") {
      setSelectedId(null);
    } else if (tool === "sticker" && stickerCount === 0) {
      setSelectedId(null);
    }
  }, [tool, stickerCount]);

  const selectSticker = useCallback((next: string) => {
    setSticker(next);
    setTool("sticker");
  }, []);

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    setDrawingPaths(drawingPaths.filter((p) => p.id !== selectedId));
    setSelectedId(null);
  }, [drawingPaths, selectedId, setDrawingPaths]);

  const clearAll = useCallback(() => {
    setSelectedId(null);
    setDrawingPaths([]);
  }, [setDrawingPaths]);

  const addText = useCallback(
    (draft: TextObjectDraft) => {
      const { color: textColor, opacity: textOpacity, ...data } = draft;
      const object: DrawingPath = {
        id: `text-${Date.now()}`,
        type: "text",
        color: textColor,
        opacity: textOpacity,
        strokeWidth: data.fontSize,
        data: { ...data, x: canvasWidth / 2, y: canvasHeight / 2 },
      };
      setPaths([...paths, object]);
      setSelectedId(object.id);
      setTool("select");
    },
    [canvasHeight, canvasWidth, paths, setPaths],
  );

  const changeSelectedText = useCallback(
    (changes: Partial<TextObjectDraft>) => {
      if (!selectedId) return;
      const { color: textColor, opacity: textOpacity, ...dataChanges } = changes;
      setPaths(
        paths.map((path) => {
          if (
            path.id !== selectedId ||
            path.type !== "text" ||
            !isTextObjectData(path.data)
          ) {
            return path;
          }
          return {
            ...path,
            color: textColor ?? path.color,
            opacity: textOpacity ?? path.opacity,
            strokeWidth: dataChanges.fontSize ?? path.strokeWidth,
            data: { ...path.data, ...dataChanges },
          };
        }),
      );
    },
    [paths, selectedId, setPaths],
  );

  const addImage = useCallback(
    (source: PortableImageSource, aspectRatio: number) => {
      const width = Math.min(canvasWidth, canvasHeight) * 0.3;
      const object: DrawingPath = {
        id: `image-${Date.now()}`,
        type: "image",
        color: "#ffffff",
        opacity: 1,
        strokeWidth: width,
        data: {
          x: canvasWidth / 2,
          y: canvasHeight / 2,
          width,
          aspectRatio,
          source,
          backgroundColor: null,
          backgroundOpacity: 0.6,
          rotation: 0,
        },
      };
      setPaths([...paths, object]);
      setSelectedId(object.id);
      setTool("select");
    },
    [canvasHeight, canvasWidth, paths, setPaths],
  );

  const changeSelectedImage = useCallback(
    (changes: Partial<ImageObjectData & { opacity: number }>) => {
      if (!selectedId) return;
      const { opacity: imageOpacity, ...dataChanges } = changes;
      setPaths(
        paths.map((path) => {
          if (
            path.id !== selectedId ||
            path.type !== "image" ||
            !isImageObjectData(path.data)
          ) {
            return path;
          }
          return {
            ...path,
            opacity: imageOpacity ?? path.opacity,
            strokeWidth: dataChanges.width ?? path.strokeWidth,
            data: { ...path.data, ...dataChanges },
          };
        }),
      );
    },
    [paths, selectedId, setPaths],
  );

  return {
    tool,
    setTool,
    color,
    setColor,
    strokeSize,
    setStrokeSize,
    opacity,
    setOpacity,
    sticker,
    selectSticker,
    selectedId,
    setSelectedId,
    selectedObject,
    paths,
    setPaths,
    objectCount: drawingPaths.length,
    deleteSelected,
    clearAll,
    addText,
    changeSelectedText,
    addImage,
    changeSelectedImage,
  };
}

export type DrawTools = ReturnType<typeof useDrawTools>;
