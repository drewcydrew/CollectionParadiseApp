import React from "react";
import {
  StyleSheet,
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Button from "../../components/Button";
import Badge from "../../components/Badge";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { CachedImage, PreviewImageState } from "../hooks/useImageCache";

const screenHeight = Dimensions.get("window").height;
const PANEL_HEIGHT = screenHeight * 0.33;

interface CoverSelectionPanelProps {
  availableCovers: string[];
  selectedCovers: string[];
  maxCovers: number;
  cachedImages: Map<string, CachedImage>;
  downloadingImages: Set<string>;
  onToggleCover: (coverUrl: string) => void;
  onDeselectAll?: () => void;
  borderWidth?: number;
  borderColor?: string;
  borderStyle?: "solid" | "dashed" | "dotted";
  onBorderWidthChange?: (width: number) => void;
  onBorderColorChange?: (color: string) => void;
  onBorderStyleChange?: (style: "solid" | "dashed" | "dotted") => void;
  /** Covers with failed state are hidden from the panel */
  previewImageStates?: Map<string, PreviewImageState>;
  /** Called when a thumbnail finishes or fails loading */
  onPreviewImageLoad?: (url: string, success: boolean) => void;
  /** When true renders a horizontal strip layout for portrait mode */
  isPortrait?: boolean;
}

const CoverSelectionPanel: React.FC<CoverSelectionPanelProps> = ({
  availableCovers,
  selectedCovers,
  maxCovers,
  cachedImages,
  downloadingImages,
  onToggleCover,
  onDeselectAll,
  borderWidth = 0,
  borderColor = "#000000",
  borderStyle = "solid",
  onBorderWidthChange,
  onBorderColorChange,
  onBorderStyleChange,
  previewImageStates,
  onPreviewImageLoad,
  isPortrait = false,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  // Shared cover tile renderer
  const renderCover = (coverUrl: string, index: number) => {
    // Hide covers that have been confirmed as invalid (placeholder/error)
    if (previewImageStates?.get(coverUrl)?.failed) return null;

    const isSelected = selectedCovers.includes(coverUrl);
    const isDownloading = downloadingImages.has(coverUrl);
    const cachedImage = cachedImages.get(coverUrl);
    const imageSource = cachedImage?.localUrl || coverUrl;
    return (
      <TouchableOpacity
        key={`selection-${index}`}
        style={[
          isPortrait
            ? themedStyles.coverOptionPortrait
            : themedStyles.coverOption,
          isSelected && themedStyles.coverOptionSelected,
        ]}
        onPress={() => onToggleCover(coverUrl)}
      >
        <Image
          source={{ uri: imageSource }}
          style={themedStyles.coverOptionImage}
          resizeMode="contain"
          onLoad={() => onPreviewImageLoad?.(coverUrl, true)}
          onError={() => onPreviewImageLoad?.(coverUrl, false)}
          {...(Platform.OS === "web" && {
            crossOrigin: "anonymous",
            loading: "eager",
            decoding: "sync",
          })}
        />
        {isDownloading && (
          <View style={themedStyles.downloadingOverlay}>
            <ActivityIndicator size="small" color="#fff" />
          </View>
        )}
        {isSelected && (
          <>
            <View style={themedStyles.selectedOverlay} />
            <View style={themedStyles.selectedIndicator}>
              <Ionicons name="checkmark" size={14} color="#fff" />
            </View>
            <View style={themedStyles.selectionNumber}>
              <Text style={themedStyles.selectionNumberText}>
                {selectedCovers.indexOf(coverUrl) + 1}
              </Text>
            </View>
          </>
        )}
      </TouchableOpacity>
    );
  };

  // ── Portrait layout: horizontal strip ────────────────────────────────
  if (isPortrait) {
    return (
      <View style={themedStyles.portraitRoot}>
        {/* Left: compact info column */}
        <View style={themedStyles.portraitInfo}>
          <Text style={themedStyles.portraitTitle} numberOfLines={1}>
            Covers
          </Text>
          <Badge
            label={`${selectedCovers.length}/${maxCovers}`}
            tone="primary"
            variant="subtle"
            size="sm"
          />
          <Badge
            label={`${availableCovers.length} available`}
            tone="neutral"
            variant="outline"
            size="sm"
          />
          {onDeselectAll && selectedCovers.length > 0 && (
            <Button
              label="Clear"
              icon="close-circle-outline"
              variant="ghost"
              size="sm"
              style={themedStyles.portraitClearBtn}
              onPress={onDeselectAll}
            />
          )}
        </View>

        <View style={themedStyles.portraitVerticalDivider} />

        {/* Right: horizontally scrolling cover thumbnails in 2 rows */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={themedStyles.portraitCoverScroll}
          contentContainerStyle={themedStyles.portraitCoverScrollContent}
        >
          {/* Split into two interleaved rows */}
          <View style={themedStyles.portraitCoverRows}>
            <View style={themedStyles.portraitCoverRow}>
              {availableCovers
                .filter((_, i) => i % 2 === 0)
                .map((url, i) => renderCover(url, i * 2))}
            </View>
            <View style={themedStyles.portraitCoverRow}>
              {availableCovers
                .filter((_, i) => i % 2 === 1)
                .map((url, i) => renderCover(url, i * 2 + 1))}
            </View>
          </View>
        </ScrollView>
      </View>
    );
  }

  // ── Landscape / default layout: vertical ScrollView ──────────────────
  return (
    <ScrollView
      style={themedStyles.container}
      contentContainerStyle={themedStyles.contentContainer}
      showsVerticalScrollIndicator={false}
      scrollEnabled={true}
      bounces={true}
      keyboardShouldPersistTaps="handled"
    >
      {/* Header Section */}
      <View style={themedStyles.selectionHeader}>
        <View style={themedStyles.headerRow}>
          <View style={themedStyles.headerTextContainer}>
            <View style={themedStyles.selectionTitleRow}>
              <Text style={themedStyles.selectionTitle}>Select Covers</Text>
              <Badge
                label={`${selectedCovers.length}/${maxCovers}`}
                tone="primary"
                variant="subtle"
                size="sm"
              />
            </View>
            <Text style={themedStyles.selectionSubtitle}>
              Tap to add/remove covers
            </Text>
          </View>
          {onDeselectAll && selectedCovers.length > 0 && (
            <Button
              label="Clear All"
              icon="close-circle-outline"
              variant="neutral"
              size="sm"
              style={themedStyles.clearAllButton}
              onPress={onDeselectAll}
            />
          )}
        </View>
        {downloadingImages.size > 0 && (
          <Text style={themedStyles.downloadingText}>
            Downloading {downloadingImages.size} images...
          </Text>
        )}
      </View>

      {/* Covers Grid Section */}
      <View style={themedStyles.coversSection}>
        <Text style={themedStyles.coversSectionTitle}>Available Covers</Text>
        <View style={themedStyles.coverGallery}>
          {availableCovers.map((coverUrl, index) =>
            renderCover(coverUrl, index),
          )}
        </View>
      </View>
    </ScrollView>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    // ── Portrait layout styles ────────────────────────────────────────────
    portraitRoot: {
      flex: 1,
      flexDirection: "row" as const,
      backgroundColor: colours.panelBackground,
    },
    // Left info column
    portraitInfo: {
      width: 110,
      paddingHorizontal: 12,
      paddingVertical: 10,
      justifyContent: "flex-start" as const,
    },
    portraitTitle: {
      fontSize: 13,
      fontWeight: "700" as const,
      color: colours.text,
    },
    portraitClearBtn: {
      marginTop: 8,
      alignSelf: "flex-start" as const,
    },
    // Divider between info column and covers
    portraitVerticalDivider: {
      width: 1,
      backgroundColor: colours.border,
      marginVertical: 8,
    },
    // Horizontal scroll area
    portraitCoverScroll: {
      flex: 1,
    },
    portraitCoverScrollContent: {
      paddingHorizontal: 10,
      paddingVertical: 10,
      alignItems: "flex-start" as const,
    },
    portraitCoverRows: {
      flexDirection: "column" as const,
      gap: 6,
    },
    portraitCoverRow: {
      flexDirection: "row" as const,
      gap: 6,
    },
    // Smaller cover tile for portrait 2-row layout
    coverOptionPortrait: {
      width: 42,
      aspectRatio: 260 / 400,
      borderRadius: 4,
      overflow: "hidden" as const,
      position: "relative" as const,
      borderWidth: 2,
      borderColor: colours.border,
    },

    // ── Landscape layout styles ───────────────────────────────────────────
    // New container styles for ScrollView
    container: {
      flex: 1,
      backgroundColor: colours.panelBackground,
    },
    contentContainer: {
      paddingBottom: 24,
      flexGrow: 1,
    },

    // Updated selection panel styles
    selectionHeader: {
      padding: 16,
      paddingBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    headerRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: 12,
    },
    headerTextContainer: {
      flex: 1,
    },
    clearAllButton: {
      flexShrink: 0,
    },
    selectionTitleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    selectionTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colours.text,
    },
    selectionSubtitle: {
      fontSize: 14,
      color: colours.text,
      opacity: 0.7,
      marginTop: 2,
    },
    downloadingText: {
      fontSize: 12,
      color: colours.text,
      opacity: 0.7,
      marginTop: 4,
    },

    // Covers section styles
    coversSection: {
      padding: 16,
      paddingTop: 12,
    },
    coversSectionTitle: {
      fontSize: 12,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 8,
    },
    coverGallery: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12,
    },
    coverOption: {
      width: 60,
      aspectRatio: 260 / 400,
      borderRadius: 6,
      overflow: "hidden",
      position: "relative",
      borderWidth: 2,
      borderColor: colours.border,
      opacity: 1,
    },
    coverOptionSelected: {
      borderColor: colours.primary,
    },
    coverOptionImage: {
      width: "100%",
      height: "100%",
      backgroundColor: "transparent",
    },
    selectedIndicator: {
      position: "absolute",
      top: 4,
      right: 4,
      backgroundColor: colours.primary,
      borderRadius: 10,
      width: 20,
      height: 20,
      justifyContent: "center",
      alignItems: "center",
    },
    downloadingOverlay: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: "rgba(0, 0, 0, 0.3)",
      justifyContent: "center",
      alignItems: "center",
    },
    selectedOverlay: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: "rgba(200, 200, 200, 0.6)",
    },
    selectionNumber: {
      position: "absolute",
      bottom: 4,
      right: 4,
      backgroundColor: colours.primary,
      borderRadius: 10,
      width: 20,
      height: 20,
      justifyContent: "center",
      alignItems: "center",
    },
    selectionNumberText: {
      color: "#fff",
      fontSize: 10,
      fontWeight: "600",
    },
  });

export default CoverSelectionPanel;
