/**
 * GridControlsCanvas
 *
 * Wraps MiniPreview with an interactive overlay of 5 drag handles:
 *
 *   ⊕  Centre handle  — drag to set gridOffsetX / gridOffsetY
 *   →  H-arm handle   — drag right/left to set hGap        (grid mode only)
 *   ↓  V-arm handle   — drag up/down to set vGap           (grid mode only)
 *   ⤡  Size handle    — drag NE/SW diagonal to set coverSize
 *   ↻  Rotate handle  — orbit the centre to set coverRotation (grid mode only)
 *
 * Uses react-native-gesture-handler's Gesture.Pan() (same as DraggableTextPreview)
 * so pointer capture is retained even when the pointer moves outside the handle —
 * this prevents the "mouse slips off and the drag stops" problem that PanResponder
 * has on web.
 */

import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useSharedValue, runOnJS } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Circle, G, Line, Rect } from "react-native-svg";
import MiniPreview from "./MiniPreview";
import { Layout, LayoutMode, ScatteredOptions } from "./LayoutSelector";
import { CachedImage, PreviewImageState } from "../hooks/useImageCache";
import { FramePreset, MAX_SPREAD } from "./CoverGrid";
import { TextTileSlot, IconSlot } from "../utils/textTileUtils";

// ── Constants ────────────────────────────────────────────────────────────────

/** Visible circle diameter */
const VIS_SIZE = 30;
const VIS_HALF = VIS_SIZE / 2;

/** Transparent touch-target wrapper (minimum comfortable hit area) */
const HIT_SIZE = 44;
const HIT_HALF = HIT_SIZE / 2;

// Grid-offset: max travel as fraction of canvas half-dimension
const OFFSET_FRAC = 0.28;

// Arm handles: minimum arm length so handles are always visible at gap = 0
const ARM_BASE = 20; // px
// Spread arm range: full arm extension at gap = MAX_SPREAD
const ARM_FRAC = 0.26 / MAX_SPREAD;

// Grid-rect: the dotted bounding rect is sized as GRID_FRAC × coverSize relative to the canvas.
// The size handle sits at the bottom-right corner of this rect.
const GRID_FRAC = 0.56;

// Rotate handle: distance beyond the top edge of the grid rect, and value bounds.
const ROT_HANDLE_GAP = 26;
const ROT_MAX = 45;
const ROT_SNAP = 2;

// Colour palette — matches project primary blue / green
const COL_POSITION = "#3b82f6";
const COL_SPREAD = "#3b82f6";
const COL_SIZE = "#16a34a";
const COL_ROTATE = "#f59e0b";

function clamp(v: number, lo: number, hi: number) {
  "worklet";
  return v < lo ? lo : v > hi ? hi : v;
}

function rotateVector(x: number, y: number, degrees: number) {
  "worklet";
  const rad = (degrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

/** Signed angle of (x, y) from the +X axis, in degrees. */
function angleOf(x: number, y: number) {
  "worklet";
  return (Math.atan2(y, x) * 180) / Math.PI;
}

// ── Types ────────────────────────────────────────────────────────────────────

interface GridControlsCanvasProps {
  // ── Dimensions ──────────────────────────────────────────────────────────
  containerWidth: number;
  aspectRatio: number;
  // ── Values controlled by handles ────────────────────────────────────────
  gridOffsetX: number;
  gridOffsetY: number;
  hGap: number;
  vGap: number;
  coverSize: number;
  // ── Callbacks ────────────────────────────────────────────────────────────
  onGridOffsetChange: (x: number, y: number) => void;
  onHGapChange: (gap: number) => void;
  onVGapChange: (gap: number) => void;
  onCoverSizeChange: (size: number) => void;
  onCoverRotationChange: (deg: number) => void;
  // ── Layout mode (controls arm-handle visibility) ──────────────────────
  layoutMode: LayoutMode;
  // ── All remaining MiniPreview props ─────────────────────────────────────
  selectedCovers: string[];
  selectedLayout: Layout;
  scatteredOptions?: ScatteredOptions;
  shuffleKey?: number;
  backgroundColors: string[];
  backgroundType: "gradient" | "image";
  gradientDirection: "horizontal" | "vertical" | "diagonal" | "radial";
  backgroundImage: string | null;
  borderWidth?: number;
  borderColor?: string;
  borderStyle?: "solid" | "dashed" | "dotted";
  framePreset?: FramePreset;
  coverBorderRadius?: number;
  cachedImages: Map<string, CachedImage>;
  downloadingImages: Set<string>;
  previewImageStates: Map<string, PreviewImageState>;
  onPreviewImageLoad?: (
    url: string,
    success: boolean,
    dims?: { width: number; height: number },
  ) => void;
  titleSlot?: TextTileSlot;
  subtitleSlot?: TextTileSlot;
  iconSlot?: IconSlot;
  /** Passed through to MiniPreview/CoverGrid. */
  coverRotation?: number;
}

// ── Component ─────────────────────────────────────────────────────────────────

const GridControlsCanvas: React.FC<GridControlsCanvasProps> = ({
  containerWidth,
  aspectRatio,
  gridOffsetX,
  gridOffsetY,
  hGap,
  vGap,
  coverSize,
  coverRotation = 0,
  onGridOffsetChange,
  onHGapChange,
  onVGapChange,
  onCoverSizeChange,
  onCoverRotationChange,
  layoutMode,
  ...miniProps
}) => {
  const cW = containerWidth;
  const cH = containerWidth / aspectRatio;
  const isGrid = layoutMode === "grid";
  const isScattered = layoutMode === "scattered";

  // ── Shared values for start-of-gesture capture ───────────────────────────
  // (Same pattern as DraggableTextPreview — captured on the UI thread in onStart)
  const startOx = useSharedValue(0);
  const startOy = useSharedValue(0);
  const startH = useSharedValue(0);
  const startV = useSharedValue(0);
  const startSize = useSharedValue(0);
  const startRot = useSharedValue(0);
  const startHandleX = useSharedValue(0);
  const startHandleY = useSharedValue(0);
  const startAngleOffset = useSharedValue(0);

  // ── Gestures ──────────────────────────────────────────────────────────────
  // Created fresh each render so closures always capture the latest prop values.
  // RNGH Gesture.Pan() retains global pointer capture so dragging never drops
  // even when the pointer moves outside the handle element.

  const centerGesture = Gesture.Pan()
    .minDistance(0)
    .onStart(() => {
      startOx.value = gridOffsetX;
      startOy.value = gridOffsetY;
    })
    .onUpdate((e) => {
      const newX = clamp(
        startOx.value + e.translationX / (cW * OFFSET_FRAC),
        -1,
        1,
      );
      const newY = clamp(
        startOy.value + e.translationY / (cH * OFFSET_FRAC),
        -1,
        1,
      );
      runOnJS(onGridOffsetChange)(
        Math.round(newX * 100) / 100,
        Math.round(newY * 100) / 100,
      );
    });

  const xArmGesture = Gesture.Pan()
    .minDistance(0)
    .onStart(() => {
      startH.value = hGap;
    })
    .onUpdate((e) => {
      const newGap = clamp(
        startH.value + e.translationX / (cW * ARM_FRAC),
        -0.75,
        MAX_SPREAD,
      );
      runOnJS(onHGapChange)(Math.round(newGap * 100) / 100);
    });

  const yArmGesture = Gesture.Pan()
    .minDistance(0)
    .onStart(() => {
      startV.value = vGap;
    })
    .onUpdate((e) => {
      const newGap = clamp(
        startV.value + e.translationY / (cW * ARM_FRAC),
        -0.75,
        MAX_SPREAD,
      );
      runOnJS(onVGapChange)(Math.round(newGap * 100) / 100);
    });

  const sizeGesture = Gesture.Pan()
    .minDistance(0)
    .onStart(() => {
      startSize.value = coverSize;
    })
    .onUpdate((e) => {
      // Handle sits at the bottom-right corner of the grid rect.
      // Dragging right or down = bigger rect = larger coverSize.
      // Scale: half the rect dimension corresponds to the full size range (0.6).
      const avgHalf = ((cW + cH) / 4) * GRID_FRAC;
      const newSize = clamp(
        startSize.value + (e.translationX + e.translationY) / 2 / avgHalf,
        0.4,
        1.5,
      );
      runOnJS(onCoverSizeChange)(Math.round(newSize * 100) / 100);
    });

  // ── Computed handle positions ─────────────────────────────────────────────

  const cx = cW / 2 + gridOffsetX * cW * OFFSET_FRAC;
  const cy = cH / 2 + gridOffsetY * cH * OFFSET_FRAC;

  const xTipX = cx + ARM_BASE + hGap * cW * ARM_FRAC;
  const xTipY = cy;

  const yTipX = cx;
  const yTipY = cy + ARM_BASE + vGap * cW * ARM_FRAC;

  // Dotted grid rect — centered at (cx, cy), scales with coverSize
  const rectW = coverSize * cW * GRID_FRAC;
  const rectH = coverSize * cH * GRID_FRAC;
  const rectL = cx - rectW / 2;
  const rectT = cy - rectH / 2;

  // Size handle rides the rect's bottom-right corner, so it rotates with it.
  const sizeCorner = rotateVector(rectW / 2, rectH / 2, coverRotation);

  // In scattered mode, handle scales outward from canvas center with coverSize
  const sCx = isGrid
    ? cx + sizeCorner.x
    : cW / 2 + (coverSize * cW * GRID_FRAC) / 2;
  const sCy = isGrid
    ? cy + sizeCorner.y
    : cH / 2 + (coverSize * cH * GRID_FRAC) / 2;

  // Rotate handle orbits the grid centre, starting directly above the rect.
  const rotArm = rotateVector(0, -(rectH / 2 + ROT_HANDLE_GAP), coverRotation);
  const rotX = cx + rotArm.x;
  const rotY = cy + rotArm.y;

  // Declared after the geometry above because reanimated worklets capture their
  // closure values at creation time, not at gesture time.
  const rotateGesture = Gesture.Pan()
    .minDistance(0)
    .onStart(() => {
      startRot.value = coverRotation;
      startHandleX.value = rotX;
      startHandleY.value = rotY;
      startAngleOffset.value = angleOf(rotX - cx, rotY - cy);
    })
    .onUpdate((e) => {
      const liveAngle = angleOf(
        startHandleX.value + e.translationX - cx,
        startHandleY.value + e.translationY - cy,
      );
      const next = clamp(
        startRot.value + (liveAngle - startAngleOffset.value),
        -ROT_MAX,
        ROT_MAX,
      );
      const snapped = Math.abs(next) <= ROT_SNAP ? 0 : next;
      runOnJS(onCoverRotationChange)(Math.round(snapped));
    });

  const pct = (v: number) => `${Math.round(v * 100)}%`;

  return (
    <View>
      {/* ── Canvas layer ────────────────────────────────────────────── */}
      <View style={{ width: cW, height: cH }}>
        <MiniPreview
          containerWidth={cW}
          aspectRatio={aspectRatio}
          coverSize={coverSize}
          hGap={hGap}
          vGap={vGap}
          gridOffsetX={gridOffsetX}
          gridOffsetY={gridOffsetY}
          layoutMode={layoutMode}
          coverRotation={coverRotation}
          {...miniProps}
        />

        {/* SVG overlay — arm line + anchor dot for scattered size handle */}
        {isScattered && (
          <Svg
            style={StyleSheet.absoluteFill}
            width={cW}
            height={cH}
            pointerEvents="none"
          >
            <Line
              x1={cW / 2}
              y1={cH / 2}
              x2={sCx}
              y2={sCy}
              stroke={`${COL_SIZE}99`}
              strokeWidth={2}
            />
            <Circle
              cx={cW / 2}
              cy={cH / 2}
              r={4}
              fill={`${COL_SIZE}55`}
              stroke={COL_SIZE}
              strokeWidth={1.5}
            />
          </Svg>
        )}

        {/* SVG overlay — dotted grid rect + connector lines (grid mode only) */}
        {isGrid && (
          <Svg
            style={StyleSheet.absoluteFill}
            width={cW}
            height={cH}
            pointerEvents="none"
          >
            {/* Dotted bounding rect representing the cover grid area */}
            <G transform={`rotate(${coverRotation} ${cx} ${cy})`}>
              <Rect
                x={rectL}
                y={rectT}
                width={rectW}
                height={rectH}
                rx={4}
                fill="rgba(59,130,246,0.06)"
                stroke="rgba(59,130,246,0.6)"
                strokeWidth={1.5}
                strokeDasharray="5,4"
              />
              {/* Faint grid lines inside the rect (2×2 quadrants) */}
              <Line
                x1={cx}
                y1={rectT}
                x2={cx}
                y2={rectT + rectH}
                stroke="rgba(59,130,246,0.3)"
                strokeWidth={1}
                strokeDasharray="4,4"
              />
              <Line
                x1={rectL}
                y1={cy}
                x2={rectL + rectW}
                y2={cy}
                stroke="rgba(59,130,246,0.3)"
                strokeWidth={1}
                strokeDasharray="4,4"
              />
            </G>
            {/* Rotate handle arm */}
            <Line
              x1={cx}
              y1={cy}
              x2={rotX}
              y2={rotY}
              stroke={`${COL_ROTATE}99`}
              strokeWidth={2}
              strokeDasharray="4,4"
            />
            {/* Arm connector lines */}
            <Line
              x1={cx}
              y1={cy}
              x2={xTipX}
              y2={xTipY}
              stroke="rgba(59,130,246,0.65)"
              strokeWidth={2}
            />
            <Line
              x1={cx}
              y1={cy}
              x2={yTipX}
              y2={yTipY}
              stroke="rgba(59,130,246,0.65)"
              strokeWidth={2}
            />
            {/* Crop boundary — shown once covers start hanging off the canvas */}
            {(hGap > 1 || vGap > 1) && (
              <Rect
                x={1}
                y={1}
                width={cW - 2}
                height={cH - 2}
                fill="none"
                stroke={`${COL_ROTATE}cc`}
                strokeWidth={2}
                strokeDasharray="8,5"
              />
            )}
          </Svg>
        )}

        {/* ── Centre handle — reposition grid ─────────────────────── */}
        {isGrid && (
          <GestureDetector gesture={centerGesture}>
            <View
              style={[
                hs.hitTarget,
                { left: cx - HIT_HALF, top: cy - HIT_HALF },
              ]}
            >
              <View style={[hs.circle, { borderColor: COL_POSITION }]}>
                <Ionicons name="move-outline" size={14} color={COL_POSITION} />
              </View>
              {(gridOffsetX !== 0 || gridOffsetY !== 0) && (
                <View
                  style={[hs.valueBubble, hs.bubbleLeft]}
                  pointerEvents="none"
                >
                  <Text style={hs.valueText}>
                    {`${gridOffsetX >= 0 ? "+" : ""}${Math.round(gridOffsetX * 100)}%`}
                    {"\n"}
                    {`${gridOffsetY >= 0 ? "+" : ""}${Math.round(gridOffsetY * 100)}%`}
                  </Text>
                </View>
              )}
            </View>
          </GestureDetector>
        )}

        {/* ── H-arm handle — horizontal spread (grid mode only) ────── */}
        {isGrid && (
          <GestureDetector gesture={xArmGesture}>
            <View
              style={[
                hs.hitTarget,
                { left: xTipX - HIT_HALF, top: xTipY - HIT_HALF },
              ]}
            >
              <View style={[hs.circle, { borderColor: COL_SPREAD }]}>
                <Ionicons
                  name="arrow-forward-outline"
                  size={14}
                  color={COL_SPREAD}
                />
              </View>
              <View
                style={[hs.valueBubble, hs.bubbleRight]}
                pointerEvents="none"
              >
                <Text style={hs.valueText}>H {pct(hGap)}</Text>
              </View>
            </View>
          </GestureDetector>
        )}

        {/* ── V-arm handle — vertical spread (grid mode only) ─────── */}
        {isGrid && (
          <GestureDetector gesture={yArmGesture}>
            <View
              style={[
                hs.hitTarget,
                { left: yTipX - HIT_HALF, top: yTipY - HIT_HALF },
              ]}
            >
              <View style={[hs.circle, { borderColor: COL_SPREAD }]}>
                <Ionicons
                  name="arrow-down-outline"
                  size={14}
                  color={COL_SPREAD}
                />
              </View>
              <View
                style={[hs.valueBubble, hs.bubbleLeft]}
                pointerEvents="none"
              >
                <Text style={hs.valueText}>V {pct(vGap)}</Text>
              </View>
            </View>
          </GestureDetector>
        )}

        {/* ── Size handle — grid rect corner (grid) or canvas corner (scattered) ── */}
        {(isGrid || isScattered) && (
          <GestureDetector gesture={sizeGesture}>
            <View
              style={[
                hs.hitTarget,
                { left: sCx - HIT_HALF, top: sCy - HIT_HALF },
              ]}
            >
              <View style={[hs.circle, { borderColor: COL_SIZE }]}>
                <Ionicons name="resize-outline" size={14} color={COL_SIZE} />
              </View>
              <View
                style={[hs.valueBubble, hs.bubbleRight]}
                pointerEvents="none"
              >
                <Text style={hs.valueText}>S {pct(coverSize)}</Text>
              </View>
            </View>
          </GestureDetector>
        )}

        {/* ── Rotate handle — orbits the grid centre (grid mode only) ─── */}
        {isGrid && (
          <GestureDetector gesture={rotateGesture}>
            <View
              style={[
                hs.hitTarget,
                { left: rotX - HIT_HALF, top: rotY - HIT_HALF },
              ]}
            >
              <View style={[hs.circle, { borderColor: COL_ROTATE }]}>
                <Ionicons name="sync-outline" size={14} color={COL_ROTATE} />
              </View>
              {coverRotation !== 0 && (
                <View
                  style={[hs.valueBubble, hs.bubbleRight]}
                  pointerEvents="none"
                >
                  <Text style={hs.valueText}>{coverRotation}°</Text>
                </View>
              )}
            </View>
          </GestureDetector>
        )}
      </View>

      {/* ── Hint strip ───────────────────────────────────────────────── */}
      {isGrid ? (
        <View style={hs.hintRow}>
          <HintChip color={COL_POSITION} icon="move-outline" label="Position" />
          <HintChip
            color={COL_SPREAD}
            icon="arrow-forward-outline"
            label="H spread"
          />
          <HintChip
            color={COL_SPREAD}
            icon="arrow-down-outline"
            label="V spread"
          />
          <HintChip color={COL_SIZE} icon="resize-outline" label="Size" />
          <HintChip color={COL_ROTATE} icon="sync-outline" label="Rotate" />
          {(hGap > 1 || vGap > 1) && (
            <HintChip
              color={COL_ROTATE}
              icon="crop-outline"
              label="Cropped at edge"
            />
          )}
        </View>
      ) : isScattered ? (
        <View style={hs.hintRow}>
          <HintChip color={COL_SIZE} icon="resize-outline" label="Size" />
        </View>
      ) : (
        <View style={hs.hintRow}>
          <Text style={hs.hintNote}>
            Switch to Grid mode to use canvas controls
          </Text>
        </View>
      )}
    </View>
  );
};

// ── HintChip ──────────────────────────────────────────────────────────────────

interface HintChipProps {
  color: string;
  icon: string;
  label: string;
}

const HintChip: React.FC<HintChipProps> = ({ color, icon, label }) => (
  <View style={hs.hintChip}>
    <Ionicons name={icon as any} size={11} color={color} />
    <Text style={[hs.hintLabel, { color }]}>{label}</Text>
  </View>
);

// ── Styles ────────────────────────────────────────────────────────────────────

const hs = StyleSheet.create({
  // Transparent touch-target wrapper — larger than the visible circle
  hitTarget: {
    position: "absolute",
    width: HIT_SIZE,
    height: HIT_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },
  // Visible circle
  circle: {
    width: VIS_SIZE,
    height: VIS_SIZE,
    borderRadius: VIS_HALF,
    borderWidth: 2,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 3,
    elevation: 5,
  },
  // Value bubble next to a handle
  valueBubble: {
    position: "absolute",
    backgroundColor: "rgba(0,0,0,0.65)",
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  bubbleRight: {
    left: HIT_HALF + VIS_HALF + 3,
    top: HIT_HALF - 9,
  },
  bubbleLeft: {
    right: HIT_HALF + VIS_HALF + 3,
    top: HIT_HALF - 9,
  },
  valueText: {
    fontSize: 10,
    color: "#fff",
    fontWeight: "600",
    lineHeight: 13,
  },
  // Hint strip below the canvas
  hintRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 6,
    paddingTop: 6,
    paddingBottom: 2,
  },
  hintChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 100,
    backgroundColor: "rgba(0,0,0,0.07)",
  },
  hintLabel: {
    fontSize: 10,
    fontWeight: "600",
  },
  hintNote: {
    fontSize: 10,
    color: "rgba(0,0,0,0.38)",
    fontStyle: "italic",
  },
});

export default GridControlsCanvas;
