import React from "react";
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Modal,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";

interface ConfirmationModalProps {
  visible: boolean;
  title: string;
  message?: string;
  content?: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  confirmStyle?: "default" | "destructive";
  showCancel?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * ConfirmationModal Component
 *
 * Cross-platform confirmation modal that works on both native and web.
 * Features:
 * - Modal overlay with backdrop
 * - Custom title and message
 * - Customizable button text and styles
 * - Destructive action styling
 * - Proper keyboard and accessibility support
 * - Light/dark mode support
 */
const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
  visible,
  title,
  message,
  content,
  confirmText = "Confirm",
  cancelText = "Cancel",
  confirmStyle = "default",
  showCancel = true,
  onConfirm,
  onCancel,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const handleConfirm = () => {
    onConfirm();
    onCancel(); // Automatically close modal after confirmation
  };

  const handleCancel = () => {
    onCancel();
  };

  const handleBackdropPress = () => {
    handleCancel();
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
          onPress={handleBackdropPress}
        />
        <View style={themedStyles.modalContainer}>
          {/* Header with icon */}
          <View style={themedStyles.header}>
            <View
              style={[
                themedStyles.iconContainer,
                confirmStyle === "destructive"
                  ? themedStyles.destructiveIconContainer
                  : themedStyles.defaultIconContainer,
              ]}
            >
              <Ionicons
                name={
                  confirmStyle === "destructive"
                    ? "warning-outline"
                    : "help-circle-outline"
                }
                size={24}
                color="#fff"
              />
            </View>
            <Text style={themedStyles.title}>{title}</Text>
          </View>

          {/* Message */}
          {!!message && message.trim().length > 0 && (
            <Text style={themedStyles.message}>{message}</Text>
          )}

          {/* Custom Content */}
          {content ? (
            <View style={themedStyles.contentContainer}>{content}</View>
          ) : null}

          {/* Action Buttons */}
          <View style={themedStyles.buttonContainer}>
            {showCancel && (
              <TouchableOpacity
                style={[themedStyles.button, themedStyles.cancelButton]}
                onPress={handleCancel}
                accessibilityLabel={cancelText}
              >
                <Text style={themedStyles.cancelButtonText}>{cancelText}</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[
                themedStyles.button,
                confirmStyle === "destructive"
                  ? themedStyles.destructiveButton
                  : themedStyles.confirmButton,
              ]}
              onPress={handleConfirm}
              accessibilityLabel={confirmText}
            >
              <Text
                style={
                  confirmStyle === "destructive"
                    ? themedStyles.destructiveButtonText
                    : themedStyles.confirmButtonText
                }
              >
                {confirmText}
              </Text>
            </TouchableOpacity>
          </View>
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
      maxWidth: 400,
      backgroundColor: colours.panelBackground,
      borderRadius: 12,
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
      marginBottom: 16,
    },
    iconContainer: {
      width: 48,
      height: 48,
      borderRadius: 24,
      justifyContent: "center",
      alignItems: "center",
      marginBottom: 12,
    },
    defaultIconContainer: {
      backgroundColor: colours.primary,
    },
    destructiveIconContainer: {
      backgroundColor: colours.warning,
    },
    title: {
      fontSize: 18,
      fontWeight: "600",
      color: colours.text,
      textAlign: "center",
    },
    message: {
      fontSize: 16,
      color: colours.text,
      textAlign: "center",
      lineHeight: 24,
      marginBottom: 24,
      opacity: 0.8,
    },
    contentContainer: {
      marginBottom: 24,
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
    confirmButton: {
      backgroundColor: colours.primary,
    },
    destructiveButton: {
      backgroundColor: colours.warning,
    },
    cancelButtonText: {
      fontSize: 16,
      fontWeight: "600",
      color: colours.text,
    },
    confirmButtonText: {
      fontSize: 16,
      fontWeight: "600",
      color: "#fff",
    },
    destructiveButtonText: {
      fontSize: 16,
      fontWeight: "600",
      color: "#fff",
    },
  });

export default ConfirmationModal;
