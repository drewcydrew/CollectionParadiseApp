import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  StyleSheet,
  View,
  Platform,
  Text,
  Image,
  TouchableOpacity,
} from "react-native";
import Animated, {
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import {
  Svg,
  Path,
  Circle,
  Rect,
  Defs,
  Marker,
  Polygon,
  SvgXml,
} from "react-native-svg";
import {
  DrawingPath,
  ImageObjectData,
  StickerObjectData,
  TextObjectData,
  isImageObjectData,
  isStickerObjectData,
  isTextObjectData,
} from "../utils/canvasObjectTypes";
import { BUILTIN_ICON_ASSET_MAP } from "../utils/iconAssets";

export type { DrawingPath } from "../utils/canvasObjectTypes";

type StickerInteractionMode = "add" | "edit";

type StickerEditAction = "move" | "transform";

type StickerData = StickerObjectData;

interface StickerRenderMeta {
  pathId: string;
  pathType: "sticker" | "text" | "image";
  data: DrawingPath["data"];
  size: number;
  x: number;
  y: number;
  cx: number;
  cy: number;
  rotation: number;
}

interface StickerEditSession {
  pathId: string;
  pathType: "sticker" | "text" | "image";
  action: StickerEditAction;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
  originSize: number;
  centerX: number;
  centerY: number;
  originRotation: number;
  rotationOffset: number;
  handleDirection: 1 | -1;
}

// ── Geometry constants ────────────────────────────────────────────────────────

const HANDLE_RADIUS = 10;
const TRANSFORM_HANDLE_OFFSET = 26;
const STICKER_HIT_PADDING = 6;
const HANDLE_EDGE_PADDING = 18;
const DELETE_HANDLE_INSET = 16; // inset from corner, keeps button inside sticker bounds

/** Fraction of its own size a sticker may hang past the canvas edge — mirrors COVER_BLEED_FRAC in CoverGrid. */
const STICKER_BLEED_FRAC = 0.5;

// ── Worklets — run on the UI thread so a live drag never touches React ───────

function rotateVectorW(
  x: number,
  y: number,
  degrees: number,
): { x: number; y: number } {
  "worklet";
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

/** Flips the transform handle to the opposite side when it would sit off-canvas. */
function handleDirectionW(
  cx: number,
  cy: number,
  size: number,
  rotation: number,
  canvasW: number,
  canvasH: number,
): number {
  "worklet";
  const offset = rotateVectorW(
    0,
    -(size / 2 + TRANSFORM_HANDLE_OFFSET),
    rotation,
  );
  const hx = cx + offset.x;
  const hy = cy + offset.y;
  const inside =
    hx >= HANDLE_EDGE_PADDING &&
    hx <= canvasW - HANDLE_EDGE_PADDING &&
    hy >= HANDLE_EDGE_PADDING &&
    hy <= canvasH - HANDLE_EDGE_PADDING;
  return inside ? 1 : -1;
}

function transformHandlePointW(
  cx: number,
  cy: number,
  size: number,
  rotation: number,
  direction: number,
): { x: number; y: number } {
  "worklet";
  const offset = rotateVectorW(
    0,
    direction * -(size / 2 + TRANSFORM_HANDLE_OFFSET),
    rotation,
  );
  return { x: cx + offset.x, y: cy + offset.y };
}

// ── Sticker rendering ─────────────────────────────────────────────────────────
//
// Stickers render as absolutely-positioned Views on every platform. The web
// build previously used <foreignObject> inside <Svg>, which WebKit fails to
// invalidate correctly during a drag — the cause of the ghost-trail artefacts.

const StickerContent: React.FC<{
  data: StickerData;
  size: number;
  svgStickerAssets: Record<string, string>;
}> = ({ data, size, svgStickerAssets }) => {
  if ("emoji" in data) {
    return (
      <Text style={[styles.stickerText, { fontSize: size * 0.7 }]}>
        {data.emoji}
      </Text>
    );
  }
  const xml = svgStickerAssets[data.svgKey];
  if (!xml) return null;
  return <SvgXml xml={xml} width={size} height={size} />;
};

const withOpacity = (color: string | null, opacity: number) => {
  if (!color) return "transparent";
  const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(color);
  if (!match) return color;
  return `rgba(${parseInt(match[1], 16)},${parseInt(match[2], 16)},${parseInt(match[3], 16)},${opacity})`;
};

const StaticTextObject: React.FC<{
  path: DrawingPath;
  data: TextObjectData;
}> = React.memo(({ path, data }) => {
  const width =
    data.fontSize * 0.55 * Math.max(data.text.length, 1) + data.padding * 2;
  const height = data.fontSize * 1.3 + data.padding * 2;
  return (
    <View
      style={{
        position: "absolute",
        left: data.x - width / 2,
        top: data.y - height / 2,
        width,
        minHeight: height,
        alignItems: "center",
        justifyContent: "center",
        padding: data.padding,
        borderRadius: data.borderRadius,
        backgroundColor: withOpacity(
          data.backgroundColor,
          data.backgroundOpacity,
        ),
        opacity: path.opacity,
        transform: [{ rotate: `${data.rotation ?? 0}deg` }],
        pointerEvents: "none",
      }}
    >
      <Text
        numberOfLines={1}
        style={{
          color: path.color,
          fontSize: data.fontSize,
          fontWeight: data.fontWeight === "bold" ? "bold" : "normal",
          fontStyle: data.fontWeight === "italic" ? "italic" : "normal",
          includeFontPadding: false,
        }}
      >
        {data.text}
      </Text>
    </View>
  );
});
StaticTextObject.displayName = "StaticTextObject";

const AnimatedTextObject: React.FC<{
  path: DrawingPath;
  data: TextObjectData;
  cx: SharedValue<number>;
  cy: SharedValue<number>;
  size: SharedValue<number>;
  rotation: SharedValue<number>;
}> = ({ path, data, cx, cy, size, rotation }) => {
  const width =
    data.fontSize * 0.55 * Math.max(data.text.length, 1) + data.padding * 2;
  const height = data.fontSize * 1.3 + data.padding * 2;
  const baseSize = Math.max(width, height, 24);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: cx.value - width / 2 },
      { translateY: cy.value - height / 2 },
      { rotate: `${rotation.value}deg` },
      { scale: size.value / baseSize },
    ],
  }));

  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          left: 0,
          top: 0,
          width,
          minHeight: height,
          alignItems: "center",
          justifyContent: "center",
          padding: data.padding,
          borderRadius: data.borderRadius,
          backgroundColor: withOpacity(
            data.backgroundColor,
            data.backgroundOpacity,
          ),
          opacity: path.opacity,
          pointerEvents: "none",
        },
        animatedStyle,
      ]}
    >
      <Text
        numberOfLines={1}
        style={{
          color: path.color,
          fontSize: data.fontSize,
          fontWeight: data.fontWeight === "bold" ? "bold" : "normal",
          fontStyle: data.fontWeight === "italic" ? "italic" : "normal",
          includeFontPadding: false,
        }}
      >
        {data.text}
      </Text>
    </Animated.View>
  );
};

const StaticImageObject: React.FC<{
  path: DrawingPath;
  data: ImageObjectData;
  svgStickerAssets: Record<string, string>;
}> = React.memo(({ path, data, svgStickerAssets }) => {
  const width = data.width;
  const height = width / Math.max(data.aspectRatio, 0.01);
  const content =
    data.source.kind === "builtin" ? (
      <Image
        source={
          BUILTIN_ICON_ASSET_MAP[data.source.key] ??
          BUILTIN_ICON_ASSET_MAP.icon1
        }
        style={{ width, height }}
        resizeMode="contain"
      />
    ) : (
      <SvgXml
        xml={svgStickerAssets[data.source.key] ?? ""}
        width={width}
        height={height}
      />
    );

  return (
    <View
      style={{
        position: "absolute",
        left: data.x - width / 2,
        top: data.y - height / 2,
        width,
        height,
        backgroundColor: withOpacity(
          data.backgroundColor,
          data.backgroundOpacity,
        ),
        opacity: path.opacity,
        transform: [{ rotate: `${data.rotation ?? 0}deg` }],
        pointerEvents: "none",
      }}
    >
      {content}
    </View>
  );
});
StaticImageObject.displayName = "StaticImageObject";

const AnimatedImageObject: React.FC<{
  path: DrawingPath;
  data: ImageObjectData;
  svgStickerAssets: Record<string, string>;
  cx: SharedValue<number>;
  cy: SharedValue<number>;
  size: SharedValue<number>;
  rotation: SharedValue<number>;
}> = ({ path, data, svgStickerAssets, cx, cy, size, rotation }) => {
  const width = data.width;
  const height = width / Math.max(data.aspectRatio, 0.01);
  const baseSize = Math.max(width, height, 24);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: cx.value - width / 2 },
      { translateY: cy.value - height / 2 },
      { rotate: `${rotation.value}deg` },
      { scale: size.value / baseSize },
    ],
  }));
  const content =
    data.source.kind === "builtin" ? (
      <Image
        source={
          BUILTIN_ICON_ASSET_MAP[data.source.key] ??
          BUILTIN_ICON_ASSET_MAP.icon1
        }
        style={{ width, height }}
        resizeMode="contain"
      />
    ) : (
      <SvgXml
        xml={svgStickerAssets[data.source.key] ?? ""}
        width={width}
        height={height}
      />
    );

  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          left: 0,
          top: 0,
          width,
          height,
          backgroundColor: withOpacity(
            data.backgroundColor,
            data.backgroundOpacity,
          ),
          opacity: path.opacity,
          pointerEvents: "none",
        },
        animatedStyle,
      ]}
    >
      {content}
    </Animated.View>
  );
};

/** A committed sticker. Memoised so one sticker moving never re-renders the rest. */
const StaticSticker = React.memo<{
  path: DrawingPath;
  svgStickerAssets: Record<string, string>;
}>(({ path, svgStickerAssets }) => {
  const data = path.data as StickerData;
  const size = path.strokeWidth;
  return (
    <View
      style={[
        styles.stickerPath,
        {
          left: data.x,
          top: data.y,
          width: size,
          height: size,
          transform: [{ rotate: `${data.rotation ?? 0}deg` }],
          pointerEvents: "none",
        },
      ]}
    >
      <StickerContent
        data={data}
        size={size}
        svgStickerAssets={svgStickerAssets}
      />
    </View>
  );
});
StaticSticker.displayName = "StaticSticker";

/**
 * The sticker currently being edited. Driven entirely by shared values and
 * composited transforms, so dragging and resizing produce zero React renders.
 */
const AnimatedSticker: React.FC<{
  path: DrawingPath;
  svgStickerAssets: Record<string, string>;
  cx: SharedValue<number>;
  cy: SharedValue<number>;
  size: SharedValue<number>;
  rotation: SharedValue<number>;
}> = ({ path, svgStickerAssets, cx, cy, size, rotation }) => {
  const data = path.data as StickerData;
  const baseSize = Math.max(1, path.strokeWidth);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: cx.value - baseSize / 2 },
      { translateY: cy.value - baseSize / 2 },
      { rotate: `${rotation.value}deg` },
      { scale: size.value / baseSize },
    ],
  }));

  return (
    <Animated.View
      style={[
        styles.stickerPath,
        {
          left: 0,
          top: 0,
          width: baseSize,
          height: baseSize,
          pointerEvents: "none",
        },
        animatedStyle,
      ]}
    >
      <StickerContent
        data={data}
        size={baseSize}
        svgStickerAssets={svgStickerAssets}
      />
    </Animated.View>
  );
};

/** Selection chrome for the sticker being edited — also transform-only. */
const StickerSelectionOverlay: React.FC<{
  baseSize: number;
  cx: SharedValue<number>;
  cy: SharedValue<number>;
  size: SharedValue<number>;
  rotation: SharedValue<number>;
  handleDir: SharedValue<number>;
  dragging: SharedValue<number>;
  canvasWidth: number;
  canvasHeight: number;
  onDelete: () => void;
}> = ({
  baseSize,
  cx,
  cy,
  size,
  rotation,
  handleDir,
  dragging,
  canvasWidth,
  canvasHeight,
  onDelete,
}) => {
  const base = Math.max(1, baseSize);

  const outlineStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: cx.value - base / 2 },
      { translateY: cy.value - base / 2 },
      { rotate: `${rotation.value}deg` },
      { scale: size.value / base },
    ],
  }));

  const dotStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: cx.value - 5 }, { translateY: cy.value - 5 }],
  }));

  const transformHandleStyle = useAnimatedStyle(() => {
    const dir = dragging.value
      ? handleDir.value
      : handleDirectionW(
          cx.value,
          cy.value,
          size.value,
          rotation.value,
          canvasWidth,
          canvasHeight,
        );
    const p = transformHandlePointW(
      cx.value,
      cy.value,
      size.value,
      rotation.value,
      dir,
    );
    return {
      transform: [
        { translateX: p.x - HANDLE_RADIUS },
        { translateY: p.y - HANDLE_RADIUS },
      ],
    };
  });

  const guideStyle = useAnimatedStyle(() => {
    const dir = dragging.value
      ? handleDir.value
      : handleDirectionW(
          cx.value,
          cy.value,
          size.value,
          rotation.value,
          canvasWidth,
          canvasHeight,
        );
    const p = transformHandlePointW(
      cx.value,
      cy.value,
      size.value,
      rotation.value,
      dir,
    );
    const anchor = rotateVectorW(0, -size.value / 2, rotation.value);
    const ax = cx.value + anchor.x;
    const ay = cy.value + anchor.y;
    const dx = p.x - ax;
    const dy = p.y - ay;
    const length = Math.max(0, Math.hypot(dx, dy) - HANDLE_RADIUS);
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    return {
      width: length,
      transform: [
        { translateX: ax + dx / 2 - length / 2 },
        { translateY: ay + dy / 2 - 1 },
        { rotate: `${angle}deg` },
      ],
    };
  });

  const deleteStyle = useAnimatedStyle(() => {
    const inset = size.value / 2 - DELETE_HANDLE_INSET;
    const offset = rotateVectorW(inset, -inset, rotation.value);
    return {
      transform: [
        { translateX: cx.value + offset.x - 24 },
        { translateY: cy.value + offset.y - 24 },
      ],
    };
  });

  return (
    <>
      <View style={[styles.selectionOverlay, { pointerEvents: "none" }]}>
        <Animated.View
          style={[
            styles.selectionOutline,
            { left: 0, top: 0, width: base, height: base },
            outlineStyle,
          ]}
        />
        <Animated.View
          style={[styles.rotateGuide, { left: 0, top: 0 }, guideStyle]}
        />
        <Animated.View
          style={[styles.positionHandle, { left: 0, top: 0 }, dotStyle]}
        >
          <View style={styles.positionHandleDot} />
        </Animated.View>
        <Animated.View
          style={[
            styles.transformHandle,
            {
              left: 0,
              top: 0,
              width: HANDLE_RADIUS * 2,
              height: HANDLE_RADIUS * 2,
              borderRadius: HANDLE_RADIUS,
            },
            transformHandleStyle,
          ]}
        >
          <Text style={styles.transformHandleText}>T</Text>
        </Animated.View>
      </View>
      <Animated.View
        style={[styles.deleteHandleWrapper, { left: 0, top: 0 }, deleteStyle]}
        onTouchStart={(e) => e.stopPropagation()}
      >
        <TouchableOpacity
          style={styles.deleteHandle}
          onPress={onDelete}
          {...(Platform.OS === "web" && {
            onMouseDown: (e: any) => e.stopPropagation(),
          })}
        >
          <Text style={styles.deleteHandleText}>✕</Text>
        </TouchableOpacity>
      </Animated.View>
    </>
  );
};

interface DrawingLayerProps {
  collageWidth: number;
  collageHeight: number;
  drawingEnabled?: boolean;
  drawingTool?:
    | "select"
    | "brush"
    | "circle"
    | "rectangle"
    | "arrow"
    | "bucket"
    | "sticker"
    | "text"
    | "image";
  drawingBrushSize?: number;
  drawingColor?: string;
  drawingOpacity?: number;
  drawingPaths?: DrawingPath[];
  onDrawingPathsChange?: (paths: DrawingPath[]) => void;
  selectedSticker?: string;
  getCoordinatesFromEvent?: (event: any) => { x: number; y: number };
  drawingInputDisabled?: boolean; // Whether drawing input is disabled
  svgStickerAssets?: Record<string, string>; // SVG XML strings keyed by sticker key
  selectedStickerPathId?: string | null;
  onSelectedStickerPathIdChange?: (id: string | null) => void;
  stickerInteractionMode?: StickerInteractionMode;
  stickerMinSize?: number;
  stickerMaxSize?: number;
}

const DrawingLayer: React.FC<DrawingLayerProps> = ({
  collageWidth,
  collageHeight,
  drawingEnabled = false,
  drawingTool = "brush",
  drawingBrushSize = 5,
  drawingColor = "#000000",
  drawingOpacity = 1,
  drawingPaths = [],
  onDrawingPathsChange,
  selectedSticker = "😊",
  getCoordinatesFromEvent,
  drawingInputDisabled = false,
  svgStickerAssets = {},
  selectedStickerPathId = null,
  onSelectedStickerPathIdChange,
  stickerInteractionMode = "add",
  stickerMinSize = 12,
  stickerMaxSize,
}) => {
  // Internal drawing state
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentPath, setCurrentPath] = useState<string>("");
  const [startPoint, setStartPoint] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [currentPoint, setCurrentPoint] = useState<{
    x: number;
    y: number;
  } | null>(null);

  // Mouse state for web
  const mouseDownRef = useRef(false);
  const lastPositionRef = useRef<{ x: number; y: number } | null>(null);
  // Held in a ref, not state — a drag must not schedule React renders.
  const editSessionRef = useRef<StickerEditSession | null>(null);

  // Live geometry of the sticker being edited, read by the UI thread.
  const liveCx = useSharedValue(0);
  const liveCy = useSharedValue(0);
  const liveSize = useSharedValue(32);
  const liveRotation = useSharedValue(0);
  const liveHandleDir = useSharedValue(1);
  const liveDragging = useSharedValue(0);

  const isStickerEditMode =
    drawingTool === "sticker" && stickerInteractionMode === "edit";
  const isObjectEditMode = drawingTool === "select" || isStickerEditMode;

  useEffect(() => {
    if (!isObjectEditMode) {
      editSessionRef.current = null;
      liveDragging.value = 0;
    }
  }, [isObjectEditMode, liveDragging]);

  const isStickerData = (data: DrawingPath["data"]): data is StickerData => {
    return isStickerObjectData(data);
  };

  const normaliseDegrees = (value: number): number => {
    const normalized = value % 360;
    return normalized < 0 ? normalized + 360 : normalized;
  };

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

  const getStickerMeta = (path: DrawingPath): StickerRenderMeta | null => {
    if (path.type !== "sticker" || !isStickerData(path.data)) return null;
    const size = path.strokeWidth;
    const x = path.data.x;
    const y = path.data.y;
    return {
      pathId: path.id,
      pathType: "sticker",
      data: path.data,
      size,
      x,
      y,
      cx: x + size / 2,
      cy: y + size / 2,
      rotation: path.data.rotation ?? 0,
    };
  };

  const getTransformableMeta = (
    path: DrawingPath,
  ): StickerRenderMeta | null => {
    const stickerMeta = getStickerMeta(path);
    if (stickerMeta) return stickerMeta;

    if (path.type === "text" && isTextObjectData(path.data)) {
      const data = path.data;
      const width =
        data.fontSize * 0.55 * Math.max(data.text.length, 1) + data.padding * 2;
      const height = data.fontSize * 1.3 + data.padding * 2;
      return {
        pathId: path.id,
        pathType: "text",
        data,
        size: Math.max(width, height, 24),
        x: data.x - width / 2,
        y: data.y - height / 2,
        cx: data.x,
        cy: data.y,
        rotation: data.rotation ?? 0,
      };
    }

    if (path.type === "image" && isImageObjectData(path.data)) {
      const data = path.data;
      const height = data.width / Math.max(data.aspectRatio, 0.01);
      return {
        pathId: path.id,
        pathType: "image",
        data,
        size: Math.max(data.width, height, 24),
        x: data.x - data.width / 2,
        y: data.y - height / 2,
        cx: data.x,
        cy: data.y,
        rotation: data.rotation ?? 0,
      };
    }

    return null;
  };

  const distance = (x1: number, y1: number, x2: number, y2: number): number => {
    return Math.hypot(x2 - x1, y2 - y1);
  };

  const toStickerLocal = (
    px: number,
    py: number,
    meta: StickerRenderMeta,
  ): { x: number; y: number } => {
    const dx = px - meta.cx;
    const dy = py - meta.cy;
    const rotated = rotateVector(dx, dy, -meta.rotation);
    return { x: rotated.x, y: rotated.y };
  };

  const pointInSticker = (
    px: number,
    py: number,
    meta: StickerRenderMeta,
    padding = 0,
  ): boolean => {
    const local = toStickerLocal(px, py, meta);
    const half = meta.size / 2 + padding;
    return Math.abs(local.x) <= half && Math.abs(local.y) <= half;
  };

  const getHandleDirection = (meta: StickerRenderMeta): 1 | -1 => {
    const defaultOffset = rotateVector(
      0,
      -(meta.size / 2 + TRANSFORM_HANDLE_OFFSET),
      meta.rotation,
    );
    const defaultX = meta.cx + defaultOffset.x;
    const defaultY = meta.cy + defaultOffset.y;
    const insideDefault =
      defaultX >= HANDLE_EDGE_PADDING &&
      defaultX <= collageWidth - HANDLE_EDGE_PADDING &&
      defaultY >= HANDLE_EDGE_PADDING &&
      defaultY <= collageHeight - HANDLE_EDGE_PADDING;
    return insideDefault ? 1 : -1;
  };

  const getHandlePoints = (
    meta: StickerRenderMeta,
    forcedDirection?: 1 | -1,
  ) => {
    const direction = forcedDirection ?? getHandleDirection(meta);
    const transformOffset = rotateVector(
      0,
      direction * -(meta.size / 2 + TRANSFORM_HANDLE_OFFSET),
      meta.rotation,
    );
    return {
      handleDirection: direction,
      transformX: meta.cx + transformOffset.x,
      transformY: meta.cy + transformOffset.y,
    };
  };

  const getMaxStickerSize = () => {
    const fallback = Math.max(collageWidth, collageHeight) * 1.1;
    return stickerMaxSize ?? fallback;
  };

  const clampStickerCenter = (
    cx: number,
    cy: number,
    size: number,
  ): { cx: number; cy: number } => {
    // Allow the sticker to overhang the canvas; CollageContainer does the crop.
    const half = size / 2;
    const reach = half - size * STICKER_BLEED_FRAC;
    return {
      cx: Math.max(reach, Math.min(collageWidth - reach, cx)),
      cy: Math.max(reach, Math.min(collageHeight - reach, cy)),
    };
  };

  const clampStickerSize = (size: number): number => {
    return Math.max(stickerMinSize, Math.min(getMaxStickerSize(), size));
  };

  const setSelectedStickerPath = (id: string | null) => {
    onSelectedStickerPathIdChange?.(id);
  };

  const handleDeleteSticker = () => {
    if (!selectedStickerPathId || !onDrawingPathsChange) return;
    onDrawingPathsChange(
      drawingPaths.filter((p) => p.id !== selectedStickerPathId),
    );
    onSelectedStickerPathIdChange?.(null);
  };

  const findTopmostStickerMetaAtPoint = (
    x: number,
    y: number,
  ): StickerRenderMeta | null => {
    for (let i = drawingPaths.length - 1; i >= 0; i -= 1) {
      const meta = getStickerMeta(drawingPaths[i]);
      if (!meta) continue;
      if (pointInSticker(x, y, meta, STICKER_HIT_PADDING)) return meta;
    }
    return null;
  };

  const findTopmostObjectMetaAtPoint = (
    x: number,
    y: number,
  ): StickerRenderMeta | null => {
    for (let i = drawingPaths.length - 1; i >= 0; i -= 1) {
      const meta = getTransformableMeta(drawingPaths[i]);
      if (meta && pointInSticker(x, y, meta, STICKER_HIT_PADDING)) return meta;
    }
    return null;
  };

  const updateStickerPath = (
    pathId: string,
    updater: (path: DrawingPath, meta: StickerRenderMeta) => DrawingPath,
  ) => {
    if (!onDrawingPathsChange) return;
    const updatedPaths = drawingPaths.map((path) => {
      if (path.id !== pathId) return path;
      const meta = getStickerMeta(path);
      if (!meta) return path;
      return updater(path, meta);
    });
    onDrawingPathsChange(updatedPaths);
  };

  // Helper function to get coordinates from event
  const getCoordinates = (event: any) => {
    if (getCoordinatesFromEvent) {
      return getCoordinatesFromEvent(event);
    }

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
      return {
        x: event.nativeEvent.locationX,
        y: event.nativeEvent.locationY,
      };
    }
  };

  // Drawings are always shown, but interaction is controlled by drawingEnabled and !drawingInputDisabled
  const shouldShowDrawings = true;
  const isDrawingInteractionEnabled = drawingEnabled && !drawingInputDisabled;

  // Split drawingPaths into consecutive same-category runs to preserve draw order during render
  type Run = { type: "svg" | "view"; paths: DrawingPath[] };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const runs = useMemo<Run[]>(() => {
    const result: Run[] = [];
    for (const path of drawingPaths) {
      const cat =
        path.type === "sticker" || path.type === "text" || path.type === "image"
          ? "view"
          : "svg";
      const last = result[result.length - 1];
      if (last && last.type === cat) {
        last.paths.push(path);
      } else {
        result.push({ type: cat, paths: [path] });
      }
    }
    return result;
  }, [drawingPaths]);

  // The sticker under edit is rendered from shared values instead of props.
  const animatedObjectId = isObjectEditMode ? selectedStickerPathId : null;
  const selectedMeta = useMemo(() => {
    if (!isObjectEditMode || !selectedStickerPathId) return null;
    const path = drawingPaths.find((p) => p.id === selectedStickerPathId);
    return path ? getTransformableMeta(path) : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawingPaths, isObjectEditMode, selectedStickerPathId]);

  // Re-seed the shared values whenever the selection or its committed geometry
  // changes. Skipped mid-drag so a re-render can never snap the sticker back.
  useEffect(() => {
    if (!selectedMeta || editSessionRef.current) return;
    liveCx.value = selectedMeta.cx;
    liveCy.value = selectedMeta.cy;
    liveSize.value = selectedMeta.size;
    liveRotation.value = selectedMeta.rotation;
  }, [selectedMeta, liveCx, liveCy, liveSize, liveRotation]);

  // Helper function to check if point is inside a circle
  const isPointInCircle = (
    x: number,
    y: number,
    centerX: number,
    centerY: number,
    radius: number,
  ): boolean => {
    const distance = Math.sqrt(
      Math.pow(x - centerX, 2) + Math.pow(y - centerY, 2),
    );
    return distance <= radius;
  };

  // Helper function to check if point is inside a rectangle
  const isPointInRectangle = (
    x: number,
    y: number,
    rectX: number,
    rectY: number,
    width: number,
    height: number,
  ): boolean => {
    return (
      x >= rectX && x <= rectX + width && y >= rectY && y <= rectY + height
    );
  };

  // Helper function to check if point is inside a polygon using ray casting algorithm
  const isPointInPolygon = (
    x: number,
    y: number,
    points: Array<{ x: number; y: number }>,
  ): boolean => {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const xi = points[i].x,
        yi = points[i].y;
      const xj = points[j].x,
        yj = points[j].y;

      const intersect =
        yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  };

  // Drawing handlers
  const handleDrawingStart = (x: number, y: number) => {
    if (!isDrawingInteractionEnabled || !onDrawingPathsChange) return;

    if (drawingTool === "select") {
      const selectedPath = selectedStickerPathId
        ? drawingPaths.find((path) => path.id === selectedStickerPathId)
        : undefined;
      const activeMeta = selectedPath
        ? getTransformableMeta(selectedPath)
        : null;
      const activeHandles = activeMeta ? getHandlePoints(activeMeta) : null;
      const touchingTransform =
        activeMeta && activeHandles
          ? distance(
              x,
              y,
              activeHandles.transformX,
              activeHandles.transformY,
            ) <=
            HANDLE_RADIUS + 6
          : false;
      const touchingBody = activeMeta
        ? pointInSticker(x, y, activeMeta, STICKER_HIT_PADDING)
        : false;
      const target =
        touchingTransform || touchingBody
          ? activeMeta
          : findTopmostObjectMetaAtPoint(x, y);

      if (!target) {
        setSelectedStickerPath(null);
        return;
      }

      setSelectedStickerPath(target.pathId);
      const handles = getHandlePoints(target);
      const pointerAngle =
        (Math.atan2(y - target.cy, x - target.cx) * 180) / Math.PI;
      liveCx.value = target.cx;
      liveCy.value = target.cy;
      liveSize.value = target.size;
      liveRotation.value = target.rotation;
      liveHandleDir.value = handles.handleDirection;
      liveDragging.value = 1;
      editSessionRef.current = {
        pathId: target.pathId,
        pathType: target.pathType,
        action: touchingTransform ? "transform" : "move",
        startX: x,
        startY: y,
        originX: target.x,
        originY: target.y,
        originSize: target.size,
        centerX: target.cx,
        centerY: target.cy,
        originRotation: target.rotation,
        rotationOffset: target.rotation - pointerAngle,
        handleDirection: handles.handleDirection,
      };
      return;
    }

    // For bucket tool, immediately check and fill shapes on click
    if (drawingTool === "bucket") {
      // Find the topmost shape that contains this point (search in reverse order)
      for (let i = drawingPaths.length - 1; i >= 0; i--) {
        const path = drawingPaths[i];

        if (
          path.type === "circle" &&
          typeof path.data === "object" &&
          "centerX" in path.data
        ) {
          const data = path.data as {
            centerX: number;
            centerY: number;
            radius: number;
          };
          if (isPointInCircle(x, y, data.centerX, data.centerY, data.radius)) {
            // Create a filled version of this circle
            const filledPath: DrawingPath = {
              ...path,
              id: Date.now().toString(),
              fillColor: drawingColor,
              fillOpacity: drawingOpacity,
              filled: true,
            };
            onDrawingPathsChange([...drawingPaths, filledPath]);
            return;
          }
        } else if (
          path.type === "rectangle" &&
          typeof path.data === "object" &&
          "width" in path.data
        ) {
          const data = path.data as {
            x: number;
            y: number;
            width: number;
            height: number;
          };
          if (
            isPointInRectangle(x, y, data.x, data.y, data.width, data.height)
          ) {
            // Create a filled version of this rectangle
            const filledPath: DrawingPath = {
              ...path,
              id: Date.now().toString(),
              fillColor: drawingColor,
              fillOpacity: drawingOpacity,
              filled: true,
            };
            onDrawingPathsChange([...drawingPaths, filledPath]);
            return;
          }
        } else if (
          path.type === "arrow" &&
          typeof path.data === "object" &&
          "points" in path.data
        ) {
          const data = path.data as { points: Array<{ x: number; y: number }> };
          if (isPointInPolygon(x, y, data.points)) {
            // Create a filled version of this arrow
            const filledPath: DrawingPath = {
              ...path,
              id: Date.now().toString(),
              fillColor: drawingColor,
              fillOpacity: drawingOpacity,
              filled: true,
            };
            onDrawingPathsChange([...drawingPaths, filledPath]);
            return;
          }
        }
      }
      // If no shape was found, do nothing
      return;
    }

    if (isStickerEditMode) {
      const selectedPath = selectedStickerPathId
        ? drawingPaths.find((p) => p.id === selectedStickerPathId)
        : undefined;
      const activeMeta = selectedPath ? getStickerMeta(selectedPath) : null;

      if (activeMeta) {
        // Check delete handle first — on iOS onTouchStart fires before
        // TouchableOpacity.onPress, so we must intercept it here before the
        // deselect branch runs and clears selectedStickerPathId.
        const deleteOffset = rotateVector(
          activeMeta.size / 2 - DELETE_HANDLE_INSET,
          -(activeMeta.size / 2 - DELETE_HANDLE_INSET),
          activeMeta.rotation,
        );
        const deleteX = activeMeta.cx + deleteOffset.x;
        const deleteY = activeMeta.cy + deleteOffset.y;
        if (distance(x, y, deleteX, deleteY) <= HANDLE_RADIUS + 14) {
          handleDeleteSticker();
          return;
        }

        const handles = getHandlePoints(activeMeta);
        const touchingTransform =
          distance(x, y, handles.transformX, handles.transformY) <=
          HANDLE_RADIUS + 6;
        const touchingBody = pointInSticker(
          x,
          y,
          activeMeta,
          STICKER_HIT_PADDING,
        );

        if (touchingTransform || touchingBody) {
          const pointerAngle =
            (Math.atan2(y - activeMeta.cy, x - activeMeta.cx) * 180) / Math.PI;
          editSessionRef.current = {
            pathId: activeMeta.pathId,
            pathType: "sticker",
            action: touchingTransform ? "transform" : "move",
            startX: x,
            startY: y,
            originX: activeMeta.x,
            originY: activeMeta.y,
            originSize: activeMeta.size,
            centerX: activeMeta.cx,
            centerY: activeMeta.cy,
            originRotation: activeMeta.rotation,
            rotationOffset: activeMeta.rotation - pointerAngle,
            handleDirection: handles.handleDirection,
          };
          liveHandleDir.value = handles.handleDirection;
          liveDragging.value = 1;
          return;
        }
      }

      const hitMeta = findTopmostStickerMetaAtPoint(x, y);
      if (hitMeta) {
        setSelectedStickerPath(hitMeta.pathId);
        // Seed immediately: the re-render that mounts the animated sticker has
        // not run yet, so the effect that normally syncs these is still pending.
        liveCx.value = hitMeta.cx;
        liveCy.value = hitMeta.cy;
        liveSize.value = hitMeta.size;
        liveRotation.value = hitMeta.rotation;
        liveHandleDir.value = getHandleDirection(hitMeta);
        liveDragging.value = 1;
        editSessionRef.current = {
          pathId: hitMeta.pathId,
          pathType: "sticker",
          action: "move",
          startX: x,
          startY: y,
          originX: hitMeta.x,
          originY: hitMeta.y,
          originSize: hitMeta.size,
          centerX: hitMeta.cx,
          centerY: hitMeta.cy,
          originRotation: hitMeta.rotation,
          rotationOffset: 0,
          handleDirection: getHandleDirection(hitMeta),
        };
      } else {
        setSelectedStickerPath(null);
        editSessionRef.current = null;
        liveDragging.value = 0;
      }
      return;
    }

    // Implicit mode switch: when placing stickers, tapping an existing sticker
    // selects it (Step6 then enters edit mode); tapping empty canvas continues
    // with normal add placement.
    if (drawingTool === "sticker") {
      const hitMeta = findTopmostStickerMetaAtPoint(x, y);
      if (hitMeta) {
        setSelectedStickerPath(hitMeta.pathId);
        return;
      }
      setSelectedStickerPath(null);
    }

    setIsDrawing(true);
    setStartPoint({ x, y });
    setCurrentPoint({ x, y });
    lastPositionRef.current = { x, y };

    if (drawingTool === "brush") {
      setCurrentPath(`M${x},${y}`);
    }
    // For sticker tool, we'll handle sizing similar to other shapes
    // The sticker center is set at the initial touch point
  };

  const handleDrawingMove = (x: number, y: number) => {
    if (!isDrawingInteractionEnabled) return;

    if (isObjectEditMode) {
      const session = editSessionRef.current;
      if (!session) return;

      if (session.action === "move") {
        const clamped = clampStickerCenter(
          session.centerX + (x - session.startX),
          session.centerY + (y - session.startY),
          session.originSize,
        );
        liveCx.value = clamped.cx;
        liveCy.value = clamped.cy;
      } else if (session.action === "transform") {
        const pointerAngle =
          (Math.atan2(y - session.centerY, x - session.centerX) * 180) /
          Math.PI;
        const nextRotation = normaliseDegrees(
          pointerAngle + session.rotationOffset,
        );

        const pointerDistance = distance(
          x,
          y,
          session.centerX,
          session.centerY,
        );
        const baseHandleDistance =
          session.originSize / 2 + TRANSFORM_HANDLE_OFFSET;
        const scaleRatio =
          baseHandleDistance > 0 ? pointerDistance / baseHandleDistance : 1;
        const nextSize = clampStickerSize(session.originSize * scaleRatio);
        const clampedCenter = clampStickerCenter(
          session.centerX,
          session.centerY,
          nextSize,
        );

        liveSize.value = nextSize;
        liveRotation.value = nextRotation;
        liveCx.value = clampedCenter.cx;
        liveCy.value = clampedCenter.cy;
      }
      return;
    }

    if (!isDrawing) return;

    // Prevent creating noise - only update if moved enough
    if (lastPositionRef.current) {
      const distance = Math.sqrt(
        Math.pow(x - lastPositionRef.current.x, 2) +
          Math.pow(y - lastPositionRef.current.y, 2),
      );
      if (distance < 2) return;
    }

    setCurrentPoint({ x, y });
    lastPositionRef.current = { x, y };

    if (drawingTool === "brush") {
      setCurrentPath((prev) => `${prev} L${x},${y}`);
    }
    // For other tools including sticker, currentPoint will be used for sizing preview
  };

  const handleDrawingEnd = (x: number, y: number) => {
    if (!isDrawingInteractionEnabled) return;

    if (isObjectEditMode) {
      const session = editSessionRef.current;
      editSessionRef.current = null;
      liveDragging.value = 0;
      mouseDownRef.current = false;
      if (!session) return;

      // Commit the whole gesture in one update; a tap that moved nothing is a no-op.
      const size = liveSize.value;
      const cx = liveCx.value;
      const cy = liveCy.value;
      const rotation = liveRotation.value;
      if (
        cx === session.centerX &&
        cy === session.centerY &&
        size === session.originSize &&
        rotation === session.originRotation
      ) {
        return;
      }
      const ratio = session.originSize > 0 ? size / session.originSize : 1;
      if (session.pathType === "sticker") {
        updateStickerPath(session.pathId, (path) => {
          if (!isStickerData(path.data)) return path;
          return {
            ...path,
            strokeWidth: size,
            data: {
              ...path.data,
              x: cx - size / 2,
              y: cy - size / 2,
              rotation,
            },
          };
        });
      } else {
        onDrawingPathsChange?.(
          drawingPaths.map((path) => {
            if (path.id !== session.pathId) return path;
            if (path.type === "text" && isTextObjectData(path.data)) {
              return {
                ...path,
                strokeWidth: path.strokeWidth * ratio,
                data: {
                  ...path.data,
                  x: cx,
                  y: cy,
                  fontSize: path.data.fontSize * ratio,
                  padding: path.data.padding * ratio,
                  borderRadius: path.data.borderRadius * ratio,
                  rotation,
                },
              };
            }
            if (path.type === "image" && isImageObjectData(path.data)) {
              return {
                ...path,
                strokeWidth: path.strokeWidth * ratio,
                data: {
                  ...path.data,
                  x: cx,
                  y: cy,
                  width: path.data.width * ratio,
                  rotation,
                },
              };
            }
            return path;
          }),
        );
      }
      return;
    }

    if (!isDrawing || !onDrawingPathsChange || !startPoint) return;

    setIsDrawing(false);
    mouseDownRef.current = false;
    lastPositionRef.current = null;

    let newPath: DrawingPath | undefined;

    if (drawingTool === "brush") {
      newPath = {
        id: Date.now().toString(),
        type: drawingTool,
        color: drawingColor,
        opacity: drawingOpacity,
        strokeWidth: drawingBrushSize,
        data: currentPath,
      };
    } else if (drawingTool === "circle") {
      const radius = Math.sqrt(
        Math.pow(x - startPoint.x, 2) + Math.pow(y - startPoint.y, 2),
      );
      newPath = {
        id: Date.now().toString(),
        type: drawingTool,
        color: drawingColor,
        opacity: drawingOpacity,
        strokeWidth: drawingBrushSize,
        data: {
          centerX: startPoint.x,
          centerY: startPoint.y,
          radius: radius,
        },
      };
    } else if (drawingTool === "arrow") {
      // Create a wide arrow shape as a 7-point polygon
      const arrowLength = Math.sqrt(
        Math.pow(x - startPoint.x, 2) + Math.pow(y - startPoint.y, 2),
      );

      if (arrowLength < 5) {
        // Arrow too short — discard
        setIsDrawing(false);
        setCurrentPath("");
        setStartPoint(null);
        setCurrentPoint(null);
        return;
      }

      if (arrowLength >= 5) {
        // Only create if arrow is big enough
        const angle = Math.atan2(y - startPoint.y, x - startPoint.x);
        const perpAngle = angle + Math.PI / 2;

        // Arrowhead half-width scales with brush size (no arbitrary cap)
        const headHalfWidth = Math.max(drawingBrushSize * 4, 20);
        // Shaft is proportional to head width
        const shaftHalfWidth = Math.max(headHalfWidth * 0.35, 4);
        // Head length proportional to head width, capped by arrow length
        const headLength = Math.min(headHalfWidth * 2.2, arrowLength * 0.45);

        const tipX = x;
        const tipY = y;

        // Junction: where the arrowhead base meets the shaft
        const junctionX = tipX - headLength * Math.cos(angle);
        const junctionY = tipY - headLength * Math.sin(angle);

        // 7-point polygon: tip → left wing → left shaft corner →
        // left tail → right tail → right shaft corner → right wing
        const points = [
          { x: tipX, y: tipY },
          {
            x: junctionX + headHalfWidth * Math.cos(perpAngle),
            y: junctionY + headHalfWidth * Math.sin(perpAngle),
          },
          {
            x: junctionX + shaftHalfWidth * Math.cos(perpAngle),
            y: junctionY + shaftHalfWidth * Math.sin(perpAngle),
          },
          {
            x: startPoint.x + shaftHalfWidth * Math.cos(perpAngle),
            y: startPoint.y + shaftHalfWidth * Math.sin(perpAngle),
          },
          {
            x: startPoint.x - shaftHalfWidth * Math.cos(perpAngle),
            y: startPoint.y - shaftHalfWidth * Math.sin(perpAngle),
          },
          {
            x: junctionX - shaftHalfWidth * Math.cos(perpAngle),
            y: junctionY - shaftHalfWidth * Math.sin(perpAngle),
          },
          {
            x: junctionX - headHalfWidth * Math.cos(perpAngle),
            y: junctionY - headHalfWidth * Math.sin(perpAngle),
          },
        ];

        newPath = {
          id: Date.now().toString(),
          type: drawingTool,
          color: drawingColor,
          opacity: drawingOpacity,
          strokeWidth: drawingBrushSize,
          data: { points },
        };
      }
    } else if (drawingTool === "sticker") {
      // Calculate size based on distance from center point to current point
      const distance = Math.sqrt(
        Math.pow(x - startPoint.x, 2) + Math.pow(y - startPoint.y, 2),
      );

      // Calculate rotation based on drag direction
      const rotation =
        distance > 5
          ? Math.atan2(y - startPoint.y, x - startPoint.x) * (180 / Math.PI)
          : 0; // No rotation if drag distance is too small

      // Remove size restrictions - allow any size the user drags
      const minSize = 8; // Very small minimum to prevent invisible stickers
      const calculatedSize = Math.max(minSize, distance * 2);

      // If user didn't drag much, use a reasonable default size
      const finalSize = distance < 5 ? 32 : calculatedSize;

      newPath = {
        id: Date.now().toString(),
        type: drawingTool,
        color: drawingColor,
        opacity: 1,
        strokeWidth: finalSize, // Use calculated size
        data: selectedSticker.startsWith("svg:")
          ? {
              x: startPoint.x - finalSize / 2,
              y: startPoint.y - finalSize / 2,
              svgKey: selectedSticker.slice(4),
              rotation: rotation,
            }
          : {
              x: startPoint.x - finalSize / 2, // Center the sticker on the start point
              y: startPoint.y - finalSize / 2,
              emoji: selectedSticker,
              rotation: rotation, // Add rotation to sticker data
            },
      };
    } else {
      // Rectangle
      newPath = {
        id: Date.now().toString(),
        type: drawingTool,
        color: drawingColor,
        opacity: drawingOpacity,
        strokeWidth: drawingBrushSize,
        data: {
          x: Math.min(startPoint.x, x),
          y: Math.min(startPoint.y, y),
          width: Math.abs(x - startPoint.x),
          height: Math.abs(y - startPoint.y),
        },
      };
    }

    if (newPath) {
      onDrawingPathsChange([...drawingPaths, newPath]);
    }
    setCurrentPath("");
    setStartPoint(null);
    setCurrentPoint(null);
  };

  // Web: the drag runs off window listeners so it survives the pointer leaving
  // the canvas, and the canvas rect is measured once per gesture rather than on
  // every move (getBoundingClientRect forces a synchronous layout).
  const dragRectRef = useRef<{ left: number; top: number } | null>(null);
  const pendingPointRef = useRef<{ x: number; y: number } | null>(null);
  const rafRef = useRef<number | null>(null);
  const detachDragRef = useRef<(() => void) | null>(null);
  const handlersRef = useRef({
    move: handleDrawingMove,
    end: handleDrawingEnd,
  });
  handlersRef.current.move = handleDrawingMove;
  handlersRef.current.end = handleDrawingEnd;

  const cancelPendingFrame = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const toCanvasPoint = (event: MouseEvent) => {
    const rect = dragRectRef.current;
    if (!rect) return null;
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const attachWindowDrag = () => {
    const detach = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      detachDragRef.current = null;
    };

    const onMove = (event: MouseEvent) => {
      const point = toCanvasPoint(event);
      if (!point) return;
      event.preventDefault();
      // Coalesce to one update per frame; pointermove can fire far faster.
      pendingPointRef.current = point;
      if (rafRef.current !== null) return;
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        const pending = pendingPointRef.current;
        if (pending) handlersRef.current.move(pending.x, pending.y);
      });
    };

    const onUp = (event: MouseEvent) => {
      detach();
      cancelPendingFrame();
      const point = toCanvasPoint(event) ?? pendingPointRef.current;
      pendingPointRef.current = null;
      if (point) handlersRef.current.end(point.x, point.y);
    };

    detachDragRef.current = detach;
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  useEffect(
    () => () => {
      detachDragRef.current?.();
      cancelPendingFrame();
    },
    [],
  );

  const handleMouseDown = (event: any) => {
    if (Platform.OS !== "web" || !isDrawingInteractionEnabled) return;
    if (event.button !== 0) return;

    event.preventDefault();
    event.stopPropagation();

    const rect = (
      event.currentTarget as HTMLElement | undefined
    )?.getBoundingClientRect?.();
    dragRectRef.current = rect ? { left: rect.left, top: rect.top } : null;

    mouseDownRef.current = true;
    const coords =
      dragRectRef.current && !getCoordinatesFromEvent
        ? {
            x: event.clientX - dragRectRef.current.left,
            y: event.clientY - dragRectRef.current.top,
          }
        : getCoordinates(event);
    handleDrawingStart(coords.x, coords.y);

    detachDragRef.current?.();
    attachWindowDrag();
  };

  // Native touch event handlers
  const handleTouchStart = (event: any) => {
    if (Platform.OS === "web") return;
    event.preventDefault();
    const coords = getCoordinates(event);
    handleDrawingStart(coords.x, coords.y);
  };

  const handleTouchMove = (event: any) => {
    if (Platform.OS === "web") return;
    event.preventDefault();
    const coords = getCoordinates(event);
    handleDrawingMove(coords.x, coords.y);
  };

  const handleTouchEnd = (event: any) => {
    if (Platform.OS === "web") return;
    event.preventDefault();
    const coords = getCoordinates(event);
    handleDrawingEnd(coords.x, coords.y);
  };

  // Render drawing path as SVG element
  const renderDrawingPath = (path: DrawingPath) => {
    if (path.type === "brush" && typeof path.data === "string") {
      return (
        <Path
          key={path.id}
          d={path.data}
          stroke={path.color}
          strokeWidth={path.strokeWidth}
          strokeOpacity={path.opacity}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    } else if (
      path.type === "circle" &&
      typeof path.data === "object" &&
      "centerX" in path.data
    ) {
      const data = path.data as {
        centerX: number;
        centerY: number;
        radius: number;
      };
      return (
        <Circle
          key={path.id}
          cx={data.centerX}
          cy={data.centerY}
          r={data.radius}
          stroke={path.color}
          strokeWidth={path.strokeWidth}
          strokeOpacity={path.opacity}
          fill={path.filled ? path.fillColor || path.color : "none"}
          fillOpacity={path.filled ? (path.fillOpacity ?? path.opacity) : 0}
        />
      );
    } else if (
      path.type === "rectangle" &&
      typeof path.data === "object" &&
      "width" in path.data
    ) {
      const data = path.data as {
        x: number;
        y: number;
        width: number;
        height: number;
      };
      return (
        <Rect
          key={path.id}
          x={data.x}
          y={data.y}
          width={data.width}
          height={data.height}
          stroke={path.color}
          strokeWidth={path.strokeWidth}
          strokeOpacity={path.opacity}
          fill={path.filled ? path.fillColor || path.color : "none"}
          fillOpacity={path.filled ? (path.fillOpacity ?? path.opacity) : 0}
        />
      );
    } else if (
      path.type === "arrow" &&
      typeof path.data === "object" &&
      "points" in path.data
    ) {
      const data = path.data as { points: Array<{ x: number; y: number }> };

      // Convert points array to polygon points string
      const pointsString = data.points.map((p) => `${p.x},${p.y}`).join(" ");

      return (
        <Polygon
          key={path.id}
          points={pointsString}
          stroke={path.color}
          strokeWidth={path.strokeWidth}
          strokeOpacity={path.opacity}
          fill={path.filled ? path.fillColor || path.color : "none"}
          fillOpacity={path.filled ? (path.fillOpacity ?? path.opacity) : 0}
          strokeLinejoin="miter"
          strokeLinecap="square"
        />
      );
    }

    return null;
  };

  // Render current drawing preview
  const renderCurrentDrawing = () => {
    if (!isDrawing || !startPoint || !currentPoint || !shouldShowDrawings)
      return null;

    if (drawingTool === "brush" && currentPath) {
      return (
        <Path
          d={currentPath}
          stroke={drawingColor}
          strokeWidth={drawingBrushSize}
          strokeOpacity={drawingOpacity * 0.7}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="5,5"
        />
      );
    } else if (drawingTool === "circle") {
      const radius = Math.sqrt(
        Math.pow(currentPoint.x - startPoint.x, 2) +
          Math.pow(currentPoint.y - startPoint.y, 2),
      );
      return (
        <Circle
          cx={startPoint.x}
          cy={startPoint.y}
          r={radius}
          stroke={drawingColor}
          strokeWidth={drawingBrushSize}
          strokeOpacity={drawingOpacity * 0.7}
          fill="none"
          strokeDasharray="5,5"
        />
      );
    } else if (drawingTool === "rectangle") {
      return (
        <Rect
          x={Math.min(startPoint.x, currentPoint.x)}
          y={Math.min(startPoint.y, currentPoint.y)}
          width={Math.abs(currentPoint.x - startPoint.x)}
          height={Math.abs(currentPoint.y - startPoint.y)}
          stroke={drawingColor}
          strokeWidth={drawingBrushSize}
          strokeOpacity={drawingOpacity * 0.7}
          fill="none"
          strokeDasharray="5,5"
        />
      );
    } else if (drawingTool === "arrow") {
      // Calculate arrow shape for preview (same geometry as handleDrawingEnd)
      const arrowLength = Math.sqrt(
        Math.pow(currentPoint.x - startPoint.x, 2) +
          Math.pow(currentPoint.y - startPoint.y, 2),
      );

      if (arrowLength < 5) return null;

      const angle = Math.atan2(
        currentPoint.y - startPoint.y,
        currentPoint.x - startPoint.x,
      );
      const perpAngle = angle + Math.PI / 2;

      // Arrowhead half-width scales with brush size (no arbitrary cap)
      const headHalfWidth = Math.max(drawingBrushSize * 4, 20);
      // Shaft is proportional to head width
      const shaftHalfWidth = Math.max(headHalfWidth * 0.35, 4);
      // Head length proportional to head width, capped by arrow length
      const headLength = Math.min(headHalfWidth * 2.2, arrowLength * 0.45);

      const tipX = currentPoint.x;
      const tipY = currentPoint.y;

      // Junction: where the arrowhead base meets the shaft
      const junctionX = tipX - headLength * Math.cos(angle);
      const junctionY = tipY - headLength * Math.sin(angle);

      const pointsString = [
        `${tipX},${tipY}`,
        `${junctionX + headHalfWidth * Math.cos(perpAngle)},${junctionY + headHalfWidth * Math.sin(perpAngle)}`,
        `${junctionX + shaftHalfWidth * Math.cos(perpAngle)},${junctionY + shaftHalfWidth * Math.sin(perpAngle)}`,
        `${startPoint.x + shaftHalfWidth * Math.cos(perpAngle)},${startPoint.y + shaftHalfWidth * Math.sin(perpAngle)}`,
        `${startPoint.x - shaftHalfWidth * Math.cos(perpAngle)},${startPoint.y - shaftHalfWidth * Math.sin(perpAngle)}`,
        `${junctionX - shaftHalfWidth * Math.cos(perpAngle)},${junctionY - shaftHalfWidth * Math.sin(perpAngle)}`,
        `${junctionX - headHalfWidth * Math.cos(perpAngle)},${junctionY - headHalfWidth * Math.sin(perpAngle)}`,
      ].join(" ");

      return (
        <Polygon
          points={pointsString}
          stroke={drawingColor}
          strokeWidth={drawingBrushSize}
          strokeOpacity={drawingOpacity * 0.7}
          fill="none"
          strokeDasharray="5,5"
          strokeLinejoin="miter"
          strokeLinecap="square"
        />
      );
    } else if (drawingTool === "sticker") {
      // Show sticker preview with size and rotation based on drag
      const distance = Math.sqrt(
        Math.pow(currentPoint.x - startPoint.x, 2) +
          Math.pow(currentPoint.y - startPoint.y, 2),
      );

      // Calculate rotation based on drag direction
      const rotation =
        distance > 5
          ? Math.atan2(
              currentPoint.y - startPoint.y,
              currentPoint.x - startPoint.x,
            ) *
            (180 / Math.PI)
          : 0;

      const minSize = 8;
      const calculatedSize = Math.max(minSize, distance * 2);
      const previewSize = distance < 5 ? 32 : calculatedSize;

      return (
        <View
          style={[
            styles.stickerPreview,
            {
              left: startPoint.x - previewSize / 2,
              top: startPoint.y - previewSize / 2,
              width: previewSize,
              height: previewSize,
              transform: [{ rotate: `${rotation}deg` }],
            },
          ]}
        >
          {selectedSticker.startsWith("svg:") ? (
            <SvgXml
              xml={svgStickerAssets[selectedSticker.slice(4)] ?? ""}
              width={previewSize * 0.9}
              height={previewSize * 0.9}
              style={{ opacity: 0.7 }}
            />
          ) : (
            <Text
              style={[
                styles.stickerPreviewText,
                {
                  fontSize: previewSize * 0.7,
                  opacity: 0.7,
                },
              ]}
            >
              {selectedSticker}
            </Text>
          )}
          {/* Show sizing circle indicator */}
          <View
            style={[
              styles.sizingIndicator,
              {
                width: previewSize,
                height: previewSize,
                borderRadius: previewSize / 2,
              },
            ]}
          />
        </View>
      );
    }

    return null;
  };

  // ── Run-based render helpers ───────────────────────────────────────────────
  // Renders a run of non-sticker (SVG-renderable) paths inside a single <Svg>.
  const renderSvgRun = (
    runPaths: DrawingPath[],
    key: number | string,
    pointerEventsAuto = false,
  ) => (
    <Svg
      key={key}
      style={styles.svgLayer}
      width={collageWidth}
      height={collageHeight}
      pointerEvents={pointerEventsAuto ? "auto" : "none"}
    >
      <Defs>
        <Marker
          id="arrowhead"
          markerWidth="10"
          markerHeight="7"
          refX="9"
          refY="3.5"
          orient="auto"
        >
          <Polygon points="0 0, 10 3.5, 0 7" fill={drawingColor} />
        </Marker>
      </Defs>
      {runPaths.map(renderDrawingPath)}
    </Svg>
  );

  // Renders a run of sticker paths as absolutely-positioned Views. The selected
  // sticker is swapped for its animated twin in place, preserving draw order.
  const renderStickerRun = (runPaths: DrawingPath[], key: number | string) => (
    <React.Fragment key={key}>
      {runPaths.map((path) => {
        if (path.type === "text" && isTextObjectData(path.data)) {
          if (path.id === animatedObjectId) {
            return (
              <AnimatedTextObject
                key={path.id}
                path={path}
                data={path.data}
                cx={liveCx}
                cy={liveCy}
                size={liveSize}
                rotation={liveRotation}
              />
            );
          }
          return (
            <StaticTextObject key={path.id} path={path} data={path.data} />
          );
        }
        if (path.type === "image" && isImageObjectData(path.data)) {
          if (path.id === animatedObjectId) {
            return (
              <AnimatedImageObject
                key={path.id}
                path={path}
                data={path.data}
                svgStickerAssets={svgStickerAssets}
                cx={liveCx}
                cy={liveCy}
                size={liveSize}
                rotation={liveRotation}
              />
            );
          }
          return (
            <StaticImageObject
              key={path.id}
              path={path}
              data={path.data}
              svgStickerAssets={svgStickerAssets}
            />
          );
        }
        if (!isStickerData(path.data)) return null;
        if (path.id === animatedObjectId) {
          return (
            <AnimatedSticker
              key={path.id}
              path={path}
              svgStickerAssets={svgStickerAssets}
              cx={liveCx}
              cy={liveCy}
              size={liveSize}
              rotation={liveRotation}
            />
          );
        }
        return (
          <StaticSticker
            key={path.id}
            path={path}
            svgStickerAssets={svgStickerAssets}
          />
        );
      })}
    </React.Fragment>
  );

  // Completed paths are memoised so an in-progress brush stroke — or a sticker
  // drag — never reconciles the rest of the canvas.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const committedLayers = useMemo(
    () =>
      runs.map((run, i) =>
        run.type === "svg"
          ? renderSvgRun(run.paths, `svg-${i}`)
          : renderStickerRun(run.paths, `view-${i}`),
      ),
    [
      runs,
      svgStickerAssets,
      animatedObjectId,
      drawingColor,
      collageWidth,
      collageHeight,
    ],
  );

  // Renders the in-progress drawing preview on top of all completed runs.
  // The sticker preview is a positioned <View> and cannot live inside <Svg>.
  const renderCurrentDrawingLayer = () => {
    if (!isDrawing || !startPoint || !currentPoint) return null;
    const preview = renderCurrentDrawing();
    if (!preview) return null;

    if (drawingTool === "sticker") return preview;

    return (
      <Svg
        style={styles.svgLayer}
        width={collageWidth}
        height={collageHeight}
        pointerEvents="none"
      >
        <Defs>
          <Marker
            id="arrowhead"
            markerWidth="10"
            markerHeight="7"
            refX="9"
            refY="3.5"
            orient="auto"
          >
            <Polygon points="0 0, 10 3.5, 0 7" fill={drawingColor} />
          </Marker>
        </Defs>
        {preview}
      </Svg>
    );
  };

  const renderStickerSelectionOverlay = () => {
    if (!isObjectEditMode || !selectedMeta) return null;
    return (
      <StickerSelectionOverlay
        baseSize={selectedMeta.size}
        cx={liveCx}
        cy={liveCy}
        size={liveSize}
        rotation={liveRotation}
        handleDir={liveHandleDir}
        dragging={liveDragging}
        canvasWidth={collageWidth}
        canvasHeight={collageHeight}
        onDelete={handleDeleteSticker}
      />
    );
  };

  if (!drawingEnabled && !shouldShowDrawings) {
    // When drawing is disabled AND tabs are raised, render nothing
    return (
      <View
        style={[
          styles.drawingLayer,
          { width: collageWidth, height: collageHeight, pointerEvents: "none" },
        ]}
      />
    );
  }

  if (!drawingEnabled) {
    // When drawing is disabled but tabs are NOT raised, show existing drawings
    return (
      <View
        style={[
          styles.drawingLayer,
          { width: collageWidth, height: collageHeight, pointerEvents: "none" },
        ]}
      >
        {/* Render in creation order via run-based layers (fixes sticker/brush z-order) */}
        {shouldShowDrawings && committedLayers}
      </View>
    );
  }

  return (
    <View
      style={[
        styles.drawingLayer,
        { width: collageWidth, height: collageHeight },
      ]}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      {...(Platform.OS === "web" && {
        onMouseDown: handleMouseDown,
        onContextMenu: (e: any) => e.preventDefault(),
        style: {
          ...styles.drawingLayer,
          width: collageWidth,
          height: collageHeight,
          pointerEvents: isDrawingInteractionEnabled ? "auto" : "none",
          zIndex: isDrawingInteractionEnabled ? 100 : 10,
        } as any,
      })}
    >
      {/* Render in creation order via run-based layers (fixes sticker/brush z-order) */}
      {shouldShowDrawings && committedLayers}

      {/* In-progress drawing preview — always on top of completed runs */}
      {shouldShowDrawings && renderCurrentDrawingLayer()}

      {renderStickerSelectionOverlay()}
    </View>
  );
};

const styles = StyleSheet.create({
  drawingLayer: {
    position: "absolute",
    top: 0,
    left: 0,
    pointerEvents: "auto",
    // Stickers may overhang; CollageContainer performs the crop.
    overflow: "visible",
  },
  svgLayer: {
    position: "absolute",
    top: 0,
    left: 0,
    overflow: "visible",
  },
  stickerPath: {
    position: "absolute",
    justifyContent: "center",
    alignItems: "center",
  },
  stickerText: {
    textAlign: "center",
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  // Sticker preview styles (for native)
  stickerPreview: {
    position: "absolute",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 100,
  },
  stickerPreviewText: {
    textAlign: "center",
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  sizingIndicator: {
    position: "absolute",
    borderWidth: 2,
    borderColor: "#007AFF",
    borderStyle: "dashed",
    opacity: 0.6,
  },
  selectionOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: "visible",
  },
  selectionOutline: {
    position: "absolute",
    borderWidth: 2,
    borderColor: "#007AFF",
    borderStyle: "dashed",
    backgroundColor: "rgba(0, 122, 255, 0.08)",
  },
  transformHandle: {
    position: "absolute",
    backgroundColor: "#ffffff",
    borderWidth: 2,
    borderColor: "#007AFF",
    alignItems: "center",
    justifyContent: "center",
  },
  rotateGuide: {
    position: "absolute",
    height: 2,
    backgroundColor: "#007AFF",
    opacity: 0.9,
  },
  positionHandle: {
    position: "absolute",
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: "#007AFF",
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
  },
  positionHandleDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: "#007AFF",
  },
  transformHandleText: {
    fontSize: 9,
    fontWeight: "700",
    color: "#007AFF",
    includeFontPadding: false,
  },
  deleteHandleWrapper: {
    position: "absolute",
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  deleteHandle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#FF3B30",
    borderWidth: 2,
    borderColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
  },
  deleteHandleText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#ffffff",
    includeFontPadding: false,
  },
});

export default DrawingLayer;
