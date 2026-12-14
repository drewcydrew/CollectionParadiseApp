import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  Platform,
  ToastAndroid,
  Alert,
  Animated,
  Modal,
  TextInput,
  KeyboardAvoidingView,
} from "react-native";
import { RangeSlider } from "./CustomSilder";
//import { fetchWeedingStatistics } from "../api/weeding";
import { fetchStatistics, StatisticsResponse } from "../api/statistics";
import { fetchItemsCount } from "../api/libraryCollectionStats";
import { FindStatusType } from "../api/find";
import CustomPicker from "../components/CustomPicker";
import { WeedType, SavedCultivation } from "../types/types";
//import { WeedingRangeResponse } from "../types/types";
import { Ionicons } from "@expo/vector-icons";
import { TransferFilterInputs } from "./TransferFilterInputs";
import { useSettings } from "../context/EndpointSettings";
import { FilterMode } from "./FilterType";
import { useTheme } from "../context/ThemeContext";
import { lightColours, darkColours } from "../styles/colours";
import { getCollectionsInGroup } from "../utils/collectionGroupings";
import { getLibrariesInGroup } from "../utils/libraryGroupings";
import { useGarden } from "../context/garden/GardenContext";
import LoadCultivationModal from "./LoadCultivationModal";
import Panel from "../components/Panel";
import Button from "../components/Button";
import ButtonGroup from "../components/ButtonGroup";
import Badge from "../components/Badge";
import Chip from "../components/Chip";
import {
  buildAgeDateLabel,
  formatMonthYear,
  formatMonthsDuration,
  monthsAgoToDate,
} from "./ageDateUtils";
import { IconButton } from "../components/Button";

const WEEDING_FILTER_TYPES = [
  { label: "Grubby (High Circulation)", value: "grubby" },
  { label: "Dead (Inactive)", value: "dead" },
  { label: "Age", value: "tooold" },
  { label: "Dead on Arrival", value: "doa" },
];

type TimeDisplayMode = "months" | "years" | "date";

const DATE_MODE_LABELS: Record<string, { prefix: string; anyLabel: string }> = {
  tooold: { prefix: "Age: ", anyLabel: "Age: Any age" },
  dead: { prefix: "Last active: ", anyLabel: "Last active: Any time" },
  doa: {
    prefix: "Never borrowed, created: ",
    anyLabel: "Never borrowed, created: Any time",
  },
};

const FIND_STATUS_TYPES = [
  { label: "Missing Items", value: "missing" },
  { label: "Claimed Returned Items", value: "claimed" },
  { label: "In Transit", value: "intransit" },
  { label: "On Loan", value: "on-loan" },
  { label: "Assumed Lost", value: "lost" },
  { label: "Available", value: "available" },
];

const COUNT_STATUS_VALUES = new Set([
  "missing",
  "claimed",
  "intransit",
  "lost",
  "on-loan",
  "available",
  "holds",
  "avail-soon",
]);

const normalizeCountStatuses = (
  statusValue?: string | string[],
): string | string[] | undefined => {
  if (!statusValue) return undefined;

  const rawValues = Array.isArray(statusValue) ? statusValue : [statusValue];
  const normalized = rawValues
    .map((status) => status.trim().toLowerCase())
    .filter((status) => COUNT_STATUS_VALUES.has(status));

  if (normalized.length === 0) return undefined;

  const uniqueStatuses = [...new Set(normalized)];
  return uniqueStatuses.length === 1 ? uniqueStatuses[0] : uniqueStatuses;
};

const normalizeLocationCodes = (
  codes?: string | string[],
): string[] => {
  const values = Array.isArray(codes) ? codes : codes ? [codes] : [];
  return [...new Set(
    values
      .flatMap((value) => String(value ?? "").split(","))
      .map((code) => code.trim())
      .filter((code) => code && code !== "NONE"),
  )];
};

const FILTER_MODES = [
  { label: "Weeding", value: "weeding" },
  { label: "Transfers", value: "transfer" },
  { label: "Status", value: "find" },
];

interface CultivateFilterProps {
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;

  // Filter mode
  filterMode: FilterMode;
  onFilterModeChange: (mode: FilterMode) => void;

  // Weeding props
  filterType: WeedType;
  onFilterTypeChange: (type: WeedType) => void;
  threshold: string;
  onThresholdChange: (value: string) => void;
  // NEW: Add maximum threshold support
  maxThreshold?: string;
  onMaxThresholdChange?: (value: string) => void;
  inactiveMonths: string;
  onInactiveMonthsChange: (value: string) => void;
  // NEW: Add max inactive months for weeding dead filter - renamed to avoid conflicts
  maxWeedingInactiveMonths?: string;
  onMaxWeedingInactiveMonthsChange?: (value: string) => void;
  yearsOld: string;
  onYearsOldChange: (value: string) => void;
  // NEW: Add max years old for weeding tooold filter
  maxYearsOld?: string;
  onMaxYearsOldChange?: (value: string) => void;
  createdYears: string;
  onCreatedYearsChange: (value: string) => void;
  // NEW: Add max created years for weeding doa filter
  maxWeedingCreatedYears?: string;
  onMaxWeedingCreatedYearsChange?: (value: string) => void;

  // Find props
  statusType: FindStatusType | FindStatusType[];
  onStatusTypeChange: (type: FindStatusType | FindStatusType[]) => void;
  inactiveWeeks: string;
  onInactiveWeeksChange: (value: string) => void;
  // NEW: Add max inactive weeks for find filter
  maxInactiveWeeks?: string;
  onMaxInactiveWeeksChange?: (value: string) => void;

  // Transfer props
  minCharges: string;
  onMinChargesChange: (value: string) => void;
  maxCharges?: string;
  onMaxChargesChange?: (value: string) => void;
  // Transfer-specific max range parameters
  createdMonths?: string;
  onCreatedMonthsChange?: (value: string) => void;
  maxCreatedMonths?: string;
  onMaxCreatedMonthsChange?: (value: string) => void;
  maxInactiveMonths?: string;
  onMaxInactiveMonthsChange?: (value: string) => void;

  // Common props
  libraryCode: string | string[]; // Updated to support arrays
  collectionCode: string | string[]; // Updated to support arrays
  excludedLibraryCodes?: string | string[];
  notAvailableAt?: string | string[];
  neverBorrowedAt?: string | string[];
  // NEW: Add author, title, and subject props
  author?: string;
  title?: string;
  subject?: string; // NEW: Add subject parameter
  bisac?: string; // BISAC category filter
  geography?: string; // Geographic location filter
  dei?: string; // DEI category filter
  itemType?: string; // Item type filter
  // NEW: Add bypass state prop
  isBypassed?: boolean;

  // NEW: Add bypass and clear callbacks
  onBypassChange?: (isBypassed: boolean) => void;
  onClearFilters?: () => void;

  // NEW: Add library/collection bypass state prop
  isLibraryCollectionBypassed?: boolean;

  // When false, persisted filter defaults are still hydrating.
  isPreferencesReady?: boolean;

  // NEW: Add scroll control props
  onScrollDisable?: () => void;
  onScrollEnable?: () => void;

  // Transfer status filter (controlled by CultivateScreen)
  transferStatusFilterEnabled?: boolean;
  onTransferStatusFilterEnabledChange?: (enabled: boolean) => void;
  // Independent status type for Transfer mode
  transferStatusType?: FindStatusType | FindStatusType[];
  onTransferStatusTypeChange?: (
    type: FindStatusType | FindStatusType[],
  ) => void;
  /** Statuses from the Library & Collection panel; part of the scope, like library. */
  panelStatuses?: FindStatusType[];
  /** The panel's Status filter is shown, so it replaces the Transfers one. */
  isPanelStatusShown?: boolean;

  // Save / Load cultivation
  onSaveCultivation?: (name: string) => Promise<void>;
  cultivationSummary?: string;
  onLoadCultivation?: (cultivation: SavedCultivation) => void;
}

const NO_STATUSES: FindStatusType[] = [];

const CultivateFilter: React.FC<CultivateFilterProps> = ({
  expanded: externalExpanded,
  onExpandedChange,
  filterMode,
  onFilterModeChange,
  // Weeding props
  filterType,
  onFilterTypeChange,
  threshold,
  onThresholdChange,
  // NEW: Maximum threshold props
  maxThreshold,
  onMaxThresholdChange,
  inactiveMonths,
  onInactiveMonthsChange,
  // NEW: Max inactive months for weeding dead filter - renamed parameters
  maxWeedingInactiveMonths,
  onMaxWeedingInactiveMonthsChange,
  yearsOld,
  onYearsOldChange,
  // NEW: Max years old for weeding tooold filter
  maxYearsOld,
  onMaxYearsOldChange,
  createdYears,
  onCreatedYearsChange,
  // NEW: Max created years for weeding doa filter
  maxWeedingCreatedYears,
  onMaxWeedingCreatedYearsChange,
  // Find props
  statusType,
  onStatusTypeChange,
  inactiveWeeks,
  onInactiveWeeksChange,
  // NEW: Max inactive weeks for find filter
  maxInactiveWeeks,
  onMaxInactiveWeeksChange,
  // Transfer props
  minCharges,
  onMinChargesChange,
  maxCharges,
  onMaxChargesChange,
  // Transfer-specific maximum range props
  createdMonths,
  onCreatedMonthsChange,
  maxCreatedMonths,
  onMaxCreatedMonthsChange,
  maxInactiveMonths,
  onMaxInactiveMonthsChange,
  // Common props
  libraryCode,
  collectionCode,
  excludedLibraryCodes,
  notAvailableAt,
  neverBorrowedAt,
  // NEW: Add author, title, and subject parameters
  author,
  title,
  subject, // NEW: Add subject parameter
  bisac, // BISAC category filter
  geography, // Geographic location filter
  dei, // DEI category filter
  itemType,
  // NEW: Add bypass state
  isBypassed = false,
  // NEW: Add bypass and clear handlers
  onBypassChange,
  onClearFilters,
  // NEW: Add library/collection bypass state
  isLibraryCollectionBypassed = false,
  isPreferencesReady = true,
  // NEW: Add scroll control parameters
  onScrollDisable,
  onScrollEnable,
  // Transfer status filter
  transferStatusFilterEnabled,
  onTransferStatusFilterEnabledChange,
  // Transfer-specific status type (independent from Find)
  transferStatusType = [],
  onTransferStatusTypeChange,
  // Save / Load cultivation
  onSaveCultivation,
  cultivationSummary,
  onLoadCultivation,
  panelStatuses = NO_STATUSES,
  isPanelStatusShown = false,
}) => {
  // States
  const [internalIsExpanded, setInternalIsExpanded] = useState(false);
  const isExpanded = externalExpanded ?? internalIsExpanded;
  const [weedingStats, setWeedingStats] = useState<StatisticsResponse | null>(
    null,
  );
  const [weedingLoading, setWeedingLoading] = useState<boolean>(false);
  const [weedingDistributionData, setWeedingDistributionData] = useState<
    [number, number][]
  >([]);
  const [findStatistics, setFindStatistics] =
    useState<StatisticsResponse | null>(null);
  const [findLoading, setFindLoading] = useState(false);
  const [ageDistribution, setAgeDistribution] = useState<[number, number][]>(
    [],
  );

  // NEW: Add count states
  const [itemCount, setItemCount] = useState<number | null>(null);
  const [countLoading, setCountLoading] = useState<boolean>(false);
  const [countError, setCountError] = useState<string | null>(null);

  // NEW: Add local bypass state for filter values - MOVED UP
  const [isFiltersBypassed, setIsFiltersBypassed] = useState(false);

  // Save / Load cultivation state
  const [saveModalVisible, setSaveModalVisible] = useState(false);
  const [cultivationName, setCultivationName] = useState("");
  const [cultivationNameSelection, setCultivationNameSelection] = useState<
    { start: number; end: number } | undefined
  >(undefined);
  const [isSaving, setIsSaving] = useState(false);
  const [loadModalVisible, setLoadModalVisible] = useState(false);

  // Display-mode states for time-based sliders (display only; state stays in months)
  const [displayModeDeadInactive, setDisplayModeDeadInactive] =
    useState<TimeDisplayMode>("months");
  const [displayModeTooOld, setDisplayModeTooOld] =
    useState<TimeDisplayMode>("months");
  const [displayModeDoa, setDisplayModeDoa] =
    useState<TimeDisplayMode>("months");
  const [useYearsFindInactive, setUseYearsFindInactive] = useState(false);

  const { cultivations: savedCultivations } = useGarden();
  const visibleCultivations = savedCultivations.filter((c) => !c.deleted);

  // Get settings context for serverless URL
  const { serverlessUrl } = useSettings();

  // Animation ref
  const animatedHeight = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(animatedHeight, {
      toValue: isExpanded ? 1 : 0,
      duration: 300,
      useNativeDriver: false,
    }).start();
  }, [animatedHeight, isExpanded]);

  const handleExpandedChange = (expanded: boolean) => {
    onExpandedChange?.(expanded);
    if (externalExpanded === undefined) {
      setInternalIsExpanded(expanded);
    }
  };

  // Helper function to process library codes into a comma-separated string for API calls
  const getProcessedLibraryCode = (
    libraryCode: string | string[],
  ): string | undefined => {
    if (!libraryCode) return undefined;

    let librariesToProcess: string[] = [];

    // Handle both string and array inputs
    if (Array.isArray(libraryCode)) {
      librariesToProcess = libraryCode.filter(
        (code) => code !== "ALL_LIBRARIES" && code !== "",
      );
    } else {
      if (libraryCode !== "ALL_LIBRARIES" && libraryCode !== "") {
        librariesToProcess = [libraryCode];
      }
    }

    if (librariesToProcess.length === 0) return undefined;

    // Expand GROUP_* virtual values into their member library codes
    const expanded: string[] = [];
    librariesToProcess.forEach((code) => {
      if (code.startsWith("GROUP_")) {
        const groupName = code.replace("GROUP_", "").replace(/_/g, " ");
        expanded.push(...getLibrariesInGroup(groupName));
      } else {
        expanded.push(code);
      }
    });

    return expanded.length > 0 ? expanded.join(",") : undefined;
  };

  // Helper function to process collection codes into a comma-separated string for API calls
  const getProcessedCollectionCode = (
    collectionCode: string | string[],
  ): string | undefined => {
    if (!collectionCode) return undefined;

    let collectionsToProcess: string[] = [];

    // Handle both string and array inputs
    if (Array.isArray(collectionCode)) {
      collectionsToProcess = collectionCode.filter(
        (code) => code !== "ALL" && code !== "",
      );
    } else {
      if (collectionCode !== "ALL" && collectionCode !== "") {
        collectionsToProcess = [collectionCode];
      }
    }

    if (collectionsToProcess.length === 0) return undefined;

    // Process collection groups and individual collections
    const allCollections: string[] = [];

    collectionsToProcess.forEach((code) => {
      if (code.startsWith("GROUP_")) {
        // Extract group name and get individual collections
        const groupName = code.replace("GROUP_", "").replace(/_/g, " ");
        const collectionsInGroup = getCollectionsInGroup(groupName);
        allCollections.push(...collectionsInGroup);
      } else {
        allCollections.push(code);
      }
    });

    return allCollections.length > 0 ? allCollections.join(",") : undefined;
  };

  // Helper: group a [month, count][] distribution into [year, count][] by summing each
  // group of 12 consecutive months. Used for the years-mode slider display.
  const groupDistributionByYear = (
    data: [number, number][],
  ): [number, number][] => {
    const yearMap = new Map<number, number>();
    for (const [month, count] of data) {
      const year = Math.floor(month / 12);
      yearMap.set(year, (yearMap.get(year) || 0) + count);
    }
    return Array.from(yearMap.entries()).sort(([a], [b]) => a - b);
  };

  // Fetch weeding statistics effect - modified to handle both library and collection arrays properly
  useEffect(() => {
    // Ignore a slower, older request that finishes after a newer one
    let isCurrent = true;
    const fetchWeedingStats = async () => {
      if (!isPreferencesReady || filterMode !== "weeding" || !serverlessUrl) {
        setWeedingStats(null);
        setWeedingDistributionData([]);
        setWeedingLoading(false);
        return;
      }

      try {
        setWeedingLoading(true);

        // Use empty values if library/collection is bypassed
        const effectiveLibraryCode = isLibraryCollectionBypassed
          ? ""
          : libraryCode;
        const effectiveCollectionCode = isLibraryCollectionBypassed
          ? ""
          : collectionCode;

        // Process both library and collection codes properly
        const processedLibraryCode =
          getProcessedLibraryCode(effectiveLibraryCode);
        const processedCollectionCode = getProcessedCollectionCode(
          effectiveCollectionCode,
        );

        // NOW USES serverlessUrl from context
        const excludedLibraryValues = normalizeLocationCodes([
          ...normalizeLocationCodes(excludedLibraryCodes),
          ...normalizeLocationCodes(notAvailableAt),
        ]);
        const excludedPreviousLibraryValues =
          normalizeLocationCodes(neverBorrowedAt);

        const stats = await fetchStatistics(serverlessUrl, {
          libraryCode: processedLibraryCode,
          collectionCode: processedCollectionCode,
          // Use author, title, and subject parameters (will be empty if bypassed)
          author: author?.trim() || undefined,
          title: title?.trim() || undefined,
          subject: subject?.trim() || undefined, // NEW: Add subject parameter
          bisac: bisac?.trim() || undefined, // BISAC filter
          geography: geography?.trim() || undefined, // Geography filter
          dei: dei?.trim() || undefined, // DEI filter
          itemType: itemType?.trim() || undefined,
          ...(panelStatuses.length > 0 && { status: panelStatuses }),
          ...(excludedLibraryValues.length > 0 && {
            excludedLibraries: [...new Set(excludedLibraryValues)],
          }),
          ...(excludedPreviousLibraryValues.length > 0 && {
            excludedPreviousLibraries: excludedPreviousLibraryValues,
          }),
        });

        if (!isCurrent) return;
        setWeedingStats(stats);

        // Update distributionData based on filterType with new 2D array structure
        switch (filterType) {
          case "dead":
            setWeedingDistributionData(stats.inactivity_distribution || []);
            break;
          case "tooold":
            setWeedingDistributionData(stats.age_months_distribution || []);
            break;
          case "doa":
            setWeedingDistributionData(stats.doa_months_distribution || []);
            break;
          case "grubby":
            setWeedingDistributionData(stats.charges_distribution || []);
            break;
          default:
            setWeedingDistributionData([]);
        }
      } catch (error) {
        if (!isCurrent) return;
        setWeedingStats(null);
        setWeedingDistributionData([]);
      } finally {
        if (isCurrent) setWeedingLoading(false);
      }
    };

    fetchWeedingStats();
    return () => {
      isCurrent = false;
    };
  }, [
    isPreferencesReady,
    libraryCode,
    collectionCode,
    filterType,
    filterMode,
    panelStatuses,
    author,
    title,
    subject, // NEW: Add subject to dependencies
    excludedLibraryCodes,
    notAvailableAt,
    neverBorrowedAt,
    bisac, // BISAC filter dependency
    geography, // Geography filter dependency
    dei, // DEI filter dependency
    itemType,
    isBypassed,
    // NEW: Add library/collection bypass state to dependencies
    isLibraryCollectionBypassed,
    serverlessUrl, // Add serverlessUrl to dependencies
  ]);

  // Fetch find statistics effect - modified to handle both library and collection arrays properly
  useEffect(() => {
    // Ignore a slower, older request that finishes after a newer one
    let isCurrent = true;
    const fetchFindStats = async () => {
      if (
        !isPreferencesReady ||
        filterMode !== "find" ||
        !statusType ||
        !serverlessUrl
      ) {
        setFindStatistics(null);
        setAgeDistribution([]);
        setFindLoading(false);
        return;
      }

      try {
        setFindLoading(true);

        // Use empty values if library/collection is bypassed
        const effectiveLibraryCode = isLibraryCollectionBypassed
          ? ""
          : libraryCode;
        const effectiveCollectionCode = isLibraryCollectionBypassed
          ? ""
          : collectionCode;

        // Process both library and collection codes properly
        const processedLibraryCode =
          getProcessedLibraryCode(effectiveLibraryCode);
        const processedCollectionCode = getProcessedCollectionCode(
          effectiveCollectionCode,
        );

        // FIXED: Only process status when filters are NOT bypassed
        let apiStatusTypes: string | string[] | undefined;

        if (!isFiltersBypassed) {
          // Map the find status types to the correct API values only when not bypassed
          if (Array.isArray(statusType)) {
            apiStatusTypes = statusType.map((status) => {
              switch (status) {
                case "missing":
                  return "missing";
                case "claimed":
                  return "claimed";
                case "intransit":
                  return "intransit";
                default:
                  return status;
              }
            });
          } else {
            switch (statusType) {
              case "missing":
                apiStatusTypes = "missing";
                break;
              case "claimed":
                apiStatusTypes = "claimed";
                break;
              case "intransit":
                apiStatusTypes = "intransit";
                break;
              default:
                apiStatusTypes = statusType;
            }
          }
        }
        // If filters are bypassed, apiStatusTypes remains undefined

        // NOW USES serverlessUrl from context
        const excludedLibraryValues = normalizeLocationCodes([
          ...normalizeLocationCodes(excludedLibraryCodes),
          ...normalizeLocationCodes(notAvailableAt),
        ]);
        const excludedPreviousLibraryValues =
          normalizeLocationCodes(neverBorrowedAt);

        const response = await fetchStatistics(serverlessUrl, {
          libraryCode: processedLibraryCode,
          collectionCode: processedCollectionCode,
          // FIXED: Only add status parameter when filters are not bypassed
          ...(apiStatusTypes && { status: apiStatusTypes }),
          // Add author, title, and subject parameters
          author: author?.trim() || undefined,
          title: title?.trim() || undefined,
          subject: subject?.trim() || undefined, // NEW: Add subject parameter
          bisac: bisac?.trim() || undefined, // BISAC filter
          geography: geography?.trim() || undefined, // Geography filter
          dei: dei?.trim() || undefined, // DEI filter
          itemType: itemType?.trim() || undefined,
          ...(excludedLibraryValues.length > 0 && {
            excludedLibraries: [...new Set(excludedLibraryValues)],
          }),
          ...(excludedPreviousLibraryValues.length > 0 && {
            excludedPreviousLibraries: excludedPreviousLibraryValues,
          }),
        });

        if (!isCurrent) return;
        setFindStatistics(response);
        // Use the inactivity_distribution directly from the StatisticsResponse
        setAgeDistribution(response.inactivity_distribution || []);
      } catch (error) {
        if (!isCurrent) return;
        setAgeDistribution([]);
        setFindStatistics(null);
      } finally {
        if (isCurrent) setFindLoading(false);
      }
    };

    fetchFindStats();
    return () => {
      isCurrent = false;
    };
  }, [
    isPreferencesReady,
    statusType,
    filterMode,
    libraryCode,
    collectionCode,
    author,
    title,
    subject, // NEW: Add subject to dependencies
    excludedLibraryCodes,
    notAvailableAt,
    neverBorrowedAt,
    bisac, // BISAC filter dependency
    geography, // Geography filter dependency
    dei, // DEI filter dependency
    itemType,
    isBypassed,
    // NEW: Add library/collection bypass state to dependencies
    isLibraryCollectionBypassed,
    // FIXED: Add isFiltersBypassed to dependencies so it re-runs when bypass state changes
    isFiltersBypassed,
    serverlessUrl, // Add serverlessUrl to dependencies
  ]);

  // NEW: Clear function - resets all filter values to defaults
  const handleClear = () => {
    // Reset all filter values based on mode
    if (filterMode === "weeding") {
      onThresholdChange("0");
      if (onMaxThresholdChange) onMaxThresholdChange("");
      onInactiveMonthsChange("0");
      if (onMaxWeedingInactiveMonthsChange)
        onMaxWeedingInactiveMonthsChange("");
      onYearsOldChange("0");
      if (onMaxYearsOldChange) onMaxYearsOldChange("");
      onCreatedYearsChange("0");
      if (onMaxWeedingCreatedYearsChange) onMaxWeedingCreatedYearsChange("");
    } else if (filterMode === "find") {
      onInactiveWeeksChange("0");
      if (onMaxInactiveWeeksChange) onMaxInactiveWeeksChange("");
    } else if (filterMode === "transfer") {
      onMinChargesChange("0");
      if (onMaxChargesChange) onMaxChargesChange("");
      onInactiveMonthsChange("0");
      if (onMaxInactiveMonthsChange) onMaxInactiveMonthsChange("");
      if (onCreatedMonthsChange) onCreatedMonthsChange("0");
      if (onMaxCreatedMonthsChange) onMaxCreatedMonthsChange("");
      onTransferStatusFilterEnabledChange?.(false);
      onTransferStatusTypeChange?.([]);
    }

    // Reset bypass state
    setIsFiltersBypassed(false);

    // Notify parent of clear action
    if (onClearFilters) {
      onClearFilters();
    }
  };

  // NEW: Bypass function - toggles bypass state without changing values
  const handleBypass = () => {
    const newBypassState = !isFiltersBypassed;
    setIsFiltersBypassed(newBypassState);

    // Notify parent of bypass state change
    if (onBypassChange) {
      onBypassChange(newBypassState);
    }
  };

  // NEW: Check if filters have non-default values
  const hasFilterValues = () => {
    if (filterMode === "weeding") {
      return (
        threshold !== "0" ||
        (maxThreshold && maxThreshold !== "") ||
        inactiveMonths !== "0" ||
        (maxWeedingInactiveMonths && maxWeedingInactiveMonths !== "") ||
        yearsOld !== "0" ||
        (maxYearsOld && maxYearsOld !== "") ||
        createdYears !== "0" ||
        (maxWeedingCreatedYears && maxWeedingCreatedYears !== "")
      );
    } else if (filterMode === "find") {
      return (
        inactiveWeeks !== "0" ||
        (maxInactiveWeeks && maxInactiveWeeks !== "") ||
        (statusType !== undefined &&
          statusType !== null &&
          !(Array.isArray(statusType) && statusType.length === 0))
      );
    } else if (filterMode === "transfer") {
      return (
        minCharges !== "0" ||
        (maxCharges && maxCharges !== "") ||
        inactiveMonths !== "0" ||
        (maxInactiveMonths && maxInactiveMonths !== "") ||
        (createdMonths && createdMonths !== "0") ||
        (maxCreatedMonths && maxCreatedMonths !== "") ||
        (transferStatusFilterEnabled && !isPanelStatusShown)
      );
    }
    return false;
  };

  // Modified count effect to respect both filter and library/collection bypass states - updated for arrays
  useEffect(() => {
    // Ignore a slower, older request that finishes after a newer one
    let isCurrent = true;
    const fetchCount = async () => {
      try {
        setCountLoading(true);
        setCountError(null);

        // Use empty values if library/collection is bypassed
        const effectiveLibraryCode = isLibraryCollectionBypassed
          ? ""
          : libraryCode;
        const effectiveCollectionCode = isLibraryCollectionBypassed
          ? ""
          : collectionCode;

        if (!effectiveLibraryCode && !isLibraryCollectionBypassed) {
          setItemCount(null);
          return;
        }

        // Process both library and collection codes properly
        const processedLibraryCode =
          getProcessedLibraryCode(effectiveLibraryCode);
        const processedCollectionCode = getProcessedCollectionCode(
          effectiveCollectionCode,
        );

        // Build bisacCodes array from the bisac comma-string prop
        const bisacCodes = bisac
          ? bisac
              .split(",")
              .map((c) => c.trim())
              .filter((c) => c !== "" && c !== "ALL_BISAC")
          : [];

        // Build geographyCodes array from the geography comma-string prop
        const geographyCodes = geography
          ? geography
              .split(",")
              .map((c) => c.trim())
              .filter((c) => c !== "" && c !== "ALL_GEO")
          : [];

        // Build deiCodes array from the dei comma-string prop
        const deiCodes = dei
          ? dei
              .split(",")
              .map((c) => c.trim())
              .filter((c) => c !== "" && c !== "ALL_DEI")
          : [];

        const itemTypeCodes = itemType
          ? itemType
              .split(",")
              .map((c) => c.trim())
              .filter((c) => c !== "" && c !== "ALL_ITEM_TYPES")
          : [];

        const excludedLibraryValues = normalizeLocationCodes([
          ...normalizeLocationCodes(excludedLibraryCodes),
          ...normalizeLocationCodes(notAvailableAt),
        ]);
        const excludedPreviousLibraryValues =
          normalizeLocationCodes(neverBorrowedAt);

        // Add filter-specific parameters only if not bypassed
        if (!isFiltersBypassed) {
          // Build shared base params for all modes
          const countParams: any = {
            ...(processedLibraryCode && { libraryCode: processedLibraryCode }),
            ...(processedCollectionCode && {
              collectionCode: processedCollectionCode,
            }),
            ...(author && author.trim() && { author: author.trim() }),
            ...(title && title.trim() && { title: title.trim() }),
            ...(subject && subject.trim() && { subject: subject.trim() }),
            ...(bisacCodes.length > 0 && { bisacCodes }),
            ...(geographyCodes.length > 0 && { geographyCodes }),
            ...(deiCodes.length > 0 && { deiCodes }),
            ...(itemTypeCodes.length > 0 && { itemTypeCodes }),
            ...(excludedLibraryValues.length > 0 && {
              excludedLibraries: [...new Set(excludedLibraryValues)],
            }),
            ...(excludedPreviousLibraryValues.length > 0 && {
              excludedPreviousLibraries: excludedPreviousLibraryValues,
            }),
          };

          if (filterMode === "transfer") {
            // Transfer mode: no filterType — uses else-branch in fetchItemsCount
            const normalizedStatuses =
              isPanelStatusShown || transferStatusFilterEnabled
                ? normalizeCountStatuses(transferStatusType as string | string[])
                : undefined;
            if (normalizedStatuses) {
              countParams.statusType = normalizedStatuses;
            }
            if (minCharges && parseInt(minCharges) > 0)
              countParams.minCharges = parseInt(minCharges);
            if (maxCharges && parseInt(maxCharges) > 0)
              countParams.maxCharges = parseInt(maxCharges);
            if (inactiveMonths && parseInt(inactiveMonths) > 0)
              countParams.inactiveMonths = parseInt(inactiveMonths);
            if (maxInactiveMonths && parseInt(maxInactiveMonths) > 0)
              countParams.maxInactiveMonths = parseInt(maxInactiveMonths);
            if (createdMonths && parseInt(createdMonths) > 0)
              countParams.createdMonths = parseInt(createdMonths);
            if (maxCreatedMonths && parseInt(maxCreatedMonths) > 0)
              countParams.maxCreatedMonths = parseInt(maxCreatedMonths);
          } else if (filterMode === "weeding") {
            countParams.filterType = filterType;
            if (panelStatuses.length > 0)
              countParams.statusType = panelStatuses;
            switch (filterType) {
              case "grubby":
                if (threshold) countParams.threshold = parseInt(threshold);
                if (maxThreshold)
                  countParams.maxThreshold = parseInt(maxThreshold);
                break;
              case "dead":
                if (inactiveMonths)
                  countParams.inactiveMonths = parseInt(inactiveMonths);
                if (maxWeedingInactiveMonths)
                  countParams.maxWeedingInactiveMonths = parseInt(
                    maxWeedingInactiveMonths,
                  );
                break;
              case "tooold":
                if (yearsOld) countParams.yearsOld = parseInt(yearsOld);
                if (maxYearsOld)
                  countParams.maxYearsOld = parseInt(maxYearsOld);
                break;
              case "doa":
                countParams.doa = true;
                if (createdYears)
                  countParams.createdMonths = parseInt(createdYears);
                if (maxWeedingCreatedYears)
                  countParams.maxCreatedMonths = parseInt(
                    maxWeedingCreatedYears,
                  );
                break;
            }
          } else if (filterMode === "find") {
            const normalizedStatuses = normalizeCountStatuses(
              statusType as string | string[],
            );
            countParams.statusType = normalizedStatuses ?? "missing";
            if (inactiveWeeks)
              countParams.inactiveWeeks = parseInt(inactiveWeeks);
            if (maxInactiveWeeks)
              countParams.maxInactiveWeeks = parseInt(maxInactiveWeeks);
          }

          const countResponse = await fetchItemsCount(
            serverlessUrl,
            countParams,
          );
          if (isCurrent) setItemCount(countResponse.total);
        } else {
          // When bypassed, just get basic count without filters
          const basicParams = {
            ...(processedLibraryCode && { libraryCode: processedLibraryCode }),
            ...(processedCollectionCode && {
              collectionCode: processedCollectionCode,
            }),
            ...(author && author.trim() && { author: author.trim() }),
            ...(title && title.trim() && { title: title.trim() }),
            ...(bisacCodes.length > 0 && { bisacCodes }),
            ...(geographyCodes.length > 0 && { geographyCodes }),
            ...(deiCodes.length > 0 && { deiCodes }),
            ...(itemTypeCodes.length > 0 && { itemTypeCodes }),
            ...(panelStatuses.length > 0 && { statusType: panelStatuses }),
            ...(excludedLibraryValues.length > 0 && {
              excludedLibraries: [...new Set(excludedLibraryValues)],
            }),
            ...(excludedPreviousLibraryValues.length > 0 && {
              excludedPreviousLibraries: excludedPreviousLibraryValues,
            }),
          };

          const countResponse = await fetchItemsCount(
            serverlessUrl,
            basicParams,
          );
          if (isCurrent) setItemCount(countResponse.total);
        }
      } catch (error) {
        if (!isCurrent) return;
        setCountError(error instanceof Error ? error.message : String(error));
        setItemCount(null);
      } finally {
        if (isCurrent) setCountLoading(false);
      }
    };

    fetchCount();
    return () => {
      isCurrent = false;
    };
  }, [
    libraryCode,
    collectionCode,
    filterMode,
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
    maxInactiveMonths,
    createdMonths,
    maxCreatedMonths,
    author,
    title,
    subject,
    excludedLibraryCodes,
    notAvailableAt,
    neverBorrowedAt,
    bisac, // BISAC filter dependency
    geography, // Geography filter dependency
    dei, // DEI filter dependency
    itemType,
    isBypassed,
    isFiltersBypassed,
    panelStatuses,
    isPanelStatusShown,
    transferStatusType,
    transferStatusFilterEnabled,
    isLibraryCollectionBypassed,
    serverlessUrl,
  ]);

  // NEW: Show bypass notice when active
  const renderBypassNotice = () => {
    if (!isFiltersBypassed) return null;

    return (
      <View style={themedStyles.bypassNotice}>
        <Ionicons name="eye-off" size={16} color={colours.warning} />
        <Text style={themedStyles.bypassNoticeText}>
          Filter settings bypassed - showing all items
        </Text>
      </View>
    );
  };

  // Render the weeding filter section
  const renderWeedingFilter = () => {
    if (!filterType) return null;

    let label = "";
    let value = "";
    let setValue = (text: string) => {};
    let maxValue = "";
    let setMaxValue = (text: string) => {};
    let min = 0;
    let max = 100;
    let unit = "";
    let showMaxSlider = false;
    let displayDistData: [number, number][] = weedingDistributionData;

    // Which display mode applies for the currently active filter type
    const displayMode: TimeDisplayMode =
      filterType === "dead"
        ? displayModeDeadInactive
        : filterType === "tooold"
          ? displayModeTooOld
          : filterType === "doa"
            ? displayModeDoa
            : "months";
    const setDisplayMode: (m: TimeDisplayMode) => void =
      filterType === "dead"
        ? setDisplayModeDeadInactive
        : filterType === "tooold"
          ? setDisplayModeTooOld
          : filterType === "doa"
            ? setDisplayModeDoa
            : () => {};

    switch (filterType) {
      case "grubby":
        label = (() => {
          const minBorrows = parseInt(threshold) || 0;
          const maxBorrows = maxThreshold ? parseInt(maxThreshold) : 0;
          const hasMin = minBorrows > 0;
          const hasMax = maxBorrows > 0 && maxBorrows !== minBorrows;

          if (!hasMin && !hasMax) {
            return "Borrowed: Any amount";
          } else if (hasMin && hasMax) {
            return `Borrowed: Between ${minBorrows} and ${maxBorrows} times`;
          } else if (hasMin) {
            return `Borrowed: More than ${minBorrows} times`;
          } else {
            return `Borrowed: Less than ${maxBorrows} times`;
          }
        })();
        value = threshold;
        setValue = onThresholdChange;
        maxValue = maxThreshold || "";
        setMaxValue = onMaxThresholdChange || (() => {});
        // Apply the same logic as TransferFilterInputs
        max = (() => {
          const statsMax = weedingStats?.max_charges || 100;
          const currentMaxValue = maxThreshold ? parseInt(maxThreshold) : 0;
          return Math.max(statsMax, currentMaxValue);
        })();
        unit = "times";
        showMaxSlider = true;
        break;
      case "dead":
        label = (() => {
          const minMonths = parseInt(inactiveMonths) || 0;
          const maxMonths = maxWeedingInactiveMonths
            ? parseInt(maxWeedingInactiveMonths)
            : 0;
          const hasMin = minMonths > 0;
          const hasMax = maxMonths > 0 && maxMonths !== minMonths;

          if (!hasMin && !hasMax) {
            return "Last active: Any time";
          } else if (hasMin && hasMax) {
            return `Last active: Between ${minMonths} and ${maxMonths} months ago`;
          } else if (hasMin) {
            return `Last active: More than ${minMonths} months ago`;
          } else {
            return `Last active: Less than ${maxMonths} months ago`;
          }
        })();
        value = inactiveMonths;
        setValue = onInactiveMonthsChange;
        maxValue = maxWeedingInactiveMonths || "";
        setMaxValue = onMaxWeedingInactiveMonthsChange || (() => {});
        // Apply the same logic as TransferFilterInputs
        max = (() => {
          const statsMax = weedingStats?.max_inactive_months || 100;
          const currentMaxValue = maxWeedingInactiveMonths
            ? parseInt(maxWeedingInactiveMonths)
            : 0;
          return Math.max(statsMax, currentMaxValue);
        })();
        unit = "months ago";
        showMaxSlider = true;
        break;
      case "tooold":
        label = (() => {
          const minMonths = parseInt(yearsOld) || 0;
          const maxMonths = maxYearsOld ? parseInt(maxYearsOld) : 0;
          const hasMin = minMonths > 0;
          const hasMax = maxMonths > 0 && maxMonths !== minMonths;

          if (!hasMin && !hasMax) {
            return "Age: Any age";
          } else if (hasMin && hasMax) {
            return `Age: Between ${minMonths} and ${maxMonths} months old`;
          } else if (hasMin) {
            return `Age: More than ${minMonths} months old`;
          } else {
            return `Age: Less than ${maxMonths} months old`;
          }
        })();
        value = yearsOld;
        setValue = onYearsOldChange;
        maxValue = maxYearsOld || "";
        setMaxValue = onMaxYearsOldChange || (() => {});
        max = (() => {
          if (weedingDistributionData.length > 0) {
            const maxFromData = Math.max(
              ...weedingDistributionData.map(([months]) => months),
            );
            const currentMaxValue = maxYearsOld ? parseInt(maxYearsOld) : 0;
            const calculatedMax = Math.max(maxFromData, currentMaxValue);
            return Math.min(calculatedMax < 12 ? 24 : calculatedMax, 360);
          }
          const statsMax = weedingStats?.max_age_months
            ? weedingStats.max_age_months
            : 240;
          const currentMaxValue = maxYearsOld ? parseInt(maxYearsOld) : 0;
          return Math.min(Math.max(statsMax, currentMaxValue, 12), 360);
        })();
        unit = "months old";
        showMaxSlider = true;
        break;
      case "doa":
        label = (() => {
          // Use createdYears directly for DOA filter display (now in year format)
          const minMonths = parseInt(createdYears) || 0;
          const maxMonths = maxWeedingCreatedYears
            ? parseInt(maxWeedingCreatedYears)
            : 0;
          const hasMin = minMonths > 0;
          const hasMax = maxMonths > 0 && maxMonths !== minMonths;

          if (!hasMin && !hasMax) {
            return "Never borrowed, created: Any time";
          } else if (hasMin && hasMax) {
            return `Never borrowed, created: Between ${minMonths} and ${maxMonths} months ago`;
          } else if (hasMin) {
            return `Never borrowed, created: More than ${minMonths} months ago`;
          } else {
            return `Never borrowed, created: Less than ${maxMonths} months ago`;
          }
        })();
        value = createdYears;
        setValue = onCreatedYearsChange;
        maxValue = maxWeedingCreatedYears || "";
        setMaxValue = onMaxWeedingCreatedYearsChange || (() => {});
        // Use DOA distribution data for months range
        max = (() => {
          // Use DOA distribution data to get the max months value
          if (weedingDistributionData.length > 0) {
            const maxFromData = Math.max(
              ...weedingDistributionData.map(([months]) => months),
            );
            const currentMaxValue = maxWeedingCreatedYears
              ? parseInt(maxWeedingCreatedYears)
              : 0;
            const calculatedMax = Math.max(maxFromData, currentMaxValue);
            return Math.min(calculatedMax < 12 ? 24 : calculatedMax, 360);
          }
          // Fallback to reasonable default range if no data
          const statsMax = weedingStats?.max_age_months
            ? weedingStats.max_age_months
            : 240;
          const currentMaxValue = maxWeedingCreatedYears
            ? parseInt(maxWeedingCreatedYears)
            : 0;
          return Math.min(Math.max(statsMax, currentMaxValue, 12), 360);
        })();
        unit = "months ago";
        showMaxSlider = true;
        break;
    }

    // Apply years-mode display transformation for time-based weeding sliders.
    // All parent state and API calls remain in months — this is purely a display conversion.
    if (filterType !== "grubby" && displayMode === "years") {
      const rawMax = max;
      max = Math.max(Math.floor(rawMax / 12), 1);
      displayDistData = groupDistributionByYear(weedingDistributionData);

      const yearsMin = Math.floor(Number(value) / 12);
      const yearsMax = maxValue ? Math.floor(Number(maxValue) / 12) : 0;
      const hasMin = yearsMin > 0;
      const hasMax = yearsMax > 0 && yearsMax !== yearsMin;

      // Rebuild label with years wording
      if (filterType === "dead") {
        label =
          !hasMin && !hasMax
            ? "Last active: Any time"
            : hasMin && hasMax
              ? `Last active: Between ${yearsMin} and ${yearsMax} years ago`
              : hasMin
                ? `Last active: More than ${yearsMin} years ago`
                : `Last active: Less than ${yearsMax} years ago`;
      } else if (filterType === "tooold") {
        label =
          !hasMin && !hasMax
            ? "Age: Any age"
            : hasMin && hasMax
              ? `Age: Between ${yearsMin} and ${yearsMax} years old`
              : hasMin
                ? `Age: More than ${yearsMin} years old`
                : `Age: Less than ${yearsMax} years old`;
      } else if (filterType === "doa") {
        label =
          !hasMin && !hasMax
            ? "Never borrowed, created: Any time"
            : hasMin && hasMax
              ? `Never borrowed, created: Between ${yearsMin} and ${yearsMax} years ago`
              : hasMin
                ? `Never borrowed, created: More than ${yearsMin} years ago`
                : `Never borrowed, created: Less than ${yearsMax} years ago`;
      }

      // Wrap callbacks to convert years → months before updating parent state
      const origSetValue = setValue;
      setValue = (yrs: string) =>
        origSetValue(String(Math.max(0, Math.round(Number(yrs) * 12))));
      const origSetMaxValue = setMaxValue;
      setMaxValue = (yrs: string) =>
        origSetMaxValue(
          yrs ? String(Math.max(0, Math.round(Number(yrs) * 12))) : "",
        );

      // Convert stored months to years for the slider display
      value = String(yearsMin);
      maxValue = maxValue ? String(yearsMax) : "";

      // Update unit label
      if (unit === "months ago") unit = "years ago";
      else if (unit === "months old") unit = "years old";
    }

    // Date mode keeps the months slider and only changes how values are shown.
    let formatValue: ((months: number) => string) | undefined;
    const dateLabel = DATE_MODE_LABELS[filterType];
    if (displayMode === "date" && dateLabel) {
      const now = new Date();
      label = buildAgeDateLabel(
        dateLabel.prefix,
        dateLabel.anyLabel,
        parseInt(value) || 0,
        maxValue ? parseInt(maxValue) : 0,
        now,
      );
      formatValue = (months: number) =>
        formatMonthYear(monthsAgoToDate(months, now));
      unit = "";
    }

    return (
      <>
        <View style={themedStyles.inputGroup}>
          <Text style={themedStyles.inputLabel}>Filter Type:</Text>
          <CustomPicker
            value={filterType}
            onValueChange={(value: string | string[]) => {
              if (typeof value === "string") {
                onFilterTypeChange(value as WeedType);
              }
            }}
            options={WEEDING_FILTER_TYPES}
            label=""
          />
        </View>

        {/* Unit toggle for time-based weeding sliders */}
        {filterType !== "grubby" && (
          <View style={themedStyles.unitToggleRow}>
            <ButtonGroup style={themedStyles.unitToggleGroup}>
              <Chip
                label="Months"
                selected={displayMode === "months"}
                accessibilityRole="tab"
                onPress={() => setDisplayMode("months")}
              />
              <Chip
                label="Years"
                selected={displayMode === "years"}
                accessibilityRole="tab"
                onPress={() => setDisplayMode("years")}
              />
              <Chip
                label="Date"
                selected={displayMode === "date"}
                accessibilityRole="tab"
                onPress={() => setDisplayMode("date")}
              />
            </ButtonGroup>
          </View>
        )}

        {weedingLoading ? (
          <View style={themedStyles.loadingContainer}>
            <ActivityIndicator size="small" color="#ec008c" />
            <Text style={themedStyles.loadingText}>Loading ranges...</Text>
          </View>
        ) : (
          <RangeSlider
            label={label}
            value={value}
            onValueChange={setValue}
            maxValue={maxValue}
            onMaxValueChange={setMaxValue}
            showMaxSlider={showMaxSlider}
            placeholder={`${label} (Required)`}
            min={min}
            max={max}
            step={1}
            unit={unit}
            formatValue={formatValue}
            showBackground={true}
            distributionData={displayDistData}
            onScrollDisable={onScrollDisable}
            onScrollEnable={onScrollEnable}
          />
        )}
      </>
    );
  };

  // Render the find filter section
  const renderFindFilter = () => {
    // Compute display values for the inactivity slider with optional years-mode conversion
    const findInactiveRawMax = (() => {
      const statsMax = findStatistics?.max_inactive_months || 52;
      const currentMaxValue = maxInactiveWeeks ? parseInt(maxInactiveWeeks) : 0;
      return Math.max(statsMax, currentMaxValue);
    })();

    const findDistData: [number, number][] = useYearsFindInactive
      ? groupDistributionByYear(findStatistics?.inactivity_distribution || [])
      : findStatistics?.inactivity_distribution || [];

    const findDisplayMax = useYearsFindInactive
      ? Math.max(Math.floor(findInactiveRawMax / 12), 1)
      : findInactiveRawMax;

    const findDisplayValue = useYearsFindInactive
      ? String(Math.floor(Number(inactiveWeeks) / 12))
      : inactiveWeeks;

    const findDisplayMaxValue = useYearsFindInactive
      ? maxInactiveWeeks
        ? String(Math.floor(Number(maxInactiveWeeks) / 12))
        : undefined
      : maxInactiveWeeks;

    const handleFindInactiveValueChange = useYearsFindInactive
      ? (yrs: string) =>
          onInactiveWeeksChange(
            String(Math.max(0, Math.round(Number(yrs) * 12))),
          )
      : onInactiveWeeksChange;

    const handleFindInactiveMaxChange = useYearsFindInactive
      ? (yrs: string) =>
          onMaxInactiveWeeksChange?.(
            yrs ? String(Math.max(0, Math.round(Number(yrs) * 12))) : "",
          )
      : onMaxInactiveWeeksChange;

    const findInactiveUnit = useYearsFindInactive ? "years ago" : "months ago";

    const findInactiveLabel = (() => {
      const minVal = parseInt(findDisplayValue) || 0;
      const maxVal = findDisplayMaxValue ? parseInt(findDisplayMaxValue) : 0;
      const hasMin = minVal > 0;
      const hasMax = maxVal > 0 && maxVal !== minVal;
      if (!hasMin && !hasMax) return "Last active: Any time";
      if (hasMin && hasMax)
        return `Last active: Between ${minVal} and ${maxVal} ${findInactiveUnit}`;
      if (hasMin) return `Last active: More than ${minVal} ${findInactiveUnit}`;
      return `Last active: Less than ${maxVal} ${findInactiveUnit}`;
    })();

    return (
      <>
        <View style={themedStyles.inputGroup}>
          <Text style={themedStyles.inputLabel}>Item Status:</Text>
          <CustomPicker
            value={statusType}
            onValueChange={(value: string | string[]) =>
              onStatusTypeChange(value as FindStatusType | FindStatusType[])
            }
            options={FIND_STATUS_TYPES}
            label=""
            multiple={true}
          />
        </View>

        {findLoading ? (
          <View style={themedStyles.loadingContainer}>
            <ActivityIndicator size="small" color="#ec008c" />
            <Text style={themedStyles.loadingText}>Loading statistics...</Text>
          </View>
        ) : (
          <>
            <Text style={themedStyles.statsInfoText}>
              {findStatistics
                ? `Found ${findStatistics.count} items in selected library/collection`
                : `No items found for selected criteria`}
            </Text>

            <View style={themedStyles.unitToggleRow}>
              <ButtonGroup style={themedStyles.unitToggleGroup}>
                <Chip
                  label="Months"
                  selected={!useYearsFindInactive}
                  accessibilityRole="tab"
                  onPress={() => setUseYearsFindInactive(false)}
                />
                <Chip
                  label="Years"
                  selected={useYearsFindInactive}
                  accessibilityRole="tab"
                  onPress={() => setUseYearsFindInactive(true)}
                />
              </ButtonGroup>
            </View>

            <RangeSlider
              label={findInactiveLabel}
              value={findDisplayValue}
              onValueChange={handleFindInactiveValueChange}
              maxValue={findDisplayMaxValue}
              onMaxValueChange={handleFindInactiveMaxChange}
              showMaxSlider={true}
              placeholder="Last active (Optional)"
              min={0}
              max={findDisplayMax}
              step={1}
              unit={findInactiveUnit}
              showBackground={true}
              distributionData={findDistData}
              onScrollDisable={onScrollDisable}
              onScrollEnable={onScrollEnable}
            />

            {findStatistics && (
              <View style={themedStyles.statsContainer}>
                <Text style={themedStyles.statsText}>
                  Min last active: {findStatistics.min_inactive_months ?? 0}{" "}
                  months ago | Max last active:{" "}
                  {findStatistics.max_inactive_months ?? 0} months ago
                </Text>
              </View>
            )}
          </>
        )}
      </>
    );
  };

  // Render the transfer filter section
  const renderTransferFilter = () => {
    return (
      <>
        <Text style={themedStyles.filterTypeLabel}>Transfer Items</Text>
        <TransferFilterInputs
          createdMonths={createdMonths ?? "0"}
          onCreatedMonthsChange={onCreatedMonthsChange ?? (() => {})}
          maxCreatedMonths={maxCreatedMonths}
          onMaxCreatedMonthsChange={onMaxCreatedMonthsChange}
          minCharges={minCharges}
          onMinChargesChange={onMinChargesChange}
          maxCharges={maxCharges}
          onMaxChargesChange={onMaxChargesChange}
          inactiveMonths={inactiveMonths}
          onInactiveMonthsChange={onInactiveMonthsChange}
          maxInactiveMonths={maxInactiveMonths}
          onMaxInactiveMonthsChange={onMaxInactiveMonthsChange}
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          author={author}
          title={title}
          subject={subject} // NEW: Pass subject parameter
          bisac={bisac} // BISAC filter
          dei={dei} // DEI filter
          itemType={itemType}
          geography={geography}
          statusType={transferStatusType}
          onStatusTypeChange={onTransferStatusTypeChange ?? (() => {})}
          onStatusFilterEnabledChange={onTransferStatusFilterEnabledChange}
          isStatusFilterEnabled={transferStatusFilterEnabled}
          hideStatusFilter={isPanelStatusShown}
          excludedLibraryCodes={excludedLibraryCodes}
          notAvailableAt={notAvailableAt}
          neverBorrowedAt={neverBorrowedAt}
          // NEW: Pass bypass states to TransferFilterInputs
          isLibraryCollectionBypassed={isLibraryCollectionBypassed}
          isAuthorTitleBypassed={isBypassed}
          // NEW: Pass scroll control callbacks
          onScrollDisable={onScrollDisable}
          onScrollEnable={onScrollEnable}
        />
      </>
    );
  };

  // Get a summary of the current filter settings
  const getFilterSummary = () => {
    if (filterMode === "weeding" && filterType) {
      const filterTypeLabel =
        WEEDING_FILTER_TYPES.find((type) => type.value === filterType)?.label ||
        filterType;

      switch (filterType) {
        case "grubby":
          if (maxThreshold && maxThreshold !== threshold) {
            return `${filterTypeLabel}: ${threshold} - ${maxThreshold} checkouts`;
          }
          return `${filterTypeLabel}: > ${threshold} checkouts`;
        case "dead":
          // NEW: Update dead filter summary to support range - using renamed parameter
          if (
            maxWeedingInactiveMonths &&
            maxWeedingInactiveMonths !== inactiveMonths
          ) {
            return `${filterTypeLabel}: Last active ${inactiveMonths} - ${maxWeedingInactiveMonths} months ago`;
          }
          return `${filterTypeLabel}: Last active > ${inactiveMonths} months ago`;
        case "tooold":
          // NEW: Update tooold filter summary to support range
          if (maxYearsOld && maxYearsOld !== yearsOld) {
            return `${filterTypeLabel}: ${formatMonthsDuration(parseInt(yearsOld) || 0)} - ${formatMonthsDuration(parseInt(maxYearsOld))} old`;
          }
          return `${filterTypeLabel}: Older than ${formatMonthsDuration(parseInt(yearsOld) || 0)}`;
        case "doa":
          // Update doa filter summary to support range - using years
          if (
            maxWeedingCreatedYears &&
            maxWeedingCreatedYears !== createdYears
          ) {
            return `${filterTypeLabel}: Created ${formatMonthsDuration(parseInt(createdYears) || 0)} - ${formatMonthsDuration(parseInt(maxWeedingCreatedYears))} ago, never borrowed`;
          }
          return `${filterTypeLabel}: Created > ${formatMonthsDuration(parseInt(createdYears) || 0)} ago, never borrowed`;
        default:
          return `${filterTypeLabel}`;
      }
    } else if (filterMode === "find" && statusType) {
      if (Array.isArray(statusType) && statusType.length > 0) {
        const statusLabels = statusType
          .map(
            (st) =>
              FIND_STATUS_TYPES.find((opt) => opt.value === st)?.label || st,
          )
          .join(", ");

        // NEW: Updated to show range for find filter
        const inactivityText =
          maxInactiveWeeks && maxInactiveWeeks !== inactiveWeeks
            ? `${inactiveWeeks} - ${maxInactiveWeeks} months ago`
            : inactiveWeeks
              ? `> ${inactiveWeeks} months ago`
              : "";

        return `${statusLabels}${
          inactivityText ? `: Last active ${inactivityText}` : ""
        }`;
      } else if (!Array.isArray(statusType)) {
        const statusLabel =
          FIND_STATUS_TYPES.find((st) => st.value === statusType)?.label ||
          statusType;

        // NEW: Updated to show range for find filter
        const inactivityText =
          maxInactiveWeeks && maxInactiveWeeks !== inactiveWeeks
            ? `${inactiveWeeks} - ${maxInactiveWeeks} months ago`
            : inactiveWeeks
              ? `> ${inactiveWeeks} months ago`
              : "";

        return `${statusLabel}${
          inactivityText ? `: Last active ${inactivityText}` : ""
        }`;
      }
    } else if (filterMode === "transfer") {
      // Transfers' own status filter; the panel lists its status itself
      const ownStatuses =
        transferStatusFilterEnabled && !isPanelStatusShown
          ? [transferStatusType ?? []].flat()
          : [];
      const statusText = ownStatuses
        .map(
          (st) => FIND_STATUS_TYPES.find((opt) => opt.value === st)?.label || st,
        )
        .join(", ");

      // NEW: Include all range parameters in transfer summary
      const chargesText =
        maxCharges && maxCharges !== minCharges
          ? `Charges: ${minCharges} - ${maxCharges}`
          : `Min. Charges: ${minCharges}`;

      const inactiveText =
        maxInactiveMonths && maxInactiveMonths !== inactiveMonths
          ? `Last active: ${inactiveMonths} - ${maxInactiveMonths} months ago`
          : `Last active: ${inactiveMonths}+ months ago`;

      const createdText =
        maxCreatedMonths && maxCreatedMonths !== createdMonths
          ? `Created: ${createdMonths} - ${maxCreatedMonths} months ago`
          : `Created: ${createdMonths}+ months ago`;

      return statusText
        ? `${statusText} | ${chargesText}, ${inactiveText}, ${createdText}`
        : `${chargesText}, ${inactiveText}, ${createdText}`;
    }

    return "No filters configured";
  };

  // --- Save cultivation handlers ---
  const handleSavePress = () => {
    const modeLabel =
      filterMode === "weeding"
        ? "Weeding"
        : filterMode === "find"
          ? "Find"
          : "Transfer";
    const now = new Date();
    const dateStr = now.toLocaleString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
    const defaultName = `${modeLabel} - ${dateStr}`;
    setCultivationName(defaultName);
    setCultivationNameSelection({ start: 0, end: defaultName.length });
    setSaveModalVisible(true);
  };

  const handleConfirmSave = async () => {
    const trimmed = cultivationName.trim();
    if (!trimmed) {
      Alert.alert("Name required", "Please enter a name for this cultivation.");
      return;
    }
    if (!onSaveCultivation) return;
    setIsSaving(true);
    try {
      await onSaveCultivation(trimmed);
      setSaveModalVisible(false);
    } finally {
      setIsSaving(false);
    }
  };

  // --- Load cultivation handlers ---
  const handleLoadPress = () => {
    setLoadModalVisible(true);
  };

  const handleSelectCultivation = (cultivation: SavedCultivation) => {
    setLoadModalVisible(false);
    if (onLoadCultivation) onLoadCultivation(cultivation);
  };

  // NEW: Helper function to get count display text
  const getCountDisplayText = () => {
    if (countLoading) return "Counting...";
    if (countError) return "Count error";
    if (itemCount === null) return "";
    if (itemCount === 0) return "No items match";
    return `${itemCount.toLocaleString()} items`;
  };

  // Use theme context instead of useColorScheme
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const getPanelSummary = () => {
    if (isFiltersBypassed) return "Bypassed";

    const filterSummary = getFilterSummary();
    const countText = itemCount !== null ? itemCount.toLocaleString() : "";

    if (filterSummary !== "No filters configured" && countText) {
      return `${filterSummary}, ${countText}`;
    }
    if (filterSummary !== "No filters configured") {
      return filterSummary;
    }
    if (countText) {
      return countText;
    }
    return "No filters configured";
  };

  const headerActions = (
    <View style={themedStyles.headerButtons}>
      {onSaveCultivation && (
        <IconButton
        icon="bookmark-outline"
        accessibilityLabel="Save cultivation"
        size="sm"
        variant="primary"
        onPress={handleSavePress}
        />
      )}

      <View style={themedStyles.headerLoadAction}>
        <IconButton
        icon="folder-open-outline"
        accessibilityLabel="Load cultivation"
        size="sm"
        variant="neutral"
        onPress={handleLoadPress}
        disabled={visibleCultivations.length === 0}
        />
        {visibleCultivations.length > 0 && (
        <Badge label={visibleCultivations.length} tone="primary" />
        )}
      </View>

      <IconButton
        icon={isFiltersBypassed ? "eye-off" : "eye"}
        accessibilityLabel={isFiltersBypassed ? "Unbypass filters" : "Bypass filters"}
        size="sm"
        variant={isFiltersBypassed ? "primary" : "ghost"}
        onPress={handleBypass}
        disabled={!hasFilterValues() && !isFiltersBypassed}
      />

      <IconButton
        icon="close"
        accessibilityLabel="Clear filters"
        size="sm"
        variant="ghost"
        onPress={handleClear}
        disabled={!hasFilterValues()}
      />
    </View>
  );

  return (
    <>
      <Panel
        collapsible
        expanded={isExpanded}
        onExpandedChange={handleExpandedChange}
        title="Filter Settings"
        summary={isExpanded ? undefined : getPanelSummary()}
        headerAdornment={
          isFiltersBypassed ? (
            <View style={themedStyles.bypassIndicator}>
              <Ionicons name="eye-off" size={12} color={colours.warning} />
            </View>
          ) : undefined
        }
        headerActions={headerActions}
        style={{ marginVertical: 8 }}
        contentStyle={themedStyles.expandedContent}
        collapseAccessibilityLabel={
          isExpanded ? "Collapse filter settings" : "Expand filter settings"
        }
      >
        {isExpanded ? (
          <>
            {renderBypassNotice()}
            <View style={themedStyles.expandedCountContainer}>
              <Text
                style={[
                  themedStyles.expandedCountText,
                  countLoading ||
                  countError ||
                  itemCount === null ||
                  itemCount === 0
                    ? themedStyles.expandedCountTextDefault
                    : themedStyles.expandedCountTextPositive,
                ]}
              >
                {isFiltersBypassed ? "Bypassed" : getCountDisplayText()}
              </Text>
            </View>

            <View style={themedStyles.filterModeSection}>
              <Text style={themedStyles.inputLabel}>Filter Mode:</Text>
              <ButtonGroup style={themedStyles.radioGroup}>
                {FILTER_MODES.map((mode) => (
                  <Chip
                    key={mode.value}
                    label={mode.label}
                    selected={filterMode === mode.value}
                    accessibilityRole="tab"
                    style={{ flex: 1 }}
                    onPress={() => onFilterModeChange(mode.value as FilterMode)}
                  />
                ))}
              </ButtonGroup>
            </View>

            <View
              style={[
                isFiltersBypassed ? themedStyles.bypassedFilters : undefined,
                { pointerEvents: isFiltersBypassed ? "none" : "auto" },
              ]}
            >
              {filterMode === "weeding"
                ? renderWeedingFilter()
                : filterMode === "find"
                  ? renderFindFilter()
                  : renderTransferFilter()}
            </View>
          </>
        ) : null}
      </Panel>

      {/* --- Save Cultivation Modal --- */}
      <Modal
        visible={saveModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSaveModalVisible(false)}
      >
        <KeyboardAvoidingView behavior="padding" style={themedStyles.overlay}>
          <View style={themedStyles.modalCard}>
            <Text style={themedStyles.modalTitle}>Save Cultivation</Text>
            {cultivationSummary ? (
              <Text style={themedStyles.modalSubtitle}>
                {cultivationSummary}
              </Text>
            ) : null}
            <TextInput
              style={themedStyles.nameInput}
              placeholder="Cultivation name…"
              placeholderTextColor={colours.textSecondary}
              value={cultivationName}
              onChangeText={setCultivationName}
              autoFocus
              selection={cultivationNameSelection}
              onSelectionChange={() => setCultivationNameSelection(undefined)}
            />
            <View style={themedStyles.modalButtons}>
              <Button
                label="Cancel"
                variant="neutral"
                size="sm"
                onPress={() => setSaveModalVisible(false)}
                disabled={isSaving}
              />
              <Button
                label={isSaving ? "Saving…" : "Save"}
                variant="primary"
                size="sm"
                onPress={handleConfirmSave}
                disabled={isSaving}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* --- Load Cultivation Modal --- */}
      <LoadCultivationModal
        visible={loadModalVisible}
        onClose={() => setLoadModalVisible(false)}
        onSelect={handleSelectCultivation}
      />
    </>
  );
};

const isWeb = Platform.OS === "web";
const webTextSize = (baseSize: number) => {
  if (!isWeb) return baseSize;
  if (baseSize >= 16) return baseSize + 3;
  if (baseSize >= 13) return baseSize + 2;
  return baseSize + 1.5;
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    inputGroup: {
      marginBottom: 16,
    },
    headerButtons: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      flexShrink: 0,
    },
    headerLoadAction: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    // Unit toggle (months / years) for time-based sliders
    unitToggleRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "flex-end",
      marginBottom: 6,
    },
    unitToggleGroup: {
      alignSelf: "flex-start",
    },
    // Modal styles
    overlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.45)",
      justifyContent: "center",
      alignItems: "center",
      padding: 24,
    },
    modalCard: {
      backgroundColor: colours.panelBackground,
      borderRadius: 12,
      padding: 20,
      width: "100%",
      maxWidth: 420,
    },
    modalTitle: {
      fontSize: webTextSize(17),
      fontWeight: "700",
      color: colours.text,
      marginBottom: 8,
    },
    modalSubtitle: {
      fontSize: webTextSize(13),
      color: colours.textSecondary,
      marginBottom: 12,
    },
    nameInput: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      padding: 10,
      fontSize: webTextSize(15),
      color: colours.text,
      backgroundColor: colours.background,
      marginBottom: 16,
    },
    modalButtons: {
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: 10,
      marginTop: 8,
    },
    modalButton: {
      paddingHorizontal: 18,
      paddingVertical: 9,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
    },
    cancelButton: {
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
    },
    cancelButtonText: {
      color: colours.text,
      fontSize: webTextSize(14),
      fontWeight: "600",
    },
    confirmButton: {
      backgroundColor: colours.primary,
    },
    confirmButtonText: {
      color: "#fff",
      fontSize: webTextSize(14),
      fontWeight: "600",
    },
    container: {
      marginVertical: 8,
    },
    expandedContent: {},
    inputLabel: {
      fontSize: webTextSize(14),
      fontWeight: "600",
      marginBottom: 8,
      color: colours.text,
    },
    loadingContainer: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      padding: 10,
    },
    loadingText: {
      marginLeft: 10,
      fontSize: webTextSize(14),
      color: colours.text,
    },
    statsContainer: {
      marginTop: 10,
      padding: 10,
      //backgroundColor: "#f9f9f9",
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colours.border,
    },
    statsText: {
      color: colours.text,
      fontSize: webTextSize(14),
    },
    statsInfoText: {
      marginBottom: 10,
      color: colours.text,
      fontSize: webTextSize(14),
      fontWeight: "600",
      textAlign: "center",
    },
    filterTypeLabel: {
      fontSize: webTextSize(16),
      fontWeight: "600",
      color: colours.text,
      marginBottom: 16,
      textAlign: "center",
    },
    headerRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
      marginBottom: 16,
    },
    sectionTitle: {
      fontSize: webTextSize(16),
      fontWeight: "600",
      color: colours.text,
      flex: 1,
      flexWrap: "wrap",
    },
    titleContainer: {
      flexDirection: "row",
      alignItems: "flex-start",
      flex: 1,
      marginRight: 8,
    },
    chevron: {
      marginRight: 8,
      marginTop: 2,
    },
    countDisplay: {
      fontSize: webTextSize(12),
      fontWeight: "600",
      marginLeft: 8,
      color: colours.text,
    },
    expandedCountContainer: {
      alignItems: "center",
      marginBottom: 12,
    },
    expandedCountText: {
      fontSize: webTextSize(14),
      fontWeight: "600",
      fontStyle: "italic",
    },
    expandedCountTextDefault: {
      color: colours.text,
    },
    expandedCountTextPositive: {
      color: colours.text,
    },
    filterModeSection: {
      marginBottom: 20,
    },
    radioGroup: {
      alignSelf: "stretch",
    },
    bypassIndicator: {
      marginLeft: 4,
      alignItems: "center",
      justifyContent: "center",
    },
    bypassNotice: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colours.warningBackground || "#FFF3CD",
      borderColor: colours.warning,
      borderWidth: 1,
      borderRadius: 6,
      padding: 8,
      marginBottom: 16,
    },
    bypassNoticeText: {
      marginLeft: 8,
      fontSize: webTextSize(12),
      color: colours.warning,
      fontWeight: "500",
    },
    bypassedText: {
      color: colours.warning,
      fontStyle: "italic",
    },
    bypassedFilters: {
      opacity: 0.6,
    },
    titleCount: {
      fontSize: webTextSize(14),
      fontWeight: "400",
      color: colours.text,
    },
  });

export default CultivateFilter;
