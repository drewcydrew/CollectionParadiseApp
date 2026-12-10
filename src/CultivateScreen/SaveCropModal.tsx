import React, { useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
  Keyboard,
} from "react-native";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import Button from "../components/Button";

interface SaveListModalProps {
  visible: boolean;
  listName: string;
  cropType?: string; // Add crop type prop
  onListNameChange: (name: string) => void;
  onSave: () => void;
  onClose: () => void;
}

const SaveCropModal: React.FC<SaveListModalProps> = ({
  visible,
  listName,
  cropType, // Destructure crop type
  onListNameChange,
  onSave,
  onClose,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  // Safe onSave handler to prevent double-saves
  const handleSave = () => {
    if (visible) {
      // Only save if modal is still visible
      onSave();
    }
  };

  return (
    <Modal
      animationType="fade"
      transparent={true}
      visible={visible}
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <View style={themedStyles.centeredView}>
          <TouchableWithoutFeedback>
            <KeyboardAvoidingView
              behavior={Platform.OS === "ios" ? "padding" : "height"}
              style={themedStyles.keyboardView}
            >
              <View style={themedStyles.modalView}>
                <Text style={themedStyles.modalTitle}>Save This Crop</Text>
                {/* Display crop type if provided */}
                {cropType && (
                  <Text style={themedStyles.cropTypeText}>
                    Type: {cropType}
                  </Text>
                )}
                <TextInput
                  style={themedStyles.input}
                  value={listName}
                  onChangeText={onListNameChange}
                  placeholder="Enter a name for this list"
                  placeholderTextColor={colours.text + "80"}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                />
                <View style={themedStyles.modalButtons}>
                  <Button
                    label="Cancel"
                    size="sm"
                    variant="neutral"
                    onPress={onClose}
                  />
                  <Button
                    label="Save"
                    size="sm"
                    variant="primary"
                    onPress={handleSave}
                  />
                </View>
              </View>
            </KeyboardAvoidingView>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    centeredView: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: "rgba(0,0,0,0.5)",
    },
    keyboardView: {
      width: "90%",
      maxWidth: 500,
    },
    modalView: {
      backgroundColor: colours.panelBackground,
      borderRadius: 12,
      padding: 20,
      ...(Platform.OS !== "web"
        ? {
            shadowOffset: {
              width: 0,
              height: 2,
            },
            shadowOpacity: 0.25,
            shadowRadius: 4,
            elevation: 5,
          }
        : null),
      borderColor: colours.border,
      borderWidth: 1,
    },
    input: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 6,
      padding: 10,
      marginBottom: 20,
      fontSize: 16,
      minHeight: 80,
      maxHeight: 120,
      textAlignVertical: "top",
      color: colours.text,
      backgroundColor: colours.background,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: "bold",
      marginBottom: 16,
      textAlign: "center",
      color: colours.text,
    },
    modalButtons: {
      flexDirection: "row",
      justifyContent: "space-between",
    },
    modalButton: {
      flex: 1,
      padding: 10,
      borderRadius: 6,
      alignItems: "center",
    },
    cancelButton: {
      marginRight: 8,
      backgroundColor: colours.background,
      borderColor: colours.border,
      borderWidth: 1,
    },
    cancelButtonText: {
      color: colours.text,
      fontWeight: "500",
    },
    confirmButton: {
      marginLeft: 8,
      backgroundColor: colours.primary, // Persian Teal — primary CTA
      borderColor: colours.primary,
      borderWidth: 1,
    },
    confirmButtonText: {
      color: "#fff",
      fontWeight: "500",
    },
    cropTypeText: {
      fontSize: 14,
      color: colours.text,
      textAlign: "center",
      marginBottom: 12,
      fontStyle: "italic",
      opacity: 0.8,
    },
  });

export default SaveCropModal;
