import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  StyleSheet,
  ScrollView,
  useWindowDimensions,
} from "react-native";
import { IconButton } from "../../components/Button";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { useSocialTile } from "../context/SocialTileContext";
import CollageContainer from "../components/CollageContainer";
import CollagePreview from "../components/CollagePreview";
import DrawingLayer, { DrawingPath } from "../components/DrawingLayer";
import { SPACING, BORDER_RADIUS } from "../DesignSystem";
import { useStepPreviewGeometry } from "../hooks/useStepPreviewGeometry";
import {
  normaliseDrawingPaths,
  denormaliseDrawingPaths,
} from "../utils/drawingCoordUtils";
import { SVG_STICKER_ASSETS } from "../constants/svgStickerAssets";
import IconLayer from "../components/IconLayer";
import { TextObjectDraft } from "../components/FreeDrawTextControls";
import {
  PortableImageSource,
  ImageObjectData,
  isImageObjectData,
  isTextObjectData,
} from "../utils/canvasObjectTypes";
import FreeDrawToolSelector from "../components/freeDraw/FreeDrawToolSelector";
import FreeDrawPropertyPanel from "../components/freeDraw/FreeDrawPropertyPanel";
import FreeDrawSelectionInspector from "../components/freeDraw/FreeDrawSelectionInspector";
import {
  DrawingTool,
  ToolFamily,
} from "../components/freeDraw/freeDrawControlConfig";
import { ConfirmationDialog } from "../ui";

const ASPECT_MAP: Record<string, number> = {
  portrait: 3 / 4,
  square: 1,
  landscape: 4 / 3,
};

const Step7FreeDraw: React.FC = () => {
  const { colours } = useTheme();
  const s = styles(colours);

  const {
    selectedPreset,
    backgroundColors,
    backgroundType,
    gradientDirection,
    backgroundImage,
    selectedCovers,
    selectedLayout,
    layoutMode,
    coverSize,
    hGap,
    vGap,
    gridOffsetX,
    gridOffsetY,
    scatteredOptions,
    shuffleKey,
    borderWidth,
    borderColor,
    borderStyle,
    framePreset,
    coverBorderRadius,
    coverRotation,
    computeTextLabels,
    iconSlot,
    cachedImages,
    downloadingImages,
    previewImageStates,
    handlePreviewImageLoad,
    drawingPaths,
    setDrawingPaths,
  } = useSocialTile();

  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const isLandscape = screenWidth > screenHeight;
  const { isWide, previewWidth, previewHeight, previewColWidth } =
    useStepPreviewGeometry(
      ASPECT_MAP[selectedPreset.aspectRatio] ?? 1,
      isLandscape,
    );

  const collageWidth = previewWidth;
  const collageHeight = previewHeight;

  // Toolbar state
  const [drawingTool, setDrawingTool] = useState<DrawingTool>("brush");
  const [lastDrawTool, setLastDrawTool] = useState<DrawingTool>("brush");
  const [lastAddTool, setLastAddTool] = useState<DrawingTool>("sticker");
  const [brushColor, setBrushColor] = useState("#000000");
  const [brushSize, setBrushSize] = useState(8);
  const [opacity, setOpacity] = useState(1);
  const [selectedSticker, setSelectedSticker] = useState("😊");
  const [clearConfirmVisible, setClearConfirmVisible] = useState(false);
  const [selectedStickerPathId, setSelectedStickerPathId] = useState<
    string | null
  >(null);

  // Paths in context are normalised (0-1). Denormalise for rendering and
  // re-normalise when DrawingLayer commits new strokes, keeping the coord
  // space independent of whichever step measures the canvas first.
  const denormPaths = useMemo(
    () => denormaliseDrawingPaths(drawingPaths, collageWidth, collageHeight),
    [drawingPaths, collageWidth, collageHeight],
  );

  const stickerPathCount = useMemo(
    () => denormPaths.filter((p) => p.type === "sticker").length,
    [denormPaths],
  );

  const isStickerEditMode =
    drawingTool === "sticker" && selectedStickerPathId !== null;
  const selectedObject = useMemo(
    () => denormPaths.find((path) => path.id === selectedStickerPathId),
    [denormPaths, selectedStickerPathId],
  );
  const handlePathsChange = useCallback(
    (paths: DrawingPath[]) => {
      setDrawingPaths(
        normaliseDrawingPaths(paths, collageWidth, collageHeight),
      );
    },
    [setDrawingPaths, collageWidth, collageHeight],
  );

  const validCovers = useMemo(
    () => selectedCovers.filter((url) => !previewImageStates.get(url)?.failed),
    [selectedCovers, previewImageStates],
  );

  const textLabels = useMemo(
    () => computeTextLabels(collageWidth, collageHeight),
    [computeTextLabels, collageWidth, collageHeight],
  );

  const handleUndo = useCallback(() => {
    const nextPaths = drawingPaths.slice(0, -1);
    if (!nextPaths.some((p) => p.id === selectedStickerPathId)) {
      setSelectedStickerPathId(null);
    }
    setDrawingPaths(nextPaths);
  }, [drawingPaths, setDrawingPaths]);

  const handleClear = useCallback(() => {
    setSelectedStickerPathId(null);
    setDrawingPaths([]);
  }, [setDrawingPaths]);

  const handleDeleteSelectedObject = useCallback(() => {
    if (!selectedStickerPathId) return;
    setDrawingPaths(drawingPaths.filter((p) => p.id !== selectedStickerPathId));
    setSelectedStickerPathId(null);
  }, [drawingPaths, selectedStickerPathId, setDrawingPaths]);

  useEffect(() => {
    if (
      selectedStickerPathId &&
      !denormPaths.some((p) => p.id === selectedStickerPathId)
    ) {
      setSelectedStickerPathId(null);
    }
  }, [denormPaths, selectedStickerPathId]);

  useEffect(() => {
    if (drawingTool !== "sticker" && drawingTool !== "select") {
      setSelectedStickerPathId(null);
      return;
    }
    if (drawingTool === "sticker" && stickerPathCount === 0) {
      setSelectedStickerPathId(null);
    }
  }, [drawingTool, stickerPathCount]);

  const handleSelectSticker = useCallback((sticker: string) => {
    setSelectedSticker(sticker);
    setDrawingTool("sticker");
    setLastAddTool("sticker");
  }, []);

  const handleToolChange = useCallback((tool: DrawingTool) => {
    setDrawingTool(tool);
    if (["brush", "circle", "rectangle", "arrow", "bucket"].includes(tool)) {
      setLastDrawTool(tool);
    } else if (["sticker", "text", "image"].includes(tool)) {
      setLastAddTool(tool);
    }
  }, []);

  const handleFamilyChange = useCallback(
    (family: ToolFamily) => {
      if (family === "select") setDrawingTool("select");
      else if (family === "draw") setDrawingTool(lastDrawTool);
      else setDrawingTool(lastAddTool);
    },
    [lastAddTool, lastDrawTool],
  );

  const handleAddText = useCallback(
    (draft: TextObjectDraft) => {
      const { color, opacity: textOpacity, ...data } = draft;
      const object: DrawingPath = {
        id: `text-${Date.now()}`,
        type: "text",
        color,
        opacity: textOpacity,
        strokeWidth: data.fontSize,
        data: {
          ...data,
          x: collageWidth / 2,
          y: collageHeight / 2,
        },
      };
      handlePathsChange([...denormPaths, object]);
      setSelectedStickerPathId(object.id);
      setDrawingTool("select");
    },
    [collageHeight, collageWidth, denormPaths, handlePathsChange],
  );

  const handleChangeSelectedText = useCallback(
    (changes: Partial<TextObjectDraft>) => {
      if (!selectedStickerPathId) return;
      const { color, opacity: textOpacity, ...dataChanges } = changes;
      handlePathsChange(
        denormPaths.map((path) => {
          if (
            path.id !== selectedStickerPathId ||
            path.type !== "text" ||
            !isTextObjectData(path.data)
          ) {
            return path;
          }
          return {
            ...path,
            color: color ?? path.color,
            opacity: textOpacity ?? path.opacity,
            strokeWidth: dataChanges.fontSize ?? path.strokeWidth,
            data: { ...path.data, ...dataChanges },
          };
        }),
      );
    },
    [denormPaths, handlePathsChange, selectedStickerPathId],
  );

  const handleAddImage = useCallback(
    (source: PortableImageSource, aspectRatio: number) => {
      const width = Math.min(collageWidth, collageHeight) * 0.3;
      const object: DrawingPath = {
        id: `image-${Date.now()}`,
        type: "image",
        color: "#ffffff",
        opacity: 1,
        strokeWidth: width,
        data: {
          x: collageWidth / 2,
          y: collageHeight / 2,
          width,
          aspectRatio,
          source,
          backgroundColor: null,
          backgroundOpacity: 0.6,
          rotation: 0,
        },
      };
      handlePathsChange([...denormPaths, object]);
      setSelectedStickerPathId(object.id);
      setDrawingTool("select");
    },
    [collageHeight, collageWidth, denormPaths, handlePathsChange],
  );

  const handleChangeSelectedImage = useCallback(
    (changes: Partial<ImageObjectData & { opacity: number }>) => {
      if (!selectedStickerPathId) return;
      const { opacity: imageOpacity, ...dataChanges } = changes;
      handlePathsChange(
        denormPaths.map((path) => {
          if (
            path.id !== selectedStickerPathId ||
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
    [denormPaths, handlePathsChange, selectedStickerPathId],
  );

  const toolbarContent = (
    <>
      <View style={s.editorHeader}>
        <View style={s.toolSelector}>
          <FreeDrawToolSelector
            tool={drawingTool}
            lastDrawTool={lastDrawTool}
            lastAddTool={lastAddTool}
            onFamilyChange={handleFamilyChange}
            onToolChange={handleToolChange}
          />
        </View>
        <View style={s.actionRow}>
          <IconButton
            icon="arrow-undo-outline"
            accessibilityLabel="Undo last drawing"
            variant="neutral"
            size="sm"
            onPress={handleUndo}
            disabled={drawingPaths.length === 0}
          />
          <IconButton
            icon="trash-outline"
            accessibilityLabel="Clear all canvas objects"
            variant="destructive"
            size="sm"
            onPress={() => setClearConfirmVisible(true)}
            disabled={drawingPaths.length === 0}
          />
        </View>
      </View>

      {selectedObject ? (
        <FreeDrawSelectionInspector
          object={selectedObject}
          onDone={() => setSelectedStickerPathId(null)}
          onDelete={handleDeleteSelectedObject}
          onTextChange={handleChangeSelectedText}
          onImageChange={handleChangeSelectedImage}
        />
      ) : (
        <FreeDrawPropertyPanel
          tool={drawingTool}
          color={brushColor}
          onColorChange={setBrushColor}
          strokeSize={brushSize}
          onStrokeSizeChange={setBrushSize}
          opacity={opacity}
          onOpacityChange={setOpacity}
          selectedSticker={selectedSticker}
          onSelectSticker={handleSelectSticker}
          onAddText={handleAddText}
          onAddImage={handleAddImage}
        />
      )}

      <ConfirmationDialog
        visible={clearConfirmVisible}
        title="Clear canvas?"
        message={`Remove all ${drawingPaths.length} canvas object${drawingPaths.length === 1 ? "" : "s"}? This cannot be undone.`}
        confirmLabel="Clear All"
        onConfirm={handleClear}
        onCancel={() => setClearConfirmVisible(false)}
      />
    </>
  );

  const canvas = (
    <View style={s.canvasFill}>
      <CollageContainer
        collageWidth={collageWidth}
        collageHeight={collageHeight}
        backgroundType={backgroundType}
        backgroundColors={backgroundColors}
        backgroundImage={backgroundImage}
        gradientDirection={gradientDirection}
      >
        <CollagePreview
          selectedLayout={selectedLayout}
          selectedCovers={validCovers}
          collageWidth={collageWidth}
          collageHeight={collageHeight}
          cachedImages={cachedImages}
          downloadingImages={downloadingImages}
          previewImageStates={previewImageStates}
          onPreviewImageLoad={handlePreviewImageLoad}
          coverSize={coverSize}
          layoutMode={layoutMode}
          scatteredOptions={scatteredOptions}
          shuffleKey={shuffleKey}
          hGap={hGap}
          vGap={vGap}
          gridOffsetX={gridOffsetX}
          gridOffsetY={gridOffsetY}
          borderWidth={borderWidth}
          borderColor={borderColor}
          borderStyle={borderStyle}
          framePreset={framePreset}
          coverBorderRadius={coverBorderRadius}
          coverRotation={coverRotation}
          textLabels={textLabels}
          textModeActive={false}
          iconLayer={
            iconSlot?.enabled ? (
              <IconLayer
                iconSlot={iconSlot}
                canvasWidth={collageWidth}
                canvasHeight={collageHeight}
              />
            ) : undefined
          }
        />
        <DrawingLayer
          drawingEnabled
          drawingTool={drawingTool}
          drawingInputDisabled={
            drawingTool === "text" || drawingTool === "image"
          }
          drawingColor={brushColor}
          drawingBrushSize={brushSize}
          drawingOpacity={opacity}
          drawingPaths={denormPaths}
          onDrawingPathsChange={handlePathsChange}
          selectedSticker={selectedSticker}
          selectedStickerPathId={selectedStickerPathId}
          onSelectedStickerPathIdChange={setSelectedStickerPathId}
          stickerInteractionMode={isStickerEditMode ? "edit" : "add"}
          collageWidth={collageWidth}
          collageHeight={collageHeight}
          svgStickerAssets={SVG_STICKER_ASSETS}
        />
      </CollageContainer>
    </View>
  );

  return (
    <View style={s.root}>
      {isWide ? (
        <View style={s.rowLayout}>
          <View style={[s.previewColumn, { width: previewColWidth }]}>
            {canvas}
          </View>
          <ScrollView
            style={s.panelColumn}
            contentContainerStyle={s.panelContent}
            showsVerticalScrollIndicator={false}
          >
            {toolbarContent}
            <View style={{ height: SPACING.xxl }} />
          </ScrollView>
        </View>
      ) : (
        <>
          <View style={s.previewPanel}>{canvas}</View>
          <ScrollView
            style={s.scroll}
            contentContainerStyle={s.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {toolbarContent}
            <View style={{ height: SPACING.xxl }} />
          </ScrollView>
        </>
      )}
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colours.background,
    },
    // ── Wide layout ──────────────────────────────────────────────────────────
    rowLayout: { flex: 1, flexDirection: "row" },
    previewColumn: {
      alignItems: "center",
      justifyContent: "center",
      borderRightWidth: 1,
      borderRightColor: colours.border,
    },
    panelColumn: { flex: 1, backgroundColor: colours.background },
    panelContent: { padding: SPACING.lg, gap: SPACING.sm },
    editorHeader: {
      flexDirection: "row",
      alignItems: "flex-start",
      flexWrap: "wrap",
      gap: SPACING.sm,
      paddingBottom: SPACING.md,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    toolSelector: {
      flex: 1,
      minWidth: 240,
    },
    // Actions
    actionRow: {
      flexDirection: "row",
      gap: SPACING.sm,
      marginLeft: "auto",
    },
    // ── Canvas ──────────────────────────────────────────────────────────────
    canvasArea: {
      flex: 1,
      padding: SPACING.lg,
    },
    canvasFill: {
      justifyContent: "center",
      alignItems: "center",
    },
    previewPanel: {
      alignItems: "center",
      paddingVertical: SPACING.md,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      backgroundColor: colours.background,
    },
    scroll: { flex: 1, backgroundColor: colours.panelBackground },
    scrollContent: { padding: SPACING.lg, gap: SPACING.sm },
  });

export default Step7FreeDraw;
