import React from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  TouchableOpacity,
  Image,
  Alert,
} from "react-native";
import Slider from "@react-native-community/slider";
import { Ionicons } from "@expo/vector-icons";
import Chip from "../../components/Chip";
import Button, { IconButton } from "../../components/Button";
import * as ImagePicker from "expo-image-picker";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { useSocialTile } from "../context/SocialTileContext";
import DraggableTextPreview from "../components/DraggableTextPreview";
import { useStepPreviewGeometry } from "../hooks/useStepPreviewGeometry";
import { TextTileSlot, IconSlot } from "../utils/textTileUtils";
import { BUILTIN_ICONS, BUILTIN_ICON_ASSET_MAP } from "../utils/iconAssets";
import { ColorPickerModal } from "../ui";
import { SPACING, TYPOGRAPHY, BORDER_RADIUS } from "../DesignSystem";

const ASPECT_MAP: Record<string, number> = {
  portrait: 3 / 4,
  square: 1,
  landscape: 4 / 3,
};

const TITLE_SIZE_PRESETS = [
  { label: "S", value: 44 },
  { label: "M", value: 56 },
  { label: "L", value: 72 },
  { label: "XL", value: 96 },
] as const;

const SUBTITLE_SIZE_PRESETS = [
  { label: "S", value: 28 },
  { label: "M", value: 36 },
  { label: "L", value: 48 },
] as const;

const POSITION_OPTIONS: Array<{
  label: string;
  value: TextTileSlot["position"];
}> = [
  { label: "Top", value: "top" },
  { label: "Centre", value: "center" },
  { label: "Bottom", value: "bottom" },
];

const COLOUR_SWATCHES = [
  "#ffffff",
  "#000000",
  "#222222",
  "#f5f5f5",
  "#e74c3c",
  "#e67e22",
  "#f1c40f",
  "#2ecc71",
  "#3498db",
  "#9b59b6",
  "#1abc9c",
  "#34495e",
];

const BG_COLOUR_SWATCHES = [
  "#000000",
  "#ffffff",
  "#222222",
  "#f5f5f5",
  "#e74c3c",
  "#f1c40f",
  "#3498db",
  "#9b59b6",
];

// ── Constants (icon) ─────────────────────────────────────────────────────────

const ICON_SIZE_PRESETS = [
  { label: "S", value: 80 },
  { label: "M", value: 150 },
  { label: "L", value: 260 },
] as const;

const ICON_POSITION_OPTIONS: Array<{ label: string; x: number; y: number }> = [
  { label: "Top-left", x: 0.15, y: 0.15 },
  { label: "Centre", x: 0.5, y: 0.5 },
  { label: "Bottom-right", x: 0.85, y: 0.85 },
];

const DEFAULT_ICON_X = 0.85;
const DEFAULT_ICON_Y = 0.85;

// ── CompactSlotRow ────────────────────────────────────────────────────────────

interface CompactSlotRowProps {
  label: string;
  slot: TextTileSlot;
  isActive: boolean;
  onToggleActive: () => void;
  onChange: (slot: TextTileSlot) => void;
  colours: typeof lightColours;
}

const CompactSlotRow: React.FC<CompactSlotRowProps> = ({
  label,
  slot,
  isActive,
  onToggleActive,
  onChange,
  colours,
}) => {
  const s = compactStyles(colours);
  return (
    <TouchableOpacity
      style={s.row}
      onPress={onToggleActive}
      activeOpacity={0.7}
    >
      <Switch
        value={slot.enabled}
        onValueChange={(v) => onChange({ ...slot, enabled: v })}
        thumbColor={colours.primary}
        trackColor={{ true: colours.primary + "55", false: colours.border }}
      />
      <TextInput
        style={[s.rowInput, !slot.enabled && s.rowInputDisabled]}
        value={slot.text}
        onChangeText={(v) => onChange({ ...slot, text: v })}
        placeholder={`${label} text\u2026`}
        placeholderTextColor={colours.idleText ?? colours.text}
        maxLength={150}
        autoCorrect={false}
      />
      <View style={[s.colorDot, { backgroundColor: slot.color }]} />
      <Ionicons
        name={isActive ? "chevron-down" : "chevron-forward"}
        size={18}
        color={colours.idleText ?? colours.text}
      />
    </TouchableOpacity>
  );
};

// ── CompactIconRow ────────────────────────────────────────────────────────────

interface CompactIconRowProps {
  slot: IconSlot;
  isActive: boolean;
  onToggleActive: () => void;
  onChange: (slot: IconSlot) => void;
  colours: typeof lightColours;
}

const CompactIconRow: React.FC<CompactIconRowProps> = ({
  slot,
  isActive,
  onToggleActive,
  onChange,
  colours,
}) => {
  const s = compactStyles(colours);
  const thumbSource =
    slot.imageUri != null
      ? { uri: slot.imageUri }
      : BUILTIN_ICON_ASSET_MAP[slot.defaultIconKey ?? "icon1"];
  const thumbH = 32;
  const thumbW = Math.round(thumbH * (slot.aspectRatio ?? 1));

  return (
    <TouchableOpacity
      style={s.row}
      onPress={onToggleActive}
      activeOpacity={0.7}
    >
      <Switch
        value={slot.enabled}
        onValueChange={(v) => onChange({ ...slot, enabled: v })}
        thumbColor={colours.primary}
        trackColor={{ true: colours.primary + "55", false: colours.border }}
      />
      <View style={s.iconThumbWrap}>
        <Image
          source={thumbSource}
          style={{ width: thumbW, height: thumbH }}
          resizeMode="contain"
        />
      </View>
      <Text style={[s.rowLabel, { flex: 1 }]} numberOfLines={1}>
        Icon
      </Text>
      <Ionicons
        name={isActive ? "chevron-down" : "chevron-forward"}
        size={18}
        color={colours.idleText ?? colours.text}
      />
    </TouchableOpacity>
  );
};

// ── SlotDetailPanel ───────────────────────────────────────────────────────────

interface SlotDetailPanelProps {
  label: string;
  slot: TextTileSlot;
  onChange: (slot: TextTileSlot) => void;
  onClose: () => void;
  sizePresets: readonly { label: string; value: number }[];
  sizeMin: number;
  sizeMax: number;
  colours: typeof lightColours;
}

const SlotDetailPanel: React.FC<SlotDetailPanelProps> = ({
  label,
  slot,
  onChange,
  onClose,
  sizePresets,
  sizeMin,
  sizeMax,
  colours,
}) => {
  const s = slotStyles(colours);
  const [textColorPickerVisible, setTextColorPickerVisible] =
    React.useState(false);
  const [bgColorPickerVisible, setBgColorPickerVisible] = React.useState(false);
  const [bgExpanded, setBgExpanded] = React.useState(false);
  const hasCustomPosition =
    slot.customX !== undefined || slot.customY !== undefined;

  return (
    <View style={s.detailPanel}>
      {/* Header */}
      <View style={s.detailHeader}>
        <Text style={s.sectionTitle}>{label}</Text>
        <IconButton
          icon="close"
          accessibilityLabel={`Close ${label.toLowerCase()} settings`}
          variant="ghost"
          size="sm"
          onPress={onClose}
        />
      </View>

      {/* Size */}
      <Text style={s.label}>Size</Text>
      <View style={s.chipRow}>
        {sizePresets.map((p) => (
          <Chip
            key={p.value}
            label={p.label}
            selected={slot.fontSize === p.value}
            tone="primary"
            size="sm"
            onPress={() => onChange({ ...slot, fontSize: p.value })}
          />
        ))}
      </View>
      <View style={s.sliderRow}>
        <Slider
          style={s.slider}
          minimumValue={sizeMin}
          maximumValue={sizeMax}
          step={1}
          value={slot.fontSize}
          onValueChange={(v) => onChange({ ...slot, fontSize: Math.round(v) })}
          minimumTrackTintColor={colours.primary}
          maximumTrackTintColor={colours.border}
          thumbTintColor={colours.primary}
        />
        <Text style={s.sizeValue}>{slot.fontSize}pt</Text>
      </View>

      {/* Style */}
      <Text style={s.label}>Style</Text>
      <View style={s.chipRow}>
        <Chip
          label="Bold"
          selected={slot.fontWeight === "bold"}
          tone="primary"
          size="sm"
          textStyle={{ fontWeight: "bold" }}
          onPress={() =>
            onChange({
              ...slot,
              fontWeight: slot.fontWeight === "bold" ? "normal" : "bold",
            })
          }
        />
        <Chip
          label="Italic"
          selected={slot.fontWeight === "italic"}
          tone="primary"
          size="sm"
          textStyle={{ fontStyle: "italic" }}
          onPress={() =>
            onChange({
              ...slot,
              fontWeight: slot.fontWeight === "italic" ? "normal" : "italic",
            })
          }
        />
      </View>

      {/* Colour */}
      <Text style={s.label}>Colour</Text>
      <View style={s.swatchRow}>
        {COLOUR_SWATCHES.map((c) => (
          <TouchableOpacity
            key={c}
            style={[
              s.swatch,
              { backgroundColor: c },
              slot.color === c && s.swatchActive,
            ]}
            onPress={() => onChange({ ...slot, color: c })}
          />
        ))}
        <TouchableOpacity
          style={s.customIconSwatch}
          onPress={() => setTextColorPickerVisible(true)}
        >
          <View
            style={[
              s.swatch,
              { backgroundColor: slot.color },
              !COLOUR_SWATCHES.includes(slot.color) && s.swatchActive,
            ]}
          />
          <Ionicons
            name="color-palette-outline"
            size={11}
            color={colours.idleText ?? colours.text}
            style={{ marginTop: 1 }}
          />
        </TouchableOpacity>
      </View>
      <ColorPickerModal
        visible={textColorPickerVisible}
        currentColor={slot.color}
        onColorSelect={(c) => {
          onChange({ ...slot, color: c });
          setTextColorPickerVisible(false);
        }}
        onClose={() => setTextColorPickerVisible(false)}
        title="Text Colour"
      />

      {/* Position */}
      <View style={s.positionHeaderRow}>
        <Text style={[s.label, hasCustomPosition && { opacity: 0.55 }]}>
          {hasCustomPosition ? "Position (drag to override)" : "Position"}
        </Text>
        {hasCustomPosition && (
          <IconButton
            icon="refresh-outline"
            accessibilityLabel="Reset to preset position"
            variant="ghost"
            size="sm"
            onPress={() =>
              onChange({ ...slot, customX: undefined, customY: undefined })
            }
          />
        )}
      </View>
      <View style={[s.chipRow, hasCustomPosition && { opacity: 0.55 }]}>
        {POSITION_OPTIONS.map((p) => (
          <Chip
            key={p.value}
            label={p.label}
            selected={!hasCustomPosition && slot.position === p.value}
            tone="primary"
            size="sm"
            onPress={() =>
              onChange({
                ...slot,
                position: p.value,
                customX: undefined,
                customY: undefined,
              })
            }
          />
        ))}
      </View>

      {/* Background & more — collapsible */}
      <TouchableOpacity
        style={s.advancedToggleRow}
        onPress={() => setBgExpanded((e) => !e)}
        activeOpacity={0.7}
      >
        <Text style={s.advancedToggleLabel}>Background & more</Text>
        <Ionicons
          name={bgExpanded ? "chevron-up" : "chevron-down"}
          size={14}
          color={colours.idleText ?? colours.text}
        />
      </TouchableOpacity>

      {bgExpanded && (
        <>
          <View style={s.bgToggleRow}>
            <Text style={s.label}>Background</Text>
            <Switch
              value={slot.backgroundColor !== null}
              onValueChange={(v) =>
                onChange({ ...slot, backgroundColor: v ? "#000000" : null })
              }
              thumbColor={colours.primary}
              trackColor={{
                true: colours.primary + "55",
                false: colours.border,
              }}
            />
          </View>
          {slot.backgroundColor !== null && (
            <>
              <View style={[s.swatchRow, { marginTop: SPACING.xs }]}>
                {BG_COLOUR_SWATCHES.map((c) => (
                  <TouchableOpacity
                    key={c}
                    style={[
                      s.swatch,
                      { backgroundColor: c },
                      slot.backgroundColor === c && s.swatchActive,
                    ]}
                    onPress={() => onChange({ ...slot, backgroundColor: c })}
                  />
                ))}
                <TouchableOpacity
                  style={s.customIconSwatch}
                  onPress={() => setBgColorPickerVisible(true)}
                >
                  <View
                    style={[
                      s.swatch,
                      { backgroundColor: slot.backgroundColor ?? "#000" },
                      !BG_COLOUR_SWATCHES.includes(
                        slot.backgroundColor ?? "",
                      ) && s.swatchActive,
                    ]}
                  />
                  <Ionicons
                    name="color-palette-outline"
                    size={11}
                    color={colours.idleText ?? colours.text}
                    style={{ marginTop: 1 }}
                  />
                </TouchableOpacity>
              </View>
              <ColorPickerModal
                visible={bgColorPickerVisible}
                currentColor={slot.backgroundColor ?? "#000000"}
                onColorSelect={(c) => {
                  onChange({ ...slot, backgroundColor: c });
                  setBgColorPickerVisible(false);
                }}
                onClose={() => setBgColorPickerVisible(false)}
                title="Background Colour"
              />
              <Text style={[s.label, { marginTop: SPACING.sm }]}>Opacity</Text>
              <View style={s.chipRow}>
                {[0.2, 0.4, 0.6, 0.8, 1.0].map((op) => (
                  <Chip
                    key={op}
                    label={`${Math.round(op * 100)}%`}
                    selected={
                      Math.abs((slot.backgroundOpacity ?? 0.6) - op) < 0.01
                    }
                    tone="primary"
                    size="sm"
                    onPress={() => onChange({ ...slot, backgroundOpacity: op })}
                  />
                ))}
              </View>
            </>
          )}
        </>
      )}
    </View>
  );
};

// ── IconDetailPanel ───────────────────────────────────────────────────────────

interface IconDetailPanelProps {
  slot: IconSlot;
  onChange: (slot: IconSlot) => void;
  onClose: () => void;
  onPickImage: () => void;
  colours: typeof lightColours;
}

const IconDetailPanel: React.FC<IconDetailPanelProps> = ({
  slot,
  onChange,
  onClose,
  onPickImage,
  colours,
}) => {
  const s = slotStyles(colours);
  const [iconBgPickerVisible, setIconBgPickerVisible] = React.useState(false);
  const [bgExpanded, setBgExpanded] = React.useState(false);
  const hasCustomPosition =
    slot.customX !== DEFAULT_ICON_X || slot.customY !== DEFAULT_ICON_Y;

  return (
    <View style={s.detailPanel}>
      {/* Header */}
      <View style={s.detailHeader}>
        <Text style={s.sectionTitle}>Icon</Text>
        <IconButton
          icon="close"
          accessibilityLabel="Close icon settings"
          variant="ghost"
          size="sm"
          onPress={onClose}
        />
      </View>

      {/* Built-in icon selection */}
      <Text style={[s.fieldLabel, { marginTop: 0 }]}>Image</Text>
      <View style={[s.chipRow, { marginBottom: SPACING.sm }]}>
        {BUILTIN_ICONS.map((opt) => {
          const active =
            slot.imageUri === null &&
            (slot.defaultIconKey === opt.key ||
              (!slot.defaultIconKey && opt.key === "icon1"));
          const thumbBg = slot.backgroundColor
            ? slot.backgroundColor +
              Math.round((slot.backgroundOpacity ?? 0.6) * 255)
                .toString(16)
                .padStart(2, "0")
            : "transparent";
          const thumbW = Math.round(32 * opt.aspectRatio);
          return (
            <TouchableOpacity
              key={opt.key}
              style={[s.iconBuiltinChip, active && s.iconBuiltinChipActive]}
              onPress={() =>
                onChange({
                  ...slot,
                  imageUri: null,
                  defaultIconKey: opt.key,
                  aspectRatio: opt.aspectRatio,
                })
              }
            >
              <View
                style={[
                  s.iconBuiltinThumb,
                  { backgroundColor: thumbBg, width: thumbW },
                ]}
              >
                <Image
                  source={BUILTIN_ICON_ASSET_MAP[opt.key]}
                  style={{ width: thumbW, height: 32 }}
                  resizeMode="contain"
                />
              </View>
              <Text style={[s.chipLabel, active && s.chipLabelActive]}>
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Custom image row */}
      <View style={s.iconImageRow}>
        {slot.imageUri != null ? (
          <>
            <View
              style={[
                s.iconThumbnail,
                {
                  width: Math.min(Math.round(56 * slot.aspectRatio), 100),
                  backgroundColor: slot.backgroundColor
                    ? slot.backgroundColor +
                      Math.round((slot.backgroundOpacity ?? 0.6) * 255)
                        .toString(16)
                        .padStart(2, "0")
                    : "transparent",
                },
              ]}
            >
              <Image
                source={{ uri: slot.imageUri }}
                style={{ width: "100%", height: "100%", borderRadius: 8 }}
                resizeMode="contain"
              />
            </View>
            <View style={s.iconImageButtons}>
              <Button
                label="Change…"
                icon="image-outline"
                variant="secondary"
                size="sm"
                onPress={onPickImage}
              />
              <Button
                label="Reset to default"
                icon="refresh-outline"
                variant="neutral"
                size="sm"
                onPress={() =>
                  onChange({
                    ...slot,
                    imageUri: null,
                    defaultIconKey: "icon1",
                    aspectRatio: BUILTIN_ICONS[0].aspectRatio,
                  })
                }
              />
            </View>
          </>
        ) : (
          <Button
            label="Custom image…"
            icon="image-outline"
            variant="secondary"
            size="sm"
            onPress={onPickImage}
          />
        )}
      </View>

      {/* Size */}
      <Text style={s.fieldLabel}>Size</Text>
      <View style={s.chipRow}>
        {ICON_SIZE_PRESETS.map((p) => (
          <Chip
            key={p.label}
            label={p.label}
            selected={slot.size === p.value}
            tone="primary"
            size="sm"
            onPress={() => onChange({ ...slot, size: p.value })}
          />
        ))}
      </View>
      <View style={s.sliderRow}>
        <Slider
          style={{ flex: 1 }}
          minimumValue={60}
          maximumValue={400}
          step={10}
          value={slot.size}
          onValueChange={(v) => onChange({ ...slot, size: Math.round(v) })}
          minimumTrackTintColor={colours.primary}
          maximumTrackTintColor={colours.border}
          thumbTintColor={colours.primary}
        />
        <Text style={s.sliderValue}>{slot.size}px</Text>
      </View>

      {/* Position presets */}
      <View style={s.positionHeaderRow}>
        <Text
          style={[
            s.fieldLabel,
            { marginBottom: 0, opacity: hasCustomPosition ? 0.55 : 1 },
          ]}
        >
          Position
        </Text>
        {hasCustomPosition && (
          <IconButton
            icon="refresh-outline"
            accessibilityLabel="Reset icon position"
            variant="ghost"
            size="sm"
            onPress={() =>
              onChange({
                ...slot,
                customX: DEFAULT_ICON_X,
                customY: DEFAULT_ICON_Y,
              })
            }
          />
        )}
      </View>
      <View style={[s.chipRow, { opacity: hasCustomPosition ? 0.55 : 1 }]}>
        {ICON_POSITION_OPTIONS.map((p) => {
          const active =
            Math.abs(slot.customX - p.x) < 0.01 &&
            Math.abs(slot.customY - p.y) < 0.01;
          return (
            <Chip
              key={p.label}
              label={p.label}
              selected={active}
              tone="primary"
              size="sm"
              onPress={() => onChange({ ...slot, customX: p.x, customY: p.y })}
            />
          );
        })}
      </View>

      {/* Background — collapsible */}
      <TouchableOpacity
        style={s.advancedToggleRow}
        onPress={() => setBgExpanded((e) => !e)}
        activeOpacity={0.7}
      >
        <Text style={s.advancedToggleLabel}>Background</Text>
        <Ionicons
          name={bgExpanded ? "chevron-up" : "chevron-down"}
          size={14}
          color={colours.idleText ?? colours.text}
        />
      </TouchableOpacity>

      {bgExpanded && (
        <>
          <View style={s.bgToggleRow}>
            <Text style={s.fieldLabel}>Background colour</Text>
            <Switch
              value={slot.backgroundColor !== null}
              onValueChange={(v) =>
                onChange({ ...slot, backgroundColor: v ? "#ffffff" : null })
              }
              thumbColor={colours.primary}
              trackColor={{
                true: colours.primary + "55",
                false: colours.border,
              }}
            />
          </View>
          {slot.backgroundColor !== null && (
            <>
              <View style={[s.swatchRow, { marginTop: SPACING.xs }]}>
                {BG_COLOUR_SWATCHES.map((c) => (
                  <TouchableOpacity
                    key={c}
                    style={[
                      s.swatch,
                      { backgroundColor: c },
                      slot.backgroundColor === c && s.swatchActive,
                    ]}
                    onPress={() => onChange({ ...slot, backgroundColor: c })}
                  />
                ))}
                <TouchableOpacity
                  style={s.customIconSwatch}
                  onPress={() => setIconBgPickerVisible(true)}
                >
                  <View
                    style={[
                      s.swatch,
                      { backgroundColor: slot.backgroundColor ?? "#000" },
                      !BG_COLOUR_SWATCHES.includes(
                        slot.backgroundColor ?? "",
                      ) && s.swatchActive,
                    ]}
                  />
                  <Ionicons
                    name="color-palette-outline"
                    size={11}
                    color={colours.idleText ?? colours.text}
                    style={{ marginTop: 1 }}
                  />
                </TouchableOpacity>
              </View>
              <ColorPickerModal
                visible={iconBgPickerVisible}
                currentColor={slot.backgroundColor ?? "#000000"}
                onColorSelect={(c) => {
                  onChange({ ...slot, backgroundColor: c });
                  setIconBgPickerVisible(false);
                }}
                onClose={() => setIconBgPickerVisible(false)}
                title="Icon Background Colour"
              />
              <Text style={[s.fieldLabel, { marginTop: SPACING.sm }]}>
                Opacity
              </Text>
              <View style={s.chipRow}>
                {[0.2, 0.4, 0.6, 0.8, 1.0].map((op) => (
                  <Chip
                    key={op}
                    label={`${Math.round(op * 100)}%`}
                    selected={
                      Math.abs((slot.backgroundOpacity ?? 0.6) - op) < 0.01
                    }
                    tone="primary"
                    size="sm"
                    onPress={() => onChange({ ...slot, backgroundOpacity: op })}
                  />
                ))}
              </View>
            </>
          )}
        </>
      )}
    </View>
  );
};

// ── Step5Text ─────────────────────────────────────────────────────────────────

const Step5Text: React.FC = () => {
  const { colours } = useTheme();
  const s = styles(colours);

  const [selectedElementId, setSelectedElementId] = React.useState<
    "title" | "subtitle" | "icon" | null
  >(null);
  const [activeEditor, setActiveEditor] = React.useState<
    "title" | "subtitle" | "icon" | null
  >(null);

  const {
    selectedPreset,
    titleSlot,
    setTitleSlot,
    subtitleSlot,
    setSubtitleSlot,
    iconSlot,
    setIconSlot,
    selectedCovers,
    selectedLayout,
    layoutMode,
    coverSize,
    hGap,
    vGap,
    gridOffsetX,
    gridOffsetY,
    scatteredOptions,
    shuffleKey,
    backgroundColors,
    backgroundType,
    gradientDirection,
    backgroundImage,
    borderWidth,
    borderColor,
    borderStyle,
    framePreset,
    coverRotation,
    coverBorderRadius,
    cachedImages,
    downloadingImages,
    previewImageStates,
    handlePreviewImageLoad,
  } = useSocialTile();

  // Clear canvas selection when element becomes invalid
  React.useEffect(() => {
    if (
      selectedElementId === "title" &&
      (!titleSlot.enabled || !titleSlot.text.trim())
    ) {
      setSelectedElementId(null);
    }
    if (
      selectedElementId === "subtitle" &&
      (!subtitleSlot.enabled || !subtitleSlot.text.trim())
    ) {
      setSelectedElementId(null);
    }
    if (selectedElementId === "icon" && !iconSlot.enabled) {
      setSelectedElementId(null);
    }
  }, [selectedElementId, titleSlot, subtitleSlot, iconSlot]);

  // Canvas tap -> open the corresponding detail panel
  React.useEffect(() => {
    if (selectedElementId != null) {
      setActiveEditor(selectedElementId);
    }
  }, [selectedElementId]);

  const handleActivateEditor = (id: "title" | "subtitle" | "icon") => {
    if (activeEditor === id) {
      // Toggle closed
      setActiveEditor(null);
      setSelectedElementId(null);
    } else {
      setActiveEditor(id);
      // Also select in canvas if the element is renderable
      const canSelect =
        (id === "title" && titleSlot.enabled && titleSlot.text.trim() !== "") ||
        (id === "subtitle" &&
          subtitleSlot.enabled &&
          subtitleSlot.text.trim() !== "") ||
        (id === "icon" && iconSlot.enabled);
      setSelectedElementId(canSelect ? id : null);
    }
  };

  const handleCloseDetail = () => {
    setActiveEditor(null);
    setSelectedElementId(null);
  };

  const handlePickImage = async () => {
    const { granted } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!granted) {
      Alert.alert(
        "Permission required",
        "Please allow access to your photos to pick an icon image.",
      );
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      quality: 0.9,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      if (asset.width > 0 && asset.height > 0) {
        setIconSlot({
          ...iconSlot,
          imageUri: asset.uri,
          aspectRatio: asset.width / asset.height,
        });
      } else {
        Image.getSize(
          asset.uri,
          (w, h) => {
            setIconSlot({
              ...iconSlot,
              imageUri: asset.uri,
              aspectRatio: h > 0 ? w / h : 1,
            });
          },
          () => {
            setIconSlot({ ...iconSlot, imageUri: asset.uri, aspectRatio: 1 });
          },
        );
      }
    }
  };

  const { isWide, previewWidth, previewHeight, previewColWidth } =
    useStepPreviewGeometry(ASPECT_MAP[selectedPreset.aspectRatio] ?? 1);

  const showDragHint =
    (titleSlot?.enabled && !!titleSlot.text?.trim()) ||
    (subtitleSlot?.enabled && !!subtitleSlot.text?.trim()) ||
    iconSlot?.enabled;

  const preview = (
    <View style={s.miniWrapper}>
      <DraggableTextPreview
        containerWidth={previewWidth}
        aspectRatio={previewWidth / previewHeight}
        selectedCovers={selectedCovers}
        selectedLayout={selectedLayout}
        layoutMode={layoutMode}
        coverSize={coverSize}
        scatteredOptions={scatteredOptions}
        shuffleKey={shuffleKey}
        hGap={hGap}
        vGap={vGap}
        gridOffsetX={gridOffsetX}
        gridOffsetY={gridOffsetY}
        backgroundColors={backgroundColors}
        backgroundType={backgroundType}
        gradientDirection={gradientDirection}
        backgroundImage={backgroundImage}
        borderWidth={borderWidth}
        borderColor={borderColor}
        borderStyle={borderStyle}
        framePreset={framePreset}
        coverRotation={coverRotation}
        coverBorderRadius={coverBorderRadius}
        cachedImages={cachedImages}
        downloadingImages={downloadingImages}
        previewImageStates={previewImageStates}
        onPreviewImageLoad={handlePreviewImageLoad}
        titleSlot={titleSlot}
        subtitleSlot={subtitleSlot}
        iconSlot={iconSlot}
        handleColour={colours.primary}
        selectedElementId={selectedElementId}
        onSelectedElementIdChange={setSelectedElementId}
        onTitleSlotChange={(changes) =>
          setTitleSlot({ ...titleSlot, ...changes })
        }
        onSubtitleSlotChange={(changes) =>
          setSubtitleSlot({ ...subtitleSlot, ...changes })
        }
        onIconSlotChange={(changes) => setIconSlot({ ...iconSlot, ...changes })}
      />
      {showDragHint ? (
        <Text style={s.previewHint}>
          Drag to move. Use handles to resize, rotate, or remove.
        </Text>
      ) : (
        <Text style={s.previewHint}>Live preview</Text>
      )}
    </View>
  );

  const controls = (
    <>
      {/* Overview strip */}
      <View style={s.overviewStrip}>
        <CompactSlotRow
          label="Title"
          slot={titleSlot}
          isActive={activeEditor === "title"}
          onToggleActive={() => handleActivateEditor("title")}
          onChange={setTitleSlot}
          colours={colours}
        />
        <CompactSlotRow
          label="Subtitle"
          slot={subtitleSlot}
          isActive={activeEditor === "subtitle"}
          onToggleActive={() => handleActivateEditor("subtitle")}
          onChange={setSubtitleSlot}
          colours={colours}
        />
        <CompactIconRow
          slot={iconSlot}
          isActive={activeEditor === "icon"}
          onToggleActive={() => handleActivateEditor("icon")}
          onChange={setIconSlot}
          colours={colours}
        />
      </View>

      {/* Detail panel — only one open at a time */}
      {activeEditor === "title" && (
        <SlotDetailPanel
          label="Title"
          slot={titleSlot}
          onChange={setTitleSlot}
          onClose={handleCloseDetail}
          sizePresets={TITLE_SIZE_PRESETS}
          sizeMin={24}
          sizeMax={128}
          colours={colours}
        />
      )}
      {activeEditor === "subtitle" && (
        <SlotDetailPanel
          label="Subtitle"
          slot={subtitleSlot}
          onChange={setSubtitleSlot}
          onClose={handleCloseDetail}
          sizePresets={SUBTITLE_SIZE_PRESETS}
          sizeMin={14}
          sizeMax={72}
          colours={colours}
        />
      )}
      {activeEditor === "icon" && (
        <IconDetailPanel
          slot={iconSlot}
          onChange={setIconSlot}
          onClose={handleCloseDetail}
          onPickImage={handlePickImage}
          colours={colours}
        />
      )}
    </>
  );

  return (
    <View style={s.root}>
      <View style={s.legacyBanner}>
        <Ionicons
          name="time-outline"
          size={16}
          color={colours.warning ?? colours.text}
        />
        <Text style={s.legacyBannerText}>
          Legacy option — kept for older templates
        </Text>
      </View>
      {isWide ? (
        <View style={s.rowLayout}>
          <View style={[s.previewColumn, { width: previewColWidth }]}>
            {preview}
          </View>
          <ScrollView
            style={s.panelColumn}
            contentContainerStyle={s.panelContent}
            keyboardShouldPersistTaps="handled"
          >
            {controls}
            <View style={{ height: SPACING.xxl }} />
          </ScrollView>
        </View>
      ) : (
        <>
          <View style={s.previewPanel}>{preview}</View>
          <ScrollView
            style={s.scroll}
            contentContainerStyle={s.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {controls}
            <View style={{ height: SPACING.xxl }} />
          </ScrollView>
        </>
      )}
    </View>
  );
};

export default Step5Text;

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    root: { flex: 1 },
    legacyBanner: {
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.xs,
      marginHorizontal: SPACING.md,
      marginTop: SPACING.md,
      paddingHorizontal: SPACING.sm,
      paddingVertical: SPACING.xs,
      borderRadius: BORDER_RADIUS.small,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    legacyBannerText: {
      fontSize: TYPOGRAPHY.caption.fontSize,
      fontWeight: "600",
      color: colours.warning ?? colours.text,
    },
    rowLayout: { flex: 1, flexDirection: "row" },
    previewColumn: {
      alignItems: "center",
      justifyContent: "center",
      borderRightWidth: 1,
      borderRightColor: colours.border,
    },
    panelColumn: { flex: 1 },
    panelContent: { paddingBottom: SPACING.xxl },
    previewPanel: {
      alignItems: "center",
      paddingVertical: SPACING.md,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      backgroundColor: colours.background,
    },
    scroll: { flex: 1, backgroundColor: colours.background },
    scrollContent: { paddingBottom: SPACING.xxl },
    miniWrapper: { alignItems: "center" },
    previewHint: {
      marginTop: SPACING.xs,
      fontSize: TYPOGRAPHY.caption.fontSize,
      color: colours.idleText ?? colours.text,
    },
    overviewStrip: {
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
  });

// ── Compact row styles ────────────────────────────────────────────────────────

const compactStyles = (colours: typeof lightColours) =>
  StyleSheet.create({
    row: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colours.border,
      gap: SPACING.sm,
      backgroundColor: colours.background,
    },
    rowInput: {
      flex: 1,
      height: 36,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: BORDER_RADIUS.small,
      paddingHorizontal: SPACING.sm,
      fontSize: TYPOGRAPHY.bodySmall.fontSize,
      color: colours.text,
      backgroundColor: colours.panelBackground ?? colours.background,
    },
    rowInputDisabled: {
      opacity: 0.45,
    },
    colorDot: {
      width: 18,
      height: 18,
      borderRadius: 9,
      borderWidth: 1,
      borderColor: colours.border,
    },
    iconThumbWrap: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: BORDER_RADIUS.small,
      overflow: "hidden",
      padding: 2,
      alignItems: "center",
      justifyContent: "center",
    },
    rowLabel: {
      fontSize: TYPOGRAPHY.bodySmall.fontSize,
      color: colours.text,
    },
  });

// ── Slot / detail-panel styles ────────────────────────────────────────────────

const slotStyles = (colours: typeof lightColours) =>
  StyleSheet.create({
    positionHeaderRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: SPACING.xs,
      marginTop: SPACING.sm,
    },
    detailPanel: {
      paddingHorizontal: SPACING.lg,
      paddingVertical: SPACING.md,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    detailHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingBottom: SPACING.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colours.border,
      marginBottom: SPACING.sm,
    },
    advancedToggleRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: SPACING.sm,
      marginTop: SPACING.xs,
    },
    advancedToggleLabel: {
      fontSize: TYPOGRAPHY.caption.fontSize,
      fontWeight: "500",
      color: colours.idleText ?? colours.text,
    },
    section: {
      paddingHorizontal: SPACING.lg,
      paddingVertical: SPACING.md,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: SPACING.xs,
    },
    headerLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.xs,
      flex: 1,
    },
    sectionTitle: {
      fontSize: TYPOGRAPHY.subsectionTitle?.fontSize ?? 15,
      fontWeight: (TYPOGRAPHY.subsectionTitle?.fontWeight ?? "600") as any,
      color: colours.text,
    },
    textInput: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: BORDER_RADIUS.small ?? 6,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      fontSize: TYPOGRAPHY.subsectionTitle?.fontSize ?? 14,
      color: colours.text,
      backgroundColor: colours.panelBackground ?? colours.background,
      marginBottom: SPACING.sm,
    },
    label: {
      fontSize: TYPOGRAPHY.caption?.fontSize ?? 12,
      color: colours.idleText ?? colours.text,
      marginBottom: SPACING.xs,
      marginTop: SPACING.sm,
    },
    chipRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: SPACING.xs,
      marginBottom: SPACING.xs,
    },
    chip: {
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.xs,
      borderRadius: BORDER_RADIUS.large ?? 20,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground ?? colours.background,
    },
    chipActive: {
      backgroundColor: colours.primary,
      borderColor: colours.primary,
    },
    chipLabel: {
      fontSize: TYPOGRAPHY.caption?.fontSize ?? 12,
      color: colours.text,
    },
    chipLabelActive: {
      color: "#ffffff",
    },
    swatchRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: SPACING.xs,
      marginBottom: SPACING.xs,
    },
    swatch: {
      width: 28,
      height: 28,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colours.border,
    },
    swatchActive: {
      borderWidth: 3,
      borderColor: colours.primary,
    },
    customIconSwatch: {
      alignItems: "center",
      justifyContent: "center",
      width: 28,
      gap: 0,
    },
    bgToggleRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: SPACING.sm,
    },
    sliderRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.sm,
      marginBottom: SPACING.xs,
    },
    slider: {
      flex: 1,
      height: 32,
    },
    sizeValue: {
      fontSize: TYPOGRAPHY.caption?.fontSize ?? 12,
      color: colours.idleText ?? colours.text,
      minWidth: 32,
      textAlign: "right",
    },
    fieldLabel: {
      fontSize: TYPOGRAPHY.caption?.fontSize ?? 12,
      color: colours.idleText ?? colours.text,
      marginBottom: SPACING.xs,
      marginTop: SPACING.sm,
    },
    sliderValue: {
      fontSize: TYPOGRAPHY.caption?.fontSize ?? 12,
      color: colours.idleText ?? colours.text,
      minWidth: 36,
      textAlign: "right",
    },
    iconImageRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.md,
      marginBottom: SPACING.md,
    },
    iconThumbnail: {
      height: 56,
      borderRadius: 8,
      overflow: "hidden",
    },
    iconBuiltinChip: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: BORDER_RADIUS.medium ?? 10,
      paddingHorizontal: SPACING.sm,
      paddingVertical: SPACING.xs,
      alignItems: "center",
      gap: 4,
    },
    iconBuiltinChipActive: {
      borderColor: colours.primary,
      backgroundColor: colours.primary + "18",
    },
    iconBuiltinThumb: {
      width: 80,
      height: 32,
      borderRadius: 4,
      overflow: "hidden",
    },
    iconBuiltinThumbImg: {
      width: 80,
      height: 32,
    },
    iconImageButtons: {
      flex: 1,
      gap: SPACING.xs,
    },
  });
