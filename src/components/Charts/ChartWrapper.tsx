import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  ScrollView,
  Modal,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { captureRef } from "react-native-view-shot";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import ChartDisplay from "./ChartDisplay";
import { getDefaultVisibleLimit } from "./legendDefaults";
import ScatterAxisControls from "./ScatterAxisControls";
import {
  exportChartAsHtml,
  exportChartAsCsv,
  sendFileByEmail,
  generateHtmlContent,
  generateCsvContent,
  ChartExportData,
  TableExportSnapshot,
} from "./ChartExporter";
import ExportOptionsModal, { ExportFormat } from "./ExportOptionsModal";
import { useTheme } from "../../context/ThemeContext";
import { useSettings } from "../../context/EndpointSettings";
import { lightColours } from "../../styles/colours";
import { ChartSection } from "../../types/types";
import {
  AnalyzeChartVisibilityConfig,
  AnalyzeDisplayVisibilityConfig,
  ChartType,
  TopTitlesMonths,
} from "./ChartControlsShared";
import HarvestChartControls from "./ChartControlsNew";
import Panel from "../Panel";
import Button from "../Button";

// Load html2canvas on web only
let html2canvas: any = null;
if (Platform.OS === "web") {
  try {
    html2canvas = require("html2canvas");
  } catch {
    console.warn("html2canvas not available");
  }
}

interface ChartWrapperProps {
  chartSections: ChartSection[] | null;
  loading?: boolean;
  error?: string | null;
  /** Adds a Retry button to the error message. */
  onRetry?: () => void;
  initiallyExpanded?: boolean;
  title?: string | null;
  showExcludedItems?: boolean;
  loadedDataTypes?: string[];

  // Control values
  activeSectionIndex: number;
  chartType: ChartType;
  displayMode:
    | "items"
    | "checkouts"
    | "price"
    | "onLoanPercent"
    | "pricePerCheckout"
    | "relativeUse";
  valueType: "total" | "average";
  scatterXAxisMode:
    "checkouts" | "items" | "price" | "onLoanPercent" | "pricePerCheckout";
  scatterYAxisMode:
    "checkouts" | "items" | "price" | "onLoanPercent" | "pricePerCheckout";
  scatterXValueType: "total" | "average";
  scatterYValueType: "total" | "average";
  scatterSizeMode:
    "onLoanPercent" | "items" | "checkouts" | "price" | "pricePerCheckout";
  scatterSizeValueType: "total" | "average";
  showAvailableItems: boolean;
  showOnLoanItems: boolean;
  showNotAvailableItems?: boolean;
  showMissingItems: boolean;

  // NEW: onChange callbacks
  onSectionChange?: (index: number) => void;
  topTitlesMonths?: TopTitlesMonths;
  onTopTitlesMonthsChange?: (months: TopTitlesMonths) => void;
  onChartTypeChange?: (type: ChartType) => void;
  onDisplayModeChange?: (
    mode:
      | "items"
      | "checkouts"
      | "price"
      | "onLoanPercent"
      | "pricePerCheckout"
      | "relativeUse",
  ) => void;
  onValueTypeChange?: (type: "total" | "average") => void;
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
  onShowAvailableItemsChange?: (show: boolean) => void;
  onShowOnLoanItemsChange?: (show: boolean) => void;
  onShowNotAvailableItemsChange?: (show: boolean) => void;
  onShowMissingItemsChange?: (show: boolean) => void;
  analyzeDisplayVisibility?: AnalyzeDisplayVisibilityConfig;
  analyzeChartVisibility?: AnalyzeChartVisibilityConfig;

  // Custom renderer for checkout location chart (e.g. CheckoutLocationWithFiltering)
  renderLocationChart?: (props: {
    chartSection: ChartSection;
  }) => React.ReactNode;
}

const areTableExportSnapshotsEqual = (
  left: TableExportSnapshot,
  right: TableExportSnapshot,
): boolean => {
  if (
    left.categoryLabel !== right.categoryLabel ||
    left.columns.length !== right.columns.length ||
    left.rows.length !== right.rows.length
  ) {
    return false;
  }

  for (let index = 0; index < left.columns.length; index += 1) {
    const leftColumn = left.columns[index];
    const rightColumn = right.columns[index];
    if (
      leftColumn.key !== rightColumn.key ||
      leftColumn.label !== rightColumn.label ||
      leftColumn.kind !== rightColumn.kind
    ) {
      return false;
    }
    if (!Object.is(left.totals[leftColumn.key], right.totals[rightColumn.key])) {
      return false;
    }
  }

  for (let index = 0; index < left.rows.length; index += 1) {
    const leftRow = left.rows[index];
    const rightRow = right.rows[index];
    if (leftRow.category !== rightRow.category) return false;
    for (const { key } of left.columns) {
      if (!Object.is(leftRow.values[key], rightRow.values[key])) return false;
    }
  }

  return true;
};

const ChartWrapper: React.FC<ChartWrapperProps> = ({
  chartSections,
  loading = false,
  error = null,
  onRetry,
  title = "Data Analysis",
  showExcludedItems = true,
  loadedDataTypes = [],
  activeSectionIndex,
  chartType,
  displayMode,
  valueType,
  scatterXAxisMode,
  scatterYAxisMode,
  scatterXValueType,
  scatterYValueType,
  scatterSizeMode,
  scatterSizeValueType,
  showAvailableItems,
  showOnLoanItems,
  showNotAvailableItems = true,
  showMissingItems,
  onSectionChange,
  topTitlesMonths,
  onTopTitlesMonthsChange,
  onChartTypeChange,
  onDisplayModeChange,
  onValueTypeChange,
  onScatterXAxisModeChange,
  onScatterYAxisModeChange,
  onScatterXValueTypeChange,
  onScatterYValueTypeChange,
  onScatterSizeModeChange,
  onScatterSizeValueTypeChange,
  onShowAvailableItemsChange,
  onShowOnLoanItemsChange,
  onShowNotAvailableItemsChange,
  onShowMissingItemsChange,
  analyzeDisplayVisibility,
  analyzeChartVisibility,
  renderLocationChart,
}) => {
  const { colours } = useTheme();
  const { firebaseConfig } = useSettings();
  const [legendCollapsed, setLegendCollapsed] = useState(true);
  const effectiveShowNotAvailableItems = showNotAvailableItems;
  const effectiveOnShowNotAvailableItemsChange =
    onShowNotAvailableItemsChange ?? (() => {});
  const themedStyles = styles(colours);

  // Export modal state
  const [exportModalVisible, setExportModalVisible] = useState(false);
  const [currentExportFormat, setCurrentExportFormat] =
    useState<ExportFormat>("html");
  const [isSending, setIsSending] = useState(false);
  const [chartToExport, setChartToExport] = useState<ChartExportData | null>(
    null,
  );
  const [tableExportSnapshot, setTableExportSnapshot] = useState<{
    sectionIndex: number;
    snapshot: TableExportSnapshot;
  } | null>(null);
  const handleTableExportSnapshotChange = useCallback(
    (sectionIndex: number, snapshot: TableExportSnapshot | null) => {
      setTableExportSnapshot((current) => {
        if (!snapshot) {
          return current?.sectionIndex === sectionIndex ? null : current;
        }
        if (
          current?.sectionIndex === sectionIndex &&
          areTableExportSnapshotsEqual(current.snapshot, snapshot)
        ) {
          return current;
        }
        return { sectionIndex, snapshot };
      });
    },
    [],
  );

  // Ref for capturing the chart area as a PNG
  const chartViewRef = useRef<View>(null);

  // State to hold processed sections with assigned colors
  const [processedSections, setProcessedSections] = useState<ChartSection[]>(
    [],
  );

  // Use the processed sections with assigned colors - MOVED UP
  const sections = processedSections || [];
  const hasManySections = sections.length > 10;

  // Process chart sections to assign consistent colors
  useEffect(() => {
    if (!chartSections || chartSections.length === 0) {
      setProcessedSections([]);
      return;
    }

    const colorPalette = [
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

    // Create a global category-to-color mapping
    const categoryColorMap = new Map<string, string>();
    let colorIndex = 0;

    // First pass: build the global category map
    chartSections.forEach((section) => {
      (section.itemsByCategory || []).forEach((item) => {
        if (!categoryColorMap.has(item.category)) {
          categoryColorMap.set(
            item.category,
            colorPalette[colorIndex % colorPalette.length],
          );
          colorIndex++;
        }
      });
    });

    // Apply colors to all chart sections
    const processed = chartSections.map((section) => {
      if (!section.itemsByCategory) return section;

      const processedItems = section.itemsByCategory.map((item) => ({
        ...item,
        color: categoryColorMap.get(item.category) || colorPalette[0],
      }));

      return {
        ...section,
        itemsByCategory: processedItems,
      };
    });

    setProcessedSections(processed);
  }, [chartSections, colours]);

  // Build ChartExportData from current state — shared by HTML and CSV paths
  const buildChartExportData = (
    includeAllSections: boolean = true,
  ): ChartExportData | null => {
    if (!processedSections || processedSections.length === 0) return null;

    const exportChartType =
      chartType === "bar" || chartType === "table" ? "checkouts" : chartType;

    const allChartData: { [key: string]: any } = {};
    const sectionsToExport = includeAllSections
      ? processedSections
      : [processedSections[activeSectionIndex] ?? processedSections[0]];

    const filterChartDataByStatus = (item: any) => {
      const filteredAvailable = showAvailableItems ? item.available || 0 : 0;
      const filteredOnLoan = showOnLoanItems ? item.onLoan || 0 : 0;
      const filteredNotAvailable = effectiveShowNotAvailableItems
        ? item.notAvailable || 0
        : 0;
      const filteredMissing = showMissingItems ? item.missing || 0 : 0;
      const filteredExcluded = 0;
      const filteredCount =
        filteredAvailable +
        filteredOnLoan +
        filteredNotAvailable +
        filteredMissing;

      let filteredCharges = 0;
      let filteredPrice = 0;
      if (item.availableDetails || item.onLoanDetails || item.missingDetails) {
        filteredCharges =
          (showAvailableItems ? item.availableDetails?.totalCharges || 0 : 0) +
          (effectiveShowNotAvailableItems
            ? item.notAvailableDetails?.totalCharges || 0
            : 0) +
          (showOnLoanItems ? item.onLoanDetails?.totalCharges || 0 : 0) +
          (showMissingItems ? item.missingDetails?.totalCharges || 0 : 0);
        filteredPrice =
          (showAvailableItems ? item.availableDetails?.totalPrice || 0 : 0) +
          (effectiveShowNotAvailableItems
            ? item.notAvailableDetails?.totalPrice || 0
            : 0) +
          (showOnLoanItems ? item.onLoanDetails?.totalPrice || 0 : 0) +
          (showMissingItems ? item.missingDetails?.totalPrice || 0 : 0);
      } else if (filteredCount > 0 && item.count > 0) {
        const proportion = filteredCount / item.count;
        filteredCharges = (item.totalCharges || 0) * proportion;
        filteredPrice = (item.totalPrice || 0) * proportion;
      }

      return {
        ...item,
        count: filteredCount,
        available: filteredAvailable,
        onLoan: filteredOnLoan,
        notAvailable: filteredNotAvailable,
        missing: filteredMissing,
        excludedItems: filteredExcluded,
        totalCharges: filteredCharges,
        totalPrice: filteredPrice,
        averagePrice: filteredCount > 0 ? filteredPrice / filteredCount : 0,
      };
    };

    sectionsToExport.forEach((section, index) => {
      const originalIndex = includeAllSections ? index : activeSectionIndex;
      const sectionTitle = section.title || `Chart ${originalIndex + 1}`;
      const sectionKey = `section${index}`;
      const baseData = section.itemsByCategory || [];
      const filteredData = baseData
        .map(filterChartDataByStatus)
        .filter((item) => item.count > 0);
      const visibleCats = new Set(filteredData.map((item) => item.category));
      const pieChartData = filteredData
        .filter((i) => visibleCats.has(i.category) && i.count > 0)
        .map((i) => ({
          name: i.category,
          value: i.count,
          color: i.color,
          originalData: i,
        }));
      const total = filteredData.reduce((sum, i) => sum + i.count, 0);
      allChartData[sectionKey] = {
        type: sectionKey,
        title: sectionTitle,
        section: {
          includedItems: total,
          excludedItems: 0,
          onLoanItems: filteredData.reduce(
            (sum, i) => sum + (i.onLoan || 0),
            0,
          ),
          availableItems: filteredData.reduce(
            (sum, i) => sum + (i.available || 0),
            0,
          ),
          itemsByCategory: filteredData,
          title: sectionTitle,
          libraryGroups: section.libraryGroups,
        },
        chartType: exportChartType,
        pieChartData,
        filteredBaseData: filteredData,
        visibleCats,
        total,
        barDisplayMode: displayMode,
        barValueType: valueType,
        libraryGroups: section.libraryGroups,
        tableExport:
          chartType === "table" &&
          tableExportSnapshot?.sectionIndex === originalIndex
            ? tableExportSnapshot.snapshot
            : undefined,
      };
    });

    return {
      title: title || "Chart Export",
      charts: allChartData,
      showOnLoanItems,
      showAvailableItems,
      showMissingItems,
      showNotAvailableItems,
      activeChartType: includeAllSections
        ? `section${activeSectionIndex}`
        : "section0",
    };
  };

  // Default file name for the export modal
  const exportInitialFileName = (() => {
    const safeName = (title || "chart-export")
      .replace(/[^a-zA-Z0-9]/g, "-")
      .toLowerCase();
    const dateStr = new Date().toISOString().split("T")[0];
    return `${safeName}-${dateStr}.${currentExportFormat}`;
  })();

  // HTML button
  const handleHtmlExport = () => {
    const exportData = buildChartExportData(false);
    if (!exportData) return;
    setChartToExport(exportData);
    setCurrentExportFormat("html");
    setExportModalVisible(true);
  };

  // PNG button — no ChartExportData needed; capture happens at share/email time
  const handlePngExport = () => {
    if (!processedSections || processedSections.length === 0) return;
    setCurrentExportFormat("png");
    setExportModalVisible(true);
  };

  // Single export button — opens modal; format is selected inside the modal
  const handleExportPress = () => {
    if (!processedSections || processedSections.length === 0) return;
    const exportData = buildChartExportData(currentExportFormat !== "csv");
    if (exportData) setChartToExport(exportData);
    setCurrentExportFormat("html");
    setExportModalVisible(true);
  };

  // When the user changes format inside the modal, refresh chartToExport for HTML/CSV
  const handleFormatChange = (fmt: ExportFormat) => {
    setCurrentExportFormat(fmt);
    if (fmt !== "png") {
      const exportData = buildChartExportData(fmt !== "csv");
      if (exportData) setChartToExport(exportData);
    }
  };

  // Helper: capture the chart view as base64 PNG
  const captureChartAsBase64 = async (): Promise<string> => {
    if (Platform.OS === "web") {
      if (!html2canvas) throw new Error("html2canvas not available");
      if (!chartViewRef.current) throw new Error("Chart view not ready");
      const canvas = await html2canvas(chartViewRef.current as any, {
        backgroundColor: null,
        scale: 2,
        logging: false,
      });
      return canvas
        .toDataURL("image/png")
        .replace(/^data:image\/\w+;base64,/, "");
    } else {
      const dataUri = await captureRef(chartViewRef, {
        format: "png",
        quality: 1,
        result: "data-uri",
      });
      return dataUri.replace(/^data:image\/\w+;base64,/, "");
    }
  };

  // Modal: "Direct Share" chosen — format comes from modal
  const handleDirectShare = async (fileName: string, format: ExportFormat) => {
    setExportModalVisible(false);
    try {
      if (format === "html") {
        if (!chartToExport) return;
        const customTitle = `${title || "Chart Export"} - ${new Date().toLocaleDateString()}`;
        const html = generateHtmlContent(chartToExport, customTitle);
        if (Platform.OS === "web") {
          const blob = new Blob([html], { type: "text/html" });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.download = fileName;
          link.href = url;
          link.click();
          URL.revokeObjectURL(url);
        } else {
          const filePath =
            (FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? "") +
            fileName;
          try {
            await FileSystem.writeAsStringAsync(filePath, html, {
              encoding: FileSystem.EncodingType.UTF8,
            });
            const available = await Sharing.isAvailableAsync();
            if (available) {
              await Sharing.shareAsync(filePath, {
                mimeType: "text/html",
                dialogTitle: `Share ${title || "Chart"}`,
                UTI: "public.html",
              });
            } else {
              Alert.alert(
                "Sharing unavailable",
                "Sharing is not supported on this device.",
              );
            }
          } finally {
            FileSystem.deleteAsync(filePath, { idempotent: true }).catch(
              () => {},
            );
          }
        }
      } else if (format === "png") {
        if (Platform.OS === "web") {
          const base64 = await captureChartAsBase64();
          const link = document.createElement("a");
          link.download = fileName;
          link.href = `data:image/png;base64,${base64}`;
          link.click();
        } else {
          const filePath =
            (FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? "") +
            fileName;
          try {
            const base64 = await captureChartAsBase64();
            await FileSystem.writeAsStringAsync(filePath, base64, {
              encoding: FileSystem.EncodingType.Base64,
            });
            const available = await Sharing.isAvailableAsync();
            if (available) {
              await Sharing.shareAsync(filePath, {
                mimeType: "image/png",
                dialogTitle: `Share ${title || "Chart"} Image`,
                UTI: "public.png",
              });
            } else {
              Alert.alert(
                "Sharing unavailable",
                "Sharing is not supported on this device.",
              );
            }
          } finally {
            FileSystem.deleteAsync(filePath, { idempotent: true }).catch(
              () => {},
            );
          }
        }
      } else {
        if (!chartToExport) return;
        const csv = generateCsvContent(chartToExport);
        if (Platform.OS === "web") {
          const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.download = fileName;
          link.href = url;
          link.click();
          URL.revokeObjectURL(url);
        } else {
          const filePath =
            (FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? "") +
            fileName;
          try {
            await FileSystem.writeAsStringAsync(filePath, csv, {
              encoding: FileSystem.EncodingType.UTF8,
            });
            const available = await Sharing.isAvailableAsync();
            if (available) {
              await Sharing.shareAsync(filePath, {
                mimeType: "text/csv",
                dialogTitle: `Share ${title || "Chart"} Data`,
                UTI: "public.comma-separated-values-text",
              });
            } else {
              Alert.alert(
                "Sharing unavailable",
                "Sharing is not supported on this device.",
              );
            }
          } finally {
            FileSystem.deleteAsync(filePath, { idempotent: true }).catch(
              () => {},
            );
          }
        }
      }
    } catch (err) {
      Alert.alert(
        "Export failed",
        err instanceof Error ? err.message : "Unknown error",
      );
    }
  };

  // Modal: "Send Email" chosen — format comes from modal
  const handleEmailExport = async (
    email: string,
    fileName: string,
    format: ExportFormat,
  ): Promise<void> => {
    setExportModalVisible(false);
    setIsSending(true);
    try {
      if (format === "html") {
        await exportChartAsHtml(
          chartToExport!,
          email,
          firebaseConfig,
          fileName,
        );
        Alert.alert(
          "Export Sent",
          "HTML chart export has been sent to your email address.",
        );
      } else if (format === "png") {
        const base64 = await captureChartAsBase64();
        await sendFileByEmail(
          base64,
          fileName,
          "image/png",
          email,
          firebaseConfig ?? undefined,
        );
        Alert.alert(
          "Export Sent",
          "Image export has been sent to your email address.",
        );
      } else {
        await exportChartAsCsv(chartToExport!, email, firebaseConfig, fileName);
        Alert.alert(
          "Export Sent",
          "CSV chart export has been sent to your email address.",
        );
      }
    } catch (error) {
      console.error("Failed to export chart:", error);
      Alert.alert(
        "Export Failed",
        `Failed to send chart: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <View style={themedStyles.container}>
      <View style={themedStyles.chartContentContainer}>
        <View style={themedStyles.chartShell}>
          {onSectionChange && sections.length > 0 ? (
            <View style={themedStyles.controlsStrip}>
              <HarvestChartControls
                sections={sections}
                activeSectionIndex={activeSectionIndex}
                onSectionChange={onSectionChange}
                dataType={sections[activeSectionIndex]?.title || ""}
                onDataTypeChange={(title) => {
                  const index = sections.findIndex((s) => s.title === title);
                  if (index >= 0 && onSectionChange) onSectionChange(index);
                }}
                loadedDataTypes={loadedDataTypes}
                topTitlesMonths={topTitlesMonths}
                onTopTitlesMonthsChange={onTopTitlesMonthsChange}
                chartType={chartType}
                onChartTypeChange={onChartTypeChange || (() => {})}
                displayMode={displayMode}
                onDisplayModeChange={onDisplayModeChange || (() => {})}
                valueType={valueType}
                onValueTypeChange={onValueTypeChange || (() => {})}
                scatterSizeMode={scatterSizeMode}
                onScatterSizeModeChange={onScatterSizeModeChange || (() => {})}
                scatterSizeValueType={scatterSizeValueType}
                onScatterSizeValueTypeChange={
                  onScatterSizeValueTypeChange || (() => {})
                }
                availableCount={
                  sections[activeSectionIndex]?.itemsByCategory?.reduce(
                    (sum, item) => sum + (item.available || 0),
                    0,
                  ) || 0
                }
                onLoanCount={
                  sections[activeSectionIndex]?.itemsByCategory?.reduce(
                    (sum, item) => sum + (item.onLoan || 0),
                    0,
                  ) || 0
                }
                notAvailableCount={
                  sections[activeSectionIndex]?.itemsByCategory?.reduce(
                    (sum, item) => sum + (item.notAvailable || 0),
                    0,
                  ) || 0
                }
                missingCount={
                  sections[activeSectionIndex]?.itemsByCategory?.reduce(
                    (sum, item) => sum + (item.missing || 0),
                    0,
                  ) || 0
                }
                analyzeDisplayVisibility={analyzeDisplayVisibility}
                analyzeChartVisibility={analyzeChartVisibility}
              />
            </View>
          ) : null}

          <View style={themedStyles.chartDisplayShell}>
            {loading ? (
              <Panel
                style={themedStyles.panelLayout}
                contentStyle={themedStyles.blankChartContainer}
              >
                <ActivityIndicator size="small" color={colours.icon} />
                <Text style={themedStyles.loadingText}>Loading chart…</Text>
              </Panel>
            ) : error ? (
              <Panel
                style={themedStyles.panelLayout}
                contentStyle={themedStyles.errorContainer}
              >
                <Text style={themedStyles.errorText}>Error: {error}</Text>
                {onRetry && (
                  <Button
                    label="Retry"
                    icon="refresh"
                    variant="primary"
                    size="sm"
                    onPress={onRetry}
                    accessibilityLabel="Retry loading chart"
                  />
                )}
              </Panel>
            ) : sections.length > 0 ? (
              <View ref={chartViewRef} collapsable={false}>
                <ChartDisplay
                  chartSection={sections[activeSectionIndex]}
                  sectionIndex={activeSectionIndex}
                  loading={false}
                  error={null}
                  showExcludedItems={showExcludedItems}
                  initialVisibleCategories={
                    sections[activeSectionIndex]?.itemsByCategory
                      ? new Set(
                          sections[activeSectionIndex].itemsByCategory
                            .filter((item) => item.count > 0)
                            .sort((a, b) => b.count - a.count)
                            .slice(
                              0,
                              getDefaultVisibleLimit(
                                sections[activeSectionIndex].title,
                              ),
                            )
                            .map((item) => item.category),
                        )
                      : new Set()
                  }
                  hideExportButton={false}
                  onTableExportSnapshotChange={
                    handleTableExportSnapshotChange
                  }
                  onExport={() => {
                    const exportData = buildChartExportData(true);
                    if (exportData) setChartToExport(exportData);
                    setCurrentExportFormat("html");
                    setExportModalVisible(true);
                  }}
                  chartType={chartType}
                  onChartTypeChange={onChartTypeChange || (() => {})}
                  displayMode={displayMode}
                  valueType={valueType}
                  scatterXAxisMode={scatterXAxisMode}
                  scatterYAxisMode={scatterYAxisMode}
                  scatterXValueType={scatterXValueType}
                  scatterYValueType={scatterYValueType}
                  scatterSizeMode={scatterSizeMode}
                  scatterSizeValueType={scatterSizeValueType}
                  onScatterXAxisModeChange={onScatterXAxisModeChange}
                  onScatterYAxisModeChange={onScatterYAxisModeChange}
                  onScatterXValueTypeChange={onScatterXValueTypeChange}
                  onScatterYValueTypeChange={onScatterYValueTypeChange}
                  onScatterSizeModeChange={onScatterSizeModeChange}
                  onScatterSizeValueTypeChange={onScatterSizeValueTypeChange}
                  showAvailableItems={showAvailableItems}
                  showOnLoanItems={showOnLoanItems}
                  showNotAvailableItems={showNotAvailableItems}
                  showMissingItems={showMissingItems}
                  onShowAvailableItemsChange={onShowAvailableItemsChange}
                  onShowOnLoanItemsChange={onShowOnLoanItemsChange}
                  onShowNotAvailableItemsChange={onShowNotAvailableItemsChange}
                  onShowMissingItemsChange={onShowMissingItemsChange}
                  renderLocationChart={renderLocationChart}
                />
              </View>
            ) : (
              <Panel
                style={themedStyles.panelLayout}
                contentStyle={themedStyles.noDataContainer}
              >
                <Text style={themedStyles.loadingText}>No data available</Text>
              </Panel>
            )}
          </View>

          {chartType === "scatter" && (
            <View style={themedStyles.scatterControlsPanel}>
              <ScatterAxisControls
                xAxisMode={scatterXAxisMode}
                yAxisMode={scatterYAxisMode}
                sizeMode={scatterSizeMode}
                xValueType={scatterXValueType}
                yValueType={scatterYValueType}
                sizeValueType={scatterSizeValueType}
                onXAxisModeChange={onScatterXAxisModeChange ?? (() => {})}
                onYAxisModeChange={onScatterYAxisModeChange ?? (() => {})}
                onSizeModeChange={onScatterSizeModeChange ?? (() => {})}
                onXValueTypeChange={onScatterXValueTypeChange ?? (() => {})}
                onYValueTypeChange={onScatterYValueTypeChange ?? (() => {})}
                onSizeValueTypeChange={
                  onScatterSizeValueTypeChange ?? (() => {})
                }
              />
            </View>
          )}
        </View>
      </View>

      <ExportOptionsModal
        visible={exportModalVisible}
        onClose={() => {
          if (!isSending) setExportModalVisible(false);
        }}
        exportFormat={currentExportFormat}
        onFormatChange={handleFormatChange}
        initialFileName={exportInitialFileName}
        getCsvPreview={() =>
          chartToExport ? generateCsvContent(chartToExport) : ""
        }
        onDirectShare={handleDirectShare}
        onEmailExport={handleEmailExport}
        isLoading={isSending}
      />
    </View>
  );
};

// Simplified styles - removed section selector and controls styles
const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      width: "100%",
      paddingHorizontal: 0,
    },
    exportButtonText: {
      color: colours.text,
      fontSize: 12,
      fontWeight: "500",
      marginLeft: 4,
    },
    chartContentContainer: {
      position: "relative",
    },
    chartShell: {
      position: "relative",
      width: "100%",
      gap: 12,
    },
    controlsStrip: {
      width: "100%",
      marginBottom: 0,
    },
    chartDisplayShell: {
      position: "relative",
      width: "100%",
      minHeight: 260,
    },
    panelLayout: {
      padding: 12,
    },
    scatterControlsPanel: {
      width: "100%",
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 12,
      overflow: "hidden",
      padding: 12,
    },
    legendToggleButton: {
      position: "absolute",
      top: 12,
      left: 8,
      zIndex: 10,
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
    exportButtonsRow: {
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: 8,
      paddingHorizontal: 8,
      paddingBottom: 4,
    },
    exportIconButton: {
      width: 32,
      height: 32,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 16,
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
      gap: 12,
    },
    errorText: {
      color: colours.text,
      textAlign: "center",
    },
    noDataContainer: {
      height: 250,
      justifyContent: "center",
      alignItems: "center",
    },
  });

export default ChartWrapper;
