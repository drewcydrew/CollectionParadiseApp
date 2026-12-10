import React, { useState, useEffect } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Platform,
  KeyboardAvoidingView,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";

// Only import the wheel picker on native – the web bundle doesn't need it.
// The package uses module.exports = class (CJS), so there is no .default.
let ColorPicker: any = null;
if (Platform.OS !== "web") {
  const pkg = require("react-native-wheel-color-picker");
  ColorPicker = pkg.default ?? pkg;
}

interface ThemeColourPickerModalProps {
  visible: boolean;
  currentColor: string;
  title?: string;
  onColorSelect: (color: string) => void;
  onClose: () => void;
}

/** Validate that a string is a well-formed 6-digit hex colour (#rrggbb). */
function isValidHex(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

const ThemeColourPickerModal: React.FC<ThemeColourPickerModalProps> = ({
  visible,
  currentColor,
  title = "Pick Colour",
  onColorSelect,
  onClose,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const [selected, setSelected] = useState(currentColor);
  const [hexInput, setHexInput] = useState(currentColor.toUpperCase());

  // Reset when opened with a new colour
  useEffect(() => {
    if (visible) {
      setSelected(currentColor);
      setHexInput(currentColor.toUpperCase());
    }
  }, [visible, currentColor]);

  const applyHex = (raw: string) => {
    const value = raw.startsWith("#") ? raw : `#${raw}`;
    if (isValidHex(value)) {
      setSelected(value);
      setHexInput(value.toUpperCase());
    } else {
      // Revert the input to last known good
      setHexInput(selected.toUpperCase());
    }
  };

  const handleConfirm = () => {
    onColorSelect(selected);
    onClose();
  };

  const handleCancel = () => {
    onClose();
  };

  // ── Wheel picker (native only) ────────────────────────────────
  const renderNativePicker = () => (
    <View style={themedStyles.wheelContainer}>
      <ColorPicker
        color={selected}
        onColorChange={(color: string) => {
          setSelected(color);
          setHexInput(color.toUpperCase());
        }}
        thumbSize={30}
        sliderSize={20}
        noSnap
        row={false}
        swatches={false}
      />
    </View>
  );

  // ── Native color input (web only) ────────────────────────────
  const renderWebPicker = () => (
    <View style={themedStyles.webPickerContainer}>
      <input
        type="color"
        value={selected}
        onChange={(e: any) => {
          const val: string = e.target.value;
          setSelected(val);
          setHexInput(val.toUpperCase());
        }}
        style={{
          width: "100%",
          height: 56,
          border: `1px solid ${colours.border}`,
          borderRadius: 8,
          cursor: "pointer",
          backgroundColor: "transparent",
        }}
      />
    </View>
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleCancel}
    >
      <KeyboardAvoidingView
        style={themedStyles.container}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {/* Header */}
        <View style={themedStyles.header}>
          <Text style={themedStyles.headerTitle}>{title}</Text>
          <TouchableOpacity
            onPress={handleCancel}
            style={themedStyles.closeButton}
          >
            <Ionicons name="close" size={24} color={colours.text} />
          </TouchableOpacity>
        </View>

        <ScrollView
          style={themedStyles.body}
          contentContainerStyle={themedStyles.bodyContent}
          keyboardShouldPersistTaps="handled"
          alwaysBounceVertical={false}
        >
          {/* Colour picker */}
          {Platform.OS === "web" ? renderWebPicker() : renderNativePicker()}

          {/* Hex input row */}
          <View style={themedStyles.hexRow}>
            <View
              style={[
                themedStyles.previewSwatch,
                { backgroundColor: selected },
              ]}
            />
            <Text style={themedStyles.hexLabel}>Hex</Text>
            <TextInput
              style={themedStyles.hexInput}
              value={hexInput}
              onChangeText={(t) => setHexInput(t)}
              onBlur={() => applyHex(hexInput)}
              onSubmitEditing={() => applyHex(hexInput)}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={7}
              placeholder="#RRGGBB"
              placeholderTextColor={colours.textSecondary}
            />
          </View>
        </ScrollView>

        {/* Action buttons */}
        <View style={themedStyles.footer}>
          <TouchableOpacity
            style={[themedStyles.button, themedStyles.cancelButton]}
            onPress={handleCancel}
          >
            <Text
              style={[themedStyles.buttonText, themedStyles.cancelButtonText]}
            >
              Cancel
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[themedStyles.button, themedStyles.confirmButton]}
            onPress={handleConfirm}
          >
            <Text
              style={[themedStyles.buttonText, themedStyles.confirmButtonText]}
            >
              Confirm
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colours.background,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 20,
      paddingTop: Platform.OS === "ios" ? 20 : 16,
      paddingBottom: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    headerTitle: {
      fontSize: 17,
      fontWeight: "700",
      color: colours.text,
      letterSpacing: 0.2,
    },
    closeButton: {
      padding: 6,
      borderRadius: 20,
      backgroundColor: colours.background,
    },
    body: {
      flex: 1,
    },
    bodyContent: {
      padding: 20,
      paddingBottom: 40,
    },
    wheelContainer: {
      height: 320,
      marginBottom: 24,
    },
    webPickerContainer: {
      marginBottom: 24,
    },
    hexRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    previewSwatch: {
      width: 36,
      height: 36,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colours.border,
    },
    hexLabel: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.textSecondary,
      width: 28,
    },
    hexInput: {
      flex: 1,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 15,
      color: colours.text,
      backgroundColor: colours.panelBackground,
      fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    },
    footer: {
      flexDirection: "row",
      gap: 12,
      padding: 16,
      paddingBottom: Platform.OS === "ios" ? 32 : 16,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    button: {
      flex: 1,
      paddingVertical: 14,
      borderRadius: 10,
      alignItems: "center",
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
    buttonText: {
      fontSize: 15,
      fontWeight: "600",
    },
    cancelButtonText: {
      color: colours.text,
    },
    confirmButtonText: {
      color: colours.background,
    },
  });

export default ThemeColourPickerModal;
