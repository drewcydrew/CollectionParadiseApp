import React, { useState, useEffect, useMemo } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";

export type ExportFormat = "html" | "png" | "csv";

const FORMAT_OPTIONS: { value: ExportFormat; label: string }[] = [
  { value: "png", label: "Image" },
  { value: "csv", label: "CSV" },
  { value: "html", label: "HTML" },
];

const FORMAT_EXTENSION: Record<ExportFormat, string> = {
  html: "html",
  png: "png",
  csv: "csv",
};

const CSV_PREVIEW_MAX_ROWS = 60;
const CSV_PREVIEW_MAX_COLS = 20;

function parseCsvRows(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];

    if (inQuotes) {
      if (ch === '"') {
        if (csv[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      continue;
    }

    if (ch === ",") {
      row.push(cell);
      cell = "";
      continue;
    }

    if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      continue;
    }

    if (ch === "\r") {
      if (csv[i + 1] === "\n") {
        i += 1;
      }
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      continue;
    }

    cell += ch;
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows;
}

/** Replace the file extension in a filename with a new one. */
function swapExtension(name: string, newExt: string): string {
  const dot = name.lastIndexOf(".");
  const base = dot >= 0 ? name.slice(0, dot) : name;
  return `${base}.${newExt}`;
}

export interface ExportOptionsModalProps {
  visible: boolean;
  onClose: () => void;
  /** Initial format shown when the modal opens. The user can change it inside the modal. */
  exportFormat: ExportFormat;
  /** Called whenever the user selects a different format inside the modal. */
  onFormatChange?: (format: ExportFormat) => void;
  initialFileName: string;
  onEmailExport: (
    email: string,
    fileName: string,
    format: ExportFormat,
  ) => Promise<void>;
  onDirectShare: (fileName: string, format: ExportFormat) => void;
  isLoading?: boolean;
  /** Return the exact CSV payload used for export. */
  getCsvPreview?: () => string;
  /** Optional override for copy behavior. */
  onCopyCsvPreview?: (csv: string) => Promise<void> | void;
  /** Maximum number of preview characters shown in the modal. */
  csvPreviewMaxChars?: number;
}

const ExportOptionsModal: React.FC<ExportOptionsModalProps> = ({
  visible,
  onClose,
  exportFormat,
  onFormatChange,
  initialFileName,
  onEmailExport,
  onDirectShare,
  isLoading = false,
  getCsvPreview,
  onCopyCsvPreview,
  csvPreviewMaxChars = 20000,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const [email, setEmail] = useState("");
  const [fileName, setFileName] = useState(initialFileName);
  const [selectedFormat, setSelectedFormat] =
    useState<ExportFormat>(exportFormat);
  const [copiedCsv, setCopiedCsv] = useState(false);

  // Reset state when the modal opens
  useEffect(() => {
    if (visible) {
      setSelectedFormat(exportFormat);
      setFileName(initialFileName);
      setCopiedCsv(false);
    }
  }, [visible, exportFormat, initialFileName]);

  useEffect(() => {
    if (!copiedCsv) return;
    const timer = setTimeout(() => setCopiedCsv(false), 1500);
    return () => clearTimeout(timer);
  }, [copiedCsv]);

  const handleFormatChange = (fmt: ExportFormat) => {
    setSelectedFormat(fmt);
    setFileName((prev) => swapExtension(prev, FORMAT_EXTENSION[fmt]));
    onFormatChange?.(fmt);
  };

  const handleDirectShare = () => {
    onDirectShare(fileName.trim() || initialFileName, selectedFormat);
  };

  const handleEmailExport = async () => {
    if (!email.includes("@") || isLoading) return;
    await onEmailExport(
      email.trim(),
      fileName.trim() || initialFileName,
      selectedFormat,
    );
    setEmail("");
  };

  const csvPreview = useMemo(() => {
    if (!visible || selectedFormat !== "csv") return null;
    try {
      const raw = (getCsvPreview?.() ?? "").trim();
      return raw.length > 0 ? raw : "CSV preview is empty.";
    } catch {
      return "CSV preview is unavailable right now.";
    }
  }, [visible, selectedFormat, getCsvPreview]);

  const csvPreviewDisplay = useMemo(() => {
    if (!csvPreview) return "";
    if (csvPreview.length <= csvPreviewMaxChars) return csvPreview;
    return `${csvPreview.slice(0, csvPreviewMaxChars)}\n\n... (preview truncated)`;
  }, [csvPreview, csvPreviewMaxChars]);

  const csvLineCount = useMemo(() => {
    if (!csvPreview) return 0;
    return csvPreview.split(/\r\n|\r|\n/).length;
  }, [csvPreview]);

  const csvTableData = useMemo(() => {
    if (!csvPreview || csvPreview === "CSV preview is empty.") {
      return {
        header: [] as string[],
        rows: [] as string[][],
        totalRows: 0,
        maxCols: 0,
        truncatedRows: false,
        truncatedCols: false,
      };
    }

    const parsed = parseCsvRows(csvPreviewDisplay);
    if (parsed.length === 0) {
      return {
        header: [] as string[],
        rows: [] as string[][],
        totalRows: 0,
        maxCols: 0,
        truncatedRows: false,
        truncatedCols: false,
      };
    }

    const maxCols = Math.max(...parsed.map((r) => r.length), 0);
    const visibleCols = Math.min(maxCols, CSV_PREVIEW_MAX_COLS);
    const visibleRows = parsed.slice(0, CSV_PREVIEW_MAX_ROWS);
    const header = Array.from({ length: visibleCols }, (_, idx) => {
      const value = parsed[0][idx];
      return value && value.trim().length > 0 ? value : `Column ${idx + 1}`;
    });
    const rows = visibleRows
      .slice(1)
      .map((r) =>
        Array.from({ length: visibleCols }, (_, idx) => r[idx] ?? ""),
      );

    return {
      header,
      rows,
      totalRows: Math.max(parsed.length - 1, 0),
      maxCols,
      truncatedRows: parsed.length > CSV_PREVIEW_MAX_ROWS,
      truncatedCols: maxCols > CSV_PREVIEW_MAX_COLS,
    };
  }, [csvPreview, csvPreviewDisplay]);

  const handleCopyCsv = async () => {
    if (!csvPreview || isLoading) return;
    if (onCopyCsvPreview) {
      await onCopyCsvPreview(csvPreview);
    } else {
      await Clipboard.setStringAsync(csvPreview);
    }
    setCopiedCsv(true);
  };

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={isLoading ? undefined : onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={themedStyles.modalOverlay}
      >
        <View style={themedStyles.modalContent}>
          <Text style={themedStyles.modalTitle}>Export Chart</Text>

          {/* Format picker */}
          <Text style={themedStyles.fieldLabel}>Format</Text>
          <View style={themedStyles.formatRow}>
            {FORMAT_OPTIONS.map((opt) => {
              const active = selectedFormat === opt.value;
              return (
                <TouchableOpacity
                  key={opt.value}
                  style={[
                    themedStyles.formatOption,
                    active && themedStyles.formatOptionActive,
                    isLoading && themedStyles.buttonDisabled,
                  ]}
                  onPress={() => handleFormatChange(opt.value)}
                  disabled={isLoading}
                >
                  <Text
                    style={[
                      themedStyles.formatOptionText,
                      active && themedStyles.formatOptionTextActive,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={themedStyles.fieldLabel}>File name</Text>
          <TextInput
            style={themedStyles.input}
            value={fileName}
            onChangeText={setFileName}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!isLoading}
          />

          <Text style={themedStyles.fieldLabel}>Email address</Text>
          <TextInput
            style={themedStyles.input}
            value={email}
            onChangeText={setEmail}
            placeholder="Enter email for email export"
            placeholderTextColor={colours.idleText}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!isLoading}
          />

          {selectedFormat === "csv" && (
            <View style={themedStyles.csvPreviewContainer}>
              <View style={themedStyles.csvPreviewHeaderRow}>
                <Text style={themedStyles.csvPreviewTitle}>CSV preview</Text>
                <TouchableOpacity
                  style={[
                    themedStyles.csvCopyButton,
                    isLoading && themedStyles.buttonDisabled,
                  ]}
                  onPress={handleCopyCsv}
                  disabled={isLoading || !csvPreview}
                >
                  <Text
                    style={[
                      themedStyles.csvCopyButtonText,
                      copiedCsv && themedStyles.csvCopyButtonTextCopied,
                    ]}
                  >
                    {copiedCsv ? "Copied" : "Copy"}
                  </Text>
                </TouchableOpacity>
              </View>
              <Text style={themedStyles.csvMetaText}>
                {csvPreview
                  ? `${csvLineCount} lines, ${csvPreview.length} chars`
                  : "No preview"}
              </Text>
              <View style={themedStyles.csvPreviewBox}>
                {csvTableData.header.length === 0 ? (
                  <View style={themedStyles.csvEmptyState}>
                    <Text style={themedStyles.csvEmptyStateText}>
                      {csvPreview}
                    </Text>
                  </View>
                ) : (
                  <ScrollView horizontal>
                    <View>
                      <View style={themedStyles.csvTableHeaderRow}>
                        {csvTableData.header.map((label, idx) => (
                          <View
                            key={`csv-header-${idx}`}
                            style={themedStyles.csvHeaderCell}
                          >
                            <Text
                              style={themedStyles.csvHeaderCellText}
                              numberOfLines={1}
                            >
                              {label}
                            </Text>
                          </View>
                        ))}
                      </View>
                      <ScrollView style={themedStyles.csvPreviewTableScroll}>
                        {csvTableData.rows.map((row, rowIdx) => (
                          <View
                            key={`csv-row-${rowIdx}`}
                            style={[
                              themedStyles.csvTableBodyRow,
                              rowIdx % 2 === 1 &&
                                themedStyles.csvTableBodyRowAlt,
                            ]}
                          >
                            {row.map((value, colIdx) => (
                              <View
                                key={`csv-row-${rowIdx}-col-${colIdx}`}
                                style={themedStyles.csvBodyCell}
                              >
                                <Text
                                  style={themedStyles.csvBodyCellText}
                                  numberOfLines={2}
                                >
                                  {value}
                                </Text>
                              </View>
                            ))}
                          </View>
                        ))}
                      </ScrollView>
                    </View>
                  </ScrollView>
                )}
              </View>
              {(csvTableData.truncatedRows || csvTableData.truncatedCols) && (
                <Text style={themedStyles.csvTruncationNote}>
                  Showing preview subset
                  {csvTableData.truncatedRows
                    ? `: first ${CSV_PREVIEW_MAX_ROWS - 1} data rows of ${csvTableData.totalRows}`
                    : ""}
                  {csvTableData.truncatedRows && csvTableData.truncatedCols
                    ? ", "
                    : ""}
                  {csvTableData.truncatedCols
                    ? `first ${CSV_PREVIEW_MAX_COLS} columns of ${csvTableData.maxCols}`
                    : ""}
                  . Copy uses full CSV.
                </Text>
              )}
            </View>
          )}

          <View style={themedStyles.actionButtons}>
            <TouchableOpacity
              style={[
                themedStyles.actionButton,
                themedStyles.directShareButton,
                isLoading && themedStyles.buttonDisabled,
              ]}
              onPress={handleDirectShare}
              disabled={isLoading}
            >
              <Text style={themedStyles.directShareButtonText}>
                Download
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                themedStyles.actionButton,
                themedStyles.emailButton,
                (!email.includes("@") || isLoading) &&
                  themedStyles.buttonDisabled,
              ]}
              onPress={handleEmailExport}
              disabled={!email.includes("@") || isLoading}
            >
              {isLoading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={themedStyles.emailButtonText}>Send Email</Text>
              )}
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={themedStyles.cancelButton}
            onPress={onClose}
            disabled={isLoading}
          >
            <Text
              style={[
                themedStyles.cancelButtonText,
                isLoading && themedStyles.buttonDisabled,
              ]}
            >
              Cancel
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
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
    },
    modalContent: {
      width: "85%",
      backgroundColor: colours.panelBackground,
      borderRadius: 12,
      padding: 20,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.25,
            shadowRadius: 3.84,
            elevation: 5,
          }
        : null),
      borderColor: colours.border,
      borderWidth: 1,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 16,
      textAlign: "center",
    },
    fieldLabel: {
      fontSize: 13,
      fontWeight: "500",
      color: colours.text,
      marginBottom: 4,
    },
    input: {
      height: 44,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      color: colours.text,
      backgroundColor: colours.background,
      marginBottom: 14,
    },
    csvPreviewContainer: {
      marginBottom: 14,
    },
    csvPreviewHeaderRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 4,
    },
    csvPreviewTitle: {
      fontSize: 13,
      fontWeight: "600",
      color: colours.text,
    },
    csvCopyButton: {
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
      borderRadius: 6,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    csvCopyButtonText: {
      fontSize: 12,
      fontWeight: "500",
      color: colours.text,
    },
    csvCopyButtonTextCopied: {
      color: colours.primary || colours.icon,
      fontWeight: "600",
    },
    csvMetaText: {
      fontSize: 11,
      color: colours.idleText || colours.text,
      marginBottom: 6,
    },
    csvPreviewBox: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      backgroundColor: colours.background,
      minHeight: 120,
      maxHeight: 260,
    },
    csvPreviewTableScroll: {
      maxHeight: 190,
    },
    csvTableHeaderRow: {
      flexDirection: "row",
      backgroundColor: colours.panelBackground,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    csvHeaderCell: {
      width: 150,
      paddingHorizontal: 8,
      paddingVertical: 8,
      borderRightWidth: 1,
      borderRightColor: colours.border,
    },
    csvHeaderCellText: {
      fontSize: 11,
      fontWeight: "600",
      color: colours.text,
    },
    csvTableBodyRow: {
      flexDirection: "row",
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    csvTableBodyRowAlt: {
      backgroundColor: `${colours.panelBackground}80`,
    },
    csvBodyCell: {
      width: 150,
      paddingHorizontal: 8,
      paddingVertical: 7,
      borderRightWidth: 1,
      borderRightColor: colours.border,
      justifyContent: "center",
    },
    csvBodyCellText: {
      fontSize: 11,
      color: colours.text,
    },
    csvEmptyState: {
      minHeight: 110,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    csvEmptyStateText: {
      fontSize: 12,
      color: colours.idleText || colours.text,
      textAlign: "center",
    },
    csvTruncationNote: {
      fontSize: 11,
      color: colours.idleText || colours.text,
      marginTop: 6,
    },
    actionButtons: {
      flexDirection: "row",
      gap: 10,
      marginTop: 4,
      marginBottom: 12,
    },
    actionButton: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
      minHeight: 42,
    },
    directShareButton: {
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
    },
    directShareButtonText: {
      fontSize: 14,
      fontWeight: "500",
      color: colours.text,
    },
    emailButton: {
      backgroundColor: colours.primary || colours.icon,
      borderWidth: 1,
      borderColor: colours.primary || colours.border,
    },
    emailButtonText: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.primary ? "#fff" : colours.text,
    },
    buttonDisabled: {
      opacity: 0.45,
    },
    cancelButton: {
      alignItems: "center",
      paddingVertical: 8,
    },
    cancelButtonText: {
      fontSize: 14,
      color: colours.idleText || colours.text,
    },
    formatRow: {
      flexDirection: "row",
      gap: 8,
      marginBottom: 14,
    },
    formatOption: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 8,
      alignItems: "center",
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
    },
    formatOptionActive: {
      borderColor: colours.primary || colours.icon,
      backgroundColor: colours.primary || colours.icon,
    },
    formatOptionText: {
      fontSize: 13,
      fontWeight: "500",
      color: colours.text,
    },
    formatOptionTextActive: {
      color: "#fff",
      fontWeight: "600",
    },
  });

export default ExportOptionsModal;
