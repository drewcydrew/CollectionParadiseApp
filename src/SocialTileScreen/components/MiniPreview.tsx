import React, { useMemo } from "react";
import { View, StyleSheet, ViewStyle } from "react-native";
import CollageContainer from "./CollageContainer";
import CollagePreview from "./CollagePreview";
import { Layout, LayoutMode, ScatteredOptions } from "./LayoutSelector";
import { CachedImage, PreviewImageState } from "../hooks/useImageCache";
import { FramePreset } from "./CoverGrid";
import {
  TextTileSlot,
  DEFAULT_TITLE_SLOT,
  DEFAULT_SUBTITLE_SLOT,
  slotsToTextLabels,
  IconSlot,
} from "../utils/textTileUtils";
import IconLayer from "./IconLayer";

interface MiniPreviewProps {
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
  coverBorderRadius?: number;
  /** Global rotation degrees for all grid-mode covers. */
  coverRotation?: number;
  // Image state
  cachedImages: Map<string, CachedImage>;
  downloadingImages: Set<string>;
  previewImageStates: Map<string, PreviewImageState>;
  onPreviewImageLoad?: (
    url: string,
    success: boolean,
    dimensions?: { width: number; height: number },
  ) => void;
  // Text
  titleSlot?: TextTileSlot;
  subtitleSlot?: TextTileSlot;
  // Icon overlay
  iconSlot?: IconSlot;
  style?: ViewStyle;
}

const MiniPreview: React.FC<MiniPreviewProps> = ({
  containerWidth,
  aspectRatio,
  selectedCovers,
  selectedLayout,
  layoutMode,
  coverSize,
  scatteredOptions = {
    randomSize: true,
    randomRotation: true,
    rotationRange: 15,
  },
  shuffleKey = 0,
  hGap = 0,
  vGap = 0,
  gridOffsetX = 0,
  gridOffsetY = 0,
  backgroundColors,
  backgroundType,
  gradientDirection,
  backgroundImage,
  borderWidth = 0,
  borderColor = "#000000",
  borderStyle = "solid",
  framePreset = "none",
  coverBorderRadius = 4,
  coverRotation = 0,
  cachedImages,
  downloadingImages,
  previewImageStates,
  onPreviewImageLoad,
  titleSlot,
  subtitleSlot,
  iconSlot,
  style,
}) => {
  const collageWidth = containerWidth;
  const collageHeight = containerWidth / aspectRatio;

  const validCovers = useMemo(
    () => selectedCovers.filter((url) => !previewImageStates.get(url)?.failed),
    [selectedCovers, previewImageStates],
  );

  const textLabels = useMemo(
    () =>
      slotsToTextLabels(
        titleSlot ?? DEFAULT_TITLE_SLOT,
        subtitleSlot ?? DEFAULT_SUBTITLE_SLOT,
        collageWidth,
        collageHeight,
      ),
    [titleSlot, subtitleSlot, collageWidth, collageHeight],
  );

  return (
    <View
      style={[
        styles.wrapper,
        { width: collageWidth, height: collageHeight },
        style,
        { pointerEvents: "none" },
      ]}
    >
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
          onPreviewImageLoad={onPreviewImageLoad}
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
      </CollageContainer>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    overflow: "hidden",
    borderRadius: 8,
  },
});

export default MiniPreview;
