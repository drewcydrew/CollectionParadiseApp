import React from "react";
import { Modal, View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { lightColours } from "../styles/colours";
import { useTheme } from "../context/ThemeContext";
import { SyncResultModalContent, SyncResultDetails } from "./SyncResultModal";

// ─── PhaseRow ─────────────────────────────────────────────────────────────────
// Lifted inline from SyncProgressModal to avoid cross-file coupling.

interface PhaseRowProps {
  label: string;
  done: boolean;
  active: boolean;
  fraction: number;
  current: number;
  total: number;
  colours: typeof lightColours;
  s: ReturnType<typeof createStyles>;
}

const PhaseRow: React.FC<PhaseRowProps> = ({
  label,
  done,
  active,
  fraction,
  current,
  total,
  colours,
  s,
}) => {
  const pct = Math.max(0, Math.min(1, fraction)) * 100;
  const countText =
    total > 0 ? `${current} / ${total} crops` : active ? "Starting..." : "";

  return (
    <View style={[s.phaseRow, active && s.phaseRowActive]}>
      <View style={s.phaseHeader}>
        {done ? (
          <Ionicons name="checkmark-circle" size={20} color={colours.primary} />
        ) : active ? (
          <Ionicons name="sync" size={20} color={colours.primary} />
        ) : (
          <Ionicons name="ellipse-outline" size={20} color={colours.idleText} />
        )}
        <Text style={[s.phaseLabel, active && s.phaseLabelActive]}>
          {label}
        </Text>
      </View>
      <View style={s.bar}>
        <View style={[s.barFill, { width: `${pct}%` as any }]} />
      </View>
      {countText ? <Text style={s.countText}>{countText}</Text> : null}
    </View>
  );
};

// ─── UnifiedSyncModal ─────────────────────────────────────────────────────────

export interface UnifiedSyncModalProps {
  visible: boolean;
  /** Controls whether the progress rows or the result summary is displayed. */
  displayPhase: "progress" | "result";
  /** The currently active sync phase (drives which PhaseRow is highlighted). */
  syncPhase: "downloading" | "uploading";
  downloadProgress: { current: number; total: number };
  uploadProgress: { current: number; total: number };
  gardenName?: string;
  syncResultDetails: SyncResultDetails | null;
  /** Called when the user taps Close (only active in "result" phase). */
  onClose: () => void;
}

const UnifiedSyncModal: React.FC<UnifiedSyncModalProps> = ({
  visible,
  displayPhase,
  syncPhase,
  downloadProgress,
  uploadProgress,
  gardenName,
  syncResultDetails,
  onClose,
}) => {
  const { colours } = useTheme();
  const s = createStyles(colours);

  const downloadDone = displayPhase === "result" || syncPhase === "uploading";
  const uploadDone = displayPhase === "result";

  const downloadFraction =
    downloadProgress.total > 0
      ? downloadProgress.current / downloadProgress.total
      : downloadDone
        ? 1
        : 0;
  const uploadFraction =
    uploadProgress.total > 0
      ? uploadProgress.current / uploadProgress.total
      : 0;

  const title =
    displayPhase === "result"
      ? syncResultDetails?.type === "upload"
        ? "Upload Complete"
        : syncResultDetails?.type === "download"
          ? "Download Complete"
          : "Sync Complete"
      : gardenName
        ? `Syncing "${gardenName}"`
        : "Syncing...";

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={displayPhase === "result" ? onClose : () => {}}
    >
      <View style={s.overlay}>
        <View style={s.dialog}>
          <Text style={s.title}>{title}</Text>

          {displayPhase === "progress" ? (
            <>
              <PhaseRow
                label="Downloading from server"
                done={downloadDone}
                active={syncPhase === "downloading"}
                fraction={downloadFraction}
                current={downloadProgress.current}
                total={downloadProgress.total}
                colours={colours}
                s={s}
              />
              <PhaseRow
                label="Uploading to server"
                done={uploadDone}
                active={syncPhase === "uploading"}
                fraction={uploadFraction}
                current={uploadProgress.current}
                total={uploadProgress.total}
                colours={colours}
                s={s}
              />
            </>
          ) : (
            <>
              <SyncResultModalContent
                syncResultDetails={syncResultDetails}
                colours={colours}
              />
              <TouchableOpacity style={s.closeButton} onPress={onClose}>
                <Text style={s.closeButtonText}>Close</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
};

const createStyles = (colours: typeof lightColours) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.5)",
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
    },
    dialog: {
      backgroundColor: colours.panelBackground,
      borderRadius: 16,
      padding: 20,
      width: "100%",
      maxWidth: 500,
      borderWidth: 2,
      borderColor: colours.border,
    },
    title: {
      fontSize: 18,
      fontWeight: "700",
      color: colours.text,
      marginBottom: 20,
      textAlign: "center",
    },
    phaseRow: {
      marginBottom: 14,
      padding: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
      opacity: 0.6,
    },
    phaseRowActive: {
      opacity: 1,
      borderColor: colours.primary,
    },
    phaseHeader: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 8,
      gap: 8,
    },
    phaseLabel: {
      fontSize: 14,
      color: colours.idleText,
      fontWeight: "500",
    },
    phaseLabelActive: {
      color: colours.text,
      fontWeight: "600",
    },
    bar: {
      height: 6,
      backgroundColor: colours.border,
      borderRadius: 3,
      overflow: "hidden",
      marginBottom: 6,
    },
    barFill: {
      height: "100%",
      backgroundColor: colours.primary,
      borderRadius: 3,
    },
    countText: {
      fontSize: 12,
      color: colours.idleText,
      textAlign: "right",
    },
    closeButton: {
      backgroundColor: colours.primary,
      paddingVertical: 12,
      paddingHorizontal: 24,
      borderRadius: 8,
      alignItems: "center",
      marginTop: 16,
    },
    closeButtonText: {
      color: colours.background,
      fontWeight: "bold",
      fontSize: 16,
    },
  });

export default UnifiedSyncModal;
