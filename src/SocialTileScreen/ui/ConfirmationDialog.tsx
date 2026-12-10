import React from "react";
import { Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { BORDER_RADIUS, SPACING, TYPOGRAPHY } from "../DesignSystem";
import Button from "../../components/Button";

interface ConfirmationDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

const ConfirmationDialog: React.FC<ConfirmationDialogProps> = ({
  visible,
  title,
  message,
  confirmLabel = "Confirm",
  onConfirm,
  onCancel,
}) => {
  const { colours } = useTheme();
  const s = styles(colours);
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View style={s.overlay}>
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={onCancel} />
        <View style={s.dialog}>
          <View style={s.icon}>
            <Ionicons name="warning-outline" size={24} color="#fff" />
          </View>
          <Text style={s.title}>{title}</Text>
          <Text style={s.message}>{message}</Text>
          <View style={s.actions}>
            <Button
              label="Cancel"
              variant="neutral"
              size="sm"
              style={s.actionButton}
              onPress={onCancel}
            />
            <Button
              label={confirmLabel}
              variant="destructive"
              size="sm"
              style={s.actionButton}
              onPress={() => {
                onConfirm();
                onCancel();
              }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: SPACING.xl,
      backgroundColor: "rgba(0,0,0,0.5)",
    },
    dialog: {
      width: "100%",
      maxWidth: 400,
      padding: SPACING.xl,
      alignItems: "center",
      borderRadius: BORDER_RADIUS.large,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    icon: {
      width: 48,
      height: 48,
      borderRadius: 24,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: SPACING.md,
      backgroundColor: colours.warning,
    },
    title: {
      fontSize: TYPOGRAPHY.sectionTitle.fontSize,
      fontWeight: "600",
      color: colours.text,
      textAlign: "center",
    },
    message: {
      marginTop: SPACING.sm,
      marginBottom: SPACING.xl,
      fontSize: TYPOGRAPHY.bodyMedium.fontSize,
      color: colours.text,
      textAlign: "center",
      opacity: 0.8,
    },
    actions: {
      width: "100%",
      flexDirection: "row",
      gap: SPACING.md,
    },
    actionButton: {
      flex: 1,
    },
  });

export default ConfirmationDialog;
