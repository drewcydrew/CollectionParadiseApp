import React, { useState } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  ScrollView,
} from "react-native";
import { useTheme } from "../../context/ThemeContext";
import {
  SPACING,
  BORDER_RADIUS,
  TYPOGRAPHY,
  SHADOWS,
  Z_INDEX,
  OPACITY,
} from "../../SocialTileScreen/DesignSystem";
import Button from "../../components/Button";

// Common preset colors used across the app
const PRESET_COLORS = [
  "#000000",
  "#FFFFFF",
  "#FF0000",
  "#00FF00",
  "#0000FF",
  "#FFFF00",
  "#FF00FF",
  "#00FFFF",
  "#FF8800",
  "#8800FF",
  "#00FF88",
  "#FF0088",
  "#88FF00",
  "#0088FF",
  "#888888",
  "#444444",
  "#CCCCCC",
  "#FF4444",
  "#44FF44",
  "#4444FF",
];

interface ColorPickerModalProps {
  visible: boolean;
  currentColor: string;
  onColorSelect: (color: string) => void;
  onClose: () => void;
  title?: string;
}

const ColorPickerModal: React.FC<ColorPickerModalProps> = ({
  visible,
  currentColor,
  onColorSelect,
  onClose,
  title = "Select Color",
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const [selectedColor, setSelectedColor] = useState(currentColor);

  const handleColorSelect = (color: string) => {
    setSelectedColor(color);
  };

  const handleConfirm = () => {
    onColorSelect(selectedColor);
    onClose();
  };

  const handleCancel = () => {
    setSelectedColor(currentColor);
    onClose();
  };

  // Web-specific color picker (native input)
  const renderWebColorPicker = () => {
    if (Platform.OS !== "web") return null;

    return (
      <View style={themedStyles.webPickerContainer}>
        <Text style={themedStyles.sectionTitle}>Custom Color</Text>
        <input
          type="color"
          value={selectedColor}
          onChange={(e: any) => handleColorSelect(e.target.value)}
          style={{
            width: "100%",
            height: 50,
            border: `1px solid ${colours.border}`,
            borderRadius: BORDER_RADIUS.medium,
            cursor: "pointer",
          }}
        />
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleCancel}
    >
      <TouchableOpacity
        style={themedStyles.backdrop}
        activeOpacity={1}
        onPress={handleCancel}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={(e) => e.stopPropagation()}
          style={themedStyles.modalContainer}
        >
          <View style={themedStyles.modalContent}>
            <Text style={themedStyles.modalTitle}>{title}</Text>

            <ScrollView
              style={themedStyles.scrollContent}
              showsVerticalScrollIndicator={true}
            >
              {/* Preset Colors */}
              <View style={themedStyles.section}>
                <Text style={themedStyles.sectionTitle}>Preset Colors</Text>
                <View style={themedStyles.colorGrid}>
                  {PRESET_COLORS.map((color) => (
                    <TouchableOpacity
                      key={color}
                      style={[
                        themedStyles.colorSwatch,
                        { backgroundColor: color },
                        selectedColor === color &&
                          themedStyles.colorSwatchSelected,
                      ]}
                      onPress={() => handleColorSelect(color)}
                      accessibilityLabel={`Select color ${color}`}
                      accessibilityRole="button"
                    >
                      {selectedColor === color && (
                        <View style={themedStyles.checkmark}>
                          <Text style={themedStyles.checkmarkText}>✓</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Web Color Picker */}
              {renderWebColorPicker()}

              {/* Current Selection Display */}
              <View style={themedStyles.section}>
                <Text style={themedStyles.sectionTitle}>Selected Color</Text>
                <View style={themedStyles.selectedColorContainer}>
                  <View
                    style={[
                      themedStyles.selectedColorPreview,
                      { backgroundColor: selectedColor },
                    ]}
                  />
                  <Text style={themedStyles.selectedColorText}>
                    {selectedColor.toUpperCase()}
                  </Text>
                </View>
              </View>
            </ScrollView>

            {/* Action Buttons */}
            <View style={themedStyles.buttonContainer}>
              <Button
                label="Cancel"
                variant="secondary"
                size="sm"
                onPress={handleCancel}
                style={themedStyles.button}
              />
              <Button
                label="Confirm"
                variant="primary"
                size="sm"
                onPress={handleConfirm}
                style={themedStyles.button}
              />
            </View>
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = (colours: any) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: `rgba(0, 0, 0, ${OPACITY.overlay})`,
      justifyContent: "center",
      alignItems: "center",
      padding: SPACING.xl,
    },
    modalContainer: {
      width: "100%",
      maxWidth: 400,
      maxHeight: "80%",
    },
    modalContent: {
      backgroundColor: colours.panelBackground,
      borderRadius: BORDER_RADIUS.large,
      ...SHADOWS.large,
    },
    modalTitle: {
      fontSize: TYPOGRAPHY.sectionTitle.fontSize,
      fontWeight: TYPOGRAPHY.sectionTitle.fontWeight,
      color: colours.text,
      padding: SPACING.xl,
      paddingBottom: SPACING.md,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    scrollContent: {
      maxHeight: 400,
    },
    section: {
      padding: SPACING.xl,
      paddingTop: SPACING.lg,
      paddingBottom: SPACING.lg,
    },
    sectionTitle: {
      fontSize: TYPOGRAPHY.bodyMedium.fontSize,
      fontWeight: "600",
      color: colours.text,
      marginBottom: SPACING.md,
    },
    colorGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: SPACING.sm,
    },
    colorSwatch: {
      width: 48,
      height: 48,
      borderRadius: BORDER_RADIUS.small,
      borderWidth: 2,
      borderColor: colours.border,
      justifyContent: "center",
      alignItems: "center",
    },
    colorSwatchSelected: {
      borderColor: colours.primary,
      borderWidth: 3,
    },
    checkmark: {
      width: "100%",
      height: "100%",
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: "rgba(0, 0, 0, 0.3)",
      borderRadius: BORDER_RADIUS.small - 2,
    },
    checkmarkText: {
      color: "#FFFFFF",
      fontSize: 24,
      fontWeight: "bold",
    },
    webPickerContainer: {
      paddingHorizontal: SPACING.xl,
      paddingBottom: SPACING.lg,
    },
    selectedColorContainer: {
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.md,
    },
    selectedColorPreview: {
      width: 48,
      height: 48,
      borderRadius: BORDER_RADIUS.small,
      borderWidth: 2,
      borderColor: colours.border,
    },
    selectedColorText: {
      fontSize: TYPOGRAPHY.bodyMedium.fontSize,
      fontWeight: "600",
      color: colours.text,
      fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
    },
    buttonContainer: {
      flexDirection: "row",
      gap: SPACING.md,
      padding: SPACING.xl,
      paddingTop: SPACING.lg,
      borderTopWidth: 1,
      borderTopColor: colours.border,
    },
    button: {
      flex: 1,
    },
  });

export default ColorPickerModal;
