import React, { useRef, useState, useMemo } from "react";
import {
  StyleSheet,
  View,
  Image,
  Text,
  Platform,
  TouchableOpacity,
} from "react-native";
import { Layout, LayoutMode, ScatteredOptions } from "./LayoutSelector";
import { CachedImage, PreviewImageState } from "../hooks/useImageCache"; // Use the correct import
import { Sticker } from "./StickerPanel";
import DrawingLayer from "./DrawingLayer";
import TextLayer from "./TextLayer";
import { StagedConfig } from "./TextLabelPanel";
import { TextLabel } from "../hooks/useDrawingState";
//import StickerRenderer from "./components/StickerRenderer";
import CoverGrid from "./CoverGrid";
import { FramePreset } from "./CoverGrid";
import { DrawingPath } from "../utils/canvasObjectTypes";

interface CollagePreviewProps {
  selectedLayout: Layout;
  selectedCovers: string[];
  collageWidth: number;
  collageHeight: number;
  cachedImages: Map<string, CachedImage>;
  downloadingImages: Set<string>;
  previewImageStates: Map<string, PreviewImageState>; // This should now match the imported type
  onPreviewImageLoad?: (
    coverUrl: string,
    success: boolean,
    dimensions?: { width: number; height: number },
  ) => void;

  drawingEnabled?: boolean;
  drawingTool?:
    "brush" | "circle" | "rectangle" | "arrow" | "bucket" | "sticker";
  drawingBrushSize?: number;
  drawingColor?: string;
  drawingOpacity?: number;
  drawingPaths?: DrawingPath[];
  onDrawingPathsChange?: (paths: DrawingPath[]) => void;
  drawingInputDisabled?: boolean; // NEW: Add input disabled prop
  coverSize?: number;
  layoutMode?: LayoutMode;
  scatteredOptions?: ScatteredOptions;
  hGap?: number;
  vGap?: number;
  gridOffsetX?: number;
  gridOffsetY?: number;
  borderWidth?: number;
  borderColor?: string;
  borderStyle?: "solid" | "dashed" | "dotted";
  framePreset?: FramePreset;
  coverBorderRadius?: number;
  shuffleKey?: number;
  /** Global rotation degrees for all grid-mode covers. */
  coverRotation?: number;
  stickers?: Sticker[];
  onStickersChange?: (stickers: Sticker[]) => void;
  selectedStickerId?: string;
  onSelectSticker?: (stickerId: string | undefined) => void;
  selectedSticker?: string;
  // Text label props
  textLabels?: TextLabel[];
  selectedTextLabelId?: string;
  onUpdateTextLabel?: (id: string, changes: Partial<TextLabel>) => void;
  onRemoveTextLabel?: (id: string) => void;
  onSelectTextLabel?: (id: string | undefined) => void;
  textModeActive?: boolean;
  pendingLabel?: StagedConfig | null;
  onConfirmPlace?: (x: number, y: number) => void;
  /** Optional icon overlay rendered above drawings, below text labels. */
  iconLayer?: React.ReactNode;
}

const CollagePreview: React.FC<CollagePreviewProps> = ({
  selectedLayout,
  selectedCovers,
  collageWidth,
  collageHeight,
  cachedImages,
  downloadingImages,
  previewImageStates,
  onPreviewImageLoad,
  drawingEnabled = false,
  drawingTool = "brush",
  drawingBrushSize = 5,
  drawingColor = "#000000",
  drawingOpacity = 1,
  drawingPaths = [],
  onDrawingPathsChange,
  drawingInputDisabled = false,
  coverSize = 1.0,
  layoutMode = "grid",
  scatteredOptions,
  hGap = 0,
  vGap = 0,
  gridOffsetX = 0,
  gridOffsetY = 0,
  borderWidth = 0,
  borderColor = "#000000",
  borderStyle = "solid",
  framePreset = "none",
  coverBorderRadius = 4,
  shuffleKey = 0,
  coverRotation = 0,
  stickers = [],
  onStickersChange,
  selectedStickerId,
  onSelectSticker,
  selectedSticker = "😊",
  textLabels = [],
  selectedTextLabelId,
  onUpdateTextLabel,
  onRemoveTextLabel,
  onSelectTextLabel,
  textModeActive = false,
  pendingLabel = null,
  onConfirmPlace,
  iconLayer,
}) => {
  const containerRef = useRef<View>(null);

  // Improved helper function to get coordinates from event
  const getCoordinatesFromEvent = (event: any) => {
    if (Platform.OS === "web") {
      const target = event.currentTarget || event.target;
      const rect = target.getBoundingClientRect();

      const clientX = event.clientX ?? event.touches?.[0]?.clientX ?? 0;
      const clientY = event.clientY ?? event.touches?.[0]?.clientY ?? 0;

      return {
        x: clientX - rect.left,
        y: clientY - rect.top,
      };
    } else {
      // Get relative position from touch/native events
      return {
        x: event.nativeEvent.locationX,
        y: event.nativeEvent.locationY,
      };
    }
  };

  return (
    <View
      ref={containerRef}
      style={styles.collageGrid}
      // Remove touch handlers from the main container when drawing is enabled
      // Let the DrawingLayer handle all events
      {...(Platform.OS === "web" && {
        onContextMenu: (e: any) => e.preventDefault(),
        style: {
          ...styles.collageGrid,
          cursor:
            drawingEnabled && !drawingInputDisabled ? "crosshair" : "default",
          userSelect: "none",
          touchAction: "none",
          WebkitUserDrag: "none",
          WebkitUserSelect: "none",
          MozUserSelect: "none",
          msUserSelect: "none",
          // Ensure the container doesn't interfere with coordinate calculation
          position: "relative",
        } as any,
      })}
    >
      {/* Cover Grid Layer */}
      <CoverGrid
        selectedLayout={selectedLayout}
        selectedCovers={selectedCovers}
        collageWidth={collageWidth}
        collageHeight={collageHeight}
        coverSize={coverSize}
        layoutMode={layoutMode}
        scatteredOptions={scatteredOptions}
        hGap={hGap}
        vGap={vGap}
        gridOffsetX={gridOffsetX}
        gridOffsetY={gridOffsetY}
        borderWidth={borderWidth}
        borderColor={borderColor}
        borderStyle={borderStyle}
        framePreset={framePreset}
        coverBorderRadius={coverBorderRadius}
        shuffleKey={shuffleKey}
        coverRotation={coverRotation}
        cachedImages={cachedImages}
        downloadingImages={downloadingImages}
        previewImageStates={previewImageStates}
        onPreviewImageLoad={onPreviewImageLoad}
        // Disable pointer events on covers when drawing to prevent interference
        style={{
          pointerEvents:
            drawingEnabled && !drawingInputDisabled ? "none" : "auto",
        }}
      />

      {/* Drawing Layer - always render to show existing drawings and handle new ones */}
      <DrawingLayer
        collageWidth={collageWidth}
        collageHeight={collageHeight}
        drawingEnabled={drawingEnabled}
        drawingTool={drawingTool}
        drawingBrushSize={drawingBrushSize}
        drawingColor={drawingColor}
        drawingOpacity={drawingOpacity}
        drawingPaths={drawingPaths}
        onDrawingPathsChange={onDrawingPathsChange}
        selectedSticker={selectedSticker}
        getCoordinatesFromEvent={getCoordinatesFromEvent}
        drawingInputDisabled={drawingInputDisabled}
      />

      {/* Icon overlay — above drawings, below text labels */}
      {iconLayer}

      {/* Text Label Layer - rendered on top of drawing layer */}
      <TextLayer
        collageWidth={collageWidth}
        collageHeight={collageHeight}
        textLabels={textLabels}
        selectedTextLabelId={selectedTextLabelId}
        onUpdateTextLabel={onUpdateTextLabel ?? (() => {})}
        onRemoveTextLabel={onRemoveTextLabel ?? (() => {})}
        onSelectTextLabel={onSelectTextLabel ?? (() => {})}
        textModeActive={textModeActive}
        pendingLabel={pendingLabel}
        onConfirmPlace={onConfirmPlace ?? (() => {})}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  collageGrid: {
    position: "relative",
    width: "100%",
    height: "100%",
    // Stickers may overhang the canvas; CollageContainer performs the crop.
    overflow: "visible",
  },
});

export default CollagePreview;
