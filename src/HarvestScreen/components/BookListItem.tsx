import React, { useState, useCallback, useMemo } from "react";
import { StyleSheet, Text, View, TouchableOpacity } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { lightColours, darkColours } from "../../styles/colours";
import { Book } from "../../types/types";
import BookEditor from "./BookEditor";
import { getLibraryColor } from "../hooks/useBookAvailabilityLookup";

interface BookListItemProps {
  book: Book;
  index: number;
  isChecked?: boolean;
  onCheckboxChange?: (book: Book, checked: boolean) => void;
  onBookUpdate?: (updatedBook: Book, index: number) => void;
  onBookDelete?: (index: number) => void;
  cropID?: string;
  showAvailabilityBadges?: boolean;
}

/**
 * BookListItem Component
 *
 * Detailed list view item for displaying comprehensive book information.
 * Provides full book details in a vertical card layout optimized for single-column display.
 *
 * Features:
 * - Comprehensive book information display
 * - Library metadata (barcode, call number, checkout count)
 * - Visual status indicators with color coding
 * - Notes display for additional context
 * - Accessible layout with clear information hierarchy
 * - Clickable to open BookEditor
 * - NEW: Availability badges for library stock information
 */
const BookListItem: React.FC<BookListItemProps> = ({
  book,
  index,
  onBookUpdate,
  onBookDelete,
  cropID = "",
  showAvailabilityBadges = true,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const titlePresenceAvailability = book.titlePresence?.availability;

  const bookDisplayData = useMemo(() => {
    const totalTitleCopies = (titlePresenceAvailability ?? []).reduce(
      (total, library) => total + library.available + library.onLoan,
      0,
    );
    const isOnlyItemRemaining =
      (titlePresenceAvailability?.length ?? 0) > 0 &&
      totalTitleCopies === 1;

    return {
      isOnlyItemRemaining,
    };
  }, [titlePresenceAvailability]);

  const [editorVisible, setEditorVisible] = useState(false);

  // Handle book tap to open editor
  const handleBookPress = useCallback(() => {
    setEditorVisible(true);
  }, []);

  // Handle book save from editor - FIXED: Pass the book with unique ID
  const handleBookSave = useCallback(
    async (updatedBook: Book) => {
      if (onBookUpdate) {
        // Ensure the updated book maintains its unique ID
        const bookWithId = {
          ...updatedBook,
          _uniqueId: book._uniqueId, // Preserve the original unique ID
        };
        onBookUpdate(bookWithId, index);
      }
    },
    [onBookUpdate, index, book._uniqueId],
  );

  // Handle book delete from editor - FIXED: Use unique ID for deletion
  const handleBookDelete = useCallback(
    async (bookIndex: number) => {
      if (onBookDelete) {
        // The BookEditor should pass the actual book index, but we'll use our index as fallback
        onBookDelete(index);
      }
      setEditorVisible(false);
    },
    [onBookDelete, index],
  );

  // FIXED: Handle status change with unique ID preservation
  const handleStatusChange = useCallback(
    (newStatus: "Found" | "Missing") => {
      if (onBookUpdate) {
        // NEW: If clicking the same status, clear it; otherwise set the new status
        const updatedStatus = book.status === newStatus ? undefined : newStatus;

        const updatedBook = {
          ...book,
          status: updatedStatus,
          includeProcessing: updatedStatus ? true : book.includeProcessing, // Only auto-mark for processing if setting a status
          lastEdited: new Date().toISOString(), // Track edit timestamp for database sync
          isDirty: true,
          _uniqueId: book._uniqueId, // Ensure unique ID is preserved
        };
        onBookUpdate(updatedBook, index);
      }
    },
    [book, index, onBookUpdate],
  );

  // FIXED: Handle checkbox change with unique ID preservation
  const handleCheckboxChange = useCallback(() => {
    if (onBookUpdate) {
      const updatedBook = {
        ...book,
        includeProcessing: !book.includeProcessing,
        lastEdited: new Date().toISOString(), // Track edit timestamp for database sync
        isDirty: true,
        _uniqueId: book._uniqueId, // Ensure unique ID is preserved
      };
      onBookUpdate(updatedBook, index);
    }
  }, [book, index, onBookUpdate]);

  return (
    <>
      <TouchableOpacity
        style={themedStyles.bookItem}
        onPress={handleBookPress}
        activeOpacity={0.7}
      >
        {/* Header row: Title, Author, Call Number */}
        <View style={themedStyles.itemHeaderRow}>
          <Text
            style={themedStyles.bookTitle}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {book.Title ||
              book.humeLibraryData?.catalog_title ||
              "Unknown Title"}
          </Text>
          <Text
            style={themedStyles.bookAuthor}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {book.Author ||
              book.humeLibraryData?.catalog_author ||
              "Unknown Author"}
          </Text>
          <Text
            style={themedStyles.callNumber}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {book.humeLibraryData?.item_call_number || "No call number"}
          </Text>
        </View>

        {/* Metadata row: Checkouts and dates */}
        <View style={themedStyles.itemMetadataRow}>
          <Text
            style={themedStyles.metadataText}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {book.humeLibraryData?.item_legacy_total_charges || 0} checkouts
            {book.humeLibraryData?.item_created_date &&
              `: ${new Date(
                book.humeLibraryData.item_created_date,
              ).toLocaleDateString()}`}
            {book.humeLibraryData?.item_last_activity_date &&
              ` – ${new Date(
                book.humeLibraryData.item_last_activity_date,
              ).toLocaleDateString()}`}
          </Text>
        </View>

        {/* Additional details */}
        <View style={themedStyles.bookDetails}>
          {/* Barcode and ISBN on same line */}
          <View style={themedStyles.detailRow}>
            {book.humeLibraryData?.item_barcode && (
              <Text style={themedStyles.detailText}>
                Barcode: {book.humeLibraryData.item_barcode}
              </Text>
            )}
            {book.openLibraryData?.Item_isbn && (
              <Text style={themedStyles.detailText}>
                ISBN: {book.openLibraryData.Item_isbn}
              </Text>
            )}
          </View>

          {/* Status and Availability Badges Row */}
          <View style={themedStyles.statusAndBadgesRow}>
            {/* Status */}
            {book.humeLibraryData?.item_status && (
              <Text
                style={[
                  themedStyles.statusText,
                  book.humeLibraryData.item_status === "ON-LOAN"
                    ? themedStyles.onLoanStatus
                    : themedStyles.availableStatus,
                ]}
              >
                {book.humeLibraryData.item_status}
              </Text>
            )}

            {/* Availability badges - only show when enabled */}
            {showAvailabilityBadges &&
              (titlePresenceAvailability?.length ?? 0) > 0 && (
                <View style={themedStyles.availabilityBadgesContainer}>
                  {(titlePresenceAvailability ?? []).map((library) => {
                    const totalCopies = library.available + library.onLoan;

                    return (
                      <View
                        key={library.libraryCode}
                        style={[
                          themedStyles.libraryBadge,
                          {
                            backgroundColor: getLibraryColor(
                              library.libraryCode,
                            ),
                            marginRight: 6,
                            marginBottom: 4,
                          },
                        ]}
                      >
                        <Text
                          style={themedStyles.libraryBadgeText}
                          numberOfLines={1}
                          ellipsizeMode="clip"
                        >
                          {library.libraryCode.slice(0, 3).toUpperCase()}:
                          {library.available}/{totalCopies}
                        </Text>
                      </View>
                    );
                  })}

                  {/* Only Copy badge - show when applicable */}
                  {bookDisplayData.isOnlyItemRemaining && (
                    <View style={themedStyles.oneItemBadge}>
                      <Text style={themedStyles.oneItemBadgeText}>
                        Only Copy
                      </Text>
                    </View>
                  )}
                </View>
              )}
          </View>
        </View>

        {/* OpenLibrary metadata */}
        {(book.openLibraryData?.Publisher ||
          book.openLibraryData?.Published_Date) && (
          <Text style={themedStyles.notesText} numberOfLines={1}>
            {[
              book.openLibraryData?.Publisher,
              book.openLibraryData?.Published_Date,
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        )}
        {(book.openLibraryData?.Description ||
          book.openLibraryData?.Subjects?.length) && (
          <Text style={themedStyles.notesText} numberOfLines={2}>
            {book.openLibraryData?.Description ||
              book.openLibraryData!.Subjects!.join(", ")}
          </Text>
        )}

        {/* Additional notes section */}
        {book.notes && (
          <Text style={themedStyles.notesText} numberOfLines={2}>
            Notes: {book.notes}
          </Text>
        )}

        {/* Status controls row */}
        <View style={themedStyles.actionsRow}>
          {/* Mark for processing checkbox */}
          <View style={themedStyles.checkboxContainer}>
            <TouchableOpacity
              style={themedStyles.checkboxTouchArea}
              onPress={handleCheckboxChange}
              activeOpacity={0.7}
            >
              <View
                style={[
                  themedStyles.checkbox,
                  book.includeProcessing && themedStyles.checkboxChecked,
                ]}
              >
                {book.includeProcessing && (
                  <Text style={themedStyles.checkmark}>✓</Text>
                )}
              </View>
            </TouchableOpacity>
            <Text style={themedStyles.checkboxLabel}>Mark for processing</Text>
          </View>

          {/* Status radio buttons */}
          <View style={themedStyles.statusRadioGroup}>
            <TouchableOpacity
              style={[
                themedStyles.statusRadio,
                themedStyles.statusRadioFound,
                book.status === "Found" && themedStyles.statusRadioActive,
              ]}
              onPress={() => handleStatusChange("Found")}
            >
              <Text
                style={[
                  themedStyles.statusRadioText,
                  book.status === "Found" && themedStyles.statusRadioTextActive,
                ]}
              >
                Found
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                themedStyles.statusRadio,
                themedStyles.statusRadioLost,
                book.status === "Missing" && themedStyles.statusRadioActive,
              ]}
              onPress={() => handleStatusChange("Missing")}
            >
              <Text
                style={[
                  themedStyles.statusRadioText,
                  book.status === "Missing" &&
                    themedStyles.statusRadioTextActive,
                ]}
              >
                Missing
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>

      {/* Book Editor Modal */}
      <BookEditor
        visible={editorVisible}
        item={book}
        onClose={() => setEditorVisible(false)}
        onSave={handleBookSave}
        onDelete={handleBookDelete}
        bookIndex={index}
        cropID={cropID}
      />
    </>
  );
};

// Update styles to accept colours as a parameter
const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    // Main container styles
    bookItem: {
      backgroundColor: colours.panelBackground,
      borderRadius: 12,
      padding: 12,
      marginBottom: 8,
      borderWidth: 1,
      borderColor: colours.border,
      marginHorizontal: 16,
      elevation: 2,
    },
    // Header row styles (matching BookListEntry)
    itemHeaderRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 4,
      gap: 6,
    },
    bookTitle: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.text,
      flex: 1,
    },
    bookAuthor: {
      fontSize: 13,
      color: colours.text,
      flex: 1,
    },
    callNumber: {
      fontSize: 13,
      color: colours.text,
      fontWeight: "500",
      textAlign: "right",
      flexShrink: 1,
    },
    // Metadata row styles (matching BookListEntry)
    itemMetadataRow: {
      marginBottom: 6,
    },
    metadataText: {
      fontSize: 13,
      color: colours.text,
      flexShrink: 1,
    },
    // Details section styles
    bookDetails: {
      marginBottom: 8,
    },
    detailRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginBottom: 4,
    },
    detailText: {
      fontSize: 12,
      color: colours.text,
      opacity: 0.7,
    },
    // Status indicator styles
    statusText: {
      fontSize: 12,
      fontWeight: "600",
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 4,
      alignSelf: "flex-start",
      marginTop: 4,
    },
    // Status-specific color schemes
    onLoanStatus: {
      backgroundColor: colours.idleText,
      color: colours.panelBackground,
    },
    availableStatus: {
      backgroundColor: colours.text,
      color: colours.panelBackground,
    },
    // Notes section styles
    notesText: {
      fontSize: 12,
      color: colours.text,
      fontStyle: "italic",
      opacity: 0.8,
    },
    // NEW: Actions row and status controls (copied from BookListEntry)
    actionsRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: 8,
      flexWrap: "wrap",
    },
    // NEW: Checkbox styles (copied from BookListEntry)
    checkboxContainer: {
      flexDirection: "row",
      alignItems: "center",
      flex: 1,
    },
    checkboxTouchArea: {
      width: 32,
      height: 32,
      justifyContent: "center",
      alignItems: "center",
      borderRadius: 16,
      marginRight: 6,
    },
    checkbox: {
      width: 20,
      height: 20,
      borderWidth: 2,
      borderColor: colours.border,
      borderRadius: 10, // Make it a circle
      backgroundColor: colours.panelBackground,
      justifyContent: "center",
      alignItems: "center",
    },
    checkboxChecked: {
      backgroundColor: colours.text,
      borderColor: colours.text,
    },
    checkmark: {
      color: colours.panelBackground,
      fontSize: 14,
      fontWeight: "bold",
    },
    checkboxLabel: {
      fontSize: 13,
      color: colours.text,
    },
    statusRadioGroup: {
      flexDirection: "row",
      borderRadius: 4,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: colours.border,
    },
    statusRadio: {
      paddingVertical: 2,
      paddingHorizontal: 6,
      borderRightWidth: 1,
      borderRightColor: colours.border,
    },
    statusRadioFound: {
      backgroundColor: colours.panelBackground,
    },
    statusRadioLost: {
      backgroundColor: colours.panelBackground,
    },
    statusRadioUnknown: {
      backgroundColor: colours.panelBackground,
      borderRightWidth: 0,
    },
    statusRadioActive: {
      backgroundColor: colours.panelBackground,
    },
    statusRadioText: {
      fontSize: 11,
      fontWeight: "500",
      color: colours.idleText,
    },
    statusRadioTextActive: {
      color: colours.text,
      fontWeight: "600",
    },
    // NEW: Status and badges container
    statusAndBadgesRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      marginTop: 4,
      flexWrap: "wrap",
    },
    // NEW: Availability badges container for list view
    availabilityBadgesContainer: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      flex: 1,
      marginLeft: 8,
    },
    // Library badge styles (adapted from BookGalleryItem)
    libraryBadge: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 8,
      minWidth: 32,
      height: 18,
      elevation: 1,
      borderWidth: 1,
      borderColor: "rgba(0, 0, 0, 0.2)",
      justifyContent: "center",
    },
    libraryBadgeText: {
      color: "rgba(0, 0, 0, 0.8)", // Changed to black text to match BookGalleryItem
      fontSize: 10,
      fontWeight: "bold",
      marginRight: 2,
      flexShrink: 0,
    },
    badgeLoadingContainer: {
      backgroundColor: "#eee",
      borderRadius: 8,
      paddingHorizontal: 8,
      paddingVertical: 2,
      minWidth: 32,
      alignItems: "center",
      justifyContent: "center",
    },
    badgeLoadingText: {
      color: "#888",
      fontSize: 10,
      fontWeight: "bold",
    },

    // NEW: Only Copy badge styles (matching BookGalleryItem)
    oneItemBadge: {
      backgroundColor: colours.graphMissing || "#ff6b6b",
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 8,
      minWidth: 32,
      height: 18,
      elevation: 1,
      borderWidth: 1,
      borderColor: "rgba(0, 0, 0, 0.2)",
      justifyContent: "center",
      alignItems: "center",
      marginLeft: 6,
    },
    oneItemBadgeText: {
      color: "rgba(0, 0, 0, 0.8)", // Black text to match other badges
      fontSize: 10,
      fontWeight: "bold",
    },

    // Remove the lowStockIcon style since we're no longer using it

    // ...existing code...
  });

export default BookListItem;
