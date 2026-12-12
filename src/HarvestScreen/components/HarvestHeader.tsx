import React, { useMemo } from "react";
import {
  StyleSheet,
  Text,
  View,
  Dimensions,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import { useCropState } from "../../context/crop/CropContext";
import { lightColours } from "../../styles/colours";
import { Book } from "../../types/types";
import type { ViewMode } from "./ViewModeTabBar";
import Button, { IconButton } from "../../components/Button";
import ButtonGroup from "../../components/ButtonGroup";
import Chip from "../../components/Chip";

type SortOption =
  | "none"
  | "checkouts"
  | "activity"
  | "created"
  | "call_no"
  | "item_status"
  | "only_copy"
  | "availability"
  | "previously_at"
  | "item_type"
  | "author"
  | "title"
  | "library"
  | "collection"
  | "barcode"
  | "notes";
type SortDirection = "asc" | "desc";

interface HarvestHeaderProps {
  /** Number of books currently visible after all filters are applied (scalar — does not cause remounts). */
  filteredBookCount: number;
  // Filter state
  selectedCollections?: string[];
  onCollectionFilterChange?: (collections: string[]) => void;
  selectedLibraries?: string[];
  onLibraryFilterChange?: (libraries: string[]) => void;
  selectedStatuses?: string[];
  onStatusFilterChange?: (statuses: string[]) => void;
  selectedLocations?: string[];
  onLocationFilterChange?: (locations: string[]) => void;
  filterText?: string;
  onFilterTextChange?: (text: string) => void;
  sortBy?: SortOption;
  setSortBy?: (sortBy: SortOption) => void;
  sortDirection?: SortDirection;
  setSortDirection?: (direction: SortDirection) => void;
  // Selection actions
  onSelectVisible?: () => void;
  onDeselectVisible?: () => void;
  allVisibleSelected?: boolean;
  onSelectAll?: () => void;
  onDeselectAll?: () => void;
  onDeleteSelected?: () => void;
  onDeleteDuplicates?: () => void;
  selectedCount?: number;
  selectedOtherCount?: number;
  onGetMetadata?: () => void;
  isLoadingMetadata?: boolean;
  onGetCheckoutHistory?: () => void;
  isLoadingCheckoutHistory?: boolean;
  onGetTitleCheckoutHistory?: () => void;
  isLoadingTitleCheckoutHistory?: boolean;
  onGetAuthorCheckoutHistory?: () => void;
  isLoadingAuthorCheckoutHistory?: boolean;
  onCreateCrop?: () => void;
  isExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  showSelectedItems?: boolean;
  onShowSelectedItemsChange?: (show: boolean) => void;
  // NEW: Hide found/missing/selected filter props
  hideFoundItems?: boolean;
  onHideFoundItemsChange?: (hide: boolean) => void;
  hideMissingItems?: boolean;
  onHideMissingItemsChange?: (hide: boolean) => void;
  hideSelectedItems?: boolean;
  onHideSelectedItemsChange?: (hide: boolean) => void;
  hideNoStatusItems?: boolean;
  onHideNoStatusItemsChange?: (hide: boolean) => void;
  // NEW: Only Copy filter props
  showOnlyCopyOnly?: "all" | "one" | "multiple";
  onShowOnlyCopyOnlyChange?: (filter: "all" | "one" | "multiple") => void;
  viewMode?: ViewMode;
  onViewModeChange?: (mode: ViewMode) => void;
  // Availability mode — controls whether the copy filter shows a calculating state
  showAvailabilityBadges?: boolean;
  isCalculatingOnlyCopy?: boolean;
  // Excel-style per-column table filters (Title/Author/Call No./Location/Library/Barcode)
  columnFilterValues?: Partial<
    Record<
      | "author"
      | "title"
      | "call_no"
      | "item_status"
      | "only_copy"
      | "availability"
      | "previously_at"
      | "item_type"
      | "checkouts"
      | "library"
      | "barcode"
      | "notes",
      string[]
    >
  >;
  onClearColumnFilters?: () => void;
}

/**
 * HarvestHeader Component
 *
 * Collapsible header component that provides:
 * - Book count display
 * - Essential action buttons (always visible)
 * - Text search functionality
 * - Collapsible collection and library filtering sections
 * - Status filtering for Found/Lost/Unknown books
 * - Location filtering for item status
 * - Sorting controls for various book properties
 * - Separate cover and metadata lookup functionality
 * - Delete duplicates functionality
 */
const HarvestHeader: React.FC<HarvestHeaderProps> = ({
  filteredBookCount,
  selectedCollections = [],
  onCollectionFilterChange,
  selectedLibraries = [],
  onLibraryFilterChange,
  selectedStatuses = [],
  onStatusFilterChange = () => {},
  selectedLocations = [],
  onLocationFilterChange = () => {},
  filterText = "",
  onFilterTextChange = () => {},
  sortBy = "none",
  setSortBy = () => {},
  sortDirection = "desc",
  setSortDirection = () => {},
  onSelectVisible,
  onDeselectVisible,
  allVisibleSelected = false,
  onSelectAll,
  onDeselectAll,
  onDeleteSelected,
  onDeleteDuplicates,
  selectedCount = 0,
  selectedOtherCount = 0,
  onGetMetadata,
  isLoadingMetadata = false,
  onGetCheckoutHistory,
  isLoadingCheckoutHistory = false,
  onGetTitleCheckoutHistory,
  isLoadingTitleCheckoutHistory = false,
  onGetAuthorCheckoutHistory,
  isLoadingAuthorCheckoutHistory = false,
  onCreateCrop,
  isExpanded: externalIsExpanded,
  onExpandedChange,
  showSelectedItems = true,
  onShowSelectedItemsChange,
  // NEW: Hide found/missing/selected filter props
  hideFoundItems = false,
  onHideFoundItemsChange,
  hideMissingItems = false,
  onHideMissingItemsChange,
  hideSelectedItems = false,
  onHideSelectedItemsChange,
  hideNoStatusItems = false,
  onHideNoStatusItemsChange,
  // NEW: Only Copy filter props
  showOnlyCopyOnly = "all",
  onShowOnlyCopyOnlyChange,
  viewMode = "list",
  onViewModeChange,
  showAvailabilityBadges = false,
  isCalculatingOnlyCopy = false,
  columnFilterValues = {},
  onClearColumnFilters,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  // Read the full (unfiltered) book list from context — this does NOT change on
  // every filter interaction, so useMemos inside won't fire unnecessarily.
  const { localBooks: currentBooks } = useCropState();

  const screenWidth = Dimensions.get("window").width;
  const isNarrowScreen = screenWidth < 400;

  // Memoize expensive calculations
  const {
    hasMultipleCollections,
    hasMultipleLibraries,
    hasStatusData,
    hasLocationData,
    foundBooksCount, // NEW: Count of found books
    missingBooksCount, // NEW: Count of missing books
  } = useMemo(() => {
    const collections = new Set<string>();
    const libraries = new Set<string>();
    const statuses = new Set<string>();
    const locations = new Set<string>();

    // NEW: Count found and missing books
    let foundCount = 0;
    let missingCount = 0;

    currentBooks.forEach((book) => {
      if (book.humeLibraryData?.item_collection) {
        collections.add(book.humeLibraryData.item_collection);
      }
      if (book.humeLibraryData?.item_library_code) {
        libraries.add(book.humeLibraryData.item_library_code);
      }
      if (book.status) {
        statuses.add(book.status);
        // NEW: Count status occurrences
        if (book.status === "Found") {
          foundCount++;
        } else if (book.status === "Missing") {
          missingCount++;
        }
      }
      if (book.humeLibraryData?.item_status) {
        locations.add(book.humeLibraryData.item_status);
      }
    });

    return {
      hasMultipleCollections: collections.size > 1,
      hasMultipleLibraries: libraries.size > 1,
      hasStatusData: statuses.size > 0,
      hasLocationData: locations.size > 0,
      foundBooksCount: foundCount, // NEW: Return found count
      missingBooksCount: missingCount, // NEW: Return missing count
    };
  }, [currentBooks]);

  // Check if we have active filters
  const hasActiveFilters =
    selectedCollections.length > 0 ||
    selectedLibraries.length > 0 ||
    selectedStatuses.length > 0 ||
    selectedLocations.length > 0 ||
    sortBy !== "none" ||
    filterText !== "" ||
    showOnlyCopyOnly !== "all" || // NEW: Include only copy filter
    hideFoundItems || // NEW: Include hide filters
    hideMissingItems || // NEW: Include hide filters
    hideSelectedItems || // NEW: Include hide selected filter
    hideNoStatusItems || // NEW: Include hide no status filter
    Object.values(columnFilterValues).some((v) => v && v.length > 0); // Excel-style column filters

  // Memoize header summary
  const headerSummary = useMemo(() => {
    const parts = [];
    parts.push(
      `${filteredBookCount} book${filteredBookCount !== 1 ? "s" : ""} displayed`,
    );

    if (filterText) {
      parts.push(`Search: "${filterText}"`);
    }
    if (selectedCollections.length > 0) {
      parts.push(
        `${selectedCollections.length} collection${
          selectedCollections.length !== 1 ? "s" : ""
        } filtered`,
      );
    }
    if (selectedLibraries.length > 0) {
      parts.push(
        `${selectedLibraries.length} librar${
          selectedLibraries.length !== 1 ? "ies" : "y"
        } filtered`,
      );
    }
    if (selectedStatuses.length > 0) {
      parts.push(
        `${selectedStatuses.length} status${
          selectedStatuses.length !== 1 ? "es" : ""
        } filtered`,
      );
    }
    if (selectedLocations.length > 0) {
      parts.push(
        `${selectedLocations.length} location${
          selectedLocations.length !== 1 ? "s" : ""
        } filtered`,
      );
    }
    if (showOnlyCopyOnly === "one") {
      parts.push("One copy items");
    } else if (showOnlyCopyOnly === "multiple") {
      parts.push("Multiple copy items");
    }

    // NEW: Add hide filter information to summary
    if (hideFoundItems) {
      parts.push("Found items hidden");
    }
    if (hideMissingItems) {
      parts.push("Missing items hidden");
    }
    if (hideSelectedItems) {
      parts.push("Selected items hidden");
    }

    if (sortBy !== "none") {
      const sortTypes = {
        checkouts: "Checkouts",
        activity: "Last Activity",
        created: "Creation Date",
        call_no: "Call Number",
        item_status: "Status",
        only_copy: "Only Copy",
        availability: "Available At",
        previously_at: "Previously At",
        item_type: "Item Type",
        author: "Author",
        title: "Title",
        library: "Library",
        collection: "Collection",
        barcode: "Barcode",
        notes: "Notes",
      };

      const directionLabel =
        sortBy === "call_no" ||
        sortBy === "item_status" ||
        sortBy === "only_copy" ||
        sortBy === "item_type" ||
        sortBy === "author" ||
        sortBy === "title" ||
        sortBy === "library" ||
        sortBy === "collection" ||
        sortBy === "barcode" ||
        sortBy === "notes"
          ? sortDirection === "asc"
            ? "A→Z"
            : "Z→A"
          : sortDirection === "asc"
            ? "Ascending"
            : "Descending";

      parts.push(`Sorted by: ${sortTypes[sortBy]} (${directionLabel})`);
    }

    return parts.join(" • ");
  }, [
    filteredBookCount,
    filterText,
    selectedCollections.length,
    selectedLibraries.length,
    selectedStatuses.length,
    selectedLocations.length,
    showOnlyCopyOnly,
    hideFoundItems, // NEW: Include in dependencies
    hideMissingItems, // NEW: Include in dependencies
    hideSelectedItems, // NEW: Include in dependencies
    sortBy,
    sortDirection,
  ]);

  // Calculate duplicate count
  const duplicateCount = useMemo(() => {
    const selectedBooks = currentBooks.filter(
      (book) => !book.deleted && book.includeProcessing === true,
    );

    if (selectedBooks.length === 0) return 0;

    const uniqueBooks = new Map<string, boolean>();
    let duplicates = 0;

    selectedBooks.forEach((book) => {
      const author = (book.Author || book.humeLibraryData?.catalog_author || "")
        .trim()
        .toLowerCase();
      const title = (book.Title || book.humeLibraryData?.catalog_title || "")
        .trim()
        .toLowerCase();
      const uniqueKey = `${author}|||${title}`;

      if (uniqueBooks.has(uniqueKey)) {
        duplicates++;
      } else {
        uniqueBooks.set(uniqueKey, true);
      }
    });

    return duplicates;
  }, [currentBooks]);

  const isLoadingAnyCheckoutHistory =
    isLoadingCheckoutHistory ||
    isLoadingTitleCheckoutHistory ||
    isLoadingAuthorCheckoutHistory;

  return (
    <View style={themedStyles.headerContainer}>
      <View style={themedStyles.headerRow}>
        <View style={themedStyles.titleAndButtonsContainer}>
          <View style={themedStyles.titleRow}>
            <View style={themedStyles.headerTitleContainer}>
              <Text
                style={themedStyles.headerTitle}
                numberOfLines={isNarrowScreen ? 2 : 1}
                ellipsizeMode="tail"
              >
                {headerSummary}
              </Text>
            </View>

            {hasActiveFilters && (
              <IconButton
                icon="close"
                accessibilityLabel="Clear all Harvest filters"
                size="sm"
                variant="ghost"
                onPress={() => {
                  onCollectionFilterChange?.([]);
                  onLibraryFilterChange?.([]);
                  onStatusFilterChange?.([]);
                  onLocationFilterChange?.([]);
                  setSortBy("none");
                  onFilterTextChange("");
                  onShowOnlyCopyOnlyChange?.("all");
                  onHideFoundItemsChange?.(false);
                  onHideMissingItemsChange?.(false);
                  onHideSelectedItemsChange?.(false);
                  onHideNoStatusItemsChange?.(false);
                  onClearColumnFilters?.();
                }}
              />
            )}
          </View>

          <ButtonGroup style={themedStyles.modeTabsRow}>
            {(
              [
                { key: "list", label: "List", icon: "list" },
                { key: "gallery", label: "Gallery", icon: "grid" },
                { key: "charts", label: "Charts", icon: "stats-chart" },
                // { key: "scorecard", label: "Scorecard", icon: "ribbon" },
              ] as const
            ).map((modeOption) => {
              const isActive = viewMode === modeOption.key;
              return (
                <Chip
                  key={modeOption.key}
                  label={modeOption.label}
                  icon={modeOption.icon}
                  size="sm"
                  selected={isActive}
                  accessibilityRole="tab"
                  style={themedStyles.modeTab}
                  onPress={() => onViewModeChange?.(modeOption.key)}
                />
              );
            })}
          </ButtonGroup>

          <View
            style={[
              themedStyles.buttonRow,
              isNarrowScreen && themedStyles.buttonRowNarrow,
            ]}
          >
            {onGetMetadata && selectedCount > 0 && (
              <Button
                label={
                  isLoadingMetadata
                    ? "Getting..."
                    : `Get Metadata (${selectedCount})`
                }
                icon={isLoadingMetadata ? "sync" : "library-outline"}
                variant="neutral"
                size="sm"
                loading={isLoadingMetadata}
                fullWidth
                style={[
                  themedStyles.actionButton,
                  isNarrowScreen && themedStyles.actionButtonNarrow,
                ]}
                onPress={onGetMetadata}
                disabled={isLoadingMetadata}
              />
            )}

            {onGetCheckoutHistory && selectedCount > 0 && (
              <Button
                label={
                  isLoadingCheckoutHistory
                    ? "Fetching..."
                    : `Item History (${selectedCount})`
                }
                icon={isLoadingCheckoutHistory ? "sync" : "time-outline"}
                variant="neutral"
                size="sm"
                loading={isLoadingCheckoutHistory}
                fullWidth
                style={[
                  themedStyles.actionButton,
                  isNarrowScreen && themedStyles.actionButtonNarrow,
                ]}
                onPress={onGetCheckoutHistory}
                disabled={isLoadingAnyCheckoutHistory}
              />
            )}

            {onGetTitleCheckoutHistory && selectedCount > 0 && (
              <Button
                label={
                  isLoadingTitleCheckoutHistory
                    ? "Fetching..."
                    : `Title History (${selectedCount})`
                }
                icon={isLoadingTitleCheckoutHistory ? "sync" : "time-outline"}
                variant="neutral"
                size="sm"
                loading={isLoadingTitleCheckoutHistory}
                fullWidth
                style={[
                  themedStyles.actionButton,
                  isNarrowScreen && themedStyles.actionButtonNarrow,
                ]}
                onPress={onGetTitleCheckoutHistory}
                disabled={isLoadingAnyCheckoutHistory}
              />
            )}

            {onGetAuthorCheckoutHistory && selectedCount > 0 && (
              <Button
                label={
                  isLoadingAuthorCheckoutHistory
                    ? "Fetching..."
                    : `Author History (${selectedCount})`
                }
                icon={isLoadingAuthorCheckoutHistory ? "sync" : "time-outline"}
                variant="neutral"
                size="sm"
                loading={isLoadingAuthorCheckoutHistory}
                fullWidth
                style={[
                  themedStyles.actionButton,
                  isNarrowScreen && themedStyles.actionButtonNarrow,
                ]}
                onPress={onGetAuthorCheckoutHistory}
                disabled={isLoadingAnyCheckoutHistory}
              />
            )}

            {onCreateCrop && selectedCount > 0 && (
              <Button
                label={`Create New (${selectedCount})`}
                icon="add-circle-outline"
                variant="neutral"
                size="sm"
                fullWidth
                style={[
                  themedStyles.actionButton,
                  isNarrowScreen && themedStyles.actionButtonNarrow,
                ]}
                onPress={onCreateCrop}
              />
            )}

            {selectedCount > 0 && onDeleteDuplicates && duplicateCount > 0 && (
              <Button
                label={`Remove Duplicates (${duplicateCount})`}
                icon="copy-outline"
                variant="destructive"
                size="sm"
                fullWidth
                style={[
                  themedStyles.actionButton,
                  isNarrowScreen && themedStyles.actionButtonNarrow,
                ]}
                onPress={onDeleteDuplicates}
              />
            )}
          </View>
        </View>
      </View>
    </View>
  );
};

// Significantly reduced and consolidated styles
const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    headerContainer: {
      marginHorizontal: 16,
      marginVertical: 6,
      borderRadius: 12,
      ...(Platform.OS !== "web"
        ? {
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.1,
            shadowRadius: 4,
            elevation: 2,
          }
        : null),
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
      overflow: "hidden",
      position: "relative",
    },
    settingsButton: {
      position: "absolute",
      right: 12,
      top: 12,
      zIndex: 2,
      padding: 6,
      borderRadius: 999,
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
    },
    modalBackdrop: {
      flex: 1,
      justifyContent: "center",
      backgroundColor: "rgba(0,0,0,0.45)",
      paddingHorizontal: 20,
    },
    modalCard: {
      backgroundColor: colours.panelBackground,
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
      borderColor: colours.border,
    },
    modalHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 8,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: "700",
      color: colours.text,
    },
    modalSubtitle: {
      fontSize: 13,
      color: colours.textSecondary,
      marginBottom: 12,
    },
    cardPanel: {
      backgroundColor: colours.background,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colours.border,
      overflow: "hidden",
    },
    optionRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 12,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    optionTextWrap: {
      flex: 1,
      marginRight: 12,
    },
    optionLabel: {
      color: colours.text,
      fontSize: 15,
      fontWeight: "600",
    },
    optionDescription: {
      color: colours.textSecondary,
      fontSize: 12,
      marginTop: 2,
    },
    headerRow: {
      paddingHorizontal: 16,
      paddingVertical: 14,
    },
    titleAndButtonsContainer: {
      gap: 12,
    },
    titleRow: {
      flexDirection: "row",
      alignItems: "center",
    },
    chevron: {
      marginRight: 10,
      color: colours.text,
      flexShrink: 0,
    },
    headerTitleContainer: {
      flex: 1,
      flexShrink: 1,
      marginRight: 10,
    },
    headerTitle: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.text,
      lineHeight: 20,
    },
    modeTabsRow: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 8,
    },
    modeTab: {
      flex: 1,
    },
    buttonRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      flexWrap: "wrap",
    },
    buttonRowNarrow: {
      gap: 4,
    },
    actionButton: {
      flex: 1,
      minWidth: 0,
    },
    actionButtonNarrow: {
      paddingHorizontal: 8,
      minWidth: 90,
    },
    expandedContent: {
      maxHeight: 210, // Limit height to make it scrollable
      borderTopWidth: 1,
      borderTopColor: colours.border,
    },
    expandedContentContainer: {
      padding: 16,
      paddingTop: 12,
    },
    clearAllButton: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colours.background,
      paddingVertical: 4,
      paddingHorizontal: 8,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colours.border,
    },
    clearAllButtonText: {
      color: colours.text,
      fontSize: 12,
      fontWeight: "500",
    },

    // NEW: Show selected items button
    showSelectedButton: {
      // Styles handled by parent container
    },

    // KEPT: Selection checkbox styles for top-right corner
    checkboxContainer: {
      position: "absolute",
      top: 8,
      right: 8,
      flexDirection: "row",
      alignItems: "center",
    },
    checkboxLabel: {
      color: colours.text,
      fontSize: 12,
      marginLeft: 4,
    },

    // NEW: Hide button styles - less prominent for display-only buttons
    hideButton: {
      opacity: 0.8,
    },
    hideButtonText: {
      fontWeight: "500", // Less bold than action buttons (600)
    },
    hideButtonActive: {
      backgroundColor: colours.background,
      opacity: 0.7,
    },
  });

export default React.memo(HarvestHeader);
