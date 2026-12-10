import React, { useState, useEffect, useRef } from "react";
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  Platform,
  KeyboardAvoidingView,
  TouchableWithoutFeedback,
  Keyboard,
  Alert,
  ScrollView,
  ActivityIndicator,
  Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import { useNavigation } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import { useTheme } from "../../context/ThemeContext";
import { useSettings } from "../../context/EndpointSettings";
import { lightColours } from "../../styles/colours";
import { Book, Crop } from "../../types/types";
import Button, { IconButton } from "../../components/Button";
import CultivationRefreshSection from "../../components/CultivationRefreshSection";
import {
  CROP_TYPE_OPTIONS,
  DEFAULT_CROP_TYPE,
  normalizeCropType,
} from "../../utils/cropType";

interface CropEditModalProps {
  visible: boolean;
  cropName: string;
  cropType: string;
  cropNotes?: string;
  cropImage: string | null;
  remoteImageUrl?: string | null;
  crop: Crop;
  onClose: () => void;
  onSave: (
    name: string,
    type: string,
    image: string | null,
    notes: string,
    openAfterSaving?: boolean,
  ) => void;
  onImageChange?: (newImageUri: string | null) => void;
  onSync?: () => void;
  isSyncing?: boolean;
  dirtyBooksCount?: number;
  /** Re-runs the crop's cultivation criteria. The refresh section is hidden when undefined. */
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

const CROP_TYPES = [...CROP_TYPE_OPTIONS];

/**
 * CropEditModal Component
 *
 * Modal for editing crop name, type, and image.
 * Features:
 * - Full screen modal with proper keyboard handling
 * - Type dropdown selection
 * - Image preview with update controls (device, camera, collage)
 * - Validation for required fields
 * - Save/Cancel functionality
 * - Clean, accessible UI matching app design
 */
const CropEditModal: React.FC<CropEditModalProps> = ({
  visible,
  cropName,
  cropType,
  cropNotes,
  cropImage,
  remoteImageUrl,
  crop,
  onClose,
  onSave,
  onImageChange,
  onSync,
  isSyncing = false,
  dirtyBooksCount = 0,
  onRefresh,
  isRefreshing = false,
}) => {
  const { colours } = useTheme();
  const { autosaveEnabled, setAutosaveEnabled } = useSettings();
  const themedStyles = styles(colours);
  const navigation = useNavigation<StackNavigationProp<any>>();

  const [tempName, setTempName] = useState(cropName);
  const [selectedType, setSelectedType] = useState(
    normalizeCropType(cropType, DEFAULT_CROP_TYPE),
  );
  const [tempNotes, setTempNotes] = useState(cropNotes ?? "");
  const [tempImage, setTempImage] = useState<string | null>(null);
  const [imageLoading, setImageLoading] = useState(false);
  const [showTypeDropdown, setShowTypeDropdown] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [openAfterSaving, setOpenAfterSaving] = useState(true);
  const [fullScreenVisible, setFullScreenVisible] = useState(false);
  const textInputRef = useRef<TextInput>(null);
  const displayImageUri = tempImage || remoteImageUrl || null;

  // Update temp values when props change
  useEffect(() => {
    if (visible) {
      // If cropName is empty (creating new crop), generate a default name
      if (!cropName) {
        const now = new Date();
        const dateStr = now.toLocaleDateString("en-US", {
          year: "numeric",
          month: "short",
          day: "numeric",
        });
        const timeStr = now.toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
        });
        setTempName(`New Crop - ${dateStr} ${timeStr}`);
      } else {
        setTempName(cropName);
      }
      setSelectedType(normalizeCropType(cropType, DEFAULT_CROP_TYPE));
      setTempNotes(cropNotes ?? "");
      setTempImage(cropImage || remoteImageUrl || null);
      setShowTypeDropdown(false);
      setOpenAfterSaving(true);

      // Focus the text input after a short delay on web
      if (Platform.OS === "web") {
        setTimeout(() => {
          textInputRef.current?.focus();
        }, 100);
      }
    }
  }, [visible, cropName, cropType, cropImage, remoteImageUrl]);
  // Save image to a permanent location in the app's file system
  const saveImageToFileSystem = async (tempUri: string): Promise<string> => {
    try {
      const fileExtension = tempUri.split(".").pop() || "jpg";
      const fileName = `${crop.id}_device_${Date.now()}.${fileExtension}`;
      const destinationUri = `${FileSystem.documentDirectory}images/${fileName}`;

      // Create directory if it doesn't exist
      const dirInfo = await FileSystem.getInfoAsync(
        `${FileSystem.documentDirectory}images`,
      );
      if (!dirInfo.exists) {
        await FileSystem.makeDirectoryAsync(
          `${FileSystem.documentDirectory}images`,
          { intermediates: true },
        );
      }

      // Copy the image to our permanent location
      await FileSystem.copyAsync({
        from: tempUri,
        to: destinationUri,
      });

      return destinationUri;
    } catch (error) {
      console.error(
        "[CropEditModal] Error saving image to file system:",
        error,
      );
      // If we fail to move the file, return the original URI as fallback
      return tempUri;
    }
  };

  // Handle image selection from device
  const handleFromDevice = async () => {
    try {
      // Request media library permissions
      const permissionResult =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permissionResult.granted) {
        Alert.alert(
          "Permission Required",
          "Please allow access to your photo library to select an image.",
        );
        return;
      }

      // Launch image picker
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [16, 9], // Landscape aspect ratio for crop images
        quality: 0.8,
        base64: false,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const selectedAsset = result.assets[0];

      setImageLoading(true);
      try {
        // Save the image to a permanent location and update local preview
        const permanentUri = await saveImageToFileSystem(selectedAsset.uri);

        // Update local state (preview only — will be committed on Done)
        setTempImage(permanentUri);
      } catch (error) {
        console.error("[CropEditModal] Error staging device image:", error);
        Alert.alert("Error", "Failed to stage image. Please try again.");
      } finally {
        setImageLoading(false);
      }
    } catch (error) {
      console.error(
        "[CropEditModal] Error selecting image from device:",
        error,
      );
      Alert.alert("Error", "Failed to access photo library. Please try again.");
      setImageLoading(false);
    }
  };

  // Handle camera button press
  const handleCameraPress = async () => {
    try {
      // Request camera permissions first
      const { status } = await ImagePicker.requestCameraPermissionsAsync();

      if (status !== "granted") {
        Alert.alert(
          "Permission Required",
          "Please allow camera access to take photos.",
        );
        return;
      }

      // Launch camera
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [16, 9], // Landscape aspect ratio for crop images
        quality: 0.8,
        base64: false,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const capturedAsset = result.assets[0];

      setImageLoading(true);
      try {
        // Save the captured image to a permanent location
        const permanentUri = await saveImageToFileSystem(capturedAsset.uri);

        // Update local state (preview only — will be committed on Done)
        setTempImage(permanentUri);
      } catch (error) {
        console.error("[CropEditModal] Error staging camera image:", error);
        Alert.alert("Error", "Failed to stage image. Please try again.");
      } finally {
        setImageLoading(false);
      }
    } catch (error) {
      console.error("[CropEditModal] Error accessing camera:", error);
      Alert.alert("Error", "Failed to access camera. Please try again.");
      setImageLoading(false);
    }
  };

  // Handle social tile creation
  const handleCreateCollage = () => {
    try {
      onClose();
      navigation.navigate("SocialTileScreen", {
        crop,
        books: (crop.books || []).filter((b) => !b.deleted),
      });
    } catch (error) {
      console.error("[CropEditModal] Error opening social tile:", error);
      Alert.alert("Error", "Failed to open Social Tile. Please try again.");
    }
  };
  const handleSave = async () => {
    // Validate name is not empty
    const trimmedName = tempName.trim();
    if (!trimmedName) {
      Alert.alert("Error", "Crop name cannot be empty");
      return;
    }

    try {
      setIsSaving(true);

      // Save name, type, notes and any pending image selection together
      onSave(trimmedName, selectedType, tempImage, tempNotes, openAfterSaving);
      onClose();
    } catch (error) {
      console.error("Error saving crop:", error);
      Alert.alert("Error", "Failed to save crop changes");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSyncPress = () => {
    if (!onSync || isSyncing) {
      return;
    }

    // Close the edit modal first to avoid stacking modal overlays
    onClose();

    // Allow the modal to unmount before starting sync
    setTimeout(() => {
      onSync();
    }, 50);
  };

  const handleCancel = () => {
    // Reset to original values
    setTempName(cropName);
    setSelectedType(normalizeCropType(cropType, DEFAULT_CROP_TYPE));
    setTempNotes(cropNotes ?? "");
    setTempImage(cropImage || remoteImageUrl || null); // Reset image to original
    setShowTypeDropdown(false);
    onClose();
  };

  const handleTypeSelect = (type: string) => {
    setSelectedType(type);
    setShowTypeDropdown(false);
  };

  // Handle backdrop press - close dropdown but don't close modal if dropdown is open
  const handleBackdropPress = () => {
    if (showTypeDropdown) {
      setShowTypeDropdown(false);
    }
  };

  // Handle modal container press - prevent event bubbling
  const handleModalContainerPress = (e: any) => {
    e.stopPropagation();
  };

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={handleCancel}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
      >
        <TouchableWithoutFeedback onPress={handleBackdropPress}>
          <View style={themedStyles.modalOverlay}>
            <TouchableWithoutFeedback onPress={handleModalContainerPress}>
              <View style={themedStyles.modalContainer}>
                <Text style={themedStyles.modalTitle}>Edit Crop</Text>

                {/* Scrollable content — keeps everything inside modal bounds when keyboard appears */}
                <ScrollView
                  style={themedStyles.modalScrollContent}
                  contentContainerStyle={
                    themedStyles.modalScrollContentContainer
                  }
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                  nestedScrollEnabled={true}
                >
                  {/* Name Input */}
                  <View style={themedStyles.inputSection}>
                    <Text style={themedStyles.labelText}>Name</Text>
                    <TextInput
                      ref={textInputRef}
                      style={themedStyles.nameInput}
                      value={tempName}
                      onChangeText={setTempName}
                      placeholder="Enter crop name"
                      placeholderTextColor={colours.text + "60"}
                      autoCapitalize="words"
                      multiline={false}
                      selectTextOnFocus={true}
                      autoFocus={false}
                      onFocus={() => {
                        setShowTypeDropdown(false);
                      }}
                    />
                  </View>

                  {/* Type Dropdown */}
                  <View style={themedStyles.inputSection}>
                    <Text style={themedStyles.labelText}>Type</Text>
                    <TouchableOpacity
                      style={themedStyles.dropdownButton}
                      onPress={() => setShowTypeDropdown(!showTypeDropdown)}
                    >
                      <Text style={themedStyles.dropdownButtonText}>
                        {selectedType}
                      </Text>
                      <Ionicons
                        name={showTypeDropdown ? "chevron-up" : "chevron-down"}
                        size={20}
                        color={colours.text}
                      />
                    </TouchableOpacity>

                    {showTypeDropdown && (
                      <View style={themedStyles.dropdownContainer}>
                        <ScrollView
                          style={themedStyles.dropdownScrollView}
                          nestedScrollEnabled={true}
                          showsVerticalScrollIndicator={true}
                        >
                          {CROP_TYPES.map((type, index) => (
                            <TouchableOpacity
                              key={type}
                              style={[
                                themedStyles.dropdownItem,
                                selectedType === type &&
                                  themedStyles.selectedDropdownItem,
                                index === CROP_TYPES.length - 1 &&
                                  themedStyles.lastDropdownItem,
                              ]}
                              onPress={() => handleTypeSelect(type)}
                            >
                              <Text
                                style={[
                                  themedStyles.dropdownItemText,
                                  selectedType === type &&
                                    themedStyles.selectedDropdownItemText,
                                ]}
                              >
                                {type}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </ScrollView>
                      </View>
                    )}
                  </View>

                  {/* Notes Input */}
                  <View style={themedStyles.inputSection}>
                    <Text style={themedStyles.labelText}>Notes</Text>
                    <TextInput
                      style={[themedStyles.nameInput, themedStyles.notesInput]}
                      value={tempNotes}
                      onChangeText={setTempNotes}
                      placeholder="Add notes about this crop…"
                      placeholderTextColor={colours.text + "60"}
                      multiline={true}
                      numberOfLines={3}
                      textAlignVertical="top"
                      onFocus={() => setShowTypeDropdown(false)}
                    />
                  </View>

                  {/* Image Section */}
                  <View style={themedStyles.imageSection}>
                    <Text style={themedStyles.labelText}>Crop Image</Text>

                    {/* Image Preview */}
                    <TouchableOpacity
                      style={themedStyles.imagePreviewContainer}
                      onPress={() =>
                        displayImageUri && setFullScreenVisible(true)
                      }
                      activeOpacity={displayImageUri ? 0.8 : 1}
                      disabled={!displayImageUri}
                    >
                      {displayImageUri ? (
                        <View style={themedStyles.imageWrapper}>
                          <Image
                            source={{ uri: displayImageUri }}
                            style={themedStyles.imagePreview}
                            resizeMode="contain"
                          />
                          {imageLoading && (
                            <View style={themedStyles.imageLoadingOverlay}>
                              <ActivityIndicator
                                size="small"
                                color={colours.primary}
                              />
                            </View>
                          )}
                          {/* Tap to expand indicator */}
                          {!imageLoading && (
                            <View style={themedStyles.expandIndicator}>
                              <Ionicons
                                name="expand-outline"
                                size={16}
                                color="#fff"
                              />
                            </View>
                          )}
                        </View>
                      ) : (
                        <View style={themedStyles.imagePlaceholder}>
                          <Ionicons
                            name="image-outline"
                            size={32}
                            color={colours.text}
                            style={{ opacity: 0.5 }}
                          />
                          <Text style={themedStyles.imagePlaceholderText}>
                            No image set
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>

                    {/* Image Action Buttons */}
                    <View style={themedStyles.imageActionButtons}>
                      <Button
                        label="Device"
                        icon="folder-outline"
                        variant="neutral"
                        size="sm"
                        fullWidth
                        style={themedStyles.imageActionButton}
                        onPress={handleFromDevice}
                        disabled={imageLoading}
                      />

                      <Button
                        label="Camera"
                        icon="camera-outline"
                        variant="neutral"
                        size="sm"
                        fullWidth
                        style={themedStyles.imageActionButton}
                        onPress={handleCameraPress}
                        disabled={imageLoading}
                      />

                      <Button
                        label="Collage"
                        icon="grid-outline"
                        variant="neutral"
                        size="sm"
                        fullWidth
                        style={themedStyles.imageActionButton}
                        onPress={handleCreateCollage}
                        disabled={imageLoading}
                      />
                    </View>
                  </View>

                  {/* Cultivation criteria + refresh */}
                  {crop.cultivation && onRefresh && (
                    <CultivationRefreshSection
                      cultivation={crop.cultivation}
                      isRefreshing={isRefreshing}
                      onRefresh={onRefresh}
                    />
                  )}

                  {/* Sync Section */}
                  {onSync && (
                    <View style={themedStyles.syncSection}>
                      <Button
                        label={
                          dirtyBooksCount > 0
                            ? `Sync Now (${dirtyBooksCount} change${dirtyBooksCount === 1 ? "" : "s"})`
                            : "Sync Now"
                        }
                        variant="secondary"
                        size="sm"
                        fullWidth
                        loading={isSyncing}
                        onPress={handleSyncPress}
                        disabled={isSyncing}
                      />
                    </View>
                  )}

                  {/* Navigation Checkbox - only show when creating new crop (empty cropName) */}
                  {!cropName && (
                    <View style={themedStyles.checkboxContainer}>
                      <TouchableOpacity
                        style={themedStyles.checkboxRow}
                        onPress={() => setOpenAfterSaving(!openAfterSaving)}
                        activeOpacity={0.7}
                      >
                        <View
                          style={[
                            themedStyles.checkbox,
                            openAfterSaving && themedStyles.checkboxChecked,
                          ]}
                        >
                          {openAfterSaving && (
                            <Ionicons
                              name="checkmark"
                              size={16}
                              color={colours.text}
                            />
                          )}
                        </View>
                        <Text style={themedStyles.checkboxLabel}>
                          Open crop after saving
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* Autosave toggle - always visible as it's a screen setting */}
                  <View style={themedStyles.checkboxContainer}>
                    <TouchableOpacity
                      style={themedStyles.checkboxRow}
                      onPress={() => setAutosaveEnabled(!autosaveEnabled)}
                      activeOpacity={0.7}
                    >
                      <View
                        style={[
                          themedStyles.checkbox,
                          autosaveEnabled && themedStyles.checkboxChecked,
                        ]}
                      >
                        {autosaveEnabled && (
                          <Ionicons
                            name="checkmark"
                            size={16}
                            color={colours.text}
                          />
                        )}
                      </View>
                      <Text style={themedStyles.checkboxLabel}>
                        Enable autosave
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Attribution — read-only, only shown when ownership data exists */}
                  {(crop.createdByName || crop.dateCreated) && (
                    <View style={themedStyles.attributionSection}>
                      {crop.createdByName && (
                        <Text style={themedStyles.attributionText}>
                          Created by{" "}
                          <Text style={themedStyles.attributionValue}>
                            {crop.createdByName}
                          </Text>
                        </Text>
                      )}
                      {crop.lastEditedByName &&
                        crop.lastEditedByName !== crop.createdByName && (
                          <Text style={themedStyles.attributionText}>
                            Last edited by{" "}
                            <Text style={themedStyles.attributionValue}>
                              {crop.lastEditedByName}
                            </Text>
                          </Text>
                        )}
                    </View>
                  )}
                </ScrollView>

                {/* Action Buttons — pinned outside scroll so always visible */}
                <View style={themedStyles.buttonDivider} />
                <View style={themedStyles.buttonRow}>
                  <Button
                    label="Cancel"
                    variant="neutral"
                    size="sm"
                    style={themedStyles.cancelButton}
                    onPress={handleCancel}
                  />

                  <Button
                    label="Done"
                    variant="primary"
                    size="sm"
                    loading={isSaving}
                    style={themedStyles.saveButton}
                    onPress={handleSave}
                    disabled={isSaving}
                  />
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>

      {/* Full Screen Image Modal */}
      <Modal
        visible={fullScreenVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setFullScreenVisible(false)}
      >
        <View style={themedStyles.fullScreenModalContainer}>
          {/* Close button */}
          <IconButton
            icon="close"
            accessibilityLabel="Close full-screen image"
            size="md"
            variant="overlay"
            style={themedStyles.fullScreenCloseButton}
            onPress={() => setFullScreenVisible(false)}
          />

          {/* Full screen image */}
          <TouchableOpacity
            style={themedStyles.fullScreenImageContainer}
            activeOpacity={1}
            onPress={() => setFullScreenVisible(false)}
          >
            {displayImageUri && (
              <Image
                source={{ uri: displayImageUri }}
                style={themedStyles.fullScreenImage}
                resizeMode="contain"
              />
            )}
          </TouchableOpacity>
        </View>
      </Modal>
    </Modal>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "center",
      alignItems: "center",
    },
    modalContainer: {
      width: "88%",
      maxWidth: 420,
      // Use flex shrink so the container never exceeds the available space after
      // KeyboardAvoidingView adjusts the window height on iOS.
      flexShrink: 1,
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 1,
      borderRadius: 14,
      paddingTop: 20,
      paddingHorizontal: 20,
      paddingBottom: 16,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.18,
            shadowRadius: 8,
            elevation: 8,
          }
        : null),
    },
    modalScrollContent: {
      // Takes remaining vertical space inside the container
      flexShrink: 1,
    },
    modalScrollContentContainer: {
      paddingBottom: 4,
    },
    modalTitle: {
      fontSize: 17,
      fontWeight: "700",
      marginBottom: 18,
      color: colours.text,
      textAlign: "center",
      letterSpacing: 0.2,
    },
    inputSection: {
      marginBottom: 16,
    },
    labelText: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 8,
    },
    nameInput: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 16,
      backgroundColor: colours.background,
      color: colours.text,
      minHeight: 48,
    },
    notesInput: {
      minHeight: 80,
    },
    dropdownButton: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 12,
      backgroundColor: colours.background,
    },
    dropdownButtonText: {
      fontSize: 16,
      color: colours.text,
    },
    dropdownContainer: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      backgroundColor: colours.background,
      marginTop: 4,
      maxHeight: 200,
      overflow: "hidden",
      zIndex: 1000,
      elevation: 1000,
    },
    dropdownScrollView: {
      maxHeight: 200,
    },
    dropdownItem: {
      paddingHorizontal: 12,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    lastDropdownItem: {
      borderBottomWidth: 0,
    },
    selectedDropdownItem: {
      backgroundColor: colours.idleText,
    },
    dropdownItemText: {
      fontSize: 16,
      color: colours.text,
    },
    selectedDropdownItemText: {
      fontWeight: "600",
    },
    helpText: {
      fontSize: 14,
      color: colours.text,
      opacity: 0.6,
      marginBottom: 20,
      fontStyle: "italic",
      textAlign: "center",
    },
    buttonDivider: {
      height: 1,
      backgroundColor: colours.border,
      marginHorizontal: -20,
      marginTop: 12,
      marginBottom: 12,
      opacity: 0.6,
    },
    buttonRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      gap: 10,
    },
    cancelButton: {
      flex: 1,
    },
    buttonDisabled: {
      opacity: 0.5,
    },
    syncSection: {
      marginBottom: 16,
    },
    saveButton: {
      flex: 1,
    },
    checkboxContainer: {
      marginBottom: 12,
      marginTop: 8,
    },
    checkboxRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    checkbox: {
      width: 20,
      height: 20,
      borderWidth: 2,
      borderColor: colours.border,
      borderRadius: 4,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: colours.background,
    },
    checkboxChecked: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.text,
    },
    checkboxLabel: {
      fontSize: 14,
      color: colours.text,
      flex: 1,
    },
    attributionSection: {
      marginTop: 16,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: colours.border,
      gap: 4,
    },
    attributionText: {
      fontSize: 12,
      color: colours.idleText,
    },
    attributionValue: {
      fontWeight: "600",
      color: colours.text,
    },
    imageSection: {
      marginBottom: 16,
    },
    imagePreviewContainer: {
      marginBottom: 10,
      borderRadius: 10,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
    },
    imageWrapper: {
      width: "100%",
      height: 180,
      position: "relative",
    },
    imagePreview: {
      width: "100%",
      height: "100%",
    },
    imageLoadingOverlay: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: "rgba(0, 0, 0, 0.3)",
    },
    imagePlaceholder: {
      width: "100%",
      height: 120,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: colours.background,
    },
    imagePlaceholderText: {
      fontSize: 12,
      color: colours.text,
      opacity: 0.6,
      marginTop: 8,
      fontStyle: "italic",
    },
    imageActionButtons: {
      flexDirection: "row",
      gap: 8,
      justifyContent: "space-between",
    },
    imageActionButton: {
      flex: 1,
      minWidth: 0,
    },
    expandIndicator: {
      position: "absolute",
      top: 8,
      right: 8,
      backgroundColor: "rgba(0, 0, 0, 0.6)",
      borderRadius: 12,
      padding: 4,
    },
    fullScreenModalContainer: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.95)",
      justifyContent: "center",
      alignItems: "center",
    },
    fullScreenCloseButton: {
      position: "absolute",
      top: 40,
      right: 20,
      zIndex: 10,
    },
    fullScreenImageContainer: {
      flex: 1,
      width: "100%",
      justifyContent: "center",
      alignItems: "center",
    },
    fullScreenImage: {
      width: "100%",
      height: "100%",
    },
  });

export default CropEditModal;
