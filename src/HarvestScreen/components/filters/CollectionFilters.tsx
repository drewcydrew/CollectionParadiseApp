import React, { useMemo, useCallback } from "react";
import { StyleSheet, Text, View, TouchableOpacity } from "react-native";
import { useTheme } from "../../../context/ThemeContext";
import { lightColours } from "../../../styles/colours";
import { Book } from "../../../types/types";

interface CollectionFiltersProps {
  currentBooks: Book[];
  selectedCollections: string[];
  selectedLibraries: string[];
  selectedStatuses: string[];
  selectedLocations: string[];
  onCollectionFilterChange: (collections: string[]) => void;
  hasMultipleCollections: boolean;
  // Selection status filters
  hideFoundItems?: boolean;
  hideMissingItems?: boolean;
  hideSelectedItems?: boolean;
  hideNoStatusItems?: boolean;
  showOnlyCopyOnly?: "all" | "one" | "multiple";
}

const CollectionFilters: React.FC<CollectionFiltersProps> = ({
  currentBooks,
  selectedCollections,
  selectedLibraries,
  selectedStatuses,
  selectedLocations,
  onCollectionFilterChange,
  hasMultipleCollections,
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

  const collectionOptions = useMemo(() => {
    const collections = new Set<string>();

    const booksToConsider =
      selectedLibraries.length > 0
        ? currentBooks.filter(
            (book) =>
              book.humeLibraryData?.item_library_code &&
              selectedLibraries.includes(
                book.humeLibraryData.item_library_code,
              ),
          )
        : currentBooks;

    booksToConsider.forEach((book) => {
      if (book.humeLibraryData?.item_collection) {
        collections.add(book.humeLibraryData.item_collection);
      }
    });
    return Array.from(collections).sort();
  }, [currentBooks, selectedLibraries]);

  const handleCollectionToggle = useCallback(
    (collection: string) => {
      if (selectedCollections.includes(collection)) {
        onCollectionFilterChange(
          selectedCollections.filter((c) => c !== collection),
        );
      } else {
        onCollectionFilterChange([...selectedCollections, collection]);
      }
    },
    [selectedCollections, onCollectionFilterChange],
  );

  const handleSelectAllCollections = useCallback(() => {
    onCollectionFilterChange([]);
  }, [onCollectionFilterChange]);

  if (!hasMultipleCollections) return null;

  return (
    <>
      <View style={themedStyles.filterSection}>
        <Text style={themedStyles.filterLabel}>Collection:</Text>
        <Text style={themedStyles.helpText}>
          ({collectionOptions.length} collections available)
        </Text>
      </View>

      <View style={themedStyles.filterButtonContainer}>
        {/* "All" filter button */}
        <TouchableOpacity
          style={[
            themedStyles.filterButton,
            selectedCollections.length === 0 && themedStyles.filterButtonActive,
          ]}
          onPress={handleSelectAllCollections}
        >
          <Text
            style={[
              themedStyles.filterButtonText,
              selectedCollections.length === 0 &&
                themedStyles.filterButtonTextActive,
            ]}
          >
            All (
            {(() => {
              let books = currentBooks;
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

        {/* Individual collection filter buttons */}
        {collectionOptions.map((collection) => {
          const isSelected =
            selectedCollections.length === 0 ||
            selectedCollections.includes(collection);

          const count = (() => {
            let books = currentBooks;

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

            return books.filter(
              (book) => book.humeLibraryData?.item_collection === collection,
            ).length;
          })();

          // Hide options with 0 count
          if (count === 0) return null;

          return (
            <TouchableOpacity
              key={collection}
              style={[
                themedStyles.filterButton,
                isSelected &&
                  selectedCollections.length > 0 &&
                  themedStyles.filterButtonActive,
              ]}
              onPress={() => handleCollectionToggle(collection)}
            >
              <Text
                style={[
                  themedStyles.filterButtonText,
                  isSelected &&
                    selectedCollections.length > 0 &&
                    themedStyles.filterButtonTextActive,
                ]}
              >
                {collection} ({count})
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

export default CollectionFilters;
