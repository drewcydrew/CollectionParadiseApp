import React, { useEffect, useRef, useState } from "react";
import { Alert, Platform, StyleSheet, View } from "react-native";
import { captureRef } from "react-native-view-shot";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import { useSettings } from "../context/EndpointSettings";
import { processCollectionCode, processLibraryCode } from "./targetsSharedData";
import type { TargetDataState } from "./targetsSharedData";
import { useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import type { TabParamList } from "../types/types";
import { useMetricCropSave } from "./useMetricCropSave";
import TargetsChart from "./TargetsChart";
import {
  fetchTargetsCharts,
  TargetsChartsResponse,
  TargetsChartType,
} from "../api/targetsCharts";
import { sendFileByEmail } from "../components/Charts/ChartExporter";
import ExportOptionsModal, {
  ExportFormat,
} from "../components/Charts/ExportOptionsModal";
import { generateTargetsChartHtmlV2 } from "./generateTargetsChartHtmlV2";
import { downloadTextFile } from "../utils/downloadFile";
import {
  buildTargetsChartCsv,
  TargetsChartExportSnapshot,
} from "./targetsChartExportUtils";

let html2canvas: any = null;
if (Platform.OS === "web") {
  try {
    html2canvas = require("html2canvas");
  } catch {
    console.warn("html2canvas not available");
  }
}

interface AnalysisTargetsGrubbyNewChartContainerProps {
  chartType: TargetsChartType;
  libraryCode?: string | string[];
  collectionCode?: string | string[];
  isLibraryCollectionBypassed?: boolean;
  title: string;
  subtitle?: string;
  expandedOverride?: boolean;
  sharedData?: TargetDataState;
}

const AnalysisTargetsGrubbyNewChartContainer: React.FC<
  AnalysisTargetsGrubbyNewChartContainerProps
> = ({
  chartType,
  libraryCode,
  collectionCode,
  isLibraryCollectionBypassed = false,
  title,
  subtitle,
  expandedOverride,
  sharedData,
}) => {
  const [localData, setData] = useState<TargetsChartsResponse | null>(null);
  const [localLoading, setLoading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [localError, setError] = useState<string | null>(null);
  const data = sharedData ? sharedData.data : localData;
  const loading = sharedData ? sharedData.loading : localLoading;
  const error = sharedData ? sharedData.error : localError;
  const [isExporting, setIsExporting] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [exportModalVisible, setExportModalVisible] = useState(false);
  const [currentExportFormat, setCurrentExportFormat] =
    useState<ExportFormat>("html");
  const [exportSnapshot, setExportSnapshot] =
    useState<TargetsChartExportSnapshot | null>(null);
  const chartViewRef = useRef<View | null>(null);

  const { serverlessUrl, firebaseConfig } = useSettings();
  const navigation = useNavigation<BottomTabNavigationProp<TabParamList, "Targets">>();
  const metricCropSave = useMetricCropSave();
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  useEffect(() => {
    if (sharedData) return;
    let active = true;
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

        const result = await fetchTargetsCharts(serverlessUrl, {
          chartType,
          libraryCode: effectiveLibrary,
          collectionCode: effectiveCollection,
        });

        if (active) setData(result);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to fetch data");
          setData(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchData();
    return () => { active = false; };
  }, [
    chartType,
    libraryCode,
    collectionCode,
    isLibraryCollectionBypassed,
    serverlessUrl,
    refreshKey,
    Boolean(sharedData),
  ]);

  const exportInitialFileName = (() => {
    const safeTitle = title.replace(/[^a-zA-Z0-9]/g, "-").toLowerCase();
    const dateStr = new Date().toISOString().split("T")[0];
    return `targets-${safeTitle}-${dateStr}.${currentExportFormat}`;
  })();

  const directShareFile = async (
    content: string,
    fileName: string,
    mimeType: string,
    dialogTitle: string,
    uti: string,
  ) => {
    if (Platform.OS === "web") {
      downloadTextFile(content, fileName, mimeType);
      return;
    }

    const filePath =
      (FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? "") +
      fileName;
    try {
      await FileSystem.writeAsStringAsync(filePath, content, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      const isAvailable = await Sharing.isAvailableAsync();
      if (!isAvailable) {
        Alert.alert(
          "Sharing unavailable",
          "Sharing is not supported on this device.",
        );
        return;
      }
      await Sharing.shareAsync(filePath, {
        mimeType,
        dialogTitle,
        UTI: uti,
      });
    } finally {
      FileSystem.deleteAsync(filePath, { idempotent: true }).catch(() => {});
    }
  };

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
    }

    const dataUri = await captureRef(chartViewRef, {
      format: "png",
      quality: 1,
      result: "data-uri",
    });
    return dataUri.replace(/^data:image\/\w+;base64,/, "");
  };

  const handleExportButtonPress = () => {
    if (!data) return;
    setCurrentExportFormat("html");
    setExportModalVisible(true);
  };

  const getRequiredSnapshot = (): TargetsChartExportSnapshot => {
    if (!exportSnapshot) {
      throw new Error("Chart export state is not ready. Please try again.");
    }
    return exportSnapshot;
  };

  const handleModalDirectShare = async (
    fileName: string,
    format: ExportFormat,
  ) => {
    setExportModalVisible(false);
    setIsExporting(true);

    try {
      if (format === "html") {
        const html = generateTargetsChartHtmlV2(getRequiredSnapshot());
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
            if (!isAvailable) {
              Alert.alert(
                "Sharing unavailable",
                "Sharing is not supported on this device.",
              );
              return;
            }

            await Sharing.shareAsync(filePath, {
              mimeType: "image/png",
              dialogTitle: `Share ${title} Chart`,
              UTI: "public.png",
            });
          } finally {
            FileSystem.deleteAsync(filePath, { idempotent: true }).catch(
              () => {},
            );
          }
        }
      } else {
        const csv = buildTargetsChartCsv(getRequiredSnapshot());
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

  const handleModalEmailExport = async (
    email: string,
    fileName: string,
    format: ExportFormat,
  ): Promise<void> => {
    setExportModalVisible(false);
    setIsSending(true);

    try {
      if (format === "html") {
        const html = generateTargetsChartHtmlV2(getRequiredSnapshot());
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
        const csv = buildTargetsChartCsv(getRequiredSnapshot());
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
    <>
      <TargetsChart
        data={data}
        loading={loading}
        error={error}
        title={title}
        subtitle={subtitle}
        expandedOverride={expandedOverride}
        onRefresh={sharedData ? sharedData.refresh : () => setRefreshKey((previous) => previous + 1)}
        onExport={handleExportButtonPress}
        onSaveCrop={chartType === "grubby"
          ? (libraries, collections) => metricCropSave.openCrop(data, libraries, collections)
          : undefined}
        isSavingCrop={metricCropSave.isSaving}
        isExporting={isExporting}
        captureViewRef={chartViewRef}
        onExportSnapshotChange={setExportSnapshot}
      />

      {metricCropSave.modal}

      <ExportOptionsModal
        visible={exportModalVisible}
        onClose={() => {
          if (!isSending) setExportModalVisible(false);
        }}
        exportFormat={currentExportFormat}
        onFormatChange={setCurrentExportFormat}
        initialFileName={exportInitialFileName}
        getCsvPreview={() => buildTargetsChartCsv(getRequiredSnapshot())}
        onDirectShare={handleModalDirectShare}
        onEmailExport={handleModalEmailExport}
        isLoading={isSending}
      />
    </>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    panel: {
      width: "100%",
      marginVertical: 8,
      padding: 0,
    },
  });

export default AnalysisTargetsGrubbyNewChartContainer;
