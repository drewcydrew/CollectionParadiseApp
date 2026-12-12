import React, { useState, useEffect } from "react";
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Modal,
  Platform,
  KeyboardAvoidingView,
  TouchableWithoutFeedback,
  Keyboard,
  Alert,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { lightColours } from "../styles/colours";
import { useTheme } from "../context/ThemeContext";
import { useGarden } from "../context/garden/GardenContext";
import { useCropActions } from "../context/crop/CropContext";
import {
  CROP_TYPE_OPTIONS,
  DEFAULT_CROP_TYPE,
  normalizeCropType,
} from "../utils/cropType";

interface RenameModalProps {
  visible: boolean;
  cropId: string;
  onCancel: () => void;
  title?: string;
}

const CROP_TYPES = [...CROP_TYPE_OPTIONS];

const RenameModal: React.FC<RenameModalProps> = ({
  visible,
  cropId,
  onCancel,
  title = "Crop Settings",
}) => {
  // NEW: Use ThemeContext instead of useColorScheme
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const { activeCropIndex } = useGarden();
  const { updateCropMetaById } = useCropActions();
  const [nameInputValue, setNameInputValue] = useState("");
  const [selectedType, setSelectedType] = useState(DEFAULT_CROP_TYPE);
  const [showTypeDropdown, setShowTypeDropdown] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Get the crop data from the lightweight index (no books needed)
  const crop = activeCropIndex.find((c) => c.id === cropId);
  const initialName = crop?.name || "";
  const initialType = normalizeCropType(crop?.type, DEFAULT_CROP_TYPE);

  // Update input values when modal becomes visible or crop changes
  useEffect(() => {
    if (visible && crop) {
      setNameInputValue(crop.name);
      setSelectedType(normalizeCropType(crop.type, DEFAULT_CROP_TYPE));
    }
  }, [visible, crop]);

  const handleCancel = () => {
    setNameInputValue(initialName);
    setSelectedType(initialType);
    setShowTypeDropdown(false);
    onCancel();
  };

  const handleSave = async () => {
    const nameChanged = nameInputValue.trim() !== initialName;
    const typeChanged = selectedType !== initialType;

    // Skip if nothing has changed or name is empty
    if (!nameChanged && !typeChanged) {
      onCancel();
      return;
    }

    if (nameChanged && !nameInputValue.trim()) {
      Alert.alert("Error", "Crop name cannot be empty");
      return;
    }

    try {
      setIsSaving(true);

      // Combine name + type into a single atomic update
      const updates: { name?: string; type?: string } = {};
      if (nameChanged) updates.name = nameInputValue.trim();
      if (typeChanged) updates.type = selectedType;

      const success = await updateCropMetaById(cropId, updates);

      if (success) {
        onCancel(); // Close the modal on success
      } else {
        Alert.alert("Error", "Failed to update crop settings");
      }
    } catch (error) {
      console.error("Error saving crop settings:", error);
      Alert.alert("Error", "Failed to update crop settings");
    } finally {
      setIsSaving(false);
    }
  };

  const handleTypeSelect = (type: string) => {
    setSelectedType(type);
    setShowTypeDropdown(false);
  };

  const handleBackdropPress = () => {
    if (showTypeDropdown) {
      setShowTypeDropdown(false);
    }
    Keyboard.dismiss();
  };

  const handleModalContainerPress = (event: { stopPropagation: () => void }) => {
    event.stopPropagation();
  };

  // Don't render if crop doesn't exist
  if (!crop) {
    return null;
  }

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
      >
        <TouchableWithoutFeedback onPress={handleBackdropPress}>
          <View style={themedStyles.modalOverlay}>
            <TouchableWithoutFeedback onPress={handleModalContainerPress}>
              <View style={themedStyles.renameModalContainer}>
                <Text style={themedStyles.modalTitle}>{title}</Text>

                {/* Name Input */}
                <View style={themedStyles.inputSection}>
                  <Text style={themedStyles.labelText}>Name</Text>
                  <TextInput
                    style={themedStyles.modalNameInput}
                    value={nameInputValue}
                    onChangeText={setNameInputValue}
                    placeholder="Enter crop name"
                    placeholderTextColor={colours.text}
                    autoCapitalize="words"
                    multiline={true}
                    selectTextOnFocus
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

                <View style={themedStyles.modalButtonsRow}>
                  <TouchableOpacity
                    style={themedStyles.modalButton}
                    onPress={handleCancel}
                  >
                    <Text style={themedStyles.modalButtonText}>Cancel</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[themedStyles.modalButton, themedStyles.saveButton]}
                    onPress={handleSave}
                    disabled={isSaving}
                  >
                    {isSaving ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Text
                        style={[
                          themedStyles.modalButtonText,
                          themedStyles.saveButtonText,
                        ]}
                      >
                        Save
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>
    </Modal>
  );
};

// Update styles to accept colours as a parameter
const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "center",
      alignItems: "center",
    },
    renameModalContainer: {
      width: "85%",
      maxWidth: 400,
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 1,
      borderRadius: 10,
      padding: 20,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.25,
            shadowRadius: 3.84,
            elevation: 5,
          }
        : null),
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: "bold",
      marginBottom: 20,
      color: colours.text,
      textAlign: "center",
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
    modalNameInput: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 5,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 16,
      backgroundColor: colours.panelBackground,
      color: colours.text,
      minHeight: 80,
      textAlignVertical: "top",
    },
    dropdownButton: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 5,
      paddingHorizontal: 12,
      paddingVertical: 12,
      backgroundColor: colours.panelBackground,
    },
    dropdownButtonText: {
      fontSize: 16,
      color: colours.text,
    },
    dropdownContainer: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 5,
      backgroundColor: colours.panelBackground,
      marginTop: 4,
      maxHeight: 200,
      overflow: "hidden",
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
    modalButtonsRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginTop: 20,
    },
    modalButton: {
      paddingVertical: 12,
      paddingHorizontal: 20,
      borderRadius: 5,
      minWidth: 100,
      alignItems: "center",
      borderWidth: 1,
      borderColor: colours.border,
    },
    saveButton: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
    },
    modalButtonText: {
      fontWeight: "600",
      fontSize: 16,
      color: colours.text,
    },
    saveButtonText: {
      color: colours.text,
    },
  });

export default RenameModal;
