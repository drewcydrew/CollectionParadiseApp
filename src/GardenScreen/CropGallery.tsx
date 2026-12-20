import React, { useState } from "react";
import { LayoutChangeEvent, StyleSheet, View } from "react-native";
import { CropIndexEntry } from "../context/garden/GardenTypes";
import CropCard from "./CropCard";
import type { GardenSortKey } from "./cropDisplay";

/** What every crop view (gallery or list) needs to render and act on crops. */
export type CropItemsProps = {
  crops: CropIndexEntry[];
  sortKey: GardenSortKey;
  showType: boolean;
  showCreator: boolean;
  failedImageIds: Set<string>;
  onImageError: (cropId: string) => void;
  onItemPress: (entry: CropIndexEntry) => void;
  onLongPress?: (entry: CropIndexEntry) => void;
  isSelectionMode: boolean;
  selectedCropIds: Set<string>;
  isCropRefreshing?: (cropId: string) => boolean;
  onRefreshPress?: (entry: CropIndexEntry) => void;
};

export const GALLERY_GAP = 12;
/** Below this width, smaller cards keep two across on phones. */
const GALLERY_NARROW_WIDTH = 480;
const GALLERY_MIN_CARD_WIDTH_NARROW = 120;
const GALLERY_MIN_CARD_WIDTH = 180;
/** From this width up, slightly larger cards keep the covers legible. */
const GALLERY_WIDE_WIDTH = 900;
const GALLERY_MIN_CARD_WIDTH_WIDE = 200;

/** Equal card widths that fill the row (same column rule as Harvest's gallery). */
export const getGalleryCardSize = (width: number) => {
  const minWidth =
    width < GALLERY_NARROW_WIDTH
      ? GALLERY_MIN_CARD_WIDTH_NARROW
      : width >= GALLERY_WIDE_WIDTH
        ? GALLERY_MIN_CARD_WIDTH_WIDE
        : GALLERY_MIN_CARD_WIDTH;
  const columns = Math.max(
    1,
    Math.floor((width + GALLERY_GAP) / (minWidth + GALLERY_GAP)),
  );
  // Rounded down so a full row never wraps early.
  return Math.floor((width - GALLERY_GAP * (columns - 1)) / columns);
};

/** Grid of square crop cards that fills the available width. */
const CropGallery: React.FC<CropItemsProps> = ({
  crops,
  sortKey,
  showType,
  showCreator,
  failedImageIds,
  onImageError,
  onItemPress,
  onLongPress,
  isSelectionMode,
  selectedCropIds,
  isCropRefreshing,
  onRefreshPress,
}) => {
  const [width, setWidth] = useState(0);
  const handleLayout = (event: LayoutChangeEvent) => {
    setWidth(Math.floor(event.nativeEvent.layout.width));
  };
  const cardSize = getGalleryCardSize(width);

  return (
    <View style={styles.grid} onLayout={handleLayout}>
      {width > 0 &&
        crops.map((entry) => (
          <CropCard
            key={entry.id}
            entry={entry}
            size={cardSize}
            showType={showType}
            showCreator={showCreator}
            sortKey={sortKey}
            imageFailed={failedImageIds.has(entry.id)}
            onImageError={onImageError}
            onPress={onItemPress}
            onLongPress={onLongPress}
            isSelectionMode={isSelectionMode}
            isSelected={selectedCropIds.has(entry.id)}
            isRefreshing={isCropRefreshing?.(entry.id) ?? false}
            onRefreshPress={
              !isSelectionMode && entry.cultivation ? onRefreshPress : undefined
            }
          />
        ))}
    </View>
  );
};

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: GALLERY_GAP,
  },
});

export default CropGallery;
