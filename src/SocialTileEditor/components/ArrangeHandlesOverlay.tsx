/**
 * ArrangeHandlesOverlay
 *
 * Drag handles drawn over the tile canvas while the Covers mode is active:
 *
 *   move    — grid position      (grid layout)
 *   → / ↓   — horizontal / vertical spread (grid layout)
 *   resize  — cover size         (both layouts)
 *   rotate  — cover rotation     (grid layout)
 *
 * Gesture maths is carried over from SocialTileScreen's GridControlsCanvas so
 * the same values produce the same handle positions. This overlay is a sibling
 * of the captured canvas view, so handles never appear in an exported tile.
 */

import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { runOnJS, useSharedValue } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Circle, G, Line, Rect } from "react-native-svg";
import { useTheme } from "../../context/ThemeContext";
import { mixColour } from "../../components/ui/controlTokens";
import { SHADOWS } from "../../SocialTileScreen/DesignSystem";
import { useSocialTile } from "../../SocialTileScreen/context/SocialTileContext";
import { MAX_SPREAD } from "../../SocialTileScreen/components/CoverGrid";

const VIS_SIZE = 30;
const HIT_SIZE = 44;
const HIT_HALF = HIT_SIZE / 2;

/** Max grid-offset travel as a fraction of the canvas dimension. */
const OFFSET_FRAC = 0.28;
/** Arm length at zero spread, so the handle is always grabbable. */
const ARM_BASE = 20;
const ARM_FRAC = 0.26 / MAX_SPREAD;
/** Guide rect size relative to the canvas at coverSize = 1. */
const GRID_FRAC = 0.56;
const ROT_HANDLE_GAP = 26;
const ROT_MAX = 45;
const ROT_SNAP = 2;

const SCRIM = "rgba(0, 0, 0, 0.65)";
const ON_SCRIM = "#FFFFFF";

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

function angleOf(x: number, y: number) {
  "worklet";
  return (Math.atan2(y, x) * 180) / Math.PI;
}

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

const Handle: React.FC<{
  gesture: ReturnType<typeof Gesture.Pan>;
  x: number;
  y: number;
  colour: string;
  icon: IoniconName;
  label: string;
  value?: string;
  bubbleSide?: "left" | "right";
}> = ({ gesture, x, y, colour, icon, label, value, bubbleSide = "right" }) => {
  const { colours } = useTheme();
  return (
    <GestureDetector gesture={gesture}>
      <View
        accessibilityLabel={label}
        style={[styles.hitTarget, { left: x - HIT_HALF, top: y - HIT_HALF }]}
      >
        <View
          style={[
            styles.circle,
            SHADOWS.medium,
            { borderColor: colour, backgroundColor: colours.panelBackground },
          ]}
        >
          <Ionicons name={icon} size={14} color={colour} />
        </View>
        {value ? (
          <View
            pointerEvents="none"
            style={[
              styles.bubble,
              bubbleSide === "right" ? styles.bubbleRight : styles.bubbleLeft,
            ]}
          >
            <Text style={styles.bubbleText}>{value}</Text>
          </View>
        ) : null}
      </View>
    </GestureDetector>
  );
};

interface ArrangeHandlesOverlayProps {
  width: number;
  height: number;
}

const ArrangeHandlesOverlay: React.FC<ArrangeHandlesOverlayProps> = ({
  width: cW,
  height: cH,
}) => {
  const { colours } = useTheme();
  const {
    layoutMode,
    gridOffsetX,
    gridOffsetY,
    setGridOffsetX,
    setGridOffsetY,
    hGap,
    setHGap,
    vGap,
    setVGap,
    coverSize,
    setCoverSize,
    coverRotation,
    setCoverRotation,
  } = useSocialTile();

  const isGrid = layoutMode === "grid";
  const moveColour = colours.primary;
  const sizeColour = colours.humeGreen;
  const rotateColour = colours.tertiary;

  const startOx = useSharedValue(0);
  const startOy = useSharedValue(0);
  const startH = useSharedValue(0);
  const startV = useSharedValue(0);
  const startSize = useSharedValue(0);
  const startRot = useSharedValue(0);
  const startHandleX = useSharedValue(0);
  const startHandleY = useSharedValue(0);
  const startAngle = useSharedValue(0);

  const setOffset = (x: number, y: number) => {
    setGridOffsetX(x);
    setGridOffsetY(y);
  };

  // ── Geometry ──────────────────────────────────────────────────────────────
  const cx = isGrid ? cW / 2 + gridOffsetX * cW * OFFSET_FRAC : cW / 2;
  const cy = isGrid ? cH / 2 + gridOffsetY * cH * OFFSET_FRAC : cH / 2;

  const xTipX = cx + ARM_BASE + hGap * cW * ARM_FRAC;
  const yTipY = cy + ARM_BASE + vGap * cW * ARM_FRAC;

  const rectW = coverSize * cW * GRID_FRAC;
  const rectH = coverSize * cH * GRID_FRAC;

  const sizeCorner = rotateVector(
    rectW / 2,
    rectH / 2,
    isGrid ? coverRotation : 0,
  );
  const sizeX = cx + sizeCorner.x;
  const sizeY = cy + sizeCorner.y;

  const rotArm = rotateVector(0, -(rectH / 2 + ROT_HANDLE_GAP), coverRotation);
  const rotX = cx + rotArm.x;
  const rotY = cy + rotArm.y;

  // ── Gestures (recreated each render so worklets see current values) ───────
  const moveGesture = Gesture.Pan()
    .minDistance(0)
    .onStart(() => {
      startOx.value = gridOffsetX;
      startOy.value = gridOffsetY;
    })
    .onUpdate((e) => {
      const x = clamp(startOx.value + e.translationX / (cW * OFFSET_FRAC), -1, 1);
      const y = clamp(startOy.value + e.translationY / (cH * OFFSET_FRAC), -1, 1);
      runOnJS(setOffset)(Math.round(x * 100) / 100, Math.round(y * 100) / 100);
    });

  const hSpreadGesture = Gesture.Pan()
    .minDistance(0)
    .onStart(() => {
      startH.value = hGap;
    })
    .onUpdate((e) => {
      const gap = clamp(
        startH.value + e.translationX / (cW * ARM_FRAC),
        -0.75,
        MAX_SPREAD,
      );
      runOnJS(setHGap)(Math.round(gap * 100) / 100);
    });

  const vSpreadGesture = Gesture.Pan()
    .minDistance(0)
    .onStart(() => {
      startV.value = vGap;
    })
    .onUpdate((e) => {
      const gap = clamp(
        startV.value + e.translationY / (cW * ARM_FRAC),
        -0.75,
        MAX_SPREAD,
      );
      runOnJS(setVGap)(Math.round(gap * 100) / 100);
    });

  const sizeGesture = Gesture.Pan()
    .minDistance(0)
    .onStart(() => {
      startSize.value = coverSize;
    })
    .onUpdate((e) => {
      const avgHalf = ((cW + cH) / 4) * GRID_FRAC;
      const size = clamp(
        startSize.value + (e.translationX + e.translationY) / 2 / avgHalf,
        0.4,
        1.5,
      );
      runOnJS(setCoverSize)(Math.round(size * 100) / 100);
    });

  const rotateGesture = Gesture.Pan()
    .minDistance(0)
    .onStart(() => {
      startRot.value = coverRotation;
      startHandleX.value = rotX;
      startHandleY.value = rotY;
      startAngle.value = angleOf(rotX - cx, rotY - cy);
    })
    .onUpdate((e) => {
      const live = angleOf(
        startHandleX.value + e.translationX - cx,
        startHandleY.value + e.translationY - cy,
      );
      const next = clamp(
        startRot.value + (live - startAngle.value),
        -ROT_MAX,
        ROT_MAX,
      );
      runOnJS(setCoverRotation)(Math.round(Math.abs(next) <= ROT_SNAP ? 0 : next));
    });

  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const overflowing = isGrid && (hGap > 1 || vGap > 1);

  return (
    <View
      pointerEvents="box-none"
      style={[styles.overlay, { width: cW, height: cH }]}
    >
      <Svg
        style={StyleSheet.absoluteFill}
        width={cW}
        height={cH}
        pointerEvents="none"
      >
        <G transform={`rotate(${isGrid ? coverRotation : 0} ${cx} ${cy})`}>
          <Rect
            x={cx - rectW / 2}
            y={cy - rectH / 2}
            width={rectW}
            height={rectH}
            rx={4}
            fill={mixColour(moveColour, 6)}
            stroke={mixColour(isGrid ? moveColour : sizeColour, 70)}
            strokeWidth={1.5}
            strokeDasharray="5,4"
          />
        </G>
        {isGrid ? (
          <>
            <Line
              x1={cx}
              y1={cy}
              x2={rotX}
              y2={rotY}
              stroke={mixColour(rotateColour, 70)}
              strokeWidth={2}
              strokeDasharray="4,4"
            />
            <Line
              x1={cx}
              y1={cy}
              x2={xTipX}
              y2={cy}
              stroke={mixColour(moveColour, 70)}
              strokeWidth={2}
            />
            <Line
              x1={cx}
              y1={cy}
              x2={cx}
              y2={yTipY}
              stroke={mixColour(moveColour, 70)}
              strokeWidth={2}
            />
          </>
        ) : (
          <Circle cx={cx} cy={cy} r={4} fill={sizeColour} />
        )}
        {overflowing && (
          <Rect
            x={1}
            y={1}
            width={cW - 2}
            height={cH - 2}
            fill="none"
            stroke={rotateColour}
            strokeWidth={2}
            strokeDasharray="8,5"
          />
        )}
      </Svg>

      {isGrid && (
        <>
          <Handle
            gesture={moveGesture}
            x={cx}
            y={cy}
            colour={moveColour}
            icon="move-outline"
            label="Move covers"
            bubbleSide="left"
          />
          <Handle
            gesture={hSpreadGesture}
            x={xTipX}
            y={cy}
            colour={moveColour}
            icon="arrow-forward-outline"
            label="Horizontal spread"
            value={pct(hGap)}
          />
          <Handle
            gesture={vSpreadGesture}
            x={cx}
            y={yTipY}
            colour={moveColour}
            icon="arrow-down-outline"
            label="Vertical spread"
            value={pct(vGap)}
            bubbleSide="left"
          />
          <Handle
            gesture={rotateGesture}
            x={rotX}
            y={rotY}
            colour={rotateColour}
            icon="sync-outline"
            label="Rotate covers"
            value={coverRotation !== 0 ? `${coverRotation}°` : undefined}
          />
        </>
      )}
      <Handle
        gesture={sizeGesture}
        x={sizeX}
        y={sizeY}
        colour={sizeColour}
        icon="resize-outline"
        label="Cover size"
        value={pct(coverSize)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: { position: "absolute", left: 0, top: 0 },
  hitTarget: {
    position: "absolute",
    width: HIT_SIZE,
    height: HIT_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },
  circle: {
    width: VIS_SIZE,
    height: VIS_SIZE,
    borderRadius: VIS_SIZE / 2,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  bubble: {
    position: "absolute",
    top: HIT_HALF - 9,
    backgroundColor: SCRIM,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  bubbleRight: { left: HIT_HALF + VIS_SIZE / 2 + 3 },
  bubbleLeft: { right: HIT_HALF + VIS_SIZE / 2 + 3 },
  bubbleText: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: "600",
    color: ON_SCRIM,
  },
});

export default ArrangeHandlesOverlay;
