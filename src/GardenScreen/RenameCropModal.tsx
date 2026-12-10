import React from "react";
import {
  View,
  Text,
  Modal,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Platform,
  KeyboardAvoidingView,
  Keyboard,
} from "react-native";
import { SearchParams } from "../context/SavedCrops";
import { Item } from "../types/types";
import { Book } from "../types/types";
import { Crop } from "../types/types";
import { lightColours } from "../styles/colours";
import { useTheme } from "../context/ThemeContext";

// Type definition for the list item
type SavedListItem = {
  id: string;
  name: string;
  items: Book[];
  dateCreated: string;
  searchParams?: SearchParams;
};

interface RenameListModalProps {
  visible: boolean;
  selectedList: Crop | null;
  newListName: string;
  setNewListName: (name: string) => void;
  onRenameList: () => void;
  onClose: () => void;
}

const RenameCropModal: React.FC<RenameListModalProps> = ({
  visible,
  selectedList,
  newListName,
  setNewListName,
  onRenameList,
  onClose,
}) => {
  // Use ThemeContext instead of useColorScheme
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={themedStyles.modalOverlay}
      >
        <View
          style={[themedStyles.modalContent, { width: "80%", maxWidth: 400 }]}
          onStartShouldSetResponder={() => true}
          onResponderRelease={() => Keyboard.dismiss()}
        >
          <Text style={themedStyles.modalTitle}>Rename Crop</Text>
          <View style={themedStyles.createInputContainer}>
            <Text style={themedStyles.createInputLabel}>
              {selectedList ? `Rename "${selectedList.name}" to:` : "New Name:"}
            </Text>
            <TextInput
              style={themedStyles.createInput}
              value={newListName}
              onChangeText={setNewListName}
              placeholder="Enter new name"
              autoFocus
            />
            <View style={themedStyles.createInputButtons}>
              <TouchableOpacity
                style={themedStyles.createInputCancelButton}
                onPress={onClose}
              >
                <Text style={themedStyles.createInputCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={themedStyles.createInputCreateButton}
                onPress={onRenameList}
              >
                <Text style={themedStyles.createInputCreateText}>Save</Text>
              </TouchableOpacity>
            </View>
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
    },
    modalContent: {
      backgroundColor: colours.panelBackground,
      borderRadius: 8,
      padding: 16,
      borderColor: colours.border,
      borderWidth: 1,
      ...(Platform.OS !== "web"
        ? {
            elevation: 5,
          }
        : null),
      width: "80%",
      maxWidth: 400,
    },
    keyboardView: {
      width: "80%",
      maxWidth: 500,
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
    createInputButtons: {
      flexDirection: "row",
      justifyContent: "space-between",
    },
    createInputCancelButton: {
      padding: 12,
      borderRadius: 4,
      backgroundColor: colours.panelBackground, // light blue
      flex: 0.48,
      alignItems: "center",
      borderColor: colours.border,
      borderWidth: 1,
    },
    createInputCancelText: {
      color: colours.text, // blue
      fontSize: 16,
      fontWeight: "500",
    },
    createInputCreateButton: {
      padding: 12,
      borderRadius: 4,
      backgroundColor: colours.panelBackground, // magenta
      flex: 0.48,
      alignItems: "center",
      borderColor: colours.border,
      borderWidth: 1,
    },
    createInputCreateText: {
      color: colours.text,
      fontSize: 16,
      fontWeight: "500",
    },
  });

export default RenameCropModal;
