import React, { useMemo, useCallback } from "react";
import { StyleSheet, Text, View, TouchableOpacity } from "react-native";
import { useTheme } from "../../../context/ThemeContext";
import { lightColours } from "../../../styles/colours";
import { Book } from "../../../types/types";

interface SelectionStatusFiltersProps {
  currentBooks: Book[];
  selectedCollections: string[];
  selectedLibraries: string[];
  selectedStatuses: string[];
  selectedLocations: string[];
  selectedOtherCount: number;
  foundCount: number;
  missingCount: number;
  noStatusCount: number;
  showFound: boolean;
  showMissing: boolean;
  showSelected: boolean;
  showNoStatus: boolean;
  onShowFoundChange: (show: boolean) => void;
  onShowMissingChange: (show: boolean) => void;
  onShowSelectedChange: (show: boolean) => void;
  onShowNoStatusChange: (show: boolean) => void;
}

/**
 * SelectionStatusFilters Component
 *
 * Provides filtering controls for item visibility based on their selection/finding status.
 * Allows users to toggle visibility of Found, Missing, and Selected items.
 */
const SelectionStatusFilters: React.FC<SelectionStatusFiltersProps> = ({
  currentBooks,
  selectedCollections,
  selectedLibraries,
  selectedStatuses,
  selectedLocations,
  selectedOtherCount,
  foundCount,
  missingCount,
  noStatusCount,
  showFound,
  showMissing,
  showSelected,
  showNoStatus,
  onShowFoundChange,
  onShowMissingChange,
  onShowSelectedChange,
  onShowNoStatusChange,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  // Helper function to filter books based on current filter selections
  const getFilteredBooks = useCallback(() => {
    let books = currentBooks;

    if (selectedCollections.length > 0) {
      books = books.filter(
        (book) =>
          book.humeLibraryData?.item_collection &&
          selectedCollections.includes(book.humeLibraryData.item_collection),
      );
    }

    if (selectedLibraries.length > 0) {
      books = books.filter(
        (book) =>
          book.humeLibraryData?.item_library_code &&
          selectedLibraries.includes(book.humeLibraryData.item_library_code),
      );
    }

    if (selectedStatuses.length > 0) {
      books = books.filter(
        (book) => book.status && selectedStatuses.includes(book.status),
      );
    }

    if (selectedLocations.length > 0) {
      books = books.filter((book) => {
        const status = book.humeLibraryData?.item_status;
        const ON_LOAN = new Set([
          "ON-LOAN",
          "IN-TRANSIT",
          "INTRANSIT",
          "HOLDS",
        ]);
        const UNKNOWN = new Set([
          "MISSING",
          "LOST-ASSUM",
          "LOST-CLAIM",
          "AVAIL_SOON",
        ]);
        return selectedLocations.some((selectedLocation) => {
          if (selectedLocation === "On Loan")
            return status !== undefined && ON_LOAN.has(status);
          if (selectedLocation === "Unknown")
            return status !== undefined && UNKNOWN.has(status);
          return !status || (!ON_LOAN.has(status) && !UNKNOWN.has(status));
        });
      });
    }

    return books;
  }, [
    currentBooks,
    selectedCollections,
    selectedLibraries,
    selectedStatuses,
    selectedLocations,
  ]);

  // Calculate filtered counts
  const filteredCounts = useMemo(() => {
    const filtered = getFilteredBooks();

    let foundFiltered = 0;
    let missingFiltered = 0;
    let selectedFiltered = 0;
    let noStatusFiltered = 0;

    filtered.forEach((book) => {
      if (book.status === "Found") {
        foundFiltered++;
      } else if (book.status === "Missing") {
        missingFiltered++;
      } else if (book.includeProcessing === true) {
        selectedFiltered++;
      } else {
        noStatusFiltered++;
      }
    });

    return {
      found: foundFiltered,
      missing: missingFiltered,
      selected: selectedFiltered,
      noStatus: noStatusFiltered,
      total: filtered.length,
    };
  }, [getFilteredBooks]);

  // Check if any filters are relevant
  const hasRelevantFilters =
    filteredCounts.found > 0 ||
    filteredCounts.missing > 0 ||
    filteredCounts.selected > 0 ||
    filteredCounts.noStatus > 0;

  // Calculate available options count
  const availableOptionsCount = useMemo(() => {
    let count = 0;
    if (filteredCounts.found > 0) count++;
    if (filteredCounts.missing > 0) count++;
    if (filteredCounts.selected > 0) count++;
    if (filteredCounts.noStatus > 0) count++;
    return count;
  }, [filteredCounts]);

  // Calculate total count for "All" button
  const totalCount = filteredCounts.total;

  const handleShowAll = useCallback(() => {
    onShowFoundChange(true);
    onShowMissingChange(true);
    onShowSelectedChange(true);
    onShowNoStatusChange(true);
  }, [
    onShowFoundChange,
    onShowMissingChange,
    onShowSelectedChange,
    onShowNoStatusChange,
  ]);

  const allShown = showFound && showMissing && showSelected && showNoStatus;

  // Smart handlers that turn off others when in "All" mode
  const handleFoundClick = useCallback(() => {
    if (allShown) {
      // In "All" mode: turn on only Found, turn off others
      onShowFoundChange(true);
      onShowMissingChange(false);
      onShowSelectedChange(false);
      onShowNoStatusChange(false);
    } else {
      // In specific mode: toggle Found
      onShowFoundChange(!showFound);
    }
  }, [
    allShown,
    showFound,
    onShowFoundChange,
    onShowMissingChange,
    onShowSelectedChange,
    onShowNoStatusChange,
  ]);

  const handleMissingClick = useCallback(() => {
    if (allShown) {
      // In "All" mode: turn on only Missing, turn off others
      onShowFoundChange(false);
      onShowMissingChange(true);
      onShowSelectedChange(false);
      onShowNoStatusChange(false);
    } else {
      // In specific mode: toggle Missing
      onShowMissingChange(!showMissing);
    }
  }, [
    allShown,
    showMissing,
    onShowFoundChange,
    onShowMissingChange,
    onShowSelectedChange,
    onShowNoStatusChange,
  ]);

  const handleSelectedClick = useCallback(() => {
    if (allShown) {
      // In "All" mode: turn on only Selected, turn off others
      onShowFoundChange(false);
      onShowMissingChange(false);
      onShowSelectedChange(true);
      onShowNoStatusChange(false);
    } else {
      // In specific mode: toggle Selected
      onShowSelectedChange(!showSelected);
    }
  }, [
    allShown,
    showSelected,
    onShowFoundChange,
    onShowMissingChange,
    onShowSelectedChange,
    onShowNoStatusChange,
  ]);

  const handleNoStatusClick = useCallback(() => {
    if (allShown) {
      // In "All" mode: turn on only No Status, turn off others
      onShowFoundChange(false);
      onShowMissingChange(false);
      onShowSelectedChange(false);
      onShowNoStatusChange(true);
    } else {
      // In specific mode: toggle No Status
      onShowNoStatusChange(!showNoStatus);
    }
  }, [
    allShown,
    showNoStatus,
    onShowFoundChange,
    onShowMissingChange,
    onShowSelectedChange,
    onShowNoStatusChange,
  ]);

  if (!hasRelevantFilters) {
    return null;
  }

  return (
    <>
      <View style={themedStyles.filterSection}>
        <Text style={themedStyles.filterLabel}>User Status:</Text>
        <Text style={themedStyles.helpText}>
          ({availableOptionsCount} type{availableOptionsCount !== 1 ? "s" : ""}{" "}
          available)
        </Text>
      </View>

      <View style={themedStyles.filterButtonContainer}>
        {/* All button */}
        <TouchableOpacity
          style={[
            themedStyles.filterButton,
            allShown && themedStyles.filterButtonActive,
          ]}
          onPress={handleShowAll}
        >
          <Text
            style={[
              themedStyles.filterButtonText,
              allShown && themedStyles.filterButtonTextActive,
            ]}
          >
            All ({totalCount})
          </Text>
        </TouchableOpacity>

        {/* Found items button */}
        {filteredCounts.found > 0 && (
          <TouchableOpacity
            style={[
              themedStyles.filterButton,
              showFound && !allShown && themedStyles.filterButtonActive,
            ]}
            onPress={handleFoundClick}
          >
            <Text
              style={[
                themedStyles.filterButtonText,
                showFound && !allShown && themedStyles.filterButtonTextActive,
              ]}
            >
              Found ({filteredCounts.found})
            </Text>
          </TouchableOpacity>
        )}

        {/* Missing items button */}
        {filteredCounts.missing > 0 && (
          <TouchableOpacity
            style={[
              themedStyles.filterButton,
              showMissing && !allShown && themedStyles.filterButtonActive,
            ]}
            onPress={handleMissingClick}
          >
            <Text
              style={[
                themedStyles.filterButtonText,
                showMissing && !allShown && themedStyles.filterButtonTextActive,
              ]}
            >
              Missing ({filteredCounts.missing})
            </Text>
          </TouchableOpacity>
        )}

        {/* Selected items button */}
        {filteredCounts.selected > 0 && (
          <TouchableOpacity
            style={[
              themedStyles.filterButton,
              showSelected && !allShown && themedStyles.filterButtonActive,
            ]}
            onPress={handleSelectedClick}
          >
            <Text
              style={[
                themedStyles.filterButtonText,
                showSelected &&
                  !allShown &&
                  themedStyles.filterButtonTextActive,
              ]}
            >
              Selected ({filteredCounts.selected})
            </Text>
          </TouchableOpacity>
        )}

        {/* No Status items button */}
        {filteredCounts.noStatus > 0 && (
          <TouchableOpacity
            style={[
              themedStyles.filterButton,
              showNoStatus && !allShown && themedStyles.filterButtonActive,
            ]}
            onPress={handleNoStatusClick}
          >
            <Text
              style={[
                themedStyles.filterButtonText,
                showNoStatus &&
                  !allShown &&
                  themedStyles.filterButtonTextActive,
              ]}
            >
              No Status ({filteredCounts.noStatus})
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    filterSection: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 8,
      marginTop: 8,
    },
    filterLabel: {
      fontSize: 15,
      fontWeight: "600",
      color: colours.text,
    },
    helpText: {
      fontSize: 12,
      color: colours.text,
      fontStyle: "italic",
      marginLeft: 6,
      opacity: 0.7,
    },
    filterButtonContainer: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginBottom: 16,
    },
    filterButton: {
      backgroundColor: colours.background,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colours.border,
      alignItems: "center",
      marginBottom: 8,
    },
    filterButtonActive: {
      backgroundColor: colours.primary || "#0071bb",
      borderColor: colours.primary || "#0071bb",
    },
    filterButtonText: {
      fontSize: 12,
      color: colours.text,
      fontWeight: "500",
    },
    filterButtonTextActive: {
      color: "#fff",
    },
  });

export default SelectionStatusFilters;
