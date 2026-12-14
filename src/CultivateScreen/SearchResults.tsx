import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  StyleSheet,
  Text,
  View,
  Platform,
  useWindowDimensions,
  ActivityIndicator,
  TextInput,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ResultsList } from "./ResultsList";
import { ItemDetailModal } from "../components/ItemDetailModal";
import SaveCropModal from "../components/SaveCropModal";
import {
  fetchResultsByBarcodes,
  fetchResultsAggregated,
  fetchResultsLite,
  ResultsParams,
} from "../api/results";
import { prepareBooksForCropSave } from "../api/cropSavePreprocessing";
import { FindStatusType } from "../api/find";
import { Book } from "../types/types";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import { useSettings } from "../context/EndpointSettings";
import { useNavigation } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import { RootStackParamList } from "../types/types";

import { useSavedCrops } from "../context/SavedCrops";
import { useCropActions } from "../context/crop/CropContext";
import { useGarden } from "../context/garden/GardenContext";
import { useSaveCropPreferences } from "../context/SaveCropPreferencesContext";
import { Crop, CropCultivation } from "../types/types";
import {
  describeMissingItems,
  exportItemsAsSpreadsheet,
  formatExportProgress,
  isExportCancelled,
} from "../utils/itemSpreadsheetExport";
import { saveSpreadsheet } from "../utils/spreadsheetExport";
import { cultivationReason } from "../utils/exportReason";
import Button from "../components/Button";
import Chip from "../components/Chip";
import {
  buildSearchResultsCsv,
  buildSummary,
  getItemCopyCount,
  getStatusFlags,
  isHiddenByStatus,
  passesCopyFilter,
} from "./cultivateUtils";
import { MAX_CROP_ITEMS } from "../constants/cropLimits";

type ResultsMode = "weeding" | "transfer" | "find";

interface ResultsScreenProps {
  // NEW: Updated to accept arrays instead of single strings
  libraryCode: string | string[];
  collectionCode: string | string[];
  filterType: string;
  threshold?: string;
  maxThreshold?: string;
  inactiveMonths?: string;
  yearsOld?: string;
  createdYears?: string;
  statusType?: FindStatusType | FindStatusType[];
  inactiveWeeks?: string;
  maxInactiveWeeks?: string;
  minCharges?: string;
  maxCharges?: string;
  maxInactiveMonths?: string;
  maxWeedingInactiveMonths?: string;
  maxYearsOld?: string;
  maxWeedingCreatedYears?: string;
  createdMonths?: string;
  maxCreatedMonths?: string;
  author?: string;
  title?: string;
  subject?: string; // NEW: Add subject parameter
  bisac?: string; // BISAC category filter
  geography?: string; // Geographic location filter
  dei?: string; // DEI category filter
  itemType?: string; // Item type filter
  excludedLibraries?: string | string[];
  notAvailableAt?: string[];
  neverBorrowedAt?: string[];
  onClose: () => void;
  mode: "weeding" | "transfer" | "find";
  /** When true, the component uses the /resultsaggregated endpoint for the selected top-items count. */
  showTopItems?: boolean;
  /** Number of title rows to request from the aggregated endpoint. */
  topItemsCount?: 10 | 20 | 100;
  /** When true (and showTopItems is also true), returns the merged aggregated title rows.
   *  When false, the aggregated endpoint is queried in verbose mode and each title group is expanded into individual book rows. */
  mergeCopies?: boolean;
  selectedCopyCounts?: number[];
  onSelectedCopyCountsChange?: (counts: number[]) => void;
  /** When true, fetches checkout history for all books during crop creation via the detailed barcode endpoint. */
  fetchCheckoutHistoryOnSave?: boolean;
  // Save functionality is now handled internally
}

const SearchResults: React.FC<ResultsScreenProps> = React.memo(
  ({
    // NEW: Destructure array parameters
    libraryCode,
    collectionCode,
    filterType,
    threshold,
    maxThreshold,
    inactiveMonths,
    yearsOld,
    createdYears,
    statusType,
    inactiveWeeks,
    maxInactiveWeeks,
    minCharges,
    maxCharges,
    createdMonths,
    maxCreatedMonths,
    maxInactiveMonths,
    maxWeedingInactiveMonths,
    maxYearsOld,
    maxWeedingCreatedYears,
    author,
    title,
    subject, // NEW: Destructure subject parameter
    bisac, // BISAC category filter
    geography, // Geographic location filter
    dei, // DEI category filter
    itemType,
    excludedLibraries,
    notAvailableAt = [],
    neverBorrowedAt = [],
    onClose,
    mode,
    showTopItems = false,
    topItemsCount = 20,
    mergeCopies = true,
    selectedCopyCounts,
    onSelectedCopyCountsChange,
    fetchCheckoutHistoryOnSave = false,
  }) => {
    const { width } = useWindowDimensions();
    const isWeb = Platform.OS === "web";
    const isNarrowWeb = isWeb && width < 1000;
    const { colours } = useTheme();
    const themedStyles = styles(colours, isWeb, isNarrowWeb);
    // Legacy context — kept only for enhanceCropBooksWithMetadata (not yet migrated)
    const { enhanceCropBooksWithMetadata } = useSavedCrops();
    const { createAndLoadCrop } = useCropActions();
    const { activeGardenId } = useGarden();
    const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();

    // Get settings context for serverless URL
    const { serverlessUrl } = useSettings();

    const [internalModalVisible, setInternalModalVisible] = useState(false);
    const [selectedItem, setSelectedItem] = useState<Book | null>(null);
    const [detailModalVisible, setDetailModalVisible] = useState(false);

    // Save-related state
    const [saveModalVisible, setSaveModalVisible] = useState(false);
    const [cropName, setCropName] = useState("");
    const [cropType, setCropType] = useState("Weed");
    const [savedCropId, setSavedCropId] = useState<string | null>(null);
    const [crop, setCrop] = useState<Crop | null>(null);
    const {
      openAfterSaving: openCropAfterSaving,
      setOpenAfterSaving: setOpenCropAfterSaving,
      spreadsheetFormat,
      setSpreadsheetFormat,
    } = useSaveCropPreferences();
    const [isSaving, setIsSaving] = useState(false);
    const [isFetchingForSave, setIsFetchingForSave] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [exportError, setExportError] = useState<string | null>(null);
    const [exportNotice, setExportNotice] = useState<string | null>(null);
    const [exportProgress, setExportProgress] = useState<string | null>(null);
    const exportAbortRef = useRef<AbortController | null>(null);
    // Stop an export still running when the screen goes away.
    useEffect(() => () => exportAbortRef.current?.abort(), []);

    const [internalListName, setInternalListName] = useState("");

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [items, setItems] = useState<Book[]>([]);
    const [isResultsLimited, setIsResultsLimited] = useState(false);

    const topItemsLabel = `Top ${topItemsCount}`;

    // NEW: Move toggle states to SearchResults
    const [showOnLoanItems, setShowOnLoanItems] = useState(true);
    const [showAssumedLostItems, setShowAssumedLostItems] = useState(true);
    const [showHoldsItems, setShowHoldsItems] = useState(true);
    const [showMissingItems, setShowMissingItems] = useState(true);
    const [showIntransitItems, setShowIntransitItems] = useState(true);
    const [showClaimedItems, setShowClaimedItems] = useState(true);
    const [showAvailSoonItems, setShowAvailSoonItems] = useState(true);
    const [showAvailableItems, setShowAvailableItems] = useState(true);
    const [internalSelectedCopyCounts, setInternalSelectedCopyCounts] =
      useState<number[]>([]);

    // Constants - Updated for SQLite efficiency (was 500 for AsyncStorage chunking)
    const MAX_BOOKS_PER_CROP = MAX_CROP_ITEMS;

    const statusCounts = useMemo(() => {
      let onLoan = 0;
      let assumedLost = 0;
      let holds = 0;
      let missing = 0;
      let intransit = 0;
      let claimed = 0;
      let availSoon = 0;
      let available = 0;

      for (const item of items) {
        const flags = getStatusFlags(item);

        if (item.isOnLoan) onLoan += 1;
        if (flags.isAssumedLost) assumedLost += 1;
        if (flags.isOnHold) holds += 1;
        if (flags.isMissing) missing += 1;
        if (flags.isIntransit) intransit += 1;
        if (flags.isClaimed) claimed += 1;
        if (flags.isAvailSoon) availSoon += 1;
        if (flags.isActuallyAvailable) available += 1;
      }

      return {
        onLoan,
        assumedLost,
        holds,
        missing,
        intransit,
        claimed,
        availSoon,
        available,
      };
    }, [items]);

    const setAllStatusFiltersSelected = () => {
      setShowOnLoanItems(true);
      setShowAssumedLostItems(true);
      setShowHoldsItems(true);
      setShowMissingItems(true);
      setShowIntransitItems(true);
      setShowClaimedItems(true);
      setShowAvailSoonItems(true);
      setShowAvailableItems(true);
    };

    const toggleStatusFilter = (
      key:
        | "onLoan"
        | "assumedLost"
        | "holds"
        | "missing"
        | "intransit"
        | "claimed"
        | "availSoon"
        | "available",
    ) => {
      const next = {
        onLoan: showOnLoanItems,
        assumedLost: showAssumedLostItems,
        holds: showHoldsItems,
        missing: showMissingItems,
        intransit: showIntransitItems,
        claimed: showClaimedItems,
        availSoon: showAvailSoonItems,
        available: showAvailableItems,
      };

      next[key] = !next[key];

      if (!Object.values(next).some(Boolean)) {
        // Keep interaction predictable: deselecting the final active badge restores all.
        setAllStatusFiltersSelected();
        return;
      }

      setShowOnLoanItems(next.onLoan);
      setShowAssumedLostItems(next.assumedLost);
      setShowHoldsItems(next.holds);
      setShowMissingItems(next.missing);
      setShowIntransitItems(next.intransit);
      setShowClaimedItems(next.claimed);
      setShowAvailSoonItems(next.availSoon);
      setShowAvailableItems(next.available);
    };

    // Status categories the user has switched off; shared with crop refresh via cultivation.clientFilters.
    const hiddenStatuses = useMemo(() => {
      const hidden: string[] = [];
      if (!showOnLoanItems) hidden.push("on-loan");
      if (!showAssumedLostItems) hidden.push("assumed-lost");
      if (!showHoldsItems) hidden.push("holds");
      if (!showMissingItems) hidden.push("missing");
      if (!showIntransitItems) hidden.push("intransit");
      if (!showClaimedItems) hidden.push("claimed");
      if (!showAvailSoonItems) hidden.push("avail-soon");
      if (!showAvailableItems) hidden.push("available");
      return hidden;
    }, [
      showOnLoanItems,
      showAssumedLostItems,
      showHoldsItems,
      showMissingItems,
      showIntransitItems,
      showClaimedItems,
      showAvailSoonItems,
      showAvailableItems,
    ]);

    const statusFilteredItems = useMemo(
      () => items.filter((item) => !isHiddenByStatus(item, hiddenStatuses)),
      [items, hiddenStatuses],
    );

    const quantityCounts = useMemo(() => {
      let oneCopyCount = 0;
      let multipleCopiesCount = 0;

      for (const item of statusFilteredItems) {
        if (getItemCopyCount(item) > 1) {
          multipleCopiesCount += 1;
        } else {
          oneCopyCount += 1;
        }
      }

      return { oneCopyCount, multipleCopiesCount };
    }, [statusFilteredItems]);

    const activeSelectedCopyCounts =
      selectedCopyCounts ?? internalSelectedCopyCounts;
    const setActiveSelectedCopyCounts =
      onSelectedCopyCountsChange ?? setInternalSelectedCopyCounts;

    const COPY_FILTER_ONE = 1;
    const COPY_FILTER_MULTIPLE = 2;

    const availableQuantityFilters = useMemo(() => {
      const filters: number[] = [];
      if (quantityCounts.oneCopyCount > 0) {
        filters.push(COPY_FILTER_ONE);
      }
      if (quantityCounts.multipleCopiesCount > 0) {
        filters.push(COPY_FILTER_MULTIPLE);
      }
      return filters;
    }, [quantityCounts.oneCopyCount, quantityCounts.multipleCopiesCount]);

    const normalizedSelectedCopyFilters = useMemo(() => {
      const hasOne = activeSelectedCopyCounts.includes(COPY_FILTER_ONE);
      const hasMultiple =
        activeSelectedCopyCounts.includes(COPY_FILTER_MULTIPLE) ||
        activeSelectedCopyCounts.some((count) => count > 1);

      const normalized: number[] = [];
      if (hasOne && quantityCounts.oneCopyCount > 0) {
        normalized.push(COPY_FILTER_ONE);
      }
      if (hasMultiple && quantityCounts.multipleCopiesCount > 0) {
        normalized.push(COPY_FILTER_MULTIPLE);
      }

      // Empty selection falls back to "all available" to keep both badge groups consistent.
      if (normalized.length === 0) {
        return availableQuantityFilters;
      }

      return normalized;
    }, [
      activeSelectedCopyCounts,
      availableQuantityFilters,
      quantityCounts.oneCopyCount,
      quantityCounts.multipleCopiesCount,
    ]);

    const isOneCopySelected =
      normalizedSelectedCopyFilters.includes(COPY_FILTER_ONE);
    const isMultipleCopiesSelected =
      normalizedSelectedCopyFilters.includes(COPY_FILTER_MULTIPLE);
    const isAllQuantityFiltersSelected =
      normalizedSelectedCopyFilters.length === availableQuantityFilters.length;

    const statusFilters = useMemo(
      () =>
        [
          {
            key: "on-loan",
            label: "On Loan",
            count: statusCounts.onLoan,
            selected: showOnLoanItems,
            onToggle: () => toggleStatusFilter("onLoan"),
          },
          {
            key: "assumed-lost",
            label: "Assumed Lost",
            count: statusCounts.assumedLost,
            selected: showAssumedLostItems,
            onToggle: () => toggleStatusFilter("assumedLost"),
          },
          {
            key: "holds",
            label: "Holds",
            count: statusCounts.holds,
            selected: showHoldsItems,
            onToggle: () => toggleStatusFilter("holds"),
          },
          {
            key: "missing",
            label: "Missing",
            count: statusCounts.missing,
            selected: showMissingItems,
            onToggle: () => toggleStatusFilter("missing"),
          },
          {
            key: "intransit",
            label: "In Transit",
            count: statusCounts.intransit,
            selected: showIntransitItems,
            onToggle: () => toggleStatusFilter("intransit"),
          },
          {
            key: "claimed",
            label: "Claimed",
            count: statusCounts.claimed,
            selected: showClaimedItems,
            onToggle: () => toggleStatusFilter("claimed"),
          },
          {
            key: "avail-soon",
            label: "Avail. Soon",
            count: statusCounts.availSoon,
            selected: showAvailSoonItems,
            onToggle: () => toggleStatusFilter("availSoon"),
          },
          {
            key: "available",
            label: "Available",
            count: statusCounts.available,
            selected: showAvailableItems,
            onToggle: () => toggleStatusFilter("available"),
          },
        ].filter((filter) => filter.count > 0),
      [
        statusCounts.onLoan,
        showOnLoanItems,
        statusCounts.assumedLost,
        showAssumedLostItems,
        statusCounts.holds,
        showHoldsItems,
        statusCounts.missing,
        showMissingItems,
        statusCounts.intransit,
        showIntransitItems,
        statusCounts.claimed,
        showClaimedItems,
        statusCounts.availSoon,
        showAvailSoonItems,
        statusCounts.available,
        showAvailableItems,
        toggleStatusFilter,
      ],
    );

    const hasStatusFilters = statusFilters.length > 0;
    const hasQuantityFilters =
      quantityCounts.oneCopyCount > 0 || quantityCounts.multipleCopiesCount > 0;

    // Auto-populate crop name based on search parameters
    useEffect(() => {
      // Generate a meaningful default name based on mode and search parameters
      let defaultName = "";

      // Get today's date in YYYY-MM-DD format
      const today = new Date().toISOString().split("T")[0];

      // Helper function to get display name for library codes
      const getLibraryDisplayName = (codes: string | string[]): string => {
        if (Array.isArray(codes)) {
          if (codes.length === 0 || codes.includes("ALL_LIBRARIES")) {
            return "All";
          }
          if (codes.length === 1) {
            return codes[0].replace("ALLIBR_", "");
          }
          return `${codes.length} Libraries`;
        }
        return codes
          ? codes.replace("ALLIBR_", "").replace("ALL_LIBRARIES", "All")
          : "All";
      };

      // Helper function to get display name for collection codes
      const getCollectionDisplayName = (codes: string | string[]): string => {
        if (Array.isArray(codes)) {
          if (codes.length === 0 || codes.includes("ALL")) {
            return "All";
          }
          if (codes.length === 1) {
            return codes[0].replace("COLLECT_", "");
          }
          return `${codes.length} Collections`;
        }
        return codes ? codes.replace("COLLECT_", "") : "All";
      };

      const shortLibrary = getLibraryDisplayName(libraryCode);
      const shortCollection = getCollectionDisplayName(collectionCode);

      const hasAuthorTitle = !!(
        author?.trim() ||
        title?.trim() ||
        subject?.trim()
      );
      const isDisplayMode = hasAuthorTitle || showTopItems;

      if (isDisplayMode) {
        const displayPrefix = showTopItems
          ? `Display ${topItemsLabel}${mergeCopies ? " Merged" : " Full copies"}`
          : "Display";
        const contextPart = hasAuthorTitle
          ? [author?.trim(), title?.trim(), subject?.trim()]
              .filter(Boolean)
              .join(" - ")
          : `${shortLibrary} - ${shortCollection}`;
        defaultName = `${displayPrefix} - ${contextPart} - ${today}`;
      } else if (mode === "weeding") {
        const currentFilterType = filterType || "";
        const filterLabel =
          currentFilterType.charAt(0).toUpperCase() +
          currentFilterType.slice(1);
        defaultName = `Weed ${filterLabel} - ${shortLibrary} - ${shortCollection} - ${today}`;
      } else if (mode === "find") {
        let statusLabel = "Items";
        if (statusType) {
          if (Array.isArray(statusType)) {
            if (statusType.length === 1) {
              statusLabel =
                statusType[0].charAt(0).toUpperCase() + statusType[0].slice(1);
            } else if (statusType.length > 1) {
              statusLabel = statusType
                .map((type) => type.charAt(0).toUpperCase() + type.slice(1))
                .join(", ");
            }
          } else {
            statusLabel =
              statusType.charAt(0).toUpperCase() + statusType.slice(1);
          }
        }
        defaultName = `Status ${statusLabel} - ${today}`;
      } else if (mode === "transfer") {
        defaultName = `Transfers - ${shortLibrary} - ${shortCollection} - ${today}`;
      }

      // Only apply (Top 20)/(Grouped) suffixes in non-Display mode (Display encodes this in the prefix)
      setCropName(
        !isDisplayMode && showTopItems
          ? mergeCopies
            ? `${defaultName} (${topItemsLabel} Merged)`
            : `${defaultName} (${topItemsLabel} Full copies)`
          : defaultName,
      );
    }, [
      mode,
      libraryCode,
      collectionCode,
      filterType,
      statusType,
      author,
      title,
      subject,
      showTopItems,
      topItemsLabel,
      mergeCopies,
    ]);

    useEffect(() => {
      // Generate a meaningful default name based on mode and search parameters
      let defaultName = "";

      // Get today's date in YYYY-MM-DD format
      const today = new Date().toISOString().split("T")[0];

      // NEW: Helper function to get display name for library codes
      const getLibraryDisplayName = (codes: string | string[]): string => {
        if (Array.isArray(codes)) {
          if (codes.length === 0 || codes.includes("ALL_LIBRARIES")) {
            return "All";
          }
          if (codes.length === 1) {
            return codes[0].replace("ALLIBR_", "");
          }
          return `${codes.length} Libraries`;
        }
        return codes
          ? codes.replace("ALLIBR_", "").replace("ALL_LIBRARIES", "All")
          : "All";
      };

      // NEW: Helper function to get display name for collection codes
      const getCollectionDisplayName = (codes: string | string[]): string => {
        if (Array.isArray(codes)) {
          if (codes.length === 0 || codes.includes("ALL")) {
            return "All";
          }
          if (codes.length === 1) {
            return codes[0].replace("COLLECT_", "");
          }
          return `${codes.length} Collections`;
        }
        return codes ? codes.replace("COLLECT_", "") : "All";
      };

      const shortLibrary = getLibraryDisplayName(libraryCode);
      const shortCollection = getCollectionDisplayName(collectionCode);

      const hasAuthorTitle = !!(
        author?.trim() ||
        title?.trim() ||
        subject?.trim()
      );
      const isDisplayMode = hasAuthorTitle || showTopItems;

      if (isDisplayMode) {
        const displayPrefix = showTopItems
          ? `Display ${topItemsLabel}${mergeCopies ? " Merged" : " Full copies"}`
          : "Display";
        const contextPart = hasAuthorTitle
          ? [author?.trim(), title?.trim(), subject?.trim()]
              .filter(Boolean)
              .join(" - ")
          : `${shortLibrary} - ${shortCollection}`;
        defaultName = `${displayPrefix} - ${contextPart} - ${today}`;
      } else if (mode === "weeding") {
        const currentFilterType = filterType || "";
        const filterLabel =
          currentFilterType.charAt(0).toUpperCase() +
          currentFilterType.slice(1);
        defaultName = `Weed ${filterLabel} - ${shortLibrary} - ${shortCollection} - ${today}`;
      } else if (mode === "find") {
        let statusLabel = "Items";
        if (statusType) {
          if (Array.isArray(statusType)) {
            if (statusType.length === 1) {
              statusLabel =
                statusType[0].charAt(0).toUpperCase() + statusType[0].slice(1);
            } else if (statusType.length > 1) {
              statusLabel = statusType
                .map((type) => type.charAt(0).toUpperCase() + type.slice(1))
                .join(", ");
            }
          } else {
            statusLabel =
              statusType.charAt(0).toUpperCase() + statusType.slice(1);
          }
        }
        defaultName = `Status ${statusLabel} - ${today}`;
      } else if (mode === "transfer") {
        defaultName = `Transfers - ${shortLibrary} - ${shortCollection} - ${today}`;
      }

      setInternalListName(
        !isDisplayMode && showTopItems
          ? mergeCopies
            ? `${defaultName} (${topItemsLabel} Merged)`
            : `${defaultName} (${topItemsLabel} Full copies)`
          : defaultName,
      );
    }, [
      mode,
      libraryCode,
      filterType,
      statusType,
      collectionCode,
      author,
      title,
      subject,
      showTopItems,
      topItemsLabel,
      mergeCopies,
    ]);

    // Auto-derive crop type; switches to "Display" when author/title/subject or Top 20 is active
    useEffect(() => {
      const hasAuthorTitle = !!(
        author?.trim() ||
        title?.trim() ||
        subject?.trim()
      );
      if (hasAuthorTitle || showTopItems) {
        setCropType("Display");
        return;
      }
      if (mode === "weeding") setCropType("Weed");
      else if (mode === "find") setCropType("Status");
      else setCropType("Transfer");
    }, [mode, author, title, subject, showTopItems]);

    // Memoize the parameters for the fetch effect
    const fetchParams = useMemo(
      () => ({
        libraryCode,
        collectionCode,
        filterType,
        threshold,
        maxThreshold,
        inactiveMonths,
        yearsOld,
        createdYears,
        statusType,
        inactiveWeeks,
        maxInactiveWeeks,
        minCharges,
        maxCharges,
        createdMonths,
        maxCreatedMonths,
        maxInactiveMonths,
        maxWeedingInactiveMonths,
        maxYearsOld,
        maxWeedingCreatedYears,
        author,
        title,
        subject, // NEW: Add subject to dependencies
        bisac, // BISAC filter
        geography, // Geography filter
        dei, // DEI filter
        itemType,
        excludedLibraries,
        mode,
        serverlessUrl,
        showTopItems,
        topItemsCount,
        mergeCopies,
        // Remove showOnLoanItems and showAssumedLostItems from network fetch dependencies
      }),
      [
        libraryCode,
        collectionCode,
        filterType,
        threshold,
        maxThreshold,
        inactiveMonths,
        yearsOld,
        createdYears,
        statusType,
        inactiveWeeks,
        maxInactiveWeeks,
        minCharges,
        maxCharges,
        createdMonths,
        maxCreatedMonths,
        maxInactiveMonths,
        maxWeedingInactiveMonths,
        maxYearsOld,
        maxWeedingCreatedYears,
        author,
        title,
        subject, // NEW: Add subject to dependency array
        bisac, // BISAC filter
        geography, // Geography filter
        dei, // DEI filter
        itemType,
        excludedLibraries,
        mode,
        serverlessUrl,
        showTopItems,
        topItemsCount,
        mergeCopies,
        // Remove toggle states from fetch dependencies
      ],
    );

    // Build the ResultsParams object from memoized fetchParams.  Defined at
    // component scope so the save handler can reuse it for the full re-fetch.
    const builtParams = useMemo<ResultsParams>(() => {
      const processedLibraryCode = Array.isArray(libraryCode)
        ? libraryCode
            .filter((c) => c !== "ALL_LIBRARIES" && c !== "")
            .join(",") || undefined
        : libraryCode && libraryCode !== "ALL_LIBRARIES"
          ? libraryCode.trim()
          : undefined;

      const processedCollectionCode = Array.isArray(collectionCode)
        ? collectionCode.filter((c) => c !== "ALL" && c !== "").join(",") ||
          undefined
        : collectionCode && collectionCode !== "ALL"
          ? collectionCode
          : undefined;

      const processedExcludedLibraries = Array.isArray(excludedLibraries)
        ? excludedLibraries.filter((c) => c !== "NONE" && c !== "").join(",") ||
          undefined
        : excludedLibraries && excludedLibraries !== "NONE"
          ? excludedLibraries.trim()
          : undefined;

      return {
        mode,
        libraryCode: processedLibraryCode,
        collectionCode: processedCollectionCode,
        excludedLibraries: processedExcludedLibraries,
        author: author?.trim() || undefined,
        title: title?.trim() || undefined,
        subject: subject?.trim() || undefined,
        bisac: bisac?.trim() || undefined,
        geography: geography?.trim() || undefined,
        dei: dei?.trim() || undefined,
        itemType: itemType?.trim() || undefined,
        // Weeding
        ...(mode === "weeding" &&
          filterType && {
            ...(statusType && statusType.length > 0 && { status: statusType }),
            filterType: filterType as "grubby" | "dead" | "tooold" | "doa",
            ...(filterType === "grubby" && {
              ...(threshold && { minCharges: parseInt(threshold) }),
              ...(maxThreshold && { maxCharges: parseInt(maxThreshold) }),
            }),
            ...(filterType === "dead" && {
              ...(inactiveMonths && {
                inactiveMonths: parseInt(inactiveMonths),
              }),
              ...(maxWeedingInactiveMonths && {
                maxInactiveMonths: parseInt(maxWeedingInactiveMonths),
              }),
            }),
            ...(filterType === "tooold" && {
              ...(yearsOld && { createdMonths: parseInt(yearsOld) }),
              ...(maxYearsOld && {
                maxCreatedMonths: parseInt(maxYearsOld),
              }),
            }),
            ...(filterType === "doa" && {
              ...(createdYears && {
                createdMonths: parseInt(createdYears),
              }),
              ...(maxWeedingCreatedYears && {
                maxCreatedMonths: parseInt(maxWeedingCreatedYears),
              }),
              doa: true,
            }),
          }),
        top: showTopItems ? topItemsCount : undefined,
        verbose: showTopItems ? !mergeCopies : undefined,
        // Find
        ...(mode === "find" && {
          status: statusType || (filterType as FindStatusType),
          ...(inactiveWeeks && { inactiveWeeks: parseInt(inactiveWeeks) }),
          ...(maxInactiveWeeks && {
            maxInactiveWeeks: parseInt(maxInactiveWeeks),
          }),
        }),
        // Transfer
        ...(mode === "transfer" && {
          ...(statusType && { status: statusType }),
          ...(minCharges && { minCharges: parseInt(minCharges) }),
          ...(maxCharges && { maxCharges: parseInt(maxCharges) }),
          ...(inactiveMonths && {
            inactiveMonths: parseInt(inactiveMonths),
          }),
          ...(maxInactiveMonths && {
            maxInactiveMonths: parseInt(maxInactiveMonths),
          }),
          ...(createdMonths && { createdMonths: parseInt(createdMonths) }),
          ...(maxCreatedMonths && {
            maxCreatedMonths: parseInt(maxCreatedMonths),
          }),
        }),
      };
    }, [fetchParams]);

    const resultsLiteParams = useMemo<ResultsParams>(() => {
      const excludedAvailabilityLibraries = [
        ...new Set(
          notAvailableAt.map((code) => code.trim()).filter(Boolean),
        ),
      ];
      const excludedPreviousLibraries = [
        ...new Set(
          neverBorrowedAt.map((location) => location.trim()).filter(Boolean),
        ),
      ];

      return {
        ...builtParams,
        excludedLibraries:
          excludedAvailabilityLibraries.length > 0
            ? excludedAvailabilityLibraries.join(",")
            : undefined,
        excludedPreviousLibraries:
          excludedPreviousLibraries.length > 0
            ? excludedPreviousLibraries.join(",")
            : undefined,
      };
    }, [builtParams, notAvailableAt, neverBorrowedAt]);

    const requestParams = showTopItems ? builtParams : resultsLiteParams;

    // Optimize the main fetch effect
    useEffect(() => {
      // Ignore a slower, older request that finishes after a newer one
      let isCurrent = true;
      const fetchItems = async () => {
        if (!serverlessUrl) {
          return;
        }

        try {
          setLoading(true);
          setError(null);
          setIsResultsLimited(false);

          if (showTopItems) {
            // Aggregated top-items path — respects the selected count.
            const result = await fetchResultsAggregated(serverlessUrl, {
              ...builtParams,
              top: topItemsCount,
              verbose: !mergeCopies,
            });
            if (!isCurrent) return;
            setItems(result);
          } else {
            // Preview path — use lightweight endpoint
            const { items: result, isLimited } = await fetchResultsLite(
              serverlessUrl,
              requestParams,
            );
            if (!isCurrent) return;
            setItems(result);
            setIsResultsLimited(isLimited);
          }
        } catch (error) {
          if (!isCurrent) return;
          console.error(`Error fetching ${mode} items:`, error);
          setError(error instanceof Error ? error.message : String(error));
        } finally {
          if (isCurrent) setLoading(false);
        }
      };

      fetchItems();
      return () => {
        isCurrent = false;
      };
    }, [
      fetchParams, // Use memoized params
      requestParams,
    ]);

    const getModeLabel = (mode: ResultsMode): string => {
      switch (mode) {
        case "weeding":
          return "Weeding";
        case "transfer":
          return "Transfer";
        case "find":
          return "Find";
        default:
          return mode;
      }
    };

    const handleItemPress = (item: Book) => {
      setSelectedItem(item);
      setDetailModalVisible(true);
    };

    // Add save functionality
    const handleSaveCrop = async () => {
      const itemsToSave = filteredItems;

      if (!itemsToSave.length) {
        const msg = "No items available to save with current filter settings";
        Platform.OS === "web" ? window.alert(msg) : Alert.alert("Error", msg);
        return;
      }

      // Too many for a crop: the dialog still opens, on Spreadsheet.
      setExportError(null);
      setExportNotice(null);
      setSaveModalVisible(true);
    };

    // Snapshot of everything needed to re-run this cultivation later (crop refresh).
    const buildCultivationSnapshot = (): CropCultivation => {
      const toList = (value: string | string[] | undefined): string[] =>
        (Array.isArray(value) ? value : value ? [value] : []).filter(
          (v) => v && v !== "ALL" && v !== "ALL_LIBRARIES",
        );
      const scope = [
        toList(libraryCode).join(", "),
        toList(collectionCode).join(", "),
        [author, title, subject]
          .map((v) => v?.trim())
          .filter(Boolean)
          .join(" / "),
      ].filter(Boolean);
      const criteria = buildSummary({
        id: "",
        name: "",
        savedAt: "",
        mode,
        filterType,
        threshold,
        maxThreshold,
        inactiveMonths,
        maxWeedingInactiveMonths,
        yearsOld,
        maxYearsOld,
        createdYears,
        maxWeedingCreatedYears,
        statusType,
        inactiveWeeks,
        maxInactiveWeeks,
        minCharges,
        maxCharges,
        createdMonths,
        maxCreatedMonths,
        maxInactiveMonths,
      });
      const summary = [
        ...scope,
        criteria,
        showTopItems ? `Top ${topItemsCount}` : "",
      ]
        .filter(Boolean)
        .join(" — ");
      const now = new Date().toISOString();

      return {
        version: 1,
        mode,
        query: requestParams,
        fetchMode: showTopItems ? "aggregated" : "lite",
        clientFilters: {
          hiddenStatuses,
          copyFilters: isAllQuantityFiltersSelected
            ? []
            : normalizedSelectedCopyFilters,
        },
        fetchCheckoutHistory: fetchCheckoutHistoryOnSave,
        summary,
        createdAt: now,
        lastRefreshedAt: now,
      };
    };

    const processSaveCrop = async (books: Book[]) => {
      setIsSaving(true);
      try {
        const convertedBooks = await prepareBooksForCropSave(
          serverlessUrl,
          books,
          { includeCheckoutHistory: fetchCheckoutHistoryOnSave },
        );

        const gardenId = activeGardenId ?? "Demo";
        const newCrop = await createAndLoadCrop(
          gardenId,
          cropName || `Search Results ${new Date().toLocaleDateString()}`,
          undefined, // searchParams
          cropType,
          convertedBooks,
          { cultivation: buildCultivationSnapshot() },
        );

        setSavedCropId(newCrop.id);
        setCrop(newCrop);

        // Close save modal
        setSaveModalVisible(false);

        // Conditionally navigate to the crop based on user preference
        if (openCropAfterSaving) {
          handleNavigateToCrop(newCrop);
          // Skip background enhancement when opening crop immediately
          // useBookEnrichment in HarvestScreen will handle ISBN and cover lookups
        } else {
          // Only enhance if NOT opening immediately
          // This prevents race condition where background enhancement resets covers found by useBookEnrichment
          setTimeout(() => {
            enhanceCropBooksWithMetadata(newCrop.id, newCrop);
          }, 100);
        }
      } catch (error) {
        console.error("Error saving crop:", error);
        const msg = "Failed to save crop";
        Platform.OS === "web" ? window.alert(msg) : Alert.alert("Error", msg);
      } finally {
        setIsSaving(false);
      }
    };

    const handleSaveConfirm = async () => {
      if (cropUnavailableReason) return;
      if (!cropName.trim()) {
        const msg = "Please enter a name for the crop";
        Platform.OS === "web" ? window.alert(msg) : Alert.alert("Error", msg);
        return;
      }

      if (showTopItems) {
        // Aggregated results already have all needed fields.
        await processSaveCrop(filteredItems);
        return;
      }

      // For the standard preview path, items were loaded via the lite endpoint
      // which omits fields required for a crop (call number, collection, etc.).
      // Extract barcodes ONLY from filteredItems (respecting user's toggle selections),
      // then hydrate ONLY those via /results-by-barcodes to get complete item fields.
      // This ensures the crop contains exactly what the user saw in the preview.
      try {
        setIsFetchingForSave(true);

        const barcodes = filteredItems
          .map((item) => item.humeLibraryData?.item_barcode?.trim())
          .filter((barcode): barcode is string => Boolean(barcode));

        if (barcodes.length === 0) {
          throw new Error("No valid barcodes found in the current results.");
        }

        const uniqueBarcodeCount = new Set(barcodes).size;
        console.log(
          `[SearchResults.handleSaveConfirm] Hydrating ${uniqueBarcodeCount} barcodes from ${filteredItems.length} filtered items (of ${items.length} total)`,
        );

        const hydratedItems = await fetchResultsByBarcodes(
          serverlessUrl,
          barcodes,
          true,
        );

        if (hydratedItems.length < uniqueBarcodeCount) {
          console.warn(
            `[SearchResults] Barcode hydration returned ${hydratedItems.length} of ${uniqueBarcodeCount} requested items.`,
          );
        }

        // Hydrated items are already correctly filtered (barcodes extracted from filteredItems)
        await processSaveCrop(hydratedItems);
      } catch (fetchError) {
        console.error("Error hydrating full data for save:", fetchError);
        const msg = "Failed to fetch full data for saving. Please try again.";
        Platform.OS === "web" ? window.alert(msg) : Alert.alert("Error", msg);
      } finally {
        setIsFetchingForSave(false);
      }
    };

    const handleNavigateToCrop = (crop: Crop) => {
      try {
        // Navigate to the Harvest screen with the new crop
        // Include clearFilters flag to reset any previous filter state
        navigation.navigate("Harvest", { cropId: crop.id, clearFilters: true });
      } catch (error) {
        console.error("Navigation error:", error);
      }
    };

    const getCopyFilterLabel = () => {
      if (
        availableQuantityFilters.length === 0 ||
        isAllQuantityFiltersSelected
      ) {
        return "All copy types";
      }

      if (isOneCopySelected && isMultipleCopiesSelected) {
        return "One + multiple copies";
      }
      if (isOneCopySelected) {
        return "One copy";
      }
      return "Multiple copies";
    };

    // Stable filter predicate — extracted so the save handler can apply the
    // same toggle filters to the full re-fetched dataset.
    const filterItem = (item: Book): boolean =>
      passesCopyFilter(
        item,
        isAllQuantityFiltersSelected ? [] : normalizedSelectedCopyFilters,
      );

    // Memoized: this list can hold thousands of results and is otherwise
    // re-filtered on every render (e.g. each keystroke in the crop name).
    const filteredItems = useMemo(
      () =>
        statusFilteredItems.filter((item) =>
          passesCopyFilter(
            item,
            isAllQuantityFiltersSelected ? [] : normalizedSelectedCopyFilters,
          ),
        ),
      [
        statusFilteredItems,
        isAllQuantityFiltersSelected,
        normalizedSelectedCopyFilters,
      ],
    );

    // Limit display to the crop size limit (the list is virtualized)
    const displayItems = filteredItems.slice(0, MAX_CROP_ITEMS);
    const isLimited = isResultsLimited;

    const cropUnavailableReason =
      filteredItems.length > MAX_BOOKS_PER_CROP
        ? `Crops are limited to ${MAX_BOOKS_PER_CROP.toLocaleString()} items (${filteredItems.length.toLocaleString()} match your filters). Save them as a spreadsheet instead.`
        : null;

    // Saves the filtered results as a spreadsheet instead of a crop. Item details come from the
    // dataportal, the same columns as the other save dialogs; if that fails the file has the
    // columns shown on screen.
    const handleExportSpreadsheet = async () => {
      if (isExporting) return;
      const name = cropName.trim() || `Cultivate results ${mode}`;
      const barcodes = filteredItems
        .map((item) => item.humeLibraryData?.item_barcode?.trim())
        .filter((barcode): barcode is string => Boolean(barcode));
      // Reason column: the crop type the dialog suggests, then the search and filters.
      const reason = cultivationReason({
        cropType,
        mode,
        filterType,
        threshold,
        maxThreshold,
        inactiveMonths,
        maxWeedingInactiveMonths,
        yearsOld,
        maxYearsOld,
        createdYears,
        maxWeedingCreatedYears,
        statusType,
        inactiveWeeks,
        maxInactiveWeeks,
        minCharges,
        maxCharges,
        createdMonths,
        maxCreatedMonths,
        maxInactiveMonths,
        author,
        title,
        subject,
        showTopItems,
        topItemsCount,
      });
      const controller = new AbortController();
      exportAbortRef.current = controller;
      setExportError(null);
      setExportNotice(null);
      setExportProgress(null);
      setIsExporting(true);
      try {
        try {
          if (!serverlessUrl) throw new Error("No server is configured.");
          const result = await exportItemsAsSpreadsheet({
            serverlessUrl,
            barcodes,
            reason,
            name,
            format: spreadsheetFormat,
            signal: controller.signal,
            onProgress: (done, total) => setExportProgress(formatExportProgress(done, total)),
          });
          const missing = describeMissingItems(result);
          if (missing) setExportNotice(missing);
          else setSaveModalVisible(false);
          return;
        } catch (detailError) {
          if (isExportCancelled(detailError)) throw detailError;
          console.error("Could not export item details; saving the results as shown:", detailError);
        }
        await saveSpreadsheet({
          csv: buildSearchResultsCsv(filteredItems, { reason }),
          name,
          format: spreadsheetFormat,
        });
        setExportNotice(
          "Item details could not be fetched, so the file has the columns shown on screen.",
        );
      } catch (err) {
        if (isExportCancelled(err)) {
          setExportNotice("Export cancelled.");
          return;
        }
        console.error("Could not export results:", err);
        setExportError(
          err instanceof Error ? err.message : "Could not export the results. Please try again.",
        );
      } finally {
        if (exportAbortRef.current === controller) exportAbortRef.current = null;
        setExportProgress(null);
        setIsExporting(false);
      }
    };

    return (
      <View style={themedStyles.container}>
        {/* Header with save button */}
        <View style={themedStyles.resultsHeader}>
          <View style={themedStyles.resultsHeaderContent}>
            <Text style={themedStyles.resultsHeaderText}>
              Results ({filteredItems.length} of {items.length})
              {!isAllQuantityFiltersSelected
                ? ` • ${getCopyFilterLabel()}`
                : ""}
            </Text>

            <View style={themedStyles.headerActions}>
              <Button
                label="Save"
                icon="save-outline"
                variant="primary"
                size="sm"
                onPress={handleSaveCrop}
                accessibilityLabel="Save results as a crop or spreadsheet"
              />
            </View>
          </View>
        </View>

        {loading ? (
          <View style={themedStyles.loadingContainer}>
            <ActivityIndicator size="large" color={colours.primary} />
            <Text style={themedStyles.loadingText}>
              Loading {mode} results...
            </Text>
          </View>
        ) : error ? (
          <View style={themedStyles.errorContainer}>
            <Text style={themedStyles.errorText}>Error: {error}</Text>
          </View>
        ) : filteredItems.length === 0 ? (
          <View style={themedStyles.emptyContainer}>
            <Text style={themedStyles.emptyText}>
              No {getModeLabel(mode)} items found
              {!isAllQuantityFiltersSelected
                ? ` for ${getCopyFilterLabel().toLowerCase()}.`
                : "."}
            </Text>
          </View>
        ) : (
          <>
            {/* NEW: Include all toggles at the top of results */}
            {(hasStatusFilters || hasQuantityFilters) && (
              <View style={themedStyles.toggleContainer}>
                <View style={themedStyles.filterSectionsRow}>
                  {hasStatusFilters && (
                    <View style={themedStyles.filterSection}>
                      <View style={themedStyles.sectionHeaderRow}>
                        <View style={themedStyles.sectionHeaderPill}>
                          <Text style={themedStyles.sectionHeaderPillText}>
                            Status
                          </Text>
                        </View>
                      </View>
                      <View style={themedStyles.filterSectionBody}>
                        <View style={themedStyles.pillGrid}>
                          {statusFilters.map((filter) => (
                            <Chip
                              key={filter.key}
                              label={`${filter.label} · ${filter.count.toLocaleString()}`}
                              selected={filter.selected}
                              size="sm"
                              accessibilityRole="checkbox"
                              onPress={filter.onToggle}
                            />
                          ))}
                        </View>
                      </View>
                    </View>
                  )}

                  {hasQuantityFilters && (
                    <View style={themedStyles.filterSection}>
                      <View style={themedStyles.sectionHeaderRow}>
                        <View style={themedStyles.sectionHeaderPill}>
                          <Text style={themedStyles.sectionHeaderPillText}>
                            Quantity
                          </Text>
                        </View>
                      </View>
                      <View style={themedStyles.filterSectionBody}>
                        <View style={themedStyles.pillGrid}>
                          {quantityCounts.oneCopyCount > 0 && (
                            <Chip
                              label={`One Copy · ${quantityCounts.oneCopyCount.toLocaleString()}`}
                              selected={isOneCopySelected}
                              size="sm"
                              accessibilityRole="checkbox"
                              onPress={() => {
                                const next = isOneCopySelected
                                  ? normalizedSelectedCopyFilters.filter(
                                      (value) => value !== COPY_FILTER_ONE,
                                    )
                                  : [
                                      ...normalizedSelectedCopyFilters,
                                      COPY_FILTER_ONE,
                                    ];
                                setActiveSelectedCopyCounts(next);
                              }}
                            />
                          )}

                          {quantityCounts.multipleCopiesCount > 0 && (
                            <Chip
                              label={`Multiple Copies · ${quantityCounts.multipleCopiesCount.toLocaleString()}`}
                              selected={isMultipleCopiesSelected}
                              size="sm"
                              accessibilityRole="checkbox"
                              onPress={() => {
                                const next = isMultipleCopiesSelected
                                  ? normalizedSelectedCopyFilters.filter(
                                      (value) => value !== COPY_FILTER_MULTIPLE,
                                    )
                                  : [
                                      ...normalizedSelectedCopyFilters,
                                      COPY_FILTER_MULTIPLE,
                                    ];
                                setActiveSelectedCopyCounts(next);
                              }}
                            />
                          )}
                        </View>
                      </View>
                    </View>
                  )}
                </View>
              </View>
            )}

            {/* Show limitation notice if results are truncated */}
            {isLimited && (
              <View style={themedStyles.limitNoticeContainer}>
                <Text style={themedStyles.limitNoticeText}>
                  Showing first {displayItems.length.toLocaleString()} of{" "}
                  {filteredItems.length.toLocaleString()}{" "}
                  results
                </Text>
              </View>
            )}

            <ResultsList items={displayItems} onItemPress={handleItemPress} />
          </>
        )}

        <ItemDetailModal
          visible={detailModalVisible}
          item={selectedItem}
          onClose={() => setDetailModalVisible(false)}
        />

        {/* Save Modal */}
        <SaveCropModal
          visible={saveModalVisible}
          title="Save Search Results"
          cropName={cropName}
          onCropNameChange={setCropName}
          cropType={cropType}
          onCropTypeChange={setCropType}
          openAfterSaving={openCropAfterSaving}
          onOpenAfterSavingChange={(value) => {
            void setOpenCropAfterSaving(value);
          }}
          isFetching={isFetchingForSave}
          isSaving={isSaving}
          saveDisabledReason={cropUnavailableReason}
          errorText={exportError}
          noticeText={exportNotice}
          onConfirm={handleSaveConfirm}
          onCancel={() => setSaveModalVisible(false)}
          spreadsheet={{
            format: spreadsheetFormat,
            onFormatChange: (format) => {
              void setSpreadsheetFormat(format);
            },
            onExport: () => {
              void handleExportSpreadsheet();
            },
            isExporting,
            exportingLabel: exportProgress ?? undefined,
            onCancelExport: () => exportAbortRef.current?.abort(),
          }}
        />


        <ItemDetailModal
          visible={detailModalVisible}
          item={selectedItem}
          onClose={() => setDetailModalVisible(false)}
        />
      </View>
    );
  },
);

// Add display name for better debugging
SearchResults.displayName = "SearchResults";

const styles = (
  colours: typeof lightColours,
  isWeb: boolean,
  isNarrowWeb: boolean,
) => {
  const webTextSize = (baseSize: number) => {
    if (!isWeb) return baseSize;
    if (baseSize >= 16) return baseSize + 3;
    if (baseSize >= 13) return baseSize + 2;
    return baseSize + 1.5;
  };

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colours.panelBackground,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      marginVertical: 8,
    },
    toggleContainer: {
      backgroundColor: colours.panelBackground,
      paddingVertical: 12,
      paddingHorizontal: 16,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    filterSectionsRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: isWeb ? 12 : 10,
      alignItems: "flex-start",
    },
    filterSection: {
      flex: 1,
      minWidth: isWeb ? (isNarrowWeb ? 260 : 320) : 260,
    },
    sectionHeaderRow: {
      marginBottom: 8,
    },
    sectionHeaderPill: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 999,
      backgroundColor: colours.background,
      paddingVertical: isWeb ? 5 : 4,
      paddingHorizontal: isWeb ? 12 : 10,
      minHeight: isWeb ? 30 : 28,
      alignSelf: "flex-start",
      justifyContent: "center",
      alignItems: "center",
    },
    sectionHeaderPillText: {
      fontSize: webTextSize(11),
      fontWeight: "600",
      color: colours.idleText,
      letterSpacing: 0.15,
    },
    filterSectionBody: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 12,
      backgroundColor: colours.background,
      padding: isWeb ? 10 : 8,
    },
    pillGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: isWeb ? (isNarrowWeb ? 10 : 12) : 8,
    },
    filterPill: {
      flexDirection: "row",
      alignItems: "center",
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
      borderRadius: 999,
      paddingVertical: isWeb ? 7 : 6,
      paddingHorizontal: isWeb ? 10 : 9,
      minHeight: isWeb ? 36 : 32,
      gap: 8,
    },
    filterPillActive: {
      backgroundColor: colours.primary,
      borderColor: colours.primary,
    },
    filterPillLabel: {
      fontSize: isWeb ? webTextSize(isNarrowWeb ? 12 : 13) : 11,
      color: colours.text,
      fontWeight: "500",
    },
    filterPillLabelActive: {
      color: "#fff",
      fontWeight: "500",
    },
    filterPillCount: {
      minWidth: isWeb ? 26 : 22,
      paddingHorizontal: isWeb ? 7 : 6,
      paddingVertical: 2,
      borderRadius: 999,
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      alignItems: "center",
      justifyContent: "center",
    },
    filterPillCountActive: {
      backgroundColor: "rgba(255,255,255,0.22)",
      borderColor: "rgba(255,255,255,0.4)",
    },
    filterPillCountText: {
      fontSize: isWeb ? webTextSize(isNarrowWeb ? 10 : 11) : 10,
      color: colours.text,
      fontWeight: "600",
    },
    filterPillCountTextActive: {
      color: "#fff",
    },
    limitNoticeContainer: {
      backgroundColor: colours.warningBackground || "rgba(255, 193, 7, 0.1)",
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      borderLeftWidth: 3,
      borderLeftColor: colours.warning,
    },
    limitNoticeText: {
      fontSize: webTextSize(13),
      color: colours.warning,
      fontStyle: "italic",
      textAlign: "center",
    },
    filterInfoContainer: {
      backgroundColor: colours.panelBackground,
      paddingVertical: 6,
      paddingHorizontal: 12,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    filterHighlight: {
      fontWeight: "bold",
      color: colours.text,
    },
    filterNote: {
      fontStyle: "italic",
      fontSize: webTextSize(12),
      marginTop: 2,
      color: colours.text,
    },
    filterInfoText: {
      fontSize: webTextSize(12),
      color: colours.text,
      fontStyle: "italic",
      textAlign: "center",
    },
    saveButtonText: {
      color: "#fff", // White on Persian Teal primary CTA
      fontWeight: "600",
      fontSize: webTextSize(14),
    },
    loadingContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: 16,
    },
    loadingText: {
      color: colours.text,
      marginTop: 8,
      fontSize: webTextSize(16),
    },
    errorContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: 16,
      backgroundColor: colours.panelBackground,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
    },
    errorText: {
      color: colours.text,
      fontSize: webTextSize(16),
      textAlign: "center",
    },
    emptyContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: 16,
    },
    emptyText: {
      color: colours.text,
      fontSize: webTextSize(16),
      textAlign: "center",
    },
    resultsHeader: {
      paddingVertical: 10,
      paddingHorizontal: 16,
      backgroundColor: colours.panelBackground,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      borderTopLeftRadius: 8,
      borderTopRightRadius: 8,
    },
    resultsHeaderContent: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    headerActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    resultsHeaderText: {
      color: colours.text,
      fontWeight: "600",
      fontSize: webTextSize(14),
    },
    button: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      borderColor: colours.border,
      paddingVertical: 8,
      paddingHorizontal: 16,
      borderRadius: 6,
      borderWidth: 1,
    },
    primaryButton: {
      backgroundColor: colours.primary, // Persian Teal — primary CTA
      borderColor: colours.primary,
    },
    secondaryButton: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
    },
    buttonText: {
      color: "#fff", // White on Persian Teal
      fontSize: webTextSize(13),
      fontWeight: "600",
    },
    secondaryButtonText: {
      color: colours.text,
      fontSize: webTextSize(13),
      fontWeight: "600",
    },
    modalInput: {
      width: "100%",
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 6,
      padding: 12,
      fontSize: webTextSize(16),
      color: colours.text,
      backgroundColor: colours.background,
      marginBottom: 16,
      minHeight: 80,
      maxHeight: 120,
    },
    checkboxContainer: {
      width: "100%",
      marginBottom: 16,
    },
    checkboxRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    checkbox: {
      width: 20,
      height: 20,
      borderWidth: 2,
      borderColor: colours.border,
      borderRadius: 4,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: colours.background,
    },
    checkboxChecked: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.text,
    },
    checkboxLabel: {
      fontSize: webTextSize(14),
      color: colours.text,
      flex: 1,
    },
    savingIndicator: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 8,
      gap: 8,
    },
    savingText: {
      fontSize: webTextSize(14),
      color: colours.text,
      fontStyle: "italic",
    },
  });
};

export default SearchResults;
