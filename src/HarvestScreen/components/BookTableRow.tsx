import React, { useCallback } from "react";
import { StyleSheet, Text, View, TouchableOpacity } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { Book } from "../../types/types";
import {
  BOOK_TABLE_COLUMNS,
  MARK_COLUMN_WIDTH,
  TableColumnKey,
} from "./BookTableColumns";
import {
  getTitlePresenceIsOnlyCopy,
  getTitlePresenceLibraryCodes,
} from "../hooks/useBookAvailabilityLookup";

interface BookTableRowProps {
  book: Book;
  previousLocations?: string[];
  index: number;
  isFirstRow?: boolean;
  isLastRow?: boolean;
  onBookPress?: (book: Book) => void;
  onBookUpdate?: (updatedBook: Book, index: number) => void;
  visibleColumns?: TableColumnKey[];
}

/** Dense single-line row for the list-mode table view. */
const BookTableRow: React.FC<BookTableRowProps> = ({
  book,
  previousLocations,
  index,
  isFirstRow = false,
  isLastRow = false,
  onBookPress,
  onBookUpdate,
  visibleColumns = BOOK_TABLE_COLUMNS.filter(
    (column) => column.key !== "mark",
  ).map((column) => column.key as TableColumnKey),
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const handleRowPress = useCallback(() => {
    onBookPress?.(book);
  }, [book, onBookPress]);

  const handleCheckboxChange = useCallback(() => {
    if (onBookUpdate) {
      onBookUpdate(
        {
          ...book,
          includeProcessing: !book.includeProcessing,
          lastEdited: new Date().toISOString(),
          isDirty: true,
          _uniqueId: book._uniqueId,
        },
        index,
      );
    }
  }, [book, index, onBookUpdate]);

  const formatTableDate = (value?: string) => {
    if (!value) return "—";

    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return "—";

    return parsed.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const library = book.humeLibraryData?.item_library_code || "";
  const collection = book.humeLibraryData?.item_collection || "";
  const title = book.Title || book.humeLibraryData?.catalog_title || "";
  const author = book.Author || book.humeLibraryData?.catalog_author || "";
  const callNumber = book.humeLibraryData?.item_call_number || "";
  const itemStatus = book.humeLibraryData?.item_status || "";
  const itemType = book.humeLibraryData?.item_type || "";
  const created = formatTableDate(book.humeLibraryData?.item_created_date);
  const activity = formatTableDate(
    book.humeLibraryData?.item_last_activity_date,
  );
  const barcode = book.humeLibraryData?.item_barcode || "";
  const loanCountRaw = Number(
    book.humeLibraryData?.total_charges ??
      book.humeLibraryData?.item_legacy_total_charges ??
      0,
  );
  const checkouts = Number.isFinite(loanCountRaw) ? String(loanCountRaw) : "—";
  const titlePresenceAvailability = book.titlePresence?.availability;
  const titlePresenceIsOnlyCopy = getTitlePresenceIsOnlyCopy(
    titlePresenceAvailability,
  );
  const onlyCopy =
    titlePresenceIsOnlyCopy === true
      ? "Yes"
      : titlePresenceIsOnlyCopy === false
        ? "No"
        : "Unknown";

  const columnValues: Record<string, string> = {
    library,
    collection,
    title,
    author,
    call_no: callNumber,
    item_status: itemStatus,
    only_copy: onlyCopy,
    availability: getTitlePresenceLibraryCodes(titlePresenceAvailability).join(
      ", ",
    ),
    previously_at: (previousLocations ?? []).join(", "),
    item_type: itemType,
    checkouts,
    created,
    activity,
    barcode,
    notes: book.notes ?? "",
  };
  const orderedVisibleColumns = visibleColumns
    .map((columnKey) =>
      BOOK_TABLE_COLUMNS.find((column) => column.key === columnKey),
    )
    .filter((column): column is (typeof BOOK_TABLE_COLUMNS)[number] =>
      Boolean(column),
    );

  return (
    <>
      <TouchableOpacity
        style={[
          themedStyles.row,
          isFirstRow && themedStyles.firstRow,
          isLastRow && themedStyles.lastRow,
        ]}
        onPress={handleRowPress}
        activeOpacity={0.7}
      >
        <TouchableOpacity
          style={[themedStyles.cell, themedStyles.markCell]}
          onPress={handleCheckboxChange}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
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

        {orderedVisibleColumns.map((column) => (
          <View
            key={column.key}
            style={[themedStyles.cell, { flex: column.flex }]}
          >
            <Text
              style={themedStyles.cellText}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {columnValues[column.key] || "—"}
            </Text>
          </View>
        ))}
      </TouchableOpacity>
    </>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    row: {
      flexDirection: "row",
      alignItems: "center",
      height: 48,
      paddingHorizontal: 16,
      marginHorizontal: 16,
      borderLeftWidth: 1,
      borderRightWidth: 1,
      borderTopWidth: 1,
      borderBottomWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    firstRow: {
      borderTopLeftRadius: 12,
      borderTopRightRadius: 12,
      overflow: "hidden",
    },
    lastRow: {
      borderBottomLeftRadius: 12,
      borderBottomRightRadius: 12,
      overflow: "hidden",
    },
    cell: {
      justifyContent: "center",
      paddingRight: 6,
    },
    markCell: {
      width: MARK_COLUMN_WIDTH,
      flexGrow: 0,
      flexShrink: 0,
    },
    cellText: {
      fontSize: 13,
      color: colours.text,
    },
    checkbox: {
      width: 20,
      height: 20,
      borderWidth: 2,
      borderColor: colours.border,
      borderRadius: 10,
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
      fontSize: 12,
      fontWeight: "bold",
    },
  });

export default BookTableRow;
