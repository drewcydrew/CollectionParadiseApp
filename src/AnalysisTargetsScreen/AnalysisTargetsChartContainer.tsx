import React, { useEffect, useRef, useState } from "react";
import { View, StyleSheet, Alert, Platform } from "react-native";
import { captureRef } from "react-native-view-shot";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import { useSettings } from "../context/EndpointSettings";
import {
  fetchResultsPercentage,
  ResultsPercentageResponse,
} from "../api/resultsPercentage";
import { getCollectionsInGroup } from "../utils/collectionGroupings";
import AnalysisTargetsPercentageChart from "./AnalysisTargetsPercentageChart";
import { AnalysisTargetsFilterType } from "./AnalysisTargetsFilterPanel";
import { generateTargetsChartHtml } from "./generateTargetsChartHtml";
import { sendFileByEmail } from "../components/Charts/ChartExporter";
import ExportOptionsModal, {
  ExportFormat,
} from "../components/Charts/ExportOptionsModal";

// Import html2canvas only on web (same pattern as SocialTileScreen/Step7Preview)
let html2canvas: any = null;
if (Platform.OS === "web") {
  try {
    html2canvas = require("html2canvas");
  } catch {
    console.warn("html2canvas not available");
  }
}

// --- code processing helpers (same pattern as AnalysisTargetsFilterPanel) ---

const processLibraryCode = (
  code: string | string[] | undefined,
): string | undefined => {
  if (!code) return undefined;
  const arr = Array.isArray(code) ? code : [code];
  const filtered = arr.filter((c) => c !== "ALL_LIBRARIES" && c !== "");
  return filtered.length > 0 ? filtered.join(",") : undefined;
};

const processCollectionCode = (
  code: string | string[] | undefined,
): string | undefined => {
  if (!code) return undefined;
  const arr = Array.isArray(code) ? code : [code];
  const filtered = arr.filter((c) => c !== "ALL" && c !== "");
  if (filtered.length === 0) return undefined;
  const expanded: string[] = [];
  filtered.forEach((c) => {
    if (c.startsWith("GROUP_")) {
      const groupName = c.replace("GROUP_", "").replace(/_/g, " ");
      expanded.push(...getCollectionsInGroup(groupName));
    } else {
      expanded.push(c);
    }
  });
  return expanded.length > 0 ? expanded.join(",") : undefined;
};

const processBisac = (
  code: string | string[] | undefined,
): string | undefined => {
  if (!code) return undefined;
  const arr = Array.isArray(code) ? code : [code];
  const filtered = arr.filter((c) => c !== "ALL_BISAC" && c !== "");
  return filtered.length > 0 ? filtered.join(",") : undefined;
};

const processGeo = (
  code: string | string[] | undefined,
): string | undefined => {
  if (!code) return undefined;
  const arr = Array.isArray(code) ? code : [code];
  const filtered = arr.filter((c) => c !== "ALL_GEO" && c !== "");
  return filtered.length > 0 ? filtered.join(",") : undefined;
};

// --- props ---

interface AnalysisTargetsChartContainerProps {
  libraryCode?: string | string[];
  collectionCode?: string | string[];
  bisac?: string | string[];
  geography?: string | string[];
  isLibraryCollectionBypassed?: boolean;
  filterType: AnalysisTargetsFilterType;
  minValue: string;
  maxValue: string;
  title: string;
  subtitle?: string;
  greenThreshold: number;
  orangeThreshold: number;
  metricMode?:
    | "percentage"
    | "turnover"
    | "onLoan"
    | "shelfFullness"
    | "annualTurnover"
    | "acquiredLastYear"
    | "acquiredLast5Years";
  higherIsBetter?: boolean;
  maxBarScale?: number;
  expandedOverride?: boolean;
}

const AnalysisTargetsChartContainer: React.FC<
  AnalysisTargetsChartContainerProps
> = ({
  libraryCode,
  collectionCode,
  bisac,
  geography,
  isLibraryCollectionBypassed = false,
  filterType,
  minValue,
  maxValue,
  title,
  subtitle,
  greenThreshold,
  orangeThreshold,
  metricMode,
  higherIsBetter,
  maxBarScale,
  expandedOverride,
}) => {
  const [data, setData] = useState<ResultsPercentageResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  // Export modal state
  const [exportModalVisible, setExportModalVisible] = useState(false);
  const [currentExportFormat, setCurrentExportFormat] =
    useState<ExportFormat>("html");
  const [isSending, setIsSending] = useState(false);

  const chartViewRef = useRef<View | null>(null);

  const { serverlessUrl, firebaseConfig } = useSettings();
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  useEffect(() => {
    const fetchData = async () => {
      if (!serverlessUrl) return;

      try {
        setLoading(true);
        setError(null);

        const effectiveLibrary = isLibraryCollectionBypassed
          ? undefined
          : processLibraryCode(libraryCode);
        const effectiveCollection = isLibraryCollectionBypassed
          ? undefined
          : processCollectionCode(collectionCode);
        const effectiveBisac = isLibraryCollectionBypassed
          ? undefined
          : processBisac(bisac);
        const effectiveGeo = isLibraryCollectionBypassed
          ? undefined
          : processGeo(geography);

        const minNum = parseInt(minValue) || 0;
        const maxNum = maxValue ? parseInt(maxValue) : undefined;

        const filterParams: Partial<{
          minCharges: number;
          maxCharges: number;
          inactiveMonths: number;
          maxInactiveMonths: number;
          createdMonths: number;
          maxCreatedMonths: number;
          doa: boolean;
        }> = {};

        if (minNum > 0 || maxNum !== undefined) {
          switch (filterType) {
            case "age":
              if (minNum > 0) filterParams.createdMonths = minNum;
              if (maxNum !== undefined) filterParams.maxCreatedMonths = maxNum;
              break;
            case "activity":
              if (minNum > 0) filterParams.inactiveMonths = minNum;
              if (maxNum !== undefined) filterParams.maxInactiveMonths = maxNum;
              break;
            case "checkouts":
              if (minNum > 0) filterParams.minCharges = minNum;
              if (maxNum !== undefined) filterParams.maxCharges = maxNum;
              break;
            case "doa":
              filterParams.maxCharges = 1;
              if (minNum > 0) filterParams.createdMonths = minNum;
              if (maxNum !== undefined) filterParams.maxCreatedMonths = maxNum;
              break;
          }
        }

        const result = await fetchResultsPercentage(serverlessUrl, {
          libraryCode: effectiveLibrary,
          collectionCode: effectiveCollection,
          bisac: effectiveBisac,
          geography: effectiveGeo,
          ...filterParams,
        });

        setData(result);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to fetch data");
        setData(null);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [
    libraryCode,
    collectionCode,
    bisac,
    geography,
    isLibraryCollectionBypassed,
    filterType,
    minValue,
    maxValue,
    serverlessUrl,
  ]);

  // Extract CSV content generation so both direct-share and email paths share the same logic
  const buildCsvContent = (): string => {
    if (!data) return "";
    const escapeCsv = (value: string | number): string => {
      const str = String(value);
      if (/[,"\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
      return str;
    };
    const computeAnnualTurnover = (
      totalCheckouts?: number,
      totalDays?: number,
    ): number => {
      const safeDays = totalDays ?? 0;
      return safeDays > 0 ? ((totalCheckouts ?? 0) / safeDays) * 365 : 0;
    };
    const computeLibraryTotalDays = (
      lib: ResultsPercentageResponse["byLibrary"][number],
    ): number =>
      lib.totalDays ??
      lib.collections.reduce((sum, col) => sum + (col.totalDays ?? 0), 0);
    const computeLibraryTotalCheckouts = (
      lib: ResultsPercentageResponse["byLibrary"][number],
    ): number =>
      lib.totalCheckouts ??
      lib.collections.reduce((sum, col) => sum + (col.totalCheckouts ?? 0), 0);
    const effectiveMode = metricMode ?? "percentage";
    const rows: string[] = [];
    rows.push(`${title}${subtitle ? ` - ${subtitle}` : ""}`);
    if (effectiveMode === "turnover") {
      const turnoverDenom = data.totalItemsInScope;
      const overallTurnover =
        turnoverDenom > 0
          ? ((data.totalCheckouts ?? 0) / turnoverDenom).toFixed(1)
          : "0.0";
      rows.push(
        `Overall: ${(data.totalCheckouts ?? 0).toLocaleString()} checkouts / ${turnoverDenom.toLocaleString()} items (${overallTurnover} avg turnover)`,
      );
    } else if (effectiveMode === "annualTurnover") {
      const totalDays =
        data.totalDays ??
        data.byLibrary.reduce(
          (sum, lib) => sum + computeLibraryTotalDays(lib),
          0,
        );
      const totalCheckouts =
        data.totalCheckouts ??
        data.byLibrary.reduce(
          (sum, lib) => sum + computeLibraryTotalCheckouts(lib),
          0,
        );
      const overallAnnual = computeAnnualTurnover(
        totalCheckouts,
        totalDays,
      ).toFixed(1);
      rows.push(
        `Overall: ${totalCheckouts.toLocaleString()} checkouts / ${totalDays.toLocaleString()} days (${overallAnnual} annual turnover)`,
      );
    } else if (effectiveMode === "onLoan") {
      const totalCirculating =
        (data.totalOnLoan ?? 0) + (data.totalOnShelf ?? 0);
      const overallPct =
        totalCirculating > 0
          ? (((data.totalOnLoan ?? 0) / totalCirculating) * 100).toFixed(1)
          : "0.0";
      rows.push(
        `Overall: ${(data.totalOnLoan ?? 0).toLocaleString()} on loan / ${totalCirculating.toLocaleString()} total (${overallPct}%)`,
      );
    } else if (effectiveMode === "shelfFullness") {
      let totalWidthMm = 0;
      let totalCapMm = 0;
      for (const lib of data.byLibrary) {
        for (const col of lib.collections) {
          if (
            col.capacity != null &&
            col.averageWidth != null &&
            col.capacity > 0
          ) {
            totalWidthMm += (col.onShelf ?? col.totalItems) * col.averageWidth;
            totalCapMm += col.capacity * 1000;
          }
        }
      }
      const overallPct =
        totalCapMm > 0 ? ((totalWidthMm / totalCapMm) * 100).toFixed(1) : "N/A";
      rows.push(
        `Overall: ${(data.totalOnShelf ?? data.totalItemsInScope).toLocaleString()} on shelf / ${(totalCapMm / 1000).toFixed(1)}m capacity (${overallPct} shelf fullness)`,
      );
    } else if (effectiveMode === "acquiredLastYear") {
      const acqDenom =
        data.matchingItemsIncludingLost ?? data.totalItemsInScope;
      const overallPct =
        acqDenom > 0
          ? (((data.totalAcquiredLastYear ?? 0) / acqDenom) * 100).toFixed(1)
          : "0.0";
      rows.push(
        `Overall: ${(data.totalAcquiredLastYear ?? 0).toLocaleString()} / ${acqDenom.toLocaleString()} acquired last year (${overallPct}%)`,
      );
    } else if (effectiveMode === "acquiredLast5Years") {
      const acqDenom =
        data.matchingItemsIncludingLost ?? data.totalItemsInScope;
      const overallPct =
        acqDenom > 0
          ? (((data.totalAcquiredLast5Years ?? 0) / acqDenom) * 100).toFixed(1)
          : "0.0";
      rows.push(
        `Overall: ${(data.totalAcquiredLast5Years ?? 0).toLocaleString()} / ${acqDenom.toLocaleString()} acquired last 5 years (${overallPct}%)`,
      );
    } else {
      rows.push(
        `Overall: ${data.totalMatchingItems.toLocaleString()} / ${data.totalItemsInScope.toLocaleString()} (${data.overallPercentage.toFixed(1)}%)`,
      );
    }
    rows.push("");
    let headers: string[];
    if (effectiveMode === "annualTurnover") {
      headers = [
        "Library",
        "Collection",
        "Total Items",
        "Total Checkouts",
        "Total Days",
        "Annual Turnover",
      ];
    } else if (effectiveMode === "acquiredLastYear") {
      headers = [
        "Library",
        "Collection",
        "Total Items (incl. lost)",
        "Acquired Last Year",
        "% Acquired Last Year",
      ];
    } else if (effectiveMode === "acquiredLast5Years") {
      headers = [
        "Library",
        "Collection",
        "Total Items (incl. lost)",
        "Acquired Last 5 Years",
        "% Acquired Last 5 Years",
      ];
    } else if (effectiveMode === "turnover") {
      headers = [
        "Library",
        "Collection",
        "Total Items",
        "Total Checkouts",
        "Lifetime Turnover",
      ];
    } else if (effectiveMode === "onLoan") {
      headers = [
        "Library",
        "Collection",
        "On Loan",
        "On Shelf",
        "Total Items",
        "% On Loan",
      ];
    } else if (effectiveMode === "shelfFullness") {
      headers = [
        "Library",
        "Collection",
        "On Shelf",
        "Capacity (m)",
        "Avg Width (mm)",
        "Shelf Fullness %",
        "Percentage Used",
      ];
    } else {
      headers = [
        "Library",
        "Collection",
        "Matching Items",
        "Total Items",
        "Percentage",
      ];
    }
    rows.push(headers.map(escapeCsv).join(","));
    for (const lib of data.byLibrary) {
      if (effectiveMode === "annualTurnover") {
        const libDays = computeLibraryTotalDays(lib);
        const libCheckouts = computeLibraryTotalCheckouts(lib);
        const libAnnual = computeAnnualTurnover(libCheckouts, libDays);
        rows.push(
          [
            lib.libraryCode,
            "ALL",
            lib.totalItems,
            libCheckouts,
            libDays,
            libAnnual.toFixed(2),
          ]
            .map(escapeCsv)
            .join(","),
        );
        for (const col of lib.collections) {
          const colAnnual = computeAnnualTurnover(
            col.totalCheckouts,
            col.totalDays,
          );
          rows.push(
            [
              lib.libraryCode,
              col.collectionCode,
              col.totalItems,
              col.totalCheckouts ?? 0,
              col.totalDays ?? 0,
              colAnnual.toFixed(2),
            ]
              .map(escapeCsv)
              .join(","),
          );
        }
      } else if (effectiveMode === "acquiredLastYear") {
        const libDenom = lib.matchingItemsIncludingLost ?? lib.totalItems;
        const libPct =
          libDenom > 0
            ? (((lib.acquiredLastYear ?? 0) / libDenom) * 100).toFixed(1) + "%"
            : "0.0%";
        rows.push(
          [lib.libraryCode, "ALL", libDenom, lib.acquiredLastYear ?? 0, libPct]
            .map(escapeCsv)
            .join(","),
        );
        for (const col of lib.collections) {
          const colDenom = col.matchingItemsIncludingLost ?? col.totalItems;
          const colPct =
            colDenom > 0
              ? (((col.acquiredLastYear ?? 0) / colDenom) * 100).toFixed(1) +
                "%"
              : "0.0%";
          rows.push(
            [
              lib.libraryCode,
              col.collectionCode,
              colDenom,
              col.acquiredLastYear ?? 0,
              colPct,
            ]
              .map(escapeCsv)
              .join(","),
          );
        }
      } else if (effectiveMode === "acquiredLast5Years") {
        const libDenom = lib.matchingItemsIncludingLost ?? lib.totalItems;
        const libPct =
          libDenom > 0
            ? (((lib.acquiredLast5Years ?? 0) / libDenom) * 100).toFixed(1) +
              "%"
            : "0.0%";
        rows.push(
          [
            lib.libraryCode,
            "ALL",
            libDenom,
            lib.acquiredLast5Years ?? 0,
            libPct,
          ]
            .map(escapeCsv)
            .join(","),
        );
        for (const col of lib.collections) {
          const colDenom = col.matchingItemsIncludingLost ?? col.totalItems;
          const colPct =
            colDenom > 0
              ? (((col.acquiredLast5Years ?? 0) / colDenom) * 100).toFixed(1) +
                "%"
              : "0.0%";
          rows.push(
            [
              lib.libraryCode,
              col.collectionCode,
              colDenom,
              col.acquiredLast5Years ?? 0,
              colPct,
            ]
              .map(escapeCsv)
              .join(","),
          );
        }
      } else if (effectiveMode === "turnover") {
        const libDenom = lib.totalItems;
        const libAvg =
          libDenom > 0
            ? ((lib.totalCheckouts ?? 0) / libDenom).toFixed(2)
            : "0.00";
        rows.push(
          [lib.libraryCode, "ALL", libDenom, lib.totalCheckouts ?? 0, libAvg]
            .map(escapeCsv)
            .join(","),
        );
        for (const col of lib.collections) {
          const colDenom = col.totalItems;
          const colAvg =
            colDenom > 0
              ? ((col.totalCheckouts ?? 0) / colDenom).toFixed(2)
              : "0.00";
          rows.push(
            [
              lib.libraryCode,
              col.collectionCode,
              colDenom,
              col.totalCheckouts ?? 0,
              colAvg,
            ]
              .map(escapeCsv)
              .join(","),
          );
        }
      } else if (effectiveMode === "onLoan") {
        const libCirculating = (lib.onLoan ?? 0) + (lib.onShelf ?? 0);
        const libPct =
          libCirculating > 0
            ? (((lib.onLoan ?? 0) / libCirculating) * 100).toFixed(1) + "%"
            : "0.0%";
        rows.push(
          [
            lib.libraryCode,
            "ALL",
            lib.onLoan ?? 0,
            lib.onShelf ?? 0,
            lib.totalItems,
            libPct,
          ]
            .map(escapeCsv)
            .join(","),
        );
        for (const col of lib.collections) {
          const colCirculating = (col.onLoan ?? 0) + (col.onShelf ?? 0);
          const colPct =
            colCirculating > 0
              ? (((col.onLoan ?? 0) / colCirculating) * 100).toFixed(1) + "%"
              : "0.0%";
          rows.push(
            [
              lib.libraryCode,
              col.collectionCode,
              col.onLoan ?? 0,
              col.onShelf ?? 0,
              col.totalItems,
              colPct,
            ]
              .map(escapeCsv)
              .join(","),
          );
        }
      } else if (effectiveMode === "shelfFullness") {
        let libWidthMm = 0;
        let libCapMm = 0;
        for (const col of lib.collections) {
          if (
            col.capacity != null &&
            col.averageWidth != null &&
            col.capacity > 0
          ) {
            libWidthMm += (col.onShelf ?? col.totalItems) * col.averageWidth;
            libCapMm += col.capacity * 1000;
          }
        }
        const libFullness =
          libCapMm > 0
            ? ((libWidthMm / libCapMm) * 100).toFixed(1) + "%"
            : "N/A";
        rows.push(
          [
            lib.libraryCode,
            "ALL",
            lib.onShelf ?? lib.totalItems,
            (libCapMm / 1000).toFixed(1),
            "—",
            libFullness,
            libCapMm > 0 ? (libWidthMm / libCapMm).toFixed(3) : "N/A",
          ]
            .map(escapeCsv)
            .join(","),
        );
        for (const col of lib.collections) {
          const colCapMm = col.capacity != null ? col.capacity * 1000 : null;
          const colOnShelf = col.onShelf ?? col.totalItems;
          const colFullness =
            colCapMm != null && colCapMm > 0 && col.averageWidth != null
              ? (((colOnShelf * col.averageWidth) / colCapMm) * 100).toFixed(
                  1,
                ) + "%"
              : "N/A";
          rows.push(
            [
              lib.libraryCode,
              col.collectionCode,
              colOnShelf,
              col.capacity != null ? col.capacity.toFixed(1) : "N/A",
              col.averageWidth != null ? col.averageWidth.toFixed(1) : "N/A",
              colFullness,
              colCapMm != null && colCapMm > 0 && col.averageWidth != null
                ? ((colOnShelf * col.averageWidth) / colCapMm).toFixed(3)
                : "N/A",
            ]
              .map(escapeCsv)
              .join(","),
          );
        }
      } else {
        rows.push(
          [
            lib.libraryCode,
            "ALL",
            lib.matchingItems,
            lib.totalItems,
            lib.percentage.toFixed(1) + "%",
          ]
            .map(escapeCsv)
            .join(","),
        );
        for (const col of lib.collections) {
          rows.push(
            [
              lib.libraryCode,
              col.collectionCode,
              col.matchingItems,
              col.totalItems,
              col.percentage.toFixed(1) + "%",
            ]
              .map(escapeCsv)
              .join(","),
          );
        }
      }
    }
    return rows.join("\r\n");
  };

  // Compute the default file name shown in the export modal
  const exportInitialFileName = (() => {
    const safeTitle = title.replace(/[^a-zA-Z0-9]/g, "-").toLowerCase();
    const dateStr = new Date().toISOString().split("T")[0];
    return `targets-${safeTitle}-${dateStr}.${currentExportFormat}`;
  })();

  // Shared helper for direct-share file output
  const directShareFile = async (
    content: string,
    fileName: string,
    mimeType: string,
    dialogTitle: string,
    uti: string,
  ) => {
    if (Platform.OS === "web") {
      const blob = new Blob([content], { type: mimeType });
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.download = fileName;
      link.href = objectUrl;
      link.click();
      URL.revokeObjectURL(objectUrl);
    } else {
      const filePath =
        (FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? "") +
        fileName;
      try {
        await FileSystem.writeAsStringAsync(filePath, content, {
          encoding: FileSystem.EncodingType.UTF8,
        });
        const isAvailable = await Sharing.isAvailableAsync();
        if (isAvailable) {
          await Sharing.shareAsync(filePath, {
            mimeType,
            dialogTitle,
            UTI: uti,
          });
        } else {
          Alert.alert(
            "Sharing unavailable",
            "Sharing is not supported on this device.",
          );
        }
      } finally {
        FileSystem.deleteAsync(filePath, { idempotent: true }).catch(() => {});
      }
    }
  };

  // Single export button — opens modal with HTML as the default format
  const handleExportButtonPress = () => {
    if (!data) return;
    setCurrentExportFormat("html");
    setExportModalVisible(true);
  };

  // Helper: capture the chart view as a base64 PNG string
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

  // Modal: user chose "Direct Share" — format is provided by the modal
  const handleModalDirectShare = async (
    fileName: string,
    format: ExportFormat,
  ) => {
    setExportModalVisible(false);
    setIsExporting(true);
    try {
      if (format === "html") {
        const html = generateTargetsChartHtml({
          data: data!,
          title,
          subtitle,
          greenThreshold,
          orangeThreshold,
          metricMode: metricMode ?? "percentage",
          higherIsBetter: higherIsBetter ?? false,
          maxBarScale: maxBarScale ?? 100,
        });
        await directShareFile(
          html,
          fileName,
          "text/html",
          `Share ${title} Report`,
          "public.html",
        );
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
            const isAvailable = await Sharing.isAvailableAsync();
            if (isAvailable) {
              await Sharing.shareAsync(filePath, {
                mimeType: "image/png",
                dialogTitle: `Share ${title} Chart`,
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
        const csv = buildCsvContent();
        await directShareFile(
          csv,
          fileName,
          "text/csv;charset=utf-8;",
          `Share ${title} Data`,
          "public.comma-separated-values-text",
        );
      }
    } catch (err) {
      Alert.alert(
        "Export failed",
        err instanceof Error ? err.message : "Unknown error",
      );
    } finally {
      setIsExporting(false);
    }
  };

  // Modal: user chose "Send Email" — format is provided by the modal
  const handleModalEmailExport = async (
    email: string,
    fileName: string,
    format: ExportFormat,
  ): Promise<void> => {
    setExportModalVisible(false);
    setIsSending(true);
    try {
      if (format === "html") {
        const html = generateTargetsChartHtml({
          data: data!,
          title,
          subtitle,
          greenThreshold,
          orangeThreshold,
          metricMode: metricMode ?? "percentage",
          higherIsBetter: higherIsBetter ?? false,
          maxBarScale: maxBarScale ?? 100,
        });
        await sendFileByEmail(
          html,
          fileName,
          "text/html",
          email,
          firebaseConfig ?? undefined,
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
      } else {
        const csv = buildCsvContent();
        await sendFileByEmail(
          csv,
          fileName,
          "text/csv",
          email,
          firebaseConfig ?? undefined,
        );
      }
      Alert.alert("Export sent", `Export has been sent to ${email}.`);
    } catch (err) {
      Alert.alert(
        "Export failed",
        err instanceof Error ? err.message : "Unknown error",
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <View style={themedStyles.container}>
      <AnalysisTargetsPercentageChart
        data={data}
        loading={loading}
        error={error}
        title={title}
        subtitle={subtitle}
        greenThreshold={greenThreshold}
        orangeThreshold={orangeThreshold}
        metricMode={metricMode}
        higherIsBetter={higherIsBetter}
        maxBarScale={maxBarScale}
        onExport={handleExportButtonPress}
        isExporting={isExporting}
        captureViewRef={chartViewRef}
        expandedOverride={expandedOverride}
      />

      <ExportOptionsModal
        visible={exportModalVisible}
        onClose={() => {
          if (!isSending) setExportModalVisible(false);
        }}
        exportFormat={currentExportFormat}
        onFormatChange={setCurrentExportFormat}
        initialFileName={exportInitialFileName}
        getCsvPreview={buildCsvContent}
        onDirectShare={handleModalDirectShare}
        onEmailExport={handleModalEmailExport}
        isLoading={isSending}
      />
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      width: "100%",
      marginVertical: 8,
    },
  });

export default AnalysisTargetsChartContainer;
