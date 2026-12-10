import React from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import Button, { IconButton } from "../../../components/Button";
import { SvgXml } from "react-native-svg";
import { useTheme } from "../../../context/ThemeContext";
import { lightColours } from "../../../styles/colours";
import { SPACING, TYPOGRAPHY } from "../../DesignSystem";
import {
  DrawingPath,
  ImageObjectData,
  isImageObjectData,
  isStickerObjectData,
  isTextObjectData,
} from "../../utils/canvasObjectTypes";
import { BUILTIN_ICON_ASSET_MAP } from "../../utils/iconAssets";
import { SVG_STICKER_ASSETS } from "../../constants/svgStickerAssets";
import FreeDrawTextControls, { TextObjectDraft } from "../FreeDrawTextControls";
import PropertySection from "./PropertySection";
import OptionChips from "./OptionChips";
import ColorControl from "./ColorControl";
import {
  BACKGROUND_OPACITY_OPTIONS,
  OPACITY_OPTIONS,
} from "./freeDrawControlConfig";

interface FreeDrawSelectionInspectorProps {
  object: DrawingPath;
  onDone: () => void;
  onDelete: () => void;
  onTextChange: (changes: Partial<TextObjectDraft>) => void;
  onImageChange: (
    changes: Partial<ImageObjectData & { opacity: number }>,
  ) => void;
}

const FreeDrawSelectionInspector: React.FC<FreeDrawSelectionInspectorProps> = ({
  object,
  onDone,
  onDelete,
  onTextChange,
  onImageChange,
}) => {
  const { colours } = useTheme();
  const s = styles(colours);
  const label =
    object.type === "text"
      ? "Text"
      : object.type === "image"
        ? "Image"
        : "Sticker";

  return (
    <View>
      <View style={s.header}>
        <View>
          <Text style={s.eyebrow}>Selected object</Text>
          <Text style={s.title}>{label}</Text>
        </View>
        <View style={s.actions}>
          <Button
            label="Done"
            icon="checkmark"
            variant="secondary"
            size="sm"
            onPress={onDone}
          />
          <IconButton
            icon="trash-outline"
            accessibilityLabel={`Delete selected ${label.toLowerCase()}`}
            variant="destructive"
            size="sm"
            onPress={onDelete}
          />
        </View>
      </View>

      {object.type === "text" && isTextObjectData(object.data) && (
        <FreeDrawTextControls
          selected={{
            ...object.data,
            color: object.color,
            opacity: object.opacity,
          }}
          onChange={onTextChange}
        />
      )}

      {object.type === "image" && isImageObjectData(object.data) && (
        <>
          <PropertySection title="Source">
            <View style={s.sourceRow}>
              {object.data.source.kind === "builtin" ? (
                <Image
                  source={
                    BUILTIN_ICON_ASSET_MAP[object.data.source.key] ??
                    BUILTIN_ICON_ASSET_MAP.icon1
                  }
                  style={s.preview}
                  resizeMode="contain"
                />
              ) : (
                <SvgXml
                  xml={SVG_STICKER_ASSETS[object.data.source.key] ?? ""}
                  width={44}
                  height={44}
                />
              )}
              <Text style={s.sourceLabel}>{object.data.source.key}</Text>
            </View>
          </PropertySection>
          <PropertySection title="Size">
            <OptionChips
              options={[80, 120, 180, 260].map((value) => ({
                label: String(value),
                value,
              }))}
              value={Math.round(object.data.width)}
              onChange={(width) => onImageChange({ width })}
            />
          </PropertySection>
          <PropertySection title="Opacity">
            <OptionChips
              options={OPACITY_OPTIONS.map((value) => ({
                label: `${Math.round(value * 100)}%`,
                value,
              }))}
              value={object.opacity}
              onChange={(opacity) => onImageChange({ opacity })}
            />
          </PropertySection>
          <PropertySection title="Background">
            <ColorControl
              nullable
              value={object.data.backgroundColor}
              onChange={(backgroundColor) => onImageChange({ backgroundColor })}
              title="Image background"
            />
            {object.data.backgroundColor !== null && (
              <OptionChips
                options={BACKGROUND_OPACITY_OPTIONS.map((value) => ({
                  label: `${Math.round(value * 100)}%`,
                  value,
                }))}
                value={object.data.backgroundOpacity}
                onChange={(backgroundOpacity) =>
                  onImageChange({ backgroundOpacity })
                }
              />
            )}
          </PropertySection>
        </>
      )}

      {object.type === "sticker" && isStickerObjectData(object.data) && (
        <PropertySection title="Sticker">
          <View style={s.sourceRow}>
            {"emoji" in object.data ? (
              <Text style={s.emoji}>{object.data.emoji}</Text>
            ) : (
              <SvgXml
                xml={SVG_STICKER_ASSETS[object.data.svgKey] ?? ""}
                width={44}
                height={44}
              />
            )}
            <Text style={s.hint}>
              Drag to move. Use the handle to resize or rotate.
            </Text>
          </View>
        </PropertySection>
      )}
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: SPACING.sm,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    eyebrow: {
      fontSize: TYPOGRAPHY.caption.fontSize,
      color: colours.idleText ?? colours.text,
    },
    title: {
      fontSize: TYPOGRAPHY.subsectionTitle.fontSize,
      fontWeight: "600",
      color: colours.text,
    },
    actions: { flexDirection: "row", gap: SPACING.xs },
    sourceRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
    preview: { width: 48, height: 44 },
    sourceLabel: { flex: 1, fontSize: 12, color: colours.text },
    emoji: { fontSize: 36 },
    hint: { flex: 1, fontSize: 12, color: colours.idleText ?? colours.text },
  });

export default FreeDrawSelectionInspector;
