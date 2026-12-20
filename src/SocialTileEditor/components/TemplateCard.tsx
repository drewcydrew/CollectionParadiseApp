import React from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { IconButton } from "../../components/Button";
import { useTheme } from "../../context/ThemeContext";
import {
  CONTROL_RADIUS,
  mixColour,
  useControlInteraction,
} from "../../components/ui/controlTokens";
import { SPACING, TYPOGRAPHY } from "../../SocialTileScreen/DesignSystem";
import {
  SocialTileTemplate,
  SocialTileTemplateSettings,
} from "../../SocialTileScreen/utils/textTileUtils";
import { ALL_BACKGROUND_PRESETS } from "../../SocialTileScreen/constants/sharedPresets";
import { ASPECT_MAP } from "./TileCanvas";

const THUMB_MAX = 56;

/**
 * Schematic preview built from the settings alone: the template's background
 * with its grid drawn as blank covers. No cover images are loaded.
 */
export const TemplateThumb: React.FC<{
  settings: SocialTileTemplateSettings;
}> = ({ settings }) => {
  const { colours } = useTheme();
  const ratio = ASPECT_MAP[settings.selectedLayout?.aspectRatio] ?? 1;
  const width = ratio >= 1 ? THUMB_MAX : Math.round(THUMB_MAX * ratio);
  const height = ratio >= 1 ? Math.round(THUMB_MAX / ratio) : THUMB_MAX;

  const scattered = settings.layoutMode === "scattered";
  const cols = scattered ? 3 : Math.min(settings.selectedLayout?.cols ?? 3, 6);
  const rows = scattered ? 2 : Math.min(settings.selectedLayout?.rows ?? 3, 6);

  const imagePreset = ALL_BACKGROUND_PRESETS.find(
    (p) => p.id === settings.backgroundPresetId && p.image != null,
  );
  const stops = settings.backgroundColors ?? [];
  const cell = {
    backgroundColor: "rgba(255, 255, 255, 0.85)",
    borderRadius: Math.min(3, (settings.coverBorderRadius ?? 0) / 4),
    borderWidth: settings.framePreset === "none" ? 0 : 1,
    borderColor: settings.borderColor,
  };

  return (
    <View style={styles.thumbSlot}>
      <View
        style={[
          styles.thumb,
          { width, height, backgroundColor: stops[0] ?? colours.border },
        ]}
      >
        {imagePreset ? (
          <Image
            source={
              typeof imagePreset.image === "string"
                ? { uri: imagePreset.image }
                : (imagePreset.image as number | { uri: string })
            }
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
          />
        ) : stops.length >= 2 ? (
          <LinearGradient
            colors={stops as [string, string, ...string[]]}
            start={{ x: 0, y: 0 }}
            end={
              settings.gradientDirection === "horizontal"
                ? { x: 1, y: 0 }
                : settings.gradientDirection === "vertical"
                  ? { x: 0, y: 1 }
                  : { x: 1, y: 1 }
            }
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        <View style={styles.cells}>
          {Array.from({ length: rows }).map((_, r) => (
            <View key={r} style={styles.cellRow}>
              {Array.from({ length: cols }).map((__, c) => (
                <View
                  key={c}
                  style={[
                    styles.cell,
                    cell,
                    scattered && {
                      transform: [{ rotate: `${((r + c) % 3) * 8 - 8}deg` }],
                    },
                  ]}
                />
              ))}
            </View>
          ))}
        </View>
      </View>
    </View>
  );
};

interface TemplateCardProps {
  template: SocialTileTemplate;
  /** Briefly true after this template was applied. */
  applied: boolean;
  disabled?: boolean;
  onApply: () => void;
  onRename: () => void;
  onDelete: () => void;
}

const formatDate = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
};

const describe = (settings: SocialTileTemplateSettings) =>
  settings.layoutMode === "scattered"
    ? `Scattered · ${settings.scatteredCoverCount ?? 9} covers`
    : `${settings.selectedLayout?.cols ?? "?"} × ${settings.selectedLayout?.rows ?? "?"} grid`;

const TemplateCard: React.FC<TemplateCardProps> = ({
  template,
  applied,
  disabled = false,
  onApply,
  onRename,
  onDelete,
}) => {
  const { colours } = useTheme();
  const { handlers, getInteractionStyle } = useControlInteraction();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colours.panelBackground,
          borderColor: applied
            ? colours.primary
            : mixColour(colours.border, 45, colours.border),
        },
      ]}
    >
      <Pressable
        {...handlers}
        onPress={onApply}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`Apply template ${template.name}`}
        style={({ pressed }) => [
          styles.main,
          getInteractionStyle({
            pressed,
            disabled,
            tintColour: colours.text,
            focusColour: colours.primary,
          }),
        ]}
      >
        <TemplateThumb settings={template.settings} />
        <View style={styles.text}>
          <Text style={[styles.name, { color: colours.text }]} numberOfLines={1}>
            {template.name}
          </Text>
          <Text
            style={[
              styles.meta,
              { color: applied ? colours.primary : colours.textSecondary },
            ]}
            numberOfLines={1}
          >
            {applied
              ? "Applied"
              : [describe(template.settings), formatDate(template.createdAt)]
                  .filter(Boolean)
                  .join(" · ")}
          </Text>
        </View>
      </Pressable>
      <IconButton
        icon="pencil-outline"
        accessibilityLabel={`Rename ${template.name}`}
        variant="ghost"
        size="sm"
        iconColour={colours.textSecondary}
        onPress={onRename}
        disabled={disabled}
      />
      <IconButton
        icon="trash-outline"
        accessibilityLabel={`Delete ${template.name}`}
        variant="ghost"
        size="sm"
        iconColour={colours.warning}
        onPress={onDelete}
        disabled={disabled}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: CONTROL_RADIUS,
    paddingRight: SPACING.xs,
    overflow: "hidden",
  },
  main: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    padding: SPACING.sm,
  },
  thumbSlot: {
    width: THUMB_MAX,
    height: THUMB_MAX,
    alignItems: "center",
    justifyContent: "center",
  },
  thumb: { borderRadius: 4, overflow: "hidden" },
  cells: { flex: 1, padding: 5, gap: 2 },
  cellRow: { flex: 1, flexDirection: "row", gap: 2 },
  cell: { flex: 1 },
  text: { flex: 1, minWidth: 0 },
  name: { fontSize: TYPOGRAPHY.bodyMedium.fontSize, fontWeight: "600" },
  meta: { fontSize: TYPOGRAPHY.bodySmall.fontSize, marginTop: 2 },
});

export default TemplateCard;
