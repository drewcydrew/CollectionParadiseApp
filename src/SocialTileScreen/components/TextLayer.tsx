import React, { useRef, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { TextLabel } from "../hooks/useDrawingState";
import { StagedConfig } from "./TextLabelPanel";

// --- Types -------------------------------------------------------------------

interface LabelSize {
  width: number;
  height: number;
}

interface TextLayerProps {
  collageWidth: number;
  collageHeight: number;
  textLabels: TextLabel[];
  selectedTextLabelId: string | undefined;
  onUpdateTextLabel: (id: string, changes: Partial<TextLabel>) => void;
  onRemoveTextLabel: (id: string) => void;
  onSelectTextLabel: (id: string | undefined) => void;
  textModeActive: boolean;
  /** Staged config shown as a ghost while placing a new label */
  pendingLabel: StagedConfig | null;
  /** Called with canvas-space x/y when the user releases to confirm placement */
  onConfirmPlace: (x: number, y: number) => void;
}

// --- Constants ---------------------------------------------------------------

const DELETE_ICON_SIZE = 22;
const SELECTION_BORDER = 2;
const DRAG_THRESHOLD = 5;

// --- Component ---------------------------------------------------------------

const TextLayer: React.FC<TextLayerProps> = ({
  collageWidth,
  collageHeight,
  textLabels,
  selectedTextLabelId,
  onUpdateTextLabel,
  onRemoveTextLabel,
  onSelectTextLabel,
  textModeActive,
  pendingLabel,
  onConfirmPlace,
}) => {
  // Measured sizes so we can center each label on its x/y anchor
  const labelSizesRef = useRef<Map<string, LabelSize>>(new Map());
  const [, forceUpdate] = useState(0);

  const handleLabelLayout = useCallback(
    (id: string, width: number, height: number) => {
      const prev = labelSizesRef.current.get(id);
      if (!prev || prev.width !== width || prev.height !== height) {
        labelSizesRef.current.set(id, { width, height });
        forceUpdate((n) => n + 1);
      }
    },
    [],
  );

  // Ghost preview position for new-label placement
  const [ghostPos, setGhostPos] = useState<{ x: number; y: number } | null>(
    null,
  );
  const ghostSizeRef = useRef<LabelSize>({ width: 0, height: 0 });

  // Move-existing-label state
  const moveRef = useRef<{
    id: string;
    startPressX: number;
    startPressY: number;
    startLabelX: number;
    startLabelY: number;
    liveX: number;
    liveY: number;
    hasMoved: boolean;
  } | null>(null);

  const pressMode = useRef<"new" | "move" | null>(null);
  const mouseDownRef = useRef(false); // web only

  // --- Coordinate extraction (same as DrawingLayer) -------------------------
  const getCoordinates = useCallback((event: any): { x: number; y: number } => {
    if (Platform.OS === "web") {
      const target = event.currentTarget || event.target;
      const rect = target.getBoundingClientRect();
      const clientX = event.clientX ?? event.touches?.[0]?.clientX ?? 0;
      const clientY = event.clientY ?? event.touches?.[0]?.clientY ?? 0;
      return { x: clientX - rect.left, y: clientY - rect.top };
    }
    return {
      x: event.nativeEvent.locationX,
      y: event.nativeEvent.locationY,
    };
  }, []);

  // --- Hit-test -------------------------------------------------------------
  const hitTestLabel = useCallback(
    (cx: number, cy: number): TextLabel | null => {
      for (let i = textLabels.length - 1; i >= 0; i--) {
        const label = textLabels[i];
        const size = labelSizesRef.current.get(label.id);
        if (!size) continue;
        const halfW = size.width / 2;
        const halfH = size.height / 2;
        if (
          cx >= label.x - halfW &&
          cx <= label.x + halfW &&
          cy >= label.y - halfH &&
          cy <= label.y + halfH
        ) {
          return label;
        }
      }
      return null;
    },
    [textLabels],
  );

  // --- Core interaction logic -----------------------------------------------
  const handleInteractionStart = useCallback(
    (x: number, y: number) => {
      const hit = hitTestLabel(x, y);
      if (hit) {
        pressMode.current = "move";
        moveRef.current = {
          id: hit.id,
          startPressX: x,
          startPressY: y,
          startLabelX: hit.x,
          startLabelY: hit.y,
          liveX: hit.x,
          liveY: hit.y,
          hasMoved: false,
        };
        onSelectTextLabel(hit.id);
      } else if (pendingLabel && pendingLabel.text.trim()) {
        pressMode.current = "new";
        setGhostPos({ x, y });
      } else {
        onSelectTextLabel(undefined);
        setGhostPos(null);
        pressMode.current = null;
      }
    },
    [hitTestLabel, pendingLabel, onSelectTextLabel],
  );

  const handleInteractionMove = useCallback(
    (x: number, y: number) => {
      if (pressMode.current === "new") {
        setGhostPos({ x, y });
      } else if (pressMode.current === "move" && moveRef.current) {
        const dx = x - moveRef.current.startPressX;
        const dy = y - moveRef.current.startPressY;
        if (
          !moveRef.current.hasMoved &&
          Math.sqrt(dx * dx + dy * dy) >= DRAG_THRESHOLD
        ) {
          moveRef.current.hasMoved = true;
        }
        if (moveRef.current.hasMoved) {
          const newX = Math.max(
            0,
            Math.min(collageWidth, moveRef.current.startLabelX + dx),
          );
          const newY = Math.max(
            0,
            Math.min(collageHeight, moveRef.current.startLabelY + dy),
          );
          moveRef.current.liveX = newX;
          moveRef.current.liveY = newY;
          onUpdateTextLabel(moveRef.current.id, { x: newX, y: newY });
        }
      }
    },
    [collageWidth, collageHeight, onUpdateTextLabel],
  );

  const handleInteractionEnd = useCallback(
    (x: number, y: number) => {
      if (pressMode.current === "new") {
        onConfirmPlace(x, y);
        setGhostPos(null);
      } else if (pressMode.current === "move" && moveRef.current) {
        moveRef.current = null;
      }
      pressMode.current = null;
      mouseDownRef.current = false;
    },
    [onConfirmPlace],
  );

  // --- Web mouse handlers ---------------------------------------------------
  const handleMouseDown = useCallback(
    (event: any) => {
      if (!textModeActive || event.button !== 0) return;
      event.preventDefault();
      mouseDownRef.current = true;
      const { x, y } = getCoordinates(event);
      handleInteractionStart(x, y);
    },
    [textModeActive, getCoordinates, handleInteractionStart],
  );

  const handleMouseMove = useCallback(
    (event: any) => {
      if (!textModeActive || !mouseDownRef.current) return;
      event.preventDefault();
      const { x, y } = getCoordinates(event);
      handleInteractionMove(x, y);
    },
    [textModeActive, getCoordinates, handleInteractionMove],
  );

  const handleMouseUp = useCallback(
    (event: any) => {
      if (!textModeActive || !mouseDownRef.current) return;
      event.preventDefault();
      const { x, y } = getCoordinates(event);
      handleInteractionEnd(x, y);
    },
    [textModeActive, getCoordinates, handleInteractionEnd],
  );

  const handleMouseLeave = useCallback(
    (event: any) => {
      if (!textModeActive || !mouseDownRef.current) return;
      const { x, y } = getCoordinates(event);
      handleInteractionEnd(x, y);
    },
    [textModeActive, getCoordinates, handleInteractionEnd],
  );

  // --- Native touch handlers ------------------------------------------------
  const handleTouchStart = useCallback(
    (event: any) => {
      if (Platform.OS === "web" || !textModeActive) return;
      const { x, y } = getCoordinates(event);
      handleInteractionStart(x, y);
    },
    [textModeActive, getCoordinates, handleInteractionStart],
  );

  const handleTouchMove = useCallback(
    (event: any) => {
      if (Platform.OS === "web" || !textModeActive) return;
      const { x, y } = getCoordinates(event);
      handleInteractionMove(x, y);
    },
    [textModeActive, getCoordinates, handleInteractionMove],
  );

  const handleTouchEnd = useCallback(
    (event: any) => {
      if (Platform.OS === "web" || !textModeActive) return;
      const { x, y } = getCoordinates(event);
      handleInteractionEnd(x, y);
    },
    [textModeActive, getCoordinates, handleInteractionEnd],
  );

  const isSelected = (id: string) =>
    textModeActive && id === selectedTextLabelId;

  // --- Render ---------------------------------------------------------------
  return (
    <View
      style={[
        styles.layer,
        {
          width: collageWidth,
          height: collageHeight,
          pointerEvents: textModeActive ? "auto" : "none",
        },
      ]}
      {...(textModeActive &&
        Platform.OS !== "web" && {
          onTouchStart: handleTouchStart,
          onTouchMove: handleTouchMove,
          onTouchEnd: handleTouchEnd,
        })}
      {...(textModeActive &&
        Platform.OS === "web" && {
          onMouseDown: handleMouseDown,
          onMouseMove: handleMouseMove,
          onMouseUp: handleMouseUp,
          onMouseLeave: handleMouseLeave,
        })}
      {...(Platform.OS === "web" && {
        style: {
          ...styles.layer,
          width: collageWidth,
          height: collageHeight,
          pointerEvents: textModeActive ? "auto" : "none",
          cursor: textModeActive ? "crosshair" : "default",
          zIndex: textModeActive ? 100 : 5,
        } as any,
      })}
    >
      {/* Placed labels */}
      {textLabels.map((label) => {
        const size = labelSizesRef.current.get(label.id);
        const halfW = size ? size.width / 2 : 0;
        const halfH = size ? size.height / 2 : 0;

        const bgColor =
          label.backgroundColor !== null
            ? hexWithOpacity(label.backgroundColor, label.backgroundOpacity)
            : "transparent";

        const selected = isSelected(label.id);

        return (
          <View
            key={label.id}
            style={[
              styles.labelWrapper,
              {
                // Use left:0/top:0 + translateX/Y so the element's available
                // width is always the full canvas width. On web, `left: X` with
                // no explicit width causes the browser to constrain the element
                // to `containerWidth - X` px, wrapping text near the right edge.
                left: 0,
                top: 0,
                transform: [
                  { translateX: label.x - halfW },
                  { translateY: label.y - halfH },
                  { rotate: `${label.rotation}deg` },
                ],
                zIndex: selected ? 10 : 5,
                pointerEvents: "none",
              },
            ]}
          >
            <View
              onLayout={(e) =>
                handleLabelLayout(
                  label.id,
                  e.nativeEvent.layout.width,
                  e.nativeEvent.layout.height,
                )
              }
              style={[
                styles.labelBody,
                {
                  backgroundColor: bgColor,
                  padding: label.padding,
                  borderRadius: label.borderRadius,
                  borderWidth: selected ? SELECTION_BORDER : 0,
                  borderColor: selected ? "#4A90E2" : "transparent",
                  borderStyle: "dashed",
                },
              ]}
            >
              <Text
                style={[
                  styles.labelText,
                  {
                    fontSize: label.fontSize,
                    color: label.color,
                    fontFamily:
                      label.fontWeight === "bold"
                        ? "GothamRounded-Bold"
                        : label.fontWeight === "italic"
                          ? "GothamRounded-BookItalic"
                          : "GothamRounded-Book",
                  },
                ]}
              >
                {label.text}
              </Text>
            </View>

            {selected && size && (
              <TouchableOpacity
                style={[
                  styles.deleteButton,
                  { top: -DELETE_ICON_SIZE / 2, right: -DELETE_ICON_SIZE / 2 },
                ]}
                onPress={() => {
                  onRemoveTextLabel(label.id);
                  onSelectTextLabel(undefined);
                }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons
                  name="close-circle"
                  size={DELETE_ICON_SIZE}
                  color="#E53935"
                />
              </TouchableOpacity>
            )}
          </View>
        );
      })}

      {/* Ghost preview for new-label placement */}
      {ghostPos && pendingLabel && pendingLabel.text.trim() !== "" && (
        <View
          onLayout={(e) => {
            ghostSizeRef.current = {
              width: e.nativeEvent.layout.width,
              height: e.nativeEvent.layout.height,
            };
          }}
          style={[
            styles.labelWrapper,
            styles.ghostWrapper,
            {
              left: 0,
              top: 0,
              transform: [
                { translateX: ghostPos.x - ghostSizeRef.current.width / 2 },
                { translateY: ghostPos.y - ghostSizeRef.current.height / 2 },
              ],
              zIndex: 20,
              pointerEvents: "none",
            },
          ]}
        >
          <View
            style={[
              styles.labelBody,
              {
                backgroundColor: pendingLabel.backgroundEnabled
                  ? hexWithOpacity(
                      pendingLabel.backgroundColor,
                      pendingLabel.backgroundOpacity,
                    )
                  : "transparent",
                padding: pendingLabel.padding,
                borderRadius: pendingLabel.borderRadius,
                borderWidth: SELECTION_BORDER,
                borderColor: "#4A90E2",
                borderStyle: "dashed",
              },
            ]}
          >
            <Text
              style={[
                styles.labelText,
                {
                  fontSize: pendingLabel.fontSize,
                  color: pendingLabel.color,
                  fontFamily:
                    pendingLabel.fontWeight === "bold"
                      ? "GothamRounded-Bold"
                      : pendingLabel.fontWeight === "italic"
                        ? "GothamRounded-BookItalic"
                        : "GothamRounded-Book",
                },
              ]}
            >
              {pendingLabel.text}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
};

// --- Helpers -----------------------------------------------------------------

function hexWithOpacity(hex: string, opacity: number): string {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return hex;
  return `rgba(${parseInt(result[1], 16)},${parseInt(result[2], 16)},${parseInt(result[3], 16)},${opacity})`;
}

// --- Styles ------------------------------------------------------------------

const styles = StyleSheet.create({
  layer: {
    position: "absolute",
    top: 0,
    left: 0,
  },
  labelWrapper: {
    position: "absolute",
  },
  ghostWrapper: {
    opacity: 0.65,
  },
  labelBody: {
    alignSelf: "flex-start",
  },
  labelText: {
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  deleteButton: {
    position: "absolute",
    zIndex: 20,
  },
});

export default TextLayer;
