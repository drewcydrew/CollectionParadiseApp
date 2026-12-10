import React from "react";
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

export interface SaveCropAdvancedOptions {
  expanded: boolean;
  /** Label of the toggle row, e.g. "Customise crop". */
  label: string;
  /** Extra controls rendered above the crop type chips while expanded. */
  panel?: React.ReactNode;
  onToggle: () => void;
}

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
  /** Currently selected crop type. When provided, a type selector is rendered below the name input. */
  cropType?: string;
  onCropTypeChange?: (type: string) => void;
  /** When provided, the crop type chips and any extra panel sit behind an expandable toggle row. */
  advanced?: SaveCropAdvancedOptions | null;
  onConfirm: () => void;
  onCancel: () => void;
  /** When provided, an "Export CSV" button is shown that downloads the items without saving a crop. */
  onExport?: () => void;
  /** When true: controls are disabled and exportingLabel is shown next to spinner. */
  isExporting?: boolean;
  /** Label shown next to spinner during export. Default: "Preparing CSV…" */
  exportingLabel?: string;
  /** When set, Save is disabled and this note explains why; Export stays available. */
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
  cropType,
  onCropTypeChange,
  advanced,
  onConfirm,
  onCancel,
  onExport,
  isExporting = false,
  exportingLabel = "Preparing CSV…",
  saveDisabledReason,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const isLocked = isFetching || isSaving || isExporting;
  const isSaveDisabled = isLocked || Boolean(saveDisabledReason);
  const showCropType = !advanced || advanced.expanded;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={() => {
        if (!isLocked) onCancel();
      }}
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
            placeholder="Enter crop name"
            placeholderTextColor={colours.idleText}
            value={cropName}
            onChangeText={onCropNameChange}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            editable={!isLocked}
            autoCapitalize="words"
            returnKeyType="done"
            onSubmitEditing={() => {
              if (!isSaveDisabled) onConfirm();
            }}
          />

          {advanced ? (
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

          {advanced?.expanded ? advanced.panel : null}

          {showCropType && cropType !== undefined && onCropTypeChange ? (
            <View style={themedStyles.typeSection}>
              <Text style={themedStyles.typeLabel}>Crop Type</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={themedStyles.chipScroll}
                contentContainerStyle={themedStyles.chipRow}
              >
                {CROP_TYPE_OPTIONS.map((option) => (
                  <TouchableOpacity
                    key={option}
                    style={[
                      themedStyles.chip,
                      cropType === option && themedStyles.chipActive,
                      isLocked && { opacity: 0.5 },
                    ]}
                    onPress={() => !isLocked && onCropTypeChange(option)}
                    disabled={isLocked}
                  >
                    <Text
                      style={[
                        themedStyles.chipText,
                        cropType === option && themedStyles.chipTextActive,
                      ]}
                    >
                      {option}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {!hideOpenAfterSaving && (
            <TouchableOpacity
              style={themedStyles.checkboxRow}
              onPress={() =>
                !isLocked && onOpenAfterSavingChange(!openAfterSaving)
              }
              activeOpacity={0.7}
              disabled={isLocked}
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

          {isLocked && (
            <View style={themedStyles.loadingRow}>
              <ActivityIndicator size="small" color={colours.text} />
              <Text style={themedStyles.loadingText}>
                {isExporting ? exportingLabel : isFetching ? fetchingLabel : savingLabel}
              </Text>
            </View>
          )}

          {saveDisabledReason ? (
            <Text style={themedStyles.noteText}>{saveDisabledReason}</Text>
          ) : null}

          {errorText ? (
            <Text style={themedStyles.errorText}>{errorText}</Text>
          ) : null}

          <View style={themedStyles.buttonRow}>
            <TouchableOpacity
              style={[
                themedStyles.button,
                themedStyles.secondaryButton,
                isLocked && { opacity: 0.4 },
              ]}
              onPress={onCancel}
              disabled={isLocked}
            >
              <Text style={themedStyles.secondaryButtonText}>Cancel</Text>
            </TouchableOpacity>
            {onExport ? (
              <TouchableOpacity
                style={[
                  themedStyles.button,
                  themedStyles.exportButton,
                  isLocked && { opacity: 0.4 },
                ]}
                onPress={onExport}
                disabled={isLocked}
                accessibilityRole="button"
                accessibilityLabel="Export items as CSV without saving a crop"
              >
                <Ionicons name="download-outline" size={15} color={colours.primary} />
                <Text style={themedStyles.exportButtonText}>
                  {isExporting ? "Exporting…" : "Export CSV"}
                </Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              style={[
                themedStyles.button,
                themedStyles.primaryButton,
                isSaveDisabled && { opacity: 0.4 },
              ]}
              onPress={onConfirm}
              disabled={isSaveDisabled}
              accessibilityState={{ disabled: isSaveDisabled }}
            >
              <Text style={themedStyles.buttonText}>
                {isFetching ? "Fetching…" : isSaving ? "Saving…" : "Save"}
              </Text>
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
    },
    secondaryButton: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
    },
    exportButton: {
      backgroundColor: colours.background,
      borderColor: colours.primary,
      gap: 6,
    },
    exportButtonText: {
      color: colours.primary,
      fontSize: 13,
      fontWeight: "600",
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
