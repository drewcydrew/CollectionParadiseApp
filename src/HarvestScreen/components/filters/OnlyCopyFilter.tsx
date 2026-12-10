import React, { useMemo, useCallback } from "react";
import { StyleSheet, Text, View, TouchableOpacity } from "react-native";
import { useTheme } from "../../../context/ThemeContext";
import { lightColours } from "../../../styles/colours";
import { Book } from "../../../types/types";

type CopyFilterType = "all" | "one" | "multiple";

interface OnlyCopyFilterProps {
  currentBooks: Book[];
  selectedCollections: string[];
  selectedLibraries: string[];
  selectedStatuses: string[];
  selectedLocations: string[];
  showOnlyCopyOnly: CopyFilterType;
  onShowOnlyCopyOnlyChange: (filter: CopyFilterType) => void;
  // Selection status filters
  hideFoundItems?: boolean;
  hideMissingItems?: boolean;
  hideSelectedItems?: boolean;
  hideNoStatusItems?: boolean;
  // Availability mode props
  showAvailabilityBadges?: boolean;
  isCalculatingOnlyCopy?: boolean;
}

const OnlyCopyFilter: React.FC<OnlyCopyFilterProps> = ({
  currentBooks,
  selectedCollections,
  selectedLibraries,
  selectedStatuses,
  selectedLocations,
  showOnlyCopyOnly,
  onShowOnlyCopyOnlyChange,
  hideFoundItems = false,
  hideMissingItems = false,
  hideSelectedItems = false,
  hideNoStatusItems = false,
  showAvailabilityBadges = false,
  isCalculatingOnlyCopy = false,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  // Helper function to apply selection status filters
  const applySelectionStatusFilters = useCallback(
    (books: Book[]) => {
      let filtered = books;

      if (hideFoundItems) {
        filtered = filtered.filter((book) => book.status !== "Found");
      }

      if (hideMissingItems) {
        filtered = filtered.filter((book) => book.status !== "Missing");
      }

      if (hideSelectedItems) {
        filtered = filtered.filter(
          (book) =>
            !(
              book.includeProcessing === true &&
              book.status !== "Found" &&
              book.status !== "Missing"
            ),
        );
      }

      if (hideNoStatusItems) {
        filtered = filtered.filter(
          (book) =>
            book.status === "Found" ||
            book.status === "Missing" ||
            book.includeProcessing === true,
        );
      }

      return filtered;
    },
    [hideFoundItems, hideMissingItems, hideSelectedItems, hideNoStatusItems],
  );

  // Calculate counts for each option
  const { allCount, onlyCopyCount, multipleCopyCount } = useMemo(() => {
    let books = currentBooks;

    // Apply existing filters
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
        (book) =>
          book.humeLibraryData?.item_status &&
          selectedStatuses.includes(book.humeLibraryData.item_status),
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

    // Apply selection status filters
    books = applySelectionStatusFilters(books);

    const onlyCopyBooks = books.filter((book) => book.isOnlyCopy === true);
    const multipleCopyBooks = books.filter((book) => book.isOnlyCopy === false);

    return {
      allCount: books.length,
      onlyCopyCount: onlyCopyBooks.length,
      multipleCopyCount: multipleCopyBooks.length,
    };
  }, [
    currentBooks,
    selectedCollections,
    selectedLibraries,
    selectedStatuses,
    selectedLocations,
    applySelectionStatusFilters,
  ]);

  const handleToggleOnlyCopy = useCallback(
    (filter: CopyFilterType) => {
      onShowOnlyCopyOnlyChange(filter);
    },
    [onShowOnlyCopyOnlyChange],
  );

  // Hide the filter entirely when:
  // - There are no books at all, OR
  // - Availability mode is off AND no books have ever had isOnlyCopy computed
  //   (fresh crop before the user enables availability for the first time)
  const hasAnyOnlyCopyData = onlyCopyCount > 0 || multipleCopyCount > 0;

  if (allCount === 0) return null;
  if (!showAvailabilityBadges && !hasAnyOnlyCopyData) return null;

  // Label: show "calculating..." only while availability mode is on and the
  // batch calculation is still running; otherwise show the real counts.
  const countsLabel =
    showAvailabilityBadges && isCalculatingOnlyCopy
      ? "(calculating...)"
      : hasAnyOnlyCopyData
        ? `(${onlyCopyCount} one, ${multipleCopyCount} multiple)`
        : "(calculating...)";

  return (
    <>
      <View style={themedStyles.filterSection}>
        <Text style={themedStyles.filterLabel}>Copies:</Text>
        <Text style={themedStyles.helpText}>{countsLabel}</Text>
      </View>

      <View style={themedStyles.filterButtonContainer}>
        {/* "All" filter button */}
        <TouchableOpacity
          style={[
            themedStyles.filterButton,
            showOnlyCopyOnly === "all" && themedStyles.filterButtonActive,
          ]}
          onPress={() => handleToggleOnlyCopy("all")}
        >
          <Text
            style={[
              themedStyles.filterButtonText,
              showOnlyCopyOnly === "all" && themedStyles.filterButtonTextActive,
            ]}
          >
            All ({allCount})
          </Text>
        </TouchableOpacity>

        {/* "One" filter button */}
        <TouchableOpacity
          style={[
            themedStyles.filterButton,
            showOnlyCopyOnly === "one" && themedStyles.filterButtonActive,
          ]}
          onPress={() => handleToggleOnlyCopy("one")}
        >
          <Text
            style={[
              themedStyles.filterButtonText,
              showOnlyCopyOnly === "one" && themedStyles.filterButtonTextActive,
            ]}
          >
            One ({onlyCopyCount})
          </Text>
        </TouchableOpacity>

        {/* "Multiple" filter button */}
        <TouchableOpacity
          style={[
            themedStyles.filterButton,
            showOnlyCopyOnly === "multiple" && themedStyles.filterButtonActive,
          ]}
          onPress={() => handleToggleOnlyCopy("multiple")}
        >
          <Text
            style={[
              themedStyles.filterButtonText,
              showOnlyCopyOnly === "multiple" &&
                themedStyles.filterButtonTextActive,
            ]}
          >
            Multiple ({multipleCopyCount})
          </Text>
        </TouchableOpacity>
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
      backgroundColor: colours.primary,
      borderColor: colours.primary,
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

export default OnlyCopyFilter;
