import React, { useState } from "react";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../../context/ThemeContext";
import { lightColours } from "../../../styles/colours";
import { BORDER_RADIUS, SPACING } from "../../DesignSystem";
import { ColorPickerModal } from "../../ui";
import { FREE_DRAW_COLORS } from "./freeDrawControlConfig";

interface ColorControlProps {
  value: string | null;
  onChange: (value: string | null) => void;
  title: string;
  nullable?: boolean;
}

const ColorControl: React.FC<ColorControlProps> = ({
  value,
  onChange,
  title,
  nullable = false,
}) => {
  const { colours } = useTheme();
  const s = styles(colours);
  const [pickerVisible, setPickerVisible] = useState(false);
  return (
    <View style={s.row}>
      {nullable && (
        <TouchableOpacity
          style={[s.swatch, s.transparent, value === null && s.swatchSelected]}
          onPress={() => onChange(null)}
          accessibilityLabel={`Disable ${title.toLowerCase()}`}
        >
          <Ionicons name="close" size={15} color={colours.text} />
        </TouchableOpacity>
      )}
      {FREE_DRAW_COLORS.map((color) => (
        <TouchableOpacity
          key={color}
          style={[
            s.swatch,
            { backgroundColor: color },
            value?.toLowerCase() === color && s.swatchSelected,
          ]}
          onPress={() => onChange(color)}
          accessibilityLabel={`Set ${title.toLowerCase()} to ${color}`}
        />
      ))}
      <TouchableOpacity
        style={s.custom}
        onPress={() => setPickerVisible(true)}
        accessibilityLabel={`Choose custom ${title.toLowerCase()}`}
      >
        <View
          style={[s.customPreview, { backgroundColor: value ?? "transparent" }]}
        />
        <Ionicons name="color-palette-outline" size={17} color={colours.text} />
      </TouchableOpacity>
      <ColorPickerModal
        visible={pickerVisible}
        currentColor={value ?? "#000000"}
        title={title}
        onColorSelect={(color) => onChange(color)}
        onClose={() => setPickerVisible(false)}
      />
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    row: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs },
    swatch: {
      width: 32,
      height: 32,
      borderRadius: BORDER_RADIUS.small,
      borderWidth: 1,
      borderColor: colours.border,
      alignItems: "center",
      justifyContent: "center",
    },
    transparent: { borderStyle: "dashed", backgroundColor: colours.background },
    swatchSelected: { borderWidth: 3, borderColor: colours.primary },
    custom: {
      minHeight: 32,
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: SPACING.xs,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: BORDER_RADIUS.small,
      backgroundColor: colours.background,
    },
    customPreview: {
      width: 18,
      height: 18,
      borderRadius: 3,
      borderWidth: 1,
      borderColor: colours.border,
    },
  });

export default ColorControl;
