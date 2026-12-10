import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";

interface Props {
  message: string | null;
}

/** Small transient notice pinned to the bottom of the screen. Dismissal is handled by the owner. */
const RefreshToast: React.FC<Props> = ({ message }) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  if (!message) return null;

  return (
    <View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={themedStyles.container}
    >
      <View style={themedStyles.toast}>
        <Text style={themedStyles.text}>{message}</Text>
      </View>
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 24,
      alignItems: "center",
      zIndex: 1000,
    },
    toast: {
      paddingVertical: 8,
      paddingHorizontal: 14,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    text: { fontSize: 13, color: colours.text },
  });

export default RefreshToast;
