/**
 * SyncModal
 *
 * A single overlay that covers both phases of a sync operation:
 *   1. Progress  — shows download / upload bars while work is in progress.
 *   2. Result    — shows the SyncResultModalContent summary after completion.
 *
 * Rendered as an absolutely-positioned View overlay (not a React Native Modal)
 * for the same reason as SyncProgressModal: transparent RN Modals that toggle
 * visible/hidden rapidly on iOS can leave the screen unresponsive due to the
 * native animation pipeline.  An absolute View lives entirely in the RN layer
 * and is not subject to that bug.
 */
import React from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { lightColours } from "../styles/colours";
import { useTheme } from "../context/ThemeContext";
import SyncResultModalContent from "./SyncResultModal";

// ─── PhaseRow (shared with progress view) ─────────────────────────────────────

const PhaseRow: React.FC<{
  label: string;
  done: boolean;
  active: boolean;
  fraction: number;
  current: number;
  total: number;
  colours: typeof lightColours;
  s: ReturnType<typeof styles>;
}> = ({ label, done, active, fraction, current, total, colours, s }) => {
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

// ─── Main component ───────────────────────────────────────────────────────────

interface SyncModalProps {
  /** True while a download or upload operation is actively running. */
  isProgressVisible: boolean;
  /** True after an operation completes and result details are ready. */
  isResultVisible: boolean;
  /** Which phase is currently active (drives progress bar labels / icons). */
  phase: "downloading" | "uploading" | null;
  downloadProgress: { current: number; total: number };
  uploadProgress: { current: number; total: number };
  gardenName?: string;
  /** The result object built by GardenScreen on sync completion. */
  resultDetails: any | null;
  /** Called when the user dismisses the result view. */
  onClose: () => void;
}

const SyncModal: React.FC<SyncModalProps> = ({
  isProgressVisible,
  isResultVisible,
  phase,
  downloadProgress,
  uploadProgress,
  gardenName,
  resultDetails,
  onClose,
}) => {
  const { colours } = useTheme();
  const s = styles(colours);

  if (!isProgressVisible && !isResultVisible) return null;

  const showResult = !isProgressVisible && isResultVisible;

  // ── Progress view helpers ──────────────────────────────────────────────────
  const progressTitle = gardenName ? `Syncing "${gardenName}"` : "Syncing...";
  const downloadDone = phase === "uploading";
  const downloadFraction =
    downloadProgress.total > 0
      ? downloadProgress.current / downloadProgress.total
      : phase === "uploading"
        ? 1
        : 0;
  const uploadFraction =
    uploadProgress.total > 0
      ? uploadProgress.current / uploadProgress.total
      : 0;

  // ── Result view helpers ────────────────────────────────────────────────────
  const resultTitle =
    resultDetails?.type === "upload"
      ? "Upload Complete"
      : resultDetails?.type === "download"
        ? "Download Complete"
        : "Sync Complete";

  return (
    <View style={s.overlay}>
      {/* ── Progress view ───────────────────────────────────────────────── */}
      {!showResult && (
        <View style={s.dialog}>
          <Text style={s.title}>{progressTitle}</Text>

          <PhaseRow
            label="Downloading from server"
            done={downloadDone}
            active={phase === "downloading"}
            fraction={downloadFraction}
            current={downloadProgress.current}
            total={downloadProgress.total}
            colours={colours}
            s={s}
          />

          <PhaseRow
            label="Uploading to server"
            done={false}
            active={phase === "uploading"}
            fraction={uploadFraction}
            current={uploadProgress.current}
            total={uploadProgress.total}
            colours={colours}
            s={s}
          />
        </View>
      )}

      {/* ── Result view ─────────────────────────────────────────────────── */}
      {showResult && (
        <View style={[s.dialog, s.resultDialog]}>
          <Text style={[s.title, s.resultTitle]}>{resultTitle}</Text>

          <ScrollView
            style={s.resultScroll}
            contentContainerStyle={s.resultScrollContent}
            showsVerticalScrollIndicator={true}
          >
            <SyncResultModalContent
              syncResultDetails={resultDetails}
              colours={colours}
            />
          </ScrollView>

          <View style={s.resultFooter}>
            <TouchableOpacity style={s.closeButton} onPress={onClose}>
              <Text style={s.closeButtonText}>OK</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    overlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: "rgba(0,0,0,0.5)",
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
      zIndex: 999,
    },
    // ── Shared dialog container ──────────────────────────────────────────────
    dialog: {
      backgroundColor: colours.panelBackground,
      borderRadius: 16,
      padding: 28,
      minWidth: 300,
      maxWidth: 420,
      width: "100%",
      borderWidth: 2,
      borderColor: colours.border,
    },
    // ── Result-specific overrides ────────────────────────────────────────────
    resultDialog: {
      padding: 0,
      maxHeight: "85%",
      flexShrink: 1,
    },
    resultTitle: {
      paddingTop: 24,
      paddingHorizontal: 24,
      marginBottom: 12,
    },
    resultScroll: {
      flexShrink: 1,
    },
    resultScrollContent: {
      paddingHorizontal: 20,
      paddingBottom: 8,
    },
    resultFooter: {
      padding: 16,
      borderTopWidth: 1,
      borderTopColor: colours.border,
    },
    closeButton: {
      backgroundColor: colours.primary,
      paddingVertical: 12,
      paddingHorizontal: 24,
      borderRadius: 8,
      alignItems: "center",
    },
    closeButtonText: {
      color: colours.background,
      fontWeight: "bold",
      fontSize: 16,
    },
    // ── Progress phase rows ──────────────────────────────────────────────────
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
  });

export default SyncModal;
