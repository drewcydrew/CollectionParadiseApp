import React from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import ButtonGroup from "../../../components/ButtonGroup";
import Chip from "../../../components/Chip";
import { SPACING } from "../../DesignSystem";
import {
  ADD_TOOLS,
  DRAW_TOOLS,
  DrawingTool,
  ToolFamily,
  familyForTool,
} from "./freeDrawControlConfig";

interface FreeDrawToolSelectorProps {
  tool: DrawingTool;
  lastDrawTool: DrawingTool;
  lastAddTool: DrawingTool;
  onFamilyChange: (family: ToolFamily) => void;
  onToolChange: (tool: DrawingTool) => void;
}

const FAMILY_OPTIONS = [
  { value: "select", label: "Select", icon: "move-outline" },
  { value: "draw", label: "Draw", icon: "brush-outline" },
  { value: "add", label: "Add", icon: "add-circle-outline" },
] as const;

const FreeDrawToolSelector: React.FC<FreeDrawToolSelectorProps> = ({
  tool,
  onFamilyChange,
  onToolChange,
}) => {
  const family = familyForTool(tool);
  const subtools =
    family === "draw" ? DRAW_TOOLS : family === "add" ? ADD_TOOLS : [];

  return (
    <View style={styles.root}>
      <ButtonGroup style={styles.familyRow}>
        {FAMILY_OPTIONS.map((item) => (
          <Chip
            key={item.value}
            label={item.label}
            icon={item.icon}
            selected={family === item.value}
            tone="primary"
            size="sm"
            onPress={() => onFamilyChange(item.value)}
            accessibilityRole="tab"
            style={styles.familyButton}
          />
        ))}
      </ButtonGroup>

      {subtools.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.subtoolRow}>
            {subtools.map((item) => (
              <Chip
                key={item.value}
                label={item.label}
                icon={item.icon}
                selected={tool === item.value}
                tone="primary"
                size="sm"
                onPress={() => onToolChange(item.value)}
                accessibilityRole="tab"
              />
            ))}
          </View>
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: SPACING.sm },
  familyRow: { width: "100%" },
  familyButton: { flex: 1 },
  subtoolRow: { flexDirection: "row", gap: SPACING.xs },
});

export default FreeDrawToolSelector;
