import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import { useBarcodeCropSave } from "./useBarcodeCropSave";
import {
  CropBarcodeMode,
  selectCropBarcodes,
  TitleBarcodes,
} from "./barcodeCrop";
import { MAX_RESULTS_BY_BARCODES } from "../../api/results";

type BulkCropFormProps = {
  titles: TitleBarcodes[];
  itemNoun?: "title" | "author";
  onOpenedInHarvest: () => void;
};

const BulkCropForm: React.FC<BulkCropFormProps> = ({
  titles,
  itemNoun = "title",
  onOpenedInHarvest,
}) => {
  const { colours } = useTheme();
  const styles = useMemo(() => createStyles(colours), [colours]);
  const modeOptions: { value: CropBarcodeMode; label: string }[] = [
    { value: "all", label: "All barcodes" },
    { value: "onePerTitle", label: `One per ${itemNoun}` },
  ];
  const { createCrop, phase, openAfterSaving } = useBarcodeCropSave();
  const [cropName, setCropName] = useState(
    () => `Selected titles ${new Date().toLocaleDateString()}`,
  );
  const [mode, setMode] = useState<CropBarcodeMode>("all");
  const [openInHarvest, setOpenInHarvest] = useState(openAfterSaving);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const busy = phase !== null;
  const phaseLabel = phase === "fetching" ? "Fetching items…" : "Saving crop…";
  const barcodes = useMemo(() => selectCropBarcodes(titles, mode), [titles, mode]);

  const handleCreate = async () => {
    setError(null);
    setMessage(null);
    try {
      const { missingCount } = await createCrop({ barcodes, name: cropName, openInHarvest });
      if (openInHarvest) {
        onOpenedInHarvest();
        return;
      }
      const missingNote = missingCount > 0
        ? ` ${missingCount} barcode${missingCount === 1 ? " was" : "s were"} not found and left out.`
        : "";
      setMessage(`Saved "${cropName.trim()}".${missingNote}`);
    } catch (err) {
      console.error("Could not create crop from selected titles:", err);
      setError(err instanceof Error ? err.message : "Could not create the crop. Please try again.");
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>
        {titles.length} {itemNoun}{titles.length === 1 ? "" : "s"} selected
      </Text>
      <ScrollView style={styles.titleList}>
        {titles.map(({ category, itemBarcodes }) => (
          <Text key={category} style={styles.titleText} numberOfLines={1}>
            {category} ({itemBarcodes.length})
          </Text>
        ))}
      </ScrollView>
      <Text style={styles.label}>Barcodes</Text>
      <View style={styles.modeRow}>
        {modeOptions.map((option) => {
          const selected = mode === option.value;
          return (
            <TouchableOpacity
              key={option.value}
              style={[styles.modeOption, selected && styles.modeOptionSelected]}
              onPress={() => !busy && setMode(option.value)}
              disabled={busy}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled: busy }}
            >
              <Text style={styles.modeOptionText}>{option.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <Text style={styles.statusText}>
        {barcodes.length} barcode{barcodes.length === 1 ? "" : "s"} will be included
        {barcodes.length > MAX_RESULTS_BY_BARCODES ? " (over the limit)" : ""}.
      </Text>
      <Text style={styles.label}>Crop name</Text>
      <TextInput
        style={styles.input}
        value={cropName}
        onChangeText={setCropName}
        editable={!busy}
        placeholderTextColor={colours.idleText}
        accessibilityLabel="Crop name"
      />
      <TouchableOpacity
        style={styles.checkboxRow}
        onPress={() => !busy && setOpenInHarvest((value) => !value)}
        activeOpacity={0.7}
        disabled={busy}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: openInHarvest, disabled: busy }}
      >
        <View style={[styles.checkbox, openInHarvest && styles.checkboxChecked]}>
          {openInHarvest && <Ionicons name="checkmark" size={16} color={colours.text} />}
        </View>
        <Text style={styles.checkboxLabel}>Open crop in Harvest after saving</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.button, (busy || barcodes.length === 0) && styles.buttonDisabled]}
        onPress={() => { void handleCreate(); }}
        disabled={busy || barcodes.length === 0}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>Create as crop</Text>
      </TouchableOpacity>
      {busy && (
        <View style={styles.statusRow}>
          <ActivityIndicator size="small" color={colours.text} />
          <Text style={styles.statusText}>{phaseLabel}</Text>
        </View>
      )}
      {error && <Text style={styles.errorText}>{error}</Text>}
      {message && <Text style={styles.statusText}>{message}</Text>}
    </View>
  );
};

const createStyles = (colours: ReturnType<typeof useTheme>["colours"]) =>
  StyleSheet.create({
    container: {
      padding: 12,
      gap: 8,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colours.border,
    },
    label: { color: colours.text, fontSize: 12, fontWeight: "600" },
    titleList: { maxHeight: 120 },
    titleText: { color: colours.text, fontSize: 13, paddingVertical: 2 },
    modeRow: { flexDirection: "row", gap: 8 },
    modeOption: {
      flex: 1,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 6,
      paddingVertical: 8,
      alignItems: "center",
    },
    modeOptionSelected: { borderColor: colours.primary, backgroundColor: "rgba(76, 175, 80, 0.2)" },
    modeOptionText: { color: colours.text, fontSize: 13 },
    input: {
      color: colours.text,
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 6,
      paddingHorizontal: 10,
      paddingVertical: 8,
      fontSize: 14,
    },
    checkboxRow: { flexDirection: "row", alignItems: "center", gap: 8 },
    checkbox: {
      width: 20,
      height: 20,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 4,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colours.panelBackground,
    },
    checkboxChecked: { borderColor: colours.primary },
    checkboxLabel: { color: colours.text, fontSize: 14 },
    button: {
      backgroundColor: colours.primary,
      borderRadius: 6,
      paddingVertical: 10,
      alignItems: "center",
    },
    buttonDisabled: { opacity: 0.5 },
    buttonText: { color: "#fff", fontWeight: "600", fontSize: 14 },
    statusRow: { flexDirection: "row", alignItems: "center", gap: 8 },
    statusText: { color: colours.text, fontSize: 13 },
    errorText: { color: colours.warning, fontSize: 13 },
  });

export default BulkCropForm;
