import React, { useState } from "react";
import { Alert, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import Button from "../../components/Button";
import Chip from "../../components/Chip";
import { useTheme } from "../../context/ThemeContext";
import {
  CONTROL_RADIUS,
  getOnColour,
  mixColour,
} from "../../components/ui/controlTokens";
import { SPACING, TYPOGRAPHY } from "../../SocialTileScreen/DesignSystem";
import { useSocialTile } from "../../SocialTileScreen/context/SocialTileContext";
import {
  SOCIAL_MEDIA_PRESETS,
  SocialMediaPreset,
} from "../../SocialTileScreen/constants/socialMediaPresets";
import {
  ALL_BACKGROUND_PRESETS,
  BackgroundPreset,
  resolvePresetImageUri,
} from "../../SocialTileScreen/constants/sharedPresets";
import { ColorPickerModal } from "../../SocialTileScreen/ui";
import PanelSection, { FieldLabel } from "../components/PanelSection";
import { ASPECT_MAP } from "../components/TileCanvas";

const FORMAT_GROUPS: Array<{ label: string; ids: string[] }> = [
  {
    label: "General",
    ids: ["custom-square", "custom-portrait", "custom-landscape"],
  },
  {
    label: "Instagram",
    ids: ["instagram-square", "instagram-portrait", "instagram-story"],
  },
  {
    label: "Other platforms",
    ids: ["twitter-post", "facebook-post", "pinterest-pin"],
  },
];

/** The shape a tile is actually exported at. */
const SHAPE_LABEL: Record<string, string> = {
  portrait: "3:4",
  square: "1:1",
  landscape: "4:3",
};

const DIRECTIONS = [
  { id: "diagonal", label: "Diagonal" },
  { id: "horizontal", label: "Horizontal" },
  { id: "vertical", label: "Vertical" },
  { id: "radial", label: "Radial" },
] as const;

const FITS = [
  { id: "cover", label: "Fill" },
  { id: "contain", label: "Fit" },
  { id: "stretch", label: "Stretch" },
] as const;

const MAX_STOPS = 5;
const THUMB_MAX = 30;

const gradientEnd = (direction: BackgroundPreset["direction"]) =>
  direction === "horizontal"
    ? { x: 1, y: 0 }
    : direction === "vertical"
      ? { x: 0, y: 1 }
      : { x: 1, y: 1 };

const CanvasPanel: React.FC = () => {
  const { colours } = useTheme();
  const {
    selectedPreset,
    setSelectedPreset,
    backgroundColors,
    setBackgroundColors,
    backgroundType,
    setBackgroundType,
    gradientDirection,
    setGradientDirection,
    backgroundImage,
    setBackgroundImage,
    backgroundPresetId,
    setBackgroundPresetId,
    backgroundImageFit,
    setBackgroundImageFit,
  } = useSocialTile();

  const [stopIndex, setStopIndex] = useState<number | null>(null);
  const hairline = mixColour(colours.border, 45, colours.border);
  const isImage = backgroundType === "image" && !!backgroundImage;
  const isDeviceImage = isImage && backgroundPresetId == null;

  // ── Background handlers ────────────────────────────────────────────────────
  const selectPreset = (preset: BackgroundPreset) => {
    if (preset.image != null) {
      const uri = resolvePresetImageUri(preset.image);
      if (!uri) return;
      setBackgroundImage(uri);
      setBackgroundType("image");
    } else {
      setBackgroundColors(preset.colors);
      setGradientDirection(preset.direction);
      setBackgroundType("gradient");
      setBackgroundImage(null);
    }
    setBackgroundPresetId(preset.id);
  };

  /** Any manual gradient edit turns the background into a custom gradient. */
  const setCustomGradient = (stops: string[]) => {
    setBackgroundColors(stops);
    setBackgroundType("gradient");
    setBackgroundPresetId(null);
  };

  // Image presets leave the stop list empty, so start from a neutral pair.
  const stops =
    backgroundColors.length > 0 ? backgroundColors : ["#2c3e50", "#3498db"];

  const randomiseStops = () => {
    const randomHex = () =>
      `#${Math.floor(Math.random() * 0xffffff)
        .toString(16)
        .padStart(6, "0")}`;
    setCustomGradient(stops.map(randomHex));
  };

  const pickImage = async () => {
    const { granted } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!granted) {
      Alert.alert(
        "Permission required",
        "Allow access to your photos to pick a background image.",
      );
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      quality: 0.9,
    });
    if (!result.canceled && result.assets[0]) {
      setBackgroundImage(result.assets[0].uri);
      setBackgroundType("image");
      setBackgroundPresetId(null);
    }
  };

  const removeImage = () => {
    setBackgroundImage(null);
    setBackgroundType("gradient");
    setBackgroundPresetId(null);
    if (backgroundColors.length === 0) setBackgroundColors(stops);
  };

  // ── Format card ────────────────────────────────────────────────────────────
  const renderFormat = (preset: SocialMediaPreset) => {
    const active = selectedPreset.id === preset.id;
    const ratio = ASPECT_MAP[preset.aspectRatio] ?? 1;
    const w = ratio >= 1 ? THUMB_MAX : Math.round(THUMB_MAX * ratio);
    const h = ratio >= 1 ? Math.round(THUMB_MAX / ratio) : THUMB_MAX;
    return (
      <Pressable
        key={preset.id}
        onPress={() => setSelectedPreset(preset)}
        accessibilityRole="radio"
        accessibilityState={{ selected: active }}
        accessibilityLabel={`${preset.label}, ${SHAPE_LABEL[preset.aspectRatio]}`}
        style={({ pressed }) => [
          styles.formatCard,
          {
            borderColor: active ? colours.primary : hairline,
            backgroundColor: active
              ? mixColour(colours.primary, 10)
              : colours.panelBackground,
            opacity: pressed ? 0.75 : 1,
          },
        ]}
      >
        <View style={styles.formatThumbSlot}>
          <View
            style={{
              width: w,
              height: h,
              borderRadius: 3,
              backgroundColor: active
                ? colours.primary
                : mixColour(colours.text, 30),
            }}
          />
        </View>
        <Text
          style={[
            styles.formatLabel,
            { color: active ? colours.primary : colours.text },
          ]}
          numberOfLines={1}
        >
          {preset.label}
        </Text>
        <Text style={[styles.formatShape, { color: colours.textSecondary }]}>
          {SHAPE_LABEL[preset.aspectRatio]}
        </Text>
      </Pressable>
    );
  };

  return (
    <>
      <PanelSection title="Format">
        {FORMAT_GROUPS.map((group, index) => (
          <View key={group.label}>
            {index === 0 ? null : <FieldLabel>{group.label}</FieldLabel>}
            <View style={styles.formatRow}>
              {SOCIAL_MEDIA_PRESETS.filter((p) => group.ids.includes(p.id)).map(
                renderFormat,
              )}
            </View>
          </View>
        ))}
      </PanelSection>

      <PanelSection title="Background">
        <View style={styles.swatchGrid}>
          {ALL_BACKGROUND_PRESETS.map((preset) => {
            const active = backgroundPresetId === preset.id;
            return (
              <Pressable
                key={preset.id}
                onPress={() => selectPreset(preset)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${preset.label} background`}
                style={({ pressed }) => [
                  styles.swatchItem,
                  { opacity: pressed ? 0.75 : 1 },
                ]}
              >
                <View
                  style={[
                    styles.swatchRing,
                    { borderColor: active ? colours.primary : "transparent" },
                  ]}
                >
                  {preset.image != null ? (
                    <Image
                      source={
                        typeof preset.image === "string"
                          ? { uri: preset.image }
                          : (preset.image as number | { uri: string })
                      }
                      style={styles.swatch}
                      resizeMode="cover"
                    />
                  ) : (
                    <LinearGradient
                      colors={preset.colors as [string, string, ...string[]]}
                      start={{ x: 0, y: 0 }}
                      end={gradientEnd(preset.direction)}
                      style={styles.swatch}
                    />
                  )}
                </View>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.swatchLabel,
                    {
                      color: active ? colours.primary : colours.textSecondary,
                      fontWeight: active ? "700" : "400",
                    },
                  ]}
                >
                  {preset.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <FieldLabel>Custom gradient</FieldLabel>
        <View style={styles.stopsRow}>
          {stops.map((stop, index) => (
            <View key={index}>
              <Pressable
                onPress={() => setStopIndex(index)}
                accessibilityRole="button"
                accessibilityLabel={`Edit gradient colour ${index + 1}`}
                style={[
                  styles.stop,
                  { backgroundColor: stop, borderColor: hairline },
                ]}
              />
              {stops.length > 1 && (
                <Pressable
                  onPress={() =>
                    setCustomGradient(stops.filter((_, i) => i !== index))
                  }
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove gradient colour ${index + 1}`}
                  style={[
                    styles.stopRemove,
                    { backgroundColor: colours.text },
                  ]}
                >
                  <Ionicons
                    name="close"
                    size={11}
                    color={getOnColour(colours.text)}
                  />
                </Pressable>
              )}
            </View>
          ))}
          {stops.length < MAX_STOPS && (
            <Pressable
              onPress={() =>
                setCustomGradient([...stops, stops[stops.length - 1]])
              }
              accessibilityRole="button"
              accessibilityLabel="Add gradient colour"
              style={[styles.stop, styles.stopAdd, { borderColor: colours.border }]}
            >
              <Ionicons name="add" size={18} color={colours.textSecondary} />
            </Pressable>
          )}
          <View style={styles.flexSpacer} />
          <Button
            label="Randomise"
            icon="shuffle-outline"
            variant="ghost"
            size="sm"
            onPress={randomiseStops}
          />
        </View>
        <View style={styles.chipRow}>
          {DIRECTIONS.map((d) => (
            <Chip
              key={d.id}
              label={d.label}
              selected={!isImage && gradientDirection === d.id}
              onPress={() => {
                setGradientDirection(d.id);
                setCustomGradient(stops);
              }}
              accessibilityRole="tab"
            />
          ))}
        </View>

        <FieldLabel>Your own image</FieldLabel>
        {isDeviceImage ? (
          <View style={styles.imageRow}>
            <Image
              source={{ uri: backgroundImage! }}
              style={[styles.imageThumb, { backgroundColor: colours.border }]}
            />
            <Button
              label="Replace"
              icon="image-outline"
              size="sm"
              onPress={pickImage}
            />
            <Button
              label="Remove"
              icon="close"
              variant="destructive"
              size="sm"
              onPress={removeImage}
            />
          </View>
        ) : (
          <Button
            label="Choose image"
            icon="image-outline"
            onPress={pickImage}
            style={styles.pickButton}
          />
        )}
        {isDeviceImage && (
          <Text style={[styles.note, { color: colours.textSecondary }]}>
            Your own image is not stored in templates.
          </Text>
        )}

        {isImage && (
          <>
            <FieldLabel>Image fit</FieldLabel>
            <View style={styles.chipRow}>
              {FITS.map((fit) => (
                <Chip
                  key={fit.id}
                  label={fit.label}
                  selected={backgroundImageFit === fit.id}
                  onPress={() => setBackgroundImageFit(fit.id)}
                  accessibilityRole="tab"
                />
              ))}
            </View>
          </>
        )}
      </PanelSection>

      <ColorPickerModal
        visible={stopIndex !== null}
        currentColor={stopIndex !== null ? (stops[stopIndex] ?? "#888888") : "#888888"}
        onColorSelect={(colour) => {
          if (stopIndex !== null) {
            setCustomGradient(stops.map((s, i) => (i === stopIndex ? colour : s)));
          }
          setStopIndex(null);
        }}
        onClose={() => setStopIndex(null)}
        title="Gradient colour"
      />
    </>
  );
};

const styles = StyleSheet.create({
  formatRow: { flexDirection: "row", gap: SPACING.sm },
  formatCard: {
    flex: 1,
    alignItems: "center",
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.xs,
    borderRadius: CONTROL_RADIUS,
    borderWidth: 1.5,
  },
  formatThumbSlot: {
    height: THUMB_MAX + 4,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: SPACING.xs,
  },
  formatLabel: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    fontWeight: "600",
    textAlign: "center",
  },
  formatShape: { fontSize: 10, marginTop: 1 },
  swatchGrid: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  swatchItem: { width: 58, alignItems: "center" },
  swatchRing: { padding: 2, borderRadius: 12, borderWidth: 2 },
  swatch: { width: 48, height: 48, borderRadius: 8 },
  swatchLabel: { fontSize: 10, marginTop: 2 },
  stopsRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: SPACING.md,
  },
  stop: { width: 36, height: 36, borderRadius: 18, borderWidth: 1 },
  stopAdd: {
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
  },
  stopRemove: {
    position: "absolute",
    top: -5,
    right: -5,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  flexSpacer: { flex: 1 },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: SPACING.xs,
    marginTop: SPACING.md,
  },
  imageRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  imageThumb: { width: 48, height: 48, borderRadius: 8 },
  pickButton: { alignSelf: "flex-start" },
  note: { fontSize: TYPOGRAPHY.caption.fontSize, marginTop: SPACING.xs },
});

export default CanvasPanel;
