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

type CropCardProps = {
  entry: CropIndexEntry;
  /** Card width in px; the card is square. */
  size: number;
  /** Accent colour of the crop's folder, used for the name. */
  titleColour: string;
  imageFailed: boolean;
  onImageError: (cropId: string) => void;
  formatDate: (dateString: string) => string;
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
  titleColour,
  imageFailed,
  onImageError,
  formatDate,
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

  // Details that don't fit on the card are still available to screen readers.
  const accessibilityLabel = [
    entry.name,
    // accessibilityState.selected is not exposed on web buttons.
    isWeb && isSelected ? "Selected" : null,
    entry.notes?.trim(),
    itemsText,
    `Created ${formatDate(entry.dateCreated)}`,
    refreshedAt ? `Refreshed ${formatDate(refreshedAt)}` : null,
    displayCreatedBy && entry.createdByName ? `by ${entry.createdByName}` : null,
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
          {(isUnsynced || entry.notifiedTarget) && (
            <View style={themedStyles.badges}>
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
            style={[themedStyles.title, { color: titleColour }]}
            numberOfLines={2}
            ellipsizeMode="tail"
          >
            {entry.name}
          </Text>
          <Text style={themedStyles.details} numberOfLines={1}>
            {itemsText} •{" "}
            {isRefreshing
              ? "Refreshing…"
              : formatDate(refreshedAt ?? entry.dateCreated)}
          </Text>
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
