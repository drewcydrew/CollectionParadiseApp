import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  TextInput,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Dimensions,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { lightColours } from "../styles/colours";
import { useTheme } from "../context/ThemeContext";
import { useSavedCrops } from "../context/SavedCrops";

interface NewGardenModalProps {
  visible: boolean;
  onClose: () => void;
  isEdit?: boolean;
  initialName?: string;
  gardenIdToEdit?: string;
}

const NewGardenModal: React.FC<NewGardenModalProps> = ({
  visible,
  onClose,
  isEdit = false,
  initialName = "",
  gardenIdToEdit = "",
}) => {
  const { createNewGarden, renameGarden, refreshAvailableCollections } =
    useSavedCrops();

  const [inputValue, setInputValue] = useState(initialName);
  const [password, setPassword] = useState("");
  const [usePassword, setUsePassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false); // Add this state for password visibility

  // Get window dimensions to handle orientation changes
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;

  // Reset state when modal visibility changes
  React.useEffect(() => {
    if (visible) {
      setInputValue(initialName);
      setPassword("");
      setUsePassword(false);
    }
  }, [visible, initialName]);

  // Helper function to properly capitalize words
  const capitalizeWords = (text: string) => {
    return text
      .split(" ")
      .map((word) =>
        word.length > 0 ? word[0].toUpperCase() + word.slice(1) : "",
      )
      .join(" ");
  };

  // Generate a URL-friendly ID from a name
  const generateSafeId = (name: string) => {
    const baseId = name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");

    // Use both timestamp and random number for better uniqueness
    const timestamp = Date.now().toString().slice(-6);
    const random = Math.floor(Math.random() * 1000)
      .toString()
      .padStart(3, "0");
    return `${baseId}-${timestamp}-${random}`;
  };

  // Handle cancel button
  const handleCancel = () => {
    onClose();
  };

  // Function to create a new garden or rename existing one
  const handleSave = async () => {
    if (!inputValue.trim()) {
      Alert.alert("Error", "Garden name cannot be empty");
      return;
    }

    const displayName = capitalizeWords(inputValue.trim());

    try {
      setIsLoading(true);

      if (isEdit) {
        // Rename existing garden
        await renameGarden(gardenIdToEdit, displayName);
        await refreshAvailableCollections();
      } else {
        // Create new garden
        const uniqueId = generateSafeId(displayName);
        await createNewGarden(
          uniqueId,
          displayName,
          usePassword ? password.trim() : undefined,
        );
      }

      // Close the modal after saving
      onClose();
    } catch (error) {
      Alert.alert(
        "Error",
        `Failed to ${isEdit ? "rename" : "create"} garden: ${error}`,
      );
    } finally {
      setIsLoading(false);
    }
  };

  // Use ThemeContext instead of useColorScheme
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="slide"
      onRequestClose={handleCancel}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 40 : 0}
      >
        <View style={themedStyles.modalOverlay}>
          <View
            style={[
              themedStyles.modalContent,
              isLandscape && themedStyles.landscapeModalContent,
            ]}
          >
            {/* Modal title and other existing content... */}

            <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
              <View
                style={[
                  themedStyles.createInputContainer,
                  isLandscape && themedStyles.landscapeInputContainer,
                ]}
              >
                <Text style={themedStyles.createInputLabel}>
                  {isEdit ? "New Name:" : "Garden Name:"}
                </Text>
                <TextInput
                  style={themedStyles.createInput}
                  value={inputValue}
                  onChangeText={setInputValue}
                  placeholder="Enter name"
                  placeholderTextColor={colours.text}
                  autoCapitalize="words"
                  spellCheck={false}
                  autoFocus
                />

                {!isEdit && (
                  <>
                    <View style={themedStyles.passwordOption}>
                      <TouchableOpacity
                        style={themedStyles.checkbox}
                        onPress={() => setUsePassword(!usePassword)}
                      >
                        <View style={themedStyles.checkboxInner}>
                          {usePassword && (
                            <View style={themedStyles.checkboxSelected} />
                          )}
                        </View>
                      </TouchableOpacity>
                      <Text style={themedStyles.checkboxLabel}>
                        Password protect this garden
                      </Text>
                    </View>

                    {usePassword && (
                      <View style={themedStyles.passwordInputContainer}>
                        <TextInput
                          style={themedStyles.passwordInput}
                          value={password}
                          onChangeText={setPassword}
                          placeholder="Enter password"
                          placeholderTextColor={colours.text}
                          secureTextEntry={!showPassword}
                        />
                        <TouchableOpacity
                          style={themedStyles.showPasswordButton}
                          onPress={() => setShowPassword(!showPassword)}
                        >
                          <Ionicons
                            name={showPassword ? "eye-off" : "eye"}
                            size={24}
                            color={colours.text}
                          />
                        </TouchableOpacity>
                      </View>
                    )}
                  </>
                )}

                {/* Buttons section - no change */}
                <View style={themedStyles.createInputButtons}>
                  <TouchableOpacity
                    style={themedStyles.createInputCancelButton}
                    onPress={handleCancel}
                    disabled={isLoading}
                  >
                    <Text style={themedStyles.createInputCancelText}>
                      Cancel
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={themedStyles.createInputSaveButton}
                    onPress={handleSave}
                    disabled={isLoading}
                  >
                    {isLoading ? (
                      <ActivityIndicator size="small" color={colours.text} />
                    ) : (
                      <Text style={themedStyles.createInputSaveText}>
                        {isEdit ? "Save" : "Create"}
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

// Move styles into a function that takes colours as argument
const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    modalOverlay: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      paddingBottom: Platform.OS === "ios" ? 100 : 20,
    },
    modalContent: {
      width: "90%",
      //maxHeight: Platform.OS === "ios" ? "60%" : "70%",
      backgroundColor: colours.panelBackground,
      borderRadius: 8,
      borderColor: colours.border,
      borderWidth: 1,
      padding: 16,
      ...(Platform.OS !== "web"
        ? {
            shadowRadius: 4,
            elevation: 5,
          }
        : null),
    },
    passwordInputContainer: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 16,
    },
    passwordInput: {
      flex: 1,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 4,
      padding: 12,
      fontSize: 16,
      backgroundColor: colours.panelBackground,
      color: colours.text,
    },
    showPasswordButton: {
      position: "absolute",
      right: 12,
      padding: 4,
    },
    landscapeModalContent: {
      width: "70%", // Narrower in landscape
      maxHeight: Platform.OS === "ios" ? "85%" : "90%", // Taller in landscape
      flexDirection: "column", // Ensure vertical layout
    },
    landscapeInputContainer: {
      paddingHorizontal: 8,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: "bold",
      marginBottom: 16,
      textAlign: "center",
      color: colours.text,
    },
    createInputContainer: {
      marginBottom: 16,
    },
    createInputLabel: {
      fontSize: 16,
      fontWeight: "500",
      marginBottom: 8,
      color: colours.text,
    },
    createInput: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 4,
      padding: 12,
      fontSize: 16,
      backgroundColor: colours.panelBackground,
      marginBottom: 16,
      color: colours.text,
    },
    passwordOption: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 16,
    },
    checkbox: {
      width: 24,
      height: 24,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 4,
      justifyContent: "center",
      alignItems: "center",
      marginRight: 10,
      padding: 2,
    },
    checkboxInner: {
      width: "100%",
      height: "100%",
      justifyContent: "center",
      alignItems: "center",
    },
    checkboxSelected: {
      width: 14,
      height: 14,
      backgroundColor: colours.text,
      borderRadius: 2,
    },
    checkboxLabel: {
      color: colours.text,
      fontSize: 16,
    },
    createInputButtons: {
      flexDirection: "row",
      justifyContent: "space-between",
    },
    createInputCancelButton: {
      padding: 12,
      borderRadius: 4,
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      flex: 0.48,
      alignItems: "center",
    },
    createInputCancelText: {
      color: colours.text,
      fontSize: 16,
      fontWeight: "500",
    },
    createInputSaveButton: {
      padding: 12,
      borderRadius: 4,
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      flex: 0.48,
      alignItems: "center",
    },
    createInputSaveText: {
      color: colours.text,
      fontSize: 16,
      fontWeight: "500",
    },
  });

export default NewGardenModal;
