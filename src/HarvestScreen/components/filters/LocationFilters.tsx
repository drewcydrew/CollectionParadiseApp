import React, { useMemo, useCallback } from "react";
import { StyleSheet, Text, View, TouchableOpacity } from "react-native";
import { useTheme } from "../../../context/ThemeContext";
import { lightColours } from "../../../styles/colours";
import { Book } from "../../../types/types";

interface LocationFiltersProps {
  currentBooks: Book[];
  selectedCollections: string[];
  selectedLibraries: string[];
  selectedStatuses: string[];
  selectedLocations: string[];
  onLocationFilterChange: (locations: string[]) => void;
  hasLocationData: boolean;
  // Selection status filters
  hideFoundItems?: boolean;
  hideMissingItems?: boolean;
  hideSelectedItems?: boolean;
  hideNoStatusItems?: boolean;
  showOnlyCopyOnly?: "all" | "one" | "multiple";
}

const LocationFilters: React.FC<LocationFiltersProps> = ({
  currentBooks,
  selectedCollections,
  selectedLibraries,
  selectedStatuses,
  selectedLocations,
  onLocationFilterChange,
  hasLocationData,
  hideFoundItems = false,
  hideMissingItems = false,
  hideSelectedItems = false,
  hideNoStatusItems = false,
  showOnlyCopyOnly = "all",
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

  // Statuses that belong to each named group
  const ON_LOAN_STATUSES = new Set([
    "ON-LOAN",
    "IN-TRANSIT",
    "INTRANSIT",
    "HOLDS",
  ]);
  const UNKNOWN_STATUSES = new Set([
    "MISSING",
    "LOST-ASSUM",
    "LOST-CLAIM",
    "AVAIL_SOON",
  ]);

  /** Returns true when an item_status belongs to the "On Shelf" group (i.e. not on-loan, not unknown). */
  const isOnShelfStatus = (status: string | undefined): boolean =>
    !status || (!ON_LOAN_STATUSES.has(status) && !UNKNOWN_STATUSES.has(status));

  const locationOptions = useMemo(() => {
    const booksToConsider = (() => {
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
          (book) =>
            book.humeLibraryData?.item_status &&
            selectedStatuses.includes(book.humeLibraryData.item_status),
        );
      }

      return books;
    })();

    let hasOnLoan = false;
    let hasUnknown = false;
    let hasOnShelf = false;

    booksToConsider.forEach((book) => {
      const status = book.humeLibraryData?.item_status;
      if (status && ON_LOAN_STATUSES.has(status)) {
        hasOnLoan = true;
      } else if (status && UNKNOWN_STATUSES.has(status)) {
        hasUnknown = true;
      } else {
        hasOnShelf = true;
      }
    });

    const result: string[] = [];
    if (hasOnLoan) result.push("On Loan");
    if (hasUnknown) result.push("Unknown");
    if (hasOnShelf) result.push("On Shelf");
    return result;
  }, [currentBooks, selectedCollections, selectedLibraries, selectedStatuses]);

  const handleLocationToggle = useCallback(
    (location: string) => {
      if (selectedLocations.includes(location)) {
        onLocationFilterChange(selectedLocations.filter((l) => l !== location));
      } else {
        onLocationFilterChange([...selectedLocations, location]);
      }
    },
    [selectedLocations, onLocationFilterChange],
  );

  const handleSelectAllLocations = useCallback(() => {
    onLocationFilterChange([]);
  }, [onLocationFilterChange]);

  if (!hasLocationData) return null;

  return (
    <>
      <View style={themedStyles.filterSection}>
        <Text style={themedStyles.filterLabel}>Location:</Text>
        <Text style={themedStyles.helpText}>
          ({locationOptions.length} location
          {locationOptions.length !== 1 ? "s" : ""} available)
        </Text>
      </View>

      <View style={themedStyles.filterButtonContainer}>
        {/* "All" filter button */}
        <TouchableOpacity
          style={[
            themedStyles.filterButton,
            selectedLocations.length === 0 && themedStyles.filterButtonActive,
          ]}
          onPress={handleSelectAllLocations}
        >
          <Text
            style={[
              themedStyles.filterButtonText,
              selectedLocations.length === 0 &&
                themedStyles.filterButtonTextActive,
            ]}
          >
            All (
            {(() => {
              let books = currentBooks;
              if (selectedCollections.length > 0) {
                books = books.filter(
                  (book) =>
                    book.humeLibraryData?.item_collection &&
                    selectedCollections.includes(
                      book.humeLibraryData.item_collection,
                    ),
                );
              }
              if (selectedLibraries.length > 0) {
                books = books.filter(
                  (book) =>
                    book.humeLibraryData?.item_library_code &&
                    selectedLibraries.includes(
                      book.humeLibraryData.item_library_code,
                    ),
                );
              }
              if (selectedStatuses.length > 0) {
                books = books.filter(
                  (book) =>
                    book.humeLibraryData?.item_status &&
                    selectedStatuses.includes(book.humeLibraryData.item_status),
                );
              }
              // Apply selection status filters
              books = applySelectionStatusFilters(books);
              if (showOnlyCopyOnly === "one")
                books = books.filter((b) => b.isOnlyCopy === true);
              else if (showOnlyCopyOnly === "multiple")
                books = books.filter((b) => b.isOnlyCopy === false);
              return books.length;
            })()}
            )
          </Text>
        </TouchableOpacity>

        {/* Individual location filter buttons */}
        {locationOptions.map((location) => {
          const isSelected =
            selectedLocations.length === 0 ||
            selectedLocations.includes(location);

          const count = (() => {
            let books = currentBooks;

            if (selectedCollections.length > 0) {
              books = books.filter(
                (book) =>
                  book.humeLibraryData?.item_collection &&
                  selectedCollections.includes(
                    book.humeLibraryData.item_collection,
                  ),
              );
            }

            if (selectedLibraries.length > 0) {
              books = books.filter(
                (book) =>
                  book.humeLibraryData?.item_library_code &&
                  selectedLibraries.includes(
                    book.humeLibraryData.item_library_code,
                  ),
              );
            }

            if (selectedStatuses.length > 0) {
              books = books.filter(
                (book) =>
                  book.humeLibraryData?.item_status &&
                  selectedStatuses.includes(book.humeLibraryData.item_status),
              );
            }

            // Apply selection status filters
            books = applySelectionStatusFilters(books);
            if (showOnlyCopyOnly === "one")
              books = books.filter((b) => b.isOnlyCopy === true);
            else if (showOnlyCopyOnly === "multiple")
              books = books.filter((b) => b.isOnlyCopy === false);

            if (location === "On Loan") {
              return books.filter((book) => {
                const status = book.humeLibraryData?.item_status;
                return status !== undefined && ON_LOAN_STATUSES.has(status);
              }).length;
            } else if (location === "Unknown") {
              return books.filter((book) => {
                const status = book.humeLibraryData?.item_status;
                return status !== undefined && UNKNOWN_STATUSES.has(status);
              }).length;
            } else {
              // On Shelf
              return books.filter((book) =>
                isOnShelfStatus(book.humeLibraryData?.item_status),
              ).length;
            }
          })();

          // Hide options with 0 count
          if (count === 0) return null;

          return (
            <TouchableOpacity
              key={location}
              style={[
                themedStyles.filterButton,
                isSelected &&
                  selectedLocations.length > 0 &&
                  themedStyles.filterButtonActive,
              ]}
              onPress={() => handleLocationToggle(location)}
            >
              <Text
                style={[
                  themedStyles.filterButtonText,
                  isSelected &&
                    selectedLocations.length > 0 &&
                    themedStyles.filterButtonTextActive,
                ]}
              >
                {location} ({count})
              </Text>
            </TouchableOpacity>
          );
        })}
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

export default LocationFilters;
