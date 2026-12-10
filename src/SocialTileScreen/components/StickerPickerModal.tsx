import React from "react";
import { View, Text, StyleSheet, TouchableOpacity, Modal } from "react-native";
import { IconButton } from "../../components/Button";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { SPACING, TYPOGRAPHY, BORDER_RADIUS } from "../DesignSystem";
import StickerPickerContent from "./StickerPickerContent";

// ─── Types ────────────────────────────────────────────────────────────────────

interface StickerPickerModalProps {
  visible: boolean;
  selectedSticker: string;
  onSelectSticker: (sticker: string) => void;
  onClose: () => void;
}

// ─── Component ────────────────────────────────────────────────────────────────

const StickerPickerModal: React.FC<StickerPickerModalProps> = ({
  visible,
  selectedSticker,
  onSelectSticker,
  onClose,
}) => {
  const { colours } = useTheme();
  const s = styles(colours);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableOpacity style={s.overlay} activeOpacity={1} onPress={onClose}>
        {/* Sheet — stop propagation so taps inside don't dismiss */}
        <View style={s.sheet} onStartShouldSetResponder={() => true}>
          {/* Header */}
          <View style={s.header}>
            <Text style={s.title}>Choose a Sticker</Text>
            <IconButton
              icon="close"
              accessibilityLabel="Close sticker picker"
              variant="ghost"
              size="sm"
              onPress={onClose}
            />
          </View>

          <StickerPickerContent
            selectedSticker={selectedSticker}
            onSelectSticker={onSelectSticker}
          />
        </View>
      </TouchableOpacity>
    </Modal>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.5)",
      justifyContent: "center",
      alignItems: "center",
      padding: SPACING.xl,
    },
    sheet: {
      backgroundColor: colours.background,
      borderRadius: BORDER_RADIUS.large,
      width: "100%",
      maxWidth: 480,
      maxHeight: "80%",
      borderWidth: 1,
      borderColor: colours.border,
      overflow: "hidden",
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: SPACING.lg,
      paddingVertical: SPACING.md,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    title: {
      fontSize: TYPOGRAPHY.sectionTitle.fontSize,
      fontWeight: TYPOGRAPHY.sectionTitle.fontWeight,
      color: colours.text,
    },
  });

export default StickerPickerModal;
