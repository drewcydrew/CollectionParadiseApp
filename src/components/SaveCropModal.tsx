import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import { CROP_TYPE_OPTIONS } from "../utils/cropType";
import {
  SPREADSHEET_FORMAT_OPTIONS,
  SPREADSHEET_FORMAT_SHORT_LABEL,
  type SpreadsheetFormat,
} from "../utils/spreadsheetExport";

export interface SaveCropAdvancedOptions {
  expanded: boolean;
  /** Label of the toggle row, e.g. "Customise crop". */
  label: string;
  /** Extra controls rendered above the crop type chips while expanded. */
  panel?: React.ReactNode;
  onToggle: () => void;
}

/** Lets the dialog save the items as a spreadsheet file instead of a crop. */
export interface SaveSpreadsheetOptions {
  format: SpreadsheetFormat;
  onFormatChange: (format: SpreadsheetFormat) => void;
  /** Exports in the current format. The name field is used for the file name. */
  onExport: () => void;
  /** When true: controls are disabled and exportingLabel is shown next to spinner. */
  isExporting?: boolean;
  /** Label shown next to spinner during export. Default: "Preparing spreadsheet…" */
  exportingLabel?: string;
  /** When provided, Cancel stays enabled during an export and calls this to stop it. */
  onCancelExport?: () => void;
}

export type SaveMode = "crop" | "spreadsheet";

export interface SaveCropModalProps {
  visible: boolean;
  /** Modal title. Defaults to "Save as Crop". */
  title?: string;
  /** Optional informational text shown below the title (e.g. item count). */
  summaryText?: string | null;
  cropName: string;
  onCropNameChange: (name: string) => void;
  openAfterSaving: boolean;
  onOpenAfterSavingChange: (value: boolean) => void;
  /** Hide the optional open-after-save choice when opening is mandatory. */
  hideOpenAfterSaving?: boolean;
  /** When true: controls are disabled and fetchingLabel is shown next to spinner. */
  isFetching?: boolean;
  /** When true: controls are disabled and savingLabel is shown next to spinner. */
  isSaving?: boolean;
  /** Label shown next to spinner during fetch phase. Default: "Fetching full data…" */
  fetchingLabel?: string;
  /** Label shown next to spinner during save phase. Default: "Saving crop…" */
  savingLabel?: string;
  /** Error message rendered below the loading row. */
  errorText?: string | null;
  /** Informational message rendered below the loading row, e.g. what an export contained. */
  noticeText?: string | null;
  /** Currently selected crop type. When provided, a type selector is rendered below the name input. */
  cropType?: string;
  onCropTypeChange?: (type: string) => void;
  /** When provided, the crop type chips and any extra panel sit behind an expandable toggle row. */
  advanced?: SaveCropAdvancedOptions | null;
  /** Screen-specific controls that apply to both a crop and a spreadsheet, shown above the "Save as" choice. */
  options?: React.ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
  /** When provided, the dialog offers "Save as: Crop | Spreadsheet". Crop is the default. */
  spreadsheet?: SaveSpreadsheetOptions | null;
  /**
   * When set, saving a crop is unavailable and this note explains why. With `spreadsheet`
   * the dialog opens on Spreadsheet so the items can still be exported.
   */
  saveDisabledReason?: string | null;
}

const SaveCropModal: React.FC<SaveCropModalProps> = ({
  visible,
  title = "Save as Crop",
  summaryText,
  cropName,
  onCropNameChange,
  openAfterSaving,
  onOpenAfterSavingChange,
  hideOpenAfterSaving = false,
  isFetching = false,
  isSaving = false,
  fetchingLabel = "Fetching full data…",
  savingLabel = "Saving crop…",
  errorText,
  noticeText,
  cropType,
  onCropTypeChange,
  advanced,
  options,
  onConfirm,
  onCancel,
  spreadsheet,
  saveDisabledReason,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const [mode, setMode] = useState<SaveMode>("crop");

  // Each time the dialog opens it favours a crop, unless the selection cannot be cropped.
  useEffect(() => {
    if (visible) setMode(spreadsheet && saveDisabledReason ? "spreadsheet" : "crop");
    // Only re-run on open: a reason that appears later (e.g. a custom threshold) keeps the user's choice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const isExporting = spreadsheet?.isExporting ?? false;
  const isLocked = isFetching || isSaving || isExporting;
  const activeMode: SaveMode = spreadsheet ? mode : "crop";
  const isCropMode = activeMode === "crop";
  const isPrimaryDisabled = isLocked || (isCropMode && Boolean(saveDisabledReason));
  // During an export Cancel stops it (the dialog stays open); otherwise it closes the dialog.
  const canStopExport = isExporting && !isFetching && !isSaving && Boolean(spreadsheet?.onCancelExport);
  const isCancelDisabled = isLocked && !canStopExport;
  const handleCancel = () => {
    if (canStopExport) spreadsheet?.onCancelExport?.();
    else if (!isLocked) onCancel();
  };
  const showCropType = isCropMode && (!advanced || advanced.expanded);

  const handlePrimary = () => {
    if (isPrimaryDisabled) return;
    if (isCropMode) onConfirm();
    else spreadsheet?.onExport();
  };

  const primaryLabel = isFetching
    ? "Fetching…"
    : isSaving
      ? "Saving…"
      : isExporting
        ? "Exporting…"
        : !spreadsheet
          ? "Save"
          : isCropMode
            ? "Save crop"
            : `Export ${SPREADSHEET_FORMAT_SHORT_LABEL[spreadsheet.format]}`;

  const loadingLabel = isExporting
    ? spreadsheet?.exportingLabel ?? "Preparing spreadsheet…"
    : isFetching
      ? fetchingLabel
      : savingLabel;

  const renderChoice = <T extends string>(
    value: T,
    label: string,
    selected: boolean,
    onPress: (value: T) => void,
    role: "radio" | "button" = "radio",
  ) => (
    <TouchableOpacity
      key={value}
      style={[
        themedStyles.chip,
        selected && themedStyles.chipActive,
        isLocked && { opacity: 0.5 },
      ]}
      onPress={() => !isLocked && onPress(value)}
      disabled={isLocked}
      accessibilityRole={role}
      accessibilityState={{ checked: selected, disabled: isLocked }}
    >
      <Text style={[themedStyles.chipText, selected && themedStyles.chipTextActive]}>
        {label}
      </Text>
    </TouchableOpacity>
  );

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={handleCancel}
    >
      <KeyboardAvoidingView
        style={themedStyles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={themedStyles.content}>
          <Text style={themedStyles.title}>{title}</Text>

          {summaryText ? (
            <Text style={themedStyles.summaryText}>{summaryText}</Text>
          ) : null}

          <TextInput
            style={[themedStyles.input, isLocked && { opacity: 0.5 }]}
            placeholder={isCropMode ? "Enter crop name" : "Enter file name"}
            placeholderTextColor={colours.idleText}
            value={cropName}
            onChangeText={onCropNameChange}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            editable={!isLocked}
            autoCapitalize="words"
            returnKeyType="done"
            accessibilityLabel={isCropMode ? "Crop name" : "File name"}
            onSubmitEditing={handlePrimary}
          />

          {options ? <View style={themedStyles.optionsSection}>{options}</View> : null}

          {spreadsheet ? (
            <View style={themedStyles.typeSection}>
              <Text style={themedStyles.typeLabel}>Save as</Text>
              <View style={themedStyles.segmented} accessibilityRole="radiogroup">
                {(["crop", "spreadsheet"] as const).map((value) => {
                  const selected = activeMode === value;
                  return (
                    <TouchableOpacity
                      key={value}
                      style={[
                        themedStyles.segment,
                        selected && themedStyles.segmentActive,
                        isLocked && { opacity: 0.5 },
                      ]}
                      onPress={() => !isLocked && setMode(value)}
                      disabled={isLocked}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected, disabled: isLocked }}
                      accessibilityLabel={value === "crop" ? "Save as crop" : "Save as spreadsheet"}
                    >
                      <Ionicons
                        name={value === "crop" ? "leaf-outline" : "document-text-outline"}
                        size={15}
                        color={selected ? "#fff" : colours.text}
                      />
                      <Text
                        style={[
                          themedStyles.segmentText,
                          selected && themedStyles.chipTextActive,
                        ]}
                      >
                        {value === "crop" ? "Crop" : "Spreadsheet"}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ) : null}

          {isCropMode && advanced ? (
            <TouchableOpacity
              style={[themedStyles.advancedToggle, isLocked && { opacity: 0.5 }]}
              onPress={advanced.onToggle}
              disabled={isLocked}
              accessibilityRole="button"
              accessibilityState={{ expanded: advanced.expanded }}
              accessibilityLabel={advanced.label}
            >
              <Text style={themedStyles.advancedToggleText}>{advanced.label}</Text>
              <Ionicons
                name={advanced.expanded ? "chevron-up" : "chevron-down"}
                size={18}
                color={colours.text}
              />
            </TouchableOpacity>
          ) : null}

          {isCropMode && advanced?.expanded ? advanced.panel : null}

          {showCropType && cropType !== undefined && onCropTypeChange ? (
            <View style={themedStyles.typeSection}>
              <Text style={themedStyles.typeLabel}>Crop Type</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={themedStyles.chipScroll}
                contentContainerStyle={themedStyles.chipRow}
              >
                {CROP_TYPE_OPTIONS.map((option) =>
                  renderChoice(option, option, cropType === option, onCropTypeChange),
                )}
              </ScrollView>
            </View>
          ) : null}

          {isCropMode && !hideOpenAfterSaving && (
            <TouchableOpacity
              style={themedStyles.checkboxRow}
              onPress={() =>
                !isLocked && onOpenAfterSavingChange(!openAfterSaving)
              }
              activeOpacity={0.7}
              disabled={isLocked}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: openAfterSaving, disabled: isLocked }}
            >
              <View
                style={[
                  themedStyles.checkbox,
                  openAfterSaving && themedStyles.checkboxChecked,
                ]}
              >
                {openAfterSaving && (
                  <Ionicons name="checkmark" size={16} color={colours.text} />
                )}
              </View>
              <Text style={themedStyles.checkboxLabel}>
                Open crop after saving
              </Text>
            </TouchableOpacity>
          )}

          {!isCropMode && spreadsheet ? (
            <View style={themedStyles.typeSection}>
              <Text style={themedStyles.typeLabel}>Format</Text>
              <View style={themedStyles.chipRow}>
                {SPREADSHEET_FORMAT_OPTIONS.map((option) =>
                  renderChoice(
                    option.value,
                    option.label,
                    spreadsheet.format === option.value,
                    spreadsheet.onFormatChange,
                  ),
                )}
              </View>
              <Text style={themedStyles.helpText}>
                Item details are exported without saving a crop.
              </Text>
            </View>
          ) : null}

          {isLocked && (
            <View style={themedStyles.loadingRow}>
              <ActivityIndicator size="small" color={colours.text} />
              <Text style={themedStyles.loadingText}>{loadingLabel}</Text>
            </View>
          )}

          {isCropMode && saveDisabledReason ? (
            <Text style={themedStyles.noteText}>{saveDisabledReason}</Text>
          ) : null}

          {noticeText ? (
            <Text style={themedStyles.noteText}>{noticeText}</Text>
          ) : null}

          {errorText ? (
            <Text style={themedStyles.errorText}>{errorText}</Text>
          ) : null}

          <View style={themedStyles.buttonRow}>
            <TouchableOpacity
              style={[
                themedStyles.button,
                themedStyles.secondaryButton,
                isCancelDisabled && { opacity: 0.4 },
              ]}
              onPress={handleCancel}
              disabled={isCancelDisabled}
              accessibilityRole="button"
              accessibilityLabel={canStopExport ? "Stop export" : "Cancel"}
            >
              <Text style={themedStyles.secondaryButtonText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                themedStyles.button,
                themedStyles.primaryButton,
                isPrimaryDisabled && { opacity: 0.4 },
              ]}
              onPress={handlePrimary}
              disabled={isPrimaryDisabled}
              accessibilityRole="button"
              accessibilityState={{ disabled: isPrimaryDisabled }}
            >
              {!isCropMode && !isLocked ? (
                <Ionicons name="download-outline" size={15} color="#fff" />
              ) : null}
              <Text style={themedStyles.buttonText}>{primaryLabel}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "center",
      alignItems: "center",
    },
    content: {
      backgroundColor: colours.background,
      borderColor: colours.border,
      borderWidth: 1,
      borderRadius: 8,
      padding: 24,
      width: "80%",
      maxWidth: 400,
      alignItems: "center",
    },
    title: {
      fontSize: 18,
      fontWeight: "bold",
      marginBottom: 12,
      color: colours.text,
    },
    summaryText: {
      fontSize: 13,
      color: colours.idleText,
      marginBottom: 8,
      textAlign: "center",
    },
    input: {
      width: "100%",
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 6,
      padding: 12,
      fontSize: 16,
      color: colours.text,
      backgroundColor: colours.background,
      marginBottom: 16,
      minHeight: 80,
      maxHeight: 120,
    },
    checkboxRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      width: "100%",
      marginBottom: 16,
    },
    advancedToggle: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      width: "100%",
      paddingVertical: 10,
      marginBottom: 8,
      borderTopWidth: 1,
      borderTopColor: colours.border,
    },
    advancedToggleText: {
      fontSize: 13,
      fontWeight: "600",
      color: colours.text,
    },
    typeSection: {
      width: "100%",
      marginBottom: 16,
    },
    optionsSection: {
      width: "100%",
      marginBottom: 8,
    },
    segmented: {
      flexDirection: "row",
      width: "100%",
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 6,
      overflow: "hidden",
    },
    segment: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingVertical: 8,
      backgroundColor: colours.panelBackground,
    },
    segmentActive: {
      backgroundColor: colours.primary,
    },
    segmentText: {
      fontSize: 13,
      fontWeight: "600",
      color: colours.text,
    },
    helpText: {
      fontSize: 12,
      color: colours.idleText,
      marginTop: 8,
    },
    typeLabel: {
      fontSize: 13,
      fontWeight: "500",
      color: colours.text,
      marginBottom: 8,
    },
    chipScroll: {
      flexGrow: 0,
    },
    chipRow: {
      flexDirection: "row",
      gap: 6,
      paddingBottom: 2,
    },
    chip: {
      paddingVertical: 5,
      paddingHorizontal: 10,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    chipActive: {
      backgroundColor: colours.primary,
      borderColor: colours.primary,
    },
    chipText: {
      fontSize: 12,
      fontWeight: "500",
      color: colours.text,
    },
    chipTextActive: {
      color: "#fff",
    },
    checkbox: {
      width: 20,
      height: 20,
      borderWidth: 2,
      borderColor: colours.border,
      borderRadius: 4,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: colours.background,
    },
    checkboxChecked: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.text,
    },
    checkboxLabel: {
      fontSize: 14,
      color: colours.text,
      flex: 1,
    },
    loadingRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 8,
      gap: 8,
      width: "100%",
    },
    loadingText: {
      fontSize: 14,
      color: colours.text,
      fontStyle: "italic",
    },
    errorText: {
      fontSize: 13,
      color: colours.warning,
      marginTop: 4,
      marginBottom: 8,
      textAlign: "center",
      width: "100%",
    },
    noteText: {
      fontSize: 12,
      color: colours.idleText,
      marginTop: 4,
      marginBottom: 8,
      textAlign: "center",
      width: "100%",
    },
    buttonRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "center",
      gap: 12,
      marginTop: 8,
      width: "100%",
    },
    button: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 8,
      paddingHorizontal: 16,
      borderRadius: 6,
      borderWidth: 1,
    },
    primaryButton: {
      backgroundColor: colours.primary,
      borderColor: colours.primary,
      gap: 6,
    },
    secondaryButton: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
    },
    buttonText: {
      color: "#fff",
      fontSize: 13,
      fontWeight: "600",
    },
    secondaryButtonText: {
      color: colours.text,
      fontSize: 13,
      fontWeight: "600",
    },
  });

export default SaveCropModal;
