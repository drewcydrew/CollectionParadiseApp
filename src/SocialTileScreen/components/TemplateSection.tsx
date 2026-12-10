import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { IconButton } from "../../components/Button";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { SPACING, TYPOGRAPHY, BORDER_RADIUS } from "../DesignSystem";
import { SocialTileTemplate } from "../utils/textTileUtils";
import { useGarden } from "../../context/garden/GardenContext";

interface TemplateSectionProps {
  onLoadTemplate: (template: SocialTileTemplate) => void;
  onRenameRequest: (template: SocialTileTemplate) => void;
  onSync: () => void;
  isSyncing: boolean;
  isBusy: boolean;
}

const TemplateSection: React.FC<TemplateSectionProps> = ({
  onLoadTemplate,
  onRenameRequest,
  onSync,
  isSyncing,
  isBusy,
}) => {
  const { colours } = useTheme();
  const s = styles(colours);
  const { tileTemplates, deleteTileTemplate } = useGarden();
  const templates = tileTemplates;
  const deleteTemplate = deleteTileTemplate;
  const [loadedId, setLoadedId] = useState<string | null>(null);

  // Exclude soft-deleted tombstones from the displayed list
  const visible = templates.filter((t) => !t.deleted);

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch {
      return iso;
    }
  };

  const handleLoad = useCallback(
    (template: SocialTileTemplate) => {
      onLoadTemplate(template);
      setLoadedId(template.id);
      setTimeout(() => setLoadedId(null), 1500);
    },
    [onLoadTemplate],
  );

  const handleDelete = useCallback(
    (template: SocialTileTemplate) => {
      deleteTemplate(template.id);
    },
    [deleteTemplate],
  );

  return (
    <View style={s.section}>
      {/* ── Section header ── */}
      <View style={s.sectionHeader}>
        <Ionicons name="bookmark-outline" size={15} color={colours.primary} />
        <Text style={s.sectionTitle}>Templates</Text>
      </View>

      {/* ── Template list ── */}
      {visible.length === 0 ? (
        <View style={s.emptyContainer}>
          <Ionicons
            name="bookmark-outline"
            size={32}
            color={colours.idleText ?? colours.border}
          />
          <Text style={s.emptyText}>No saved templates yet.</Text>
          <Text style={s.emptySubtext}>
            Tap "Save as Template" to save your current settings as a reusable
            template.
          </Text>
        </View>
      ) : (
        <View>
          {visible.map((item, idx) => {
            const isLoaded = loadedId === item.id;
            return (
              <React.Fragment key={item.id}>
                {idx > 0 && <View style={s.separator} />}
                <TouchableOpacity
                  style={[s.row, isLoaded && s.rowLoaded]}
                  onPress={() => handleLoad(item)}
                  activeOpacity={0.7}
                >
                  <View style={s.rowIcon}>
                    <Ionicons
                      name={isLoaded ? "checkmark-circle" : "bookmark"}
                      size={17}
                      color={isLoaded ? "#4caf50" : colours.primary}
                    />
                  </View>
                  <View style={s.rowText}>
                    <Text style={s.rowName} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={s.rowDate}>{formatDate(item.createdAt)}</Text>
                  </View>
                  <IconButton
                    icon="pencil-outline"
                    accessibilityLabel={`Rename ${item.name}`}
                    variant="ghost"
                    size="sm"
                    onPress={() => onRenameRequest(item)}
                  />
                  <IconButton
                    icon="trash-outline"
                    accessibilityLabel={`Delete ${item.name}`}
                    variant="destructive"
                    size="sm"
                    onPress={() => handleDelete(item)}
                  />
                </TouchableOpacity>
              </React.Fragment>
            );
          })}
        </View>
      )}
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    section: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: BORDER_RADIUS.medium,
      backgroundColor: colours.panelBackground,
      overflow: "hidden",
    },
    sectionHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.xs,
      paddingHorizontal: SPACING.lg,
      paddingVertical: SPACING.sm,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      backgroundColor: colours.background,
    },
    sectionTitle: {
      fontSize: TYPOGRAPHY.bodySmall.fontSize,
      fontWeight: "700" as const,
      color: colours.text,
      textTransform: "uppercase" as const,
      letterSpacing: 0.5,
    },
    emptyContainer: {
      alignItems: "center",
      paddingVertical: SPACING.xl,
      paddingHorizontal: SPACING.lg,
      gap: SPACING.sm,
    },
    emptyText: {
      fontSize: TYPOGRAPHY.bodySmall.fontSize,
      fontWeight: "600",
      color: colours.text,
    },
    emptySubtext: {
      fontSize: TYPOGRAPHY.bodySmall.fontSize,
      color: colours.idleText ?? colours.text,
      textAlign: "center",
    },
    separator: {
      height: 1,
      backgroundColor: colours.border,
      marginHorizontal: SPACING.lg,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: SPACING.lg,
      paddingVertical: SPACING.sm,
      gap: SPACING.sm,
    },
    rowLoaded: {
      backgroundColor: "#4caf5014",
    },
    rowIcon: {
      width: 28,
      height: 28,
      borderRadius: BORDER_RADIUS.small,
      backgroundColor: colours.background,
      alignItems: "center",
      justifyContent: "center",
    },
    rowText: {
      flex: 1,
    },
    rowName: {
      fontSize: TYPOGRAPHY.bodySmall.fontSize,
      fontWeight: "600",
      color: colours.text,
    },
    rowDate: {
      fontSize: TYPOGRAPHY.caption.fontSize,
      color: colours.idleText ?? colours.text,
      marginTop: 1,
    },
    actionRow: {
      flexDirection: "row",
      borderTopWidth: 1,
      borderTopColor: colours.border,
    },
    actionBtn: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: SPACING.xs,
      paddingVertical: SPACING.md,
    },
    btnDisabled: {
      opacity: 0.5,
    },
    actionBtnLabel: {
      fontSize: TYPOGRAPHY.buttonSmall.fontSize,
      fontWeight: "600" as const,
      color: colours.primary,
    },
  });

export default TemplateSection;
