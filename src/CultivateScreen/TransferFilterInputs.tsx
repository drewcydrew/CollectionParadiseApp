import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  Switch,
  Platform,
} from "react-native";
import { RangeSlider } from "./CustomSilder";
import { fetchTransferStatistics } from "../api/transfers";
import { StatisticsResponse } from "../api/statistics";
import { FindStatusType } from "../api/find";
import { getCollectionsInGroup } from "../utils/collectionGroupings";
import { getLibrariesInGroup } from "../utils/libraryGroupings";
import { useSettings } from "../context/EndpointSettings";
import CustomPicker from "../components/CustomPicker";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import ButtonGroup from "../components/ButtonGroup";
import Chip from "../components/Chip";

const TRANSFER_STATUS_TYPES = [
  { label: "Missing Items", value: "missing" },
  { label: "Claimed Returned Items", value: "claimed" },
  { label: "In Transit", value: "intransit" },
  { label: "On Loan", value: "on-loan" },
  { label: "Assumed Lost", value: "lost" },
  { label: "Available", value: "available" },
  { label: "Available Soon", value: "avail-soon" },
];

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

interface TransferFilterInputsProps {
  createdMonths: string;
  onCreatedMonthsChange: (value: string) => void;
  // NEW: Add maximum created months support
  maxCreatedMonths?: string;
  onMaxCreatedMonthsChange?: (value: string) => void;
  minCharges: string;
  onMinChargesChange: (value: string) => void;
  maxCharges?: string;
  onMaxChargesChange?: (value: string) => void;
  inactiveMonths: string;
  onInactiveMonthsChange: (value: string) => void;
  // NEW: Add maximum inactive months support
  maxInactiveMonths?: string;
  onMaxInactiveMonthsChange?: (value: string) => void;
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
  dei?: string; // DEI category filter
  itemType?: string; // Item type filter
  geography?: string; // Geography filter (comma-separated codes)
  // Item status filter (mirrors Find mode)
  statusType?: FindStatusType | FindStatusType[];
  onStatusTypeChange?: (type: FindStatusType | FindStatusType[]) => void;
  // Notifies parent when the status toggle is turned on or off
  onStatusFilterEnabledChange?: (enabled: boolean) => void;
  // Controlled value for the status filter toggle
  isStatusFilterEnabled?: boolean;
  /** Hide the status controls when the screen has its own; statusType still filters. */
  hideStatusFilter?: boolean;
  // NEW: Add bypass state props
  isLibraryCollectionBypassed?: boolean;
  isAuthorTitleBypassed?: boolean;
  // NEW: Add scroll control props
  onScrollDisable?: () => void;
  onScrollEnable?: () => void;
  // Incremented by parent to signal a clear-filters reset (kept for backward compat)
  clearTrigger?: number;
}

export const TransferFilterInputs: React.FC<TransferFilterInputsProps> = ({
  createdMonths,
  onCreatedMonthsChange,
  // NEW: Maximum created months props
  maxCreatedMonths,
  onMaxCreatedMonthsChange,
  minCharges,
  onMinChargesChange,
  maxCharges,
  onMaxChargesChange,
  inactiveMonths,
  onInactiveMonthsChange,
  // NEW: Maximum inactive months props
  maxInactiveMonths,
  onMaxInactiveMonthsChange,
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
  dei, // DEI category filter
  itemType,
  geography,
  // Item status filter
  statusType,
  onStatusTypeChange,
  onStatusFilterEnabledChange,
  isStatusFilterEnabled = false,
  hideStatusFilter = false,
  // NEW: Add bypass state parameters
  isLibraryCollectionBypassed = false,
  isAuthorTitleBypassed = false,
  // NEW: Add scroll control parameters
  onScrollDisable,
  onScrollEnable,
}) => {
  // Separate states for each distribution type (restored from original)
  const [ageStats, setAgeStats] = useState<StatisticsResponse | null>(null);
  const [chargesStats, setChargesStats] = useState<StatisticsResponse | null>(
    null,
  );
  const [inactivityStats, setInactivityStats] =
    useState<StatisticsResponse | null>(null);
  const [mainStats, setMainStats] = useState<StatisticsResponse | null>(null);

  // Separate loading states for each distribution
  const [ageLoading, setAgeLoading] = useState(false);
  const [chargesLoading, setChargesLoading] = useState(false);
  const [inactivityLoading, setInactivityLoading] = useState(false);
  const [mainLoading, setMainLoading] = useState(false);

  // Year-mode toggle states for time-based Transfer sliders (display only; state stays in months)
  const [useYearsTransferAge, setUseYearsTransferAge] = useState(false);
  const [useYearsTransferInactive, setUseYearsTransferInactive] =
    useState(false);

  // Helper: group [month, count][] into [year, count][] by summing each group of 12 months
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

  // Item status filter is opt-in — toggle is controlled by the parent
  const handleStatusToggle = (enabled: boolean) => {
    onStatusFilterEnabledChange && onStatusFilterEnabledChange(enabled);
    if (!enabled) {
      // Clear any selected statuses when the filter is disabled
      onStatusTypeChange && onStatusTypeChange([]);
    }
  };

  // Get settings context for serverless URL
  const { serverlessUrl } = useSettings();
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const renderSliderLoadingOverlay = (label: string) => (
    <View style={themedStyles.sliderLoadingOverlay}>
      <View style={themedStyles.sliderLoadingCard}>
        <ActivityIndicator size="small" color={colours.primary} />
        <Text style={themedStyles.sliderLoadingOverlayText}>{label}</Text>
      </View>
    </View>
  );

  // Helper function to process library codes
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

    // Expand GROUP_* virtual values into member library codes before sending
    // the statistics query. This is required for both digital and physical
    // grouped selections to work correctly.
    const expandedLibraries: string[] = [];
    librariesToProcess.forEach((code) => {
      if (code.startsWith("GROUP_")) {
        const groupName = code.replace("GROUP_", "").replace(/_/g, " ");
        expandedLibraries.push(...getLibrariesInGroup(groupName));
      } else {
        expandedLibraries.push(code);
      }
    });

    return expandedLibraries.length > 0
      ? expandedLibraries.join(",")
      : undefined;
  };

  // Helper function to process collection codes - same as in CultivateFilter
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

  // Helper function to get base statistics parameters - modified to respect bypass
  const getBaseParams = () => {
    // Use empty values if library/collection is bypassed
    const effectiveLibraryCode = isLibraryCollectionBypassed ? "" : libraryCode;
    const effectiveCollectionCode = isLibraryCollectionBypassed
      ? ""
      : collectionCode;

    // Process both library and collection codes properly
    const processedLibraryCode = getProcessedLibraryCode(effectiveLibraryCode);
    const processedCollectionCode = getProcessedCollectionCode(
      effectiveCollectionCode,
    );

    const excludedLibraryValues = normalizeLocationCodes([
      ...normalizeLocationCodes(excludedLibraryCodes),
      ...normalizeLocationCodes(notAvailableAt),
    ]);

    return {
      libraryCode: processedLibraryCode,
      collectionCode: processedCollectionCode,
      // Use empty values if author/title is bypassed
      author: isAuthorTitleBypassed ? undefined : author?.trim() || undefined,
      title: isAuthorTitleBypassed ? undefined : title?.trim() || undefined,
      subject: isAuthorTitleBypassed ? undefined : subject?.trim() || undefined, // NEW: Add subject parameter
      bisac: bisac?.trim() || undefined, // BISAC category filter
      dei: dei?.trim() || undefined, // DEI category filter
      itemType: itemType?.trim() || undefined,
      geography: geography?.trim() || undefined,
      excludedLibraries: [...new Set(excludedLibraryValues)],
      excludedPreviousLibraries: normalizeLocationCodes(neverBorrowedAt),
    };
  };

  // Fetch age distribution (excluding createdMonths filters to show full range)
  useEffect(() => {
    let isCurrent = true; // ignore responses for outdated filters
    const fetchAgeStats = async () => {
      if ((!libraryCode && !isLibraryCollectionBypassed) || !serverlessUrl) {
        setAgeStats(null);
        setAgeLoading(false);
        return;
      }

      try {
        setAgeLoading(true);
        const baseParams = getBaseParams();

        // For age stats, include charges and inactivity filters but NOT created years filters
        // NOW USES serverlessUrl from context and correct API function
        const stats = await fetchTransferStatistics(
          serverlessUrl,
          baseParams.libraryCode,
          baseParams.collectionCode,
          minCharges && parseInt(minCharges) > 0
            ? parseInt(minCharges)
            : undefined,
          maxCharges && parseInt(maxCharges) > 0
            ? parseInt(maxCharges)
            : undefined,
          inactiveMonths && parseInt(inactiveMonths) > 0
            ? parseInt(inactiveMonths)
            : undefined,
          maxInactiveMonths && parseInt(maxInactiveMonths) > 0
            ? parseInt(maxInactiveMonths)
            : undefined,
          undefined, // Don't include createdMonths for age stats
          undefined, // Don't include maxCreatedMonths for age stats
          baseParams.author, // NEW: Add author parameter
          baseParams.title, // NEW: Add title parameter
          baseParams.subject, // NEW: Add subject parameter
          baseParams.bisac, // BISAC filter
          statusType, // item status filter
          baseParams.dei, // DEI filter
          baseParams.itemType,
          baseParams.excludedLibraries,
          baseParams.excludedPreviousLibraries,
          baseParams.geography,
        );

        if (isCurrent) setAgeStats(stats);
      } catch (error) {
        if (!isCurrent) return;
        console.error("Error fetching age statistics:", error);
        setAgeStats(null);
      } finally {
        if (isCurrent) setAgeLoading(false);
      }
    };

    fetchAgeStats();
    return () => {
      isCurrent = false;
    };
  }, [
    libraryCode,
    collectionCode,
    minCharges,
    maxCharges,
    inactiveMonths,
    maxInactiveMonths,
    author,
    title,
    subject, // NEW: Add subject to dependencies
    excludedLibraryCodes,
    notAvailableAt,
    neverBorrowedAt,
    // NEW: Add bypass states to dependencies
    bisac, // BISAC filter dependency
    statusType, // item status filter
    dei, // DEI filter dependency
    itemType, // item type filter dependency
    geography, // geography filter dependency
    isLibraryCollectionBypassed,
    isAuthorTitleBypassed,
    serverlessUrl, // Add serverlessUrl to dependencies
  ]);

  // Fetch charges distribution (excluding charges filters to show full range)
  useEffect(() => {
    let isCurrent = true; // ignore responses for outdated filters
    const fetchChargesStats = async () => {
      if ((!libraryCode && !isLibraryCollectionBypassed) || !serverlessUrl) {
        setChargesStats(null);
        setChargesLoading(false);
        return;
      }

      try {
        setChargesLoading(true);
        const baseParams = getBaseParams();

        // For charges stats, include age and inactivity filters but NOT charges filters
        // NOW USES serverlessUrl from context and correct API function
        const stats = await fetchTransferStatistics(
          serverlessUrl,
          baseParams.libraryCode,
          baseParams.collectionCode,
          undefined, // Don't include charges filters for this stats call
          undefined,
          inactiveMonths && parseInt(inactiveMonths) > 0
            ? parseInt(inactiveMonths)
            : undefined,
          maxInactiveMonths && parseInt(maxInactiveMonths) > 0
            ? parseInt(maxInactiveMonths)
            : undefined,
          createdMonths && parseInt(createdMonths) > 0
            ? parseInt(createdMonths)
            : undefined,
          maxCreatedMonths && parseInt(maxCreatedMonths) > 0
            ? parseInt(maxCreatedMonths)
            : undefined,
          baseParams.author, // NEW: Add author parameter
          baseParams.title, // NEW: Add title parameter
          baseParams.subject, // NEW: Add subject parameter
          baseParams.bisac, // BISAC filter
          statusType, // item status filter
          baseParams.dei, // DEI filter
          baseParams.itemType,
          baseParams.excludedLibraries,
          baseParams.excludedPreviousLibraries,
          baseParams.geography,
        );

        if (isCurrent) setChargesStats(stats);
      } catch (error) {
        if (!isCurrent) return;
        console.error("Error fetching charges statistics:", error);
        setChargesStats(null);
      } finally {
        if (isCurrent) setChargesLoading(false);
      }
    };

    fetchChargesStats();
    return () => {
      isCurrent = false;
    };
  }, [
    libraryCode,
    collectionCode,
    createdMonths,
    maxCreatedMonths,
    inactiveMonths,
    maxInactiveMonths,
    author,
    title,
    subject, // NEW: Add subject to dependencies
    excludedLibraryCodes,
    notAvailableAt,
    neverBorrowedAt,
    // NEW: Add bypass states to dependencies
    bisac, // BISAC filter dependency
    statusType, // item status filter
    dei, // DEI filter dependency
    itemType, // item type filter dependency
    geography, // geography filter dependency
    isLibraryCollectionBypassed,
    isAuthorTitleBypassed,
    serverlessUrl, // Add serverlessUrl to dependencies
  ]);

  // Fetch inactivity distribution (excluding inactivity filters to show full range)
  useEffect(() => {
    let isCurrent = true; // ignore responses for outdated filters
    const fetchInactivityStats = async () => {
      if ((!libraryCode && !isLibraryCollectionBypassed) || !serverlessUrl) {
        setInactivityStats(null);
        setInactivityLoading(false);
        return;
      }

      try {
        setInactivityLoading(true);
        const baseParams = getBaseParams();

        // For inactivity stats, include age and charges filters but NOT inactivity filters
        // NOW USES serverlessUrl from context and correct API function
        const stats = await fetchTransferStatistics(
          serverlessUrl,
          baseParams.libraryCode,
          baseParams.collectionCode,
          minCharges && parseInt(minCharges) > 0
            ? parseInt(minCharges)
            : undefined,
          maxCharges && parseInt(maxCharges) > 0
            ? parseInt(maxCharges)
            : undefined,
          undefined, // Don't include inactivity filters for this stats call
          undefined,
          createdMonths && parseInt(createdMonths) > 0
            ? parseInt(createdMonths)
            : undefined,
          maxCreatedMonths && parseInt(maxCreatedMonths) > 0
            ? parseInt(maxCreatedMonths)
            : undefined,
          baseParams.author, // NEW: Add author parameter
          baseParams.title, // NEW: Add title parameter
          baseParams.subject, // NEW: Add subject parameter
          baseParams.bisac, // BISAC filter
          statusType, // item status filter
          baseParams.dei, // DEI filter
          baseParams.itemType,
          baseParams.excludedLibraries,
          baseParams.excludedPreviousLibraries,
          baseParams.geography,
        );

        if (isCurrent) setInactivityStats(stats);
      } catch (error) {
        if (!isCurrent) return;
        console.error("Error fetching inactivity statistics:", error);
        setInactivityStats(null);
      } finally {
        if (isCurrent) setInactivityLoading(false);
      }
    };

    fetchInactivityStats();
    return () => {
      isCurrent = false;
    };
  }, [
    libraryCode,
    collectionCode,
    createdMonths,
    maxCreatedMonths,
    minCharges,
    maxCharges,
    author,
    title,
    subject, // NEW: Add subject to dependencies
    excludedLibraryCodes,
    notAvailableAt,
    neverBorrowedAt,
    // NEW: Add bypass states to dependencies
    bisac, // BISAC filter dependency
    statusType, // item status filter
    dei, // DEI filter dependency
    itemType, // item type filter dependency
    geography, // geography filter dependency
    isLibraryCollectionBypassed,
    isAuthorTitleBypassed,
    serverlessUrl, // Add serverlessUrl to dependencies
  ]);

  // Fetch main statistics (with ALL filters for count display)
  useEffect(() => {
    let isCurrent = true; // ignore responses for outdated filters
    const fetchMainStats = async () => {
      if ((!libraryCode && !isLibraryCollectionBypassed) || !serverlessUrl) {
        setMainStats(null);
        setMainLoading(false);
        return;
      }

      try {
        setMainLoading(true);
        const baseParams = getBaseParams();

        // For main stats, include ALL filter parameters
        // NOW USES serverlessUrl from context and correct API function
        const stats = await fetchTransferStatistics(
          serverlessUrl,
          baseParams.libraryCode,
          baseParams.collectionCode,
          minCharges && parseInt(minCharges) > 0
            ? parseInt(minCharges)
            : undefined,
          maxCharges && parseInt(maxCharges) > 0
            ? parseInt(maxCharges)
            : undefined,
          inactiveMonths && parseInt(inactiveMonths) > 0
            ? parseInt(inactiveMonths)
            : undefined,
          maxInactiveMonths && parseInt(maxInactiveMonths) > 0
            ? parseInt(maxInactiveMonths)
            : undefined,
          createdMonths && parseInt(createdMonths) > 0
            ? parseInt(createdMonths)
            : undefined,
          maxCreatedMonths && parseInt(maxCreatedMonths) > 0
            ? parseInt(maxCreatedMonths)
            : undefined,
          baseParams.author, // NEW: Add author parameter
          baseParams.title, // NEW: Add title parameter
          baseParams.subject, // NEW: Add subject parameter
          baseParams.bisac, // BISAC filter
          statusType, // item status filter
          baseParams.dei, // DEI filter
          baseParams.itemType,
          baseParams.excludedLibraries,
          baseParams.excludedPreviousLibraries,
          baseParams.geography,
        );

        if (isCurrent) setMainStats(stats);
      } catch (error) {
        if (!isCurrent) return;
        console.error("Error fetching main statistics:", error);
        setMainStats(null);
      } finally {
        if (isCurrent) setMainLoading(false);
      }
    };

    fetchMainStats();
    return () => {
      isCurrent = false;
    };
  }, [
    libraryCode,
    collectionCode,
    createdMonths,
    maxCreatedMonths,
    minCharges,
    maxCharges,
    inactiveMonths,
    maxInactiveMonths,
    author,
    title,
    subject, // NEW: Add subject to dependencies
    excludedLibraryCodes,
    notAvailableAt,
    neverBorrowedAt,
    // NEW: Add bypass states to dependencies
    bisac, // BISAC filter dependency
    statusType, // item status filter
    dei, // DEI filter dependency
    itemType, // item type filter dependency
    geography, // geography filter dependency
    isLibraryCollectionBypassed,
    isAuthorTitleBypassed,
    serverlessUrl, // Add serverlessUrl to dependencies
  ]);

  return (
    <>
      {!hideStatusFilter && (
        <View style={themedStyles.statusToggleRow}>
          <Text style={themedStyles.inputLabel}>Filter by Item Status</Text>
          <Switch
            value={isStatusFilterEnabled}
            onValueChange={handleStatusToggle}
            trackColor={{ false: "#cccccc", true: "#ec008c" }}
            thumbColor={isStatusFilterEnabled ? "#ffffff" : "#f4f3f4"}
          />
        </View>
      )}

      {!hideStatusFilter && isStatusFilterEnabled && (
        <View style={themedStyles.inputGroup}>
          <CustomPicker
            value={statusType || []}
            onValueChange={(value) =>
              onStatusTypeChange &&
              onStatusTypeChange(value as FindStatusType | FindStatusType[])
            }
            options={TRANSFER_STATUS_TYPES}
            label=""
            multiple={true}
          />
        </View>
      )}

      {mainLoading && !mainStats ? (
        <View style={themedStyles.loadingContainer}>
          <ActivityIndicator size="small" color="#ec008c" />
          <Text style={themedStyles.loadingText}>
            Loading transfer statistics...
          </Text>
        </View>
      ) : (
        <>
          <Text style={themedStyles.statsInfoText}>
            {mainStats
              ? `Found ${mainStats.count} items matching transfer criteria`
              : `No items found for selected criteria`}
          </Text>

          {libraryCode && (
            <>
              {/* Transfer Age slider — with months/years toggle */}
              {(() => {
                const ageRawMax = (() => {
                  const statsMax = ageStats?.max_age_months || 240;
                  const currentMaxValue = maxCreatedMonths
                    ? parseInt(maxCreatedMonths)
                    : 0;
                  return Math.min(Math.max(statsMax, currentMaxValue), 360);
                })();
                const ageDistData = useYearsTransferAge
                  ? groupDistributionByYear(
                      ageStats?.age_months_distribution || [],
                    )
                  : ageStats?.age_months_distribution || [];
                const ageDisplayMax = useYearsTransferAge
                  ? Math.max(Math.floor(ageRawMax / 12), 1)
                  : ageRawMax;
                const ageDisplayValue = useYearsTransferAge
                  ? String(Math.floor(Number(createdMonths) / 12))
                  : createdMonths;
                const ageDisplayMaxValue = useYearsTransferAge
                  ? maxCreatedMonths
                    ? String(Math.floor(Number(maxCreatedMonths) / 12))
                    : undefined
                  : maxCreatedMonths;
                const handleAgeValueChange = useYearsTransferAge
                  ? (yrs: string) =>
                      onCreatedMonthsChange(
                        String(Math.max(0, Math.round(Number(yrs) * 12))),
                      )
                  : onCreatedMonthsChange;
                const handleAgeMaxChange = useYearsTransferAge
                  ? (yrs: string) =>
                      onMaxCreatedMonthsChange?.(
                        yrs
                          ? String(Math.max(0, Math.round(Number(yrs) * 12)))
                          : "",
                      )
                  : onMaxCreatedMonthsChange;
                const ageUnit = useYearsTransferAge
                  ? "years ago"
                  : "months ago";
                const ageLabel = (() => {
                  const minVal = parseInt(ageDisplayValue) || 0;
                  const maxVal = ageDisplayMaxValue
                    ? parseInt(ageDisplayMaxValue)
                    : 0;
                  const hasMin = minVal > 0;
                  const hasMax = maxVal > 0 && maxVal !== minVal;
                  if (!hasMin && !hasMax) return "Created: Any time";
                  if (hasMin && hasMax)
                    return `Created: Between ${minVal} and ${maxVal} ${ageUnit}`;
                  if (hasMin) return `Created: More than ${minVal} ${ageUnit}`;
                  return `Created: Less than ${maxVal} ${ageUnit}`;
                })();
                return (
                  <View style={themedStyles.sliderContainer}>
                    <View style={themedStyles.unitToggleRow}>
                      <ButtonGroup style={themedStyles.unitToggleGroup}>
                        <Chip
                          label="Months"
                          selected={!useYearsTransferAge}
                          accessibilityRole="tab"
                          onPress={() => setUseYearsTransferAge(false)}
                        />
                        <Chip
                          label="Years"
                          selected={useYearsTransferAge}
                          accessibilityRole="tab"
                          onPress={() => setUseYearsTransferAge(true)}
                        />
                      </ButtonGroup>
                    </View>
                    <RangeSlider
                      label={ageLabel}
                      value={ageDisplayValue}
                      onValueChange={handleAgeValueChange}
                      maxValue={ageDisplayMaxValue}
                      onMaxValueChange={handleAgeMaxChange}
                      showMaxSlider={true}
                      placeholder="Months since creation"
                      min={0}
                      max={ageDisplayMax}
                      step={1}
                      unit={ageUnit}
                      narrativeMode={true}
                      showBackground={true}
                      distributionData={ageDistData}
                      onScrollDisable={onScrollDisable}
                      onScrollEnable={onScrollEnable}
                      selectedBarColour={colours.primary}
                    />
                    {ageLoading &&
                      renderSliderLoadingOverlay("Updating created range...")}
                  </View>
                );
              })()}

              <View style={themedStyles.sliderContainer}>
                <RangeSlider
                  label={(() => {
                    const minBorrows = parseInt(minCharges) || 0;
                    const maxBorrows = maxCharges ? parseInt(maxCharges) : 0;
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
                  })()}
                  value={minCharges}
                  onValueChange={onMinChargesChange}
                  maxValue={maxCharges}
                  onMaxValueChange={onMaxChargesChange}
                  showMaxSlider={true}
                  placeholder="Minimum borrows"
                  min={0}
                  max={(() => {
                    const statsMax = chargesStats?.max_charges || 50;
                    const currentMaxValue = maxCharges
                      ? parseInt(maxCharges)
                      : 0;
                    return Math.max(statsMax, currentMaxValue);
                  })()}
                  step={1}
                  unit="times"
                  narrativeMode={true}
                  showBackground={true}
                  distributionData={chargesStats?.charges_distribution || []}
                  // NEW: Pass scroll control callbacks
                  onScrollDisable={onScrollDisable}
                  onScrollEnable={onScrollEnable}
                  selectedBarColour={colours.primary}
                />
                {chargesLoading &&
                  renderSliderLoadingOverlay("Updating borrow range...")}
              </View>

              {/* Transfer Inactivity slider — with months/years toggle */}
              {(() => {
                const inactRawMax = (() => {
                  const statsMax = inactivityStats?.max_inactive_months || 36;
                  const currentMaxValue = maxInactiveMonths
                    ? parseInt(maxInactiveMonths)
                    : 0;
                  return Math.max(statsMax, currentMaxValue);
                })();
                const inactDistData = useYearsTransferInactive
                  ? groupDistributionByYear(
                      inactivityStats?.inactivity_distribution || [],
                    )
                  : inactivityStats?.inactivity_distribution || [];
                const inactDisplayMax = useYearsTransferInactive
                  ? Math.max(Math.floor(inactRawMax / 12), 1)
                  : inactRawMax;
                const inactDisplayValue = useYearsTransferInactive
                  ? String(Math.floor(Number(inactiveMonths) / 12))
                  : inactiveMonths;
                const inactDisplayMaxValue = useYearsTransferInactive
                  ? maxInactiveMonths
                    ? String(Math.floor(Number(maxInactiveMonths) / 12))
                    : undefined
                  : maxInactiveMonths;
                const handleInactValueChange = useYearsTransferInactive
                  ? (yrs: string) =>
                      onInactiveMonthsChange(
                        String(Math.max(0, Math.round(Number(yrs) * 12))),
                      )
                  : onInactiveMonthsChange;
                const handleInactMaxChange = useYearsTransferInactive
                  ? (yrs: string) =>
                      onMaxInactiveMonthsChange?.(
                        yrs
                          ? String(Math.max(0, Math.round(Number(yrs) * 12)))
                          : "",
                      )
                  : onMaxInactiveMonthsChange;
                const inactUnit = useYearsTransferInactive
                  ? "years ago"
                  : "months ago";
                const inactLabel = (() => {
                  const minVal = parseInt(inactDisplayValue) || 0;
                  const maxVal = inactDisplayMaxValue
                    ? parseInt(inactDisplayMaxValue)
                    : 0;
                  const hasMin = minVal > 0;
                  const hasMax = maxVal > 0 && maxVal !== minVal;
                  if (!hasMin && !hasMax) return "Last active: Any time";
                  if (hasMin && hasMax)
                    return `Last active: Between ${minVal} and ${maxVal} ${inactUnit}`;
                  if (hasMin)
                    return `Last active: More than ${minVal} ${inactUnit}`;
                  return `Last active: Less than ${maxVal} ${inactUnit}`;
                })();
                return (
                  <View style={themedStyles.sliderContainer}>
                    <View style={themedStyles.unitToggleRow}>
                      <ButtonGroup style={themedStyles.unitToggleGroup}>
                        <Chip
                          label="Months"
                          selected={!useYearsTransferInactive}
                          accessibilityRole="tab"
                          onPress={() => setUseYearsTransferInactive(false)}
                        />
                        <Chip
                          label="Years"
                          selected={useYearsTransferInactive}
                          accessibilityRole="tab"
                          onPress={() => setUseYearsTransferInactive(true)}
                        />
                      </ButtonGroup>
                    </View>
                    <RangeSlider
                      label={inactLabel}
                      value={inactDisplayValue}
                      onValueChange={handleInactValueChange}
                      maxValue={inactDisplayMaxValue}
                      onMaxValueChange={handleInactMaxChange}
                      showMaxSlider={true}
                      placeholder="Months inactive"
                      min={0}
                      max={inactDisplayMax}
                      step={1}
                      unit={inactUnit}
                      narrativeMode={true}
                      showBackground={true}
                      distributionData={inactDistData}
                      onScrollDisable={onScrollDisable}
                      onScrollEnable={onScrollEnable}
                      selectedBarColour={colours.primary}
                    />
                    {inactivityLoading &&
                      renderSliderLoadingOverlay("Updating activity range...")}
                  </View>
                );
              })()}
            </>
          )}
        </>
      )}
    </>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    inputGroup: {
      marginBottom: 16,
    },
    inputLabel: {
      fontSize: 14,
      fontWeight: "500",
      color: colours.text,
      marginBottom: 8,
    },
    statusToggleRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 12,
    },
    loadingContainer: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      padding: 10,
    },
    loadingText: {
      marginLeft: 10,
      fontSize: 14,
      color: colours.text,
    },
    statsInfoText: {
      fontSize: 14,
      color: colours.text,
      textAlign: "center",
      marginBottom: 10,
      fontStyle: "italic",
    },
    sliderContainer: {
      position: "relative",
      marginBottom: 10,
    },
    sliderLoadingOverlay: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor:
        Platform.OS === "web" ? "rgba(255, 255, 255, 0.7)" : "transparent",
      borderRadius: 8,
      paddingHorizontal: 12,
      zIndex: 2,
    },
    sliderLoadingCard: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      paddingVertical: 10,
      paddingHorizontal: 14,
      borderRadius: 999,
      backgroundColor:
        Platform.OS === "web" ? colours.panelBackground : colours.background,
      borderWidth: 1,
      borderColor: colours.border,
      opacity: 0.96,
    },
    sliderLoadingOverlayText: {
      fontSize: 13,
      fontWeight: "600",
      color: colours.text,
    },
    // Unit toggle (months / years) for time-based sliders
    unitToggleRow: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      justifyContent: "flex-end" as const,
      marginBottom: 6,
    },
    unitToggleGroup: {
      alignSelf: "flex-start" as const,
    },
    statsContainer: {
      backgroundColor: colours.panelBackground,
      padding: 8,
      borderRadius: 4,
      marginTop: 5,
      borderWidth: 1,
      borderColor: colours.border,
    },
    statsText: {
      fontSize: 12,
      color: colours.text,
      textAlign: "center",
    },
  });
