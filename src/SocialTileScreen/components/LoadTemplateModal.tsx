import React from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Platform,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { SPACING, TYPOGRAPHY, BORDER_RADIUS } from "../DesignSystem";
import { SocialTileTemplate } from "../utils/textTileUtils";
import { useGarden } from "../../context/garden/GardenContext";

interface LoadTemplateModalProps {
  visible: boolean;
  onClose: () => void;
  onLoad: (template: SocialTileTemplate) => void;
  onSave?: () => void;
  isSaved?: boolean;
  onUpload?: () => void;
  onDownload?: () => void;
  isUploading?: boolean;
  isDownloading?: boolean;
}

const LoadTemplateModal: React.FC<LoadTemplateModalProps> = ({
  visible,
  onClose,
  onLoad,
  onSave,
  isSaved = false,
  onUpload,
  onDownload,
  isUploading = false,
  isDownloading = false,
}) => {
  const { colours } = useTheme();
  const s = styles(colours);
  const { tileTemplates, deleteTileTemplate } = useGarden();
  const templates = tileTemplates;
  const deleteTemplate = deleteTileTemplate;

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

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <TouchableOpacity style={s.overlay} activeOpacity={1} onPress={onClose}>
        {/* Prevent taps inside the sheet from closing it */}
        <TouchableOpacity activeOpacity={1} style={s.sheet}>
          {/* Handle bar */}
          <View style={s.handle} />

          <View style={s.header}>
            <Text style={s.title}>Templates</Text>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="close" size={22} color={colours.text} />
            </TouchableOpacity>
          </View>

          {onSave && (
            <View style={s.saveSection}>
              <TouchableOpacity
                style={[s.saveBtn, isSaved && s.saveBtnSaved]}
                onPress={onSave}
                disabled={isSaved}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={isSaved ? "checkmark-circle" : "bookmark-outline"}
                  size={18}
                  color={isSaved ? "#4caf50" : colours.primary}
                />
                <Text style={[s.saveBtnLabel, isSaved && s.saveBtnLabelSaved]}>
                  {isSaved ? "Template Saved!" : "Save Current Settings"}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {templates.length === 0 ? (
            <View style={s.emptyContainer}>
              <Ionicons
                name="bookmark-outline"
                size={40}
                color={colours.idleText ?? colours.border}
              />
              <Text style={s.emptyText}>No saved templates yet.</Text>
              <Text style={s.emptySubtext}>
                Tap "Save Current Settings" above to save your current
                configuration as a reusable template.
              </Text>
            </View>
          ) : (
            <FlatList
              data={templates}
              keyExtractor={(item) => item.id}
              contentContainerStyle={s.listContent}
              ItemSeparatorComponent={() => <View style={s.separator} />}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={s.row}
                  onPress={() => {
                    onLoad(item);
                    onClose();
                  }}
                  activeOpacity={0.7}
                >
                  <View style={s.rowIcon}>
                    <Ionicons
                      name="bookmark"
                      size={18}
                      color={colours.primary}
                    />
                  </View>
                  <View style={s.rowText}>
                    <Text style={s.rowName} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={s.rowDate}>{formatDate(item.createdAt)}</Text>
                  </View>
                  <TouchableOpacity
                    style={s.deleteBtn}
                    onPress={() => deleteTemplate(item.id)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={18}
                      color={colours.idleText ?? colours.border}
                    />
                  </TouchableOpacity>
                </TouchableOpacity>
              )}
            />
          )}
          {(onUpload || onDownload) && (
            <View style={s.syncSection}>
              <View style={s.syncSeparator} />
              <Text style={s.syncTitle}>Cloud Sync</Text>
              <View style={s.syncRow}>
                {onUpload && (
                  <TouchableOpacity
                    style={[
                      s.syncBtn,
                      (isUploading || isDownloading) && s.syncBtnDisabled,
                    ]}
                    onPress={onUpload}
                    disabled={isUploading || isDownloading}
                  >
                    {isUploading ? (
                      <ActivityIndicator size="small" color={colours.primary} />
                    ) : (
                      <Ionicons
                        name="cloud-upload-outline"
                        size={20}
                        color={colours.primary}
                      />
                    )}
                    <Text style={s.syncBtnLabel}>
                      {isUploading ? "Uploading…" : "Upload Templates"}
                    </Text>
                  </TouchableOpacity>
                )}
                {onDownload && (
                  <TouchableOpacity
                    style={[
                      s.syncBtn,
                      (isUploading || isDownloading) && s.syncBtnDisabled,
                    ]}
                    onPress={onDownload}
                    disabled={isUploading || isDownloading}
                  >
                    {isDownloading ? (
                      <ActivityIndicator size="small" color={colours.primary} />
                    ) : (
                      <Ionicons
                        name="cloud-download-outline"
                        size={20}
                        color={colours.primary}
                      />
                    )}
                    <Text style={s.syncBtnLabel}>
                      {isDownloading ? "Downloading…" : "Fetch from Cloud"}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}
          {/* Safe-area bottom padding on iOS */}
          {Platform.OS === "ios" && <View style={{ height: 24 }} />}
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "flex-end",
    },
    sheet: {
      backgroundColor: colours.panelBackground,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      maxHeight: "80%",
      borderWidth: 1,
      borderColor: colours.border,
      ...(Platform.OS === "web"
        ? { boxShadow: "0 -2px 10px rgba(0, 0, 0, 0.12)" }
        : {
            // Shadow for iOS/Android
            shadowColor: "#000",
            shadowOffset: { width: 0, height: -2 },
            shadowOpacity: 0.12,
            shadowRadius: 8,
            elevation: 8,
          }),
    },
    handle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: colours.border,
      alignSelf: "center",
      marginTop: SPACING.sm,
      marginBottom: SPACING.xs,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: SPACING.lg,
      paddingVertical: SPACING.md,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    title: {
      fontSize: TYPOGRAPHY.sectionTitle.fontSize,
      fontWeight: TYPOGRAPHY.sectionTitle.fontWeight,
      color: colours.text,
    },
    listContent: {
      paddingVertical: SPACING.xs,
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
      paddingVertical: SPACING.md,
      gap: SPACING.md,
    },
    rowIcon: {
      width: 32,
      height: 32,
      borderRadius: BORDER_RADIUS.small,
      backgroundColor: colours.background,
      alignItems: "center",
      justifyContent: "center",
    },
    rowText: {
      flex: 1,
    },
    rowName: {
      fontSize: TYPOGRAPHY.bodyMedium.fontSize,
      fontWeight: "600",
      color: colours.text,
    },
    rowDate: {
      fontSize: TYPOGRAPHY.bodySmall.fontSize,
      color: colours.idleText ?? colours.text,
      marginTop: 2,
    },
    deleteBtn: {
      padding: SPACING.xs,
    },
    saveSection: {
      paddingHorizontal: SPACING.lg,
      paddingVertical: SPACING.sm,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    saveBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.sm,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      borderRadius: BORDER_RADIUS.medium,
      borderWidth: 1,
      borderColor: colours.primary,
      backgroundColor: colours.primary + "12",
    },
    saveBtnSaved: {
      borderColor: "#4caf50",
      backgroundColor: "#4caf5012",
    },
    saveBtnLabel: {
      fontSize: TYPOGRAPHY.bodySmall.fontSize,
      fontWeight: "600" as const,
      color: colours.primary,
    },
    saveBtnLabelSaved: {
      color: "#4caf50",
    },
    syncSection: {
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.sm,
    },
    syncSeparator: {
      height: 1,
      backgroundColor: colours.border,
      marginBottom: SPACING.md,
    },
    syncTitle: {
      fontSize: TYPOGRAPHY.caption.fontSize,
      fontWeight: "600" as const,
      color: colours.idleText ?? colours.text,
      textTransform: "uppercase" as const,
      letterSpacing: 0.5,
      marginBottom: SPACING.sm,
    },
    syncRow: {
      flexDirection: "row",
      gap: SPACING.sm,
      flexWrap: "wrap" as const,
    },
    syncBtn: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.xs,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      borderRadius: BORDER_RADIUS.medium,
      borderWidth: 1,
      borderColor: colours.primary,
      minWidth: 140,
    },
    syncBtnDisabled: {
      opacity: 0.5,
    },
    syncBtnLabel: {
      fontSize: TYPOGRAPHY.bodySmall.fontSize,
      fontWeight: "600" as const,
      color: colours.primary,
    },
    emptyContainer: {
      alignItems: "center",
      paddingVertical: SPACING.xl * 2,
      paddingHorizontal: SPACING.xl,
      gap: SPACING.sm,
    },
    emptyText: {
      fontSize: TYPOGRAPHY.bodyMedium.fontSize,
      fontWeight: "600",
      color: colours.text,
    },
    emptySubtext: {
      fontSize: TYPOGRAPHY.bodySmall.fontSize,
      color: colours.idleText ?? colours.text,
      textAlign: "center",
    },
  });

export default LoadTemplateModal;
