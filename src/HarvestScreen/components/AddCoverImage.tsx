import { useState, useRef } from "react";
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Modal,
  Image,
  ActivityIndicator,
  Alert,
  Platform,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { CameraView, CameraType, useCameraPermissions } from "expo-camera";
import * as FileSystem from "expo-file-system/legacy";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";

interface AddCoverImageProps {
  listId: string;
  onImageSaved: (imageUri: string) => void;
  currentImage?: string;
}

const AddCoverImage: React.FC<AddCoverImageProps> = ({
  listId,
  onImageSaved,
  currentImage,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const [modalVisible, setModalVisible] = useState(false);
  const [facing, setFacing] = useState<CameraType>("back");
  const [permission, requestPermission] = useCameraPermissions();
  const [isFlipping, setIsFlipping] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [isTakingPicture, setIsTakingPicture] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const cameraRef = useRef<any>(null);

  const handleCloseModal = () => {
    if (isProcessing) {
      return;
    }

    setModalVisible(false);
    setCapturedImage(null);
    setIsProcessing(false);
  };

  const toggleCameraFacing = () => {
    setIsFlipping(true);
    setTimeout(() => {
      setFacing((current) => (current === "back" ? "front" : "back"));
      setIsFlipping(false);
    }, 300);
  };

  const takePicture = async () => {
    if (!cameraRef.current) return;

    try {
      setIsTakingPicture(true);
      // Set quality option to reduce file size directly on capture
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.7,
        skipProcessing: false,
      });

      // Save the captured image to a more permanent location in app's file system
      const permanentUri = await saveImageToFileSystem(photo.uri);
      setCapturedImage(permanentUri);
    } catch (error) {
      console.error("Error taking picture:", error);
      Alert.alert("Error", "Failed to take picture");
    } finally {
      setIsTakingPicture(false);
    }
  };

  // Save image to a permanent location in the app's file system
  const saveImageToFileSystem = async (tempUri: string): Promise<string> => {
    const fileExtension = tempUri.split(".").pop() || "jpg";
    const fileName = `${listId}_${Date.now()}.${fileExtension}`;
    const destinationUri = `${FileSystem.documentDirectory}images/${fileName}`;

    try {
      // Create directory if it doesn't exist
      const dirInfo = await FileSystem.getInfoAsync(
        `${FileSystem.documentDirectory}images`,
      );
      if (!dirInfo.exists) {
        await FileSystem.makeDirectoryAsync(
          `${FileSystem.documentDirectory}images`,
          {
            intermediates: true,
          },
        );
      }

      // Copy the image to our permanent location
      await FileSystem.copyAsync({
        from: tempUri,
        to: destinationUri,
      });

      return destinationUri;
    } catch (err) {
      console.error("Error saving image to file system:", err);
      // If we fail to move the file, return the original URI as fallback
      return tempUri;
    }
  };

  const retakePicture = () => {
    setCapturedImage(null);
  };

  const saveImage = async () => {
    if (!capturedImage || isProcessing) {
      return;
    }

    try {
      setIsProcessing(true);

      // Close modal immediately to prevent multiple saves
      setModalVisible(false);

      // Pass the file URI to parent with a small delay to ensure modal is closed
      setTimeout(() => {
        onImageSaved(capturedImage);

        // Reset state after callback
        setTimeout(() => {
          setCapturedImage(null);
          setIsProcessing(false);
        }, 200);
      }, 100);
    } catch (error) {
      console.error("Error processing image:", error);
      Alert.alert("Error", "Failed to process image");
      setIsProcessing(false);
      setCapturedImage(null);
    }
  };

  const checkPermissions = async () => {
    if (!permission) {
      await requestPermission();
      return;
    }

    if (!permission.granted) {
      // Let expo-camera handle the permission request automatically
      await requestPermission();
      return;
    }

    setModalVisible(true);
  };

  return (
    <>
      {/* Remove the automatic button rendering - let parent handle the trigger */}

      {/* Modal remains the same */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={handleCloseModal}
      >
        <View style={themedStyles.centeredView}>
          <View style={themedStyles.modalView}>
            <View style={themedStyles.modalHeader}>
              <Text style={themedStyles.modalTitle}>
                {capturedImage ? "Preview Image" : "Take Cover Photo"}
              </Text>
            </View>

            <View style={themedStyles.modalContent}>
              {capturedImage ? (
                <View style={themedStyles.imagePreviewContainer}>
                  <Image
                    source={{ uri: capturedImage }}
                    style={themedStyles.previewImage}
                    resizeMode="contain"
                  />

                  <View style={themedStyles.previewActions}>
                    <TouchableOpacity
                      style={[
                        themedStyles.actionButton,
                        themedStyles.retakeButton,
                      ]}
                      onPress={retakePicture}
                      disabled={isProcessing}
                    >
                      <Text style={themedStyles.actionButtonText}>Retake</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        themedStyles.actionButton,
                        themedStyles.saveButton,
                      ]}
                      onPress={saveImage}
                      disabled={isProcessing}
                    >
                      {isProcessing ? (
                        <ActivityIndicator color={colours.text} size="small" />
                      ) : (
                        <Text style={themedStyles.actionButtonText}>
                          Use Photo
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                // Camera view code remains the same
                <>
                  {isFlipping ? (
                    <ActivityIndicator size="large" color={colours.text} />
                  ) : (
                    <CameraView
                      ref={cameraRef}
                      style={themedStyles.camera}
                      facing={facing}
                    />
                  )}

                  <View style={themedStyles.cameraControls}>
                    <TouchableOpacity
                      style={themedStyles.flipButton}
                      onPress={toggleCameraFacing}
                    >
                      <MaterialCommunityIcons
                        name="camera-flip"
                        size={28}
                        color={colours.text}
                      />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={themedStyles.captureButton}
                      onPress={takePicture}
                      disabled={isTakingPicture}
                    >
                      {isTakingPicture ? (
                        <ActivityIndicator color={colours.text} size="small" />
                      ) : (
                        <View style={themedStyles.captureButtonInner} />
                      )}
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </View>

            <TouchableOpacity
              style={themedStyles.closeButton}
              onPress={handleCloseModal}
              disabled={isProcessing}
            >
              <Text style={themedStyles.closeButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    // UPDATED: Modal styles using colours.ts theme
    centeredView: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: "rgba(0, 0, 0, 0.7)",
      padding: 20,
    },
    modalView: {
      width: "95%",
      maxWidth: 500,
      height: "80%",
      backgroundColor: colours.panelBackground,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      overflow: "hidden",
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: {
              width: 0,
              height: 2,
            },
            shadowOpacity: 0.25,
            shadowRadius: 4,
            elevation: 5,
          }
        : null),
      display: "flex",
      flexDirection: "column",
    },
    modalHeader: {
      padding: 16,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      alignItems: "center",
      backgroundColor: colours.panelBackground,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: "600",
      color: colours.text,
    },
    modalContent: {
      flex: 1,
      position: "relative",
      backgroundColor: colours.background,
    },
    camera: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
    },
    cameraControls: {
      position: "absolute",
      bottom: 20,
      left: 0,
      right: 0,
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
    },
    flipButton: {
      position: "absolute",
      bottom: 10,
      right: 30,
      width: 50,
      height: 50,
      borderRadius: 25,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.3,
            shadowRadius: 3,
            elevation: 3,
          }
        : null),
    },
    captureButton: {
      width: 70,
      height: 70,
      borderRadius: 35,
      backgroundColor: colours.border,
      justifyContent: "center",
      alignItems: "center",
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.3,
            shadowRadius: 3,
            elevation: 3,
          }
        : null),
    },
    captureButtonInner: {
      width: 60,
      height: 60,
      borderRadius: 30,
      backgroundColor: colours.text,
      borderWidth: 2,
      borderColor: colours.panelBackground,
    },
    imagePreviewContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: colours.background,
      padding: 16,
    },
    previewImage: {
      width: "100%",
      height: "75%",
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
    },
    previewActions: {
      flexDirection: "row",
      justifyContent: "space-between",
      width: "100%",
      paddingTop: 16,
      gap: 12,
    },
    actionButton: {
      flex: 1,
      height: 44,
      borderRadius: 6,
      justifyContent: "center",
      alignItems: "center",
      borderWidth: 1,
    },
    retakeButton: {
      backgroundColor: colours.background,
      borderColor: colours.border,
    },
    saveButton: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
    },
    actionButtonText: {
      fontWeight: "600",
      fontSize: 14,
      color: colours.text,
    },
    closeButton: {
      backgroundColor: colours.background,
      borderTopWidth: 1,
      borderTopColor: colours.border,
      padding: 16,
      alignItems: "center",
    },
    closeButtonText: {
      color: colours.text,
      fontWeight: "500",
      fontSize: 16,
    },
  });

export default AddCoverImage;
