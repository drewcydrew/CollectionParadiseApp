import React, { useMemo, useState } from "react";
import { Text, TouchableOpacity, View, ViewStyle } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { runOnJS, useSharedValue } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import MiniPreview from "./MiniPreview";
import {
  TextTileSlot,
  DEFAULT_TITLE_SLOT,
  DEFAULT_SUBTITLE_SLOT,
  slotsToTextLabels,
  IconSlot,
} from "../utils/textTileUtils";
import { TextLabel } from "../hooks/useDrawingState";
import { Layout, LayoutMode, ScatteredOptions } from "./LayoutSelector";
import { CachedImage, PreviewImageState } from "../hooks/useImageCache";
import { FramePreset } from "./CoverGrid";

const HANDLE_MIN_SIZE = 44;
const HANDLE_SIZE = 22;
const TRANSFORM_HANDLE_OFFSET = 26;
const DELETE_OFFSET = 10;
const HANDLE_EDGE_PADDING = 16;
const DEFAULT_HANDLE_COLOUR = "#3498db";

type TextElementId = "title" | "subtitle";
export type EditableElementId = TextElementId | "icon" | null;

const rotateVector = (
  x: number,
  y: number,
  degrees: number,
): { x: number; y: number } => {
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return {
    x: x * cos - y * sin,
    y: x * sin + y * cos,
  };
};

interface EditableTextOverlayProps {
  id: TextElementId;
  slot: TextTileSlot;
  label: TextLabel;
  canvasWidth: number;
  canvasHeight: number;
  selected: boolean;
  handleColour: string;
  onSelect: () => void;
  onDelete: () => void;
  onChange: (changes: Partial<TextTileSlot>) => void;
}

const EditableTextOverlay: React.FC<EditableTextOverlayProps> = ({
  id,
  slot,
  label,
  canvasWidth,
  canvasHeight,
  selected,
  handleColour,
  onSelect,
  onDelete,
  onChange,
}) => {
  const startNormX = useSharedValue(slot.customX ?? label.x / canvasWidth);
  const startNormY = useSharedValue(slot.customY ?? label.y / canvasHeight);
  const startFontSize = useSharedValue(slot.fontSize);
  const startRotation = useSharedValue(slot.rotation ?? 0);
  const startCenterX = useSharedValue(label.x);
  const startCenterY = useSharedValue(label.y);
  const startHandleX = useSharedValue(label.x);
  const startHandleY = useSharedValue(label.y);
  const startRotationOffset = useSharedValue(0);
  const startBaseDistance = useSharedValue(1);

  const minFont = id === "title" ? 24 : 14;
  const maxFont = id === "title" ? 128 : 72;

  const estHalfW = Math.min(
    (label.fontSize * 0.55 * Math.max(label.text.length, 1)) / 2 +
      label.padding,
    canvasWidth * 0.45,
  );
  const estHalfH = Math.max(label.fontSize * 0.7, HANDLE_MIN_SIZE / 2);
  const rectW = Math.max(HANDLE_MIN_SIZE, estHalfW * 2);
  const rectH = Math.max(HANDLE_MIN_SIZE, estHalfH * 2);
  // Square frame: 1.5× the smallest dimension for a comfortable handle distance.
  const squareSize = Math.min(rectW, rectH) * 1.5;
  const squareHalf = squareSize / 2;
  const frameLeft = label.x - squareHalf;
  const frameTop = label.y - squareHalf;
  const rotation = slot.rotation ?? 0;

  // Edge-aware flip: project candidate position in canvas space.
  const getHandleDirection = (): 1 | -1 => {
    const offset = rotateVector(
      0,
      -(squareHalf + TRANSFORM_HANDLE_OFFSET),
      rotation,
    );
    const candidateX = label.x + offset.x;
    const candidateY = label.y + offset.y;
    const inside =
      candidateX >= HANDLE_EDGE_PADDING &&
      candidateX <= canvasWidth - HANDLE_EDGE_PADDING &&
      candidateY >= HANDLE_EDGE_PADDING &&
      candidateY <= canvasHeight - HANDLE_EDGE_PADDING;
    return inside ? 1 : -1;
  };

  const handleDirection = getHandleDirection();
  // Canvas-space handle position (frozen at gesture start for translation tracking).
  const handleCanvasOffset = rotateVector(
    0,
    handleDirection * -(squareHalf + TRANSFORM_HANDLE_OFFSET),
    rotation,
  );
  const handleX = label.x + handleCanvasOffset.x;
  const handleY = label.y + handleCanvasOffset.y;

  const moveGesture = Gesture.Pan()
    .minDistance(1)
    .onStart(() => {
      startNormX.value = slot.customX ?? label.x / canvasWidth;
      startNormY.value = slot.customY ?? label.y / canvasHeight;
      runOnJS(onSelect)();
    })
    .onUpdate((e) => {
      const nextX = startNormX.value + e.translationX / canvasWidth;
      const nextY = startNormY.value + e.translationY / canvasHeight;
      const nx = Math.max(0, Math.min(nextX, 1));
      const ny = Math.max(0, Math.min(nextY, 1));
      runOnJS(onChange)({ customX: nx, customY: ny });
    });

  const transformGesture = Gesture.Pan()
    .minDistance(1)
    .onStart(() => {
      startFontSize.value = slot.fontSize;
      startCenterX.value = label.x;
      startCenterY.value = label.y;
      startHandleX.value = handleX;
      startHandleY.value = handleY;
      // rotationOffset is constant: handle sits straight up (dir=1) or down (dir=-1)
      // from center in local space, so canvas angle = rotation ∓ 90.
      startRotationOffset.value = handleDirection === 1 ? 90 : -90;
      startBaseDistance.value = squareHalf + TRANSFORM_HANDLE_OFFSET;
      runOnJS(onSelect)();
    })
    .onUpdate((e) => {
      const pointerX = startHandleX.value + e.translationX;
      const pointerY = startHandleY.value + e.translationY;
      const pointerAngle =
        (Math.atan2(
          pointerY - startCenterY.value,
          pointerX - startCenterX.value,
        ) *
          180) /
        Math.PI;
      const rawRotation = pointerAngle + startRotationOffset.value;
      const modRotation = rawRotation % 360;
      const nextRotation = modRotation < 0 ? modRotation + 360 : modRotation;

      const pointerDistance = Math.hypot(
        pointerX - startCenterX.value,
        pointerY - startCenterY.value,
      );
      const sizeRatio =
        startBaseDistance.value > 0
          ? pointerDistance / startBaseDistance.value
          : 1;
      const rawFontSize = startFontSize.value * sizeRatio;
      const nextFontSize = Math.max(minFont, Math.min(rawFontSize, maxFont));

      runOnJS(onChange)({
        fontSize: Math.round(nextFontSize),
        rotation: nextRotation,
      });
    });

  return (
    <GestureDetector gesture={moveGesture}>
      <View
        style={{
          position: "absolute",
          left: frameLeft,
          top: frameTop,
          width: squareSize,
          height: squareSize,
          borderRadius: 6,
          borderWidth: selected ? 1.5 : 1,
          borderStyle: "dashed",
          borderColor: selected ? handleColour : `${handleColour}66`,
          backgroundColor: selected ? `${handleColour}22` : "transparent",
          transform: [{ rotate: `${rotation}deg` }],
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        {selected ? (
          <>
            <View
              style={{
                width: 16,
                height: 16,
                borderRadius: 8,
                backgroundColor: `${handleColour}55`,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name="move-outline" size={11} color={handleColour} />
            </View>

            <GestureDetector gesture={transformGesture}>
              <View
                style={{
                  position: "absolute",
                  left: squareHalf - HANDLE_SIZE / 2,
                  top:
                    handleDirection === 1
                      ? -(TRANSFORM_HANDLE_OFFSET + HANDLE_SIZE / 2)
                      : squareSize + TRANSFORM_HANDLE_OFFSET - HANDLE_SIZE / 2,
                  width: HANDLE_SIZE,
                  height: HANDLE_SIZE,
                  borderRadius: HANDLE_SIZE / 2,
                  borderWidth: 1.5,
                  borderColor: handleColour,
                  backgroundColor: "#fff",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text
                  style={{
                    fontSize: 9,
                    color: handleColour,
                    fontWeight: "700",
                  }}
                >
                  T
                </Text>
              </View>
            </GestureDetector>

            <TouchableOpacity
              onPress={onDelete}
              style={{
                position: "absolute",
                right: -DELETE_OFFSET - HANDLE_SIZE / 2,
                top: -DELETE_OFFSET - HANDLE_SIZE / 2,
                width: HANDLE_SIZE,
                height: HANDLE_SIZE,
                borderRadius: HANDLE_SIZE / 2,
                borderWidth: 1.5,
                borderColor: "#dc2626",
                backgroundColor: "#fff",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name="close" size={12} color="#dc2626" />
            </TouchableOpacity>
          </>
        ) : null}
      </View>
    </GestureDetector>
  );
};

interface EditableIconOverlayProps {
  slot: IconSlot;
  canvasWidth: number;
  canvasHeight: number;
  selected: boolean;
  handleColour: string;
  onSelect: () => void;
  onDelete: () => void;
  onChange: (changes: Partial<IconSlot>) => void;
}

const EditableIconOverlay: React.FC<EditableIconOverlayProps> = ({
  slot,
  canvasWidth,
  canvasHeight,
  selected,
  handleColour,
  onSelect,
  onDelete,
  onChange,
}) => {
  const startNormX = useSharedValue(slot.customX);
  const startNormY = useSharedValue(slot.customY);
  const startSize = useSharedValue(slot.size);
  const startRotation = useSharedValue(slot.rotation ?? 0);
  const startCenterX = useSharedValue(slot.customX * canvasWidth);
  const startCenterY = useSharedValue(slot.customY * canvasHeight);
  const startHandleX = useSharedValue(slot.customX * canvasWidth);
  const startHandleY = useSharedValue(slot.customY * canvasHeight);
  const startRotationOffset = useSharedValue(0);
  const startBaseDistance = useSharedValue(1);

  const w = slot.size;
  const h = slot.size / Math.max(slot.aspectRatio || 1, 0.01);
  const rectW = Math.max(HANDLE_MIN_SIZE, w);
  const rectH = Math.max(HANDLE_MIN_SIZE, h);
  // Square frame: 1.5× the smallest dimension for a comfortable handle distance.
  const squareSize = Math.min(rectW, rectH) * 1.5;
  const squareHalf = squareSize / 2;
  const cx = slot.customX * canvasWidth;
  const cy = slot.customY * canvasHeight;
  const frameLeft = cx - squareHalf;
  const frameTop = cy - squareHalf;
  const rotation = slot.rotation ?? 0;

  const getHandleDirection = (): 1 | -1 => {
    const offset = rotateVector(
      0,
      -(squareHalf + TRANSFORM_HANDLE_OFFSET),
      rotation,
    );
    const candidateX = cx + offset.x;
    const candidateY = cy + offset.y;
    const inside =
      candidateX >= HANDLE_EDGE_PADDING &&
      candidateX <= canvasWidth - HANDLE_EDGE_PADDING &&
      candidateY >= HANDLE_EDGE_PADDING &&
      candidateY <= canvasHeight - HANDLE_EDGE_PADDING;
    return inside ? 1 : -1;
  };

  const handleDirection = getHandleDirection();
  const handleCanvasOffset = rotateVector(
    0,
    handleDirection * -(squareHalf + TRANSFORM_HANDLE_OFFSET),
    rotation,
  );
  const handleX = cx + handleCanvasOffset.x;
  const handleY = cy + handleCanvasOffset.y;

  const moveGesture = Gesture.Pan()
    .minDistance(1)
    .onStart(() => {
      startNormX.value = slot.customX;
      startNormY.value = slot.customY;
      runOnJS(onSelect)();
    })
    .onUpdate((e) => {
      const nextX = startNormX.value + e.translationX / canvasWidth;
      const nextY = startNormY.value + e.translationY / canvasHeight;
      const nx = Math.max(0, Math.min(nextX, 1));
      const ny = Math.max(0, Math.min(nextY, 1));
      runOnJS(onChange)({ customX: nx, customY: ny });
    });

  const transformGesture = Gesture.Pan()
    .minDistance(1)
    .onStart(() => {
      startSize.value = slot.size;
      startCenterX.value = slot.customX * canvasWidth;
      startCenterY.value = slot.customY * canvasHeight;
      startHandleX.value = handleX;
      startHandleY.value = handleY;
      startRotationOffset.value = handleDirection === 1 ? 90 : -90;
      startBaseDistance.value = squareHalf + TRANSFORM_HANDLE_OFFSET;
      runOnJS(onSelect)();
    })
    .onUpdate((e) => {
      const pointerX = startHandleX.value + e.translationX;
      const pointerY = startHandleY.value + e.translationY;
      const pointerAngle =
        (Math.atan2(
          pointerY - startCenterY.value,
          pointerX - startCenterX.value,
        ) *
          180) /
        Math.PI;
      const rawRotation = pointerAngle + startRotationOffset.value;
      const modRotation = rawRotation % 360;
      const nextRotation = modRotation < 0 ? modRotation + 360 : modRotation;

      const pointerDistance = Math.hypot(
        pointerX - startCenterX.value,
        pointerY - startCenterY.value,
      );
      const ratio =
        startBaseDistance.value > 0
          ? pointerDistance / startBaseDistance.value
          : 1;
      const nextSize = Math.max(60, Math.min(startSize.value * ratio, 400));
      runOnJS(onChange)({ size: Math.round(nextSize), rotation: nextRotation });
    });

  return (
    <GestureDetector gesture={moveGesture}>
      <View
        style={{
          position: "absolute",
          left: frameLeft,
          top: frameTop,
          width: squareSize,
          height: squareSize,
          borderRadius: squareHalf * 0.12,
          borderWidth: selected ? 1.5 : 1,
          borderStyle: "dashed",
          borderColor: selected ? handleColour : `${handleColour}66`,
          backgroundColor: selected ? `${handleColour}22` : "transparent",
          transform: [{ rotate: `${rotation}deg` }],
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        {selected ? (
          <>
            <GestureDetector gesture={transformGesture}>
              <View
                style={{
                  position: "absolute",
                  left: squareHalf - HANDLE_SIZE / 2,
                  top:
                    handleDirection === 1
                      ? -(TRANSFORM_HANDLE_OFFSET + HANDLE_SIZE / 2)
                      : squareSize + TRANSFORM_HANDLE_OFFSET - HANDLE_SIZE / 2,
                  width: HANDLE_SIZE,
                  height: HANDLE_SIZE,
                  borderRadius: HANDLE_SIZE / 2,
                  borderWidth: 1.5,
                  borderColor: handleColour,
                  backgroundColor: "#fff",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text
                  style={{
                    fontSize: 9,
                    color: handleColour,
                    fontWeight: "700",
                  }}
                >
                  T
                </Text>
              </View>
            </GestureDetector>

            <TouchableOpacity
              onPress={onDelete}
              style={{
                position: "absolute",
                right: -DELETE_OFFSET - HANDLE_SIZE / 2,
                top: -DELETE_OFFSET - HANDLE_SIZE / 2,
                width: HANDLE_SIZE,
                height: HANDLE_SIZE,
                borderRadius: HANDLE_SIZE / 2,
                borderWidth: 1.5,
                borderColor: "#dc2626",
                backgroundColor: "#fff",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name="close" size={12} color="#dc2626" />
            </TouchableOpacity>
          </>
        ) : null}
      </View>
    </GestureDetector>
  );
};

export interface DraggableTextPreviewProps {
  // Dimensions
  containerWidth: number;
  /** The actual aspect ratio of the collage (width / height) */
  aspectRatio: number;
  // Collage data
  selectedCovers: string[];
  selectedLayout: Layout;
  layoutMode: LayoutMode;
  coverSize: number;
  scatteredOptions?: ScatteredOptions;
  shuffleKey?: number;
  hGap?: number;
  vGap?: number;
  gridOffsetX?: number;
  gridOffsetY?: number;
  // Background
  backgroundColors: string[];
  backgroundType: "gradient" | "image";
  gradientDirection: "horizontal" | "vertical" | "diagonal" | "radial";
  backgroundImage: string | null;
  // Borders
  borderWidth?: number;
  borderColor?: string;
  borderStyle?: "solid" | "dashed" | "dotted";
  framePreset?: FramePreset;
  /** Global rotation degrees for all grid-mode covers. */
  coverRotation?: number;
  coverBorderRadius?: number;
  // Image state
  cachedImages: Map<string, CachedImage>;
  downloadingImages: Set<string>;
  previewImageStates: Map<string, PreviewImageState>;
  onPreviewImageLoad?: (
    url: string,
    success: boolean,
    dimensions?: { width: number; height: number },
  ) => void;
  // Text slots
  titleSlot?: TextTileSlot;
  subtitleSlot?: TextTileSlot;
  /** Called with normalised (0–1) co-ordinates when title is dragged */
  onTitlePositionChange?: (normX: number, normY: number) => void;
  /** Called with normalised (0–1) co-ordinates when subtitle is dragged */
  onSubtitlePositionChange?: (normX: number, normY: number) => void;
  /** Generic title slot updates (position, size, rotation, etc.). */
  onTitleSlotChange?: (changes: Partial<TextTileSlot>) => void;
  /** Generic subtitle slot updates (position, size, rotation, etc.). */
  onSubtitleSlotChange?: (changes: Partial<TextTileSlot>) => void;
  // Icon slot
  iconSlot?: IconSlot;
  /** Called with normalised (0–1) co-ordinates when icon is dragged */
  onIconPositionChange?: (normX: number, normY: number) => void;
  /** Generic icon slot updates (position, size, rotation, etc.). */
  onIconSlotChange?: (changes: Partial<IconSlot>) => void;
  selectedElementId?: EditableElementId;
  onSelectedElementIdChange?: (id: EditableElementId) => void;
  /** Accent colour used for the drag handle border / icon */
  handleColour?: string;
  style?: ViewStyle;
}

// ─────────────────────────────────────────────────────────────────────────────
// DraggableTextPreview
// ─────────────────────────────────────────────────────────────────────────────

const DraggableTextPreview: React.FC<DraggableTextPreviewProps> = ({
  containerWidth,
  aspectRatio,
  selectedCovers,
  selectedLayout,
  layoutMode,
  coverSize,
  scatteredOptions,
  shuffleKey,
  hGap = 0,
  vGap = 0,
  gridOffsetX = 0,
  gridOffsetY = 0,
  backgroundColors,
  backgroundType,
  gradientDirection,
  backgroundImage,
  borderWidth,
  borderColor,
  borderStyle,
  framePreset,
  coverRotation = 0,
  coverBorderRadius,
  cachedImages,
  downloadingImages,
  previewImageStates,
  onPreviewImageLoad,
  titleSlot,
  subtitleSlot,
  onTitlePositionChange,
  onSubtitlePositionChange,
  onTitleSlotChange,
  onSubtitleSlotChange,
  iconSlot,
  onIconPositionChange,
  onIconSlotChange,
  selectedElementId,
  onSelectedElementIdChange,
  handleColour = DEFAULT_HANDLE_COLOUR,
  style,
}) => {
  const [internalSelectedId, setInternalSelectedId] =
    useState<EditableElementId>(null);

  const activeSelection =
    selectedElementId !== undefined ? selectedElementId : internalSelectedId;
  const setActiveSelection = (id: EditableElementId) => {
    if (onSelectedElementIdChange) {
      onSelectedElementIdChange(id);
      return;
    }
    setInternalSelectedId(id);
  };

  const collageWidth = containerWidth;
  const collageHeight = containerWidth / Math.max(aspectRatio, 0.01);

  const resolvedTitle = titleSlot ?? DEFAULT_TITLE_SLOT;
  const resolvedSubtitle = subtitleSlot ?? DEFAULT_SUBTITLE_SLOT;

  // Derive pixel centres of each label — same logic as MiniPreview / slotsToTextLabels
  const textLabels = useMemo(
    () =>
      slotsToTextLabels(
        resolvedTitle,
        resolvedSubtitle,
        collageWidth,
        collageHeight,
      ),
    [resolvedTitle, resolvedSubtitle, collageWidth, collageHeight],
  );

  const titleLabel = textLabels.find((l) => l.id === "title_slot");
  const subtitleLabel = textLabels.find((l) => l.id === "subtitle_slot");

  const commitTitle = (changes: Partial<TextTileSlot>) => {
    if (changes.customX !== undefined || changes.customY !== undefined) {
      onTitlePositionChange?.(
        changes.customX ?? titleSlot?.customX ?? 0.5,
        changes.customY ?? titleSlot?.customY ?? 0.5,
      );
    }
    onTitleSlotChange?.(changes);
  };

  const commitSubtitle = (changes: Partial<TextTileSlot>) => {
    if (changes.customX !== undefined || changes.customY !== undefined) {
      onSubtitlePositionChange?.(
        changes.customX ?? subtitleSlot?.customX ?? 0.5,
        changes.customY ?? subtitleSlot?.customY ?? 0.5,
      );
    }
    onSubtitleSlotChange?.(changes);
  };

  const commitIcon = (changes: Partial<IconSlot>) => {
    if (changes.customX !== undefined || changes.customY !== undefined) {
      onIconPositionChange?.(
        changes.customX ?? iconSlot?.customX ?? 0.5,
        changes.customY ?? iconSlot?.customY ?? 0.5,
      );
    }
    onIconSlotChange?.(changes);
  };

  return (
    <View
      style={[
        {
          width: collageWidth,
          height: collageHeight,
          overflow: "hidden",
          borderRadius: 8,
        },
        style,
      ]}
    >
      <TouchableOpacity
        activeOpacity={1}
        onPress={() => setActiveSelection(null)}
        style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }}
      />

      {/* Layer 1: static collage */}
      <MiniPreview
        containerWidth={collageWidth}
        aspectRatio={aspectRatio}
        selectedCovers={selectedCovers}
        selectedLayout={selectedLayout}
        layoutMode={layoutMode}
        coverSize={coverSize}
        scatteredOptions={scatteredOptions}
        shuffleKey={shuffleKey}
        hGap={hGap}
        vGap={vGap}
        gridOffsetX={gridOffsetX}
        gridOffsetY={gridOffsetY}
        backgroundColors={backgroundColors}
        backgroundType={backgroundType}
        gradientDirection={gradientDirection}
        backgroundImage={backgroundImage}
        borderWidth={borderWidth}
        borderColor={borderColor}
        borderStyle={borderStyle}
        framePreset={framePreset}
        coverRotation={coverRotation}
        coverBorderRadius={coverBorderRadius}
        cachedImages={cachedImages}
        downloadingImages={downloadingImages}
        previewImageStates={previewImageStates}
        onPreviewImageLoad={onPreviewImageLoad}
        titleSlot={resolvedTitle}
        subtitleSlot={resolvedSubtitle}
        iconSlot={iconSlot}
        style={{ position: "absolute", top: 0, left: 0 }}
      />

      {/* Layer 2: editable overlays */}
      {titleLabel && titleSlot?.enabled && titleSlot.text.trim() ? (
        <EditableTextOverlay
          id="title"
          slot={resolvedTitle}
          label={titleLabel}
          canvasWidth={collageWidth}
          canvasHeight={collageHeight}
          selected={activeSelection === "title"}
          handleColour={handleColour}
          onSelect={() => setActiveSelection("title")}
          onDelete={() => {
            onTitleSlotChange?.({ enabled: false });
            setActiveSelection(null);
          }}
          onChange={commitTitle}
        />
      ) : null}

      {subtitleLabel && subtitleSlot?.enabled && subtitleSlot.text.trim() ? (
        <EditableTextOverlay
          id="subtitle"
          slot={resolvedSubtitle}
          label={subtitleLabel}
          canvasWidth={collageWidth}
          canvasHeight={collageHeight}
          selected={activeSelection === "subtitle"}
          handleColour={handleColour}
          onSelect={() => setActiveSelection("subtitle")}
          onDelete={() => {
            onSubtitleSlotChange?.({ enabled: false });
            setActiveSelection(null);
          }}
          onChange={commitSubtitle}
        />
      ) : null}

      {iconSlot?.enabled ? (
        <EditableIconOverlay
          slot={iconSlot}
          canvasWidth={collageWidth}
          canvasHeight={collageHeight}
          selected={activeSelection === "icon"}
          handleColour={handleColour}
          onSelect={() => setActiveSelection("icon")}
          onDelete={() => {
            onIconSlotChange?.({ enabled: false });
            setActiveSelection(null);
          }}
          onChange={commitIcon}
        />
      ) : null}
    </View>
  );
};

export default DraggableTextPreview;
