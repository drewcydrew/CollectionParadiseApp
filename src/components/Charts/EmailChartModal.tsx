import React, { useState } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from "react-native";
import { useTheme } from "../../context/ThemeContext";
import type { FirebaseConfig } from "../../config/authConfig";
import { lightColours } from "../../styles/colours";

interface EmailChartModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (email: string, firebaseConfig?: FirebaseConfig) => Promise<void>;
  isLoading?: boolean;
  firebaseConfig?: FirebaseConfig;
}

const EmailChartModal: React.FC<EmailChartModalProps> = ({
  visible,
  onClose,
  onSubmit,
  isLoading = false,
  firebaseConfig,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const [email, setEmail] = useState("");

  const handleSubmit = async () => {
    if (!email.trim()) {
      Alert.alert("Error", "Please enter an email address");
      return;
    }

    try {
      await onSubmit(email.trim(), firebaseConfig);
      setEmail(""); // Only clear on success
    } catch (error) {
      Alert.alert("Error", "Failed to send email. Please try again.");
    }
  };

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={themedStyles.modalOverlay}
      >
        <View style={themedStyles.modalContent}>
          <Text style={themedStyles.modalTitle}>Email Export</Text>

          <TextInput
            style={themedStyles.emailInput}
            value={email}
            onChangeText={setEmail}
            placeholder="Enter your email address"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!isLoading}
          />

          <View style={themedStyles.modalButtons}>
            <TouchableOpacity
              style={themedStyles.modalButton}
              onPress={onClose}
              disabled={isLoading}
            >
              <Text style={themedStyles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[themedStyles.modalButton, themedStyles.confirmButton]}
              onPress={handleSubmit}
              disabled={!email.includes("@") || isLoading}
            >
              {isLoading ? (
                <ActivityIndicator size="small" color={colours.icon} />
              ) : (
                <Text style={themedStyles.confirmButtonText}>Send</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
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
    modalContent: {
      width: "80%",
      backgroundColor: colours.panelBackground,
      borderRadius: 12,
      padding: 20,
      shadowColor: "#000",
      shadowOffset: {
        width: 0,
        height: 2,
      },
      shadowOpacity: 0.25,
      shadowRadius: 3.84,
      elevation: 5,
      borderColor: colours.border,
      borderWidth: 1,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 16,
      textAlign: "center",
    },
    emailInput: {
      height: 44,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      color: colours.text,
      backgroundColor: colours.background,
      marginBottom: 20,
    },
    modalButtons: {
      flexDirection: "row",
      justifyContent: "space-between",
    },
    modalButton: {
      paddingVertical: 10,
      paddingHorizontal: 16,
      borderRadius: 8,
      minWidth: 100,
      alignItems: "center",
      justifyContent: "center",
      borderColor: colours.border,
      borderWidth: 1,
      backgroundColor: colours.background,
    },
    confirmButton: {
      backgroundColor: colours.primary || colours.background,
      borderColor: colours.primary || colours.border,
    },
    cancelButtonText: {
      color: colours.text,
      fontSize: 16,
      fontWeight: "500",
    },
    confirmButtonText: {
      color: colours.primary ? "#fff" : colours.text,
      fontSize: 16,
      fontWeight: "600",
    },
  });

export default EmailChartModal;
