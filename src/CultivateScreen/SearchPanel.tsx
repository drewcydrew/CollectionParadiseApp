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
import { fetchWeedingAnyCount } from "../api/weedingSearch";
import { FindStatusType } from "../api/find";
import {
  isAnySearch,
  toFiltersParam,
  toRangeParams,
  WeedingFilter,
  WeedingMatch,
} from "./weedingFilters";
import { describeWeedingFilters } from "./cultivateUtils";
import { useNavigation } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import { RootStackParamList } from "../types/types";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import { useSettings } from "../context/EndpointSettings";
import Panel from "../components/Panel";
import Button from "../components/Button";
import Chip from "../components/Chip";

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
  /** Weeding filters to apply; empty when bypassed. */
  filters: WeedingFilter[];
  match: WeedingMatch;
  statusType?: FindStatusType[];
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
  itemCount?: number;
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
    filters,
    match,
    statusType,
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
    fetchCheckoutHistoryOnSave = false,
  }) => {
    const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();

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
        filters,
        match,
        statusType,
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
        serverlessUrl,
        showTopItems,
        topItemsCount,
        mergeCopies,
        // Remove showOnLoanItems and showAssumedLostItems from network dependencies
      }),
      [
        libraryCode,
        collectionCode,
        filters,
        match,
        statusType,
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
        serverlessUrl,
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

          // Groups stay as GROUP_ values here; fetchItemsCount sends them as groups.
          const collectionCodes = (
            Array.isArray(collectionCode) ? collectionCode : [collectionCode]
          ).filter((code) => code && code !== "ALL");
          const processedCollectionCode =
            collectionCodes.length > 0 ? collectionCodes : undefined;

          if (isAnySearch(filters, match)) {
            const total = await fetchWeedingAnyCount(serverlessUrl, {
              filters: toFiltersParam(filters),
              libraryCode,
              collectionCode,
              excludedLibraries: excludedLibraryValues,
              excludedPreviousLibraries: excludedPreviousLibraryValues,
              author,
              title,
              subject,
              bisac,
              geography,
              dei,
              itemType: itemTypeCodes,
              status: statusType,
            });
            if (isCurrent) setCount(total);
            return;
          }

          const splitCodes = (value?: string) =>
            (value ?? "").split(",").filter((code) => code.trim() !== "");

          // Library groups and "all" values are resolved by fetchItemsCount
          const countResponse = await fetchItemsCount(serverlessUrl, {
            libraryCodes: Array.isArray(libraryCode)
              ? libraryCode
              : [libraryCode],
            ...(processedCollectionCode && {
              collectionCodes: processedCollectionCode,
            }),
            ...toRangeParams(filters),
            ...(statusType && statusType.length > 0 && { statusType }),
            author,
            title,
            subject,
            bisacCodes: splitCodes(bisac),
            geographyCodes: splitCodes(geography),
            deiCodes: splitCodes(dei),
            itemTypeCodes,
            excludedLibraries: excludedLibraryValues,
            excludedPreviousLibraries: excludedPreviousLibraryValues,
          });

          if (isCurrent) setCount(countResponse.total);
        } catch (error) {
          if (!isCurrent) return;
          console.error("Error fetching the results count:", error);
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

    const getCopyFilterLabel = () => {
      if (selectedCopyCounts.length === 0) return "All item counts";
      return selectedCopyCounts
        .slice()
        .sort((a, b) => a - b)
        .map((count) => `${count} ${count === 1 ? "item" : "items"}`)
        .join(", ");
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
        title="Weeding Results"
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
                filters={filters}
                match={match}
                statusType={statusType}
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
                        ? `Searching for weedable items in '${libraryCode}'...`
                        : "Loading items..."}
                    </Text>
                  </View>
                )}

                {!loading && count !== null && (
                  <>
                    <View style={themedStyles.countTextContainer}>
                      <Text style={themedStyles.countText}>
                        {count} {count === 1 ? "result" : "results"} found (
                        {describeWeedingFilters(filters, match) || "no filters"})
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
                        filters={filters}
                        match={match}
                        statusType={statusType}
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
