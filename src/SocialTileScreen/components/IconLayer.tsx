/**
 * IconLayer
 *
 * Renders the single image-icon overlay on the canvas.
 * Positioned with left:0/top:0 + translateX/Y (same web-safe pattern used in
 * TextLayer) so the element's available width is always the full canvas width
 * and text/image content never reflows near the right edge.
 *
 * z-index 4 → above cover images, below text labels (z-index 5+).
 */
import React from "react";
import { View, Image, StyleSheet } from "react-native";
import { IconSlot } from "../utils/textTileUtils";
import { BUILTIN_ICON_ASSET_MAP } from "../utils/iconAssets";

interface IconLayerProps {
  iconSlot: IconSlot;
  canvasWidth: number;
  canvasHeight: number;
}

const IconLayer: React.FC<IconLayerProps> = ({
  iconSlot,
  canvasWidth,
  canvasHeight,
}) => {
  if (!iconSlot.enabled) return null;

  const {
    imageUri,
    size,
    customX,
    customY,
    aspectRatio = 1,
    backgroundColor,
    backgroundOpacity = 0.6,
    defaultIconKey,
    rotation = 0,
  } = iconSlot;

  // Resolve source: prefer user-chosen URI, fall back to selected built-in asset.
  const builtinAsset: number =
    BUILTIN_ICON_ASSET_MAP[defaultIconKey ?? "icon1"] ??
    BUILTIN_ICON_ASSET_MAP["icon1"];
  const source: { uri: string } | number =
    imageUri != null ? { uri: imageUri } : builtinAsset;

  const w = size;
  const h = size / aspectRatio; // size is width; height = width ÷ (w/h ratio)
  const halfW = w / 2;
  const halfH = h / 2;

  // Pixel centre of the icon on the canvas.
  const cx = customX * canvasWidth;
  const cy = customY * canvasHeight;
  const radius = Math.min(w, h) * 0.12; // slightly rounded square

  const bgColor = backgroundColor
    ? backgroundColor +
      Math.round(backgroundOpacity * 255)
        .toString(16)
        .padStart(2, "0")
    : undefined;

  return (
    <View
      style={[
        styles.layer,
        { width: canvasWidth, height: canvasHeight },
        { pointerEvents: "none" },
      ]}
    >
      <View
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: w,
          height: h,
          borderRadius: radius,
          backgroundColor: bgColor,
          transform: [
            { translateX: cx - halfW },
            { translateY: cy - halfH },
            { rotate: `${rotation}deg` },
          ],
        }}
      >
        <Image
          source={source}
          style={{ width: w, height: h, borderRadius: radius }}
          resizeMode="contain"
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  layer: {
    position: "absolute",
    top: 0,
    left: 0,
    zIndex: 4,
  },
});

export default IconLayer;
