import React, { useState } from "react";
import {
  Modal,
  Platform,
  ScrollView,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Button from "../Button";
import ButtonGroup from "../ButtonGroup";
import Chip from "../Chip";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import {
  MergedAxisMode,
  parseMergedAxisMode,
  createMergedAxisMode,
} from "../../types/types";

interface ScatterAxisControlsProps {
  xAxisMode:
    "items" | "checkouts" | "price" | "onLoanPercent" | "pricePerCheckout";
  yAxisMode:
    "items" | "checkouts" | "price" | "onLoanPercent" | "pricePerCheckout";
  sizeMode:
    "items" | "checkouts" | "price" | "onLoanPercent" | "pricePerCheckout";
  xValueType: "total" | "average";
  yValueType: "total" | "average";
  sizeValueType: "total" | "average";
  onXAxisModeChange: (
    mode:
      "items" | "checkouts" | "price" | "onLoanPercent" | "pricePerCheckout",
  ) => void;
  onYAxisModeChange: (
    mode:
      "items" | "checkouts" | "price" | "onLoanPercent" | "pricePerCheckout",
  ) => void;
  onSizeModeChange: (
    mode:
      "items" | "checkouts" | "price" | "onLoanPercent" | "pricePerCheckout",
  ) => void;
  onXValueTypeChange: (type: "total" | "average") => void;
  onYValueTypeChange: (type: "total" | "average") => void;
  onSizeValueTypeChange: (type: "total" | "average") => void;
}

const ScatterAxisControls: React.FC<ScatterAxisControlsProps> = ({
  xAxisMode,
  yAxisMode,
  sizeMode,
  xValueType,
  yValueType,
  sizeValueType,
  onXAxisModeChange,
  onYAxisModeChange,
  onSizeModeChange,
  onXValueTypeChange,
  onYValueTypeChange,
  onSizeValueTypeChange,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const { width, height } = useWindowDimensions();

  // Calculate responsive breakpoints - match ChartControls
  const isNarrow = width < 600;
  const isLandscape = width > height;
  const useCompactLayout = isLandscape && !isNarrow; // Compact mode for landscape
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);

  // Handle merged mode change for X-axis (with extended support)
  const handleXMergedChange = (merged: any) => {
    if (merged === "onLoanPercent") {
      onXAxisModeChange("onLoanPercent");
      onXValueTypeChange("total");
    } else if (merged === "pricePerCheckout-total") {
      onXAxisModeChange("pricePerCheckout");
      onXValueTypeChange("total");
    } else {
      const { axisMode, valueType } = parseMergedAxisMode(
        merged as MergedAxisMode,
      );
      onXAxisModeChange(axisMode as any);
      onXValueTypeChange(valueType);
    }
  };

  // Handle merged mode change for Y-axis (with extended support)
  const handleYMergedChange = (merged: any) => {
    if (merged === "onLoanPercent") {
      onYAxisModeChange("onLoanPercent");
      onYValueTypeChange("total");
    } else if (merged === "pricePerCheckout-total") {
      onYAxisModeChange("pricePerCheckout");
      onYValueTypeChange("total");
    } else {
      const { axisMode, valueType } = parseMergedAxisMode(
        merged as MergedAxisMode,
      );
      onYAxisModeChange(axisMode as any);
      onYValueTypeChange(valueType);
    }
  };

  // Handle merged mode change for Size (with extended support)
  const handleSizeMergedChange = (merged: any) => {
    if (merged === "onLoanPercent") {
      onSizeModeChange("onLoanPercent");
      onSizeValueTypeChange("total");
    } else if (merged === "pricePerCheckout-total") {
      onSizeModeChange("pricePerCheckout");
      onSizeValueTypeChange("total");
    } else {
      const { axisMode, valueType } = parseMergedAxisMode(
        merged as MergedAxisMode,
      );
      onSizeModeChange(axisMode as any);
      onSizeValueTypeChange(valueType);
    }
  };

  // Axis mode options with labels - now includes all 7 display options
  const axisModeOptions: {
    value: MergedAxisMode | "onLoanPercent" | "pricePerCheckout-total";
    label: string;
    shortLabel?: string;
  }[] = [
    { value: "onLoanPercent", label: "On-Loan %", shortLabel: "On-L%" },
    { value: "items", label: "Items", shortLabel: "Items" },
    {
      value: "checkouts-total",
      label: "Checkouts (Total)",
      shortLabel: "Chk (T)",
    },
    { value: "checkouts-avg", label: "Checkouts (Avg)", shortLabel: "Chk (A)" },
    { value: "price-total", label: "Price (Total)", shortLabel: "$ (T)" },
    { value: "price-avg", label: "Price (Avg)", shortLabel: "$ (A)" },
    {
      value: "pricePerCheckout-total",
      label: "Price/C.O. (Total)",
      shortLabel: "$/C.O.",
    },
  ];

  const renderAxisControl = (
    label: string,
    currentMode: MergedAxisMode | "onLoanPercent" | "pricePerCheckout-total",
    onChange: (mode: any) => void,
  ) => {
    const currentLabel =
      axisModeOptions.find((option) => option.value === currentMode)?.label ??
      "Select";

    if (isNarrow) {
      return (
        <View style={themedStyles.axisSection}>
          <Text style={themedStyles.axisSectionLabel}>{label}</Text>
          <Button
            label={currentLabel}
            icon="chevron-down"
            iconPosition="right"
            variant="neutral"
            size="md"
            fullWidth
            onPress={() => setActiveDropdown(label)}
            accessibilityLabel={`Select ${label}: ${currentLabel}`}
          />
          <Modal
            visible={activeDropdown === label}
            transparent
            animationType="fade"
            onRequestClose={() => setActiveDropdown(null)}
          >
            <TouchableOpacity
              style={themedStyles.dropdownOverlay}
              onPress={() => setActiveDropdown(null)}
              activeOpacity={1}
            >
              <View style={themedStyles.dropdownModal}>
                <View style={themedStyles.dropdownHeader}>
                  <Text style={themedStyles.dropdownHeaderText}>
                    Select {label}
                  </Text>
                  <TouchableOpacity
                    onPress={() => setActiveDropdown(null)}
                    style={themedStyles.dropdownCloseButton}
                    accessibilityLabel="Close axis options"
                    accessibilityRole="button"
                  >
                    <Ionicons name="close" size={20} color={colours.text} />
                  </TouchableOpacity>
                </View>
                <ScrollView style={themedStyles.dropdownScrollView}>
                  {axisModeOptions.map((option) => {
                    const isActive = currentMode === option.value;

                    return (
                      <TouchableOpacity
                        key={option.value}
                        style={[
                          themedStyles.dropdownOption,
                          isActive && themedStyles.dropdownOptionActive,
                        ]}
                        onPress={() => {
                          onChange(option.value);
                          setActiveDropdown(null);
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isActive }}
                      >
                        <Text
                          style={[
                            themedStyles.dropdownOptionText,
                            isActive && themedStyles.dropdownOptionTextActive,
                          ]}
                        >
                          {option.label}
                        </Text>
                        {isActive && (
                          <Ionicons
                            name="checkmark"
                            size={16}
                            color={colours.text}
                          />
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            </TouchableOpacity>
          </Modal>
        </View>
      );
    }

    // Button group for wide screens with visual grouping and flex layout
    return (
      <View style={themedStyles.axisSection}>
        <Text
          style={[
            themedStyles.axisSectionLabel,
            useCompactLayout && themedStyles.axisSectionLabelCompact,
          ]}
        >
          {label}
        </Text>
        <View style={themedStyles.pillboxRows}>
          {[axisModeOptions.slice(0, 4), axisModeOptions.slice(4)].map(
            (row, index) => (
              <ButtonGroup key={index} style={themedStyles.pillbox}>
                {row.map((option) => (
                  <Chip
                    key={option.value}
                    label={
                      useCompactLayout
                        ? option.shortLabel || option.label
                        : option.label
                    }
                    selected={currentMode === option.value}
                    tone="primary"
                    size="sm"
                    style={themedStyles.modeChip}
                    onPress={() => onChange(option.value)}
                  />
                ))}
              </ButtonGroup>
            ),
          )}
        </View>
      </View>
    );
  };

  // Extended helper to handle onLoanPercent and pricePerCheckout
  const extendedCreateMergedAxisMode = (
    mode: string,
    valueType: string,
  ): any => {
    if (mode === "onLoanPercent") return "onLoanPercent";
    if (mode === "pricePerCheckout") return "pricePerCheckout-total";
    return createMergedAxisMode(
      mode as "items" | "checkouts" | "price",
      valueType as "total" | "average",
    );
  };

  const currentXMergedExtended = extendedCreateMergedAxisMode(
    xAxisMode,
    xValueType,
  );
  const currentYMergedExtended = extendedCreateMergedAxisMode(
    yAxisMode,
    yValueType,
  );
  const currentSizeMergedExtended = extendedCreateMergedAxisMode(
    sizeMode,
    sizeValueType,
  );

  return (
    <View style={themedStyles.container}>
      <Text style={themedStyles.title}>Scatter Plot Axes Configuration</Text>
      <View style={themedStyles.axisGrid}>
        {renderAxisControl(
          "X-Axis",
          currentXMergedExtended,
          handleXMergedChange,
        )}
        {renderAxisControl(
          "Y-Axis",
          currentYMergedExtended,
          handleYMergedChange,
        )}
        {renderAxisControl(
          "Size",
          currentSizeMergedExtended,
          handleSizeMergedChange,
        )}
      </View>
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    // Border/shadow is provided by the wrapping panel, not this component.
    container: {
      width: "100%",
    },
    title: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 12,
    },
    axisGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
      width: "100%",
      alignItems: "flex-start",
    },
    axisSection: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 320,
      minWidth: 260,
    },
    axisSectionLabel: {
      fontSize: 12,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 6,
      opacity: 0.8,
    },
    // Compact label for landscape mode
    axisSectionLabelCompact: {
      fontSize: 10,
      marginBottom: 4,
      letterSpacing: 0.3,
    },
    pillboxRows: {
      width: "100%",
      gap: 4,
    },
    modeChip: {
      flex: 1,
      minWidth: 0,
    },
    pillbox: {
      borderRadius: 999,
      width: "100%",
    },
    dropdownOverlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "center",
      alignItems: "center",
      padding: 10,
    },
    dropdownModal: {
      backgroundColor: colours.background,
      borderRadius: 8,
      width: "100%",
      maxWidth: 300,
      maxHeight: "60%",
      ...(Platform.OS === "web"
        ? {
            boxShadow: "0 4px 8px rgba(0, 0, 0, 0.3)",
          }
        : {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 8,
          }),
      elevation: 8,
    },
    dropdownHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: 12,
      paddingHorizontal: 16,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    dropdownHeaderText: {
      fontSize: 16,
      fontWeight: "600",
      color: colours.text,
    },
    dropdownCloseButton: {
      padding: 4,
    },
    dropdownScrollView: {
      maxHeight: 320,
    },
    dropdownOption: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: 12,
      paddingHorizontal: 16,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    dropdownOptionActive: {
      backgroundColor: colours.primary,
      borderColor: colours.primary,
    },
    dropdownOptionText: {
      fontSize: 14,
      color: colours.text,
      flex: 1,
    },
    dropdownOptionTextActive: {
      color: colours.text,
      fontWeight: "700",
    },
  });

export default ScatterAxisControls;
