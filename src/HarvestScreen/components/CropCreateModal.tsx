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
  Alert,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { CROP_TYPE_OPTIONS, DEFAULT_CROP_TYPE } from "../../utils/cropType";

interface CropCreateModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: (name: string, type: string, openAfterSaving: boolean) => void;
}

const CROP_TYPES = [...CROP_TYPE_OPTIONS];

/**
 * CropCreateModal Component
 *
 * Simplified modal for creating new crops.
 * Features:
 * - Name input with auto-generated default
 * - Type dropdown selection
 * - Option to open crop after creation
 * - Clean, minimal UI focused on essential fields only
 */
const CropCreateModal: React.FC<CropCreateModalProps> = ({
  visible,
  onClose,
  onSave,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const [tempName, setTempName] = useState("");
  const [selectedType, setSelectedType] = useState(DEFAULT_CROP_TYPE);
  const [showTypeDropdown, setShowTypeDropdown] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [openAfterSaving, setOpenAfterSaving] = useState(true);
  const textInputRef = useRef<TextInput>(null);

  // Generate default name when modal opens
  useEffect(() => {
    if (visible) {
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
      setSelectedType(DEFAULT_CROP_TYPE);
      setShowTypeDropdown(false);
      setOpenAfterSaving(true);

      // Focus the text input after a short delay on web
      if (Platform.OS === "web") {
        setTimeout(() => {
          textInputRef.current?.focus();
        }, 100);
      }
    }
  }, [visible]);

  const handleSave = async () => {
    // Validate name is not empty
    const trimmedName = tempName.trim();
    if (!trimmedName) {
      Alert.alert("Error", "Crop name cannot be empty");
      return;
    }

    try {
      setIsSaving(true);
      onSave(trimmedName, selectedType, openAfterSaving);
      onClose();
    } catch (error) {
      console.error("Error creating crop:", error);
      Alert.alert("Error", "Failed to create crop");
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setShowTypeDropdown(false);
    onClose();
  };

  const handleTypeSelect = (type: string) => {
    setSelectedType(type);
    setShowTypeDropdown(false);
  };

  // Handle backdrop press - close dropdown if open
  const handleBackdropPress = () => {
    if (showTypeDropdown) {
      setShowTypeDropdown(false);
    }
  };

  // Prevent event bubbling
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
      >
        <TouchableWithoutFeedback onPress={handleBackdropPress}>
          <View style={themedStyles.modalOverlay}>
            <TouchableWithoutFeedback onPress={handleModalContainerPress}>
              <View style={themedStyles.modalContainer}>
                <Text style={themedStyles.modalTitle}>Create New Crop</Text>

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

                {/* Open after saving checkbox */}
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
                      Open crop after creating
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Action Buttons */}
                <View style={themedStyles.buttonRow}>
                  <TouchableOpacity
                    style={themedStyles.button}
                    onPress={handleCancel}
                  >
                    <Text style={themedStyles.buttonText}>Cancel</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[themedStyles.button, themedStyles.createButton]}
                    onPress={handleSave}
                    disabled={isSaving}
                  >
                    {isSaving ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Text
                        style={[
                          themedStyles.buttonText,
                          themedStyles.createButtonText,
                        ]}
                      >
                        Create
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

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "center",
      alignItems: "center",
    },
    modalContainer: {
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
    nameInput: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 5,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 16,
      backgroundColor: colours.panelBackground,
      color: colours.text,
      minHeight: 48,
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
    buttonRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginTop: 4,
    },
    button: {
      paddingVertical: 12,
      paddingHorizontal: 20,
      borderRadius: 5,
      minWidth: 100,
      alignItems: "center",
      borderWidth: 1,
      borderColor: colours.border,
    },
    createButton: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
    },
    buttonText: {
      fontWeight: "600",
      fontSize: 16,
      color: colours.text,
    },
    createButtonText: {
      color: colours.text,
    },
  });

export default CropCreateModal;
