import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { lightColours } from "../styles/colours";
import { useTheme } from "../context/ThemeContext";
import { CropIndexEntry } from "../context/garden/GardenTypes";

interface BatchMergeModalProps {
  visible: boolean;
  selectedCropIds: Set<string>;
  availableCrops: CropIndexEntry[];
  onMerge: (newCropName: string, preserveOriginals: boolean) => void;
  onClose: () => void;
}

const BatchMergeModal: React.FC<BatchMergeModalProps> = ({
  visible,
  selectedCropIds,
  availableCrops,
  onMerge,
  onClose,
}) => {
  const [newCropName, setNewCropName] = useState<string>("");
  const [preserveOriginals, setPreserveOriginals] = useState<boolean>(true);

  const { colours } = useTheme();
  const themedStyles = styles(colours);

  // Get selected crops
  const selectedCrops = availableCrops.filter((crop) =>
    selectedCropIds.has(crop.id),
  );

  // Auto-populate name with datetime when modal opens
  useEffect(() => {
    if (visible) {
      const now = new Date();
      const dateStr = now.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
      const timeStr = now.toLocaleTimeString(undefined, {
        hour: "2-digit",
        minute: "2-digit",
      });
      setNewCropName(`Merged crop ${dateStr} ${timeStr}`);
    }
  }, [visible]);

  const handleMerge = () => {
    if (!newCropName.trim()) {
      if (Platform.OS === "web") {
        alert("Please enter a name for the merged crop.");
      } else {
        Alert.alert(
          "Name Required",
          "Please enter a name for the merged crop.",
        );
      }
      return;
    }

    if (selectedCrops.length < 2) {
      if (Platform.OS === "web") {
        alert("At least 2 crops are required for merging.");
      } else {
        Alert.alert(
          "Selection Required",
          "At least 2 crops are required for merging.",
        );
      }
      return;
    }

    const totalBooks = selectedCrops.reduce(
      (sum, crop) => sum + crop.bookCount,
      0,
    );
    const cropList = selectedCrops
      .map((crop) => `"${crop.name}" (${crop.bookCount})`)
      .join(", ");

    const preservationMessage = preserveOriginals
      ? "\n\nOriginal crops will be kept."
      : "\n\nOriginal crops will be deleted.";

    const confirmMessage = `Create new crop "${newCropName.trim()}" with ${totalBooks} books from ${
      selectedCrops.length
    } crops: ${cropList}?${preservationMessage}`;

    if (Platform.OS === "web") {
      if (window.confirm(confirmMessage)) {
        onMerge(newCropName.trim(), preserveOriginals);
        handleClose();
      }
    } else {
      Alert.alert("Confirm Merge", confirmMessage, [
        { text: "Cancel", style: "cancel" },
        {
          text: "Merge",
          style: "default",
          onPress: () => {
            onMerge(newCropName.trim(), preserveOriginals);
            handleClose();
          },
        },
      ]);
    }
  };

  const handleClose = () => {
    setNewCropName("");
    setPreserveOriginals(true);
    onClose();
  };

  if (selectedCrops.length < 2) {
    return null;
  }

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="slide"
      onRequestClose={handleClose}
    >
      <View style={themedStyles.modalOverlay}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={themedStyles.keyboardAvoidingView}
        >
          <View style={themedStyles.modalContent}>
            <View style={themedStyles.header}>
              <Text style={themedStyles.title}>
                Merge {selectedCrops.length} Crops
              </Text>
              <Text style={themedStyles.subtitle}>
                Combine all books into a single crop
              </Text>
            </View>

            {/* Name + keep-originals always at top */}
            <View style={themedStyles.topOptions}>
              <View style={themedStyles.inputContainer}>
                <Text style={themedStyles.inputLabel}>New Crop Name</Text>
                <TextInput
                  style={themedStyles.textInput}
                  value={newCropName}
                  onChangeText={setNewCropName}
                  placeholder="Enter name for merged crop"
                  placeholderTextColor={colours.text + "80"}
                  returnKeyType="done"
                  blurOnSubmit={true}
                />
              </View>

              <TouchableOpacity
                style={themedStyles.checkboxRow}
                onPress={() => setPreserveOriginals(!preserveOriginals)}
              >
                <Ionicons
                  name={preserveOriginals ? "checkbox" : "square-outline"}
                  size={24}
                  color={colours.primary}
                />
                <Text style={themedStyles.checkboxLabel}>
                  Keep original crops
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={themedStyles.cropListLabel}>Crops being merged:</Text>
            <ScrollView
              style={themedStyles.cropList}
              keyboardShouldPersistTaps="handled"
            >
              {selectedCrops.map((crop) => (
                <View key={crop.id} style={themedStyles.cropItem}>
                  <View style={themedStyles.cropInfo}>
                    <Text style={themedStyles.cropName}>{crop.name}</Text>
                    <Text style={themedStyles.cropDetails}>
                      {crop.bookCount} books • {crop.type}
                    </Text>
                  </View>
                </View>
              ))}
            </ScrollView>

            <View style={themedStyles.buttonContainer}>
              <TouchableOpacity
                style={[themedStyles.button, themedStyles.cancelButton]}
                onPress={handleClose}
              >
                <Text style={themedStyles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  themedStyles.button,
                  themedStyles.mergeButton,
                  !newCropName.trim() && themedStyles.disabledButton,
                ]}
                onPress={handleMerge}
                disabled={!newCropName.trim()}
              >
                <Text style={themedStyles.mergeButtonText}>
                  Create Merged Crop
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "flex-end",
    },
    keyboardAvoidingView: {
      flex: 1,
      justifyContent: "flex-end",
    },
    modalContent: {
      backgroundColor: colours.background,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      maxHeight: "90%",
      minHeight: "60%",
      flex: 1,
    },
    header: {
      padding: 20,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    title: {
      fontSize: 20,
      fontWeight: "bold",
      color: colours.text,
      marginBottom: 4,
    },
    subtitle: {
      fontSize: 14,
      color: colours.text,
      opacity: 0.7,
    },
    topOptions: {
      padding: 16,
      paddingBottom: 8,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    cropListLabel: {
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 4,
      fontSize: 12,
      fontWeight: "600" as const,
      color: colours.text,
      opacity: 0.5,
      textTransform: "uppercase" as const,
      letterSpacing: 0.5,
    },
    cropList: {
      maxHeight: 200,
      paddingHorizontal: 12,
      paddingVertical: 4,
    },
    cropItem: {
      paddingVertical: 8,
      paddingHorizontal: 10,
      marginBottom: 4,
      backgroundColor: colours.panelBackground,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colours.border,
    },
    cropInfo: {
      flex: 1,
    },
    cropName: {
      fontSize: 14,
      fontWeight: "500" as const,
      color: colours.text,
      marginBottom: 2,
    },
    cropDetails: {
      fontSize: 12,
      color: colours.text,
      opacity: 0.6,
    },
    inputContainer: {
      marginBottom: 20,
    },
    inputLabel: {
      fontSize: 16,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 8,
    },
    textInput: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      padding: 12,
      fontSize: 16,
      color: colours.text,
      backgroundColor: colours.panelBackground,
    },
    checkboxRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 8,
    },
    checkboxLabel: {
      fontSize: 16,
      color: colours.text,
      marginLeft: 12,
      flex: 1,
    },
    buttonContainer: {
      flexDirection: "row",
      padding: 16,
      gap: 12,
    },
    button: {
      flex: 1,
      padding: 16,
      borderRadius: 8,
      alignItems: "center",
    },
    cancelButton: {
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
    },
    cancelButtonText: {
      color: colours.text,
      fontSize: 16,
      fontWeight: "600",
    },
    mergeButton: {
      backgroundColor: colours.text, // Use text color for monochrome
    },
    mergeButtonText: {
      color: colours.background,
      fontSize: 16,
      fontWeight: "600",
    },
    disabledButton: {
      opacity: 0.5,
    },
  });

export default BatchMergeModal;
