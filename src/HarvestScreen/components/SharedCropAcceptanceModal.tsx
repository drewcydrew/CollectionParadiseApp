import React from "react";
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Modal,
  ActivityIndicator,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";

interface SharedCropAcceptanceModalProps {
  visible: boolean;
  cropName: string;
  gardenName: string;
  isLoading: boolean;
  error: string | null;
  onAccept: () => void;
  onCancel: () => void;
  onRetry?: () => void;
}

/**
 * SharedCropAcceptanceModal Component
 *
 * Modal for explicitly accepting a shared crop before loading it.
 * Displays crop name + garden name, with loading spinner and error states.
 * Prevents accidental auto-loading of shared crops and provides a clear UX flow.
 */
const SharedCropAcceptanceModal: React.FC<SharedCropAcceptanceModalProps> = ({
  visible,
  cropName,
  gardenName,
  isLoading,
  error,
  onAccept,
  onCancel,
  onRetry,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const handleAccept = () => {
    if (!isLoading && !error) {
      onAccept();
    }
  };

  const handleCancel = () => {
    if (!isLoading) {
      onCancel();
    }
  };

  const handleRetry = () => {
    if (!isLoading && error && onRetry) {
      onRetry();
    }
  };

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={handleCancel}
    >
      <View style={themedStyles.modalOverlay}>
        <TouchableOpacity
          style={themedStyles.backdrop}
          activeOpacity={1}
          onPress={handleCancel}
          disabled={isLoading}
        />
        <View style={themedStyles.modalContainer}>
          {/* Header with share icon */}
          <View style={themedStyles.header}>
            <View style={themedStyles.iconContainer}>
              <Ionicons name="share-social-outline" size={28} color="#fff" />
            </View>
            <Text style={themedStyles.title}>Shared Crop</Text>
          </View>

          {/* Error state */}
          {error && !isLoading ? (
            <>
              <Text style={themedStyles.errorMessage}>{error}</Text>
              <View style={themedStyles.buttonContainer}>
                <TouchableOpacity
                  style={[themedStyles.button, themedStyles.cancelButton]}
                  onPress={handleCancel}
                >
                  <Text style={themedStyles.cancelButtonText}>Dismiss</Text>
                </TouchableOpacity>
                {onRetry && (
                  <TouchableOpacity
                    style={[themedStyles.button, themedStyles.retryButton]}
                    onPress={handleRetry}
                  >
                    <Text style={themedStyles.retryButtonText}>Retry</Text>
                  </TouchableOpacity>
                )}
              </View>
            </>
          ) : (
            <>
              {/* Loading spinner */}
              {isLoading ? (
                <View style={themedStyles.loadingContainer}>
                  <ActivityIndicator size="large" color={colours.primary} />
                  <Text style={themedStyles.loadingText}>Opening crop...</Text>
                </View>
              ) : (
                <>
                  {/* Content */}
                  <View style={themedStyles.contentContainer}>
                    <Text style={themedStyles.cropName}>{cropName}</Text>
                    <View style={themedStyles.gardenRow}>
                      <Ionicons
                        name="map-outline"
                        size={16}
                        color={colours.idleText}
                      />
                      <Text style={themedStyles.gardenName}>{gardenName}</Text>
                    </View>
                  </View>

                  {/* Buttons */}
                  <View style={themedStyles.buttonContainer}>
                    <TouchableOpacity
                      style={[themedStyles.button, themedStyles.cancelButton]}
                      onPress={handleCancel}
                    >
                      <Text style={themedStyles.cancelButtonText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[themedStyles.button, themedStyles.acceptButton]}
                      onPress={handleAccept}
                    >
                      <Text style={themedStyles.acceptButtonText}>Open</Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    modalOverlay: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: "rgba(0, 0, 0, 0.5)",
    },
    backdrop: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
    },
    modalContainer: {
      width: "90%",
      maxWidth: 420,
      backgroundColor: colours.panelBackground,
      borderRadius: 16,
      padding: 24,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 8,
            elevation: 8,
          }
        : null),
      borderWidth: 1,
      borderColor: colours.border,
    },
    header: {
      alignItems: "center",
      marginBottom: 24,
    },
    iconContainer: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: colours.primary,
      justifyContent: "center",
      alignItems: "center",
      marginBottom: 12,
    },
    title: {
      fontSize: 20,
      fontWeight: "700",
      color: colours.text,
      textAlign: "center",
    },
    contentContainer: {
      marginBottom: 24,
      gap: 12,
    },
    cropName: {
      fontSize: 18,
      fontWeight: "600",
      color: colours.text,
      textAlign: "center",
    },
    gardenRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    gardenName: {
      fontSize: 14,
      color: colours.idleText,
      textAlign: "center",
    },
    loadingContainer: {
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 32,
      gap: 16,
    },
    loadingText: {
      fontSize: 16,
      color: colours.text,
      fontWeight: "500",
    },
    errorMessage: {
      fontSize: 15,
      color: colours.warning,
      textAlign: "center",
      lineHeight: 22,
      marginBottom: 20,
    },
    buttonContainer: {
      flexDirection: "row",
      justifyContent: "space-between",
      gap: 12,
    },
    button: {
      flex: 1,
      paddingVertical: 12,
      paddingHorizontal: 16,
      borderRadius: 8,
      alignItems: "center",
      minHeight: 44,
      justifyContent: "center",
    },
    cancelButton: {
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
    },
    acceptButton: {
      backgroundColor: colours.primary,
    },
    retryButton: {
      backgroundColor: colours.secondary,
    },
    cancelButtonText: {
      fontSize: 16,
      fontWeight: "600",
      color: colours.text,
    },
    acceptButtonText: {
      fontSize: 16,
      fontWeight: "600",
      color: "#fff",
    },
    retryButtonText: {
      fontSize: 16,
      fontWeight: "600",
      color: "#fff",
    },
  });

export default SharedCropAcceptanceModal;
