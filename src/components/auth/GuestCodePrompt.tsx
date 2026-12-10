import React, { useEffect, useState } from "react";
import {
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useTheme } from "../../context/ThemeContext";

// Casual deterrent only: this code ships in the client bundle.
const GUEST_ACCESS_CODE = "ParadiseGardener";

interface GuestCodePromptProps {
  visible: boolean;
  onSuccess: () => void;
  onCancel: () => void;
}

const GuestCodePrompt: React.FC<GuestCodePromptProps> = ({
  visible,
  onSuccess,
  onCancel,
}) => {
  const { colours } = useTheme();
  const themed = styles(colours);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      setCode("");
      setError(null);
    }
  }, [visible]);

  const submit = () => {
    if (code.trim() === GUEST_ACCESS_CODE) {
      setError(null);
      onSuccess();
    } else {
      setError("Incorrect guest code. Please check it and try again.");
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View style={themed.backdrop}>
        <View style={themed.card}>
          <Text style={themed.title}>Enter guest code</Text>
          <Text style={themed.body}>
            Enter the guest code that was shared with you to explore the demo
            library, or create an account instead.
          </Text>
          <TextInput
            style={themed.input}
            value={code}
            onChangeText={(value) => {
              setCode(value);
              if (error) setError(null);
            }}
            placeholder="Guest code"
            placeholderTextColor={colours.textSecondary}
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
            onSubmitEditing={submit}
            returnKeyType="done"
            accessibilityLabel="Guest code"
          />
          {error && (
            <Text accessibilityRole="alert" style={themed.error}>
              {error}
            </Text>
          )}
          <View style={themed.actions}>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={onCancel}
              style={themed.cancelButton}
            >
              <Text style={themed.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={submit}
              style={themed.submitButton}
            >
              <Text style={themed.submitText}>Continue</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = (colours: ReturnType<typeof useTheme>["colours"]) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.5)",
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
    },
    card: {
      width: "100%",
      maxWidth: 380,
      backgroundColor: colours.panelBackground,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colours.border,
      padding: 20,
    },
    title: {
      fontSize: 18,
      fontWeight: "700",
      color: colours.text,
      marginBottom: 8,
    },
    body: {
      fontSize: 14,
      lineHeight: 20,
      color: colours.textSecondary,
      marginBottom: 14,
    },
    input: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 16,
      color: colours.text,
    },
    error: { color: "#d32f2f", fontSize: 13, marginTop: 8 },
    actions: {
      flexDirection: "row",
      justifyContent: "flex-end",
      marginTop: 16,
      gap: 12,
    },
    cancelButton: { paddingVertical: 10, paddingHorizontal: 12 },
    cancelText: { color: colours.textSecondary, fontWeight: "600" },
    submitButton: {
      backgroundColor: colours.primary,
      borderRadius: 8,
      paddingVertical: 10,
      paddingHorizontal: 16,
    },
    submitText: { color: "#fff", fontWeight: "700" },
  });

export default GuestCodePrompt;
