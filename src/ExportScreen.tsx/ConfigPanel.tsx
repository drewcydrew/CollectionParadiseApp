import React from "react";
import { View, StyleSheet } from "react-native";
import Panel from "../components/Panel";
import Chip from "../components/Chip";

export interface ConfigOption {
  id: string;
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}

interface ConfigPanelProps {
  title?: string;
  options: ConfigOption[];
}

const ConfigPanel: React.FC<ConfigPanelProps> = ({ title, options }) => {
  const themedStyles = styles;

  return (
    <Panel title={title} style={themedStyles.container}>
      <View style={themedStyles.optionsContainer}>
        {options.map((option) => (
          <Chip
            key={option.id}
            label={option.label}
            selected={option.value}
            tone="primary"
            size="sm"
            accessibilityRole="checkbox"
            onPress={() => option.onChange(!option.value)}
          />
        ))}
      </View>
    </Panel>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 12,
  },
  optionsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
});

export default ConfigPanel;
