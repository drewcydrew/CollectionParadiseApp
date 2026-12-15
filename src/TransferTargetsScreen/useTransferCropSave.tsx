import React, { useEffect, useRef, useState } from "react";
import { Alert, Platform } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import type { SearchCropCultivation, TabParamList } from "../types/types";
import type { ResultsParams } from "../api/results";
import { fetchResultsByBarcodes, fetchResultsLite } from "../api/results";
import { prepareBooksForCropSave } from "../api/cropSavePreprocessing";
import { useSettings } from "../context/EndpointSettings";
import { useCropActions } from "../context/crop/CropContext";
import { useGarden } from "../context/garden/GardenContext";
import { useSaveCropPreferences } from "../context/SaveCropPreferencesContext";
import SaveCropModal from "../components/SaveCropModal";
import { MAX_CROP_ITEMS, RESULTS_LITE_MAX_ROWS } from "../constants/cropLimits";
import {
  MAX_EXPORT_ITEMS,
  getCropOnlyLimitNote,
  getExportLimitReason,
} from "../AnalysisTargetsScreen/cropSizeLimit";
import {
  describeMissingItems,
  exportItemsAsSpreadsheet,
  formatExportProgress,
  isExportCancelled,
} from "../utils/itemSpreadsheetExport";

export type TransferCropScope = {
  /** Library codes to include; empty means the whole current scope. */
  libraries: string[];
  /** Collection codes to include; empty means the whole current scope. */
  collections: string[];
};

/** A library/collection pair in the selection that has candidates, with its count. */
export type TransferScopePair = { libraryCode: string; collectionCode: string; count: number };

type OpenOptions = {
  /** Estimated item count, from the summary. */
  estimate: number;
  /** Library/collection pairs with candidates, used to fetch large selections in parts. */
  pairs: TransferScopePair[];
  /** Short description of the criteria, e.g. "Created ≥ 5 yrs ago · Borrowed ≥ 15 times · …". */
  criteriaSummary: string;
};

type Pending = {
  query: ResultsParams;
  pairs: TransferScopePair[];
  estimate: number;
  /** "Rose Library in all collections" */
  where: string;
  summary: string;
  criteriaSummary: string;
};

/** "Not Available at" libraries act as the plan's destination. */
const destinationsOf = (query: ResultsParams): string[] =>
  String(query.excludedLibraries ?? "")
    .split(",")
    .map((code) => code.trim())
    .filter((code) => code && code !== "NONE");

const shortList = (codes: string[], max = 2) =>
  codes.length <= max ? codes.join(", ") : `${codes.slice(0, max).join(", ")} +${codes.length - max} more`;

/** Turns a crop scope into the results-lite parameters, narrowing the screen's current params. */
export const applyCropScope = (params: ResultsParams, scope: TransferCropScope): ResultsParams => ({
  ...params,
  ...(scope.libraries.length ? { libraryCode: scope.libraries.join(",") } : {}),
  ...(scope.collections.length ? { collectionCode: scope.collections.join(",") } : {}),
});

/** Why a selection of this size can be neither cropped nor exported, or null when one of them works. */
export const getTransferSaveLimitReason = (estimate: number): string | null =>
  estimate === 0 ? "No transfer candidates to save." : getExportLimitReason(estimate);

const barcodesOf = (items: { humeLibraryData?: { item_barcode?: string } }[]) =>
  items
    .map((item) => item.humeLibraryData?.item_barcode?.trim())
    .filter((barcode): barcode is string => Boolean(barcode));

/**
 * Saves transfer candidates from TransferTargetsScreen as a crop or a spreadsheet,
 * through the same dialog as the Targets screen ("Save as: Crop | Spreadsheet").
 * Items come from /results-lite with the same transfer parameters the summary counts.
 * Crops keep a "transfer" cultivation so they can be refreshed like a Cultivate transfer crop.
 */
export const useTransferCropSave = (params: ResultsParams) => {
  const { serverlessUrl } = useSettings();
  const { activeGardenId } = useGarden();
  const { createAndLoadCrop } = useCropActions();
  const { spreadsheetFormat, setSpreadsheetFormat } = useSaveCropPreferences();
  const navigation = useNavigation<BottomTabNavigationProp<TabParamList, "TransferTargets">>();
  const [visible, setVisible] = useState(false);
  const [cropName, setCropName] = useState("");
  const [cropType, setCropType] = useState("Transfer");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [phase, setPhase] = useState<"fetching" | "saving" | "exporting" | null>(null);
  const [exportProgress, setExportProgress] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const busyRef = useRef(false);
  const exportAbortRef = useRef<AbortController | null>(null);
  const contextRef = useRef({ serverlessUrl, activeGardenId });
  contextRef.current = { serverlessUrl, activeGardenId };
  // Stop an export still running when the screen goes away.
  useEffect(() => () => exportAbortRef.current?.abort(), []);

  const open = (scope: TransferCropScope, options: OpenOptions) => {
    if (busyRef.current) return;
    const query = applyCropScope(params, scope);
    const libraries = Array.from(new Set(options.pairs.map((pair) => pair.libraryCode)));
    const collections = Array.from(new Set(options.pairs.map((pair) => pair.collectionCode)));
    const where = `${scope.libraries.length ? shortList(scope.libraries, 3) : "all libraries"} in ${
      scope.collections.length ? shortList(scope.collections, 3) : "all collections"}`;
    const destinations = destinationsOf(query);
    const destination = destinations.length === 1 ? destinations[0] : null;
    const destinationText = destination
      ? `Not Available at ${destination}`
      : destinations.length > 1 ? `Not Available at ${destinations.length} libraries` : "";
    const criteriaSummary = [options.criteriaSummary, destinationText].filter(Boolean).join(" · ");
    const nameScope = [shortList(collections), libraries.length ? `${destination ? "from" : "at"} ${shortList(libraries)}` : ""]
      .filter(Boolean)
      .join(" ");
    setPending({
      query,
      pairs: options.pairs,
      estimate: options.estimate,
      where,
      summary: [where, criteriaSummary].filter(Boolean).join(" — "),
      criteriaSummary,
    });
    const namePrefix = destination ? `Transfer to ${destination}:` : "Transfers";
    setCropName(`${namePrefix} ${nameScope ? `${nameScope} ` : ""}${new Date().toLocaleDateString()}`);
    setCropType("Transfer");
    setAdvancedOpen(false);
    setError(null);
    setNotice(null);
    setVisible(true);
  };

  /**
   * Barcodes of every candidate in the selection. One request when it fits the
   * results-lite row cap; otherwise one request per library/collection pair.
   */
  const collectBarcodes = async (selection: Pending, signal?: AbortSignal): Promise<string[]> => {
    if (selection.estimate < RESULTS_LITE_MAX_ROWS) {
      const { items, isLimited } = await fetchResultsLite(serverlessUrl, selection.query);
      if (isLimited) {
        throw new Error(`More than ${RESULTS_LITE_MAX_ROWS.toLocaleString("en-US")} items match. Narrow the selection.`);
      }
      return Array.from(new Set(barcodesOf(items)));
    }
    const barcodes = new Set<string>();
    const pairs = selection.pairs.filter((pair) => pair.count > 0);
    for (let index = 0; index < pairs.length; index += 1) {
      if (signal?.aborted) break;
      const pair = pairs[index];
      setExportProgress(`Finding items… (${index + 1} of ${pairs.length})`);
      const { items, isLimited } = await fetchResultsLite(serverlessUrl, {
        ...selection.query,
        libraryCode: pair.libraryCode,
        collectionCode: pair.collectionCode,
      });
      if (isLimited) {
        throw new Error(`${pair.collectionCode} at ${pair.libraryCode} has more than ${RESULTS_LITE_MAX_ROWS.toLocaleString("en-US")} candidates. Narrow the criteria.`);
      }
      barcodesOf(items).forEach((barcode) => barcodes.add(barcode));
    }
    return Array.from(barcodes);
  };

  const confirmSaveCrop = async () => {
    if (!pending || busyRef.current) return;
    if (!cropName.trim()) {
      setError("Please enter a crop name.");
      return;
    }
    if (!serverlessUrl) {
      setError("No server is configured. Select a server and try again.");
      return;
    }
    busyRef.current = true;
    setError(null);
    setPhase("fetching");
    const gardenId = activeGardenId ?? "Demo";
    try {
      const barcodes = await collectBarcodes(pending);
      if (barcodes.length === 0) throw new Error("No items match this selection.");
      if (barcodes.length > MAX_CROP_ITEMS) throw new Error(getCropOnlyLimitNote(barcodes.length) ?? "Too many items to crop.");
      const hydrated = await fetchResultsByBarcodes(serverlessUrl, barcodes, true);
      const books = await prepareBooksForCropSave(serverlessUrl, hydrated, { includeCheckoutHistory: true });
      if (contextRef.current.serverlessUrl !== serverlessUrl || (contextRef.current.activeGardenId ?? "Demo") !== gardenId) {
        throw new Error("The server or garden changed while fetching items. Please try again.");
      }
      setPhase("saving");
      const now = new Date().toISOString();
      const cultivation: SearchCropCultivation = {
        version: 1,
        mode: "transfer",
        query: pending.query,
        fetchMode: "lite",
        clientFilters: { hiddenStatuses: [], copyFilters: [] },
        fetchCheckoutHistory: true,
        summary: pending.summary,
        createdAt: now,
        lastRefreshedAt: now,
      };
      const crop = await createAndLoadCrop(gardenId, cropName.trim(), undefined, cropType, books, { cultivation });
      setVisible(false);
      try {
        navigation.navigate("Harvest", { cropId: crop.id, clearFilters: true });
      } catch (navigationError) {
        console.error("Could not open saved transfer crop:", navigationError);
        const message = "The crop was saved, but could not be opened. Open it from Garden.";
        if (Platform.OS === "web") window.alert(message);
        else Alert.alert("Crop saved", message);
      }
    } catch (err) {
      console.error("Could not save transfer crop:", err);
      setError(err instanceof Error ? err.message : "Could not save the crop. Please try again.");
    } finally {
      busyRef.current = false;
      setPhase(null);
    }
  };

  // Resolves the selection to barcodes and saves them as a spreadsheet. No crop is saved.
  const confirmExport = async () => {
    if (!pending || busyRef.current) return;
    if (!serverlessUrl) {
      setError("No server is configured. Select a server and try again.");
      return;
    }
    busyRef.current = true;
    const controller = new AbortController();
    exportAbortRef.current = controller;
    setError(null);
    setNotice(null);
    setExportProgress("Finding items…");
    setPhase("exporting");
    try {
      const barcodes = await collectBarcodes(pending, controller.signal);
      if (controller.signal.aborted) {
        setNotice("Export cancelled.");
        return;
      }
      if (barcodes.length === 0) throw new Error("No items were found for this selection.");
      if (contextRef.current.serverlessUrl !== serverlessUrl) {
        throw new Error("The server changed while fetching items. Please try again.");
      }
      const result = await exportItemsAsSpreadsheet({
        serverlessUrl,
        barcodes,
        reason: `Transfer: ${pending.criteriaSummary}`,
        name: cropName.trim() || "Transfer candidates",
        format: spreadsheetFormat,
        signal: controller.signal,
        onProgress: (done, total) => setExportProgress(formatExportProgress(done, total)),
      });
      const missing = describeMissingItems(result);
      if (missing) setNotice(missing);
      else setVisible(false);
    } catch (err) {
      if (isExportCancelled(err)) {
        setNotice("Export cancelled.");
        return;
      }
      console.error("Could not export transfer candidates:", err);
      setError(err instanceof Error ? err.message : "Could not export the items. Please try again.");
    } finally {
      if (exportAbortRef.current === controller) exportAbortRef.current = null;
      busyRef.current = false;
      setExportProgress(null);
      setPhase(null);
    }
  };

  const estimate = pending?.estimate ?? 0;
  const summaryText = pending
    ? `This crop holds transfer candidates at ${pending.where} (about ${estimate.toLocaleString("en-US")} items). ${pending.criteriaSummary}.`
    : null;
  // Too large for a crop but small enough to export: the dialog opens on Spreadsheet.
  const saveDisabledReason = estimate > MAX_CROP_ITEMS && estimate <= MAX_EXPORT_ITEMS
    ? getCropOnlyLimitNote(estimate)
    : null;

  const modal = (
    <SaveCropModal
      visible={visible}
      title="Save Transfer Selection"
      summaryText={summaryText}
      cropName={cropName}
      onCropNameChange={setCropName}
      cropType={cropType}
      onCropTypeChange={setCropType}
      advanced={{
        expanded: advancedOpen,
        label: "Customise crop",
        onToggle: () => setAdvancedOpen((previous) => !previous),
      }}
      openAfterSaving
      onOpenAfterSavingChange={() => {}}
      hideOpenAfterSaving
      isFetching={phase === "fetching"}
      isSaving={phase === "saving"}
      errorText={error}
      noticeText={notice}
      saveDisabledReason={saveDisabledReason}
      onConfirm={() => { void confirmSaveCrop(); }}
      spreadsheet={{
        format: spreadsheetFormat,
        onFormatChange: (format) => { void setSpreadsheetFormat(format); },
        onExport: () => { void confirmExport(); },
        isExporting: phase === "exporting",
        exportingLabel: exportProgress ?? undefined,
        onCancelExport: () => exportAbortRef.current?.abort(),
      }}
      onCancel={() => setVisible(false)}
    />
  );

  return { open, modal, isSaving: phase !== null };
};
