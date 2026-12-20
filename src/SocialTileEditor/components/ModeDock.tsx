import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import {
  CONTROL_RADIUS,
  mixColour,
  useControlInteraction,
} from "../../components/ui/controlTokens";
import { SPACING } from "../../SocialTileScreen/DesignSystem";

export type EditorMode = "canvas" | "covers" | "frame" | "draw" | "templates";

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

export const EDITOR_MODES: Array<{
  id: EditorMode;
  label: string;
  icon: IoniconName;
  activeIcon: IoniconName;
}> = [
  { id: "canvas", label: "Canvas", icon: "color-palette-outline", activeIcon: "color-palette" },
  { id: "covers", label: "Covers", icon: "grid-outline", activeIcon: "grid" },
  { id: "frame", label: "Frame", icon: "scan-outline", activeIcon: "scan" },
  { id: "draw", label: "Draw", icon: "brush-outline", activeIcon: "brush" },
  { id: "templates", label: "Templates", icon: "bookmark-outline", activeIcon: "bookmark" },
];

interface ModeDockProps {
  mode: EditorMode;
  onSelect: (mode: EditorMode) => void;
  /** Vertical rail (wide screens) or horizontal dock (narrow screens). */
  orientation: "vertical" | "horizontal";
}

const DockItem: React.FC<{
  item: (typeof EDITOR_MODES)[number];
  active: boolean;
  vertical: boolean;
  onPress: () => void;
}> = ({ item, active, vertical, onPress }) => {
  const { colours } = useTheme();
  const { handlers, getInteractionStyle } = useControlInteraction();
  const foreground = active ? colours.primary : colours.textSecondary;
  return (
    <Pressable
      {...handlers}
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityLabel={item.label}
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [
        styles.item,
        vertical ? styles.itemVertical : styles.itemHorizontal,
        active && { backgroundColor: mixColour(colours.primary, 12) },
        getInteractionStyle({
          pressed,
          disabled: false,
          tintColour: colours.text,
          focusColour: colours.primary,
        }),
      ]}
    >
      <Ionicons
        name={active ? item.activeIcon : item.icon}
        size={20}
        color={foreground}
      />
      <Text
        numberOfLines={1}
        style={[
          styles.label,
          { color: foreground, fontWeight: active ? "700" : "500" },
        ]}
      >
        {item.label}
      </Text>
    </Pressable>
  );
};

/** Mode switcher: the editor's only navigation. */
const ModeDock: React.FC<ModeDockProps> = ({ mode, onSelect, orientation }) => {
  const { colours } = useTheme();
  const vertical = orientation === "vertical";
  return (
    <View
      accessibilityRole="tablist"
      style={[
        vertical ? styles.rail : styles.dock,
        {
          backgroundColor: colours.panelBackground,
          borderColor: mixColour(colours.border, 45, colours.border),
        },
      ]}
    >
      {EDITOR_MODES.map((item) => (
        <DockItem
          key={item.id}
          item={item}
          active={item.id === mode}
          vertical={vertical}
          onPress={() => onSelect(item.id)}
        />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  rail: {
    width: 76,
    paddingVertical: SPACING.sm,
    paddingHorizontal: 6,
    gap: SPACING.xs,
    borderRightWidth: 1,
  },
  dock: {
    flexDirection: "row",
    paddingHorizontal: SPACING.xs,
    paddingVertical: SPACING.xs,
    gap: 2,
    borderTopWidth: 1,
  },
  item: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: CONTROL_RADIUS,
    gap: 3,
  },
  itemVertical: { height: 58 },
  itemHorizontal: { flex: 1, height: 50 },
  label: { fontSize: 10 },
});

export default ModeDock;
