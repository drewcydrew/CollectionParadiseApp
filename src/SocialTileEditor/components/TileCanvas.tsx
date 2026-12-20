import React, { useMemo } from "react";
import { LayoutChangeEvent, StyleSheet, View } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { SHADOWS, SPACING } from "../../SocialTileScreen/DesignSystem";
import { useSocialTile } from "../../SocialTileScreen/context/SocialTileContext";
import CollageContainer from "../../SocialTileScreen/components/CollageContainer";
import CollagePreview from "../../SocialTileScreen/components/CollagePreview";
import DrawingLayer from "../../SocialTileScreen/components/DrawingLayer";
import IconLayer from "../../SocialTileScreen/components/IconLayer";
import { SVG_STICKER_ASSETS } from "../../SocialTileScreen/constants/svgStickerAssets";
import ArrangeHandlesOverlay from "./ArrangeHandlesOverlay";
import { EditorMode } from "./ModeDock";
import { DrawTools } from "../hooks/useDrawTools";

/** Exported tile shapes. Matches the original screen so saved tiles are unchanged. */
export const ASPECT_MAP: Record<string, number> = {
  portrait: 3 / 4,
  square: 1,
  landscape: 4 / 3,
};

export const STAGE_PADDING = SPACING.xl;

/** Largest canvas of the given aspect ratio that fits the measured stage. */
export function fitCanvas(
  stage: { width: number; height: number },
  ratio: number,
) {
  const availW = stage.width - STAGE_PADDING * 2;
  const availH = stage.height - STAGE_PADDING * 2;
  if (availW <= 0 || availH <= 0) return { width: 0, height: 0 };
  let width = availW;
  let height = width / ratio;
  if (height > availH) {
    height = availH;
    width = height * ratio;
  }
  return { width: Math.floor(width), height: Math.floor(height) };
}

interface TileCanvasProps {
  mode: EditorMode;
  width: number;
  height: number;
  onStageLayout: (event: LayoutChangeEvent) => void;
  /** Ref to the view that is captured on save / share. */
  canvasRef: React.RefObject<View | null>;
  draw: DrawTools;
}

/**
 * The one live canvas. Background, covers and canvas objects always render;
 * the active mode only decides which interaction layer sits on top.
 */
const TileCanvas: React.FC<TileCanvasProps> = ({
  mode,
  width,
  height,
  onStageLayout,
  canvasRef,
  draw,
}) => {
  const { colours } = useTheme();
  const t = useSocialTile();

  const validCovers = useMemo(
    () =>
      t.selectedCovers.filter((url) => !t.previewImageStates.get(url)?.failed),
    [t.selectedCovers, t.previewImageStates],
  );

  const textLabels = useMemo(
    () => t.computeTextLabels(width, height),
    [t.computeTextLabels, width, height],
  );

  const drawing = mode === "draw";
  const ready = width > 0 && height > 0;

  return (
    <View
      style={[styles.stage, { backgroundColor: colours.background }]}
      onLayout={onStageLayout}
    >
      {ready && (
        <View style={[{ width, height }, SHADOWS.large]}>
          <CollageContainer
            ref={canvasRef as React.Ref<View>}
            collageWidth={width}
            collageHeight={height}
            backgroundType={t.backgroundType}
            backgroundColors={t.backgroundColors}
            backgroundImage={t.backgroundImage}
            gradientDirection={t.gradientDirection}
          >
            <CollagePreview
              selectedLayout={t.selectedLayout}
              selectedCovers={validCovers}
              collageWidth={width}
              collageHeight={height}
              cachedImages={t.cachedImages}
              downloadingImages={t.downloadingImages}
              previewImageStates={t.previewImageStates}
              onPreviewImageLoad={t.handlePreviewImageLoad}
              coverSize={t.coverSize}
              layoutMode={t.layoutMode}
              scatteredOptions={t.scatteredOptions}
              shuffleKey={t.shuffleKey}
              hGap={t.hGap}
              vGap={t.vGap}
              gridOffsetX={t.gridOffsetX}
              gridOffsetY={t.gridOffsetY}
              borderWidth={t.borderWidth}
              borderColor={t.borderColor}
              borderStyle={t.borderStyle}
              framePreset={t.framePreset}
              coverBorderRadius={t.coverBorderRadius}
              coverRotation={t.coverRotation}
              textLabels={textLabels}
              textModeActive={false}
              iconLayer={
                t.iconSlot?.enabled ? (
                  <IconLayer
                    iconSlot={t.iconSlot}
                    canvasWidth={width}
                    canvasHeight={height}
                  />
                ) : undefined
              }
            />
            {drawing ? (
              <DrawingLayer
                drawingEnabled
                drawingTool={draw.tool}
                drawingInputDisabled={
                  draw.tool === "text" || draw.tool === "image"
                }
                drawingColor={draw.color}
                drawingBrushSize={draw.strokeSize}
                drawingOpacity={draw.opacity}
                drawingPaths={draw.paths}
                onDrawingPathsChange={draw.setPaths}
                selectedSticker={draw.sticker}
                selectedStickerPathId={draw.selectedId}
                onSelectedStickerPathIdChange={draw.setSelectedId}
                stickerInteractionMode={
                  draw.tool === "sticker" && draw.selectedId !== null
                    ? "edit"
                    : "add"
                }
                collageWidth={width}
                collageHeight={height}
                svgStickerAssets={SVG_STICKER_ASSETS}
              />
            ) : (
              <DrawingLayer
                drawingEnabled={false}
                drawingPaths={draw.paths}
                collageWidth={width}
                collageHeight={height}
                svgStickerAssets={SVG_STICKER_ASSETS}
              />
            )}
          </CollageContainer>
          {mode === "covers" && (
            <ArrangeHandlesOverlay width={width} height={height} />
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  stage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
});

export default TileCanvas;
