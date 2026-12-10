import React, { useMemo, useState } from "react";
import {
  FlatList,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableWithoutFeedback,
  View,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import Button, { IconButton } from "./Button";
import Panel from "./Panel";

export interface LibraryCode {
  label: string;
  value: string;
  count?: number;
  disabled?: boolean;
  exclusive?: boolean;
}

interface PlatformLibraryPickerProps {
  value: string | string[];
  onValueChange: (value: string | string[]) => void;
  options: LibraryCode[];
  label?: string;
  multiple?: boolean;
  disabled?: boolean;
}

const CustomPicker: React.FC<PlatformLibraryPickerProps> = ({
  value,
  onValueChange,
  options,
  label,
  multiple = false,
  disabled = false,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const { width, height } = useWindowDimensions();
  const isTablet = width >= 768;

  const [showPicker, setShowPicker] = useState(false);
  const [isMultiSelectMode, setIsMultiSelectMode] = useState(false);

  const selectedValues = useMemo(() => {
    if (Array.isArray(value)) {
      return value.filter((item) => item && item !== "");
    }
    return value ? [value] : [];
  }, [value]);

  const selectableOptions = useMemo(
    () =>
      options.filter(
        (option) =>
          !option.disabled && !option.exclusive && option.value !== "SEPARATOR",
      ),
    [options],
  );

  const selectedSet = useMemo(() => new Set(selectedValues), [selectedValues]);
  const isMultiEnabled = multiple && isMultiSelectMode;

  const openPicker = () => {
    if (disabled) return;

    const shouldOpenMultiSelect =
      multiple && Array.isArray(value) && selectedValues.length > 1;
    setIsMultiSelectMode(shouldOpenMultiSelect);
    setShowPicker(true);
  };

  const openPickerMultiSelect = () => {
    if (disabled || !multiple) return;
    setIsMultiSelectMode(true);
    setShowPicker(true);
  };

  const closePicker = () => {
    setShowPicker(false);
    if (multiple) {
      setIsMultiSelectMode(false);
    }
  };

  const isOptionSelected = (optionValue: string): boolean => {
    if (!isMultiEnabled) {
      return selectedValues[0] === optionValue;
    }
    return selectedSet.has(optionValue);
  };

  const selectedLabel = useMemo(() => {
    if (selectedValues.length === 0) {
      return "Select options";
    }

    // Preserve the multi-select summary even after the modal closes and we exit
    // multi-select mode, since the underlying value can still be an array.
    if (selectedValues.length > 1) {
      return `${selectedValues.length} options selected`;
    }

    if (!isMultiEnabled) {
      const singleValue = selectedValues[0];
      return (
        options.find((option) => option.value === singleValue)?.label ||
        options[0]?.label ||
        singleValue ||
        ""
      );
    }

    return (
      options.find((option) => option.value === selectedValues[0])?.label ||
      selectedValues[0]
    );
  }, [isMultiEnabled, options, selectedValues]);

  const handleOptionPress = (option: LibraryCode) => {
    if (option.disabled || option.value === "SEPARATOR") return;

    if (option.exclusive) {
      onValueChange(multiple ? [] : "");
      closePicker();
      return;
    }

    if (!isMultiEnabled) {
      onValueChange(option.value);
      closePicker();
      return;
    }

    const nextValues = selectedSet.has(option.value)
      ? selectedValues.filter((item) => item !== option.value)
      : [...selectedValues, option.value];

    if (nextValues.length === 0) {
      return;
    }

    onValueChange(nextValues);
  };

  // Long-pressing an item while the modal is open switches to multiselect in place, keeping it open
  const handleOptionLongPress = (option: LibraryCode) => {
    if (!multiple || option.disabled || option.value === "SEPARATOR") return;

    if (option.exclusive) {
      handleOptionPress(option);
      return;
    }

    if (isMultiEnabled) {
      handleOptionPress(option);
      return;
    }

    setIsMultiSelectMode(true);
    const nextValues = selectedSet.has(option.value)
      ? selectedValues
      : [...selectedValues, option.value];
    onValueChange(nextValues);
  };

  const allSelected =
    isMultiEnabled &&
    selectableOptions.length > 0 &&
    selectableOptions.every((option) => selectedSet.has(option.value));

  const handleSelectAll = () => {
    if (!isMultiEnabled) return;
    onValueChange(selectableOptions.map((option) => option.value));
  };

  const handleDeselectAll = () => {
    if (!isMultiEnabled) return;
    onValueChange([]);
  };

  const renderOption = (item: LibraryCode, webLayout = false) => {
    const selected = isOptionSelected(item.value);
    const isSeparator = item.value === "SEPARATOR";

    if (isSeparator) {
      return (
        <View
          key={item.value}
          style={[
            themedStyles.optionSeparator,
            webLayout && themedStyles.webOptionSeparator,
          ]}
        >
          <Text style={themedStyles.separatorText}>{item.label}</Text>
        </View>
      );
    }

    return (
      <Button
        key={item.value}
        variant={selected ? "secondary" : "neutral"}
        size="sm"
        disabled={item.disabled}
        accessibilityLabel={item.label}
        accessibilityState={{ selected }}
        onPress={() => handleOptionPress(item)}
        onLongPress={() => handleOptionLongPress(item)}
        delayLongPress={500}
        style={[
          themedStyles.optionButton,
          webLayout && themedStyles.webOptionButton,
        ]}
      >
        <View style={themedStyles.optionButtonContent}>
          <Text
            style={[
              themedStyles.optionText,
              selected && themedStyles.selectedOptionText,
              item.disabled && themedStyles.disabledOptionText,
            ]}
          >
            {item.label}
          </Text>
          {selected && !item.disabled ? (
            <Ionicons name="checkmark" size={18} color={colours.primary} />
          ) : null}
        </View>
      </Button>
    );
  };

  return (
    <View style={themedStyles.container}>
      {label ? <Text style={themedStyles.inputLabel}>{label}</Text> : null}

      <Button
        variant="neutral"
        size="md"
        onPress={openPicker}
        onLongPress={multiple ? openPickerMultiSelect : undefined}
        disabled={disabled}
        delayLongPress={500}
        accessibilityLabel={
          label ? `${label}: ${selectedLabel}` : selectedLabel
        }
        style={themedStyles.pickerButton}
      >
        <View style={themedStyles.pickerButtonContent}>
          <Text
            style={[
              themedStyles.pickerButtonText,
              disabled && themedStyles.disabledText,
            ]}
          >
            {selectedLabel}
          </Text>
          <View style={themedStyles.pickerButtonIcons}>
            {multiple || isMultiEnabled ? (
              <Ionicons
                name="layers"
                size={16}
                color={disabled ? colours.idleText : colours.primary}
                style={themedStyles.modeIcon}
              />
            ) : null}
            <Ionicons
              name="chevron-down"
              size={20}
              color={disabled ? colours.idleText : colours.text}
            />
          </View>
        </View>
      </Button>

      {showPicker ? (
        <Modal
          visible={showPicker}
          animationType="fade"
          transparent
          onRequestClose={closePicker}
        >
          <TouchableWithoutFeedback onPress={closePicker}>
            <View style={themedStyles.modalOverlay}>
              <TouchableWithoutFeedback onPress={() => {}}>
                <Panel
                  title={isMultiEnabled ? "Select Options" : "Select Option"}
                  headerActions={
                    <IconButton
                      icon="close"
                      accessibilityLabel="Close picker"
                      size="sm"
                      variant="ghost"
                      onPress={closePicker}
                    />
                  }
                  style={[
                    themedStyles.centeredModalContent,
                    isTablet ? themedStyles.tabletModalContent : null,
                  ]}
                >
                  {multiple && !isMultiEnabled ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      fullWidth
                      style={themedStyles.hintRow}
                      onPress={() => setIsMultiSelectMode(true)}
                      accessibilityLabel="Switch to selecting multiple options"
                    >
                      <Ionicons
                        name="finger-print"
                        size={14}
                        color={colours.idleText}
                      />
                      <Text style={themedStyles.hintText}>
                        Long press an item, or tap here, to select multiple
                      </Text>
                    </Button>
                  ) : null}

                  {isMultiEnabled ? (
                    <View style={themedStyles.selectAllContainer}>
                      <Button
                        label="Select All"
                        icon="checkmark-circle"
                        size="sm"
                        variant="neutral"
                        onPress={handleSelectAll}
                        disabled={allSelected}
                      />
                      <Button
                        label="Deselect All"
                        icon="close-circle"
                        size="sm"
                        variant="destructive"
                        onPress={handleDeselectAll}
                        disabled={selectedValues.length === 0}
                      />
                    </View>
                  ) : null}

                  {Platform.OS === "web" ? (
                    <ScrollView
                      // maxHeight keeps the modal compact for short lists while enabling scroll for long ones
                      style={{ maxHeight: height * 0.65 }}
                      keyboardShouldPersistTaps="handled"
                    >
                      <View style={themedStyles.webOptionsGrid}>
                        {options.map((item) => renderOption(item, true))}
                      </View>
                    </ScrollView>
                  ) : (
                    <FlatList
                      data={options}
                      keyExtractor={(item) => item.value}
                      style={themedStyles.optionsList}
                      renderItem={({ item }) => renderOption(item)}
                    />
                  )}

                  {isMultiEnabled ? (
                    <Button
                      label="Done"
                      variant="primary"
                      size="sm"
                      fullWidth
                      style={themedStyles.doneButton}
                      onPress={closePicker}
                    />
                  ) : null}
                </Panel>
              </TouchableWithoutFeedback>
            </View>
          </TouchableWithoutFeedback>
        </Modal>
      ) : null}
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      marginBottom: 16,
    },
    inputLabel: {
      fontSize: 14,
      fontWeight: "600",
      marginBottom: 8,
      color: colours.text,
    },
    pickerButton: {
      justifyContent: "space-between",
      alignSelf: "stretch",
      minHeight: 48,
      paddingHorizontal: 12,
    },
    pickerButtonContent: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flex: 1,
    },
    pickerButtonText: {
      flex: 1,
      fontSize: 16,
      color: colours.text,
    },
    pickerButtonIcons: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    modeIcon: {
      marginRight: 4,
    },
    disabledText: {
      color: colours.idleText,
    },
    modalOverlay: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      padding: 16,
    },
    centeredModalContent: {
      width: "90%",
      maxHeight: "85%",
      overflow: "hidden",
    },
    tabletModalContent: {
      width: "60%",
      maxHeight: "75%",
    },
    hintRow: {
      justifyContent: "flex-start",
      alignSelf: "stretch",
      borderColor: "transparent",
      paddingHorizontal: 0,
      marginBottom: 8,
    },
    hintText: {
      fontSize: 12,
      color: colours.idleText,
      fontStyle: "italic",
      flexShrink: 1,
    },
    selectAllContainer: {
      flexDirection: "row",
      justifyContent: "flex-start",
      alignItems: "center",
      gap: 8,
      paddingBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      marginBottom: 12,
    },
    optionsList: {
      flexGrow: 0,
      maxHeight: 1200,
      width: "100%",
    },
    webOptionsGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
    },
    optionButton: {
      alignSelf: "stretch",
      justifyContent: "space-between",
      minHeight: 56,
      paddingHorizontal: 12,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      borderRadius: 0,
    },
    optionButtonContent: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flex: 1,
    },
    webOptionButton: {
      width: "50%",
      borderRightWidth: 0.5,
      borderRightColor: colours.border,
    },
    optionText: {
      flex: 1,
      fontSize: 16,
      color: colours.text,
    },
    selectedOptionText: {
      color: colours.primary,
      fontWeight: "600",
    },
    optionSeparator: {
      minHeight: 40,
      justifyContent: "center",
      alignItems: "center",
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    webOptionSeparator: {
      width: "50%",
      borderRightWidth: 0.5,
      borderRightColor: colours.border,
    },
    disabledOptionText: {
      color: colours.idleText,
    },
    separatorText: {
      color: colours.idleText,
      fontWeight: "600",
      fontStyle: "italic",
      textAlign: "center",
    },
    doneButton: {
      alignSelf: "stretch",
      marginTop: 12,
      borderTopWidth: 1,
      borderTopColor: colours.border,
      borderRadius: 0,
    },
  });

export default CustomPicker;
