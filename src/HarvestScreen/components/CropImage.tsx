import React, { useState, useEffect } from "react";
import {
  StyleSheet,
  View,
  Image,
  Text,
  ActivityIndicator,
  TouchableOpacity,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import { lightColours, darkColours } from "../../styles/colours";
import { Crop } from "../../types/types";
import CropEditModal from "./CropEditModal";
import { Book } from "../../types/types";
import Badge from "../../components/Badge";
import { IconButton } from "../../components/Button";

interface CropImageProps {
  crop: Crop;
  cropName: string;
  cropType: string;
  cropNotes?: string;
  localImageUri?: string | null;
  remoteImageUrl?: string | null;
  imageNeedsUpload?: boolean;
  onImageChange?: (newImageUri: string | null) => void;
  onNameChange?: (newName: string) => void;
  onTypeChange?: (newType: string) => void;
  onNotesChange?: (newNotes: string) => void;
  /** Called when the user presses Done in CropEditModal — fires with final values so the parent can save immediately without waiting for autosave. */
  onMetaSave?: (
    name: string,
    type: string,
    image: string | null,
    notes: string,
  ) => void;
  onSync?: () => void;
  isSyncing?: boolean;
  hasUnsavedChanges?: boolean;
  isSaving?: boolean;
  dirtyBooksCount?: number;
  /** Re-runs the crop's cultivation criteria. Refresh controls are hidden when undefined or the crop has no criteria. */
  onRefresh?: () => void;
  isRefreshing?: boolean;
  /** Called when the user taps the share button. When undefined the share button is hidden. */
  onSharePress?: () => void;
  onAddBooks?: () => void;
  onInputIsbns?: () => void;
  onScanBarcodes?: () => void;
  showBadges?: boolean;
  onToggleBadges?: () => void;
  showBadgeToggle?: boolean;
}

/**
 * CropImage Component
 *
 * Displays the crop's header image as a small thumbnail if available.
 * Shows crop name and type with edit button to open CropEditModal.
 * Handles various aspect ratios and provides loading states and error handling.
 *
 * Features:
 * - Small thumbnail display with consistent sizing
 * - Loading indicator during image load
 * - Error handling with fallback UI
 * - Responsive design for various aspect ratios
 * - Graceful degradation when no image is available
 * - Tapping opens CropEditModal for metadata and image updates
 */
const CropImage: React.FC<CropImageProps> = ({
  crop,
  cropName,
  cropType,
  cropNotes,
  localImageUri,
  remoteImageUrl,
  imageNeedsUpload = false,
  onImageChange,
  onNameChange,
  onTypeChange,
  onNotesChange,
  onMetaSave,
  onSync,
  isSyncing = false,
  hasUnsavedChanges = false,
  isSaving = false,
  dirtyBooksCount = 0,
  onRefresh,
  isRefreshing = false,
  onSharePress,
  onAddBooks,
  onInputIsbns,
  onScanBarcodes,
  showBadges = true,
  onToggleBadges,
  showBadgeToggle = false,
}) => {
  const [imageLoading, setImageLoading] = useState(true);
  const [imageError, setImageError] = useState(false);

  // State for edit modal
  const [editModalVisible, setEditModalVisible] = useState(false);

  // Use theme context instead of useColorScheme
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  // Display priority: localImageUri → remoteImageUrl → none
  const displayImageUri = localImageUri || remoteImageUrl || null;

  useEffect(() => {
    setImageError(false);
    setImageLoading(!!displayImageUri);
  }, [displayImageUri]);

  const handleImageLoad = () => {
    setImageLoading(false);
    setImageError(false);
  };

  const handleImageError = () => {
    setImageLoading(false);
    setImageError(true);
  };

  // Handle edit modal save
  const handleEditSave = (
    newName: string,
    newType: string,
    newImage: string | null,
    newNotes: string,
  ) => {
    if (newName !== cropName && onNameChange) {
      onNameChange(newName);
    }
    if (newType !== cropType && onTypeChange) {
      onTypeChange(newType);
    }
    if (newNotes !== (cropNotes ?? "") && onNotesChange) {
      onNotesChange(newNotes);
    }
    // Fire combined callback so parent can persist immediately (bypasses autosave delay).
    // Image is included here so it's committed atomically with name/type.
    onMetaSave?.(newName, newType, newImage, newNotes);
  };

  // Handle edit button press
  const handleEditPress = () => {
    if (isSyncing) {
      return;
    }
    setEditModalVisible(true);
  };

  return (
    <>
      {/* Thumbnail Container - opens edit modal */}
      <TouchableOpacity
        style={themedStyles.thumbnailContainer}
        onPress={handleEditPress}
        activeOpacity={0.8}
        disabled={isSyncing}
      >
        {displayImageUri ? (
          // Image exists - show normal image or error state
          imageError ? (
            // Error state - show fallback UI
            <View style={themedStyles.errorContainer}>
              <Ionicons
                name="image-outline"
                size={24}
                color={colours.text}
                style={themedStyles.errorIcon}
              />
              <Text style={themedStyles.errorText}>Failed to load image</Text>
            </View>
          ) : (
            // Normal state - show thumbnail with loading indicator
            <View style={themedStyles.imageContainer}>
              {imageLoading && (
                <View style={themedStyles.loadingOverlay}>
                  <ActivityIndicator size="small" color={colours.primary} />
                </View>
              )}

              <Image
                source={{ uri: displayImageUri }}
                style={themedStyles.thumbnailImage}
                resizeMode="cover"
                onLoad={handleImageLoad}
                onError={handleImageError}
              />

              {/* Local-only indicator badge - shown when image needs upload */}
              {imageNeedsUpload && localImageUri && (
                <View style={themedStyles.uploadBadge}>
                  <Ionicons
                    name="phone-portrait-outline"
                    size={14}
                    color="#FFFFFF"
                  />
                </View>
              )}
            </View>
          )
        ) : (
          // No image - show app icon placeholder
          <View style={themedStyles.placeholderContainer}>
            <Image
              source={require("../../../assets/logonew.png")}
              style={themedStyles.placeholderImage}
              resizeMode="contain"
            />
            <Text style={themedStyles.placeholderText}>Tap to add</Text>
          </View>
        )}

        {/* Crop metadata label */}
        <View style={themedStyles.imageLabel}>
          <View style={themedStyles.labelRow}>
            <View style={themedStyles.labelContent}>
              <Text style={themedStyles.labelText} numberOfLines={1}>
                {cropName || "Untitled Crop"}
              </Text>
              <Text style={themedStyles.tapHint} numberOfLines={1}>
                Tap to edit
              </Text>
            </View>

            {/* Status badge and edit button */}
            <View style={themedStyles.editButtonContainer}>
              {/* Status badge - shown when changes exist */}
              {hasUnsavedChanges && (
                <Badge
                  label={isSaving ? "Saving" : "Unsaved"}
                  tone={isSaving ? "primary" : "warning"}
                  icon={isSaving ? "sync" : "alert-circle"}
                  size="sm"
                />
              )}

              {/* Master badge visibility toggle */}
              {showBadgeToggle && onToggleBadges && (
                <IconButton
                  icon={showBadges ? "eye" : "eye-off"}
                  size="sm"
                  variant="neutral"
                  accessibilityLabel={showBadges ? "Hide badges" : "Show badges"}
                  onPress={onToggleBadges}
                />
              )}

              {/* Add book action buttons */}
              {onAddBooks && (
                <IconButton
                  icon="search"
                  size="sm"
                  variant="neutral"
                  accessibilityLabel="Search books"
                  onPress={onAddBooks}
                />
              )}

              {onInputIsbns && (
                <IconButton
                  icon="barcode-outline"
                  size="sm"
                  variant="neutral"
                  accessibilityLabel="Input barcodes"
                  onPress={onInputIsbns}
                />
              )}

              {onScanBarcodes && (
                <IconButton
                  icon="camera-outline"
                  size="sm"
                  variant="neutral"
                  accessibilityLabel="Scan barcodes"
                  onPress={onScanBarcodes}
                />
              )}

              {/* Refresh from cultivation criteria */}
              {crop.cultivation && onRefresh && (
                <IconButton
                  icon="refresh"
                  size="sm"
                  variant="neutral"
                  accessibilityLabel="Refresh crop from cultivation criteria"
                  onPress={onRefresh}
                  loading={isRefreshing}
                />
              )}

              {/* Share button */}
              {onSharePress && (
                <IconButton
                  icon="share-social-outline"
                  size="sm"
                  variant="ghost"
                  accessibilityLabel="Share crop"
                  onPress={onSharePress}
                />
              )}

              {/* Edit button */}
              <IconButton
                icon="create-outline"
                size="sm"
                variant="ghost"
                accessibilityLabel="Edit crop"
                onPress={handleEditPress}
                disabled={isSyncing}
              />
            </View>
          </View>
        </View>
      </TouchableOpacity>

      {/* Edit Modal */}
      <CropEditModal
        visible={editModalVisible}
        cropName={cropName}
        cropType={cropType}
        cropNotes={cropNotes}
        cropImage={localImageUri || null}
        remoteImageUrl={remoteImageUrl || null}
        crop={crop}
        onClose={() => setEditModalVisible(false)}
        onSave={handleEditSave}
        onImageChange={onImageChange}
        onSync={onSync}
        isSyncing={isSyncing}
        dirtyBooksCount={dirtyBooksCount}
        onRefresh={
          onRefresh
            ? () => {
                // Close this modal first; any refresh failure alert is
                // presented after it and iOS can't present two at once.
                setEditModalVisible(false);
                setTimeout(onRefresh, Platform.OS === "ios" ? 400 : 0);
              }
            : undefined
        }
        isRefreshing={isRefreshing}
      />
    </>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    // Thumbnail styles
    thumbnailContainer: {
      flexDirection: "row",
      alignItems: "center",
      marginHorizontal: 16,
      marginTop: 8,
      marginBottom: 16,
      backgroundColor: colours.panelBackground,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colours.border,
      padding: 12,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.1,
            shadowRadius: 2,
            elevation: 2,
          }
        : null),
    },
    imageContainer: {
      position: "relative",
      width: 80,
      height: 60,
      borderRadius: 8,
      overflow: "hidden",
      backgroundColor: colours.background,
    },
    thumbnailImage: {
      width: "100%",
      height: "100%",
    },
    uploadBadge: {
      position: "absolute",
      bottom: 4,
      right: 4,
      backgroundColor: colours.primary,
      borderRadius: 14,
      padding: 3,
      borderWidth: 2,
      borderColor: "#FFFFFF",
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.3,
            shadowRadius: 2,
            elevation: 3,
          }
        : null),
    },
    loadingOverlay: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: colours.background,
      zIndex: 1,
    },
    imageLabel: {
      flex: 1,
      marginLeft: 12,
    },
    labelRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    labelContent: {
      flex: 1,
      marginRight: 8,
    },
    labelText: {
      fontSize: 16,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 4,
    },
    tapHint: {
      fontSize: 12,
      color: colours.text,
      opacity: 0.6,
      fontStyle: "italic",
    },

    // Edit button container with inline status badge
    editButtonContainer: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },

    errorContainer: {
      width: 80,
      height: 60,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: colours.background,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
    },
    errorIcon: {
      opacity: 0.5,
      marginBottom: 4,
    },
    errorText: {
      fontSize: 10,
      color: colours.text,
      opacity: 0.7,
      textAlign: "center",
    },

    // Placeholder styles for when no image is set
    placeholderContainer: {
      width: 80,
      height: 60,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: colours.background,
      borderRadius: 8,
      overflow: "hidden",
    },
    placeholderImage: {
      width: 48,
      height: 48,
    },
    placeholderText: {
      fontSize: 10,
      color: colours.text,
      opacity: 0.7,
      textAlign: "center",
      fontStyle: "italic",
    },

  });

export default React.memo(CropImage);
