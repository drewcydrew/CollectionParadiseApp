import React, { useState } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  ScrollView,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  useTheme,
  CustomColourKey,
  CustomBaseTheme,
} from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import ThemeColourPickerModal from "./ThemeColourPickerModal";
import {
  lightColours as light,
  darkColours as dark,
  modernColours as modern,
} from "../styles/colours";

interface CustomColourEditorProps {
  visible: boolean;
  onClose: () => void;
}

/** Human-readable labels for each editable colour key. */
const COLOUR_LABELS: Record<CustomColourKey, string> = {
  background: "Background",
  panelBackground: "Panel Background",
  border: "Border",
  text: "Text",
  textSecondary: "Secondary Text",
  warning: "Warning",
  warningBackground: "Warning Background",
  primary: "Primary",
  secondary: "Secondary",
  icon: "Icon",
  idleText: "Idle Text",
  idleIcon: "Idle Icon",
  trackTrue: "Toggle Track (On)",
  trackFalse: "Toggle Track (Off)",
  thumbTrue: "Toggle Thumb (On)",
  thumbFalse: "Toggle Thumb (Off)",
  graphAvailable: "Graph: Available",
  graphExcluded: "Graph: Excluded",
  graphOnLoan: "Graph: On Loan",
  graphMissing: "Graph: Missing",
  graphLostAssumed: "Graph: Lost/Assumed",
};

const COLOUR_KEYS = Object.keys(COLOUR_LABELS) as CustomColourKey[];

const BASE_THEME_OPTIONS: { key: CustomBaseTheme; label: string }[] = [
  { key: "light", label: "Light" },
  { key: "dark", label: "Dark" },
  { key: "modern", label: "Modern" },
];

function getBaseColourObject(base: CustomBaseTheme): typeof lightColours {
  switch (base) {
    case "dark":
      return dark;
    case "modern":
      return modern;
    default:
      return light;
  }
}

const CustomColourEditor: React.FC<CustomColourEditorProps> = ({
  visible,
  onClose,
}) => {
  const {
    colours,
    themeMode,
    setThemeMode,
    customColours,
    customBaseTheme,
    setCustomColour,
    resetCustomColours,
    setCustomBaseTheme,
  } = useTheme();

  const themedStyles = styles(colours);

  const [pickerVisible, setPickerVisible] = useState(false);
  const [activeKey, setActiveKey] = useState<CustomColourKey>("primary");

  const openPicker = (key: CustomColourKey) => {
    setActiveKey(key);
    setPickerVisible(true);
  };

  const handleColourConfirmed = async (value: string) => {
    await setCustomColour(activeKey, value);
  };

  const handleActivate = async () => {
    await setThemeMode("custom");
  };

  const handleReset = () => {
    Alert.alert(
      "Reset Custom Colours",
      "This will clear all your colour overrides and revert to the base theme defaults.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reset",
          style: "destructive",
          onPress: async () => {
            await resetCustomColours();
          },
        },
      ],
    );
  };

  /** Resolve the current display colour for a given key.
   *  Overrides take priority; otherwise falls back to the base theme. */
  const resolveColour = (key: CustomColourKey): string => {
    if (customColours[key]) return customColours[key]!;
    const base = getBaseColourObject(customBaseTheme);
    return (base as any)[key] ?? "#888888";
  };

  const isActive = themeMode === "custom";

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={themedStyles.container}>
        {/* Header */}
        <View style={themedStyles.header}>
          <Text style={themedStyles.headerTitle}>Custom Colours</Text>
          <TouchableOpacity onPress={onClose} style={themedStyles.closeButton}>
            <Ionicons name="close" size={24} color={colours.text} />
          </TouchableOpacity>
        </View>

        <ScrollView
          style={themedStyles.body}
          contentContainerStyle={themedStyles.bodyContent}
          alwaysBounceVertical={false}
        >
          {/* ── Activate section ─────────────────────────────── */}
          <View style={themedStyles.section}>
            {isActive ? (
              <View style={themedStyles.activeBadgeRow}>
                <Ionicons
                  name="checkmark-circle"
                  size={20}
                  color={colours.primary}
                />
                <Text style={themedStyles.activeBadgeText}>
                  Custom theme is active
                </Text>
              </View>
            ) : (
              <TouchableOpacity
                style={themedStyles.activateButton}
                onPress={handleActivate}
              >
                <Text style={themedStyles.activateButtonText}>
                  Use Custom Theme
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {/* ── Base theme selector ──────────────────────────── */}
          <Text style={themedStyles.sectionLabel}>Base Theme</Text>
          <Text style={themedStyles.sectionNote}>
            Start from an existing theme's colours, then override individual
            values below.
          </Text>
          <View style={themedStyles.baseRow}>
            {BASE_THEME_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.key}
                style={[
                  themedStyles.baseButton,
                  customBaseTheme === opt.key && themedStyles.baseButtonActive,
                ]}
                onPress={() => setCustomBaseTheme(opt.key)}
              >
                <Text
                  style={[
                    themedStyles.baseButtonText,
                    customBaseTheme === opt.key &&
                      themedStyles.baseButtonTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* ── Colour rows ──────────────────────────────────── */}
          <Text style={[themedStyles.sectionLabel, { marginTop: 24 }]}>
            Colours
          </Text>

          {COLOUR_KEYS.map((key) => {
            const currentColour = resolveColour(key);
            const isOverridden = !!customColours[key];
            return (
              <View key={key} style={themedStyles.colourRow}>
                <View
                  style={[
                    themedStyles.swatch,
                    { backgroundColor: currentColour },
                  ]}
                />
                <View style={themedStyles.colourInfo}>
                  <Text style={themedStyles.colourLabel}>
                    {COLOUR_LABELS[key]}
                  </Text>
                  <Text style={themedStyles.colourHex}>
                    {currentColour.toUpperCase()}
                    {isOverridden ? " ✎" : ""}
                  </Text>
                </View>
                <TouchableOpacity
                  style={themedStyles.editButton}
                  onPress={() => openPicker(key)}
                  accessibilityLabel={`Edit ${COLOUR_LABELS[key]} colour`}
                  accessibilityRole="button"
                >
                  <Ionicons
                    name="color-palette-outline"
                    size={18}
                    color={colours.primary}
                  />
                  <Text style={themedStyles.editButtonText}>Edit</Text>
                </TouchableOpacity>
              </View>
            );
          })}

          {/* ── Reset ────────────────────────────────────────── */}
          <TouchableOpacity
            style={themedStyles.resetButton}
            onPress={handleReset}
          >
            <Ionicons
              name="refresh-outline"
              size={16}
              color={colours.warning}
            />
            <Text style={themedStyles.resetButtonText}>Reset to defaults</Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Colour picker sub-sheet — must be inside this Modal's View for iOS */}
        <ThemeColourPickerModal
          visible={pickerVisible}
          currentColor={resolveColour(activeKey)}
          title={`Edit: ${COLOUR_LABELS[activeKey]}`}
          onColorSelect={handleColourConfirmed}
          onClose={() => setPickerVisible(false)}
        />
      </View>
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
      padding: 16,
      paddingBottom: 48,
    },
    section: {
      marginBottom: 20,
    },
    sectionLabel: {
      fontSize: 12,
      fontWeight: "600",
      color: colours.textSecondary,
      textTransform: "uppercase",
      letterSpacing: 0.8,
      marginBottom: 6,
      marginLeft: 2,
    },
    sectionNote: {
      fontSize: 13,
      color: colours.textSecondary,
      marginBottom: 10,
      lineHeight: 18,
    },
    activateButton: {
      backgroundColor: colours.primary,
      borderRadius: 10,
      paddingVertical: 14,
      alignItems: "center",
    },
    activateButtonText: {
      fontSize: 15,
      fontWeight: "700",
      color: colours.background,
    },
    activeBadgeRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: colours.panelBackground,
      borderRadius: 10,
      paddingVertical: 12,
      paddingHorizontal: 14,
      borderWidth: 1,
      borderColor: colours.primary,
    },
    activeBadgeText: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.primary,
    },
    baseRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginBottom: 4,
    },
    baseButton: {
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    baseButtonActive: {
      borderColor: colours.primary,
      backgroundColor: colours.primary,
    },
    baseButtonText: {
      fontSize: 13,
      fontWeight: "500",
      color: colours.text,
    },
    baseButtonTextActive: {
      color: colours.background,
      fontWeight: "700",
    },
    colourRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: 10,
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      marginBottom: 6,
      gap: 10,
    },
    swatch: {
      width: 32,
      height: 32,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colours.border,
      flexShrink: 0,
    },
    colourInfo: {
      flex: 1,
    },
    colourLabel: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.text,
    },
    colourHex: {
      fontSize: 12,
      color: colours.textSecondary,
      fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
      marginTop: 2,
    },
    editButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingVertical: 6,
      paddingHorizontal: 10,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colours.primary,
    },
    editButtonText: {
      fontSize: 13,
      fontWeight: "600",
      color: colours.primary,
    },
    resetButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      marginTop: 24,
      paddingVertical: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colours.warning,
    },
    resetButtonText: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.warning,
    },
  });

export default CustomColourEditor;
