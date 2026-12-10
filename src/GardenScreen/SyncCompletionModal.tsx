/**
 * @deprecated SyncCompletionModal is superseded by SyncResultModal (SyncResultModal.tsx).
 *
 * SyncResultModal is wired up to GardenScreen and DatabaseActionsPanel and provides
 * full per-crop expandable detail sections (LOCAL / DATABASE book counts, metadata changes,
 * added/updated/deleted/unchanged/removed collapsible groups).
 *
 * This file is retained for reference only. Do NOT connect it to new call sites.
 * See GardenScreen.tsx and SyncResultModal.tsx for the active implementation.
 */
import React from "react";
import { View, Text, StyleSheet, TouchableOpacity, Modal } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { lightColours } from "../styles/colours";
import { useTheme } from "../context/ThemeContext";
import { SyncStatus } from "../context/SavedCropsTypes";

interface SyncCompletionModalProps {
  visible: boolean;
  syncStatus: SyncStatus;
  operation: "sync" | "reset" | null;
  onClose: () => void;
}

const SyncCompletionModal: React.FC<SyncCompletionModalProps> = ({
  visible,
  syncStatus,
  operation,
  onClose,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const getCompletionContent = () => {
    if (syncStatus.error) {
      return {
        title: "Sync Error",
        message: syncStatus.error,
        icon: "alert-circle",
        iconColor: colours.warning,
      };
    }

    // Success completion
    const completionMessage = getCompletionMessage();
    return {
      title: operation === "reset" ? "Reset Complete" : "Sync Complete",
      message: completionMessage,
      icon: "checkmark-circle",
      iconColor: colours.primary,
    };
  };

  const getCompletionMessage = () => {
    if (operation === "reset") {
      if (syncStatus.progress) {
        const { remoteCrops } = syncStatus.progress;
        return `Reset complete: Downloaded ${remoteCrops} crops from cloud storage.`;
      }
      return "Local changes have been reset to match the online version.";
    }

    // Show detailed completion summary for sync
    if (syncStatus.progress) {
      const {
        addedToRemote,
        addedToLocal,
        updatedOnRemote,
        updatedOnLocal,
        oversizedCount,
      } = syncStatus.progress;

      // All counts now exclude deleted crops
      const totalActiveCrops = syncStatus.progress.totalCrops || 0;

      if (totalActiveCrops === 0) {
        return "Garden data synchronized successfully (no crops).";
      }

      // Check if any actual changes occurred
      const hasChanges =
        addedToRemote > 0 ||
        addedToLocal > 0 ||
        updatedOnRemote > 0 ||
        updatedOnLocal > 0;

      if (!hasChanges && oversizedCount === 0) {
        return `Sync complete: ${totalActiveCrops} crops checked, no changes needed.`;
      }

      // Build detailed summary
      const operations = [];
      if (addedToRemote > 0) operations.push(`${addedToRemote} uploaded`);
      if (addedToLocal > 0) operations.push(`${addedToLocal} downloaded`);
      if (updatedOnRemote > 0)
        operations.push(`${updatedOnRemote} updated remotely`);
      if (updatedOnLocal > 0)
        operations.push(`${updatedOnLocal} updated locally`);

      let message = hasChanges
        ? `Sync complete: ${operations.join(", ")}.`
        : "Sync complete.";
      message += ` Total: ${totalActiveCrops} crops.`;

      if (oversizedCount > 0) {
        message += `\n\nNote: ${oversizedCount} crop${oversizedCount > 1 ? "s" : ""} exceeded the 1000 book limit and ${oversizedCount > 1 ? "were" : "was"} not synced.`;
      }

      return message;
    }

    return "Garden data has been synchronized successfully.";
  };

  const modalContent = getCompletionContent();

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={themedStyles.modalOverlay}>
        <View style={themedStyles.completionDialog}>
          <View style={themedStyles.iconContainer}>
            <Ionicons
              name={modalContent.icon as any}
              size={48}
              color={modalContent.iconColor}
            />
          </View>

          <Text style={themedStyles.title}>{modalContent.title}</Text>

          <Text style={themedStyles.message}>{modalContent.message}</Text>

          {/* Show subtle indicator for oversized crops */}
          {!syncStatus.error &&
            syncStatus.progress &&
            syncStatus.progress.oversizedCount > 0 && (
              <Text style={themedStyles.oversizedIndicator}>
                ({syncStatus.progress.oversizedCount} crop
                {syncStatus.progress.oversizedCount > 1 ? "s" : ""} over 1000
                entries not synced)
              </Text>
            )}

          {/* Show detailed breakdown for successful sync */}
          {!syncStatus.error && syncStatus.progress && (
            <View style={themedStyles.detailsContainer}>
              {(syncStatus.progress.totalCrops || 0) > 0 && (
                <View style={themedStyles.statsContainer}>
                  {/* Stats Header */}
                  <Text style={themedStyles.statsTitle}>Sync Results</Text>

                  {/* Stats Table */}
                  <View style={themedStyles.statsTable}>
                    {/* Table Header */}
                    <View style={themedStyles.tableHeaderRow}>
                      <Text style={themedStyles.tableHeaderCell}>Location</Text>
                      <Text style={themedStyles.tableHeaderCell}>Added</Text>
                      <Text style={themedStyles.tableHeaderCell}>Updated</Text>
                    </View>

                    {/* Local Row */}
                    <View style={themedStyles.tableRow}>
                      <Text style={themedStyles.tableCellLabel}>Local</Text>
                      <Text style={themedStyles.tableCell}>
                        {syncStatus.progress.addedToLocal}
                      </Text>
                      <Text style={themedStyles.tableCell}>
                        {syncStatus.progress.updatedOnLocal}
                      </Text>
                    </View>

                    {/* Remote Row */}
                    <View style={themedStyles.tableRow}>
                      <Text style={themedStyles.tableCellLabel}>Remote</Text>
                      <Text style={themedStyles.tableCell}>
                        {syncStatus.progress.addedToRemote}
                      </Text>
                      <Text style={themedStyles.tableCell}>
                        {syncStatus.progress.updatedOnRemote}
                      </Text>
                    </View>
                  </View>

                  {/* Summary Text */}
                  <View style={themedStyles.summaryContainer}>
                    <Text style={themedStyles.summaryText}>
                      Total crops processed:{" "}
                      {syncStatus.progress.totalCrops || 0}
                    </Text>
                    {syncStatus.progress.conflictsResolved > 0 && (
                      <Text style={themedStyles.summaryText}>
                        Conflicts resolved:{" "}
                        {syncStatus.progress.conflictsResolved} (
                        {syncStatus.progress.localWins} local wins,{" "}
                        {syncStatus.progress.remoteWins} remote wins)
                      </Text>
                    )}
                  </View>
                </View>
              )}
            </View>
          )}

          {syncStatus.lastSynced && !syncStatus.error && (
            <Text style={themedStyles.lastSyncText}>
              Last synced: {syncStatus.lastSynced.toLocaleTimeString()}
            </Text>
          )}

          <TouchableOpacity style={themedStyles.closeButton} onPress={onClose}>
            <Text style={themedStyles.closeButtonText}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
    },
    completionDialog: {
      backgroundColor: colours.panelBackground,
      borderRadius: 16,
      padding: 20,
      width: "100%",
      maxWidth: 400, // Reduced from 600 to fit mobile screens
      alignItems: "center",
      borderWidth: 2,
      borderColor: colours.border,
    },
    iconContainer: {
      marginBottom: 16,
      height: 60,
      width: 60,
      alignItems: "center",
      justifyContent: "center",
    },
    title: {
      fontSize: 20,
      fontWeight: "bold",
      color: colours.text,
      marginBottom: 12,
      textAlign: "center",
    },
    message: {
      fontSize: 16,
      color: colours.text,
      lineHeight: 22,
      marginBottom: 16,
      textAlign: "center",
    },
    oversizedIndicator: {
      fontSize: 12,
      color: colours.idleText,
      marginTop: -8,
      marginBottom: 16,
      textAlign: "center",
      fontStyle: "italic",
    },
    detailsContainer: {
      width: "100%",
      marginBottom: 12,
    },
    statsContainer: {
      width: "100%",
    },
    statsTitle: {
      fontSize: 16,
      fontWeight: "bold",
      color: colours.text,
      marginBottom: 8,
      textAlign: "center",
    },
    statsTable: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      overflow: "hidden",
      marginBottom: 8,
      width: "100%",
    },
    tableHeaderRow: {
      flexDirection: "row",
      backgroundColor: colours.background,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      paddingVertical: 6,
      paddingHorizontal: 8,
    },
    tableRow: {
      flexDirection: "row",
      backgroundColor: colours.panelBackground,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      paddingVertical: 6,
      paddingHorizontal: 8,
    },
    tableHeaderCell: {
      flex: 1,
      fontSize: 12,
      fontWeight: "bold",
      color: colours.text,
      textAlign: "center",
      paddingHorizontal: 2,
    },
    tableCellLabel: {
      flex: 1.2,
      fontSize: 13,
      color: colours.text,
      textAlign: "left",
      fontWeight: "500",
    },
    tableCell: {
      flex: 1,
      fontSize: 13,
      color: colours.text,
      textAlign: "center",
      paddingHorizontal: 2,
    },
    summaryContainer: {
      marginTop: 8,
      paddingTop: 8,
      borderTopWidth: 1,
      borderTopColor: colours.border,
      width: "100%",
    },
    summaryText: {
      fontSize: 13,
      color: colours.idleText,
      textAlign: "center",
      marginBottom: 4,
      lineHeight: 18,
    },
    operationBreakdown: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "center",
      gap: 8,
      marginTop: 8,
    },
    operationText: {
      fontSize: 11,
      color: colours.idleText,
      backgroundColor: colours.border,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 10,
    },
    deletedText: {
      color: colours.warning,
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.warning,
    },
    lastSyncText: {
      fontSize: 12,
      color: colours.idleText,
      marginBottom: 12,
      textAlign: "center",
    },
    closeButton: {
      backgroundColor: colours.primary,
      paddingVertical: 12,
      paddingHorizontal: 24,
      borderRadius: 8,
      minWidth: 100,
      alignItems: "center",
      marginTop: 8,
    },
    closeButtonText: {
      color: colours.background,
      fontWeight: "bold",
      fontSize: 16,
    },
  });

export default SyncCompletionModal;
