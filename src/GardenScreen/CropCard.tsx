import React from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { CropIndexEntry } from "../context/garden/GardenTypes";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import CropTypePill from "./CropTypePill";
import {
  formatCropDate,
  getCreatorName,
  getCropType,
  getDisplayDate,
} from "./cropDisplay";
import type { GardenSortKey } from "./cropDisplay";

type CropCardProps = {
  entry: CropIndexEntry;
  /** Card width in px; the card is square. */
  size: number;
  /** Show the type pill (hidden when the crops are already grouped by type). */
  showType: boolean;
  /** Show the creator's name under the details (when sorting or grouping by creator). */
  showCreator: boolean;
  /** Picks which date the card shows. */
  sortKey: GardenSortKey;
  imageFailed: boolean;
  onImageError: (cropId: string) => void;
  onPress: (entry: CropIndexEntry) => void;
  onLongPress?: (entry: CropIndexEntry) => void;
  isSelectionMode: boolean;
  isSelected: boolean;
  isRefreshing: boolean;
  /** Set only when the crop can be refreshed right now. */
  onRefreshPress?: (entry: CropIndexEntry) => void;
};

/** Square crop card for the Garden screen's gallery view. */
const CropCard: React.FC<CropCardProps> = ({
  entry,
  size,
  showType,
  showCreator,
  sortKey,
  imageFailed,
  onImageError,
  onPress,
  onLongPress,
  isSelectionMode,
  isSelected,
  isRefreshing,
  onRefreshPress,
}) => {
  const { colours, displayCreatedBy } = useTheme();
  const themedStyles = styles(colours);

  const imageUri = entry.localImageUri ?? entry.remoteImageUrl;
  const isUnsynced = entry.isDirty === true;
  const itemsText = `${entry.bookCount} item${entry.bookCount === 1 ? "" : "s"}`;
  const refreshedAt = entry.cultivation?.lastRefreshedAt;
  const displayDate = getDisplayDate(entry, sortKey);
  const creatorName = getCreatorName(entry);
  const creatorLine =
    showCreator && displayCreatedBy && creatorName ? `by ${creatorName}` : null;

  // Details that don't fit on the card are still available to screen readers.
  const accessibilityLabel = [
    entry.name,
    // accessibilityState.selected is not exposed on web buttons.
    isWeb && isSelected ? "Selected" : null,
    entry.notes?.trim(),
    `Type ${getCropType(entry)}`,
    itemsText,
    `Created ${formatCropDate(entry.dateCreated)}`,
    entry.lastEdited ? `Edited ${formatCropDate(entry.lastEdited)}` : null,
    refreshedAt ? `Refreshed ${formatCropDate(refreshedAt)}` : null,
    displayCreatedBy && creatorName ? `by ${creatorName}` : null,
    entry.notifiedTarget ? `Marked for ${entry.notifiedTarget}` : null,
    isUnsynced ? "Unsynced" : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <View style={{ width: size, height: size }}>
      <TouchableOpacity
        style={[themedStyles.card, isSelected && themedStyles.cardSelected]}
        onPress={() => onPress(entry)}
        onLongPress={() => onLongPress?.(entry)}
        delayLongPress={500}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ selected: isSelected }}
      >
        <View style={themedStyles.imageArea}>
          {imageUri && !imageFailed ? (
            <Image
              source={{ uri: imageUri }}
              style={themedStyles.image}
              resizeMode="cover"
              onError={() => onImageError(entry.id)}
            />
          ) : (
            <Image
              source={require("../../assets/logonew.png")}
              style={themedStyles.placeholder}
              resizeMode="contain"
            />
          )}
          {(showType || isUnsynced || entry.notifiedTarget) && (
            <View style={themedStyles.badges}>
              {showType && <CropTypePill type={entry.type} size="xs" onImage />}
              {isUnsynced && (
                <View style={themedStyles.unsyncedBadge}>
                  <Text style={themedStyles.unsyncedText}>UNSYNCED</Text>
                </View>
              )}
              {entry.notifiedTarget ? (
                <View style={themedStyles.notifyBadge}>
                  <Text style={themedStyles.notifyText} numberOfLines={1}>
                    {entry.notifiedTarget}
                  </Text>
                </View>
              ) : null}
            </View>
          )}
        </View>

        <View style={themedStyles.textArea}>
          <Text
            style={themedStyles.title}
            numberOfLines={2}
            ellipsizeMode="tail"
          >
            {entry.name}
          </Text>
          <Text style={themedStyles.details} numberOfLines={1}>
            {itemsText} •{" "}
            {isRefreshing ? "Refreshing…" : formatCropDate(displayDate.value)}
          </Text>
          {creatorLine ? (
            <Text style={themedStyles.details} numberOfLines={1}>
              {creatorLine}
            </Text>
          ) : null}
        </View>
      </TouchableOpacity>

      {isSelectionMode && (
        <View style={[themedStyles.overlay, themedStyles.selectionTick]}>
          <Ionicons
            name={isSelected ? "checkmark-circle" : "ellipse-outline"}
            size={24}
            color={colours.text}
          />
        </View>
      )}

      {/* A sibling of the card, not a child: buttons can't be nested on web. */}
      {onRefreshPress && (
        <TouchableOpacity
          style={[themedStyles.overlay, themedStyles.refreshButton]}
          onPress={() => onRefreshPress(entry)}
          disabled={isRefreshing}
          accessibilityRole="button"
          accessibilityLabel={`Refresh ${entry.name}`}
          hitSlop={6}
        >
          {isRefreshing ? (
            <ActivityIndicator size="small" color={colours.text} />
          ) : (
            <Ionicons name="refresh" size={20} color={colours.text} />
          )}
        </TouchableOpacity>
      )}
    </View>
  );
};

const isWeb = Platform.OS === "web";

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    card: {
      flex: 1,
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderRadius: 8,
      borderWidth: 1,
      overflow: "hidden",
    },
    cardSelected: {
      borderColor: colours.text,
      borderWidth: 3,
    },
    imageArea: {
      flex: 1,
      width: "100%",
      minHeight: 0,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colours.background,
    },
    image: {
      ...StyleSheet.absoluteFillObject,
      width: "100%",
      height: "100%",
    },
    placeholder: {
      width: "50%",
      height: "60%",
    },
    textArea: {
      width: "100%",
      paddingHorizontal: 8,
      paddingVertical: 6,
      borderTopWidth: 1,
      borderTopColor: colours.border,
    },
    title: {
      fontSize: isWeb ? 14 : 13,
      lineHeight: isWeb ? 18 : 17,
      fontWeight: "600",
      textAlign: "left",
      color: colours.text,
    },
    details: {
      marginTop: 2,
      fontSize: isWeb ? 12 : 11,
      color: colours.text,
      textAlign: "left",
    },
    badges: {
      position: "absolute",
      left: 6,
      right: 6,
      bottom: 6,
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 4,
    },
    unsyncedBadge: {
      backgroundColor: colours.text,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.background,
      paddingHorizontal: 6,
      paddingVertical: 2,
    },
    unsyncedText: {
      fontSize: 10,
      fontWeight: "bold",
      color: colours.background,
    },
    notifyBadge: {
      flexShrink: 1,
      backgroundColor: colours.secondary,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colours.border,
      paddingHorizontal: 8,
      paddingVertical: 2,
    },
    notifyText: {
      fontSize: 11,
      fontWeight: "700",
      color: colours.background,
    },
    overlay: {
      position: "absolute",
      top: 8,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colours.panelBackground,
    },
    selectionTick: {
      left: 8,
      width: 28,
      height: 28,
      borderRadius: 14,
      pointerEvents: "none",
    },
    refreshButton: {
      right: 8,
      width: 34,
      height: 34,
      borderRadius: 17,
      borderWidth: 1,
      borderColor: colours.border,
    },
  });

export default CropCard;
