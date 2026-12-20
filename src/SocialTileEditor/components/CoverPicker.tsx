import React from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { getOnColour, mixColour } from "../../components/ui/controlTokens";
import { SPACING, TYPOGRAPHY } from "../../SocialTileScreen/DesignSystem";
import { useSocialTile } from "../../SocialTileScreen/context/SocialTileContext";

interface CoverPickerProps {
  /** How many covers the current layout shows. */
  max: number;
}

/**
 * Wrapping grid of every cover in the crop. Tap to add or remove; the badge
 * shows the cover's position in the layout. Sits inside the panel's own
 * scroll view, so it has no scrolling of its own.
 */
const CoverPicker: React.FC<CoverPickerProps> = ({ max }) => {
  const { colours } = useTheme();
  const {
    availableCovers,
    selectedCovers,
    toggleCover,
    layoutMode,
    cachedImages,
    downloadingImages,
    previewImageStates,
    handlePreviewImageLoad,
  } = useSocialTile();

  const covers = availableCovers.filter(
    (url) => !previewImageStates.get(url)?.failed,
  );
  const full = selectedCovers.length >= max;
  const onPrimary = getOnColour(colours.primary);

  if (covers.length === 0) {
    return (
      <Text style={[styles.empty, { color: colours.textSecondary }]}>
        This crop has no cover images yet.
      </Text>
    );
  }

  return (
    <View>
      {full && covers.length > selectedCovers.length && (
        <Text style={[styles.hint, { color: colours.textSecondary }]}>
          The layout is full. Remove a cover to swap another in, or raise the
          {layoutMode === "grid" ? " rows or columns" : " cover count"}.
        </Text>
      )}
      <View style={styles.grid}>
        {covers.map((url) => {
          const order = selectedCovers.indexOf(url);
          const selected = order >= 0;
          const blocked = !selected && full;
          return (
            <Pressable
              key={url}
              onPress={() => toggleCover(url)}
              disabled={blocked}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: selected, disabled: blocked }}
              accessibilityLabel={
                selected ? `Cover ${order + 1}, selected` : "Cover, not selected"
              }
              style={({ pressed }) => [
                styles.cover,
                {
                  borderColor: selected ? colours.primary : "transparent",
                  backgroundColor: mixColour(colours.text, 6),
                  opacity: blocked ? 0.4 : pressed ? 0.75 : 1,
                },
              ]}
            >
              <Image
                source={{ uri: cachedImages.get(url)?.localUrl || url }}
                style={styles.image}
                resizeMode="cover"
                onLoad={() => handlePreviewImageLoad(url, true)}
                onError={() => handlePreviewImageLoad(url, false)}
                {...(Platform.OS === "web" && { crossOrigin: "anonymous" })}
              />
              {downloadingImages.has(url) && (
                <View style={styles.loading}>
                  <ActivityIndicator size="small" color="#FFFFFF" />
                </View>
              )}
              {selected && (
                <View
                  style={[styles.order, { backgroundColor: colours.primary }]}
                >
                  <Text style={[styles.orderText, { color: onPrimary }]}>
                    {order + 1}
                  </Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  cover: {
    width: 58,
    aspectRatio: 2 / 3,
    borderRadius: 6,
    borderWidth: 2,
    overflow: "hidden",
  },
  image: { width: "100%", height: "100%" },
  loading: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0, 0, 0, 0.45)",
  },
  order: {
    position: "absolute",
    top: 3,
    right: 3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  orderText: { fontSize: 10, fontWeight: "700" },
  hint: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    lineHeight: TYPOGRAPHY.bodySmall.lineHeight,
    marginBottom: SPACING.sm,
  },
  empty: { fontSize: TYPOGRAPHY.bodySmall.fontSize },
});

export default CoverPicker;
