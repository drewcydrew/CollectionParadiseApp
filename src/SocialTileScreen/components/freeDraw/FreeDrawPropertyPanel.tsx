import React from "react";
import { StyleSheet, Text } from "react-native";
import { useTheme } from "../../../context/ThemeContext";
import { lightColours } from "../../../styles/colours";
import { TYPOGRAPHY } from "../../DesignSystem";
import StickerPickerContent from "../StickerPickerContent";
import FreeDrawTextControls, { TextObjectDraft } from "../FreeDrawTextControls";
import FreeDrawImagePalette from "../FreeDrawImagePalette";
import { PortableImageSource } from "../../utils/canvasObjectTypes";
import PropertySection from "./PropertySection";
import OptionChips from "./OptionChips";
import ColorControl from "./ColorControl";
import {
  DrawingTool,
  OPACITY_OPTIONS,
  STROKE_SIZE_OPTIONS,
} from "./freeDrawControlConfig";

interface FreeDrawPropertyPanelProps {
  tool: DrawingTool;
  color: string;
  onColorChange: (color: string) => void;
  strokeSize: number;
  onStrokeSizeChange: (size: number) => void;
  opacity: number;
  onOpacityChange: (opacity: number) => void;
  selectedSticker: string;
  onSelectSticker: (sticker: string) => void;
  onAddText: (draft: TextObjectDraft) => void;
  onAddImage: (source: PortableImageSource, aspectRatio: number) => void;
}

const FreeDrawPropertyPanel: React.FC<FreeDrawPropertyPanelProps> = ({
  tool,
  color,
  onColorChange,
  strokeSize,
  onStrokeSizeChange,
  opacity,
  onOpacityChange,
  selectedSticker,
  onSelectSticker,
  onAddText,
  onAddImage,
}) => {
  const { colours } = useTheme();
  const s = styles(colours);
  const isStrokeTool = ["brush", "circle", "rectangle", "arrow"].includes(tool);
  if (isStrokeTool || tool === "bucket") {
    return (
      <>
        <PropertySection
          title={tool === "bucket" ? "Fill color" : "Stroke color"}
        >
          <ColorControl
            value={color}
            onChange={(next) => next && onColorChange(next)}
            title={tool === "bucket" ? "Fill color" : "Stroke color"}
          />
        </PropertySection>
        {isStrokeTool && (
          <PropertySection title="Thickness">
            <OptionChips
              options={STROKE_SIZE_OPTIONS}
              value={strokeSize}
              onChange={onStrokeSizeChange}
            />
          </PropertySection>
        )}
        <PropertySection title="Opacity">
          <OptionChips
            options={OPACITY_OPTIONS.map((value) => ({
              label: `${Math.round(value * 100)}%`,
              value,
            }))}
            value={opacity}
            onChange={onOpacityChange}
          />
        </PropertySection>
      </>
    );
  }

  if (tool === "sticker") {
    return (
      <PropertySection title="Asset">
        <StickerPickerContent
          compact
          selectedSticker={selectedSticker}
          onSelectSticker={onSelectSticker}
        />
      </PropertySection>
    );
  }
  if (tool === "text") return <FreeDrawTextControls onAdd={onAddText} />;
  if (tool === "image") return <FreeDrawImagePalette onAdd={onAddImage} />;
  return (
    <PropertySection title="Select">
      <Text style={s.hint}>
        Tap a sticker, text, or image on the canvas to edit it.
      </Text>
    </PropertySection>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    hint: {
      fontSize: TYPOGRAPHY.bodySmall.fontSize,
      color: colours.idleText ?? colours.text,
    },
  });

export default FreeDrawPropertyPanel;
