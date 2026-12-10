import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Platform,
  TextInput,
  KeyboardAvoidingView,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Button from "../components/Button";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";

interface DatabaseNewGardenModalProps {
  visible: boolean;
  onClose: () => void;
  onCreateGarden: (gardenName: string) => Promise<void>;
}

const DatabaseNewGardenModal: React.FC<DatabaseNewGardenModalProps> = ({
  visible,
  onClose,
  onCreateGarden,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const [newGardenName, setNewGardenName] = useState("");
  const [isCreatingGarden, setIsCreatingGarden] = useState(false);

  const handleClose = () => {
    if (isCreatingGarden) {
      return;
    }
    setNewGardenName("");
    onClose();
  };

  const handleCreateGarden = async () => {
    if (!newGardenName.trim()) {
      if (Platform.OS === "web") {
        alert("Please enter a garden name.");
      }
      return;
    }

    setIsCreatingGarden(true);
    try {
      await onCreateGarden(newGardenName.trim());
      setNewGardenName("");
      onClose();
    } catch (error) {
      console.error("[DatabaseNewGardenModal] Error creating garden:", error);
      if (Platform.OS === "web") {
        alert("An error occurred while creating garden.");
      }
    } finally {
      setIsCreatingGarden(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={handleClose}
    >
      <View style={themedStyles.modalOverlay}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={themedStyles.keyboardAvoidingView}
          keyboardVerticalOffset={Platform.OS === "ios" ? 24 : 0}
        >
          <ScrollView
            style={themedStyles.modalScrollView}
            contentContainerStyle={themedStyles.modalScrollContainer}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={themedStyles.gardenSelectionModal}>
              <View style={themedStyles.modalHeader}>
                <Ionicons
                  name="add-circle-outline"
                  size={32}
                  color={colours.primary}
                />
              </View>
              <Text style={themedStyles.modalTitle}>Create New Garden</Text>
              <Text style={themedStyles.modalDescription}>
                Garden will be created locally and synced to the database on
                first sync.
              </Text>

              <View style={themedStyles.inputContainer}>
                <Text style={themedStyles.inputLabel}>Garden Name</Text>
                <TextInput
                  style={themedStyles.textInput}
                  value={newGardenName}
                  onChangeText={setNewGardenName}
                  placeholder="Enter garden name"
                  placeholderTextColor={colours.text + "60"}
                  autoFocus={true}
                  editable={!isCreatingGarden}
                />
              </View>

              <View style={themedStyles.modalButtons}>
                <Button
                  label="Cancel"
                  variant="neutral"
                  size="md"
                  style={themedStyles.modalButton}
                  onPress={handleClose}
                  disabled={isCreatingGarden}
                />
                <Button
                  label={isCreatingGarden ? undefined : "Create"}
                  accessibilityLabel="Create garden"
                  variant="primary"
                  size="md"
                  loading={isCreatingGarden}
                  style={themedStyles.modalButton}
                  onPress={handleCreateGarden}
                  disabled={!newGardenName.trim() || isCreatingGarden}
                />
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    keyboardAvoidingView: {
      flex: 1,
      width: "100%",
    },
    modalScrollView: {
      flex: 1,
      width: "100%",
    },
    modalScrollContainer: {
      flexGrow: 1,
      alignItems: "center",
      justifyContent: "center",
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
    },
    gardenSelectionModal: {
      backgroundColor: colours.panelBackground,
      borderRadius: 12,
      padding: 24,
      width: "90%",
      maxWidth: 500,
      maxHeight: "100%",
      borderWidth: 1,
      borderColor: colours.border,
      ...(Platform.OS !== "web"
        ? {
            ...(Platform.OS === "android" && {
              elevation: 5,
            }),
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 8,
          }
        : null),
    },
    modalHeader: {
      marginBottom: 16,
      alignItems: "center",
    },
    modalTitle: {
      fontSize: 20,
      fontWeight: "bold",
      color: colours.text,
      marginBottom: 8,
      textAlign: "center",
    },
    modalDescription: {
      fontSize: 14,
      color: colours.text,
      opacity: 0.7,
      textAlign: "center",
      marginBottom: 20,
      lineHeight: 20,
    },
    inputContainer: {
      width: "100%",
      marginBottom: 20,
    },
    inputLabel: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 8,
    },
    textInput: {
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      padding: 12,
      fontSize: 16,
      color: colours.text,
    },
    modalButtons: {
      flexDirection: "row",
      gap: 12,
      width: "100%",
      justifyContent: "space-between",
      marginTop: 4,
    },
    modalButton: {
      flex: 1,
    },
  });

export default DatabaseNewGardenModal;
