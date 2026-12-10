import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  useWindowDimensions,
  Image,
  Alert,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import Button from "../../components/Button";
import Chip from "../../components/Chip";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { useSocialTile } from "../context/SocialTileContext";
import {
  SOCIAL_MEDIA_PRESETS,
  SocialMediaPreset,
} from "../constants/socialMediaPresets";
import BackgroundOnlyPreview from "../components/BackgroundOnlyPreview";
import { useStepPreviewGeometry } from "../hooks/useStepPreviewGeometry";
import { ColorPickerModal } from "../ui";
import { SPACING, TYPOGRAPHY, BORDER_RADIUS } from "../DesignSystem";
import {
  BackgroundPreset,
  ALL_BACKGROUND_PRESETS,
  resolvePresetImageUri,
} from "../constants/sharedPresets";

// ── Format groups ──────────────────────────────────────────────────────────────
const MULTI_GROUPS: { label: string; ids: string[] }[] = [
  {
    label: "General",
    ids: ["custom-square", "custom-portrait", "custom-landscape"],
  },
  {
    label: "Instagram",
    ids: ["instagram-square", "instagram-portrait", "instagram-story"],
  },
];

const SINGLE_GROUPS: { label: string; ids: string[] }[] = [
  { label: "X / Twitter", ids: ["twitter-post"] },
  { label: "Facebook", ids: ["facebook-post"] },
  { label: "Pinterest", ids: ["pinterest-pin"] },
];

const BACKGROUND_PRESETS = ALL_BACKGROUND_PRESETS;

const ASPECT_MAP: Record<string, number> = {
  portrait: 3 / 4,
  square: 1,
  landscape: 4 / 3,
};

// ── Gradient direction helper ──────────────────────────────────────────────────
const gradientProps = (
  direction: BackgroundPreset["direction"],
): { start: { x: number; y: number }; end: { x: number; y: number } } => {
  switch (direction) {
    case "horizontal":
      return { start: { x: 0, y: 0.5 }, end: { x: 1, y: 0.5 } };
    case "vertical":
      return { start: { x: 0.5, y: 0 }, end: { x: 0.5, y: 1 } };
    case "radial":
      return { start: { x: 0.5, y: 0.5 }, end: { x: 1, y: 1 } };
    case "diagonal":
    default:
      return { start: { x: 0, y: 0 }, end: { x: 1, y: 1 } };
  }
};

// ── Component ──────────────────────────────────────────────────────────────────

const Step1Setup: React.FC = () => {
  const { colours } = useTheme();
  const s = styles(colours);
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const isLandscape = screenWidth > screenHeight;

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

  // ── Local state ────────────────────────────────────────────────────────────
  const [gradPickerIndex, setGradPickerIndex] = React.useState<number | null>(
    null,
  );

  // ── Preview geometry ───────────────────────────────────────────────────────
  const aspectRatioValue =
    selectedPreset.displayWidth / selectedPreset.displayHeight;
  const { isWide, previewWidth, previewHeight, previewColWidth } =
    useStepPreviewGeometry(aspectRatioValue, isLandscape);

  // Keep the preview panel height stable as the user switches aspect ratios
  const narrowestRatio = Math.min(
    ...SOCIAL_MEDIA_PRESETS.map((p) => p.displayWidth / p.displayHeight),
  );
  const { previewHeight: maxPreviewHeight } = useStepPreviewGeometry(
    narrowestRatio,
    isLandscape,
  );

  // ── Background handlers ────────────────────────────────────────────────────

  const handleSelectBg = (preset: BackgroundPreset) => {
    if (preset.image != null) {
      const uri = resolvePresetImageUri(preset.image);
      if (!uri) return;
      setBackgroundImage(uri);
      setBackgroundType("image");
      setBackgroundPresetId(preset.id);
    } else {
      setBackgroundColors(preset.colors);
      setBackgroundType("gradient");
      setGradientDirection(preset.direction);
      setBackgroundPresetId(preset.id);
    }
  };

  const handlePickImage = async () => {
    const { granted } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!granted) {
      Alert.alert(
        "Permission required",
        "Please allow access to your photos to pick a background image.",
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

  const handleRemoveImage = () => {
    setBackgroundImage(null);
    setBackgroundType("gradient");
    setBackgroundPresetId(null);
  };

  const handleGradStopChange = (index: number, color: string) => {
    const next = [...backgroundColors];
    next[index] = color;
    setBackgroundColors(next);
    setBackgroundType("gradient");
    setBackgroundPresetId(null);
  };

  const handleAddStop = () => {
    if (backgroundColors.length < 5) {
      const lastColor =
        backgroundColors[backgroundColors.length - 1] ?? "#888888";
      setBackgroundColors([...backgroundColors, lastColor]);
      setBackgroundType("gradient");
      setBackgroundPresetId(null);
    }
  };

  const handleRemoveStop = (index: number) => {
    if (backgroundColors.length > 1) {
      setBackgroundColors(backgroundColors.filter((_, i) => i !== index));
      setBackgroundType("gradient");
      setBackgroundPresetId(null);
    }
  };

  const handleRandomiseGradient = () => {
    const randomHex = () =>
      "#" +
      Math.floor(Math.random() * 0xffffff)
        .toString(16)
        .padStart(6, "0");
    setBackgroundColors(backgroundColors.map(() => randomHex()));
    setBackgroundType("gradient");
    setBackgroundPresetId(null);
  };

  // ── Sub-sections ───────────────────────────────────────────────────────────

  const formatSection = (
    <View style={s.section}>
      <Text style={s.sectionTitle}>Format</Text>

      {/* General */}
      {MULTI_GROUPS.slice(0, 1).map((group) => {
        const presets = SOCIAL_MEDIA_PRESETS.filter((p) =>
          group.ids.includes(p.id),
        );
        return (
          <View key={group.label} style={s.group}>
            <Text style={s.groupLabel}>{group.label}</Text>
            <View style={s.presetRow}>{presets.map(renderFormatPreset)}</View>
          </View>
        );
      })}

      {/* X / Twitter · Facebook · Pinterest */}
      <View style={s.singlesRow}>
        {SINGLE_GROUPS.map((group) => {
          const presets = SOCIAL_MEDIA_PRESETS.filter((p) =>
            group.ids.includes(p.id),
          );
          return (
            <View key={group.label} style={s.singleGroup}>
              <Text style={s.groupLabel}>{group.label}</Text>
              <View style={s.presetRow}>{presets.map(renderFormatPreset)}</View>
            </View>
          );
        })}
      </View>

      {/* Instagram */}
      {MULTI_GROUPS.slice(1).map((group) => {
        const presets = SOCIAL_MEDIA_PRESETS.filter((p) =>
          group.ids.includes(p.id),
        );
        return (
          <View key={group.label} style={s.group}>
            <Text style={s.groupLabel}>{group.label}</Text>
            <View style={s.presetRow}>{presets.map(renderFormatPreset)}</View>
          </View>
        );
      })}
    </View>
  );

  const backgroundSection = (
    <View style={s.section}>
      <Text style={s.sectionTitle}>Background</Text>

      {/* Preset grid */}
      <Text style={s.subLabel}>Presets</Text>
      <View style={s.bgGrid}>
        {BACKGROUND_PRESETS.map((preset) => {
          const active = backgroundPresetId === preset.id;
          return (
            <TouchableOpacity
              key={preset.id}
              style={[s.bgPresetCard, active && s.bgPresetCardActive]}
              onPress={() => handleSelectBg(preset)}
              activeOpacity={0.8}
            >
              {preset.image != null ? (
                <Image
                  source={
                    typeof preset.image === "string"
                      ? { uri: preset.image }
                      : (preset.image as number | { uri: string })
                  }
                  style={s.swatch}
                  resizeMode="cover"
                />
              ) : (
                <LinearGradient
                  colors={preset.colors as [string, string, ...string[]]}
                  {...gradientProps(preset.direction)}
                  style={s.swatch}
                />
              )}
              <Text style={s.bgPresetLabel} numberOfLines={1}>
                {preset.label}
              </Text>
              {active && (
                <View style={s.checkBadge}>
                  <Ionicons
                    name="checkmark-circle"
                    size={16}
                    color={colours.primary}
                  />
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Custom gradient */}
      <Text style={s.subLabel}>Custom Gradient</Text>
      <View style={s.gradStopsRow}>
        {backgroundColors.map((color, i) => (
          <View key={i} style={s.gradStopWrapper}>
            <TouchableOpacity
              style={[s.gradStop, { backgroundColor: color }]}
              onPress={() => {
                setBackgroundType("gradient");
                setGradPickerIndex(i);
              }}
            >
              <Ionicons name="color-palette-outline" size={14} color="#fff" />
            </TouchableOpacity>
            {backgroundColors.length > 1 && (
              <TouchableOpacity
                style={s.stopRemoveBadge}
                onPress={() => handleRemoveStop(i)}
                hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
              >
                <Ionicons
                  name="close-circle"
                  size={17}
                  color={colours.primary}
                />
              </TouchableOpacity>
            )}
          </View>
        ))}
        {backgroundColors.length < 5 && (
          <Button
            label="Add stop"
            icon="add-circle-outline"
            variant="ghost"
            size="sm"
            style={s.gradStopAction}
            onPress={handleAddStop}
          />
        )}
        <Button
          label="Randomise"
          icon="shuffle-outline"
          variant="ghost"
          size="sm"
          style={s.gradStopAction}
          onPress={handleRandomiseGradient}
        />
      </View>
      <Text style={s.gradDirLabel}>Direction</Text>
      <View style={s.dirRow}>
        {(
          [
            { id: "diagonal" as const, label: "Diagonal" },
            { id: "horizontal" as const, label: "Horizontal" },
            { id: "vertical" as const, label: "Vertical" },
            { id: "radial" as const, label: "Radial" },
          ] as const
        ).map((d) => (
          <Chip
            key={d.id}
            label={d.label}
            selected={gradientDirection === d.id}
            tone="primary"
            size="sm"
            onPress={() => {
              setGradientDirection(d.id);
              setBackgroundType("gradient");
              setBackgroundPresetId(null);
            }}
            accessibilityRole="tab"
          />
        ))}
      </View>

      {/* Device image */}
      <Text style={[s.subLabel, { marginTop: SPACING.md }]}>From Device</Text>
      {backgroundType === "image" && backgroundImage ? (
        <>
          <View style={s.imageRow}>
            <Image source={{ uri: backgroundImage }} style={s.imageThumbnail} />
            <View style={s.imageInfo}>
              <Text style={s.imageInfoText} numberOfLines={1}>
                Custom image
              </Text>
              <Button
                label="Remove"
                icon="close-circle-outline"
                variant="destructive"
                size="sm"
                style={s.removeBtn}
                onPress={handleRemoveImage}
              />
            </View>
          </View>

          {/* Image fit toggle — only shown when an image is active */}
          <Text style={s.gradDirLabel}>Image fit</Text>
          <View style={s.dirRow}>
            {(
              [
                { id: "cover" as const, label: "Fill (crop)" },
                { id: "contain" as const, label: "Fit" },
                { id: "stretch" as const, label: "Stretch" },
              ] as const
            ).map((opt) => (
              <Chip
                key={opt.id}
                label={opt.label}
                selected={backgroundImageFit === opt.id}
                tone="primary"
                size="sm"
                onPress={() => setBackgroundImageFit(opt.id)}
                accessibilityRole="tab"
              />
            ))}
          </View>
        </>
      ) : (
        <Button
          label="Pick image…"
          icon="image-outline"
          variant="neutral"
          size="md"
          fullWidth
          style={s.pickImageBtn}
          onPress={handlePickImage}
        />
      )}
    </View>
  );

  // ── Live preview ───────────────────────────────────────────────────────────
  const bgPreview = (
    <View
      style={{
        width: previewWidth,
        height: maxPreviewHeight,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <BackgroundOnlyPreview
        width={previewWidth}
        height={previewHeight}
        backgroundColors={backgroundColors}
        backgroundType={backgroundType}
        gradientDirection={gradientDirection}
        backgroundImage={backgroundImage}
      />
    </View>
  );

  // ── Colour picker modal ────────────────────────────────────────────────────
  const gradPickerModal = (
    <ColorPickerModal
      visible={gradPickerIndex !== null}
      currentColor={
        gradPickerIndex !== null
          ? (backgroundColors[gradPickerIndex] ?? "#888888")
          : "#888888"
      }
      onColorSelect={(c) => {
        if (gradPickerIndex !== null) {
          handleGradStopChange(gradPickerIndex, c);
        }
        setGradPickerIndex(null);
      }}
      onClose={() => setGradPickerIndex(null)}
      title={
        gradPickerIndex !== null
          ? `Gradient Stop ${gradPickerIndex + 1}`
          : "Gradient Colour"
      }
    />
  );

  // ── Layout ─────────────────────────────────────────────────────────────────
  if (isWide) {
    return (
      <View style={s.root}>
        <View style={s.rowLayout}>
          <View style={[s.previewColumn, { width: previewColWidth }]}>
            {bgPreview}
          </View>
          <ScrollView
            style={s.panelColumn}
            contentContainerStyle={s.panelContent}
          >
            {formatSection}
            {backgroundSection}
          </ScrollView>
        </View>
        {gradPickerModal}
      </View>
    );
  }

  return (
    <>
      <View style={s.root}>
        <View style={s.previewPanel}>{bgPreview}</View>
        <ScrollView
          style={s.panelScroll}
          contentContainerStyle={s.scrollContent}
        >
          {formatSection}
          {backgroundSection}
          <View style={s.bottomPad} />
        </ScrollView>
      </View>
      {gradPickerModal}
    </>
  );
};

// ── Format preset card ─────────────────────────────────────────────────────────

function renderFormatPreset(preset: SocialMediaPreset) {
  // This is a render function used inside the component — needs context access
  // so it's kept as a closure via a hook-based sub-component approach below.
  return <FormatPresetCard key={preset.id} preset={preset} />;
}

interface FormatPresetCardProps {
  preset: SocialMediaPreset;
}

const FormatPresetCard: React.FC<FormatPresetCardProps> = ({ preset }) => {
  const { colours } = useTheme();
  const s = styles(colours);
  const { selectedPreset, setSelectedPreset } = useSocialTile();
  const isActive = selectedPreset.id === preset.id;

  return (
    <TouchableOpacity
      style={[s.formatCard, isActive && s.formatCardActive]}
      onPress={() => setSelectedPreset(preset)}
      activeOpacity={0.75}
    >
      <View style={s.thumbOuter}>
        <AspectThumb
          displayWidth={preset.displayWidth}
          displayHeight={preset.displayHeight}
          active={isActive}
          colours={colours}
        />
      </View>
      <Text
        style={[s.formatLabel, isActive && s.formatLabelActive]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {preset.label}
      </Text>
      <Text style={s.formatDesc} numberOfLines={1}>
        {preset.description}
      </Text>
      {isActive && (
        <View style={s.checkBadge}>
          <Ionicons name="checkmark-circle" size={14} color={colours.primary} />
        </View>
      )}
    </TouchableOpacity>
  );
};

// ── Aspect ratio thumb ─────────────────────────────────────────────────────────

interface AspectThumbProps {
  displayWidth: number;
  displayHeight: number;
  active: boolean;
  colours: typeof lightColours;
}

const THUMB_MAX = 34;

const AspectThumb: React.FC<AspectThumbProps> = ({
  displayWidth,
  displayHeight,
  active,
  colours,
}) => {
  const scale = THUMB_MAX / Math.max(displayWidth, displayHeight);
  const w = Math.round(displayWidth * scale);
  const h = Math.round(displayHeight * scale);
  return (
    <View
      style={{
        width: w,
        height: h,
        borderRadius: 3,
        backgroundColor: active ? colours.primary : colours.border,
        opacity: active ? 1 : 0.5,
      }}
    />
  );
};

// ── Styles ─────────────────────────────────────────────────────────────────────

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colours.background },
    // Wide layout
    rowLayout: { flex: 1, flexDirection: "row" },
    previewColumn: {
      alignItems: "center",
      justifyContent: "center",
      borderRightWidth: 1,
      borderRightColor: colours.border,
    },
    panelColumn: { flex: 1 },
    panelContent: { padding: SPACING.lg, paddingBottom: SPACING.xxl },
    // Narrow layout
    previewPanel: {
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: SPACING.md,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      backgroundColor: colours.background,
    },
    panelScroll: { flex: 1 },
    scrollContent: { padding: SPACING.lg, paddingBottom: SPACING.xxl },
    // Sections
    section: { marginBottom: SPACING.xl },
    sectionTitle: {
      fontSize: TYPOGRAPHY.subsectionTitle.fontSize,
      fontWeight: TYPOGRAPHY.subsectionTitle.fontWeight,
      color: colours.text,
      marginBottom: SPACING.md,
    },
    subLabel: {
      fontSize: TYPOGRAPHY.caption.fontSize,
      fontWeight: TYPOGRAPHY.subsectionTitle.fontWeight,
      color: colours.text,
      marginBottom: SPACING.sm,
      textTransform: "uppercase",
      letterSpacing: 0.5,
    },
    // Format cards
    group: { marginBottom: SPACING.sm },
    groupLabel: {
      fontSize: TYPOGRAPHY.caption.fontSize,
      fontWeight: TYPOGRAPHY.subsectionTitle.fontWeight,
      color: colours.text,
      marginBottom: SPACING.xs,
      textTransform: "uppercase",
      letterSpacing: 0.5,
    },
    presetRow: { flexDirection: "row", gap: SPACING.sm },
    singlesRow: { flexDirection: "row", gap: SPACING.sm },
    singleGroup: { flex: 1 },
    formatCard: {
      flex: 1,
      alignItems: "center",
      paddingVertical: SPACING.sm,
      paddingHorizontal: SPACING.xs,
      borderRadius: BORDER_RADIUS.medium,
      borderWidth: 1.5,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
      position: "relative",
    },
    formatCardActive: {
      borderColor: colours.primary,
      backgroundColor: colours.background,
    },
    thumbOuter: {
      height: 42,
      justifyContent: "center",
      alignItems: "center",
      marginBottom: SPACING.xs,
    },
    formatLabel: {
      fontSize: TYPOGRAPHY.caption.fontSize,
      fontWeight: "600",
      color: colours.text,
      textAlign: "center",
    },
    formatLabelActive: { color: colours.primary },
    formatDesc: {
      fontSize: 10,
      color: colours.idleText ?? colours.text,
      textAlign: "center",
      marginTop: 1,
    },
    // Background presets
    bgGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: SPACING.sm,
      marginBottom: SPACING.md,
    },
    bgPresetCard: {
      width: 80,
      alignItems: "center",
      padding: SPACING.xs,
      borderRadius: BORDER_RADIUS.medium,
      borderWidth: 2,
      borderColor: "transparent",
      position: "relative",
    },
    bgPresetCardActive: {
      borderColor: colours.primary,
      backgroundColor: colours.panelBackground,
    },
    swatch: {
      width: 64,
      height: 64,
      borderRadius: BORDER_RADIUS.medium,
      marginBottom: SPACING.xs,
    },
    bgPresetLabel: {
      fontSize: TYPOGRAPHY.caption.fontSize,
      color: colours.text,
      textAlign: "center",
    },
    checkBadge: {
      position: "absolute",
      top: 4,
      right: 4,
      backgroundColor: colours.background,
      borderRadius: 10,
    },
    // Custom gradient
    gradStopsRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.sm,
      marginBottom: SPACING.md,
    },
    gradStop: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 2,
      borderColor: colours.border,
    },
    gradStopWrapper: { position: "relative" as const },
    stopRemoveBadge: {
      position: "absolute" as const,
      top: -5,
      right: -5,
      backgroundColor: colours.background,
      borderRadius: 9,
    },
    gradStopAction: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingVertical: SPACING.xs,
      paddingHorizontal: SPACING.sm,
      borderRadius: BORDER_RADIUS.medium,
      borderWidth: 1,
      borderColor: colours.primary,
    },
    gradDirLabel: {
      fontSize: TYPOGRAPHY.caption.fontSize,
      color: colours.idleText ?? colours.text,
      marginBottom: SPACING.xs,
    },
    dirRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: SPACING.xs,
      marginBottom: SPACING.md,
    },
    // Device image
    pickImageBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.sm,
      paddingVertical: SPACING.sm,
      paddingHorizontal: SPACING.md,
      borderRadius: BORDER_RADIUS.medium,
      borderWidth: 1,
      borderColor: colours.primary,
      alignSelf: "flex-start",
    },
    imageRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.md,
      marginBottom: SPACING.md,
    },
    imageThumbnail: {
      width: 72,
      height: 72,
      borderRadius: BORDER_RADIUS.medium,
      backgroundColor: colours.border,
    },
    imageInfo: { flex: 1, gap: SPACING.xs },
    imageInfoText: {
      fontSize: TYPOGRAPHY.bodySmall.fontSize,
      color: colours.text,
    },
    removeBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      alignSelf: "flex-start",
    },
    bottomPad: { height: SPACING.xxl },
  });

export default Step1Setup;
