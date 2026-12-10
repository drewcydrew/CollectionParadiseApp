import React, { useRef, useState } from "react";
import { Alert, Platform } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import type { TabParamList, TargetCropCultivation } from "../types/types";
import { useSettings } from "../context/EndpointSettings";
import { useCrop } from "../context/crop/CropContext";
import { useGarden } from "../context/garden/GardenContext";
import { fetchResultsByBarcodes, fetchResultsByTarget, fetchResultsLite } from "../api/results";
import { prepareBooksForCropSave } from "../api/cropSavePreprocessing";
import SaveCropModal from "../components/SaveCropModal";
import { HEALTH_CROP_TYPE } from "../utils/cropType";
import type { TargetsChartsResponse } from "../api/targetsCharts";
import type { SummaryChartType } from "./targetsSharedData";
import CustomCropThresholdPicker, { type CustomCropSelection } from "./CustomCropThresholdPicker";
import { METRIC_VALUE_UNITS } from "./MetricEditor";
import { getScopeMetricValue } from "./targetsScoreUtils";
import { describeCoverage } from "./targetingGuide";
import {
  buildTargetCropName,
  collectPairBarcodes,
  collectTargetBarcodes,
  createMetricCrop,
  createMetricCropByTarget,
  getMetricCropPairs,
  getMetricCropTargetParams,
} from "./grubbyCrop";
import type { CollectedBarcodes, MetricCropPair } from "./grubbyCrop";
import { MAX_EXPORT_ITEMS, getCropOnlyLimitNote, getExportLimitReason } from "./cropSizeLimit";
import { exportItemsCsv } from "../api/itemExport";
import { downloadTextFile, toSafeFileName } from "../utils/downloadFile";

/** CSV export runs in the browser only: it downloads a file rather than saving a crop. */
const CAN_EXPORT_CSV = Platform.OS === "web";

type Options = {
  cropNamePrefix?: string;
  modalTitle?: string;
  /** Set when the selection is too large to crop but can still be exported; disables Save. */
  cropLimitReason?: string | null;
};

type TargetCropOptions = Pick<Options, "modalTitle" | "cropLimitReason"> & {
  scopeError?: string;
  /** Sentence shown in the save dialog saying what the crop contains. */
  scopeSummary?: string;
  /** Chart data for the summary. Enables the "Create custom" option for a single attribute. */
  customData?: TargetsChartsResponse | null;
};

const METRIC_LABELS: Record<SummaryChartType, string> = {
  doa: "DOA",
  dead: "Dead",
  age: "Old",
  grubby: "Grubby",
};

const buildTargetCultivation = (selection: {
  metrics: SummaryChartType[];
  libraries: string[];
  collections: string[];
}): TargetCropCultivation => {
  const now = new Date().toISOString();
  const summaryParts = [`Attributes: ${selection.metrics.map((metric) => METRIC_LABELS[metric]).join(", ")}`];
  if (selection.libraries.length) summaryParts.push(`Libraries: ${selection.libraries.join(", ")}`);
  if (selection.collections.length) summaryParts.push(`Collections: ${selection.collections.join(", ")}`);
  return {
    version: 1,
    kind: "target",
    fetchCheckoutHistory: true,
    summary: summaryParts.join(" — "),
    targetQuery: getMetricCropTargetParams(selection.metrics, selection.libraries, selection.collections),
    createdAt: now,
    lastRefreshedAt: now,
  };
};

export const useMetricCropSave = () => {
  const { serverlessUrl } = useSettings();
  const { activeGardenId } = useGarden();
  const { createAndLoadCrop } = useCrop();
  const navigation = useNavigation<BottomTabNavigationProp<TabParamList, "Targets">>();
  const [modalVisible, setModalVisible] = useState(false);
  const [modalTitle, setModalTitle] = useState("Save Grubby Selection");
  const [cropName, setCropName] = useState("");
  const [cropType, setCropType] = useState("Weed");
  const [cropError, setCropError] = useState<string | null>(null);
  const [cropPhase, setCropPhase] = useState<"fetching" | "saving" | "exporting" | null>(null);
  const [cropLimitNote, setCropLimitNote] = useState<string | null>(null);
  const [cropPairs, setCropPairs] = useState<MetricCropPair[] | null>(null);
  const [targetCropSelection, setTargetCropSelection] = useState<{
    metrics: SummaryChartType[];
    libraries: string[];
    collections: string[];
  } | null>(null);
  const [customData, setCustomData] = useState<TargetsChartsResponse | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [scopeSummary, setScopeSummary] = useState<string | null>(null);
  const [customSelection, setCustomSelection] = useState<CustomCropSelection | null>(null);
  const [customScope, setCustomScope] = useState<{
    metrics: SummaryChartType[];
    libraries: string[];
    collections: string[];
    nameBase: string;
    seedThreshold: number;
  } | null>(null);
  const customMetric = customScope?.metrics.length === 1 ? customScope.metrics[0] : null;
  // Multi-attribute crops can expand the crop type options but never use a custom threshold.
  const customActive = advancedOpen && customMetric !== null && customData !== null;
  const autoCustomNameRef = useRef<string | null>(null);
  const defaultCropNameRef = useRef("");
  const savingCropRef = useRef(false);
  const contextRef = useRef({ serverlessUrl, activeGardenId });
  contextRef.current = { serverlessUrl, activeGardenId };

  const openCrop = (
    data: TargetsChartsResponse | null,
    libraries: string[],
    collections: string[],
    options: Options = {},
    metric: SummaryChartType = "grubby",
  ) => {
    if (!data || savingCropRef.current) return;
    const metricLabel = METRIC_LABELS[metric];
    setCropName(`${options.cropNamePrefix ?? `${metricLabel} targets`} ${new Date().toLocaleDateString()}`);
    setModalTitle(options.modalTitle ?? `Save ${metricLabel} Selection`);
    setCropType("Weed");
    setCropError(null);
    setCropLimitNote(CAN_EXPORT_CSV ? options.cropLimitReason ?? null : null);
    setTargetCropSelection(null);
    setCropPairs(null);
    setAdvancedOpen(false);
    setCustomSelection(null);
    setCustomScope(null);
    setCustomData(null);
    autoCustomNameRef.current = null;
    try {
      setCropPairs(getMetricCropPairs(metric, data, libraries, collections));
    } catch (err) {
      setCropError(err instanceof Error ? err.message : "Could not select chart items.");
    }
    setModalVisible(true);
  };

  const openTargetCrop = (
    metrics: SummaryChartType[],
    libraries: string[],
    collections: string[],
    options: TargetCropOptions = {},
  ) => {
    if (savingCropRef.current) return;
    const metricLabel = metrics.length === 1
      ? METRIC_LABELS[metrics[0]]
      : "Health Attributes";
    const cropName = buildTargetCropName({ metrics, libraries, collections });
    setCropName(`${cropName} ${new Date().toLocaleDateString()}`);
    setModalTitle(options.modalTitle ?? `Save ${metricLabel} Selection`);
    setCropType(HEALTH_CROP_TYPE);
    setScopeSummary(options.scopeSummary ?? null);
    setCropError(null);
    setCropLimitNote(CAN_EXPORT_CSV ? options.cropLimitReason ?? null : null);
    setCropPairs(null);
    setTargetCropSelection(null);
    setAdvancedOpen(false);
    setCustomSelection(null);
    autoCustomNameRef.current = null;
    setCustomData(options.scopeError ? null : options.customData ?? null);
    setCustomScope({
      metrics: [...metrics],
      libraries: [...libraries],
      collections: [...collections],
      nameBase: cropName,
      seedThreshold: metrics.length === 1 && options.customData
        ? Math.round(getScopeMetricValue(options.customData, metrics[0], libraries, collections) ?? 0)
        : 0,
    });
    defaultCropNameRef.current = `${cropName} ${new Date().toLocaleDateString()}`;
    if (options.scopeError) {
      setCropError(options.scopeError);
    } else {
      try {
        getMetricCropTargetParams(metrics, libraries, collections);
        setTargetCropSelection({ metrics: [...metrics], libraries: [...libraries], collections: [...collections] });
      } catch (err) {
        setCropError(err instanceof Error ? err.message : "Could not select chart items.");
      }
    }
    setModalVisible(true);
  };

  const openCustom = () => {
    if (savingCropRef.current) return;
    if (customActive || (customMetric !== null && customData !== null)) {
      autoCustomNameRef.current = cropName === defaultCropNameRef.current ? cropName : null;
      setCustomSelection(null);
    }
    setAdvancedOpen(true);
  };

  const closeCustom = () => {
    const previousAuto = autoCustomNameRef.current;
    autoCustomNameRef.current = null;
    setAdvancedOpen(false);
    setCustomSelection(null);
    setCropName((current) => (previousAuto !== null && current === previousAuto ? defaultCropNameRef.current : current));
  };

  const handleCustomSelection = (selection: CustomCropSelection | null) => {
    setCustomSelection(selection);
    if (!selection || !customScope) return;
    const unit = METRIC_VALUE_UNITS[customScope.metrics[0]];
    const nextName = `${customScope.nameBase} ≥ ${selection.threshold} ${unit} ${new Date().toLocaleDateString()}`;
    const previousAuto = autoCustomNameRef.current;
    if (previousAuto !== null) {
      setCropName((current) => (current === previousAuto ? nextName : current));
    }
    autoCustomNameRef.current = nextName;
  };

  const buildCustomPairs = (forExport = false): MetricCropPair[] => {
    if (!customScope || !customData || !customSelection) {
      throw new Error("Choose a threshold for the custom crop.");
    }
    const limitReason = forExport ? getExportLimitReason(customSelection.count) : customSelection.limitReason;
    if (limitReason) throw new Error(limitReason);
    if (customSelection.count === 0) throw new Error("No items meet this threshold. Choose a lower value.");
    return getMetricCropPairs(
      customScope.metrics[0],
      customData,
      customScope.libraries,
      customScope.collections,
      customSelection.threshold,
    );
  };

  // Save is disabled for selections that are too large to crop but small enough to export.
  const saveDisabledReason = !CAN_EXPORT_CSV
    ? null
    : customActive
      ? customSelection?.limitReason && customSelection.count <= MAX_EXPORT_ITEMS
        ? getCropOnlyLimitNote(customSelection.count)
        : null
      : cropLimitNote;

  const confirmSaveCrop = async () => {
    if (savingCropRef.current || saveDisabledReason) return;
    if (!cropName.trim()) {
      setCropError("Please enter a crop name.");
      return;
    }
    if (!customActive && !cropPairs && !targetCropSelection) return;
    if (!serverlessUrl) {
      setCropError("No server is configured. Select a server and try again.");
      return;
    }
    const gardenId = activeGardenId ?? "Demo";
    savingCropRef.current = true;
    setCropError(null);
    setCropPhase("fetching");
    try {
      const targetCultivation = !customActive && targetCropSelection
        ? buildTargetCultivation(targetCropSelection)
        : undefined;
      const dependencies = {
        hydrate: (barcodes: string[]) => fetchResultsByBarcodes(serverlessUrl, barcodes, true),
        prepare: (books: Parameters<typeof prepareBooksForCropSave>[1]) => prepareBooksForCropSave(serverlessUrl, books, {
          includeCheckoutHistory: true,
        }),
        checkContext: () => {
          if (contextRef.current.serverlessUrl !== serverlessUrl ||
              (contextRef.current.activeGardenId ?? "Demo") !== gardenId) {
            throw new Error("The server or garden changed while fetching items. Please try again.");
          }
        },
        onSaving: () => setCropPhase("saving"),
        create: (books: Parameters<typeof createAndLoadCrop>[4]) =>
          createAndLoadCrop(gardenId, cropName.trim(), undefined, cropType, books, targetCultivation
            ? { cultivation: targetCultivation }
            : undefined),
      };
      const crop = targetCropSelection && !customActive
        ? await createMetricCropByTarget(
            targetCropSelection.metrics,
            targetCropSelection.libraries,
            targetCropSelection.collections,
            {
              ...dependencies,
              fetchByTarget: (params) => fetchResultsByTarget(serverlessUrl, params),
            },
          )
        : await createMetricCrop(customActive ? buildCustomPairs() : cropPairs ?? [], {
            ...dependencies,
            fetchLite: (params) => fetchResultsLite(serverlessUrl, params),
          });
      setModalVisible(false);
      try {
        navigation.navigate("Harvest", { cropId: crop.id, clearFilters: true });
      } catch (navigationError) {
        console.error("Could not open saved metric crop:", navigationError);
        const message = "The crop was saved, but could not be opened. Open it from Garden.";
        if (Platform.OS === "web") window.alert(message);
        else Alert.alert("Crop saved", message);
      }
    } catch (err) {
      console.error("Could not save metric crop:", err);
      setCropError(err instanceof Error ? err.message : "Could not save the crop. Please try again.");
    } finally {
      savingCropRef.current = false;
      setCropPhase(null);
    }
  };

  // Resolves the current selection to barcodes and downloads them as CSV. No crop is saved.
  const confirmExport = async () => {
    if (savingCropRef.current) return;
    if (!customActive && !cropPairs && !targetCropSelection) return;
    if (!serverlessUrl) {
      setCropError("No server is configured. Select a server and try again.");
      return;
    }
    savingCropRef.current = true;
    setCropError(null);
    setCropPhase("exporting");
    try {
      let collected: CollectedBarcodes;
      if (targetCropSelection && !customActive) {
        collected = await collectTargetBarcodes(
          targetCropSelection.metrics,
          targetCropSelection.libraries,
          targetCropSelection.collections,
          (params) => fetchResultsByTarget(serverlessUrl, params),
          MAX_EXPORT_ITEMS,
          "export",
        );
      } else {
        collected = await collectPairBarcodes(
          customActive ? buildCustomPairs(true) : cropPairs ?? [],
          (params) => fetchResultsLite(serverlessUrl, params),
          MAX_EXPORT_ITEMS,
          "export",
        );
      }
      if (!collected.barcodes.size) throw new Error("No items were found for this selection.");
      if (contextRef.current.serverlessUrl !== serverlessUrl) {
        throw new Error("The server changed while fetching items. Please try again.");
      }

      const fileName = toSafeFileName(cropName || modalTitle, "csv", "items-export");
      const healthReasons = Object.fromEntries(
        Array.from(collected.reasons, ([barcode, reasons]) => [barcode, reasons.map(String)]),
      );
      const { csv } = await exportItemsCsv(
        serverlessUrl,
        Array.from(collected.barcodes),
        healthReasons,
        fileName,
      );
      downloadTextFile(csv, fileName, "text/csv;charset=utf-8");
    } catch (err) {
      console.error("Could not export metric selection:", err);
      setCropError(err instanceof Error ? err.message : "Could not export the items. Please try again.");
    } finally {
      savingCropRef.current = false;
      setCropPhase(null);
    }
  };

  const advanced = customScope
    ? {
        expanded: advancedOpen,
        label: customMetric ? "Customise crop" : "Crop type",
        panel: customActive && customMetric ? (
          <CustomCropThresholdPicker
            serverlessUrl={serverlessUrl}
            metric={customMetric}
            metricLabel={METRIC_LABELS[customMetric]}
            libraries={customScope.libraries}
            collections={customScope.collections}
            initialThreshold={customScope.seedThreshold}
            onChange={handleCustomSelection}
            exportAvailable={CAN_EXPORT_CSV}
          />
        ) : null,
        onToggle: advancedOpen ? closeCustom : openCustom,
      }
    : null;

  const summaryText = customScope
    ? customActive
      ? "Custom threshold crop: endpoint targets are not changed."
      : scopeSummary
    : `Results use the current search API and may differ from the chart count.${
        cropPairs
          ? ` Covers ${describeCoverage(
              Array.from(new Set(cropPairs.map((pair) => pair.libraryCode))),
              Array.from(new Set(cropPairs.map((pair) => pair.collectionCode))),
            )}.`
          : ""
      }`;

  const modal = (
    <SaveCropModal
      visible={modalVisible}
      title={modalTitle}
      summaryText={summaryText}
      cropName={cropName}
      onCropNameChange={setCropName}
      cropType={cropType}
      onCropTypeChange={setCropType}
      advanced={advanced}
      openAfterSaving
      onOpenAfterSavingChange={() => {}}
      hideOpenAfterSaving
      isFetching={cropPhase === "fetching"}
      isSaving={cropPhase === "saving"}
      isExporting={cropPhase === "exporting"}
      errorText={cropError}
      saveDisabledReason={saveDisabledReason}
      onConfirm={() => { void confirmSaveCrop(); }}
      onExport={CAN_EXPORT_CSV ? () => { void confirmExport(); } : undefined}
      onCancel={() => setModalVisible(false)}
    />
  );

  return { openCrop, openTargetCrop, modal, isSaving: cropPhase !== null };
};
