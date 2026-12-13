import React, { useState, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Image,
  Platform,
  ActivityIndicator,
  LayoutChangeEvent,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { CropIndexEntry } from "../context/garden/GardenTypes";
import { useTheme } from "../context/ThemeContext";
import type { GardenViewMode } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import {
  ACQUISITIONS_CROP_TYPE,
  normalizeCropTypeForGrouping,
} from "../utils/cropType";
import CropCard from "./CropCard";

type IconName = ComponentProps<typeof Ionicons>["name"];

const GALLERY_GAP = 12;
const GALLERY_MIN_CARD_WIDTH = 180;
/** Below this folder width, smaller cards keep two across on phones. */
const GALLERY_NARROW_WIDTH = 480;
const GALLERY_MIN_CARD_WIDTH_NARROW = 120;

/** Equal card widths that fill the folder (same column rule as Harvest's gallery). */
const getGalleryCardSize = (width: number) => {
  const minWidth =
    width < GALLERY_NARROW_WIDTH
      ? GALLERY_MIN_CARD_WIDTH_NARROW
      : GALLERY_MIN_CARD_WIDTH;
  const columns = Math.max(
    1,
    Math.floor((width + GALLERY_GAP) / (minWidth + GALLERY_GAP)),
  );
  // Rounded down so a full row never wraps early.
  return Math.floor((width - GALLERY_GAP * (columns - 1)) / columns);
};

const CropGroupSection: React.FC<{
  title: string;
  crops: CropIndexEntry[];
  viewMode?: GardenViewMode;
  onItemPress: (entry: CropIndexEntry) => void;
  onLongPress?: (entry: CropIndexEntry) => void;
  isSelectionMode?: boolean;
  selectedCropIds?: Set<string>;
  isCropRefreshing?: (cropId: string) => boolean;
  onRefreshPress?: (entry: CropIndexEntry) => void;
}> = ({
  title,
  crops,
  viewMode = "list",
  onItemPress,
  onLongPress,
  isSelectionMode = false,
  selectedCropIds = new Set(),
  isCropRefreshing,
  onRefreshPress,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [imageErrors, setImageErrors] = useState<Set<string>>(new Set());
  const [galleryWidth, setGalleryWidth] = useState(0);

  const handleGalleryLayout = (event: LayoutChangeEvent) => {
    setGalleryWidth(Math.floor(event.nativeEvent.layout.width));
  };
  const cardSize = getGalleryCardSize(galleryWidth);
  const animatedHeight = useRef(new Animated.Value(0)).current;

  const handleImageError = (cropId: string) => {
    console.log(`[CropGroupSection] Image failed to load for crop: ${cropId}`);
    setImageErrors((prev) => new Set(prev).add(cropId));
  };

  const toggleExpanded = () => {
    const toValue = isExpanded ? 0 : 1;
    Animated.timing(animatedHeight, {
      toValue,
      duration: 300,
      useNativeDriver: false,
    }).start();
    setIsExpanded(!isExpanded);
  };

  // Use theme context instead of useColorScheme
  const { colours, displayCreatedBy } = useTheme();
  const themedStyles = styles(colours);

  // Dynamic sourceInfo using current colours
  const sourceInfo: Record<string, { color: string; icon: IconName }> = {
    Weed: { color: colours.text, icon: "leaf-outline" },
    Status: { color: colours.text, icon: "search-outline" },
    Transfer: { color: colours.text, icon: "swap-horizontal-outline" },
    Display: { color: colours.text, icon: "easel-outline" },
    [ACQUISITIONS_CROP_TYPE]: {
      color: colours.text,
      icon: "bag-handle-outline",
    },
    "To Action": { color: colours.text, icon: "square-outline" },
    Complete: { color: colours.text, icon: "checkbox-outline" },
    Health: { color: colours.primary, icon: "heart-outline" },
    Other: { color: colours.text, icon: "apps-outline" },
  };

  const normalizedTitle = normalizeCropTypeForGrouping(title);
  const source = normalizedTitle as keyof typeof sourceInfo;
  const { color, icon } = sourceInfo[source] || sourceInfo.Other;

  // Calculate how many crops in this group have unsynced changes
  const groupStats = React.useMemo(() => {
    const unsyncedCount = crops.filter(
      (entry) => entry.isDirty === true,
    ).length;
    return { unsyncedCount };
  }, [crops]);

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  return (
    <View style={themedStyles.groupContainer}>
      <TouchableOpacity
        style={[themedStyles.groupHeader, { borderLeftColor: color }]}
        onPress={toggleExpanded}
      >
        <View style={themedStyles.groupTitleContainer}>
          <Ionicons
            name={icon}
            size={18}
            color={color}
            style={themedStyles.groupIcon}
          />
          <Text style={[themedStyles.groupTitle, { color }]}>
            {normalizedTitle}
          </Text>
          <Text style={themedStyles.groupCount}>({crops.length})</Text>

          {/* Unsynced count badge in group header */}
          <View style={themedStyles.statusIndicators}>
            {groupStats.unsyncedCount > 0 && (
              <View style={themedStyles.headerUnsyncedBadge}>
                <Text style={themedStyles.headerBadgeText}>
                  {groupStats.unsyncedCount} UNSYNCED
                </Text>
              </View>
            )}
          </View>
        </View>
        <Ionicons
          name={isExpanded ? "chevron-down" : "chevron-forward"}
          size={18}
          color={color}
        />
      </TouchableOpacity>
      {isExpanded && viewMode === "gallery" && (
        <View style={themedStyles.galleryContainer}>
          <View style={themedStyles.galleryGrid} onLayout={handleGalleryLayout}>
            {galleryWidth > 0 &&
              crops.map((entry) => (
                <CropCard
                  key={entry.id}
                  entry={entry}
                  size={cardSize}
                  titleColour={color}
                  imageFailed={imageErrors.has(entry.id)}
                  onImageError={handleImageError}
                  formatDate={formatDate}
                  onPress={onItemPress}
                  onLongPress={onLongPress}
                  isSelectionMode={isSelectionMode}
                  isSelected={selectedCropIds.has(entry.id)}
                  isRefreshing={isCropRefreshing?.(entry.id) ?? false}
                  onRefreshPress={
                    !isSelectionMode && entry.cultivation
                      ? onRefreshPress
                      : undefined
                  }
                />
              ))}
          </View>
        </View>
      )}
      {isExpanded && viewMode === "list" && (
        <View style={themedStyles.groupItemsContainer}>
          {crops.map((entry) => {
            const isSelected = selectedCropIds.has(entry.id);
            const isUnsynced = entry.isDirty === true;
            const isRefreshing = isCropRefreshing?.(entry.id) ?? false;
            const showRefresh =
              !isSelectionMode && !!entry.cultivation && !!onRefreshPress;
            return (
              <TouchableOpacity
                key={entry.id}
                style={[
                  themedStyles.listItemShadow,
                  isSelected && themedStyles.listItemSelected,
                ]}
                onPress={() => onItemPress(entry)}
                onLongPress={() => onLongPress?.(entry)}
                delayLongPress={500}
              >
                <View style={themedStyles.listItemRow}>
                  {/* Selection indicator */}
                  {isSelectionMode && (
                    <View style={themedStyles.selectionIndicator}>
                      <Ionicons
                        name={
                          isSelected ? "checkmark-circle" : "ellipse-outline"
                        }
                        size={24}
                        color={isSelected ? colours.text : colours.text}
                        style={themedStyles.selectionIcon}
                      />
                    </View>
                  )}

                  <View style={themedStyles.thumbnailContainer}>
                    {imageErrors.has(entry.id) ||
                    !(entry.localImageUri ?? entry.remoteImageUrl) ? (
                      <View
                        style={[
                          themedStyles.thumbnail,
                          themedStyles.thumbnailPlaceholder,
                          isSelected && themedStyles.thumbnailSelected,
                        ]}
                      >
                        <Image
                          source={require("../../assets/logonew.png")}
                          style={themedStyles.thumbnailPlaceholderImage}
                          resizeMode="contain"
                        />
                      </View>
                    ) : (
                      <Image
                        source={{
                          uri: (entry.localImageUri ?? entry.remoteImageUrl)!,
                        }}
                        style={[
                          themedStyles.thumbnail,
                          isSelected && themedStyles.thumbnailSelected,
                        ]}
                        onError={() => handleImageError(entry.id)}
                      />
                    )}
                    {/* "Unsynced" badge */}
                    {isUnsynced && (
                      <View style={themedStyles.unsyncedBadge}>
                        <Text
                          style={themedStyles.unsyncedBadgeText}
                          numberOfLines={1}
                        >
                          UNSYNCED
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={themedStyles.listItemContent}>
                    <View style={themedStyles.titleRow}>
                      <View style={themedStyles.titleAndBadgeRow}>
                        {(() => {
                          const notePreview = entry.notes?.trim();
                          return (
                            <Text
                              style={[
                                themedStyles.listItemTitle,
                                { color },
                                isSelected && themedStyles.titleSelected,
                              ]}
                              numberOfLines={1}
                              ellipsizeMode="tail"
                            >
                              {entry.name}
                              {notePreview ? (
                                <Text
                                  style={[
                                    themedStyles.listItemNote,
                                    isSelected && themedStyles.noteSelected,
                                  ]}
                                >
                                  {" - "}
                                  {notePreview}
                                </Text>
                              ) : null}
                            </Text>
                          );
                        })()}

                        {entry.notifiedTarget ? (
                          <View
                            style={[
                              themedStyles.notifyTargetBadge,
                              isSelected &&
                                themedStyles.notifyTargetBadgeSelected,
                            ]}
                          >
                            <Text
                              style={[
                                themedStyles.notifyTargetBadgeText,
                                isSelected &&
                                  themedStyles.notifyTargetBadgeTextSelected,
                              ]}
                              numberOfLines={1}
                              ellipsizeMode="tail"
                            >
                              {entry.notifiedTarget}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      {/* Unsynced dot indicator in title row */}
                      {isUnsynced && !isSelectionMode && (
                        <View style={themedStyles.unsyncedIndicator}>
                          <Ionicons
                            name="ellipse"
                            size={8}
                            color={colours.text}
                          />
                        </View>
                      )}
                    </View>
                    <Text
                      style={[
                        themedStyles.listItemDetails,
                        isSelected && themedStyles.detailsSelected,
                      ]}
                    >
                      {entry.bookCount} items • Created{" "}
                      {formatDate(entry.dateCreated)}
                      {entry.cultivation
                        ? isCropRefreshing?.(entry.id)
                          ? " • Refreshing…"
                          : ` • Refreshed ${formatDate(entry.cultivation.lastRefreshedAt)}`
                        : ""}
                      {displayCreatedBy && entry.createdByName
                        ? ` • by ${entry.createdByName}`
                        : ""}
                    </Text>
                  </View>

                  {showRefresh && (
                    <TouchableOpacity
                      style={themedStyles.refreshButton}
                      onPress={() => onRefreshPress?.(entry)}
                      disabled={isRefreshing}
                      accessibilityRole="button"
                      accessibilityLabel={`Refresh ${entry.name}`}
                      hitSlop={8}
                    >
                      {isRefreshing ? (
                        <ActivityIndicator size="small" color={colours.text} />
                      ) : (
                        <Ionicons name="refresh" size={22} color={colours.text} />
                      )}
                    </TouchableOpacity>
                  )}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
};

const isWeb = Platform.OS === "web";
const webTextSize = (baseSize: number) => {
  if (!isWeb) return baseSize;
  if (baseSize >= 16) return baseSize + 3;
  if (baseSize >= 13) return baseSize + 2;
  return baseSize + 1.5;
};
const webLineHeight = (baseLineHeight: number) =>
  isWeb ? baseLineHeight + 3 : baseLineHeight;

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    groupContainer: {
      marginBottom: 12,
      borderRadius: 6,
      overflow: "hidden",
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 1,
    },
    groupHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      padding: isWeb ? 14 : 12,
      backgroundColor: colours.panelBackground,
      borderLeftWidth: 4,
    },
    groupTitleContainer: {
      flexDirection: "row",
      alignItems: "center",
      flex: 1, // Allow this to take up available space
    },
    groupTitle: {
      fontSize: webTextSize(15),
      fontWeight: "600",
      marginRight: 6,
      color: colours.text,
    },
    groupCount: {
      fontSize: webTextSize(14),
      color: colours.text,
    },
    groupIcon: {
      marginRight: 8,
    },
    groupItemsContainer: {
      padding: isWeb ? 10 : 8,
    },
    galleryContainer: {
      padding: GALLERY_GAP,
    },
    galleryGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: GALLERY_GAP,
    },
    listItemShadow: {
      backgroundColor: colours.panelBackground,
      borderRadius: 8,
      padding: isWeb ? 14 : 12,
      marginBottom: 8,
      ...(Platform.OS !== "web"
        ? {
            shadowOpacity: 0.1,
            shadowRadius: 2,
            elevation: 1,
          }
        : null),
    },
    listItemRow: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderRadius: 8,
      borderWidth: 1,
    },
    thumbnailContainer: {
      position: "relative",
      marginRight: 12,
    },
    thumbnail: {
      width: 40,
      height: 40,
      borderRadius: 4,
      backgroundColor: colours.background,
    },
    thumbnailPlaceholder: {
      justifyContent: "center",
      alignItems: "center",
      overflow: "hidden",
    },
    thumbnailPlaceholderImage: {
      width: 32,
      height: 32,
    },
    unsyncedBadge: {
      position: "absolute",
      top: -4,
      right: -4,
      backgroundColor: colours.text,
      borderRadius: 6,
      paddingHorizontal: 3,
      paddingVertical: 1,
      borderWidth: 1,
      borderColor: colours.background,
    },
    unsyncedBadgeText: {
      fontSize: webTextSize(6),
      fontWeight: "bold",
      color: colours.background,
      textAlign: "center",
    },
    titleRow: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 4,
    },
    titleAndBadgeRow: {
      flexDirection: "row",
      alignItems: "center",
      flex: 1,
      marginRight: 6,
      gap: 6,
    },
    notifyTargetBadge: {
      maxWidth: 140,
      backgroundColor: colours.secondary,
      borderRadius: 10,
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderWidth: 1,
      borderColor: colours.border,
    },
    notifyTargetBadgeSelected: {
      backgroundColor: colours.background,
      borderColor: colours.background,
    },
    notifyTargetBadgeText: {
      fontSize: 11,
      fontWeight: "700",
      color: colours.background,
    },
    notifyTargetBadgeTextSelected: {
      color: colours.text,
    },
    unsyncedIndicator: {
      marginLeft: 6,
      opacity: 0.8,
    },
    listItemContent: {
      flex: 1,
    },
    listItemTitle: {
      fontSize: webTextSize(15),
      fontWeight: "600",
      color: colours.text,
      flex: 1,
    },
    listItemNote: {
      fontSize: webTextSize(13),
      fontWeight: "400",
      color: colours.idleText,
    },
    listItemDetails: {
      fontSize: webTextSize(13),
      lineHeight: webLineHeight(18),
      color: colours.text,
    },
    listItemSelected: {
      backgroundColor: colours.text,
      borderColor: colours.text,
      borderWidth: 2,
    },
    refreshButton: {
      minWidth: 44,
      minHeight: 44,
      marginLeft: 8,
      alignItems: "center",
      justifyContent: "center",
    },
    selectionIndicator: {
      marginRight: 12,
      alignItems: "center",
      justifyContent: "center",
    },
    selectionIcon: {
      opacity: 0.8,
    },
    thumbnailSelected: {
      opacity: 0.8,
    },
    titleSelected: {
      color: colours.background,
      fontWeight: "bold",
    },
    noteSelected: {
      color: colours.background,
      opacity: 0.9,
    },
    detailsSelected: {
      color: colours.background,
      opacity: 0.8,
    },
    statusIndicators: {
      flexDirection: "row",
      alignItems: "center",
      marginLeft: 8,
      gap: 4,
    },
    headerUnsyncedBadge: {
      backgroundColor: colours.text,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 8,
      borderWidth: 0.5,
      borderColor: colours.background,
    },
    headerBadgeText: {
      fontSize: webTextSize(10),
      fontWeight: "bold",
      color: colours.background,
    },
  });

export default CropGroupSection;
