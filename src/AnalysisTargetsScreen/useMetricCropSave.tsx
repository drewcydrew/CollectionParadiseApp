import React, { useEffect, useRef, useState } from "react";
import { Alert, Platform } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import type { TabParamList, TargetCropCultivation } from "../types/types";
import { useSettings } from "../context/EndpointSettings";
import { useCropActions } from "../context/crop/CropContext";
import { useGarden } from "../context/garden/GardenContext";
import { fetchResultsByBarcodes, fetchResultsByTarget, fetchResultsLite } from "../api/results";
import { prepareBooksForCropSave } from "../api/cropSavePreprocessing";
import SaveCropModal from "../components/SaveCropModal";
import { HEALTH_CROP_TYPE } from "../utils/cropType";
import { healthReasonText } from "../utils/exportReason";
import type { TargetsChartsResponse } from "../api/targetsCharts";
import type { CategoryFilters, SummaryChartType } from "./targetsSharedData";
import { describeCategoryFilters } from "./targetsSharedData";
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
import {
  describeMissingItems,
  exportItemsAsSpreadsheet,
  formatExportProgress,
  isExportCancelled,
} from "../utils/itemSpreadsheetExport";
import { useSaveCropPreferences } from "../context/SaveCropPreferencesContext";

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
  /** BISAC and DEI narrowing the summary was loaded with; the saved items are narrowed the same way. */
  categoryFilters?: CategoryFilters;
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
}, categoryFilters: CategoryFilters): TargetCropCultivation => {
  const now = new Date().toISOString();
  const summaryParts = [`Attributes: ${selection.metrics.map((metric) => METRIC_LABELS[metric]).join(", ")}`];
  if (selection.libraries.length) summaryParts.push(`Libraries: ${selection.libraries.join(", ")}`);
  if (selection.collections.length) summaryParts.push(`Collections: ${selection.collections.join(", ")}`);
  const categoryText = describeCategoryFilters(categoryFilters);
  if (categoryText) summaryParts.push(categoryText);
  return {
    version: 1,
    kind: "target",
    fetchCheckoutHistory: true,
    summary: summaryParts.join(" — "),
    targetQuery: {
      ...getMetricCropTargetParams(selection.metrics, selection.libraries, selection.collections),
      ...withCategoryFilters(categoryFilters),
    },
    createdAt: now,
    lastRefreshedAt: now,
  };
};

/** Only the filters that are set, so requests and stored queries carry no empty keys. */
const withCategoryFilters = ({ bisac, dei }: CategoryFilters): CategoryFilters => ({
  ...(bisac ? { bisac } : {}),
  ...(dei ? { dei } : {}),
});

export const useMetricCropSave = () => {
  const { serverlessUrl } = useSettings();
  const { activeGardenId } = useGarden();
  const { createAndLoadCrop } = useCropActions();
  const navigation = useNavigation<BottomTabNavigationProp<TabParamList, "Targets">>();
  const { spreadsheetFormat, setSpreadsheetFormat } = useSaveCropPreferences();
  const [modalVisible, setModalVisible] = useState(false);
  const [modalTitle, setModalTitle] = useState("Save Grubby Selection");
  const [cropName, setCropName] = useState("");
  const [cropType, setCropType] = useState("Weed");
  const [cropError, setCropError] = useState<string | null>(null);
  const [cropPhase, setCropPhase] = useState<"fetching" | "saving" | "exporting" | null>(null);
  const [cropLimitNote, setCropLimitNote] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [exportProgress, setExportProgress] = useState<string | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  // Stop an export still running when the screen goes away.
  useEffect(() => () => exportAbortRef.current?.abort(), []);
  const [cropPairs, setCropPairs] = useState<MetricCropPair[] | null>(null);
  const [targetCropSelection, setTargetCropSelection] = useState<{
    metrics: SummaryChartType[];
    libraries: string[];
    collections: string[];
  } | null>(null);
  const [customData, setCustomData] = useState<TargetsChartsResponse | null>(null);
  const [categoryFilters, setCategoryFilters] = useState<CategoryFilters>({});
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
    setExportNotice(null);
    setCropLimitNote(options.cropLimitReason ?? null);
    setTargetCropSelection(null);
    setCropPairs(null);
    setAdvancedOpen(false);
    setCustomSelection(null);
    setCustomScope(null);
    setCustomData(null);
    setCategoryFilters({});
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
    setExportNotice(null);
    setCropLimitNote(options.cropLimitReason ?? null);
    setCropPairs(null);
    setTargetCropSelection(null);
    setAdvancedOpen(false);
    setCustomSelection(null);
    autoCustomNameRef.current = null;
    setCustomData(options.scopeError ? null : options.customData ?? null);
    setCategoryFilters(withCategoryFilters(options.categoryFilters ?? {}));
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

  // Saving a crop is disabled for selections that are too large to crop but small enough to export.
  const saveDisabledReason = customActive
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
        ? buildTargetCultivation(targetCropSelection, categoryFilters)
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
              fetchByTarget: (params) => fetchResultsByTarget(serverlessUrl, { ...params, ...categoryFilters }),
            },
          )
        : await createMetricCrop(customActive ? buildCustomPairs() : cropPairs ?? [], {
            ...dependencies,
            fetchLite: (params) => fetchResultsLite(serverlessUrl, { ...params, ...categoryFilters }),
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

  // Resolves the current selection to barcodes and saves them as a spreadsheet. No crop is saved.
  const confirmExport = async () => {
    if (savingCropRef.current) return;
    if (!customActive && !cropPairs && !targetCropSelection) return;
    if (!serverlessUrl) {
      setCropError("No server is configured. Select a server and try again.");
      return;
    }
    savingCropRef.current = true;
    const controller = new AbortController();
    exportAbortRef.current = controller;
    setCropError(null);
    setExportNotice(null);
    setExportProgress("Finding items…");
    setCropPhase("exporting");
    try {
      let collected: CollectedBarcodes;
      if (targetCropSelection && !customActive) {
        collected = await collectTargetBarcodes(
          targetCropSelection.metrics,
          targetCropSelection.libraries,
          targetCropSelection.collections,
          (params) => fetchResultsByTarget(serverlessUrl, { ...params, ...categoryFilters }),
          MAX_EXPORT_ITEMS,
          "export",
        );
      } else {
        collected = await collectPairBarcodes(
          customActive ? buildCustomPairs(true) : cropPairs ?? [],
          (params) => fetchResultsLite(serverlessUrl, { ...params, ...categoryFilters }),
          MAX_EXPORT_ITEMS,
          "export",
        );
      }
      if (controller.signal.aborted) {
        setExportNotice("Export cancelled.");
        return;
      }
      if (!collected.barcodes.size) throw new Error("No items were found for this selection.");
      if (contextRef.current.serverlessUrl !== serverlessUrl) {
        throw new Error("The server changed while fetching items. Please try again.");
      }

      const healthReasons = Object.fromEntries(
        Array.from(collected.reasons, ([barcode, reasons]) => [barcode, reasons.map(String)]),
      );
      // "Health: Grubby; Old" for the Reason column. healthReasons is still sent for
      // dataportals that predate per-item reasons.
      const reasons: Record<string, string> = {};
      for (const [barcode, codes] of collected.reasons) {
        const text = healthReasonText(codes);
        if (text) reasons[barcode] = text;
      }
      const result = await exportItemsAsSpreadsheet({
        serverlessUrl,
        barcodes: Array.from(collected.barcodes),
        reasons,
        healthReasons,
        name: cropName.trim() || modalTitle,
        format: spreadsheetFormat,
        signal: controller.signal,
        onProgress: (done, total) => setExportProgress(formatExportProgress(done, total)),
      });
      const missing = describeMissingItems(result);
      if (missing) setExportNotice(missing);
      else setModalVisible(false);
    } catch (err) {
      if (isExportCancelled(err)) {
        setExportNotice("Export cancelled.");
        return;
      }
      console.error("Could not export metric selection:", err);
      setCropError(err instanceof Error ? err.message : "Could not export the items. Please try again.");
    } finally {
      if (exportAbortRef.current === controller) exportAbortRef.current = null;
      savingCropRef.current = false;
      setExportProgress(null);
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
            exportAvailable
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
      errorText={cropError}
      noticeText={exportNotice}
      saveDisabledReason={saveDisabledReason}
      onConfirm={() => { void confirmSaveCrop(); }}
      spreadsheet={{
        format: spreadsheetFormat,
        onFormatChange: (format) => { void setSpreadsheetFormat(format); },
        onExport: () => { void confirmExport(); },
        isExporting: cropPhase === "exporting",
        exportingLabel: exportProgress ?? undefined,
        onCancelExport: () => exportAbortRef.current?.abort(),
      }}
      onCancel={() => setModalVisible(false)}
    />
  );

  return { openCrop, openTargetCrop, modal, isSaving: cropPhase !== null };
};
