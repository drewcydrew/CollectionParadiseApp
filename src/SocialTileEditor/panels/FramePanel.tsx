import React, { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import ButtonGroup from "../../components/ButtonGroup";
import Chip from "../../components/Chip";
import { useTheme } from "../../context/ThemeContext";
import { CONTROL_RADIUS, mixColour } from "../../components/ui/controlTokens";
import { SPACING, TYPOGRAPHY } from "../../SocialTileScreen/DesignSystem";
import {
  FramePreset,
  useSocialTile,
} from "../../SocialTileScreen/context/SocialTileContext";
import {
  FRAME_STYLE_PRESETS,
  FrameStylePreset,
} from "../../SocialTileScreen/constants/sharedPresets";
import { ColorPickerModal } from "../../SocialTileScreen/ui";
import PanelSection, { FieldLabel } from "../components/PanelSection";
import SliderRow from "../components/SliderRow";

const STYLES: Array<{ id: FramePreset; label: string }> = [
  { id: "none", label: "None" },
  { id: "solid", label: "Solid" },
  { id: "glow", label: "Glow" },
];

/** Stored radius that renders a cover as an oval. */
const OVAL_RADIUS = 999;
const MAX_RADIUS = 40;
const MAX_THICKNESS = 12;

/** Miniature cover showing a frame preset. */
const FrameSwatch: React.FC<{ preset: FrameStylePreset }> = ({ preset }) => {
  const { colours } = useTheme();
  const radius = Math.min(preset.radius, 12);
  const glow = Math.max(4, preset.bw * 2.5);
  return (
    <View
      style={[
        styles.swatch,
        { borderRadius: radius, backgroundColor: mixColour(colours.text, 35) },
        preset.style === "solid" &&
          preset.bw > 0 && { borderWidth: preset.bw / 2, borderColor: preset.color },
        preset.style === "glow" &&
          (Platform.OS === "web"
            ? ({ boxShadow: `0 0 ${glow}px ${preset.color}` } as object)
            : {
                shadowColor: preset.color,
                shadowOffset: { width: 0, height: 0 },
                shadowOpacity: 0.9,
                shadowRadius: glow,
                elevation: Math.round(glow),
              }),
      ]}
    />
  );
};

const FramePanel: React.FC = () => {
  const { colours } = useTheme();
  const {
    framePreset,
    setFramePreset,
    borderWidth,
    setBorderWidth,
    borderColor,
    setBorderColor,
    coverBorderRadius,
    setCoverBorderRadius,
  } = useSocialTile();
  const [pickerOpen, setPickerOpen] = useState(false);
  const hairline = mixColour(colours.border, 45, colours.border);
  const isOval = coverBorderRadius >= OVAL_RADIUS;

  const isActive = (p: FrameStylePreset) =>
    framePreset === p.style &&
    borderWidth === p.bw &&
    coverBorderRadius === p.radius &&
    borderColor === p.color;

  const applyPreset = (p: FrameStylePreset) => {
    setFramePreset(p.style);
    setBorderWidth(p.bw);
    setCoverBorderRadius(p.radius);
    setBorderColor(p.color);
  };

  const chooseStyle = (style: FramePreset) => {
    setFramePreset(style);
    // A frame with zero thickness is invisible; give it a sensible start.
    if (style !== "none" && borderWidth === 0) setBorderWidth(2);
  };

  return (
    <>
      <PanelSection title="Presets">
        <View style={styles.presetRow}>
          {FRAME_STYLE_PRESETS.map((preset) => {
            const active = isActive(preset);
            return (
              <Pressable
                key={preset.label}
                onPress={() => applyPreset(preset)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${preset.label} frame`}
                style={({ pressed }) => [
                  styles.presetCard,
                  {
                    borderColor: active ? colours.primary : hairline,
                    backgroundColor: active
                      ? mixColour(colours.primary, 10)
                      : colours.panelBackground,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <View style={styles.swatchSlot}>
                  <FrameSwatch preset={preset} />
                </View>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.presetLabel,
                    { color: active ? colours.primary : colours.text },
                  ]}
                >
                  {preset.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </PanelSection>

      <PanelSection title="Frame">
        <ButtonGroup>
          {STYLES.map((option) => (
            <Chip
              key={option.id}
              label={option.label}
              selected={framePreset === option.id}
              onPress={() => chooseStyle(option.id)}
              accessibilityRole="tab"
              style={styles.flex}
            />
          ))}
        </ButtonGroup>

        {framePreset !== "none" && (
          <>
            <SliderRow
              label={framePreset === "glow" ? "Glow strength" : "Thickness"}
              value={borderWidth}
              min={1}
              max={MAX_THICKNESS}
              step={1}
              valueLabel={`${borderWidth} px`}
              onChange={(v) => setBorderWidth(Math.round(v))}
            />
            <FieldLabel>Colour</FieldLabel>
            <Pressable
              onPress={() => setPickerOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={`Frame colour ${borderColor}`}
              style={({ pressed }) => [
                styles.colourRow,
                { borderColor: hairline, opacity: pressed ? 0.75 : 1 },
              ]}
            >
              <View
                style={[
                  styles.colourSwatch,
                  { backgroundColor: borderColor, borderColor: hairline },
                ]}
              />
              <Text style={[styles.colourLabel, { color: colours.text }]}>
                {borderColor.toUpperCase()}
              </Text>
              <Ionicons
                name="chevron-forward"
                size={16}
                color={colours.textSecondary}
              />
            </Pressable>
          </>
        )}
      </PanelSection>

      <PanelSection title="Corners">
        <SliderRow
          label="Rounding"
          value={isOval ? MAX_RADIUS : coverBorderRadius}
          min={0}
          max={MAX_RADIUS}
          step={1}
          valueLabel={isOval ? "Oval" : `${coverBorderRadius} px`}
          onChange={(v) => setCoverBorderRadius(Math.round(v))}
          disabled={isOval}
        />
        <View style={styles.ovalRow}>
          <Chip
            label="Oval covers"
            icon="ellipse-outline"
            selected={isOval}
            onPress={() => setCoverBorderRadius(isOval ? 12 : OVAL_RADIUS)}
            accessibilityRole="checkbox"
          />
        </View>
      </PanelSection>

      <ColorPickerModal
        visible={pickerOpen}
        currentColor={borderColor}
        onColorSelect={(colour) => {
          setBorderColor(colour);
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
        title="Frame colour"
      />
    </>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  presetRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs },
  presetCard: {
    flex: 1,
    minWidth: 54,
    maxWidth: 80,
    alignItems: "center",
    paddingVertical: SPACING.sm,
    borderRadius: CONTROL_RADIUS,
    borderWidth: 1.5,
  },
  swatchSlot: {
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: SPACING.xs,
  },
  swatch: { width: 24, height: 34 },
  presetLabel: { fontSize: TYPOGRAPHY.caption.fontSize, fontWeight: "600" },
  colourRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: CONTROL_RADIUS,
    borderWidth: 1,
  },
  colourSwatch: { width: 24, height: 24, borderRadius: 12, borderWidth: 1 },
  colourLabel: {
    flex: 1,
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    fontVariant: ["tabular-nums"],
  },
  ovalRow: { flexDirection: "row", marginTop: SPACING.sm },
});

export default FramePanel;
