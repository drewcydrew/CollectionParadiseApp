import React, { memo, useCallback } from "react";
import { StyleSheet, Text, View, TouchableOpacity } from "react-native";
import type { GestureResponderEvent } from "react-native";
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
  /** Row press. The event is passed so web can read modifier keys (shift-click). */
  onBookPress?: (book: Book, event?: GestureResponderEvent) => void;
  /** Long-press, used to start selecting on touch devices. */
  onBookLongPress?: (book: Book) => void;
  /**
   * Toggle this book's selection. Called with the row's current book; the
   * parent flips `includeProcessing` on the live book via the reducer.
   */
  onToggleSelected?: (book: Book, event?: GestureResponderEvent) => void;
  visibleColumns?: TableColumnKey[];
}

const DEFAULT_VISIBLE_COLUMNS: TableColumnKey[] = BOOK_TABLE_COLUMNS.filter(
  (column) => column.key !== "mark",
).map((column) => column.key as TableColumnKey);

type TableColumn = (typeof BOOK_TABLE_COLUMNS)[number];
const COLUMN_BY_KEY = new Map<string, TableColumn>(
  BOOK_TABLE_COLUMNS.map((column) => [column.key, column]),
);

// One StyleSheet per colour palette, shared by every row.
const stylesCache = new WeakMap<object, ReturnType<typeof styles>>();
const getStyles = (colours: typeof lightColours) => {
  let cached = stylesCache.get(colours);
  if (!cached) {
    cached = styles(colours);
    stylesCache.set(colours, cached);
  }
  return cached;
};

const TABLE_DATE_FORMAT: Intl.DateTimeFormatOptions = {
  month: "short",
  day: "numeric",
  year: "numeric",
};

const formatTableDate = (value?: string) => {
  if (!value) return "—";

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";

  return parsed.toLocaleDateString(undefined, TABLE_DATE_FORMAT);
};

/** Dense single-line row for the list-mode table view. */
const BookTableRow: React.FC<BookTableRowProps> = ({
  book,
  previousLocations,
  isFirstRow = false,
  isLastRow = false,
  onBookPress,
  onBookLongPress,
  onToggleSelected,
  visibleColumns = DEFAULT_VISIBLE_COLUMNS,
}) => {
  const { colours } = useTheme();
  const themedStyles = getStyles(colours);

  const handleRowPress = useCallback(
    (event: GestureResponderEvent) => {
      onBookPress?.(book, event);
    },
    [book, onBookPress],
  );

  const handleRowLongPress = useCallback(() => {
    onBookLongPress?.(book);
  }, [book, onBookLongPress]);

  const handleCheckboxChange = useCallback(
    (event: GestureResponderEvent) => {
      onToggleSelected?.(book, event);
    },
    [book, onToggleSelected],
  );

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
    .map((columnKey) => COLUMN_BY_KEY.get(columnKey))
    .filter((column): column is TableColumn => Boolean(column));

  return (
    <>
      <TouchableOpacity
        style={[
          themedStyles.row,
          isFirstRow && themedStyles.firstRow,
          isLastRow && themedStyles.lastRow,
        ]}
        onPress={handleRowPress}
        onLongPress={onBookLongPress ? handleRowLongPress : undefined}
        delayLongPress={350}
        activeOpacity={0.7}
        accessibilityState={{ selected: !!book.includeProcessing }}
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

const sameStringList = (a?: string[], b?: string[]) => {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  return a.every((value, i) => value === b[i]);
};

/**
 * Re-render only when this row's own inputs change. The reducer keeps
 * unchanged book objects identical, so a book edit re-renders just its row.
 */
export default memo(
  BookTableRow,
  (prev, next) =>
    prev.book === next.book &&
    prev.index === next.index &&
    prev.isFirstRow === next.isFirstRow &&
    prev.isLastRow === next.isLastRow &&
    prev.onBookPress === next.onBookPress &&
    prev.onBookLongPress === next.onBookLongPress &&
    prev.onToggleSelected === next.onToggleSelected &&
    prev.visibleColumns === next.visibleColumns &&
    // Rebuilt for every book whenever any book changes; compare contents.
    sameStringList(prev.previousLocations, next.previousLocations),
);
