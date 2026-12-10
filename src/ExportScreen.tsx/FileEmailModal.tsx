import React, { useState } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Button, { IconButton } from "../components/Button";
import { lightColours } from "../styles/colours";
import { useTheme } from "../context/ThemeContext";

interface FileEmailModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (email: string) => void;
  isLoading: boolean;
  format: string;
}

const FileEmailModal: React.FC<FileEmailModalProps> = ({
  visible,
  onClose,
  onSubmit,
  isLoading,
  format,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const [email, setEmail] = useState("");

  const handleSubmit = () => {
    if (email.trim() && email.includes("@")) {
      onSubmit(email.trim());
    }
  };

  const handleClose = () => {
    if (!isLoading) {
      setEmail("");
      onClose();
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={themedStyles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}
      >
        <View style={themedStyles.modal}>
          <View style={themedStyles.header}>
            <Ionicons
              name={format === "html" ? "mail" : "mail-outline"}
              size={24}
              color={colours.primary}
            />
            <Text style={themedStyles.title}>Email {format.toUpperCase()}</Text>
            <IconButton
              icon="close"
              accessibilityLabel="Close email dialog"
              variant="ghost"
              size="md"
              onPress={handleClose}
              disabled={isLoading}
              style={themedStyles.closeButton}
            />
          </View>

          <Text style={themedStyles.description}>
            Enter your email address to receive the {format.toUpperCase()}{" "}
            export file directly in your inbox.{" "}
            {format === "html"
              ? "HTML exports include both the export file and the crop cover image as separate email attachments."
              : "The file will be sent as an email attachment."}
          </Text>

          <View style={themedStyles.inputContainer}>
            <Text style={themedStyles.label}>Email Address</Text>
            <TextInput
              style={themedStyles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="your.email@example.com"
              placeholderTextColor={colours.text}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              editable={!isLoading}
              returnKeyType="send"
              onSubmitEditing={handleSubmit}
            />
          </View>

          <View style={themedStyles.buttons}>
            <Button
              label="Cancel"
              variant="neutral"
              size="md"
              style={themedStyles.button}
              onPress={handleClose}
              disabled={isLoading}
            />

            <Button
              label="Send Email"
              icon="send"
              variant="primary"
              size="md"
              loading={isLoading}
              style={themedStyles.button}
              onPress={handleSubmit}
              disabled={!email.trim() || !email.includes("@") || isLoading}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
    },
    modal: {
      backgroundColor: colours.background,
      borderRadius: 16,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 8,
      elevation: 8,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 16,
      gap: 12,
    },
    title: {
      fontSize: 18,
      fontWeight: "600",
      color: colours.text,
      flex: 1,
    },
    closeButton: {
      padding: 4,
    },
    description: {
      fontSize: 14,
      color: colours.text,
      lineHeight: 20,
      marginBottom: 20,
    },
    inputContainer: {
      marginBottom: 24,
    },
    label: {
      fontSize: 14,
      fontWeight: "500",
      color: colours.text,
      marginBottom: 8,
    },
    input: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      padding: 12,
      fontSize: 16,
      color: colours.text,
      backgroundColor: colours.background,
    },
    buttons: {
      flexDirection: "row",
      gap: 12,
    },
    button: {
      flex: 1,
    },
  });

export default FileEmailModal;
