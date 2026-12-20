import React, { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Button from "../../components/Button";
import { useTheme } from "../../context/ThemeContext";
import { SPACING, TYPOGRAPHY } from "../../SocialTileScreen/DesignSystem";
import { useSocialTile } from "../../SocialTileScreen/context/SocialTileContext";
import { useGarden } from "../../context/garden/GardenContext";
import SaveTemplateModal from "../../SocialTileScreen/components/SaveTemplateModal";
import { ConfirmationDialog } from "../../SocialTileScreen/ui";
import {
  SocialTileTemplate,
  SocialTileTemplateSettings,
} from "../../SocialTileScreen/utils/textTileUtils";
import PanelSection from "../components/PanelSection";
import TemplateCard from "../components/TemplateCard";

interface TemplatesPanelProps {
  /** Current tile settings, captured when a template is saved. */
  snapshot: SocialTileTemplateSettings;
}

const TemplatesPanel: React.FC<TemplatesPanelProps> = ({ snapshot }) => {
  const { colours } = useTheme();
  const { applyTemplate } = useSocialTile();
  const {
    tileTemplates,
    saveTileTemplate,
    renameTileTemplate,
    deleteTileTemplate,
  } = useGarden();

  const templates = tileTemplates.filter((t) => !t.deleted);

  const [nameModal, setNameModal] = useState<
    { kind: "new" } | { kind: "rename"; template: SocialTileTemplate } | null
  >(null);
  const [deleteTarget, setDeleteTarget] = useState<SocialTileTemplate | null>(
    null,
  );
  const [appliedId, setAppliedId] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const after = (ms: number, fn: () => void) => {
    timers.current.push(setTimeout(fn, ms));
  };

  const apply = useCallback(
    (template: SocialTileTemplate) => {
      applyTemplate(template.settings);
      setAppliedId(template.id);
      after(1500, () => setAppliedId(null));
    },
    [applyTemplate],
  );

  const submitName = (name: string) => {
    if (nameModal?.kind === "rename") {
      renameTileTemplate(nameModal.template.id, name);
    } else {
      saveTileTemplate(name, snapshot);
      setJustSaved(true);
      after(2000, () => setJustSaved(false));
    }
    setNameModal(null);
  };

  return (
    <>
      <PanelSection title="Templates">
        <Text style={[styles.intro, { color: colours.textSecondary }]}>
          A template stores the layout, background, frame and drawings so you
          can reuse them on any crop.
        </Text>
        <Button
          label={justSaved ? "Template saved" : "Save current as template"}
          icon={justSaved ? "checkmark" : "bookmark-outline"}
          variant="secondary"
          onPress={() => setNameModal({ kind: "new" })}
          disabled={justSaved}
          style={styles.saveButton}
        />

        {templates.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons
              name="bookmark-outline"
              size={28}
              color={colours.textSecondary}
            />
            <Text style={[styles.emptyText, { color: colours.textSecondary }]}>
              No templates yet. Set up a tile you like, then save it here.
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {templates.map((template) => (
              <TemplateCard
                key={template.id}
                template={template}
                applied={appliedId === template.id}
                onApply={() => apply(template)}
                onRename={() => setNameModal({ kind: "rename", template })}
                onDelete={() => setDeleteTarget(template)}
              />
            ))}
          </View>
        )}
      </PanelSection>

      <SaveTemplateModal
        visible={nameModal !== null}
        initialName={
          nameModal?.kind === "rename" ? nameModal.template.name : undefined
        }
        onClose={() => setNameModal(null)}
        onSave={submitName}
      />

      <ConfirmationDialog
        visible={deleteTarget !== null}
        title="Delete template?"
        message={`"${deleteTarget?.name ?? ""}" will be removed. Tiles already made with it are not affected.`}
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleteTarget) deleteTileTemplate(deleteTarget.id);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
};

const styles = StyleSheet.create({
  intro: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    lineHeight: TYPOGRAPHY.bodySmall.lineHeight + 2,
  },
  saveButton: { marginTop: SPACING.md },
  list: { gap: SPACING.sm, marginTop: SPACING.lg },
  empty: {
    alignItems: "center",
    gap: SPACING.sm,
    paddingVertical: SPACING.xxl,
    paddingHorizontal: SPACING.lg,
  },
  emptyText: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    textAlign: "center",
  },
});

export default TemplatesPanel;
