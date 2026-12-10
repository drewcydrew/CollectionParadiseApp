import React from "react";
import {
  View,
  Text,
  StyleSheet,
  Platform,
} from "react-native";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import ButtonGroup from "../components/ButtonGroup";
import Chip from "../components/Chip";

const FILTER_MODES = [
  { label: "Weeding", value: "weeding" },
  { label: "Find Items", value: "find" },
  { label: "Transfer", value: "transfer" },
];

export type FilterMode = "weeding" | "find" | "transfer";

interface FilterTypeProps {
  filterMode: FilterMode;
  onFilterModeChange: (mode: FilterMode) => void;
  onSaveAsDefault: () => void;
  onResetToDefaults: () => void;
  libraryCode: string;
  collectionCode: string;
  onLibraryChange: (code: string) => void;
  onCollectionChange: (code: string) => void;
}

const FilterType: React.FC<FilterTypeProps> = ({
  filterMode,
  onFilterModeChange,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  return (
    <View style={themedStyles.container}>
      <Text style={themedStyles.sectionTitle}>Filter Mode</Text>

      <ButtonGroup style={themedStyles.radioGroup}>
        {FILTER_MODES.map((mode) => (
          <Chip
            key={mode.value}
            label={mode.label}
            selected={filterMode === mode.value}
            accessibilityRole="tab"
            style={{ flex: 1 }}
            onPress={() => onFilterModeChange(mode.value as FilterMode)}
          />
        ))}
      </ButtonGroup>
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      backgroundColor: colours.panelBackground,
      padding: 16,
      marginVertical: 8,
      borderRadius: 8,
      ...(Platform.OS !== "web"
        ? {
            elevation: 2,
          }
        : null),
      borderWidth: 1,
      borderColor: colours.border,
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 12,
    },
    radioGroup: {
      alignSelf: "stretch",
    },
  });

export default FilterType;
