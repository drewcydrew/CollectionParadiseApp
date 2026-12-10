import React, { useMemo, useCallback } from "react";
import { StyleSheet, Text, View, TouchableOpacity } from "react-native";
import { useTheme } from "../../../context/ThemeContext";
import { lightColours } from "../../../styles/colours";
import { Book } from "../../../types/types";

interface StatusFiltersProps {
  currentBooks: Book[];
  selectedCollections: string[];
  selectedLibraries: string[];
  selectedStatuses: string[];
  selectedLocations: string[]; // ADD: Missing prop
  onStatusFilterChange: (statuses: string[]) => void;
  hasStatusData: boolean;
  // Selection status filters
  hideFoundItems?: boolean;
  hideMissingItems?: boolean;
  hideSelectedItems?: boolean;
  hideNoStatusItems?: boolean;
  showOnlyCopyOnly?: "all" | "one" | "multiple";
}

const StatusFilters: React.FC<StatusFiltersProps> = ({
  currentBooks,
  selectedCollections,
  selectedLibraries,
  selectedStatuses,
  selectedLocations, // ADD: Missing prop
  onStatusFilterChange,
  hasStatusData,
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

  const statusOptions = useMemo(() => {
    const statuses = new Set<string>();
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

    books.forEach((book) => {
      // Use item_status (library status) instead of status (user selection status)
      if (book.humeLibraryData?.item_status) {
        statuses.add(book.humeLibraryData.item_status);
      }
    });

    // Sort statuses alphabetically since these are library statuses
    const statusArray = Array.from(statuses);
    return statusArray.sort((a, b) => a.localeCompare(b));
  }, [currentBooks, selectedCollections, selectedLibraries]);

  const handleStatusToggle = useCallback(
    (status: string) => {
      if (selectedStatuses.includes(status)) {
        onStatusFilterChange(selectedStatuses.filter((s) => s !== status));
      } else {
        onStatusFilterChange([...selectedStatuses, status]);
      }
    },
    [selectedStatuses, onStatusFilterChange],
  );

  const handleSelectAllStatuses = useCallback(() => {
    onStatusFilterChange([]);
  }, [onStatusFilterChange]);

  if (!hasStatusData) return null;

  return (
    <>
      <View style={themedStyles.filterSection}>
        <Text style={themedStyles.filterLabel}>Library Status:</Text>
        <Text style={themedStyles.helpText}>
          ({statusOptions.length} status{statusOptions.length !== 1 ? "es" : ""}{" "}
          available)
        </Text>
      </View>

      <View style={themedStyles.filterButtonContainer}>
        <TouchableOpacity
          style={[
            themedStyles.filterButton,
            selectedStatuses.length === 0 && themedStyles.filterButtonActive,
          ]}
          onPress={handleSelectAllStatuses}
        >
          <Text
            style={[
              themedStyles.filterButtonText,
              selectedStatuses.length === 0 &&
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
              // Apply location filter
              if (selectedLocations.length > 0) {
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
                books = books.filter((book) => {
                  const status = book.humeLibraryData?.item_status;
                  return selectedLocations.some((selectedLocation) => {
                    if (selectedLocation === "On Loan")
                      return status !== undefined && ON_LOAN.has(status);
                    if (selectedLocation === "Unknown")
                      return status !== undefined && UNKNOWN.has(status);
                    return (
                      !status || (!ON_LOAN.has(status) && !UNKNOWN.has(status))
                    );
                  });
                });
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

        {statusOptions.map((status) => {
          const isSelected =
            selectedStatuses.length === 0 || selectedStatuses.includes(status);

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
            // Apply location filter
            if (selectedLocations.length > 0) {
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
              books = books.filter((book) => {
                const itemStatus = book.humeLibraryData?.item_status;
                return selectedLocations.some((selectedLocation) => {
                  if (selectedLocation === "On Loan")
                    return itemStatus !== undefined && ON_LOAN.has(itemStatus);
                  if (selectedLocation === "Unknown")
                    return itemStatus !== undefined && UNKNOWN.has(itemStatus);
                  return (
                    !itemStatus ||
                    (!ON_LOAN.has(itemStatus) && !UNKNOWN.has(itemStatus))
                  );
                });
              });
            }
            // Apply selection status filters
            books = applySelectionStatusFilters(books);
            if (showOnlyCopyOnly === "one")
              books = books.filter((b) => b.isOnlyCopy === true);
            else if (showOnlyCopyOnly === "multiple")
              books = books.filter((b) => b.isOnlyCopy === false);
            // Use item_status instead of status
            return books.filter(
              (book) => book.humeLibraryData?.item_status === status,
            ).length;
          })();

          // Hide options with 0 count
          if (count === 0) return null;

          return (
            <TouchableOpacity
              key={status}
              style={[
                themedStyles.filterButton,
                isSelected &&
                  selectedStatuses.length > 0 &&
                  themedStyles.filterButtonActive,
              ]}
              onPress={() => handleStatusToggle(status)}
            >
              <Text
                style={[
                  themedStyles.filterButtonText,
                  isSelected &&
                    selectedStatuses.length > 0 &&
                    themedStyles.filterButtonTextActive,
                ]}
              >
                {status} ({count})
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

export default StatusFilters;
