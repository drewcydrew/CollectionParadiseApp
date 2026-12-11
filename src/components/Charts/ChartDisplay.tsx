import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Switch,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import PieChartView from "./PieChart";
//import BarChartView from "./BarChart";
import StackedChartView from "./StackedChart";
import ScatterPlot from "./ScatterChart";
import { ChartExportData } from "./ChartExporter";
import type { TableExportSnapshot } from "./ChartExporter";
import { ChartData } from "../../types/types";
import { ChartSection } from "../../types/types";
import ActivityGanttChart from "./ActivityGanttChart";
import BarChart from "./BarChart";
import TableChart from "./TableChart";
import MonthlyCheckoutsChart from "./MonthlyCheckoutsChart";
import ActivityWithCheckoutsChart from "./ActivityWithCheckoutsChart";
import CheckoutOverTimeChart from "./CheckoutOverTimeChart";
import CheckoutLocationChart from "./CheckoutLocationChart";
import ChartLegend from "./ChartLegend";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { ChartType } from "./ChartControlsShared";
import Panel from "../Panel";

// ─── types ───────────────────────────
// Our internal chart item with added display properties
interface DisplayChartItem extends ChartData {
  percentage: number;
  color: string;
}

// Simplified Props interface - now takes a single ChartSection
interface ChartDisplayProps {
  chartSection: ChartSection; // Single chart section
  sectionIndex?: number; // Optional index for reference
  totalItems?: number; // Optional metadata
  onLoanItems?: number;
  availableItems?: number;
  loading?: boolean;
  error?: string | null;
  exportTrigger?: number;
  hideExportButton?: boolean;
  onExport?: (chartData: ChartExportData) => void; // Callback for export
  onTableExportSnapshotChange?: (
    sectionIndex: number,
    snapshot: TableExportSnapshot | null,
  ) => void;
  initialVisibleCategories?: Set<string>; // Categories to select initially (top 20, or top 100 for title charts)
  showExcludedItems?: boolean; // Accept excluded items prop from parent
  chartType?:
    | "pie"
    | "bar"
    | "stacked"
    | "scatter"
    | "activity"
    | "checkouts"
    | "monthly"
    | "activityCheckouts"
    | "checkoutOverTime"
    | "table"; // Accept chart type from parent
  // NEW: Accept display controls from parent
  displayMode?:
    | "checkouts"
    | "items"
    | "price"
    | "onLoanPercent"
    | "pricePerCheckout"
    | "relativeUse";
  valueType?: "total" | "average";
  scatterXAxisMode?:
    "checkouts" | "items" | "price" | "onLoanPercent" | "pricePerCheckout";
  scatterYAxisMode?:
    "checkouts" | "items" | "price" | "onLoanPercent" | "pricePerCheckout";
  scatterXValueType?: "total" | "average";
  scatterYValueType?: "total" | "average";
  scatterSizeMode?:
    "onLoanPercent" | "items" | "checkouts" | "price" | "pricePerCheckout";
  scatterSizeValueType?: "total" | "average";
  // Scatter axis control callbacks
  onScatterXAxisModeChange?: (
    mode:
      "checkouts" | "items" | "price" | "onLoanPercent" | "pricePerCheckout",
  ) => void;
  onScatterYAxisModeChange?: (
    mode:
      "checkouts" | "items" | "price" | "onLoanPercent" | "pricePerCheckout",
  ) => void;
  onScatterXValueTypeChange?: (type: "total" | "average") => void;
  onScatterYValueTypeChange?: (type: "total" | "average") => void;
  onScatterSizeModeChange?: (
    mode:
      "onLoanPercent" | "items" | "checkouts" | "price" | "pricePerCheckout",
  ) => void;
  onScatterSizeValueTypeChange?: (type: "total" | "average") => void;
  // Status filtering
  showAvailableItems?: boolean;
  showOnLoanItems?: boolean;
  showNotAvailableItems?: boolean;
  showMissingItems?: boolean;
  onShowAvailableItemsChange?: (show: boolean) => void;
  onShowOnLoanItemsChange?: (show: boolean) => void;
  onShowNotAvailableItemsChange?: (show: boolean) => void;
  onShowMissingItemsChange?: (show: boolean) => void;

  // Custom controls to render between chart and legend
  controls?: React.ReactNode;

  // Optional external legend state for wrapper-level toggle placement
  legendCollapsed?: boolean;
  onLegendToggle?: () => void;
  onChartTypeChange?: (type: ChartType) => void;

  // Custom renderer for checkout location chart (e.g. CheckoutLocationWithFiltering)
  renderLocationChart?: (props: {
    chartSection: ChartSection;
  }) => React.ReactNode;
}

const ChartDisplay: React.FC<ChartDisplayProps> = ({
  chartSection,
  sectionIndex = 0,
  totalItems = 0,
  onLoanItems = 0,
  availableItems = 0,
  loading = false,
  error = null,
  exportTrigger = 0,
  hideExportButton = false,
  onExport,
  onTableExportSnapshotChange,
  initialVisibleCategories,
  showExcludedItems = true,
  chartType: externalChartType,
  // NEW: Accept display controls from parent
  displayMode = "items",
  valueType = "total",
  scatterXAxisMode = "checkouts",
  scatterYAxisMode = "items",
  scatterXValueType = "total",
  scatterYValueType = "total",
  scatterSizeMode = "onLoanPercent",
  scatterSizeValueType = "total",
  // Scatter axis control callbacks
  onScatterXAxisModeChange,
  onScatterYAxisModeChange,
  onScatterXValueTypeChange,
  onScatterYValueTypeChange,
  onScatterSizeModeChange,
  onScatterSizeValueTypeChange,
  // Status filtering with defaults
  showAvailableItems = true,
  showOnLoanItems = true,
  showNotAvailableItems = true,
  showMissingItems = true,
  onShowAvailableItemsChange,
  onShowOnLoanItemsChange,
  onShowNotAvailableItemsChange,
  onShowMissingItemsChange,
  controls,
  legendCollapsed: controlledLegendCollapsed,
  onLegendToggle,
  onChartTypeChange,
  renderLocationChart,
}) => {
  const reportTableExportSnapshot = useCallback(
    (snapshot: TableExportSnapshot | null) =>
      onTableExportSnapshotChange?.(sectionIndex, snapshot),
    [onTableExportSnapshotChange, sectionIndex],
  );

  // Chart type state - use external chartType if provided, otherwise default
  const [chartType, setChartType] = useState<
    | "pie"
    | "bar"
    | "stacked"
    | "scatter"
    | "activity"
    | "checkouts"
    | "monthly"
    | "activityCheckouts"
    | "checkoutOverTime"
    | "table"
  >(externalChartType || "table");

  // Update internal chartType when external prop changes
  useEffect(() => {
    if (externalChartType) {
      setChartType(externalChartType);
    }
  }, [externalChartType]);

  const handleChartTypeChange = useCallback(
    (nextType: ChartType) => {
      setChartType(nextType);
      onChartTypeChange?.(nextType);
    },
    [onChartTypeChange],
  );

  // Track visible categories (now just for the single section)
  const [visibleCategories, setVisibleCategories] = useState<Set<string>>(
    new Set(),
  );

  const availableCategories =
    chartSection?.itemsByCategory
      ?.filter((item) => item.count > 0)
      .map((item) => item.category) ?? [];

  const allSelected =
    availableCategories.length > 0 &&
    availableCategories.every((category) => visibleCategories.has(category));

  // NEW: Track if categories have been manually modified by user
  const [userModifiedCategories, setUserModifiedCategories] =
    useState<boolean>(false);
  const lastSectionDataKeyRef = useRef<string | null>(null);

  // Legend collapsible state: starts tucked away so the chart stays readable.
  const [internalLegendCollapsed, setInternalLegendCollapsed] =
    useState<boolean>(true);
  const [statusPanelCollapsed, setStatusPanelCollapsed] =
    useState<boolean>(true);
  const legendCollapsed = controlledLegendCollapsed ?? internalLegendCollapsed;

  const collapseBothPanels = useCallback(() => {
    setInternalLegendCollapsed(true);
    setStatusPanelCollapsed(true);
  }, []);

  const toggleLegend = useCallback(() => {
    if (onLegendToggle) {
      setStatusPanelCollapsed(true);
      onLegendToggle();
      return;
    }

    if (legendCollapsed) {
      setInternalLegendCollapsed(false);
      setStatusPanelCollapsed(true);
      return;
    }

    collapseBothPanels();
  }, [collapseBothPanels, legendCollapsed, onLegendToggle]);

  const toggleStatusPanel = useCallback(() => {
    if (statusPanelCollapsed) {
      setInternalLegendCollapsed(true);
      setStatusPanelCollapsed(false);
      return;
    }

    collapseBothPanels();
  }, [collapseBothPanels, statusPanelCollapsed]);

  const { colours } = useTheme();

  const floatingChartOptions: Array<{
    value: ChartType;
    label: string;
    icon: string;
    iconSet: "ionicon" | "material";
  }> = [
    {
      value: "table",
      label: "Table",
      icon: "table",
      iconSet: "material",
    },
    { value: "pie", label: "Pie", icon: "pie-chart", iconSet: "ionicon" },
    { value: "checkouts", label: "Bar", icon: "bar-chart", iconSet: "ionicon" },
    {
      value: "stacked",
      label: "Stack",
      icon: "chart-bar-stacked",
      iconSet: "material",
    },
    {
      value: "activity",
      label: "Timeline",
      icon: "timeline-text-outline",
      iconSet: "material",
    },
    {
      value: "checkoutOverTime",
      label: "History",
      icon: "chart-gantt",
      iconSet: "material",
    },
    {
      value: "scatter",
      label: "Plot",
      icon: "chart-scatter-plot",
      iconSet: "material",
    },
  ];

  const statusItems = [
    {
      label: "Available",
      enabled: showAvailableItems,
      color: colours.primary,
      onToggle: () => onShowAvailableItemsChange?.(!showAvailableItems),
    },
    {
      label: "On Loan",
      enabled: showOnLoanItems,
      color: colours.secondary,
      onToggle: () => onShowOnLoanItemsChange?.(!showOnLoanItems),
    },
    {
      label: "Not Available",
      enabled: showNotAvailableItems,
      color: colours.graphExcluded || colours.graph6 || colours.idleText,
      onToggle: () => onShowNotAvailableItemsChange?.(!showNotAvailableItems),
    },
    {
      label: "Missing",
      enabled: showMissingItems,
      color: colours.quaternary,
      onToggle: () => onShowMissingItemsChange?.(!showMissingItems),
    },
  ];

  // Email modal state
  const [emailModalVisible, setEmailModalVisible] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [chartToExport, setChartToExport] = useState<ChartExportData | null>(
    null,
  );

  // Handle export trigger from parent
  useEffect(() => {
    if (exportTrigger > 0) {
      exportChart();
    }
  }, [exportTrigger]);

  const sectionDataKey =
    chartSection?.itemsByCategory
      ?.filter((item) => item.count > 0)
      .map(
        (item) =>
          `${item.category}:${item.count}:${item.available}:${item.onLoan}:${item.notAvailable}:${item.missing ?? 0}`,
      )
      .join("|") ?? "";

  // Initialize visible categories when the underlying chart data really changes.
  // This prevents a re-render from immediately overwriting user-driven select-all actions.
  useEffect(() => {
    if (!chartSection?.itemsByCategory?.length) return;
    if (lastSectionDataKeyRef.current === sectionDataKey) return;

    lastSectionDataKeyRef.current = sectionDataKey;
    setUserModifiedCategories(false);

    if (initialVisibleCategories && initialVisibleCategories.size > 0) {
      const validInitialCategories = availableCategories.filter((cat) =>
        initialVisibleCategories.has(cat),
      );
      setVisibleCategories(new Set(validInitialCategories));
      return;
    }

    setVisibleCategories(new Set(availableCategories));
  }, [
    availableCategories,
    chartSection,
    initialVisibleCategories,
    sectionDataKey,
  ]);

  // Format numbers safely
  const safeFormat = (value: number | undefined): string => {
    return typeof value === "number" ? value.toLocaleString() : "0";
  };

  const getChartTypeDisplayName = (chartType: string): string => {
    const chartTypeNames: Record<string, string> = {
      pie: "Pie Chart, shows category distribution",
      bar: "Bar Chart, shows category distribution",
      stacked: "Stacked Chart, shows category distribution with excluded items",
      scatter: "Scatter Plot, shows category checkouts against total items",
      activity: "Timeline Chart, shows category durations",
      checkoutOverTime: "History Chart, shows checkout trends over time",
      checkouts: "Bar Chart, shows category checkouts",
      table: "Table, shows items, checkouts and price by category",
    };
    return chartTypeNames[chartType] || "Chart";
  };

  // Generate a color for a category
  const getCategoryColor = (category: string): string => {
    const colors = [
      colours.graph1,
      colours.graph2,
      colours.graph3,
      colours.graph4,
      colours.graph5,
      colours.graph6,
      colours.graph7,
      colours.graph8,
      colours.graph9,
      colours.graph10,
      colours.graph11,
      colours.graph12,
      colours.graph13,
      colours.graph14,
      colours.graph15,
      colours.graph16,
      colours.graph17,
      colours.graph18,
      colours.graph19,
      colours.graph20,
    ];

    // Use a simple index lookup based on category position within the current section
    if (chartSection?.itemsByCategory) {
      const categoryIndex = chartSection.itemsByCategory.findIndex(
        (item) => item.category === category,
      );

      // If category is found in current section, use its index to pick a color
      if (categoryIndex !== -1) {
        return colors[categoryIndex % colors.length];
      }
    }

    // Fallback to hash-based method if category not found in current section
    const hash = category
      .split("")
      .reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return colors[hash % colors.length];
  };

  // Toggle category visibility
  const toggleCategory = useCallback(
    (category: string) => {
      // Mark that user has manually modified categories
      setUserModifiedCategories(true);

      setVisibleCategories((prev) => {
        const next = new Set<string>(prev);

        if (next.has(category)) {
          next.delete(category);
        } else {
          next.add(category);
        }

        return next;
      });
    },
    [chartSection],
  );

  // Select or deselect all categories
  const toggleAllCategories = useCallback(() => {
    if (!chartSection?.itemsByCategory?.length) return;

    setUserModifiedCategories(true);

    const shouldSelectAll = !allSelected;

    if (shouldSelectAll) {
      setVisibleCategories(new Set(availableCategories));
    } else {
      setVisibleCategories(new Set());
    }
  }, [allSelected, availableCategories, chartSection]);

  // Export chart data
  const exportChart = () => {
    if (!chartSection?.itemsByCategory?.length) return;

    // Process items and calculate percentages
    const processedItems = processChartItems(
      chartSection.itemsByCategory,
      showOnLoanItems,
      showExcludedItems,
    );

    // Get visible items
    const visibleItems = processedItems.filter((item) =>
      visibleCategories.has(item.category),
    );

    // Calculate totals
    const sectionTotal = processedItems.reduce(
      (sum, item) => sum + item.count,
      0,
    );
    const sectionOnLoan = processedItems.reduce(
      (sum, item) => sum + item.onLoan,
      0,
    );
    const sectionAvailable = processedItems.reduce(
      (sum, item) => sum + item.available,
      0,
    );

    // Transform for chart
    const pieChartData = visibleItems.map((i) => ({
      name: i.category,
      value: i.count,
      color: i.color,
    }));

    const title = chartSection.title || `Chart ${sectionIndex + 1}`;
    const sectionKey = `section_${sectionIndex}`;

    // Create chart data with the correct structure for ChartExportData
    const chartData: ChartExportData = {
      title: "Library Analysis Chart",
      charts: {
        [sectionKey]: {
          type: "category", // Add required type field
          title,
          section: {
            includedItems: sectionTotal,
            excludedItems: 0,
            onLoanItems: sectionOnLoan,
            availableItems: sectionAvailable,
            itemsByCategory: visibleItems.map((item) => ({
              category: item.category,
              count: item.count,
              onLoan: item.onLoan || 0,
              available: item.available || 0,
              notAvailable: item.notAvailable || 0,
              missing: item.missing || 0,
              excludedItems: item.excludedItems || 0,
              percentage: item.percentage,
              color: item.color,
              checkoutsHistoricByMonth: item.checkoutsHistoricByMonth,
            })),
            libraryGroups: chartSection.libraryGroups,
          },
          // Update to handle scatter/stacked chart types for export
          chartType:
            chartType === "stacked" || chartType === "scatter"
              ? "bar"
              : chartType,
          barDisplayMode: displayMode,
          barValueType: valueType,
          pieChartData,
          visibleCats: visibleCategories,
          filteredBaseData: visibleItems,
          libraryGroups: chartSection.libraryGroups,
          total: sectionTotal,
        },
      },
      showOnLoanItems,
      activeChartType: sectionKey,
    };

    // Use the callback if provided, otherwise handle internally
    if (onExport) {
      onExport(chartData);
    } else {
      setChartToExport(chartData);
      setEmailModalVisible(true);
    }
  };

  // NEW: Function to create filtered ChartData based on status toggles
  const createFilteredChartData = (originalData: ChartData): ChartData => {
    // Calculate filtered counts based on what's toggled on
    const filteredAvailable = showAvailableItems ? originalData.available : 0;
    const filteredOnLoan = showOnLoanItems ? originalData.onLoan : 0;
    const filteredMissing = showMissingItems ? originalData.missing || 0 : 0;
    const filteredNotAvailable = showNotAvailableItems
      ? originalData.notAvailable || 0
      : 0;
    const filteredExcluded = 0;

    const filteredCount =
      filteredAvailable +
      filteredOnLoan +
      filteredMissing +
      filteredNotAvailable;

    // Calculate filtered financial totals from status details if available
    let filteredCharges = 0;
    let filteredPrice = 0;
    let filteredTurnover = 0;

    if (
      originalData.availableDetails ||
      originalData.onLoanDetails ||
      originalData.missingDetails
    ) {
      // Use detailed breakdown if available
      filteredCharges =
        (showAvailableItems
          ? originalData.availableDetails?.totalCharges || 0
          : 0) +
        (showNotAvailableItems
          ? originalData.notAvailableDetails?.totalCharges || 0
          : 0) +
        (showOnLoanItems ? originalData.onLoanDetails?.totalCharges || 0 : 0) +
        (showMissingItems
          ? originalData.missingDetails?.totalCharges || 0
          : 0);

      filteredPrice =
        (showAvailableItems
          ? originalData.availableDetails?.totalPrice || 0
          : 0) +
        (showNotAvailableItems
          ? originalData.notAvailableDetails?.totalPrice || 0
          : 0) +
        (showOnLoanItems ? originalData.onLoanDetails?.totalPrice || 0 : 0) +
        (showMissingItems
          ? originalData.missingDetails?.totalPrice || 0
          : 0);

      filteredTurnover =
        (showAvailableItems
          ? originalData.availableDetails?.totalTurnover || 0
          : 0) +
        (showNotAvailableItems
          ? originalData.notAvailableDetails?.totalTurnover || 0
          : 0) +
        (showOnLoanItems ? originalData.onLoanDetails?.totalTurnover || 0 : 0) +
        (showMissingItems
          ? originalData.missingDetails?.totalTurnover || 0
          : 0);
    } else {
      // FIXED: Fall back to proportional calculation - preserve original totals even with 0 checkouts
      // The key issue: items can have price/value even without checkouts
      if (filteredCount > 0 && originalData.count > 0) {
        const proportion = filteredCount / originalData.count;
        filteredCharges = (originalData.totalCharges || 0) * proportion;
        filteredPrice = (originalData.totalPrice || 0) * proportion;
        filteredTurnover = (originalData.totalTurnover || 0) * proportion;
      } else {
        // FIXED: If no filtered items, use 0, but if original data exists, preserve it
        filteredCharges = 0;
        filteredPrice = 0;
        filteredTurnover = 0;
      }
    }

    // FIXED: Calculate new averages based on filtered data - handle 0 checkout cases
    const averagePrice = filteredCount > 0 ? filteredPrice / filteredCount : 0;
    // For turnover, only calculate average if there are actual charges
    const averageTurnover =
      filteredCharges > 0 && filteredCount > 0
        ? filteredTurnover / filteredCount
        : 0;

    return {
      ...originalData,
      // Update counts to reflect filtering
      count: filteredCount,
      available: filteredAvailable,
      onLoan: filteredOnLoan,
      notAvailable: filteredNotAvailable,
      missing: filteredMissing,
      excludedItems: filteredExcluded,
      // Update financial totals
      totalCharges: filteredCharges,
      totalPrice: filteredPrice,
      totalTurnover: filteredTurnover,
      // Update averages
      averagePrice: averagePrice,
      averageAnnualTurnover: averageTurnover,
    };
  };

  // NEW: Function to prepare chart section with filtered data
  const prepareFilteredChartSection = (section: ChartSection): ChartSection => {
    if (!section?.itemsByCategory) return section;

    // Filter out excluded categories if needed
    let items = section.itemsByCategory;
    if (!showExcludedItems) {
      items = items.filter(
        (item) =>
          !item.category.toLowerCase().includes("excluded") &&
          !item.category.toLowerCase().includes("not matching"),
      );
    }

    // Apply status filtering to each item
    const filteredItems = items
      .map(createFilteredChartData)
      .filter((item) => item.count > 0); // Remove items with no filtered count

    return {
      ...section,
      itemsByCategory: filteredItems,
    };
  };

  const themedStyles = styles(colours);

  // Guard conditions - keep controls alive and show a subtle loading cue in the chart body during loading.
  if (loading) {
    return (
      <Panel
        style={themedStyles.panelLayout}
        contentStyle={themedStyles.blankChartContainer}
      >
        <ActivityIndicator size="small" color={colours.icon} />
        <Text style={themedStyles.loadingText}>Loading chart…</Text>
      </Panel>
    );
  }

  if (error) {
    return (
      <Panel
        style={themedStyles.panelLayout}
        contentStyle={themedStyles.errorContainer}
      >
        <Text style={themedStyles.errorText}>Error: {error}</Text>
      </Panel>
    );
  }

  if (!chartSection?.itemsByCategory?.length) {
    return (
      <Panel
        style={themedStyles.panelLayout}
        contentStyle={themedStyles.loadingContainer}
      >
        <Text style={themedStyles.loadingText}>No chart data available</Text>
      </Panel>
    );
  }

  // NEW: Create filtered chart section based on status toggles
  const filteredChartSection = prepareFilteredChartSection(chartSection);

  // Process the filtered chart items to add color and percentage
  const processedItems = processChartItems(
    filteredChartSection.itemsByCategory,
    true, // showOnLoan - not used anymore since filtering is done upstream
    true, // showExcluded - not used anymore since filtering is done upstream
  );

  // Filter to only visible items (category visibility toggles)
  const visibleItems = processedItems.filter(
    (item) => visibleCategories.has(item.category) && item.count > 0,
  );

  // Create an enhanced ChartSection with processed items
  const enhancedSection: ChartSection = {
    itemsByCategory: visibleItems,
    title: filteredChartSection.title || `Chart ${sectionIndex + 1}`,
  };

  // Calculate ORIGINAL totals from unfiltered data (for reference)
  const originalItems = chartSection.itemsByCategory;
  const originalTotal = originalItems.reduce(
    (sum, item) => sum + item.count,
    0,
  );
  const originalAvailable = originalItems.reduce(
    (sum, item) => sum + item.available,
    0,
  );
  const originalOnLoan = originalItems.reduce(
    (sum, item) => sum + item.onLoan,
    0,
  );
  const originalMissing = originalItems.reduce(
    (sum, item) => sum + (item.missing || 0),
    0,
  );

  // Calculate FILTERED totals from the filtered section
  const filteredItems = filteredChartSection.itemsByCategory;
  const visibleFilteredItems = filteredItems.filter((item) =>
    visibleCategories.has(item.category),
  );
  const filteredTotal = visibleFilteredItems.reduce(
    (sum, item) => sum + item.count,
    0,
  );

  const filteredAvailable = visibleFilteredItems.reduce(
    (sum, item) => sum + item.available,
    0,
  );
  const filteredOnLoan = visibleFilteredItems.reduce(
    (sum, item) => sum + item.onLoan,
    0,
  );
  const filteredMissing = visibleFilteredItems.reduce(
    (sum, item) => sum + (item.missing || 0),
    0,
  );

  // Calculate percentages based on FILTERED total
  const availablePercentage =
    filteredTotal > 0 && showAvailableItems
      ? ((filteredAvailable / filteredTotal) * 100).toFixed(1)
      : "0";
  const onLoanPercentage =
    filteredTotal > 0 && showOnLoanItems
      ? ((filteredOnLoan / filteredTotal) * 100).toFixed(1)
      : "0";
  const missingPercentage =
    filteredTotal > 0 && showMissingItems
      ? ((filteredMissing / filteredTotal) * 100).toFixed(1)
      : "0";

  // REMOVED: Effects for scatter chart axis relationships - these are now handled in ChartWrapper
  // The scatter axis values come from props and are managed by the parent component
  return (
    <>
      {/* Chart Panel */}
      <Panel style={themedStyles.panelLayout}>
        <View style={themedStyles.chartStage}>
          {/* Toggle (left) and export (right) share the same row so their tops align with the legend header */}
          <View style={themedStyles.chartTopBar}>
            <View style={themedStyles.chartTopBarLeftActions}>
              {/* Both closed: show both open buttons */}
              {legendCollapsed && statusPanelCollapsed && (
                <>
                  <TouchableOpacity
                    style={themedStyles.legendToggleButton}
                    onPress={toggleLegend}
                    accessibilityLabel="Show legend"
                  >
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={colours.text}
                    />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={themedStyles.statusToggleButton}
                    onPress={toggleStatusPanel}
                    accessibilityLabel="Show statuses"
                  >
                    <Ionicons name="filter" size={15} color={colours.text} />
                  </TouchableOpacity>
                </>
              )}

              {/* Legend open: show only its own close button */}
              {!legendCollapsed && (
                <TouchableOpacity
                  style={[
                    themedStyles.legendToggleButton,
                    themedStyles.panelToggleActive,
                  ]}
                  onPress={toggleLegend}
                  accessibilityLabel="Hide legend"
                >
                  <Ionicons
                    name="chevron-back"
                    size={18}
                    color={colours.primary}
                  />
                </TouchableOpacity>
              )}

              {/* Status open: show only its own close button */}
              {!statusPanelCollapsed && (
                <TouchableOpacity
                  style={[
                    themedStyles.statusToggleButton,
                    themedStyles.panelToggleActive,
                  ]}
                  onPress={toggleStatusPanel}
                  accessibilityLabel="Hide statuses"
                >
                  <Ionicons name="close" size={15} color={colours.primary} />
                </TouchableOpacity>
              )}
            </View>

            <View style={themedStyles.chartTopBarCenterActions}>
              {floatingChartOptions
                .filter((opt) => {
                  const title = chartSection?.title?.toLowerCase() || "";
                  if (
                    title.includes("location") ||
                    title.includes("transaction")
                  ) {
                    return opt.value === "checkoutOverTime";
                  }
                  return true;
                })
                .map((option) => {
                  const isActive = option.value === chartType;
                  return (
                    <TouchableOpacity
                      key={option.value}
                      style={[
                        themedStyles.chartTypeFloatButton,
                        isActive && themedStyles.chartTypeFloatButtonActive,
                      ]}
                      onPress={() => handleChartTypeChange(option.value)}
                      accessibilityLabel={`Show ${option.label} chart`}
                    >
                      {option.iconSet === "ionicon" ? (
                        <Ionicons
                          name={option.icon as keyof typeof Ionicons.glyphMap}
                          size={16}
                          color={isActive ? colours.primary : colours.text}
                        />
                      ) : (
                        <MaterialCommunityIcons
                          name={
                            option.icon as keyof typeof MaterialCommunityIcons.glyphMap
                          }
                          size={16}
                          color={isActive ? colours.primary : colours.text}
                        />
                      )}
                    </TouchableOpacity>
                  );
                })}
            </View>

            {!hideExportButton && (
              <TouchableOpacity
                style={themedStyles.exportAllButton}
                onPress={exportChart}
                accessibilityLabel="Export chart"
              >
                <Ionicons
                  name="share-outline"
                  size={17}
                  color={colours.primary || colours.text}
                />
                <Text style={themedStyles.exportAllButtonText}>Export chart</Text>
              </TouchableOpacity>
            )}
          </View>

          {!legendCollapsed && (
            <ChartLegend
              items={processedItems}
              visibleCategories={visibleCategories}
              onToggleCategory={toggleCategory}
              legendCollapsed={legendCollapsed}
              onToggleLegend={toggleLegend}
              allSelected={allSelected}
              onToggleAllCategories={toggleAllCategories}
              colours={colours}
            />
          )}

          {!statusPanelCollapsed && (
            <View style={themedStyles.statusPanel}>
              <View style={themedStyles.statusHeaderContainer}>
                <TouchableOpacity
                  style={themedStyles.statusToggleButtonInline}
                  onPress={toggleStatusPanel}
                  accessibilityLabel="Hide statuses"
                >
                  <Ionicons
                    name="chevron-back"
                    size={18}
                    color={colours.text}
                  />
                  <Text style={themedStyles.statusHeaderText}>Statuses</Text>
                </TouchableOpacity>
              </View>

              {statusItems.map((item) => (
                <TouchableOpacity
                  key={item.label}
                  style={[
                    themedStyles.statusItem,
                    !item.enabled && themedStyles.statusItemInactive,
                  ]}
                  onPress={item.onToggle}
                >
                  <View style={themedStyles.statusRow}>
                    <View
                      style={[
                        themedStyles.statusMarker,
                        { backgroundColor: item.color },
                      ]}
                    />
                    <View style={themedStyles.statusCheckBox}>
                      {item.enabled && (
                        <View
                          style={[
                            themedStyles.statusCheckBoxInner,
                            { backgroundColor: item.color },
                          ]}
                        />
                      )}
                    </View>
                    <Text
                      style={[
                        themedStyles.statusText,
                        !item.enabled && themedStyles.statusTextInactive,
                      ]}
                    >
                      {item.label}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Chart visualization */}
          <View style={themedStyles.chartContainer}>
            {chartType === "pie" ? (
              <PieChartView
                chartSection={enhancedSection}
                displayMode={displayMode}
                valueType={valueType}
                overallTotalValue={
                  displayMode === "items"
                    ? originalItems.reduce(
                        (sum, item) => sum + (item.count || 0),
                        0,
                      )
                    : displayMode === "checkouts"
                      ? originalItems.reduce(
                          (sum, item) => sum + (item.totalCharges || 0),
                          0,
                        )
                      : displayMode === "price"
                        ? originalItems.reduce(
                            (sum, item) => sum + (item.totalPrice || 0),
                            0,
                          )
                        : originalItems.reduce(
                            (sum, item) => sum + (item.count || 0),
                            0,
                          )
                }
                selectedTotalValue={
                  displayMode === "items"
                    ? visibleFilteredItems.reduce(
                        (sum, item) => sum + (item.count || 0),
                        0,
                      )
                    : displayMode === "checkouts"
                      ? visibleFilteredItems.reduce(
                          (sum, item) => sum + (item.totalCharges || 0),
                          0,
                        )
                      : displayMode === "price"
                        ? visibleFilteredItems.reduce(
                            (sum, item) => sum + (item.totalPrice || 0),
                            0,
                          )
                        : visibleFilteredItems.reduce(
                            (sum, item) => sum + (item.count || 0),
                            0,
                          )
                }
              />
            ) : chartType === "table" ? (
              <TableChart
                chartSection={enhancedSection}
                valueType={valueType}
                onExportSnapshotChange={reportTableExportSnapshot}
              />
            ) : chartType === "stacked" ? (
              <StackedChartView
                chartSection={enhancedSection}
                displayMode={displayMode}
                valueType={valueType}
              />
            ) : chartType === "activity" ? (
              <ActivityGanttChart
                chartSection={enhancedSection}
                displayMode={displayMode}
                valueType={valueType}
              />
            ) : chartType === "activityCheckouts" ? (
              <ActivityWithCheckoutsChart chartSection={enhancedSection} />
            ) : chartType === "checkouts" ? (
              <BarChart
                chartSection={enhancedSection}
                displayMode={displayMode}
                valueType={valueType}
                overallTotalValue={
                  displayMode === "items"
                    ? originalItems.reduce(
                        (sum, item) => sum + (item.count || 0),
                        0,
                      )
                    : displayMode === "checkouts"
                      ? originalItems.reduce(
                          (sum, item) => sum + (item.totalCharges || 0),
                          0,
                        )
                      : displayMode === "price"
                        ? originalItems.reduce(
                            (sum, item) => sum + (item.totalPrice || 0),
                            0,
                          )
                        : originalItems.reduce(
                            (sum, item) => sum + (item.count || 0),
                            0,
                          )
                }
                selectedTotalValue={
                  displayMode === "items"
                    ? visibleFilteredItems.reduce(
                        (sum, item) => sum + (item.count || 0),
                        0,
                      )
                    : displayMode === "checkouts"
                      ? visibleFilteredItems.reduce(
                          (sum, item) => sum + (item.totalCharges || 0),
                          0,
                        )
                      : displayMode === "price"
                        ? visibleFilteredItems.reduce(
                            (sum, item) => sum + (item.totalPrice || 0),
                            0,
                          )
                        : visibleFilteredItems.reduce(
                            (sum, item) => sum + (item.count || 0),
                            0,
                          )
                }
              />
            ) : chartType === "monthly" ? (
              <MonthlyCheckoutsChart chartSection={enhancedSection} />
            ) : chartType === "checkoutOverTime" ? (
              chartSection?.title?.toLowerCase().includes("location") ||
              chartSection?.title?.toLowerCase().includes("transaction") ? (
                renderLocationChart ? (
                  renderLocationChart({ chartSection })
                ) : (
                  <CheckoutLocationChart chartSection={chartSection} />
                )
              ) : (
                <CheckoutOverTimeChart chartSection={enhancedSection} />
              )
            ) : (
              <ScatterPlot
                chartSection={enhancedSection}
                xAxisMode={scatterXAxisMode}
                yAxisMode={scatterYAxisMode}
                xValueType={scatterXValueType}
                yValueType={scatterYValueType}
                sizeMode={scatterSizeMode}
                sizeValueType={scatterSizeValueType}
              />
            )}
          </View>
        </View>
      </Panel>
    </>
  );
};

// UPDATED: Simplified processChartItems since filtering is done upstream
const processChartItems = (
  items: ChartData[],
  showOnLoan: boolean, // Not used anymore but kept for compatibility
  showExcluded: boolean, // Not used anymore but kept for compatibility
): DisplayChartItem[] => {
  // Calculate the total for percentages
  const total = items.reduce((sum, item) => sum + item.count, 0);

  // Map items to include percentage and color - no filtering since it's done upstream
  const processedItems = items.map((item) => ({
    ...item,
    percentage: total > 0 ? (item.count / total) * 100 : 0,
    color: item.color || "", // Fallback to empty string if no color assigned
  }));

  return processedItems;
};

// Update styles to accept colours as a parameter
const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    panelLayout: {
      padding: 12,
    },

    // REMOVED: scrollContainer (no longer needed)
    // REMOVED: chartBlock (replaced by chartPanel and legendPanel)

    // ADD: Missing container style for fallback usage
    container: {
      flex: 1,
      padding: 16,
      backgroundColor: colours.panelBackground,
    },

    chartHeaderContainer: {
      flexDirection: "column",
      marginBottom: 16,
      gap: 12,
    },
    controlsSection: {
      marginTop: 8,
      marginBottom: 8,
    },
    chartDisplayShell: {
      position: "relative",
      width: "100%",
    },
    controlsPanel: {
      marginTop: 10,
      width: "100%",
      backgroundColor: "transparent",
      borderRadius: 0,
      borderWidth: 0,
      borderColor: "transparent",
      padding: 0,
      ...(Platform.OS === "web"
        ? {
            boxShadow: "none",
          }
        : {
            shadowColor: "transparent",
            shadowOffset: { width: 0, height: 0 },
            shadowOpacity: 0,
            shadowRadius: 0,
          }),
      elevation: 0,
    },
    chartStage: {
      position: "relative",
      width: "100%",
      minHeight: 260,
    },
    chartTopBar: {
      flexDirection: "row",
      alignItems: "center",
      width: "100%",
      minHeight: 36,
      marginBottom: 4,
      zIndex: 5,
      position: "relative",
      justifyContent: "space-between",
      gap: 12,
    },
    chartTopBarLeftActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      zIndex: 6,
    },
    chartTopBarCenterActions: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      minHeight: 32,
    },
    chartTypeFloatButton: {
      width: 32,
      height: 32,
      borderRadius: 12,
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
      justifyContent: "center",
      alignItems: "center",
      ...(Platform.OS === "web"
        ? {
            boxShadow: "0 1px 3px rgba(0, 0, 0, 0.12)",
          }
        : {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.1,
            shadowRadius: 2,
          }),
      elevation: 2,
    },
    chartTypeFloatButtonActive: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.primary,
      borderWidth: 1.5,
    },
    legendToggleButton: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      justifyContent: "center",
      alignItems: "center",
      ...(Platform.OS === "web"
        ? {
            boxShadow: "0 1px 3px rgba(0, 0, 0, 0.15)",
          }
        : {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.12,
            shadowRadius: 2,
          }),
      elevation: 3,
    },
    statusToggleButton: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      justifyContent: "center",
      alignItems: "center",
      ...(Platform.OS === "web"
        ? {
            boxShadow: "0 1px 3px rgba(0, 0, 0, 0.15)",
          }
        : {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.12,
            shadowRadius: 2,
          }),
      elevation: 3,
    },
    panelToggleActive: {
      borderColor: colours.primary,
      backgroundColor: colours.background,
    },
    statusPanel: {
      position: "absolute",
      top: 0,
      left: 0,
      width: 200,
      maxWidth: "70%",
      backgroundColor: colours.panelBackground,
      borderTopRightRadius: 12,
      borderBottomRightRadius: 12,
      borderWidth: 0,
      borderColor: "transparent",
      paddingHorizontal: 12,
      paddingTop: 8,
      paddingBottom: 12,
      ...(Platform.OS === "web"
        ? {
            boxShadow: "0 2px 8px rgba(0, 0, 0, 0.16)",
          }
        : {
            shadowColor: "#000",
            shadowOffset: { width: 2, height: 0 },
            shadowOpacity: 0.12,
            shadowRadius: 8,
          }),
      elevation: 6,
      overflow: "hidden",
      zIndex: 3,
    },
    statusHeaderContainer: {
      flexDirection: "row",
      alignItems: "center",
      paddingBottom: 8,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      marginBottom: 8,
    },
    statusToggleButtonInline: {
      flexDirection: "row",
      alignItems: "center",
      flexShrink: 1,
    },
    statusHeaderText: {
      fontSize: 15,
      fontWeight: "600",
      color: colours.text,
      marginLeft: 6,
    },
    statusItem: {
      width: "100%",
      paddingVertical: 8,
      paddingHorizontal: 8,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
      marginBottom: 8,
    },
    statusItemInactive: {
      opacity: 0.6,
    },
    statusRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    statusMarker: {
      width: 10,
      height: 10,
      borderRadius: 3,
    },
    statusCheckBox: {
      width: 16,
      height: 16,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 4,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: colours.panelBackground,
      marginLeft: 4,
    },
    statusCheckBoxInner: {
      width: 9,
      height: 9,
      borderRadius: 2,
    },
    statusText: {
      fontSize: 13,
      color: colours.text,
      flex: 1,
    },
    statusTextInactive: {
      color: colours.idleText,
    },
    chartTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colours.text,
      textAlign: "center",
      lineHeight: 22,
    },
    // Remove the chart type scroll container
    // chartTypeScrollContainer: {
    //   maxHeight: 40,
    // },
    // Updated compact chart type selector styles with flex wrapping
    selectorScrollContainer: {
      maxHeight: 120,
      marginBottom: 8,
    },
    selectorScrollContent: {
      paddingHorizontal: 4,
      gap: 16,
    },
    selectorGroup: {
      alignItems: "flex-start",
      minWidth: 120,
    },
    selectorGroupLabel: {
      fontSize: 12,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 8,
      textAlign: "center",
      alignSelf: "center",
    },
    selectorButtonGroup: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 4,
      justifyContent: "center",
    },
    selectorButton: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 6,
      paddingHorizontal: 8,
      borderRadius: 12,
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
      minHeight: 32,
      gap: 4,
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
    selectorButtonActive: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.text,
      borderWidth: 1.5,
      ...(Platform.OS === "web"
        ? {
            boxShadow: "0 2px 3px rgba(0, 0, 0, 0.2)",
          }
        : {
            shadowColor: colours.text,
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.2,
            shadowRadius: 3,
          }),
      elevation: 3,
    },
    selectorButtonText: {
      fontSize: 11,
      fontWeight: "500",
      color: colours.idleText,
    },
    selectorButtonTextActive: {
      color: colours.text,
      fontWeight: "600",
    },
    statusIndicator: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    // Add back the missing style properties
    chartStatsContainer: {
      alignItems: "center",
      marginBottom: 16,
      paddingHorizontal: 0,
    },
    chartStats: {
      fontSize: 16,
      fontWeight: "500",
      color: colours.text,
      textAlign: "center",
    },
    chartStatsDetail: {
      fontSize: 12,
      color: colours.idleText,
      textAlign: "center",
      marginTop: 4,
    },
    availableText: {
      color: colours.graphAvailable,
    },
    onLoanText: {
      color: colours.graphOnLoan,
    },
    missingText: {
      color: colours.graphMissing,
    },
    hiddenText: {
      color: "#999999",
      fontStyle: "italic",
    },
    excludedText: {
      color: colours.graphExcluded,
    },

    exportButtonContainer: {
      width: "100%",
      flexDirection: "row",
      justifyContent: "flex-end",
      marginBottom: 12,
      paddingHorizontal: 0, // No extra padding since panel has padding
      paddingTop: 0,
    },

    exportAllButton: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colours.background,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colours.border,
    },
    exportAllButtonText: {
      color: colours.text,
      fontSize: 13,
      marginLeft: 6,
    },

    // UPDATED: Chart container styling - now inside panel
    chartContainer: {
      width: "100%",
      marginBottom: 0, // No extra margin since panel handles spacing
      borderTopWidth: 0, // Remove borders since panel provides them
      borderBottomWidth: 0,
      paddingHorizontal: 0,
      marginHorizontal: 0,
      // Web-specific: ensure this doesn't create stacking context issues
      ...(Platform.OS === "web" && {
        position: "relative" as const,
        zIndex: 1,
      }),
    },

    loadingContainer: {
      height: 250,
      justifyContent: "center",
      alignItems: "center",
    },
    blankChartContainer: {
      height: 250,
      justifyContent: "center",
      alignItems: "center",
      gap: 8,
      padding: 16,
    },
    loadingText: {
      marginTop: 0,
      color: colours.text,
      fontSize: 12,
      textAlign: "center",
    },
    errorContainer: {
      height: 250,
      justifyContent: "center",
      alignItems: "center",
      padding: 16,
    },
    errorText: {
      color: colours.text,
      textAlign: "center",
    },
  });

export default ChartDisplay;
