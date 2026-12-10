import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { lightColours } from "../styles/colours";
import { useTheme } from "../context/ThemeContext";

interface ColourPreset {
  label: string;
  value: string;
}

interface ColourPickerRowProps {
  value: string;
  onChange: (colour: string) => void;
  presets: ColourPreset[];
}

/** Derive a readable checkmark colour from any hex background. */
function checkmarkColour(hex: string): string {
  const stripped = hex.replace(/^#/, "");
  if (stripped.length !== 6) return "#ffffff";
  const r = parseInt(stripped.substring(0, 2), 16);
  const g = parseInt(stripped.substring(2, 4), 16);
  const b = parseInt(stripped.substring(4, 6), 16);
  // Perceived luminance
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.55 ? "#333333" : "#ffffff";
}

const ColourPickerRow: React.FC<ColourPickerRowProps> = ({
  value,
  onChange,
  presets,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  // Whether the current value matches one of the presets
  const isPresetActive = presets.some((p) => p.value === value);

  // The last custom colour — init to current value if it's not a preset
  const [customColour, setCustomColour] = useState<string>(
    isPresetActive ? "#888888" : value,
  );

  const [pickerOpen, setPickerOpen] = useState(false);

  const handlePresetPress = (preset: ColourPreset) => {
    setPickerOpen(false);
    onChange(preset.value);
  };

  const handleCustomSwatchPress = () => {
    if (!pickerOpen) {
      onChange(customColour);
    }
    setPickerOpen((prev) => !prev);
  };

  const handlePickerChange = (colour: string) => {
    setCustomColour(colour);
    onChange(colour);
  };

  const customIsActive = !isPresetActive;

  return (
    <View>
      {/* Swatch row — presets + Custom */}
      <View style={themedStyles.swatchRow}>
        {presets.map((preset) => {
          const isActive = value === preset.value;
          return (
            <TouchableOpacity
              key={preset.value}
              style={[
                themedStyles.swatch,
                { backgroundColor: preset.value },
                isActive && themedStyles.swatchSelected,
              ]}
              onPress={() => handlePresetPress(preset)}
            >
              {isActive && (
                <Ionicons
                  name="checkmark"
                  size={14}
                  color={checkmarkColour(preset.value)}
                />
              )}
            </TouchableOpacity>
          );
        })}

        {/* Custom swatch — web only */}
        {Platform.OS === "web" && (
          <TouchableOpacity
            style={[
              themedStyles.swatch,
              themedStyles.customSwatch,
              { backgroundColor: customColour },
              customIsActive && themedStyles.swatchSelected,
            ]}
            onPress={handleCustomSwatchPress}
          >
            {customIsActive ? (
              <Ionicons
                name="checkmark"
                size={14}
                color={checkmarkColour(customColour)}
              />
            ) : (
              <Ionicons
                name="color-palette-outline"
                size={13}
                color={checkmarkColour(customColour)}
              />
            )}
          </TouchableOpacity>
        )}
      </View>

      {/* Label row */}
      <View style={themedStyles.labelRow}>
        {presets.map((preset) => (
          <Text key={preset.value} style={themedStyles.swatchLabel}>
            {preset.label}
          </Text>
        ))}
        {Platform.OS === "web" && (
          <Text style={themedStyles.swatchLabel}>Custom</Text>
        )}
      </View>

      {/* Web: inline colour picker */}
      {pickerOpen && Platform.OS === "web" && (
        <View style={themedStyles.pickerContainer}>
          {/* @ts-ignore — <input type="color"> is valid HTML on web */}
          <input
            type="color"
            value={customColour}
            onChange={(e: any) => handlePickerChange(e.target.value)}
            style={{
              display: "block",
              width: "100%",
              height: 44,
              border: `1px solid ${colours.border}`,
              borderRadius: 6,
              cursor: "pointer",
              padding: 2,
              backgroundColor: colours.panelBackground,
            }}
          />
        </View>
      )}
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    swatchRow: {
      flexDirection: "row",
      gap: 10,
      marginBottom: 4,
      flexWrap: "wrap",
    },
    swatch: {
      width: 32,
      height: 32,
      borderRadius: 6,
      borderWidth: 2,
      borderColor: colours.border,
      justifyContent: "center",
      alignItems: "center",
    },
    customSwatch: {
      borderStyle: "dashed",
    },
    swatchSelected: {
      borderColor: colours.primary,
    },
    labelRow: {
      flexDirection: "row",
      gap: 10,
      flexWrap: "wrap",
    },
    swatchLabel: {
      width: 32,
      fontSize: 9,
      color: colours.idleText,
      textAlign: "center",
    },
    pickerContainer: {
      marginTop: 12,
      borderTopWidth: 1,
      borderTopColor: colours.border,
      paddingTop: 12,
    },
  });

export default ColourPickerRow;
