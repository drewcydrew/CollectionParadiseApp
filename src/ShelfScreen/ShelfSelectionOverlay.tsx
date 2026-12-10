import React, { useMemo, useRef } from "react";
import {
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type ViewStyle,
} from "react-native";

type Rect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type ThemeColours = {
  primary: string;
  background: string;
};

interface ShelfSelectionOverlayProps {
  cropRect: Rect;
  frameWidth: number;
  frameHeight: number;
  minCropSize: number;
  colours: ThemeColours;
  enabled: boolean;
  onCropRectChange: (next: Rect) => void;
}

const RESIZE_HANDLE_SIZE = 36;
const RESIZE_HIT_AREA = 48;
const MOVE_LOG_INTERVAL_MS = 120;

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(value, max));

type WebInteractionStyle = ViewStyle & { touchAction?: string };

const ShelfSelectionOverlay: React.FC<ShelfSelectionOverlayProps> = ({
  cropRect,
  frameWidth,
  frameHeight,
  minCropSize,
  colours,
  enabled,
  onCropRectChange,
}) => {
  const cropRectRef = useRef(cropRect);
  const gestureStartRectRef = useRef(cropRect);
  const gestureModeRef = useRef<"move" | "resize">("move");
  const lastMoveLogTimeRef = useRef(0);
  cropRectRef.current = cropRect;

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => enabled,
        onStartShouldSetPanResponderCapture: () => {
          if (__DEV__) {
            console.log("[ShelfSelection] touch capture requested", {
              enabled,
              frame: { width: frameWidth, height: frameHeight },
            });
          }
          return enabled;
        },
        onMoveShouldSetPanResponder: () => enabled,
        onMoveShouldSetPanResponderCapture: () => enabled,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (event: GestureResponderEvent) => {
          const origin = cropRectRef.current;
          const { locationX, locationY } = event.nativeEvent;
          const handleStartX = origin.x + origin.width - RESIZE_HIT_AREA;
          const handleStartY = origin.y + origin.height - RESIZE_HIT_AREA;

          gestureStartRectRef.current = origin;
          gestureModeRef.current =
            locationX >= handleStartX &&
            locationY >= handleStartY &&
            locationX <= origin.x + origin.width + RESIZE_HIT_AREA / 2 &&
            locationY <= origin.y + origin.height + RESIZE_HIT_AREA / 2
              ? "resize"
              : "move";
          lastMoveLogTimeRef.current = 0;

          if (__DEV__) {
            console.log("[ShelfSelection] touch granted", {
              platform: Platform.OS,
              target: gestureModeRef.current,
              point: { x: locationX, y: locationY },
              bounds: origin,
            });
          }
        },
        onPanResponderMove: (_, gestureState) => {
          if (!enabled) return;

          const origin = gestureStartRectRef.current;
          let nextRect: Rect;
          if (gestureModeRef.current === "resize") {
            const maxWidth = Math.max(0, frameWidth - origin.x);
            const maxHeight = Math.max(0, frameHeight - origin.y);
            nextRect = {
              ...origin,
              width: clamp(
                origin.width + gestureState.dx,
                Math.min(minCropSize, maxWidth),
                maxWidth,
              ),
              height: clamp(
                origin.height + gestureState.dy,
                Math.min(minCropSize, maxHeight),
                maxHeight,
              ),
            };
          } else {
            nextRect = {
              ...origin,
              x: clamp(
                origin.x + gestureState.dx,
                0,
                Math.max(0, frameWidth - origin.width),
              ),
              y: clamp(
                origin.y + gestureState.dy,
                0,
                Math.max(0, frameHeight - origin.height),
              ),
            };
          }

          onCropRectChange(nextRect);

          const now = Date.now();
          if (
            __DEV__ &&
            now - lastMoveLogTimeRef.current >= MOVE_LOG_INTERVAL_MS
          ) {
            lastMoveLogTimeRef.current = now;
            console.log("[ShelfSelection] gesture move", {
              target: gestureModeRef.current,
              delta: { x: gestureState.dx, y: gestureState.dy },
              bounds: nextRect,
            });
          }
        },
        onPanResponderRelease: (_, gestureState) => {
          if (__DEV__) {
            console.log("[ShelfSelection] gesture released", {
              target: gestureModeRef.current,
              delta: { x: gestureState.dx, y: gestureState.dy },
              bounds: cropRectRef.current,
            });
          }
        },
        onPanResponderTerminate: () => {
          if (__DEV__) {
            console.log("[ShelfSelection] gesture terminated", {
              target: gestureModeRef.current,
              bounds: cropRectRef.current,
            });
          }
        },
      }),
    [enabled, frameHeight, frameWidth, minCropSize, onCropRectChange],
  );

  return (
    <View
      {...responder.panHandlers}
      pointerEvents={enabled ? "auto" : "none"}
      style={[
        styles.touchSurface,
        enabled && Platform.OS === "web" ? styles.webTouchSurface : null,
      ]}
      accessibilityRole="adjustable"
      accessibilityLabel="Selected image area. Drag to move; drag the lower-right handle to resize."
    >
      <View
        pointerEvents="none"
        style={[
          styles.selectionRect,
          {
            left: cropRect.x,
            top: cropRect.y,
            width: cropRect.width,
            height: cropRect.height,
            borderColor: colours.primary,
          },
        ]}
      >
        <Text
          style={[
            styles.selectionLabel,
            {
              backgroundColor: colours.primary,
              color: colours.background,
            },
          ]}
        >
          Selected Area
        </Text>
      </View>

      <View
        pointerEvents="none"
        style={[
          styles.resizeHandle,
          {
            left: cropRect.x + cropRect.width - RESIZE_HANDLE_SIZE / 2,
            top: cropRect.y + cropRect.height - RESIZE_HANDLE_SIZE / 2,
            backgroundColor: colours.primary,
            borderColor: colours.background,
          },
        ]}
      >
        <View style={styles.resizeGrip} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  touchSurface: {
    ...StyleSheet.absoluteFillObject,
  },
  webTouchSurface: {
    cursor: "pointer",
    touchAction: "none",
  } as WebInteractionStyle,
  selectionRect: {
    position: "absolute",
    borderWidth: 2,
  },
  selectionLabel: {
    position: "absolute",
    top: -22,
    left: -1,
    fontSize: 11,
    fontWeight: "600",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  resizeHandle: {
    position: "absolute",
    width: RESIZE_HANDLE_SIZE,
    height: RESIZE_HANDLE_SIZE,
    borderRadius: RESIZE_HANDLE_SIZE / 2,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  resizeGrip: {
    width: 12,
    height: 12,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: "#FFFFFF",
    transform: [{ rotate: "-45deg" }],
  },
});

export default ShelfSelectionOverlay;
