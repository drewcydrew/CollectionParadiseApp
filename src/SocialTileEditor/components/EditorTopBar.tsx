import React, { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Button, { IconButton } from "../../components/Button";
import { useTheme } from "../../context/ThemeContext";
import { CONTROL_RADIUS, mixColour } from "../../components/ui/controlTokens";
import {
  SHADOWS,
  SPACING,
  TYPOGRAPHY,
} from "../../SocialTileScreen/DesignSystem";

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

interface EditorTopBarProps {
  cropName?: string;
  /** Wide screens show secondary actions inline; narrow ones use a menu. */
  wide: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onClose: () => void;
  onShare: () => void;
  onSurprise: () => void;
  onHelp: () => void;
  onSave: () => void;
  isSaving: boolean;
  isSharing: boolean;
  saved: boolean;
}

const EditorTopBar: React.FC<EditorTopBarProps> = ({
  cropName,
  wide,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onClose,
  onShare,
  onSurprise,
  onHelp,
  onSave,
  isSaving,
  isSharing,
  saved,
}) => {
  const { colours } = useTheme();
  const insets = useSafeAreaInsets();
  const [menuOpen, setMenuOpen] = useState(false);
  const busy = isSaving || isSharing || saved;
  const hairline = mixColour(colours.border, 45, colours.border);

  const menuItems: Array<{ label: string; icon: IoniconName; run: () => void }> =
    [
      { label: "Share image", icon: "share-social-outline", run: onShare },
      { label: "Surprise me", icon: "shuffle-outline", run: onSurprise },
      { label: "Help", icon: "help-circle-outline", run: onHelp },
    ];

  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: colours.panelBackground, borderBottomColor: hairline },
      ]}
    >
      <IconButton
        icon="close"
        accessibilityLabel="Close editor"
        variant="ghost"
        iconColour={colours.text}
        onPress={onClose}
      />

      <View style={styles.titleBlock}>
        <Text style={[styles.title, { color: colours.text }]} numberOfLines={1}>
          {wide ? "Social tile" : (cropName ?? "Social tile")}
        </Text>
        {wide && cropName ? (
          <Text
            style={[styles.subtitle, { color: colours.textSecondary }]}
            numberOfLines={1}
          >
            {cropName}
          </Text>
        ) : null}
      </View>

      <IconButton
        icon="arrow-undo-outline"
        accessibilityLabel="Undo"
        variant="ghost"
        iconColour={colours.text}
        onPress={onUndo}
        disabled={!canUndo || busy}
      />
      <IconButton
        icon="arrow-redo-outline"
        accessibilityLabel="Redo"
        variant="ghost"
        iconColour={colours.text}
        onPress={onRedo}
        disabled={!canRedo || busy}
      />

      {wide ? (
        <View style={styles.inlineActions}>
          <View style={[styles.divider, { backgroundColor: hairline }]} />
          <IconButton
            icon="help-circle-outline"
            accessibilityLabel="Open help"
            variant="ghost"
            iconColour={colours.text}
            onPress={onHelp}
          />
          <Button
            label="Surprise me"
            icon="shuffle-outline"
            variant="neutral"
            onPress={onSurprise}
            disabled={busy}
          />
          <Button
            label="Share"
            icon="share-social-outline"
            variant="secondary"
            onPress={onShare}
            loading={isSharing}
            disabled={busy}
          />
        </View>
      ) : (
        <IconButton
          icon="ellipsis-horizontal"
          accessibilityLabel="More actions"
          variant="ghost"
          iconColour={colours.text}
          onPress={() => setMenuOpen(true)}
          disabled={busy}
        />
      )}

      <Button
        label={saved ? "Saved" : "Save"}
        icon={saved ? "checkmark" : undefined}
        variant="primary"
        onPress={onSave}
        loading={isSaving}
        disabled={busy}
        style={styles.save}
      />

      <Modal
        visible={menuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => setMenuOpen(false)}
          accessibilityLabel="Close menu"
        />
        <View
          style={[
            styles.menu,
            SHADOWS.large,
            { top: insets.top + 52 },
            { backgroundColor: colours.panelBackground, borderColor: hairline },
          ]}
        >
          {menuItems.map((item) => (
            <Pressable
              key={item.label}
              accessibilityRole="menuitem"
              onPress={() => {
                setMenuOpen(false);
                item.run();
              }}
              style={({ pressed }) => [
                styles.menuItem,
                pressed && { backgroundColor: mixColour(colours.text, 8) },
              ]}
            >
              <Ionicons name={item.icon} size={18} color={colours.text} />
              <Text style={[styles.menuLabel, { color: colours.text }]}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
  },
  titleBlock: { flex: 1, minWidth: 0, paddingHorizontal: SPACING.xs },
  title: {
    fontSize: TYPOGRAPHY.sectionTitle.fontSize,
    fontWeight: TYPOGRAPHY.sectionTitle.fontWeight,
  },
  subtitle: { fontSize: TYPOGRAPHY.bodySmall.fontSize, marginTop: 1 },
  inlineActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  divider: { width: 1, height: 24, marginHorizontal: SPACING.xs },
  save: { marginLeft: SPACING.xs, minWidth: 76 },
  menu: {
    position: "absolute",
    top: 56,
    right: SPACING.sm,
    minWidth: 200,
    paddingVertical: SPACING.xs,
    borderRadius: CONTROL_RADIUS,
    borderWidth: 1,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    minHeight: 44,
    paddingHorizontal: SPACING.lg,
  },
  menuLabel: { fontSize: TYPOGRAPHY.bodyMedium.fontSize },
});

export default EditorTopBar;
