import React, { useState } from "react";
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
import { Crop } from "../types/types";
import { CropIndexEntry } from "../context/garden/GardenTypes";

interface MergeCropModalProps {
  visible: boolean;
  sourceCrop: Crop | null;
  availableCrops: CropIndexEntry[];
  onMerge: (
    targetCropId: string,
    newCropName: string,
    preserveSource: boolean,
    preserveTarget: boolean,
  ) => void;
  onClose: () => void;
}

const MergeCropModal: React.FC<MergeCropModalProps> = ({
  visible,
  sourceCrop,
  availableCrops,
  onMerge,
  onClose,
}) => {
  const [selectedTargetId, setSelectedTargetId] = useState<string>("");
  const [newCropName, setNewCropName] = useState<string>("");
  const [preserveSource, setPreserveSource] = useState<boolean>(true);
  const [preserveTarget, setPreserveTarget] = useState<boolean>(true);
  const [hasManuallyEditedName, setHasManuallyEditedName] =
    useState<boolean>(false);

  const { colours } = useTheme();
  const themedStyles = styles(colours);

  // Filter out the source crop from available targets
  const targetCrops = availableCrops.filter(
    (crop) => crop.id !== sourceCrop?.id && !crop.isDeleted,
  );

  // Set initial name when modal opens with a source crop
  React.useEffect(() => {
    if (sourceCrop && !hasManuallyEditedName) {
      setNewCropName(sourceCrop.name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceCrop]);

  // Update name when target is selected, but only if user hasn't manually edited
  React.useEffect(() => {
    if (sourceCrop && selectedTargetId) {
      const targetCrop = targetCrops.find(
        (crop) => crop.id === selectedTargetId,
      );
      if (targetCrop && !hasManuallyEditedName) {
        setNewCropName(`${sourceCrop.name} + ${targetCrop.name}`);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTargetId]);

  // Reset manual edit flag when target changes
  React.useEffect(() => {
    setHasManuallyEditedName(false);
  }, [selectedTargetId]);

  const handleMerge = () => {
    console.log("MergeCropModal handleMerge called");

    if (!selectedTargetId) {
      console.log("No target selected");
      if (Platform.OS === "web") {
        alert("Please select a crop to merge with.");
      } else {
        Alert.alert(
          "Selection Required",
          "Please select a crop to merge with.",
        );
      }
      return;
    }

    if (!newCropName.trim()) {
      console.log("No crop name provided");
      if (Platform.OS === "web") {
        alert("Please enter a name for the new merged crop.");
      } else {
        Alert.alert(
          "Name Required",
          "Please enter a name for the new merged crop.",
        );
      }
      return;
    }

    const targetCrop = targetCrops.find((crop) => crop.id === selectedTargetId);
    if (!targetCrop || !sourceCrop) {
      console.log("Missing crops:", {
        targetCrop: !!targetCrop,
        sourceCrop: !!sourceCrop,
      });
      return;
    }

    const totalBooks =
      sourceCrop.books.filter((b) => !b.deleted).length +
      (targetCrop.bookCount ?? 0);

    let preservationMessage = "";
    if (preserveSource && preserveTarget) {
      preservationMessage = "\n\nBoth original crops will be kept.";
    } else if (preserveSource && !preserveTarget) {
      preservationMessage = `\n\n"${sourceCrop.name}" will be kept, "${targetCrop.name}" will be deleted.`;
    } else if (!preserveSource && preserveTarget) {
      preservationMessage = `\n\n"${targetCrop.name}" will be kept, "${sourceCrop.name}" will be deleted.`;
    } else {
      preservationMessage = "\n\nBoth original crops will be deleted.";
    }

    const confirmMessage = `Create new crop "${newCropName.trim()}" with ${totalBooks} books from "${
      sourceCrop.name
    }" (${sourceCrop.books.filter((b) => !b.deleted).length}) and "${targetCrop.name}" (${
      targetCrop.bookCount ?? 0
    })?${preservationMessage}`;

    console.log("Showing confirmation dialog");

    // Handle confirmation differently for web vs mobile
    if (Platform.OS === "web") {
      if (window.confirm(confirmMessage)) {
        console.log("User confirmed merge on web");
        onMerge(
          selectedTargetId,
          newCropName.trim(),
          preserveSource,
          preserveTarget,
        );
        handleClose();
      }
    } else {
      Alert.alert("Confirm Merge", confirmMessage, [
        { text: "Cancel", style: "cancel" },
        {
          text: "Merge",
          style: "default",
          onPress: () => {
            console.log("User confirmed merge on mobile");
            onMerge(
              selectedTargetId,
              newCropName.trim(),
              preserveSource,
              preserveTarget,
            );
            handleClose();
          },
        },
      ]);
    }
  };

  const handleClose = () => {
    setSelectedTargetId("");
    setNewCropName("");
    setPreserveSource(true);
    setPreserveTarget(true);
    setHasManuallyEditedName(false);
    onClose();
  };

  if (!sourceCrop) return null;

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
              <Text style={themedStyles.title}>Merge crops</Text>
              <Text style={themedStyles.subtitle}>
                Combining with "{sourceCrop.name}" (
                {sourceCrop.books.filter((b) => !b.deleted).length} books)
              </Text>
            </View>

            {/* Name + keep-originals checkbox always at top */}
            <View style={themedStyles.topOptions}>
              <View style={themedStyles.inputContainer}>
                <Text style={themedStyles.inputLabel}>New Crop Name</Text>
                <TextInput
                  style={themedStyles.textInput}
                  value={newCropName}
                  onChangeText={(text) => {
                    setNewCropName(text);
                    setHasManuallyEditedName(true);
                  }}
                  placeholder="Enter name for merged crop"
                  placeholderTextColor={colours.text + "80"}
                  returnKeyType="done"
                  blurOnSubmit={true}
                />
              </View>

              <TouchableOpacity
                style={themedStyles.checkboxRow}
                onPress={() => {
                  const next = !(preserveSource && preserveTarget);
                  setPreserveSource(next);
                  setPreserveTarget(next);
                }}
              >
                <Ionicons
                  name={
                    preserveSource && preserveTarget
                      ? "checkbox"
                      : "square-outline"
                  }
                  size={24}
                  color={colours.primary}
                />
                <Text style={themedStyles.checkboxLabel}>
                  Keep original crops
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={themedStyles.cropListLabel}>
              Select a crop to merge with:
            </Text>
            <ScrollView
              style={themedStyles.cropList}
              keyboardShouldPersistTaps="handled"
            >
              {targetCrops.length === 0 ? (
                <Text style={themedStyles.emptyText}>
                  No other crops available for merging
                </Text>
              ) : (
                targetCrops.map((crop) => (
                  <TouchableOpacity
                    key={crop.id}
                    style={[
                      themedStyles.cropItem,
                      selectedTargetId === crop.id && themedStyles.selectedCrop,
                    ]}
                    onPress={() => setSelectedTargetId(crop.id)}
                  >
                    <View style={themedStyles.cropInfo}>
                      <Text style={themedStyles.cropName}>{crop.name}</Text>
                      <Text style={themedStyles.cropDetails}>
                        {crop.bookCount ?? 0} books • {crop.type}
                      </Text>
                    </View>
                    {selectedTargetId === crop.id && (
                      <Ionicons
                        name="checkmark-circle"
                        size={20}
                        color={colours.primary}
                      />
                    )}
                  </TouchableOpacity>
                ))
              )}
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
                  (!selectedTargetId || !newCropName.trim()) &&
                    themedStyles.disabledButton,
                ]}
                onPress={handleMerge}
                disabled={!selectedTargetId || !newCropName.trim()}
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
    emptyText: {
      textAlign: "center",
      color: colours.text,
      opacity: 0.7,
      padding: 20,
      fontSize: 16,
    },
    cropItem: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 8,
      paddingHorizontal: 10,
      marginBottom: 4,
      backgroundColor: colours.panelBackground,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colours.border,
    },
    selectedCrop: {
      borderColor: colours.primary,
      backgroundColor: colours.primary + "18",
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

export default MergeCropModal;
