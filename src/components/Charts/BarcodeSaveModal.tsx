import React, { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { useSettings } from "../../context/EndpointSettings";
import { useSaveCropPreferences } from "../../context/SaveCropPreferencesContext";
import SaveCropModal from "../SaveCropModal";
import { useBarcodeCropSave } from "./useBarcodeCropSave";
import { CropBarcodeMode, reasonsByBarcode, selectCropBarcodes, TitleBarcodes } from "./barcodeCrop";
import { MAX_RESULTS_BY_BARCODES } from "../../api/results";
import { DEFAULT_CROP_TYPE } from "../../utils/cropType";
import {
  describeMissingItems,
  exportItemsAsSpreadsheet,
  formatExportProgress,
  isExportCancelled,
} from "../../utils/itemSpreadsheetExport";

type BarcodeSaveModalProps = {
  visible: boolean;
  onClose: () => void;
  title: string;
  /** The rows to save; each row's `reason` fills the spreadsheet's Reason column. Several rows offer "All barcodes / One per title". */
  titles: TitleBarcodes[];
  itemNoun?: "title" | "author";
  /** Starting crop and file name, before the date is added. */
  defaultName: string;
};

const SUMMARY_TITLE_LIMIT = 3;

const plural = (count: number, noun: string) => `${count.toLocaleString()} ${noun}${count === 1 ? "" : "s"}`;

/** Saves the barcodes of chart table rows as a crop, or exports them as a spreadsheet. */
const BarcodeSaveModal: React.FC<BarcodeSaveModalProps> = ({
  visible,
  onClose,
  title,
  titles,
  itemNoun = "title",
  defaultName,
}) => {
  const { colours } = useTheme();
  const styles = useMemo(() => createStyles(colours), [colours]);
  const { serverlessUrl } = useSettings();
  const {
    openAfterSaving,
    setOpenAfterSaving,
    spreadsheetFormat,
    setSpreadsheetFormat,
  } = useSaveCropPreferences();
  const { createCrop, phase } = useBarcodeCropSave();
  const [name, setName] = useState("");
  const [cropType, setCropType] = useState(DEFAULT_CROP_TYPE);
  const [mode, setMode] = useState<CropBarcodeMode>("all");
  const [error, setError] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [exportProgress, setExportProgress] = useState<string | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  // Stop an export still running when the screen goes away.
  useEffect(() => () => exportAbortRef.current?.abort(), []);

  useEffect(() => {
    if (!visible) return;
    setName(`${defaultName} ${new Date().toLocaleDateString()}`);
    setCropType(DEFAULT_CROP_TYPE);
    setMode("all");
    setError(null);
    setNotice(null);
    // Only reset when the dialog opens, not while it is in use.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const barcodes = useMemo(() => selectCropBarcodes(titles, mode), [titles, mode]);
  const busy = phase !== null || isExporting;
  const showModeChoice = titles.length > 1;

  const summaryText = useMemo(() => {
    const shown = titles
      .slice(0, SUMMARY_TITLE_LIMIT)
      .map(({ category, itemBarcodes }) => `${category} (${itemBarcodes.length})`);
    const more = titles.length - shown.length;
    return `${plural(titles.length, itemNoun)}: ${shown.join(", ")}${more > 0 ? ` +${more} more` : ""}`;
  }, [titles, itemNoun]);

  const cropUnavailableReason = barcodes.length > MAX_RESULTS_BY_BARCODES
    ? `Crops are limited to ${MAX_RESULTS_BY_BARCODES.toLocaleString()} items (this selection has ${barcodes.length.toLocaleString()}). Save it as a spreadsheet instead.`
    : barcodes.length === 0
      ? "There are no barcodes to save."
      : null;

  const handleClose = () => {
    if (!busy) onClose();
  };

  const handleSaveCrop = async () => {
    if (busy || cropUnavailableReason) return;
    setError(null);
    try {
      const { missingCount } = await createCrop({
        barcodes,
        name,
        openInHarvest: openAfterSaving,
        cropType,
      });
      onClose();
      if (missingCount > 0) {
        const message = `Saved "${name.trim()}". ${plural(missingCount, "barcode")} ${missingCount === 1 ? "was" : "were"} not found and left out.`;
        if (Platform.OS === "web") window.alert(message);
        else Alert.alert("Crop saved", message);
      }
    } catch (err) {
      console.error("Could not create crop from table rows:", err);
      setError(err instanceof Error ? err.message : "Could not create the crop. Please try again.");
    }
  };

  const handleExport = async () => {
    if (busy) return;
    if (!serverlessUrl) {
      setError("No server is configured. Select a server and try again.");
      return;
    }
    const controller = new AbortController();
    exportAbortRef.current = controller;
    setError(null);
    setNotice(null);
    setExportProgress(null);
    setIsExporting(true);
    try {
      const result = await exportItemsAsSpreadsheet({
        serverlessUrl,
        barcodes,
        reasons: reasonsByBarcode(titles),
        name: name.trim() || defaultName,
        format: spreadsheetFormat,
        signal: controller.signal,
        onProgress: (done, total) => setExportProgress(formatExportProgress(done, total)),
      });
      const missing = describeMissingItems(result);
      if (missing) setNotice(missing);
      else onClose();
    } catch (err) {
      if (isExportCancelled(err)) {
        setNotice("Export cancelled.");
        return;
      }
      console.error("Could not export table rows:", err);
      setError(err instanceof Error ? err.message : "Could not export the items. Please try again.");
    } finally {
      if (exportAbortRef.current === controller) exportAbortRef.current = null;
      setExportProgress(null);
      setIsExporting(false);
    }
  };

  const modeOptions: { value: CropBarcodeMode; label: string }[] = [
    { value: "all", label: "All barcodes" },
    { value: "onePerTitle", label: `One per ${itemNoun}` },
  ];

  const options = (
    <View>
      {showModeChoice && (
        <>
          <Text style={styles.label}>Barcodes</Text>
          <View style={styles.modeRow} accessibilityRole="radiogroup">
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
        </>
      )}
      <Text style={styles.countText}>{plural(barcodes.length, "barcode")} will be included.</Text>
    </View>
  );

  return (
    <SaveCropModal
      visible={visible}
      title={title}
      summaryText={summaryText}
      cropName={name}
      onCropNameChange={setName}
      cropType={cropType}
      onCropTypeChange={setCropType}
      openAfterSaving={openAfterSaving}
      onOpenAfterSavingChange={(value) => { void setOpenAfterSaving(value); }}
      isFetching={phase === "fetching"}
      isSaving={phase === "saving"}
      fetchingLabel="Fetching items…"
      errorText={error}
      noticeText={notice}
      options={options}
      saveDisabledReason={cropUnavailableReason}
      onConfirm={() => { void handleSaveCrop(); }}
      onCancel={handleClose}
      spreadsheet={{
        format: spreadsheetFormat,
        onFormatChange: (format) => { void setSpreadsheetFormat(format); },
        onExport: () => { void handleExport(); },
        isExporting,
        exportingLabel: exportProgress ?? undefined,
        onCancelExport: () => exportAbortRef.current?.abort(),
      }}
    />
  );
};

const createStyles = (colours: ReturnType<typeof useTheme>["colours"]) =>
  StyleSheet.create({
    label: {
      fontSize: 13,
      fontWeight: "500",
      color: colours.text,
      marginBottom: 8,
    },
    modeRow: {
      flexDirection: "row",
      gap: 8,
      marginBottom: 8,
    },
    modeOption: {
      flex: 1,
      alignItems: "center",
      paddingVertical: 8,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 6,
    },
    modeOptionSelected: {
      borderColor: colours.primary,
      backgroundColor: colours.panelBackground,
    },
    modeOptionText: {
      fontSize: 13,
      color: colours.text,
    },
    countText: {
      fontSize: 12,
      color: colours.idleText,
      marginBottom: 8,
    },
  });

export default BarcodeSaveModal;
