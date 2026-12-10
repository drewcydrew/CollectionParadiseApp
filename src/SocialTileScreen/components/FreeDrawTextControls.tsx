import React, { useEffect, useState } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Button from "../../components/Button";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { BORDER_RADIUS, SPACING, TYPOGRAPHY } from "../DesignSystem";
import { TextObjectData } from "../utils/canvasObjectTypes";
import PropertySection from "./freeDraw/PropertySection";
import OptionChips from "./freeDraw/OptionChips";
import ColorControl from "./freeDraw/ColorControl";
import {
  BACKGROUND_OPACITY_OPTIONS,
  OPACITY_OPTIONS,
} from "./freeDraw/freeDrawControlConfig";

export type TextObjectDraft = Omit<TextObjectData, "x" | "y"> & {
  color: string;
  opacity: number;
};

interface FreeDrawTextControlsProps {
  selected?: TextObjectData & { color: string; opacity: number };
  onAdd?: (draft: TextObjectDraft) => void;
  onChange?: (changes: Partial<TextObjectDraft>) => void;
}

const FreeDrawTextControls: React.FC<FreeDrawTextControlsProps> = ({
  selected,
  onAdd,
  onChange,
}) => {
  const { colours } = useTheme();
  const s = styles(colours);
  const [draft, setDraft] = useState<TextObjectDraft>({
    text: "",
    fontSize: 52,
    fontWeight: "bold",
    color: "#ffffff",
    opacity: 1,
    backgroundColor: "#000000",
    backgroundOpacity: 0.6,
    padding: 8,
    borderRadius: 8,
    rotation: 0,
  });
  useEffect(() => {
    if (selected) setDraft(selected);
  }, [selected]);

  const update = (changes: Partial<TextObjectDraft>) => {
    setDraft((current) => ({ ...current, ...changes }));
    if (selected) onChange?.(changes);
  };

  return (
    <View style={s.panel}>
      <PropertySection title="Content">
        <View style={s.inputRow}>
          <TextInput
            style={s.input}
            value={draft.text}
            onChangeText={(text) => update({ text })}
            placeholder="Text to place..."
            placeholderTextColor={colours.idleText ?? colours.text}
            maxLength={150}
          />
          {!selected && onAdd && (
            <Button
              label="Add"
              icon="add"
              variant="primary"
              size="sm"
              style={s.addButton}
              disabled={!draft.text.trim()}
              onPress={() => onAdd(draft)}
            />
          )}
        </View>
      </PropertySection>

      <PropertySection title="Style">
        <OptionChips
          options={[
            { label: "Regular", value: "normal" },
            { label: "Bold", value: "bold" },
            { label: "Italic", value: "italic" },
          ]}
          value={draft.fontWeight}
          onChange={(fontWeight) => update({ fontWeight })}
        />
      </PropertySection>

      <PropertySection title="Color">
        <ColorControl
          value={draft.color}
          onChange={(color) => color && update({ color })}
          title="Text color"
        />
      </PropertySection>

      <PropertySection title="Opacity">
        <OptionChips
          options={OPACITY_OPTIONS.map((value) => ({
            label: `${Math.round(value * 100)}%`,
            value,
          }))}
          value={draft.opacity}
          onChange={(opacity) => update({ opacity })}
        />
      </PropertySection>

      <PropertySection title="Background">
        <ColorControl
          nullable
          value={draft.backgroundColor}
          onChange={(backgroundColor) => update({ backgroundColor })}
          title="Text background"
        />
        {draft.backgroundColor !== null && (
          <OptionChips
            options={BACKGROUND_OPACITY_OPTIONS.map((value) => ({
              label: `${Math.round(value * 100)}%`,
              value,
            }))}
            value={draft.backgroundOpacity}
            onChange={(backgroundOpacity) => update({ backgroundOpacity })}
          />
        )}
      </PropertySection>

      <PropertySection title="Spacing">
        <View style={s.spacingGroup}>
          <Text style={s.label}>Padding</Text>
          <OptionChips
            options={[0, 4, 8, 16].map((value) => ({
              label: String(value),
              value,
            }))}
            value={draft.padding}
            onChange={(padding) => update({ padding })}
          />
        </View>
        <View style={s.spacingGroup}>
          <Text style={s.label}>Corners</Text>
          <OptionChips
            options={[0, 4, 12, 24].map((value) => ({
              label: String(value),
              value,
            }))}
            value={draft.borderRadius}
            onChange={(borderRadius) => update({ borderRadius })}
          />
        </View>
      </PropertySection>
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    panel: {},
    inputRow: { flexDirection: "row", gap: SPACING.sm },
    input: {
      flex: 1,
      minHeight: 40,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: BORDER_RADIUS.medium,
      paddingHorizontal: SPACING.md,
      color: colours.text,
      backgroundColor: colours.background,
    },
    addButton: {
      alignSelf: "flex-start",
      minWidth: 68,
    },
    spacingGroup: { gap: SPACING.xs },
    label: {
      fontSize: TYPOGRAPHY.caption.fontSize,
      fontWeight: "600",
      color: colours.text,
      marginRight: 2,
    },
  });

export default FreeDrawTextControls;
