import React, { useEffect, useRef, useState } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import Button from "../../components/Button";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { SPACING, TYPOGRAPHY, BORDER_RADIUS } from "../DesignSystem";

const generateDefaultName = (): string => {
  const now = new Date();
  return now.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
};

interface SaveTemplateModalProps {
  visible: boolean;
  initialName?: string;
  onClose: () => void;
  onSave: (name: string) => void;
}

const SaveTemplateModal: React.FC<SaveTemplateModalProps> = ({
  visible,
  initialName = "",
  onClose,
  onSave,
}) => {
  const { colours } = useTheme();
  const s = styles(colours);
  const inputRef = useRef<TextInput>(null);

  const [name, setName] = useState(initialName || generateDefaultName());
  const [selection, setSelection] = useState<
    { start: number; end: number } | undefined
  >(undefined);

  // Reset input and select all text whenever the modal opens
  useEffect(() => {
    if (visible) {
      const defaultName = initialName || generateDefaultName();
      setName(defaultName);
      setSelection({ start: 0, end: defaultName.length });
    } else {
      setSelection(undefined);
    }
  }, [visible, initialName]);

  const handleSave = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    onSave(trimmed);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={s.overlay}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={s.container}>
          <Text style={s.title}>Save Template</Text>
          <Text style={s.subtitle}>
            Give this configuration a name so you can reuse it later.
          </Text>

          <TextInput
            ref={inputRef}
            style={s.input}
            value={name}
            onChangeText={setName}
            placeholder="Template name…"
            placeholderTextColor={colours.idleText ?? colours.border}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={handleSave}
            maxLength={60}
            selection={selection}
            onSelectionChange={() => setSelection(undefined)}
          />

          <View style={s.btnRow}>
            <Button
              label="Cancel"
              variant="neutral"
              size="md"
              style={s.actionButton}
              onPress={onClose}
            />
            <Button
              label="Save"
              variant="primary"
              size="md"
              style={s.actionButton}
              onPress={handleSave}
              disabled={!name.trim()}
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
      padding: SPACING.xl,
    },
    container: {
      width: "100%",
      maxWidth: 400,
      backgroundColor: colours.panelBackground,
      borderRadius: BORDER_RADIUS.large,
      borderWidth: 1,
      borderColor: colours.border,
      padding: SPACING.xl,
    },
    title: {
      fontSize: TYPOGRAPHY.sectionTitle.fontSize,
      fontWeight: TYPOGRAPHY.sectionTitle.fontWeight,
      color: colours.text,
      marginBottom: SPACING.xs,
    },
    subtitle: {
      fontSize: TYPOGRAPHY.bodySmall.fontSize,
      color: colours.idleText ?? colours.text,
      marginBottom: SPACING.lg,
    },
    input: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: BORDER_RADIUS.medium,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      fontSize: TYPOGRAPHY.bodyMedium.fontSize,
      color: colours.text,
      backgroundColor: colours.background,
      marginBottom: SPACING.lg,
    },
    btnRow: {
      flexDirection: "row",
      gap: SPACING.md,
    },
    actionButton: {
      flex: 1,
    },
  });

export default SaveTemplateModal;
