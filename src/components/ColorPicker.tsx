import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  useColorScheme,
} from "react-native";
import { lightColours, darkColours } from "../styles/colours";

interface ColorPickerProps {
  selectedColor: string;
  onColorChange: (color: string) => void;
  colors?: string[];
  buttonText?: string;
  style?: any;
}

const ColorPicker: React.FC<ColorPickerProps> = ({
  selectedColor,
  onColorChange,
  colors = ["#34A853", "#FBBC05", "#EA4335", "#4285F4", "#9C27B0", "#FF8C00"],
  buttonText = "Color",
  style,
}) => {
  const colorScheme = useColorScheme();
  const colours = colorScheme === "dark" ? darkColours : lightColours;
  const themedStyles = styles(colours);

  const handleColorChange = () => {
    const currentIndex = colors.indexOf(selectedColor);
    const nextColor = colors[(currentIndex + 1) % colors.length];
    onColorChange(nextColor);
  };

  return (
    <TouchableOpacity
      style={[
        themedStyles.colorPicker,
        { backgroundColor: selectedColor },
        style,
      ]}
      onPress={handleColorChange}
    >
      <Text style={themedStyles.colorPickerText}>{buttonText}</Text>
    </TouchableOpacity>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    colorPicker: {
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 4,
      borderWidth: 1,
      borderColor: colours.border,
      alignItems: "center",
      minWidth: 60,
    },
    colorPickerText: {
      fontSize: 12,
      color: "#FFFFFF",
      fontWeight: "500",
      textShadowColor: "rgba(0, 0, 0, 0.5)",
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 2,
    },
  });

export default ColorPicker;
