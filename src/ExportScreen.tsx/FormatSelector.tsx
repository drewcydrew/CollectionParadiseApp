import React from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
} from "react-native";
import ButtonGroup from "../components/ButtonGroup";
import Chip from "../components/Chip";
import { lightColours } from "../styles/colours";
import { useTheme } from "../context/ThemeContext";

interface FormatSelectorProps {
  exportFormat: string;
  setExportFormat: (format: string) => void;
  rightSlot?: React.ReactNode;
}

export const FormatSelector: React.FC<FormatSelectorProps> = ({
  exportFormat,
  setExportFormat,
  rightSlot,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  return (
    <View style={themedStyles.container}>
      <View style={themedStyles.formatContainer}>
        <Text style={themedStyles.formatLabel}>Format:</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator
          style={themedStyles.formatScrollView}
          contentContainerStyle={themedStyles.formatButtonsContainer}
          accessibilityLabel="Export format options"
        >
          <ButtonGroup style={themedStyles.formatButtonGroup}>
            {[
              { label: "DATA", value: "csv" },
              { label: "LIST", value: "html" },
              { label: "PDF", value: "pdf" },
              { label: "GALLERY", value: "gallery" },
              { label: "CAROUSEL", value: "carousel" },
            ].map((option) => (
              <Chip
                key={option.value}
                label={option.label}
                selected={exportFormat === option.value}
                tone="primary"
                size="sm"
                onPress={() => setExportFormat(option.value)}
                accessibilityRole="tab"
                accessibilityLabel={`Export as ${option.label}`}
              />
            ))}
          </ButtonGroup>
        </ScrollView>
      </View>

      {/* Right-side slot for the primary export action */}
      {rightSlot && <View style={themedStyles.rightSlot}>{rightSlot}</View>}
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      flexDirection: "row",
      alignItems: "center",
      flex: 1.5,
      minWidth: 0,
    },
    formatContainer: {
      flex: 1,
      minWidth: 0,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    rightSlot: {
      marginLeft: 6,
      flexShrink: 0,
    },
    formatLabel: {
      fontSize: 12,
      fontWeight: "500",
      color: colours.text,
    },
    formatScrollView: {
      flex: 1,
      minWidth: 0,
    },
    formatButtonsContainer: {
      flexDirection: "row",
      paddingRight: 4,
    },
    formatButtonGroup: {
      borderRadius: 999,
    },
  });

export default FormatSelector;
