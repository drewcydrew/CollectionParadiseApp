import React, { useEffect, useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  Modal,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Button from "../Button";
import ButtonGroup from "../ButtonGroup";
import Chip from "../Chip";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import {
  MergedDisplayMode,
  parseMergedDisplayMode,
  createMergedDisplayMode,
} from "../../types/types";
import {
  AnalyzeChartVisibilityConfig,
  AnalyzeDisplayVisibilityConfig,
  DEFAULT_TOP_TITLES_MONTHS,
  TIMEFRAME_DATA_TYPES,
  TOP_TITLES_TIMEFRAME_OPTIONS,
  TopTitlesMonths,
} from "./ChartControlsShared";
import {
  PillboxLayout,
  PillboxOption,
  estimateChipWidth,
  findRedundantWords,
  labelForTier,
  maxTier,
  pickPillboxLayout,
  removeParentheticals,
  removeWords,
  splitSectionWidths,
} from "./chartControlLayout";

const SECTION_GAP = 12;
const SECTION_MIN_WIDTH = 180;

export type ChartType =
  | "pie"
  | "bar"
  | "stacked"
  | "scatter"
  | "activity"
  | "checkouts"
  | "monthly"
  | "activityCheckouts"
  | "checkoutOverTime"
  | "table";

// NEW: Remove hardcoded DataType - now it's just a string
export type DataType = string;

interface ChartControlsProps {
  // Data type dropdown
  dataType: DataType;
  onDataTypeChange: (type: DataType) => void;
  availableDataTypes?: DataType[];
  loadedDataTypes?: DataType[];

  // Top Titles timeframe
  topTitlesMonths?: TopTitlesMonths;
  onTopTitlesMonthsChange?: (months: TopTitlesMonths) => void;
  // Chart display type buttons
  chartType: ChartType;
  onChartTypeChange: (type: ChartType) => void;

  // NEW: Display mode controls
  displayMode:
    | "checkouts"
    | "items"
    | "price"
    | "onLoanPercent"
    | "pricePerCheckout"
    | "relativeUse";
  onDisplayModeChange: (
    mode:
      | "checkouts"
      | "items"
      | "price"
      | "onLoanPercent"
      | "pricePerCheckout"
      | "relativeUse",
  ) => void;
  valueType: "total" | "average";
  onValueTypeChange: (type: "total" | "average") => void;

  // NEW: Scatter chart axis controls
  scatterXAxisMode: "checkouts" | "items" | "price";
  onScatterXAxisModeChange: (mode: "checkouts" | "items" | "price") => void;
  scatterYAxisMode: "checkouts" | "items" | "price";
  onScatterYAxisModeChange: (mode: "checkouts" | "items" | "price") => void;
  scatterXValueType: "total" | "average";
  onScatterXValueTypeChange: (type: "total" | "average") => void;
  scatterYValueType: "total" | "average";
  onScatterYValueTypeChange: (type: "total" | "average") => void;
  scatterSizeMode:
    "onLoanPercent" | "items" | "checkouts" | "price" | "pricePerCheckout";
  onScatterSizeModeChange: (
    mode:
      "onLoanPercent" | "items" | "checkouts" | "price" | "pricePerCheckout",
  ) => void;
  scatterSizeValueType: "total" | "average";
  onScatterSizeValueTypeChange: (type: "total" | "average") => void;

  // Status counts for conditional rendering
  availableCount?: number;
  onLoanCount?: number;
  notAvailableCount?: number;
  missingCount?: number;
  originalAvailableCount?: number;
  originalOnLoanCount?: number;
  originalNotAvailableCount?: number;
  originalMissingCount?: number;
  analyzeDisplayVisibility?: AnalyzeDisplayVisibilityConfig;
  analyzeChartVisibility?: AnalyzeChartVisibilityConfig;
}

const ChartControls: React.FC<ChartControlsProps> = ({
  dataType,
  onDataTypeChange,
  availableDataTypes = [], // NEW: Default to empty array, will be populated dynamically
  loadedDataTypes = [],
  topTitlesMonths = DEFAULT_TOP_TITLES_MONTHS,
  onTopTitlesMonthsChange,
  chartType,
  onChartTypeChange,
  displayMode,
  onDisplayModeChange,
  valueType,
  onValueTypeChange,
  scatterXAxisMode,
  onScatterXAxisModeChange,
  scatterYAxisMode,
  onScatterYAxisModeChange,
  scatterXValueType,
  onScatterXValueTypeChange,
  scatterYValueType,
  onScatterYValueTypeChange,
  scatterSizeMode,
  onScatterSizeModeChange,
  scatterSizeValueType,
  onScatterSizeValueTypeChange,
  availableCount = 0,
  onLoanCount = 0,
  notAvailableCount = 0,
  missingCount = 0,
  originalAvailableCount = 0,
  originalOnLoanCount = 0,
  originalNotAvailableCount = 0,
  originalMissingCount = 0,
  analyzeDisplayVisibility,
  analyzeChartVisibility,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const [containerWidth, setContainerWidth] = useState<number | null>(null);

  const effectiveDisplayVisibility: AnalyzeDisplayVisibilityConfig = {
    onLoanPercent: true,
    relativeUse: true,
    items: true,
    checkouts: true,
    price: true,
    pricePerCheckout: true,
    ...(analyzeDisplayVisibility || {}),
  };
  const effectiveChartVisibility: AnalyzeChartVisibilityConfig = {
    pie: true,
    bar: true,
    stacked: true,
    timeline: true,
    history: true,
    plot: true,
    table: true,
    ...(analyzeChartVisibility || {}),
  };

  // Dropdown visibility states
  const [dataTypeDropdownVisible, setDataTypeDropdownVisible] = useState(false);
  const [displayDropdownVisible, setDisplayDropdownVisible] = useState(false);

  const displayOptions: {
    label: string;
    value: string;
    tiers: string[];
  }[] = [
    {
      label: "On-Loan %",
      value: "onLoanPercent",
      tiers: ["On-Loan %", "On-Loan %", "O-L%"],
    },
    {
      label: "Relative Use",
      value: "relativeUse",
      tiers: ["Relative Use", "Rel. Use", "Rel"],
    },
    { label: "Items", value: "items", tiers: ["Items", "Items", "Items"] },
    {
      label: "Checkouts (Total)",
      value: "checkouts-total",
      tiers: ["Checkouts (Total)", "Checkouts Tot", "Chk T"],
    },
    {
      label: "Checkouts (Average)",
      value: "checkouts-avg",
      tiers: ["Checkouts (Average)", "Checkouts Avg", "Chk A"],
    },
    {
      label: "Price (Total)",
      value: "price-total",
      tiers: ["Price (Total)", "Price Tot", "Pr T"],
    },
    {
      label: "Price (Average)",
      value: "price-avg",
      tiers: ["Price (Average)", "Price Avg", "Pr A"],
    },
    {
      label: "Price/C.O. (Total)",
      value: "pricePerCheckout-total",
      tiers: ["Price/C.O. (Total)", "Price/C.O.", "P/C"],
    },
  ].filter((option) => {
    if (option.value === "onLoanPercent") {
      return effectiveDisplayVisibility.onLoanPercent;
    }
    if (option.value === "relativeUse") {
      return effectiveDisplayVisibility.relativeUse;
    }
    if (option.value === "items") {
      return effectiveDisplayVisibility.items;
    }
    if (option.value.startsWith("checkouts")) {
      return effectiveDisplayVisibility.checkouts;
    }
    if (option.value.startsWith("pricePerCheckout")) {
      return effectiveDisplayVisibility.pricePerCheckout;
    }
    if (option.value.startsWith("price")) {
      return effectiveDisplayVisibility.price;
    }
    return true;
  });

  // NEW: Dynamic data type labels - now generates labels from available types
  const getDataTypeLabel = (type: string): string => {
    // First, try to preserve the original title if it's descriptive enough
    if (type && type.length > 3 && !type.toLowerCase().includes("unknown")) {
      // For multi-word titles, just return them as-is with proper capitalization
      if (type.includes(" ")) {
        return type;
      }

      // For single words or short phrases, apply transformations
      const cleanType = type.toLowerCase().trim();

      // Only apply special case transformations for simple/generic terms
      if (cleanType === "collection") return "Collection";
      if (cleanType === "library") return "Library";
      if (cleanType === "age") return "Age";
      if (cleanType === "inactivity" || cleanType === "activity")
        return "Activity";
      if (cleanType === "circulation" || cleanType === "charges")
        return "Circulation";
      if (cleanType === "status") return "Status";
      if (cleanType === "type") return "Type";
      if (cleanType === "category") return "Category";
      if (cleanType === "author") return "Author";
      if (cleanType === "title") return "Title";
      if (cleanType === "group" || cleanType === "groups") return "Groups";
      if (cleanType.includes("current location")) return "Current Location";
      if (
        cleanType.includes("checkout location") ||
        cleanType.includes("location")
      )
        return "Checkout Location";
      if (
        cleanType.includes("transaction") ||
        cleanType.includes("transaction history")
      )
        return "Transaction History";

      // For anything else, just capitalize first letter
      return type.charAt(0).toUpperCase() + type.slice(1);
    }

    // Fallback for empty or very short strings
    return type || "Data";
  };

  const isCheckoutLocation =
    dataType.toLowerCase().includes("checkout location") ||
    dataType.toLowerCase().includes("transaction") ||
    dataType.toLowerCase() === "location";

  // Get current data type label
  const currentDataTypeLabel =
    availableDataTypes.length > 0 ? getDataTypeLabel(dataType) : "No Data";
  const currentDisplayLabel =
    displayOptions.find(
      (option) =>
        option.value === createMergedDisplayMode(displayMode, valueType),
    )?.label ?? "";
  const abbreviateDataTypeLabel = (label: string): string => {
    const clean = label.trim();
    const lookup: Record<string, string> = {
      Collection: "Col",
      Library: "Lib",
      Status: "Stat",
      Type: "Type",
      Age: "Age",
      Activity: "Act",
      Circulation: "Circ",
      Geography: "Geo",
      Category: "Cat",
      Author: "Auth",
      Title: "Title",
      Groups: "Grp",
      "Collection Groups Distribution": "Col Grp",
      "Collection Groups": "Col Grp",
      "Collection Group": "Col Grp",
      "Item Type": "Type",
      "Crop Type": "Crop",
      "Checkout Location": "Location",
      "Current Location": "Current",
      "Notes (Top 50)": "Notes",
      "Transaction History": "Trans",
    };
    if (lookup[clean]) return lookup[clean];
    if (clean.length <= 6) return clean;
    return clean
      .split(/\s+/)
      .map((part) => part.slice(0, 3))
      .join(" ");
  };
  const dataPillboxOptions: PillboxOption[] = (() => {
    const fullLabels = availableDataTypes.map(getDataTypeLabel);
    const redundantWords = findRedundantWords(fullLabels);
    return availableDataTypes.map((type, index) => {
      const full = fullLabels[index];
      const short = removeWords(full, redundantWords);
      const compact = removeParentheticals(short);
      return {
        value: type,
        labels: [short, compact, abbreviateDataTypeLabel(compact)],
        hasIcon: loadedDataTypes.includes(type),
      };
    });
  })();
  const displayPillboxOptions: PillboxOption[] = displayOptions.map(
    (option) => ({ value: option.value, labels: option.tiers }),
  );
  const showDataSection = availableDataTypes.length > 1;
  const sectionLayout = (() => {
    if (containerWidth === null) return null;
    if (!showDataSection) {
      return {
        dataWidth: 0,
        displayWidth: containerWidth,
        data: pickPillboxLayout(dataPillboxOptions, containerWidth),
        display: pickPillboxLayout(displayPillboxOptions, containerWidth),
      };
    }
    const split = splitSectionWidths(
      dataPillboxOptions,
      displayPillboxOptions,
      Math.floor(containerWidth - SECTION_GAP),
      SECTION_MIN_WIDTH,
    );
    const sideBySide =
      split.first.fits &&
      split.second.fits &&
      split.first.tier <= Math.min(1, maxTier(dataPillboxOptions)) &&
      split.second.tier <= Math.min(1, maxTier(displayPillboxOptions));
    return sideBySide
      ? {
          dataWidth: split.firstWidth,
          displayWidth: split.secondWidth,
          data: split.first,
          display: split.second,
        }
      : {
          dataWidth: containerWidth,
          displayWidth: containerWidth,
          data: pickPillboxLayout(dataPillboxOptions, containerWidth),
          display: pickPillboxLayout(displayPillboxOptions, containerWidth),
        };
  })();
  const dataLayout =
    sectionLayout?.data ??
    pickPillboxLayout(dataPillboxOptions, containerWidth ?? 0);
  const displayLayout =
    sectionLayout?.display ??
    pickPillboxLayout(displayPillboxOptions, containerWidth ?? 0);
  const dataUsesDropdown = containerWidth === null || !dataLayout.fits;
  const displayUsesDropdown = containerWidth === null || !displayLayout.fits;

  const chartOptions = (
    isCheckoutLocation
      ? [{ label: "History", value: "checkoutOverTime", visible: true }]
      : [
          { label: "Pie", value: "pie", visible: effectiveChartVisibility.pie },
          {
            label: "Bar",
            value: "checkouts",
            visible: effectiveChartVisibility.bar,
          },
          {
            label: "Stack",
            value: "stacked",
            visible: effectiveChartVisibility.stacked,
          },
          {
            label: "Timeline",
            value: "activity",
            visible: effectiveChartVisibility.timeline,
          },
          {
            label: "History",
            value: "checkoutOverTime",
            visible: effectiveChartVisibility.history,
          },
          {
            label: "Table",
            value: "table",
            visible: effectiveChartVisibility.table,
          },
          {
            label: "Plot",
            value: "scatter",
            visible: effectiveChartVisibility.plot,
          },
        ]
  ).filter((option) => option.visible);

  useEffect(() => {
    if (isCheckoutLocation && chartType !== "checkoutOverTime") {
      onChartTypeChange("checkoutOverTime");
      return;
    }

    const hasCurrentChart = chartOptions.some(
      (option) => option.value === chartType,
    );
    if (!hasCurrentChart && chartOptions.length > 0) {
      onChartTypeChange(chartOptions[0].value as ChartType);
    }

    const currentDisplay = createMergedDisplayMode(displayMode, valueType);
    const hasCurrentDisplay = displayOptions.some(
      (option) => option.value === currentDisplay,
    );
    if (!hasCurrentDisplay && displayOptions.length > 0) {
      const { displayMode: mode, valueType: type } = parseMergedDisplayMode(
        displayOptions[0].value as MergedDisplayMode,
      );
      onDisplayModeChange(mode);
      onValueTypeChange(type);
      if (chartType === "scatter" && mode !== "relativeUse") {
        onScatterSizeModeChange(mode);
        onScatterSizeValueTypeChange(type);
      }
    }
  }, [
    isCheckoutLocation,
    chartType,
    chartOptions,
    displayMode,
    valueType,
    displayOptions,
    onChartTypeChange,
    onDisplayModeChange,
    onValueTypeChange,
    onScatterSizeModeChange,
    onScatterSizeValueTypeChange,
  ]);

  // Handle data type selection
  const handleDataTypeSelect = (type: DataType) => {
    onDataTypeChange(type);
    setDataTypeDropdownVisible(false);
  };

  const handleDisplaySelect = (value: string) => {
    const { displayMode: mode, valueType: type } = parseMergedDisplayMode(
      value as MergedDisplayMode,
    );
    onDisplayModeChange(mode);
    onValueTypeChange(type);
    if (chartType === "scatter" && mode !== "relativeUse") {
      onScatterSizeModeChange(mode);
      onScatterSizeValueTypeChange(type);
    }
    setDisplayDropdownVisible(false);
  };

  const renderPillboxRows = (
    layout: PillboxLayout,
    isActive: (value: string) => boolean,
    onSelect: (value: string) => void,
    accessibilityLabel: (value: string) => string,
  ) => (
    <View style={themedStyles.pillboxRows}>
      {layout.rows.map((row, index) => (
        <ButtonGroup key={index} style={themedStyles.pillbox}>
          {row.map((option) => {
            const label = labelForTier(option, layout.tier);
            return (
              <Chip
                key={option.value}
                label={label}
                selected={isActive(option.value)}
                tone="primary"
                subtle
                size="sm"
                icon={option.hasIcon ? "checkmark-circle-outline" : undefined}
                style={[
                  themedStyles.chartChip,
                  { flexGrow: estimateChipWidth(label, option.hasIcon) },
                ]}
                onPress={() => onSelect(option.value)}
                accessibilityLabel={accessibilityLabel(option.value)}
              />
            );
          })}
        </ButtonGroup>
      ))}
    </View>
  );

  // Reusable dropdown component for controls
  interface ControlDropdownOption {
    label: string;
    value: string;
    icon?: React.ReactNode;
    disabled?: boolean;
  }

  interface ControlDropdownProps {
    visible: boolean;
    onClose: () => void;
    title: string;
    currentValue: string | string[];
    options: ControlDropdownOption[];
    onSelect: (value: string) => void;
    multiSelect?: boolean;
  }

  const ControlDropdown: React.FC<ControlDropdownProps> = ({
    visible,
    onClose,
    title,
    currentValue,
    options,
    onSelect,
    multiSelect = false,
  }) => (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={themedStyles.dropdownOverlay}
        onPress={onClose}
        activeOpacity={1}
      >
        <View style={themedStyles.dropdownModal}>
          <View style={themedStyles.dropdownHeader}>
            <Text style={themedStyles.dropdownHeaderText}>{title}</Text>
            <TouchableOpacity
              onPress={onClose}
              style={themedStyles.dropdownCloseButton}
            >
              <Ionicons name="close" size={20} color={colours.text} />
            </TouchableOpacity>
          </View>
          <ScrollView style={themedStyles.dropdownScrollView}>
            {options.map((option) => {
              const isActive = Array.isArray(currentValue)
                ? currentValue.includes(option.value)
                : currentValue === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={[
                    themedStyles.dropdownOption,
                    isActive && themedStyles.dropdownOptionActive,
                  ]}
                  onPress={() => onSelect(option.value)}
                  disabled={option.disabled}
                >
                  {option.icon && (
                    <View style={themedStyles.dropdownOptionIcon}>
                      {option.icon}
                    </View>
                  )}
                  <Text
                    style={[
                      themedStyles.dropdownOptionText,
                      isActive && themedStyles.dropdownOptionTextActive,
                      option.disabled && { opacity: 0.5 },
                    ]}
                  >
                    {option.label}
                  </Text>
                  {isActive && (
                    <Ionicons name="checkmark" size={16} color={colours.text} />
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </TouchableOpacity>
    </Modal>
  );

  return (
    <View
      style={themedStyles.wrapper}
      onLayout={(event) => setContainerWidth(event.nativeEvent.layout.width)}
    >
      {showDataSection && (
        <View
          style={[
            themedStyles.section,
            sectionLayout && themedStyles.sectionSized,
            sectionLayout && { width: sectionLayout.dataWidth },
          ]}
        >
          <Text style={themedStyles.sectionLabel}>Data</Text>
          {dataUsesDropdown ? (
            <>
              <Button
                label={currentDataTypeLabel}
                icon="chevron-down"
                iconPosition="right"
                variant="neutral"
                size="md"
                fullWidth
                onPress={() => setDataTypeDropdownVisible(true)}
                accessibilityLabel={`Select data type: ${currentDataTypeLabel}`}
              />

              <Modal
                visible={dataTypeDropdownVisible}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setDataTypeDropdownVisible(false)}
              >
                <TouchableOpacity
                  style={themedStyles.dropdownOverlay}
                  onPress={() => setDataTypeDropdownVisible(false)}
                  activeOpacity={1}
                >
                  <View style={themedStyles.dropdownModal}>
                    <View style={themedStyles.dropdownHeader}>
                      <Text style={themedStyles.dropdownHeaderText}>
                        Select Data Type
                      </Text>
                      <TouchableOpacity
                        onPress={() => setDataTypeDropdownVisible(false)}
                        style={themedStyles.dropdownCloseButton}
                      >
                        <Ionicons name="close" size={20} color={colours.text} />
                      </TouchableOpacity>
                    </View>
                    <ScrollView style={themedStyles.dropdownScrollView}>
                      {availableDataTypes.map((type) => {
                        const isLoaded = loadedDataTypes.includes(type);
                        const isActive = dataType === type;
                        return (
                          <TouchableOpacity
                            key={type}
                            style={[
                              themedStyles.dropdownOption,
                              isLoaded && themedStyles.dropdownOptionLoaded,
                              isActive && themedStyles.dropdownOptionActive,
                            ]}
                            onPress={() => handleDataTypeSelect(type)}
                          >
                            <Text
                              style={[
                                themedStyles.dropdownOptionText,
                                isLoaded &&
                                  themedStyles.dropdownOptionTextLoaded,
                                isActive &&
                                  themedStyles.dropdownOptionTextActive,
                              ]}
                            >
                              {getDataTypeLabel(type)}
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
            </>
          ) : (
            <View style={themedStyles.pillboxContent}>
              {renderPillboxRows(
                dataLayout,
                (value) => dataType === value,
                handleDataTypeSelect,
                (value) => `Select data type: ${getDataTypeLabel(value)}`,
              )}
            </View>
          )}
        </View>
      )}

      <View
        style={[
          themedStyles.section,
          sectionLayout && themedStyles.sectionSized,
          sectionLayout && { width: sectionLayout.displayWidth },
        ]}
      >
        {TIMEFRAME_DATA_TYPES.includes(dataType) ? (
          <View style={themedStyles.pillboxContent}>
            <Text style={themedStyles.sectionLabel}>Timeframe</Text>
            <ButtonGroup style={themedStyles.pillbox}>
              {TOP_TITLES_TIMEFRAME_OPTIONS.map((option) => (
                <Chip
                  key={String(option.value)}
                  label={option.label}
                  selected={topTitlesMonths === option.value}
                  tone="primary"
                  subtle
                  size="sm"
                  style={[
                    themedStyles.chartChip,
                    { flexGrow: estimateChipWidth(option.label, false) },
                  ]}
                  onPress={() => onTopTitlesMonthsChange?.(option.value)}
                  accessibilityLabel={`Timeframe: ${option.label}`}
                />
              ))}
            </ButtonGroup>
          </View>
        ) : (
          <>
            <Text style={themedStyles.sectionLabel}>Display</Text>
            {displayUsesDropdown ? (
              <>
                <Button
                  label={currentDisplayLabel}
                  icon="chevron-down"
                  iconPosition="right"
                  variant="neutral"
                  size="md"
                  fullWidth
                  onPress={() => setDisplayDropdownVisible(true)}
                  accessibilityLabel={`Display settings: ${currentDisplayLabel}`}
                />

                <ControlDropdown
                  visible={displayDropdownVisible}
                  onClose={() => setDisplayDropdownVisible(false)}
                  title="Display Settings"
                  currentValue={createMergedDisplayMode(displayMode, valueType)}
                  options={displayOptions}
                  onSelect={handleDisplaySelect}
                />
              </>
            ) : (
              <View style={themedStyles.pillboxContent}>
                {renderPillboxRows(
                  displayLayout,
                  (value) =>
                    createMergedDisplayMode(displayMode, valueType) ===
                    (value as MergedDisplayMode),
                  handleDisplaySelect,
                  (value) =>
                    `Display ${
                      displayOptions.find((option) => option.value === value)
                        ?.label ?? value
                    }`,
                )}
              </View>
            )}
          </>
        )}
      </View>
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    // Simplified wrapper - no panel styling, just flex layout
    wrapper: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "flex-start",
      gap: 12,
      width: "100%",
    },

    // Base section - evenly distribute space on wide screens, wrap on narrow
    section: {
      alignItems: "center",
      flexGrow: 1,
      flexBasis: 0,
      minWidth: 180,
    },

    sectionSized: {
      flexGrow: 0,
      flexBasis: "auto",
      minWidth: 0,
    },

    sectionLabel: {
      fontSize: 13,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 8,
      textTransform: "uppercase",
      letterSpacing: 0.5,
      textAlign: "center",
    },

    pillboxContent: {
      width: "100%",
    },

    controlSummaryText: {
      fontSize: 11,
      fontWeight: "500",
      color: colours.idleText,
      textAlign: "center",
      marginBottom: 6,
    },

    pillboxRows: {
      width: "100%",
      gap: 4,
    },

    pillbox: {
      borderRadius: 999,
      width: "100%",
    },

    chartChip: {
      minWidth: 0,
      flexBasis: 0,
      minHeight: 40,
    },

    chartButtonGroup: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 4,
      justifyContent: "center",
    },

    chartButton: {
      flexDirection: "column",
      alignItems: "center",
      paddingVertical: 8,
      paddingHorizontal: 6,
      borderRadius: 8,
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
      gap: 3,
      minWidth: 48,
      flex: 1,
      maxWidth: 60,
      height: 44,
      justifyContent: "center",
      ...(Platform.OS === "web"
        ? {
            boxShadow: "0 1px 2px rgba(0, 0, 0, 0.1)",
          }
        : {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.1,
            shadowRadius: 2,
          }),
      elevation: 2,
    },

    chartButtonLoaded: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.primary,
      borderWidth: 1.5,
      ...(Platform.OS === "web"
        ? {
            boxShadow: "0 2px 3px rgba(15, 129, 128, 0.18)",
          }
        : {
            shadowColor: colours.primary,
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.18,
            shadowRadius: 3,
          }),
      elevation: 2,
    },
    chartButtonActive: {
      backgroundColor: colours.primary,
      borderColor: colours.primary,
      borderWidth: 1.5,
      ...(Platform.OS === "web"
        ? {
            boxShadow: "0 2px 3px rgba(15, 129, 128, 0.35)",
          }
        : {
            shadowColor: colours.primary,
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.28,
            shadowRadius: 3,
          }),
      elevation: 3,
    },
    chartButtonText: {
      fontSize: 10,
      fontWeight: "500",
      color: colours.idleText,
      textAlign: "center",
      lineHeight: 12,
    },
    chartButtonTextLoaded: {
      color: colours.primary,
      fontWeight: "600",
    },

    chartButtonTextActive: {
      color: colours.text,
      fontWeight: "700",
    },

    // Keep existing dropdown modal styles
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
      maxHeight: 200,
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
    dropdownOptionLoaded: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.primary,
      borderWidth: 1,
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
    dropdownOptionTextLoaded: {
      color: colours.primary,
      fontWeight: "600",
    },
    dropdownOptionTextActive: {
      color: colours.text,
      fontWeight: "700",
    },
    dropdownOptionIcon: {
      marginRight: 8,
      width: 20,
      alignItems: "center",
      justifyContent: "center",
    },
  });

export default ChartControls;
