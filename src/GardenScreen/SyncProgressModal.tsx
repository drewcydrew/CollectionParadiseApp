import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { lightColours } from "../styles/colours";
import { useTheme } from "../context/ThemeContext";

interface SyncProgressModalProps {
  visible: boolean;
  phase: "downloading" | "uploading";
  downloadProgress: { current: number; total: number };
  uploadProgress: { current: number; total: number };
  gardenName?: string;
}

const SyncProgressModal: React.FC<SyncProgressModalProps> = ({
  visible,
  phase,
  downloadProgress,
  uploadProgress,
  gardenName,
}) => {
  const { colours } = useTheme();
  const s = styles(colours);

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

  const title = gardenName ? `Syncing "${gardenName}"` : "Syncing...";

  // Render as an absolutely-positioned overlay rather than a React Native Modal.
  // On iOS, transparent Modals that toggle visible rapidly (e.g. download → upload
  // phase handoff) can enter a broken state where the backdrop stays active but
  // the content disappears, leaving the screen unresponsive. An absolute View
  // is rendered entirely within the React Native layer and is not subject to the
  // native modal animation pipeline.
  if (!visible) return null;

  return (
    <View style={s.overlay}>
      <View style={s.dialog}>
        <Text style={s.title}>{title}</Text>

        {/* Download row */}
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

        {/* Upload row */}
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
    </View>
  );
};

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

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    overlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: "rgba(0,0,0,0.5)",
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
      // zIndex ensures the overlay sits above sibling Views (ScrollView, buttons).
      // Native Modals rendered by ConfirmationModal etc. are always above this.
      zIndex: 999,
    },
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

export default SyncProgressModal;
