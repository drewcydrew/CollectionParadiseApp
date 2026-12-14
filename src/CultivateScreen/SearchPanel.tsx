import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  View,
  Text,
  ActivityIndicator,
  StyleSheet,
  Alert,
  Switch,
  Platform,
} from "react-native";
import SearchResults from "./SearchResults";
import { fetchItemsCount } from "../api/libraryCollectionStats";
import { FindStatusType } from "../api/find";
import { WeedType } from "../types/types";
import { getCollectionsInGroup } from "../utils/collectionGroupings";
import { getLibrariesInGroup } from "../utils/libraryGroupings";
import { useNavigation } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import { RootStackParamList } from "../types/types";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import { useSettings } from "../context/EndpointSettings";
import Panel from "../components/Panel";
import Button from "../components/Button";
import Chip from "../components/Chip";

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

const normalizeLocationCodes = (codes?: string | string[]): string[] => {
  const values = Array.isArray(codes) ? codes : codes ? [codes] : [];
  return [...new Set(
    values
      .flatMap((value) => String(value ?? "").split(","))
      .map((code) => code.trim())
      .filter((code) => code && code !== "NONE"),
  )];
};

interface ResultsPanelProps {
  error: string | null;
  isSearching: boolean;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  autoCollapseVersion?: number;
  libraryCode: string | string[]; // Updated to support arrays
  collectionCode: string | string[]; // Updated to support arrays
  filterType: string;
  // Individual search parameters instead of searchParams object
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
  excludedLibraryCodes?: string | string[];
  notAvailableAt?: string[];
  neverBorrowedAt?: string[];
  onResetSearch: () => void;
  mode: "weeding" | "transfer" | "find";
  itemCount?: number;
  // Bypass state props
  isFiltersBypassed?: boolean;
  isLibraryCollectionBypassed?: boolean;
  isAuthorTitleBypassed?: boolean;
  /** When true, checkout history is fetched for each book when saving a crop. */
  fetchCheckoutHistoryOnSave?: boolean;
}

const SearchPanel: React.FC<ResultsPanelProps> = React.memo(
  ({
    isSearching,
    expanded: externalExpanded,
    onExpandedChange,
    autoCollapseVersion = 0,
    libraryCode,
    collectionCode,
    filterType,
    // NEW: Destructure individual parameters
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
    maxInactiveMonths,
    maxWeedingInactiveMonths,
    maxYearsOld,
    maxWeedingCreatedYears,
    createdMonths,
    maxCreatedMonths,
    author,
    title,
    subject, // NEW: Destructure subject parameter
    bisac, // BISAC category filter
    geography, // Geographic location filter
    dei, // DEI category filter
    itemType,
    excludedLibraryCodes,
    notAvailableAt = [],
    neverBorrowedAt = [],
    onResetSearch,
    mode,
    // Destructure bypass states
    isFiltersBypassed = false,
    isLibraryCollectionBypassed = false,
    isAuthorTitleBypassed = false,
    fetchCheckoutHistoryOnSave = false,
  }) => {
    const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();

    console.log("Component rerendered:");

    // Get settings context for serverless URL
    const { serverlessUrl } = useSettings();

    const [loading, setLoading] = useState(false);
    const [count, setCount] = useState<number | null>(null);
    const [fetchError, setFetchError] = useState<string | null>(null);
    const [internalShowResults, setInternalShowResults] = useState(false);
    const showResults = externalExpanded ?? internalShowResults;
    const [showTopItems, setShowTopItems] = useState(false);
    const [topItemsCount, setTopItemsCount] = useState<10 | 20 | 100>(20);
    const [mergeCopies, setMergeCopies] = useState(true);
    const [selectedCopyCounts, setSelectedCopyCounts] = useState<number[]>([]);

    useEffect(() => {
      setInternalShowResults(false);
    }, [autoCollapseVersion]);

    const handleExpandedChange = (expanded: boolean) => {
      onExpandedChange?.(expanded);
      if (externalExpanded === undefined) {
        setInternalShowResults(expanded);
      }
    };

    // Remove all toggle-related state - these are now handled in SearchResults

    // Remove server-side counts - we'll calculate everything client-side in SearchResults
    // Remove all count state variables except the main count

    // Memoized the processed parameters to prevent unnecessary re-renders
    const memoizedParams = useMemo(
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
        maxInactiveMonths,
        maxWeedingInactiveMonths,
        maxYearsOld,
        maxWeedingCreatedYears,
        createdMonths,
        maxCreatedMonths,
        author,
        title,
        subject,
        bisac,
        geography,
        dei,
        itemType,
        excludedLibraryCodes,
        notAvailableAt,
        neverBorrowedAt,
        mode,
        serverlessUrl,
        isFiltersBypassed,
        isLibraryCollectionBypassed,
        isAuthorTitleBypassed,
        showTopItems,
        topItemsCount,
        mergeCopies,
        // Remove showOnLoanItems and showAssumedLostItems from network dependencies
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
        maxInactiveMonths,
        maxWeedingInactiveMonths,
        maxYearsOld,
        maxWeedingCreatedYears,
        createdMonths,
        maxCreatedMonths,
        author,
        title,
        subject,
        bisac,
        geography,
        dei,
        itemType,
        excludedLibraryCodes,
        notAvailableAt,
        neverBorrowedAt,
        mode,
        serverlessUrl,
        isFiltersBypassed,
        isLibraryCollectionBypassed,
        isAuthorTitleBypassed,
        showTopItems,
        topItemsCount,
        mergeCopies,
        // Remove showOnLoanItems and showAssumedLostItems from dependency array
      ],
    );

    useEffect(() => {
      // Ignore a slower, older request that finishes after a newer one
      let isCurrent = true;
      const fetchData = async () => {
        if (!serverlessUrl) {
          return;
        }

        // Aggregated mode has no count endpoint — skip the count fetch
        if (showTopItems) {
          setCount(null);
          setLoading(false);
          return;
        }

        try {
          setLoading(true);
          setFetchError(null);
          const parseNum = (val?: string) => parseInt(val || "0");
          const itemTypeCodes = itemType
            ? itemType
                .split(",")
                .map((c) => c.trim())
                .filter((c) => c !== "" && c !== "ALL_ITEM_TYPES")
            : [];

          const excludedLibraryValues = normalizeLocationCodes([
            ...normalizeLocationCodes(excludedLibraryCodes),
            ...(isLibraryCollectionBypassed
              ? []
              : normalizeLocationCodes(notAvailableAt)),
          ]);
          const excludedPreviousLibraryValues = isLibraryCollectionBypassed
            ? []
            : normalizeLocationCodes(neverBorrowedAt);

          if (mode === "weeding") {
            console.log("Fetching weeding count with params:", {
              libraryCode,
              collectionCode,
              filterType,
              threshold,
              maxThreshold,
              inactiveMonths,
              maxWeedingInactiveMonths,
              yearsOld,
              maxYearsOld,
              createdYears,
              maxWeedingCreatedYears,
              author,
              title,
              subject,
            });

            // Handle collection groups vs individual collections - updated for arrays
            let processedCollectionCode: string[] | undefined;

            if (Array.isArray(collectionCode)) {
              const validCodes = collectionCode.filter(
                (code) => code !== "ALL" && code !== "",
              );
              if (validCodes.length > 0) {
                const allCollections: string[] = [];

                validCodes.forEach((code) => {
                  if (code.startsWith("GROUP_")) {
                    const groupName = code
                      .replace("GROUP_", "")
                      .replace(/_/g, " ");
                    const collectionsInGroup = getCollectionsInGroup(groupName);
                    allCollections.push(...collectionsInGroup);
                  } else {
                    allCollections.push(code);
                  }
                });

                processedCollectionCode =
                  allCollections.length > 0 ? allCollections : undefined;
              }
            } else if (collectionCode && collectionCode !== "ALL") {
              if (collectionCode.startsWith("GROUP_")) {
                const groupName = collectionCode
                  .replace("GROUP_", "")
                  .replace(/_/g, " ");
                const collectionsInGroup = getCollectionsInGroup(groupName);
                processedCollectionCode =
                  collectionsInGroup.length > 0
                    ? collectionsInGroup
                    : undefined;
              } else {
                processedCollectionCode = [collectionCode];
              }
            }

            const weedingParams = {
              // Handle multiple library codes
              ...(Array.isArray(libraryCode) &&
                libraryCode.length > 0 && {
                  libraryCodes: libraryCode
                    .filter((code) => code !== "ALL_LIBRARIES" && code !== "")
                    .flatMap((code) =>
                      code.startsWith("GROUP_")
                        ? getLibrariesInGroup(
                            code.replace("GROUP_", "").replace(/_/g, " "),
                          )
                        : [code],
                    ),
                }),
              ...(typeof libraryCode === "string" &&
                libraryCode !== "ALL_LIBRARIES" && {
                  libraryCode,
                }),
              // Handle multiple collection codes
              ...(processedCollectionCode && {
                collectionCodes: processedCollectionCode,
              }),
              filterType: filterType as WeedType,
              // Only include threshold if it has a meaningful value
              ...(threshold &&
                threshold !== "0" && {
                  threshold: parseNum(threshold),
                }),
              // Only include maxThreshold if it has a meaningful value
              ...(maxThreshold &&
                maxThreshold !== "" && {
                  maxThreshold: parseNum(maxThreshold),
                }),
              // Only include inactiveMonths if it has a meaningful value
              ...(inactiveMonths &&
                inactiveMonths !== "0" && {
                  inactiveMonths: parseNum(inactiveMonths),
                }),
              // Add max inactive months for weeding dead filter
              ...(maxWeedingInactiveMonths &&
                maxWeedingInactiveMonths !== "" && {
                  maxWeedingInactiveMonths: parseNum(maxWeedingInactiveMonths),
                }),
              // Only include yearsOld if it has a meaningful value
              ...(yearsOld &&
                yearsOld !== "0" && {
                  yearsOld: parseNum(yearsOld),
                }),
              // Add max years old for weeding tooold filter
              ...(maxYearsOld &&
                maxYearsOld !== "" && {
                  maxYearsOld: parseNum(maxYearsOld),
                }),
              // Include createdYears (as months) if it has a meaningful value - DOA uses months
              ...(createdYears &&
                createdYears !== "0" && {
                  createdMonths: parseNum(createdYears),
                }),
              // Add max created months for weeding doa filter
              ...(maxWeedingCreatedYears &&
                maxWeedingCreatedYears !== "" && {
                  maxCreatedMonths: parseNum(maxWeedingCreatedYears),
                }),
              // Add author and title parameters
              ...(author && { author }),
              ...(title && { title }),
              // NEW: Add subject parameter for weeding mode
              ...(subject && { subject }),
              // Add BISAC filter parameter
              ...(bisac && {
                bisacCodes: bisac.split(",").filter((c) => c.trim() !== ""),
              }),
              // Add geography filter parameter
              ...(geography && {
                geographyCodes: geography
                  .split(",")
                  .filter((c) => c.trim() !== ""),
              }),
              // Add DEI filter parameter
              ...(dei && {
                deiCodes: dei.split(",").filter((c) => c.trim() !== ""),
              }),
              ...(itemTypeCodes.length > 0 && { itemTypeCodes }),
              ...(excludedLibraryValues.length > 0 && {
                excludedLibraries: [...new Set(excludedLibraryValues)],
              }),
              ...(excludedPreviousLibraryValues.length > 0 && {
                excludedPreviousLibraries: excludedPreviousLibraryValues,
              }),
              // Statuses chosen in the Library & Collection panel
              ...(statusType && statusType.length > 0 && { statusType }),
              // Add doa parameter for dead on arrival filtering
              ...(filterType === "doa" && { doa: true }),
            };

            console.log(
              "WEEDING COUNT - Final parameters for fetchItemsCount:",
              weedingParams,
            );
            console.log("WEEDING COUNT - Using serverless URL:", serverlessUrl);

            // Use fetchItemsCount instead of fetchWeedingCount - NOW USES serverlessUrl from context
            const countResponse = await fetchItemsCount(
              serverlessUrl,
              weedingParams,
            );

            console.log("WEEDING COUNT - Response received:", countResponse);

            // Only set the total count from server response for initial display
            if (isCurrent) setCount(countResponse.total);
          } else if (mode === "find") {
            // Handle collection groups vs individual collections for find mode - updated for arrays
            let processedCollectionCode: string[] | undefined;

            if (Array.isArray(collectionCode)) {
              const validCodes = collectionCode.filter(
                (code) => code !== "ALL" && code !== "",
              );
              if (validCodes.length > 0) {
                const allCollections: string[] = [];

                validCodes.forEach((code) => {
                  if (code.startsWith("GROUP_")) {
                    const groupName = code
                      .replace("GROUP_", "")
                      .replace(/_/g, " ");
                    const collectionsInGroup = getCollectionsInGroup(groupName);
                    allCollections.push(...collectionsInGroup);
                  } else {
                    allCollections.push(code);
                  }
                });

                processedCollectionCode =
                  allCollections.length > 0 ? allCollections : undefined;
              }
            } else if (collectionCode && collectionCode !== "ALL") {
              if (collectionCode.startsWith("GROUP_")) {
                const groupName = collectionCode
                  .replace("GROUP_", "")
                  .replace(/_/g, " ");
                const collectionsInGroup = getCollectionsInGroup(groupName);
                processedCollectionCode =
                  collectionsInGroup.length > 0
                    ? collectionsInGroup
                    : undefined;
              } else {
                processedCollectionCode = [collectionCode];
              }
            }

            // Keep status normalization local to the count flow so selected status
            // values always map to a valid /count status query.
            const apiStatusTypes = isFiltersBypassed
              ? undefined
              : (normalizeCountStatuses(statusType as string | string[]) ??
                "missing");

            {
              // Use fetchItemsCount for find mode - NOW USES serverlessUrl from context
              const findParams: any = {
                // Handle multiple library codes
                ...(Array.isArray(libraryCode) &&
                  libraryCode.length > 0 && {
                    libraryCodes: libraryCode
                      .filter((code) => code !== "ALL_LIBRARIES" && code !== "")
                      .flatMap((code) =>
                        code.startsWith("GROUP_")
                          ? getLibrariesInGroup(
                              code.replace("GROUP_", "").replace(/_/g, " "),
                            )
                          : [code],
                      ),
                  }),
                ...(typeof libraryCode === "string" &&
                  libraryCode !== "ALL_LIBRARIES" && {
                    libraryCode,
                  }),
                // Handle multiple collection codes
                ...(processedCollectionCode && {
                  collectionCodes: processedCollectionCode,
                }),
                // FIXED: Only include statusType if not bypassed
                ...(apiStatusTypes && { statusType: apiStatusTypes }),
                // FIXED: Only include filter parameters if not bypassed
                ...(!isFiltersBypassed &&
                  inactiveWeeks && {
                    inactiveWeeks: parseNum(inactiveWeeks),
                  }),
                ...(!isFiltersBypassed &&
                  maxInactiveWeeks && {
                    maxInactiveWeeks: parseNum(maxInactiveWeeks),
                  }),
                // Add author and title parameters for find mode (respect author/title bypass)
                ...(!isAuthorTitleBypassed && author && { author }),
                ...(!isAuthorTitleBypassed && title && { title }),
                // NEW: Add subject parameter for find mode
                ...(!isAuthorTitleBypassed && subject && { subject }),
                // Add BISAC filter parameter
                ...(bisac && {
                  bisacCodes: bisac
                    .split(",")
                    .filter((c) => c.trim() !== "" && c !== "ALL_BISAC"),
                }),
                // Add geography filter parameter
                ...(geography && {
                  geographyCodes: geography
                    .split(",")
                    .filter((c) => c.trim() !== "" && c !== "ALL_GEO"),
                }),
                // Add DEI filter parameter
                ...(dei && {
                  deiCodes: dei
                    .split(",")
                    .filter((c) => c.trim() !== "" && c !== "ALL_DEI"),
                }),
                ...(itemTypeCodes.length > 0 && { itemTypeCodes }),
                ...(excludedLibraryValues.length > 0 && {
                  excludedLibraries: [...new Set(excludedLibraryValues)],
                }),
                ...(excludedPreviousLibraryValues.length > 0 && {
                  excludedPreviousLibraries: excludedPreviousLibraryValues,
                }),
              };

              console.log(
                "FIND COUNT - Parameters for fetchItemsCount:",
                findParams,
              );
              console.log("FIND COUNT - Using serverless URL:", serverlessUrl);

              const countResponse = await fetchItemsCount(
                serverlessUrl,
                findParams,
              );

              console.log("FIND COUNT - Response received:", countResponse);

              // Only set the total count from server response for initial display
              if (isCurrent) setCount(countResponse.total);
            }
          } else {
            // Handle collection groups vs individual collections for transfer mode - updated for arrays
            let processedCollectionCode: string[] | undefined;

            if (Array.isArray(collectionCode)) {
              const validCodes = collectionCode.filter(
                (code) => code !== "ALL" && code !== "",
              );
              if (validCodes.length > 0) {
                const allCollections: string[] = [];

                validCodes.forEach((code) => {
                  if (code.startsWith("GROUP_")) {
                    const groupName = code
                      .replace("GROUP_", "")
                      .replace(/_/g, " ");
                    const collectionsInGroup = getCollectionsInGroup(groupName);
                    allCollections.push(...collectionsInGroup);
                  } else {
                    allCollections.push(code);
                  }
                });

                processedCollectionCode =
                  allCollections.length > 0 ? allCollections : undefined;
              }
            } else if (collectionCode && collectionCode !== "ALL") {
              if (collectionCode.startsWith("GROUP_")) {
                const groupName = collectionCode
                  .replace("GROUP_", "")
                  .replace(/_/g, " ");
                const collectionsInGroup = getCollectionsInGroup(groupName);
                processedCollectionCode =
                  collectionsInGroup.length > 0
                    ? collectionsInGroup
                    : undefined;
              } else {
                processedCollectionCode = [collectionCode];
              }
            }

            const transferParams = {
              // Handle multiple library codes - consistent with weeding mode (use libraryCodes array)
              ...(Array.isArray(libraryCode) &&
                libraryCode.length > 0 && {
                  libraryCodes: libraryCode
                    .filter((code) => code !== "ALL_LIBRARIES" && code !== "")
                    .flatMap((code) =>
                      code.startsWith("GROUP_")
                        ? getLibrariesInGroup(
                            code.replace("GROUP_", "").replace(/_/g, " "),
                          )
                        : [code],
                    ),
                }),
              ...(typeof libraryCode === "string" &&
                libraryCode !== "ALL_LIBRARIES" && {
                  libraryCode,
                }),
              // Handle multiple collection codes
              ...(processedCollectionCode && {
                collectionCodes: processedCollectionCode,
              }),
              ...(statusType && { statusType }),
              minCharges: parseNum(minCharges),
              ...(maxCharges && {
                maxCharges: parseNum(maxCharges),
              }),
              inactiveMonths: parseNum(inactiveMonths),
              ...(maxInactiveMonths && {
                maxInactiveMonths: parseNum(maxInactiveMonths),
              }),
              createdMonths: parseNum(createdMonths),
              ...(maxCreatedMonths && {
                maxCreatedMonths: parseNum(maxCreatedMonths),
              }),
              ...(author && { author }),
              ...(title && { title }),
              ...(subject && { subject }),
              ...(bisac && {
                bisacCodes: bisac
                  .split(",")
                  .filter((c) => c.trim() !== "" && c !== "ALL_BISAC"),
              }),
              ...(geography && {
                geographyCodes: geography
                  .split(",")
                  .filter((c) => c.trim() !== "" && c !== "ALL_GEO"),
              }),
              ...(dei && {
                deiCodes: dei
                  .split(",")
                  .filter((c) => c.trim() !== "" && c !== "ALL_DEI"),
              }),
              ...(itemTypeCodes.length > 0 && { itemTypeCodes }),
              ...(excludedLibraryValues.length > 0 && {
                excludedLibraries: [...new Set(excludedLibraryValues)],
              }),
              ...(excludedPreviousLibraryValues.length > 0 && {
                excludedPreviousLibraries: excludedPreviousLibraryValues,
              }),
            };

            console.log(
              "TRANSFER COUNT - Parameters for fetchItemsCount:",
              transferParams,
            );
            console.log(
              "TRANSFER COUNT - Using serverless URL:",
              serverlessUrl,
            );

            const countResponse = await fetchItemsCount(
              serverlessUrl,
              transferParams,
            );

            console.log("TRANSFER COUNT - Response received:", countResponse);

            if (isCurrent) setCount(countResponse.total);
          }
        } catch (error) {
          if (!isCurrent) return;
          console.error(
            `Error in SearchPanel fetchData for ${mode} mode:`,
            error,
          );
          setFetchError(error instanceof Error ? error.message : String(error));
          setCount(null);
          // Remove client-side count resets
        } finally {
          if (isCurrent) setLoading(false);
        }
      };

      // Always fetch count data, regardless of showResults state
      fetchData();
      return () => {
        isCurrent = false;
      };
    }, [memoizedParams]);

    const getModeLabel = (mode: string) =>
      ({ weeding: "weedable", find: "findable", transfer: "transferable" })[
        mode
      ] || "matching";

    const getCopyFilterLabel = () => {
      if (selectedCopyCounts.length === 0) return "All item counts";
      return selectedCopyCounts
        .slice()
        .sort((a, b) => a - b)
        .map((count) => `${count} ${count === 1 ? "item" : "items"}`)
        .join(", ");
    };

    const getFilterLabel = () => {
      if (mode === "weeding") {
        const weedingFilterLabels: Record<string, string> = {
          grubby: "Grubby (High Circulation)",
          dead: "Dead (Inactive)",
          tooold: "Too Old",
          doa: "Dead on Arrival",
        };
        return weedingFilterLabels[filterType] || filterType;
      }

      if (mode === "transfer") return "Transfer Items";

      const findStatusLabels: Record<string, string> = {
        missing: "Missing Items",
        lost: "Lost Items",
        claimed: "Claimed Lost",
        intransit: "In Transit",
      };

      const status = statusType || filterType;
      if (Array.isArray(status)) {
        return status.length === 1
          ? findStatusLabels[status[0]] || status[0]
          : `${status.length} Status Types`;
      }
      return findStatusLabels[status] || status;
    };

    // NEW: Generate results title with mode and filter information
    const getResultsTitle = () => {
      const modeLabel = mode.charAt(0).toUpperCase() + mode.slice(1);
      const filterLabel = getFilterLabel();
      return `${modeLabel} Results`;
    };

    // Use theme context instead of useColorScheme
    const { colours } = useTheme();
    const themedStyles = styles(colours);

    if (fetchError) {
      return (
        <View style={themedStyles.errorContainer}>
          <Text style={themedStyles.errorText}>Error: {fetchError}</Text>
          <Button
            label="Retry"
            icon="refresh"
            variant="primary"
            size="sm"
            onPress={onResetSearch}
          />
        </View>
      );
    }

    const getPanelSummary = () => {
      if (!showResults && !showTopItems && loading)
        return "Loading result count...";
      if (!showResults && !showTopItems && count !== null) {
        return count > 0
          ? `${count.toLocaleString()} items`
          : "No matching items found";
      }
      if (showTopItems) return "Top items";
      return undefined;
    };

    const headerActions = (
      <View style={themedStyles.groupByTitleContainer}>
        <View style={themedStyles.groupByTitleRow}>
          <Text style={themedStyles.groupByTitleLabel}>Top items</Text>
          <Switch
            style={themedStyles.groupByTitleSwitch}
            value={showTopItems}
            onValueChange={(val) => {
              setShowTopItems(val);
              setCount(null);
              if (!val) {
                setMergeCopies(true);
                setTopItemsCount(20);
              }
            }}
            trackColor={{ false: colours.border, true: colours.primary }}
            thumbColor={colours.panelBackground}
          />
        </View>
        {showTopItems && (
          <View style={themedStyles.groupByTitleSecondaryRow}>
            <Text style={themedStyles.groupByTitleLabel}>Items</Text>
            <View style={themedStyles.topItemsSelectorRow}>
              {[10, 20, 100].map((value) => (
                <Chip
                  key={value}
                  label={String(value)}
                  size="sm"
                  selected={topItemsCount === value}
                  accessibilityRole="tab"
                  onPress={() => setTopItemsCount(value as 10 | 20 | 100)}
                />
              ))}
            </View>
          </View>
        )}
        {showTopItems && (
          <View style={themedStyles.groupByTitleSecondaryRow}>
            <Text style={themedStyles.groupByTitleLabel}>Merge copies</Text>
            <Switch
              style={themedStyles.groupByTitleSwitch}
              value={mergeCopies}
              onValueChange={(val) => setMergeCopies(val)}
              trackColor={{ false: colours.border, true: colours.primary }}
              thumbColor={colours.panelBackground}
            />
          </View>
        )}
      </View>
    );

    return (
      <Panel
        collapsible
        expanded={showResults}
        onExpandedChange={handleExpandedChange}
        title={getResultsTitle()}
        summary={showResults ? undefined : getPanelSummary()}
        headerActions={headerActions}
        style={{ marginVertical: 8 }}
        contentStyle={themedStyles.expandedPanel}
        collapseAccessibilityLabel={
          showResults ? "Collapse results" : "Expand results"
        }
      >
        {showResults && (
          <>
            {showTopItems ? (
              <SearchResults
                libraryCode={libraryCode}
                collectionCode={collectionCode}
                filterType={filterType}
                threshold={threshold}
                maxThreshold={maxThreshold}
                inactiveMonths={inactiveMonths}
                yearsOld={yearsOld}
                createdYears={createdYears}
                statusType={statusType}
                inactiveWeeks={inactiveWeeks}
                maxInactiveWeeks={maxInactiveWeeks}
                minCharges={minCharges}
                maxCharges={maxCharges}
                maxInactiveMonths={maxInactiveMonths}
                maxWeedingInactiveMonths={maxWeedingInactiveMonths}
                maxYearsOld={maxYearsOld}
                maxWeedingCreatedYears={maxWeedingCreatedYears}
                createdMonths={createdMonths}
                maxCreatedMonths={maxCreatedMonths}
                author={author}
                title={title}
                subject={subject}
                bisac={bisac}
                geography={geography}
                dei={dei}
                itemType={itemType}
                excludedLibraries={excludedLibraryCodes}
                notAvailableAt={notAvailableAt}
                neverBorrowedAt={neverBorrowedAt}
                onClose={() => handleExpandedChange(false)}
                mode={mode}
                showTopItems={true}
                topItemsCount={topItemsCount}
                mergeCopies={mergeCopies}
                selectedCopyCounts={selectedCopyCounts}
                onSelectedCopyCountsChange={setSelectedCopyCounts}
                fetchCheckoutHistoryOnSave={fetchCheckoutHistoryOnSave}
              />
            ) : (
              <>
                {loading && (
                  <View style={themedStyles.searchLoadingContainer}>
                    <ActivityIndicator size="small" color={colours.text} />
                    <Text style={themedStyles.loadingText}>
                      {isSearching
                        ? `Searching for ${getModeLabel(mode)} items in '${libraryCode}'...`
                        : "Loading items..."}
                    </Text>
                  </View>
                )}

                {!loading && count !== null && (
                  <>
                    <View style={themedStyles.countTextContainer}>
                      <Text style={themedStyles.countText}>
                        {count} {count === 1 ? "result" : "results"} found (
                        {getFilterLabel()})
                      </Text>
                      {selectedCopyCounts.length > 0 && (
                        <Text style={themedStyles.countText}>
                          Copy filter: {getCopyFilterLabel()} (applies to shown
                          results)
                        </Text>
                      )}
                    </View>

                    {count > 0 && (
                      <SearchResults
                        libraryCode={libraryCode}
                        collectionCode={collectionCode}
                        filterType={filterType}
                        threshold={threshold}
                        maxThreshold={maxThreshold}
                        inactiveMonths={inactiveMonths}
                        yearsOld={yearsOld}
                        createdYears={createdYears}
                        statusType={statusType}
                        inactiveWeeks={inactiveWeeks}
                        maxInactiveWeeks={maxInactiveWeeks}
                        minCharges={minCharges}
                        maxCharges={maxCharges}
                        maxInactiveMonths={maxInactiveMonths}
                        maxWeedingInactiveMonths={maxWeedingInactiveMonths}
                        maxYearsOld={maxYearsOld}
                        maxWeedingCreatedYears={maxWeedingCreatedYears}
                        createdMonths={createdMonths}
                        maxCreatedMonths={maxCreatedMonths}
                        author={author}
                        title={title}
                        subject={subject}
                        bisac={bisac}
                        geography={geography}
                        dei={dei}
                        itemType={itemType}
                        excludedLibraries={excludedLibraryCodes}
                        notAvailableAt={notAvailableAt}
                        neverBorrowedAt={neverBorrowedAt}
                        onClose={() => handleExpandedChange(false)}
                        mode={mode}
                        selectedCopyCounts={selectedCopyCounts}
                        onSelectedCopyCountsChange={setSelectedCopyCounts}
                        fetchCheckoutHistoryOnSave={fetchCheckoutHistoryOnSave}
                      />
                    )}
                  </>
                )}
              </>
            )}
          </>
        )}
      </Panel>
    );
  },
);

// Add display name for better debugging
SearchPanel.displayName = "SearchPanel";

const isWeb = Platform.OS === "web";
const webTextSize = (baseSize: number) => {
  if (!isWeb) return baseSize;
  if (baseSize >= 16) return baseSize + 3;
  if (baseSize >= 13) return baseSize + 2;
  return baseSize + 1.5;
};

// Update styles to accept colours as a parameter
const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    searchLoadingContainer: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      padding: 16,
    },
    headerCount: {
      fontSize: webTextSize(14),
      color: colours.text,
      marginLeft: 8,
    },
    actionBar: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingVertical: isWeb ? 12 : 10,
      paddingHorizontal: isWeb ? 18 : 16,
      backgroundColor: colours.panelBackground,
      borderRadius: 4,
      marginBottom: 12,
      flexWrap: "wrap",
      rowGap: 8,
    },
    headerRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      marginBottom: 12,
    },
    groupByTitleContainer: {
      flexDirection: "row",
      alignItems: "center",
      gap: isWeb ? 10 : 6,
      flexShrink: 0,
      paddingTop: 2,
    },
    groupByTitleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: isWeb ? 10 : 6,
    },
    groupByTitleSecondaryRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: isWeb ? 10 : 6,
      marginTop: isWeb ? 6 : 4,
    },
    groupByTitleLabel: {
      fontSize: webTextSize(12),
      color: colours.idleText,
    },
    groupByTitleSwitch: {
      ...(isWeb ? { transform: [{ scale: 1.1 }] } : {}),
    },
    topItemsSelectorRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: isWeb ? 8 : 6,
      marginLeft: 4,
    },
    titleCount: {
      fontSize: webTextSize(14),
      fontWeight: "400",
      color: colours.text,
    },
    expandedToggleContainer: {
      alignItems: "flex-end",
      marginBottom: 8,
    },
    toggleRow: {
      flexDirection: "row",
      gap: 16,
    },
    toggleContainer: {
      flexDirection: "column",
      alignItems: "center",
      minWidth: 40,
      flexShrink: 0,
    },
    countTextContainer: {
      alignItems: "center",
      marginBottom: 12,
    },
    panelContainer: {
      backgroundColor: colours.panelBackground,
      padding: isWeb ? 20 : 16,
      marginVertical: 8,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      ...(Platform.OS !== "web"
        ? {
            elevation: 1,
          }
        : null),
    },
    expandedPanel: {
      paddingBottom: 8,
    },
    toggleLabel: {
      fontSize: webTextSize(9),
      marginBottom: 2,
      color: colours.text,
      textAlign: "center",
    },
    toggleCount: {
      fontSize: webTextSize(8),
      marginTop: 2,
      color: colours.text,
      textAlign: "center",
      fontWeight: "600",
    },
    loadingText: {
      marginLeft: 10,
      fontSize: webTextSize(14),
      color: colours.text,
    },
    errorContainer: {
      padding: 16,
      alignItems: "center",
    },
    errorText: {
      color: colours.text,
      marginBottom: 12,
      fontSize: webTextSize(14),
      fontWeight: "600",
      textAlign: "center",
    },
    titleContainer: {
      flexDirection: "row",
      alignItems: "flex-start",
      flex: 1,
      marginRight: 8,
    },
    sectionTitle: {
      fontSize: webTextSize(16),
      fontWeight: "600",
      color: colours.text,
      flex: 1,
      flexWrap: "wrap",
    },
    chevronIcon: {
      marginRight: 8,
      marginTop: 2,
      flexShrink: 0,
    },
    countText: {
      fontSize: webTextSize(14),
      color: colours.text,
      fontStyle: "italic",
      textAlign: "center",
      marginBottom: 12,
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
      alignSelf: "center",
      marginTop: 8,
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
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "center",
      alignItems: "center",
    },
    modalContent: {
      backgroundColor: colours.background,
      borderColor: colours.border,
      borderWidth: 1,
      borderRadius: 8,
      padding: 24,
      width: "80%",
      maxWidth: 400,
      alignItems: "center",
    },
    modalTitle: {
      fontSize: webTextSize(18),
      fontWeight: "bold",
      marginBottom: 12,
      color: colours.text,
    },
    modalText: {
      fontSize: webTextSize(16),
      marginBottom: 16,
      textAlign: "center",
      color: colours.text,
    },
    modalButtonRow: {
      flexDirection: "row",
      justifyContent: "center",
      gap: 16,
      marginTop: 8,
    },
  });

export default SearchPanel;
