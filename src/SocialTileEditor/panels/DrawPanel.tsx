import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Button from "../../components/Button";
import Chip from "../../components/Chip";
import { useTheme } from "../../context/ThemeContext";
import { CONTROL_RADIUS, mixColour } from "../../components/ui/controlTokens";
import { SPACING, TYPOGRAPHY } from "../../SocialTileScreen/DesignSystem";
import { useSocialTile } from "../../SocialTileScreen/context/SocialTileContext";
import FreeDrawPropertyPanel from "../../SocialTileScreen/components/freeDraw/FreeDrawPropertyPanel";
import FreeDrawSelectionInspector from "../../SocialTileScreen/components/freeDraw/FreeDrawSelectionInspector";
import {
  ADD_TOOLS,
  DRAW_TOOLS,
  DrawingTool,
} from "../../SocialTileScreen/components/freeDraw/freeDrawControlConfig";
import { ConfirmationDialog } from "../../SocialTileScreen/ui";
import { DrawTools } from "../hooks/useDrawTools";

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

/** Every tool on one strip, instead of the old Select / Draw / Add families. */
const TOOLS: Array<{ value: DrawingTool; label: string; icon: IoniconName }> = [
  { value: "select", label: "Select", icon: "move-outline" },
  ...DRAW_TOOLS,
  ...ADD_TOOLS,
];

interface DrawPanelProps {
  draw: DrawTools;
}

const DrawPanel: React.FC<DrawPanelProps> = ({ draw }) => {
  const { colours } = useTheme();
  const {
    titleSlot,
    setTitleSlot,
    subtitleSlot,
    setSubtitleSlot,
    iconSlot,
    setIconSlot,
  } = useSocialTile();
  const [confirmClear, setConfirmClear] = useState(false);

  const hasLegacy =
    (titleSlot.enabled && !!titleSlot.text.trim()) ||
    (subtitleSlot.enabled && !!subtitleSlot.text.trim()) ||
    iconSlot.enabled;

  const removeLegacy = () => {
    setTitleSlot({ ...titleSlot, enabled: false });
    setSubtitleSlot({ ...subtitleSlot, enabled: false });
    setIconSlot({ ...iconSlot, enabled: false });
  };

  return (
    <>
      <View style={styles.toolStrip} accessibilityRole="tablist">
        {TOOLS.map((item) => (
          <Chip
            key={item.value}
            label={item.label}
            icon={item.icon}
            selected={draw.tool === item.value}
            onPress={() => draw.setTool(item.value)}
            accessibilityRole="tab"
          />
        ))}
      </View>

      {hasLegacy && (
        <View
          style={[
            styles.notice,
            {
              backgroundColor: mixColour(colours.tertiary, 14),
              borderColor: mixColour(colours.tertiary, 60),
            },
          ]}
        >
          <Text style={[styles.noticeText, { color: colours.text }]}>
            This tile has a title or icon from the old editor. It can be
            removed, but not edited here. Use the Text tool for new text.
          </Text>
          <Button
            label="Remove legacy text"
            icon="close"
            size="sm"
            onPress={removeLegacy}
            style={styles.noticeButton}
          />
        </View>
      )}

      {draw.selectedObject ? (
        <FreeDrawSelectionInspector
          object={draw.selectedObject}
          onDone={() => draw.setSelectedId(null)}
          onDelete={draw.deleteSelected}
          onTextChange={draw.changeSelectedText}
          onImageChange={draw.changeSelectedImage}
        />
      ) : (
        <FreeDrawPropertyPanel
          tool={draw.tool}
          color={draw.color}
          onColorChange={draw.setColor}
          strokeSize={draw.strokeSize}
          onStrokeSizeChange={draw.setStrokeSize}
          opacity={draw.opacity}
          onOpacityChange={draw.setOpacity}
          selectedSticker={draw.sticker}
          onSelectSticker={draw.selectSticker}
          onAddText={draw.addText}
          onAddImage={draw.addImage}
        />
      )}

      {draw.objectCount > 0 && (
        <Button
          label="Clear all drawings"
          icon="trash-outline"
          variant="destructive"
          size="sm"
          onPress={() => setConfirmClear(true)}
          style={styles.clear}
        />
      )}

      <ConfirmationDialog
        visible={confirmClear}
        title="Clear all drawings?"
        message={`This removes ${draw.objectCount} item${draw.objectCount === 1 ? "" : "s"} from the tile. You can undo it afterwards.`}
        confirmLabel="Clear all"
        onConfirm={draw.clearAll}
        onCancel={() => setConfirmClear(false)}
      />
    </>
  );
};

const styles = StyleSheet.create({
  toolStrip: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: SPACING.xs,
    marginBottom: SPACING.lg,
  },
  notice: {
    padding: SPACING.md,
    borderRadius: CONTROL_RADIUS,
    borderWidth: 1,
    marginBottom: SPACING.lg,
  },
  noticeText: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    lineHeight: TYPOGRAPHY.bodySmall.lineHeight + 2,
  },
  noticeButton: { alignSelf: "flex-start", marginTop: SPACING.sm },
  clear: { alignSelf: "flex-start", marginTop: SPACING.xl },
});

export default DrawPanel;
