import React, { useMemo } from "react";
import {
  StyleSheet,
  View,
  Image,
  ActivityIndicator,
  TouchableOpacity,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Svg, Rect } from "react-native-svg";
import { Layout, LayoutMode, ScatteredOptions } from "./LayoutSelector";

// ─── Frame preset ───────────────────────────────────────────────────────────────────
export type FramePreset = "none" | "solid" | "glow";

// ─── Grid spread range ──────────────────────────────────────────────────────────────

/** Upper bound of hGap / vGap. Values above 1 push the outer covers off the canvas. */
export const MAX_SPREAD = 1.4;

/** How far past the canvas edge an outer cover may sit at MAX_SPREAD, as a fraction of its own size. */
export const COVER_BLEED_FRAC = 0.6;

interface ResolvedFrame {
  bw: number;
  bc: string;
  bs: "solid" | "dashed" | "dotted";
  radius: number;
  glowShadow?: {
    boxShadow?: string;
    shadowColor: string;
    shadowOffset: { width: number; height: number };
    shadowOpacity: number;
    shadowRadius: number;
    elevation: number;
  };
}

const resolveFrame = (
  preset: FramePreset,
  userColor: string,
  userBorderWidth: number,
  userRadius: number,
): ResolvedFrame => {
  switch (preset) {
    case "solid":
      return {
        bw: userBorderWidth,
        bc: userColor,
        bs: "solid",
        radius: userRadius,
      };
    case "glow": {
      const spreadRadius = Math.max(4, userBorderWidth * 2.5);
      return {
        bw: 0,
        bc: userColor,
        bs: "solid",
        radius: userRadius,
        glowShadow:
          Platform.OS === "web"
            ? {
                boxShadow: `0 0 ${spreadRadius}px ${userColor}`,
                shadowColor: userColor,
                shadowOffset: { width: 0, height: 0 },
                shadowOpacity: 0,
                shadowRadius: 0,
                elevation: 0,
              }
            : {
                shadowColor: userColor,
                shadowOffset: { width: 0, height: 0 },
                shadowOpacity: 0.9,
                shadowRadius: spreadRadius,
                elevation: Math.round(spreadRadius),
              },
      };
    }
    default: // "none"
      return { bw: 0, bc: userColor, bs: "solid", radius: userRadius };
  }
};

// Import types for cached images and preview states
interface CachedImage {
  originalUrl: string;
  localUrl: string;
  failed?: boolean;
}

interface PreviewImageState {
  loaded: boolean;
  failed: boolean;
  dimensions?: { width: number; height: number };
}

interface CoverGridProps {
  selectedLayout: Layout;
  selectedCovers: string[];
  collageWidth: number;
  collageHeight: number;
  coverSize: number;
  layoutMode: LayoutMode;
  scatteredOptions?: ScatteredOptions;
  hGap?: number;
  vGap?: number;
  gridOffsetX?: number;
  gridOffsetY?: number;
  borderWidth: number;
  borderColor: string;
  borderStyle: "solid" | "dashed" | "dotted";
  framePreset?: FramePreset;
  coverBorderRadius?: number;
  shuffleKey: number;
  /** Global rotation degrees applied uniformly to all grid-mode covers. */
  coverRotation?: number;
  cachedImages: Map<string, CachedImage>;
  downloadingImages: Set<string>;
  previewImageStates: Map<string, PreviewImageState>;
  onPreviewImageLoad?: (coverUrl: string, success: boolean) => void;
  style?: any;
}

// Helper function to calculate actual rendered image size with resizeMode="contain"
const calculateImageSize = (
  containerWidth: number,
  containerHeight: number,
  imageAspectRatio: number = 400 / 260,
) => {
  // Ensure valid inputs
  if (containerWidth <= 0 || containerHeight <= 0 || imageAspectRatio <= 0) {
    return {
      width: containerWidth,
      height: containerHeight,
      x: 0,
      y: 0,
    };
  }

  const containerAspectRatio = containerWidth / containerHeight;
  let actualWidth, actualHeight;

  // Convert imageAspectRatio (height/width) to width/height for proper comparison
  const imageWidthToHeightRatio = 1 / imageAspectRatio;

  if (imageWidthToHeightRatio > containerAspectRatio) {
    // Image is wider relative to its height than the container - fit by width
    actualWidth = containerWidth;
    actualHeight = containerWidth * imageAspectRatio; // width * (height/width) = height
  } else {
    // Image is taller relative to its width than the container - fit by height
    actualHeight = containerHeight;
    actualWidth = containerHeight / imageAspectRatio; // height / (height/width) = width
  }

  // Ensure calculated dimensions don't exceed container
  actualWidth = Math.min(actualWidth, containerWidth);
  actualHeight = Math.min(actualHeight, containerHeight);

  // Apply small adjustments to account for image rendering padding/spacing
  const paddingAdjustment = 2; // Small adjustment for tighter fit
  actualWidth = Math.max(0, actualWidth - paddingAdjustment);
  actualHeight = Math.max(0, actualHeight - paddingAdjustment);

  return {
    width: actualWidth,
    height: actualHeight,
    x: (containerWidth - actualWidth) / 2,
    y: (containerHeight - actualHeight) / 2,
  };
};

// Component to render dashed/dotted borders using SVG for cross-platform compatibility
const BorderOverlay: React.FC<{
  width: number;
  height: number;
  borderWidth: number;
  borderColor: string;
  borderStyle: "solid" | "dashed" | "dotted";
  borderRadius?: number;
}> = ({
  width,
  height,
  borderWidth,
  borderColor,
  borderStyle,
  borderRadius = 4,
}) => {
  if (borderWidth <= 0 || borderStyle === "solid") return null;

  // Calculate stroke dash array for dashed and dotted borders
  const getDashArray = () => {
    if (borderStyle === "dashed") {
      return `${borderWidth * 3} ${borderWidth * 2}`; // 3:2 ratio for dashes
    } else if (borderStyle === "dotted") {
      return `${borderWidth} ${borderWidth}`; // 1:1 ratio for dots
    }
    return undefined;
  };

  return (
    <Svg
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: width + borderWidth * 2,
        height: height + borderWidth * 2,
        pointerEvents: "none",
      }}
      width={width + borderWidth * 2}
      height={height + borderWidth * 2}
    >
      <Rect
        x={borderWidth / 2}
        y={borderWidth / 2}
        width={width}
        height={height}
        fill="transparent"
        stroke={borderColor}
        strokeWidth={borderWidth}
        strokeDasharray={getDashArray()}
        rx={borderRadius}
        ry={borderRadius}
      />
    </Svg>
  );
};

const CoverGrid: React.FC<CoverGridProps> = ({
  selectedLayout,
  selectedCovers,
  collageWidth,
  collageHeight,
  coverSize,
  layoutMode,
  scatteredOptions = { randomSize: true, randomRotation: true },
  hGap = 0,
  vGap = 0,
  gridOffsetX = 0,
  gridOffsetY = 0,
  borderWidth,
  borderColor,
  borderStyle,
  framePreset = "none",
  coverBorderRadius = 4,
  shuffleKey,
  coverRotation = 0,
  cachedImages,
  downloadingImages,
  previewImageStates,
  onPreviewImageLoad,
  style,
}) => {
  // Calculate grid layout — cover size is INDEPENDENT of spread values
  const gridLayout = useMemo(() => {
    if (layoutMode === "scattered") return null;

    const { rows, cols } = selectedLayout;
    const padding = 8;

    const availableWidth = collageWidth - padding * 2;
    const availableHeight = collageHeight - padding * 2;

    // ── Cover size: sized from full cells, never affected by spread ──────
    const cellWidth = availableWidth / cols;
    const cellHeight = availableHeight / rows;
    const bookAspectRatio = 400 / 260;

    // Allow a small amount of intentional overlap at the upper end of the size
    // range, without making the whole grid feel overly compressed.
    const overlapBoost = coverSize > 1 ? 1 + (coverSize - 1) * 0.2 : 1;
    let actualCoverWidth = cellWidth * coverSize * overlapBoost;
    let actualCoverHeight = actualCoverWidth * bookAspectRatio;

    if (actualCoverHeight > cellHeight * coverSize * overlapBoost) {
      actualCoverHeight = cellHeight * coverSize * overlapBoost;
      actualCoverWidth = actualCoverHeight / bookAspectRatio;
    }

    // Use a direct signed spacing model:
    //  - negative values shrink the gap toward overlap
    //  - zero keeps cover edges touching
    //  - positive values increase the gap between adjacent covers
    const spreadH = Math.max(-1, Math.min(MAX_SPREAD, hGap));
    const spreadV = Math.max(-1, Math.min(MAX_SPREAD, vGap));

    const stepH = actualCoverWidth * (1 + spreadH * 0.9);
    const stepV = actualCoverHeight * (1 + spreadV * 0.9);

    const totalCoverW =
      cols * actualCoverWidth +
      Math.max(0, cols - 1) * (stepH - actualCoverWidth);
    const totalCoverH =
      rows * actualCoverHeight +
      Math.max(0, rows - 1) * (stepV - actualCoverHeight);
    const originH =
      padding + (availableWidth - totalCoverW) / 2 + actualCoverWidth / 2;
    const originV =
      padding + (availableHeight - totalCoverH) / 2 + actualCoverHeight / 2;

    const positions = [];

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const index = row * cols + col;
        if (index >= selectedCovers.length) break;

        const cx = originH + col * stepH;
        const cy = originV + row * stepV;

        positions.push({
          x: cx - actualCoverWidth / 2,
          y: cy - actualCoverHeight / 2,
          width: actualCoverWidth,
          height: actualCoverHeight,
          rotation: coverRotation,
        });
      }
    }

    // ── Centrepoint offset: translate the whole group within the available canvas ──
    if (gridOffsetX !== 0 || gridOffsetY !== 0) {
      const groupMinX = Math.min(...positions.map((p) => p.x));
      const groupMaxX = Math.max(...positions.map((p) => p.x + p.width));
      const groupMinY = Math.min(...positions.map((p) => p.y));
      const groupMaxY = Math.max(...positions.map((p) => p.y + p.height));

      const maxShiftRight = Math.max(0, collageWidth - padding - groupMaxX);
      const maxShiftLeft = Math.max(0, groupMinX - padding);
      const maxShiftDown = Math.max(0, collageHeight - padding - groupMaxY);
      const maxShiftUp = Math.max(0, groupMinY - padding);
      const shiftH =
        gridOffsetX >= 0
          ? gridOffsetX * maxShiftRight
          : gridOffsetX * maxShiftLeft;
      const shiftV =
        gridOffsetY >= 0
          ? gridOffsetY * maxShiftDown
          : gridOffsetY * maxShiftUp;
      for (const pos of positions) {
        pos.x += shiftH;
        pos.y += shiftV;
      }
    }

    return positions;
  }, [
    selectedLayout,
    collageWidth,
    collageHeight,
    coverSize,
    hGap,
    vGap,
    gridOffsetX,
    gridOffsetY,
    selectedCovers.length,
    layoutMode,
    coverRotation,
  ]);

  // Generate scattered positions — stratified jitter grid for even distribution
  const scatteredPositions = useMemo(() => {
    if (layoutMode !== "scattered") return [];

    const n = selectedCovers.length;
    if (n === 0) return [];

    const padding = 12;
    const bookAspectRatio = 400 / 260;

    // Seed only from shuffleKey so "Shuffle covers" never moves covers
    const stableSeed = shuffleKey.toString();
    let seedValue = 0;
    for (let i = 0; i < stableSeed.length; i++) {
      seedValue = (seedValue * 31 + stableSeed.charCodeAt(i)) % 2147483647;
    }

    const seededRandom = (seed: number) => {
      const x = Math.sin(seed) * 10000;
      return x - Math.floor(x);
    };

    // Divide canvas into a grid of cells proportional to canvas aspect ratio
    const canvasAspect = collageWidth / collageHeight;
    const cols = Math.ceil(Math.sqrt(n * canvasAspect));
    const rows = Math.ceil(n / cols);
    const totalCells = cols * rows;
    const cellW = (collageWidth - padding * 2) / cols;
    const cellH = (collageHeight - padding * 2) / rows;

    // Cover base size fills ~75% of a cell; scaled by the coverSize slider
    const baseWidth = cellW * 0.75 * coverSize;
    const baseHeight = baseWidth * bookAspectRatio;

    // Fisher-Yates shuffle of cell indices so cover order is randomised
    const cellIndices = Array.from({ length: totalCells }, (_, k) => k);
    for (let k = totalCells - 1; k > 0; k--) {
      const j = Math.floor(seededRandom(seedValue + k * 17 + 3) * (k + 1));
      [cellIndices[k], cellIndices[j]] = [cellIndices[j], cellIndices[k]];
    }

    const positions = [];

    for (let i = 0; i < n; i++) {
      const cellIndex = cellIndices[i];
      const cellCol = cellIndex % cols;
      const cellRow = Math.floor(cellIndex / cols);
      const cellOriginX = padding + cellCol * cellW;
      const cellOriginY = padding + cellRow * cellH;

      // Size variation: ±20% around base (0.8–1.2×)
      const sizeVariation = scatteredOptions.randomSize
        ? 0.8 + seededRandom(seedValue + i * 100) * 0.4
        : 1;
      const width = baseWidth * sizeVariation;
      const height = baseHeight * sizeVariation;

      // Jitter within the cell's available slack
      const slackX = Math.max(0, cellW - width);
      const slackY = Math.max(0, cellH - height);
      const x = cellOriginX + seededRandom(seedValue + i * 200) * slackX;
      const y = cellOriginY + seededRandom(seedValue + i * 300) * slackY;

      const rotationRange = scatteredOptions.rotationRange ?? 15;
      const rotation = scatteredOptions.randomRotation
        ? (seededRandom(seedValue + i * 400) - 0.5) * rotationRange * 2
        : 0;

      positions.push({ x, y, width, height, rotation });
    }

    return positions;
  }, [
    layoutMode,
    selectedCovers,
    collageWidth,
    collageHeight,
    coverSize,
    shuffleKey,
    scatteredOptions.randomSize,
    scatteredOptions.randomRotation,
    scatteredOptions.rotationRange,
  ]);

  const positions =
    layoutMode === "scattered" ? scatteredPositions : gridLayout;

  if (!positions) return null;

  return (
    <View style={[styles.coverGrid, style]}>
      {selectedCovers.map((coverUrl, index) => {
        if (index >= positions.length) return null;

        const position = positions[index];
        const isDownloading = downloadingImages.has(coverUrl);
        const cachedImage = cachedImages.get(coverUrl);
        const previewState = previewImageStates.get(coverUrl);

        // Prefer the blob URL when available (web: enables html2canvas capture).
        const imageSource =
          cachedImage?.localUrl && !cachedImage.failed
            ? cachedImage.localUrl
            : coverUrl;

        // Server-measured dimensions are the only reliable source; fall back to
        // a typical book ratio while the metadata request is in flight.
        const dims = previewState?.dimensions;
        const imageAspectRatio =
          dims && dims.width > 0 && dims.height > 0
            ? dims.height / dims.width
            : 1.3;

        const actualImageSize = calculateImageSize(
          position.width,
          position.height,
          imageAspectRatio,
        );

        // Frame (border/radius/glow) hugs the actual rendered image bounds.
        const frameBox = actualImageSize;

        // Resolve frame preset
        const frame = resolveFrame(
          framePreset,
          borderColor,
          borderWidth,
          coverBorderRadius,
        );

        // Use SVG overlay for dashed and dotted borders
        const needsSvgBorder = frame.bw > 0 && frame.bs !== "solid";

        // Show spinner while the fetch is in-flight or we're still waiting for
        // the first cachedImages entry on web.
        const shouldShowLoading =
          isDownloading || (!cachedImage && Platform.OS === "web");

        return (
          <View
            key={`cover-${index}`}
            style={[
              styles.coverContainer,
              {
                left: position.x,
                top: position.y,
                width: position.width,
                height: position.height,
                transform: [{ rotate: `${position.rotation}deg` }],
              },
            ]}
          >
            {/* Frame box — sized to the actual visible image bounds, carries radius/glow/border */}
            <View
              style={{
                position: "absolute",
                left: frameBox.x,
                top: frameBox.y,
                width: frameBox.width,
                height: frameBox.height,
                borderRadius: frame.radius,
                ...(frame.glowShadow ?? {}),
              }}
            >
              {/* Image positioned to fill the frame box completely */}
              <View
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  width: frameBox.width,
                  height: frameBox.height,
                  borderRadius: frame.radius,
                  overflow: "hidden",
                }}
              >
                <Image
                  source={{ uri: imageSource }}
                  style={[styles.coverImage, { borderRadius: frame.radius }]}
                  resizeMode="contain"
                  onLoad={() => onPreviewImageLoad?.(coverUrl, true)}
                  onError={() => onPreviewImageLoad?.(coverUrl, false)}
                  {...(Platform.OS === "web" && {
                    crossOrigin: "anonymous",
                    loading: "eager",
                    decoding: "async",
                  })}
                />
                {/* Show loading overlay only when actually needed */}
                {shouldShowLoading && (
                  <View style={styles.loadingOverlay}>
                    <ActivityIndicator size="small" color="#fff" />
                  </View>
                )}
              </View>

              {/* Solid border overlay positioned around the frame box */}
              {frame.bw > 0 && frame.bs === "solid" && (
                <View
                  style={{
                    position: "absolute",
                    left: -frame.bw / 2,
                    top: -frame.bw / 2,
                    width: frameBox.width + frame.bw,
                    height: frameBox.height + frame.bw,
                    borderWidth: frame.bw,
                    borderColor: frame.bc,
                    borderStyle: "solid" as const,
                    borderRadius: frame.radius + 2,
                    pointerEvents: "none",
                  }}
                />
              )}

              {/* SVG Border Overlay for dashed/dotted borders positioned around the frame box */}
              {needsSvgBorder && (
                <View
                  style={{
                    position: "absolute",
                    left: -frame.bw / 2,
                    top: -frame.bw / 2,
                    width: frameBox.width + frame.bw,
                    height: frameBox.height + frame.bw,
                    pointerEvents: "none",
                  }}
                >
                  <BorderOverlay
                    width={frameBox.width}
                    height={frameBox.height}
                    borderWidth={frame.bw}
                    borderColor={frame.bc}
                    borderStyle={frame.bs}
                    borderRadius={frame.radius}
                  />
                </View>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  coverGrid: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  coverContainer: {
    position: "absolute",
    borderRadius: 4,
    // Remove overflow: "hidden" to allow borders to show properly
  },
  coverImage: {
    width: "100%",
    height: "100%",
    borderRadius: 2,
  },
  loadingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 2,
  },
});

// Custom comparison function to prevent unnecessary re-renders
const arePropsEqual = (
  prevProps: CoverGridProps,
  nextProps: CoverGridProps,
) => {
  // Check primitive props
  if (
    prevProps.collageWidth !== nextProps.collageWidth ||
    prevProps.collageHeight !== nextProps.collageHeight ||
    prevProps.coverSize !== nextProps.coverSize ||
    prevProps.hGap !== nextProps.hGap ||
    prevProps.vGap !== nextProps.vGap ||
    prevProps.gridOffsetX !== nextProps.gridOffsetX ||
    prevProps.gridOffsetY !== nextProps.gridOffsetY ||
    prevProps.layoutMode !== nextProps.layoutMode ||
    prevProps.borderWidth !== nextProps.borderWidth ||
    prevProps.borderColor !== nextProps.borderColor ||
    prevProps.borderStyle !== nextProps.borderStyle ||
    prevProps.framePreset !== nextProps.framePreset ||
    prevProps.coverBorderRadius !== nextProps.coverBorderRadius ||
    prevProps.shuffleKey !== nextProps.shuffleKey ||
    prevProps.coverRotation !== nextProps.coverRotation
  ) {
    return false;
  }

  // Check layout object
  if (
    prevProps.selectedLayout.id !== nextProps.selectedLayout.id ||
    prevProps.selectedLayout.cols !== nextProps.selectedLayout.cols ||
    prevProps.selectedLayout.rows !== nextProps.selectedLayout.rows
  ) {
    return false;
  }

  // Check scattered options
  if (prevProps.layoutMode === "scattered") {
    const prevOptions = prevProps.scatteredOptions || {
      randomSize: true,
      randomRotation: true,
      rotationRange: 15,
    };
    const nextOptions = nextProps.scatteredOptions || {
      randomSize: true,
      randomRotation: true,
      rotationRange: 15,
    };
    if (
      prevOptions.randomSize !== nextOptions.randomSize ||
      prevOptions.randomRotation !== nextOptions.randomRotation ||
      prevOptions.rotationRange !== nextOptions.rotationRange
    ) {
      return false;
    }
  }

  // Check arrays
  if (
    prevProps.selectedCovers.length !== nextProps.selectedCovers.length ||
    !prevProps.selectedCovers.every(
      (cover, i) => cover === nextProps.selectedCovers[i],
    )
  ) {
    return false;
  }

  // Check Maps and Sets (shallow equality check)
  if (
    prevProps.cachedImages.size !== nextProps.cachedImages.size ||
    prevProps.downloadingImages.size !== nextProps.downloadingImages.size ||
    prevProps.previewImageStates.size !== nextProps.previewImageStates.size
  ) {
    return false;
  }

  return true;
};

// Memoize component with custom comparison
export default React.memo(CoverGrid, arePropsEqual);
