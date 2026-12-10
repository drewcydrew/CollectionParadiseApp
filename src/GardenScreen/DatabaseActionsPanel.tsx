import React, { useState } from "react";
import {
  View,
  StyleSheet,
  Platform,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Panel from "../components/Panel";
import Button from "../components/Button";
import { useTheme } from "../context/ThemeContext";
import { useUser } from "../context/UserContext";
import { useGarden } from "../context/garden/GardenContext";
import { lightColours } from "../styles/colours";

interface DatabaseActionsPanelProps {
  onDownload: (silent?: boolean) => Promise<any>;
  onUpload: (silent?: boolean) => Promise<any>;
  onSilentSync?: () => Promise<void>;
  onForceUpload?: (silent?: boolean) => Promise<any>;
  isDownloading: boolean;
  isUploading: boolean;
  /** Set to true while a garden switch is in progress so sync cannot start mid-transition. */
  isGardenLoading?: boolean;
  downloadProgress?: { current: number; total: number };
  uploadProgress?: { current: number; total: number };
  uploadStatusText?: string;
  onOpenGardenSelector?: () => void;
  onRequestAccountAccess?: () => void;
  onSyncComplete?: (downloadResult: any, uploadResult: any) => void;
}

/**
 * DatabaseActionsPanel Component
 *
 * A panel for managing database operations (download, upload, change garden, create garden).
 *
 * Gardens created through this panel are LOCAL-FIRST and DATABASE-BACKED:
 * - Created in local SQLite storage immediately
 * - Do NOT sync to Firebase (Firebase is deprecated)
 * - Sync to online database only when user explicitly uploads
 *
 * This is the preferred way to create new gardens going forward.
 */
const DatabaseActionsPanel: React.FC<DatabaseActionsPanelProps> = ({
  onDownload,
  onUpload,
  onSilentSync,
  onForceUpload,
  isDownloading,
  isUploading,
  isGardenLoading = false,
  downloadProgress,
  uploadProgress,
  uploadStatusText,
  onOpenGardenSelector,
  onRequestAccountAccess,
  onSyncComplete,
}) => {
  const { colours, showSyncModal, displayCreatedBy } = useTheme();
  const themedStyles = styles(colours);
  const { user } = useUser();
  const { activeGardenId, gardens: localGardens } = useGarden();
  const [isSyncing, setIsSyncing] = useState(false);
  const [isSilentSyncing, setIsSilentSyncing] = useState(false);
  const [isForcingUpload, setIsForcingUpload] = useState(false);

  const currentGarden = localGardens.find(
    (garden) => garden.id === activeGardenId,
  );
  const currentGardenName = currentGarden?.name || activeGardenId || "Garden";
  const creatorName = String(currentGarden?.createdByName || "").trim();
  const creatorId = String(currentGarden?.createdBy || "").trim();
  const ownerId = String(currentGarden?.ownedBy || "").trim();
  const creatorLabel = creatorName || creatorId || ownerId;
  const currentGardenHeading =
    displayCreatedBy && creatorLabel
      ? `${currentGardenName} · ${creatorLabel}`
      : currentGardenName;

  const silentSyncBusy =
    isSilentSyncing || isDownloading || isUploading || isGardenLoading;
  const currentProgress = isDownloading ? downloadProgress : uploadProgress;
  const hasProgressTotal = (currentProgress?.total ?? 0) > 0;
  const progressCurrent = Math.min(
    currentProgress?.current ?? 0,
    currentProgress?.total ?? 0,
  );
  const silentSyncLabel = hasProgressTotal
    ? `Syncing ${progressCurrent}/${currentProgress?.total ?? 0} crops`
    : "Syncing...";

  const handleSyncPress = async () => {
    // TEMP (anonymous release): allow unsigned users to run sync.
    // Restore this guard when login-gated sync is re-enabled.
    // if (!user) {
    //   const message =
    //     "Sign in or create an account to upload your garden, share it with others, and access it on other devices.";

    //   if (Platform.OS === "web") {
    //     window.alert(message);
    //   } else {
    //     Alert.alert("Sign In Required", message);
    //   }

    //   onRequestAccountAccess?.();
    //   return;
    // }

    if (showSyncModal) {
      await handleSync();
    } else {
      await handleSilentSync();
    }
  };

  const handleForceUpload = async () => {
    if (!onForceUpload) {
      return;
    }

    const confirmMessage =
      "Force upload all crops?\n\nThis will upload ALL crops and books to the database, ignoring dirty flags. Use this when migrating data from Firebase or when crops aren't being detected as changed.";

    const confirmed =
      Platform.OS === "web"
        ? window.confirm(confirmMessage)
        : await new Promise<boolean>((resolve) => {
            Alert.alert("Force Upload", confirmMessage, [
              {
                text: "Cancel",
                style: "cancel",
                onPress: () => resolve(false),
              },
              {
                text: "Force Upload",
                style: "destructive",
                onPress: () => resolve(true),
              },
            ]);
          });

    if (!confirmed) {
      return;
    }

    setIsForcingUpload(true);
    try {
      await onForceUpload(false);
    } catch (error) {
      console.error("[DatabaseActionsPanel] Error during force upload:", error);
      if (Platform.OS === "web") {
        alert("An error occurred during force upload.");
      } else {
        Alert.alert(
          "Force Upload Error",
          "An error occurred during force upload.",
        );
      }
    } finally {
      setIsForcingUpload(false);
    }
  };

  const handleSync = async () => {
    setIsSyncing(true);
    let downloadResult: any;
    let uploadResult: any;

    try {
      // Call both operations with silent mode to suppress individual notifications
      console.log("[DatabaseActionsPanel] Starting sync...");
      downloadResult = await onDownload(true);
      console.log(
        "[DatabaseActionsPanel] Download complete, starting upload...",
      );

      uploadResult = await onUpload(true);
      console.log("[DatabaseActionsPanel] Upload complete, showing results...");

      // Call the callback to show modal with combined results
      if (onSyncComplete) {
        onSyncComplete(downloadResult, uploadResult);
      }
    } catch (error) {
      console.error("[DatabaseActionsPanel] Error during sync:", error);
      if (Platform.OS === "web") {
        alert("An error occurred during sync.");
      } else {
        Alert.alert("Sync Error", "An error occurred during sync.");
      }
    } finally {
      console.log(
        "[DatabaseActionsPanel] Sync cleanup - clearing isSyncing state",
      );
      setIsSyncing(false);
    }
  };

  const handleSilentSync = async () => {
    if (!onSilentSync) {
      return;
    }

    setIsSilentSyncing(true);
    try {
      await onSilentSync();
    } catch (error) {
      console.warn("[DatabaseActionsPanel] Silent sync failed:", error);
    } finally {
      setIsSilentSyncing(false);
    }
  };

  return (
    <Panel
      title="CURRENT GARDEN"
      summary={currentGardenHeading}
      headerAdornment={
        <Ionicons
          name="leaf-outline"
          size={18}
          color={colours.text}
          style={themedStyles.headerLeafIcon}
        />
      }
      headerActions={
        <View style={themedStyles.headerActions}>
          <Button
            label={
              isDownloading || isUploading ? silentSyncLabel : undefined
            }
            accessibilityLabel={
              isDownloading || isUploading
                ? silentSyncLabel
                : "Sync current garden"
            }
            icon="sync-outline"
            variant="neutral"
            size="sm"
            loading={isSyncing || isSilentSyncing || isDownloading || isUploading}
            style={themedStyles.headerSyncButton}
            onPress={handleSyncPress}
            disabled={
              isSyncing ||
              isSilentSyncing ||
              isDownloading ||
              isUploading ||
              isGardenLoading
            }
          />

          <Button
            label="Gardens"
            icon="leaf-outline"
            variant="secondary"
            size="sm"
            onPress={onOpenGardenSelector}
          />
        </View>
      }
    >
      <View />
    </Panel>
  );
};

const isWeb = Platform.OS === "web";
const webTextSize = (baseSize: number) => {
  if (!isWeb) return baseSize;
  if (baseSize >= 16) return baseSize + 3;
  if (baseSize >= 13) return baseSize + 2;
  return baseSize + 1.5;
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    headerLeafIcon: {
      marginRight: 8,
      opacity: 0.7,
    },
    headerActions: {
      flexDirection: "row",
      gap: 6,
      alignItems: "center",
    },
    headerSyncButton: {
      maxWidth: 180,
    },
    // individual tile button styles — kept for potential future use
    actionButtonsRow: {
      flexDirection: "row",
      gap: 6,
    },
    actionButton: {
      flex: 1,
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 1,
      borderRadius: 8,
      padding: 8,
      minHeight: 64,
      justifyContent: "center",
      alignItems: "center",
      ...(Platform.OS === "android" && {
        elevation: 1,
      }),
      ...(Platform.OS !== "web"
        ? {
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.05,
            shadowRadius: 2,
          }
        : null),
      ...(Platform.OS === "web" && {
        // @ts-ignore
        cursor: "pointer",
      }),
    },
    syncButtonHighlight: {
      backgroundColor: colours.primary, // Persian Teal — primary CTA highlight
      borderColor: colours.primary,
    },
    resetButtonStyle: {
      borderColor: colours.warning,
      borderWidth: 1.5,
    },
    compactButtonContent: {
      alignItems: "center",
      justifyContent: "center",
    },
    compactButtonLabel: {
      fontSize: webTextSize(12),
      fontWeight: "600",
      color: colours.text,
      marginTop: 4,
      textAlign: "center",
    },
    compactButtonSubtext: {
      fontSize: webTextSize(9),
      color: colours.text,
      opacity: 0.5,
      marginTop: 2,
      textAlign: "center",
      lineHeight: 11,
    },
    syncButtonLabel: {
      fontSize: webTextSize(12),
      fontWeight: "700",
      color: colours.background,
      marginTop: 4,
      textAlign: "center",
    },
    syncButtonSubtext: {
      fontSize: webTextSize(9),
      color: colours.background,
      opacity: 0.7,
      marginTop: 2,
      textAlign: "center",
      lineHeight: 11,
    },
    resetButtonLabelCompact: {
      fontSize: webTextSize(12),
      fontWeight: "600",
      color: colours.warning,
      marginTop: 4,
      textAlign: "center",
    },
    resetButtonSubtextCompact: {
      fontSize: webTextSize(9),
      color: colours.warning,
      opacity: 0.6,
      marginTop: 2,
      textAlign: "center",
      lineHeight: 11,
    },
    compactProgressIndicator: {
      marginTop: 4,
      paddingTop: 4,
    },
    compactProgressText: {
      fontSize: webTextSize(9),
      color: colours.text,
      fontWeight: "600",
      textAlign: "center",
      opacity: 0.6,
    },
    actionButtonDisabled: {
      opacity: 0.6,
    },
    // Full-width sync button matching modal confirm style
    syncButtonFull: {
      width: "100%",
      backgroundColor: colours.primary,
      borderRadius: 8,
      paddingVertical: 12,
      paddingHorizontal: 20,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      ...(Platform.OS === "android" && {
        elevation: 2,
      }),
      ...(Platform.OS !== "web"
        ? {
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.12,
            shadowRadius: 3,
          }
        : null),
      ...(Platform.OS === "web" && {
        // @ts-ignore
        cursor: "pointer",
      }),
    },
    syncButtonFullLabel: {
      fontSize: webTextSize(15),
      fontWeight: "700",
      color: colours.background,
    },
    buttonContent: {
      flexDirection: "row",
      alignItems: "center",
    },
    buttonTextContainer: {
      marginLeft: 12,
      flex: 1,
    },
    buttonLabel: {
      fontSize: webTextSize(14),
      fontWeight: "600",
      color: colours.text,
      marginBottom: 2,
    },
    buttonSubtext: {
      fontSize: webTextSize(11),
      color: colours.text,
      opacity: 0.6,
    },
    progressIndicator: {
      marginTop: 8,
      paddingTop: 8,
      borderTopWidth: 1,
      borderTopColor: colours.border,
    },
    progressText: {
      fontSize: webTextSize(12),
      color: colours.text,
      fontWeight: "600",
      textAlign: "center",
    },
    // Modal styles removed; garden selection now lives in GardenScreen.
    // Force Upload button styles
    secondaryActionsRow: {
      marginTop: 8,
      width: "100%",
    },
    forceUploadButton: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.warning,
      borderWidth: 1.5,
      borderStyle: "dashed",
      borderRadius: 8,
      padding: 10,
      alignItems: "center",
      justifyContent: "center",
      ...(Platform.OS === "android" && {
        elevation: 1,
      }),
      ...(Platform.OS !== "web"
        ? {
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.05,
            shadowRadius: 2,
          }
        : null),
      ...(Platform.OS === "web" && {
        // @ts-ignore
        cursor: "pointer",
      }),
    },
    forceUploadButtonContent: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    forceUploadButtonText: {
      fontSize: webTextSize(12),
      fontWeight: "600",
      color: colours.warning,
      textAlign: "center",
    },
  });

export default DatabaseActionsPanel;
