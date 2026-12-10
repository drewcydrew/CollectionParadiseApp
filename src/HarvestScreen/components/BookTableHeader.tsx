import React, { useCallback, useMemo, useState } from "react";
import { StyleSheet, Text, View, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { Book } from "../../types/types";
import ColumnFilterMenu from "./ColumnFilterMenu";
import {
  getTitlePresenceIsOnlyCopy,
  getTitlePresenceLibraryCodes,
} from "../hooks/useBookAvailabilityLookup";
import {
  BOOK_TABLE_COLUMNS,
  MARK_COLUMN_WIDTH,
  TableSortKey,
  TableColumnKey,
} from "./BookTableColumns";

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

type ColumnFilterKey =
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
  | "notes";
type FacetedColumnKey = "collection" | ColumnFilterKey;

/** Columns filtered by free-text search rather than a checkbox list of values. */
const TEXT_FILTER_COLUMN_KEYS: FacetedColumnKey[] = ["notes"];

interface BookTableHeaderProps {
  sortBy: SortOption;
  sortDirection: SortDirection;
  onSortByChange: (sortBy: SortOption) => void;
  onSortDirectionChange: (direction: SortDirection) => void;
  /** Full non-deleted book list, used to compute each column's unique filter values. */
  books: Book[];
  selectedCollections: string[];
  onCollectionFilterChange: (values: string[]) => void;
  selectedLibraries: string[];
  onLibraryFilterChange: (values: string[]) => void;
  columnFilterValues: Partial<Record<ColumnFilterKey, string[]>>;
  onColumnFilterChange: (column: ColumnFilterKey, values: string[]) => void;
  visibleColumns?: TableColumnKey[];
  /** Distinct locations each title was previously checked out at (by book _uniqueId). */
  previousLocationsByBook?: Map<string, string[]>;
  allVisibleSelected?: boolean;
  onSelectVisible?: () => void;
  onDeselectVisible?: () => void;
}

const FACETED_COLUMN_KEYS: FacetedColumnKey[] = [
  "library",
  "collection",
  "title",
  "author",
  "call_no",
  "item_status",
  "only_copy",
  "availability",
  "previously_at",
  "item_type",
  "checkouts",
  "barcode",
];

const COLUMN_VALUE_ACCESSORS: Record<FacetedColumnKey, (book: Book) => string> =
  {
    library: (book) => book.humeLibraryData?.item_library_code || "",
    collection: (book) => book.humeLibraryData?.item_collection || "",
    title: (book) => book.Title || book.humeLibraryData?.catalog_title || "",
    author: (book) => book.Author || book.humeLibraryData?.catalog_author || "",
    call_no: (book) => book.humeLibraryData?.item_call_number || "",
    item_status: (book) => book.humeLibraryData?.item_status || "",
    only_copy: (book) => {
      const isOnlyCopy = getTitlePresenceIsOnlyCopy(
        book.titlePresence?.availability,
      );
      return isOnlyCopy === true
        ? "Only Copy"
        : isOnlyCopy === false
          ? "Multiple Copies"
          : "Unknown";
    },
    item_type: (book) => book.humeLibraryData?.item_type || "",
    // Multi-valued; resolved separately from saved title presence.
    availability: () => "",
    previously_at: () => "",
    checkouts: (book) => {
      const value = Number(
        book.humeLibraryData?.total_charges ??
          book.humeLibraryData?.item_legacy_total_charges ??
          0,
      );
      return Number.isFinite(value) ? String(value) : "";
    },
    barcode: (book) => book.humeLibraryData?.item_barcode || "",
    notes: (book) => book.notes || "",
  };

/** Column header row for the list-mode table view — tap a column to sort, tap the funnel to filter. */
const BookTableHeader: React.FC<BookTableHeaderProps> = ({
  sortBy,
  sortDirection,
  onSortByChange,
  onSortDirectionChange,
  books,
  selectedCollections,
  onCollectionFilterChange,
  selectedLibraries,
  onLibraryFilterChange,
  columnFilterValues,
  onColumnFilterChange,
  previousLocationsByBook,
  visibleColumns = BOOK_TABLE_COLUMNS.filter(
    (column) => column.key !== "mark",
  ).map((column) => column.key as TableColumnKey),
  allVisibleSelected = false,
  onSelectVisible,
  onDeselectVisible,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const [activeFilterColumn, setActiveFilterColumn] =
    useState<FacetedColumnKey | null>(null);

  const handlePress = useCallback(
    (sortKey: TableSortKey) => {
      if (sortBy === sortKey) {
        onSortDirectionChange(sortDirection === "asc" ? "desc" : "asc");
      } else {
        onSortByChange(sortKey);
        onSortDirectionChange("asc");
      }
    },
    [sortBy, sortDirection, onSortByChange, onSortDirectionChange],
  );

  // Each column is constrained by every other active table-column filter.
  // Excluding the target column's own filter keeps its full selectable facet visible.
  const uniqueValuesByColumn = useMemo(() => {
    const result: Record<FacetedColumnKey, string[]> = {
      library: [],
      collection: [],
      title: [],
      author: [],
      call_no: [],
      item_status: [],
      only_copy: [],
      availability: [],
      previously_at: [],
      item_type: [],
      checkouts: [],
      barcode: [],
      notes: [],
    };
    const selections: Record<FacetedColumnKey, string[]> = {
      library: selectedLibraries,
      collection: selectedCollections,
      title: columnFilterValues.title ?? [],
      author: columnFilterValues.author ?? [],
      call_no: columnFilterValues.call_no ?? [],
      item_status: columnFilterValues.item_status ?? [],
      only_copy: columnFilterValues.only_copy ?? [],
      availability: columnFilterValues.availability ?? [],
      previously_at: columnFilterValues.previously_at ?? [],
      item_type: columnFilterValues.item_type ?? [],
      checkouts: columnFilterValues.checkouts ?? [],
      barcode: columnFilterValues.barcode ?? [],
      notes: columnFilterValues.notes ?? [],
    };

    const activeBooks = books.filter((book) => !book.deleted);

    const heldCodesFor = (book: Book): string[] =>
      getTitlePresenceLibraryCodes(book.titlePresence?.availability);
    const allAvailabilityCodes = new Set<string>();
    activeBooks.forEach((book) =>
      heldCodesFor(book).forEach((code) => allAvailabilityCodes.add(code)),
    );
    // Checked codes are kept; unchecked ones are excluded (negative-only filter).
    const checkedAvailability = new Set(selections.availability);
    const previousLocsFor = (book: Book): string[] =>
      book._uniqueId
        ? (previousLocationsByBook?.get(book._uniqueId) ?? [])
        : [];
    const allPreviousLocations = new Set<string>();
    previousLocationsByBook?.forEach((locs) =>
      locs.forEach((loc) => allPreviousLocations.add(loc)),
    );
    const checkedPrevious = new Set(selections.previously_at);

    const matchesColumn = (column: FacetedColumnKey, book: Book): boolean => {
      const selectedValues = selections[column];
      if (selectedValues.length === 0) return true;
      if (column === "previously_at") {
        return previousLocsFor(book).every(
          (loc) => checkedPrevious.has(loc) || !allPreviousLocations.has(loc),
        );
      }
      if (column === "availability") {
        return heldCodesFor(book).every(
          (code) =>
            checkedAvailability.has(code) || !allAvailabilityCodes.has(code),
        );
      }
      return selectedValues.includes(COLUMN_VALUE_ACCESSORS[column](book));
    };

    FACETED_COLUMN_KEYS.forEach((targetColumn) => {
      const availableValues = new Set<string>();

      activeBooks.forEach((book) => {
        const matchesOtherFacets = FACETED_COLUMN_KEYS.every(
          (filterColumn) =>
            filterColumn === targetColumn || matchesColumn(filterColumn, book),
        );

        if (matchesOtherFacets) {
          if (targetColumn === "availability") {
            heldCodesFor(book).forEach((code) => availableValues.add(code));
          } else if (targetColumn === "previously_at") {
            previousLocsFor(book).forEach((loc) => availableValues.add(loc));
          } else {
            availableValues.add(COLUMN_VALUE_ACCESSORS[targetColumn](book));
          }
        }
      });

      result[targetColumn] = Array.from(availableValues).sort((a, b) => {
        if (targetColumn === "checkouts") {
          return Number(a) - Number(b);
        }
        return a.localeCompare(b);
      });
    });

    return result;
  }, [
    books,
    selectedCollections,
    selectedLibraries,
    columnFilterValues,
    previousLocationsByBook,
  ]);

  const getSelectedValues = (key: FacetedColumnKey): string[] =>
    key === "collection"
      ? selectedCollections
      : key === "library"
        ? selectedLibraries
        : (columnFilterValues[key] ?? []);

  const handleApplyFilter = (key: FacetedColumnKey, values: string[]) => {
    if (key === "collection") {
      onCollectionFilterChange(values);
    } else if (key === "library") {
      onLibraryFilterChange(values);
    } else {
      onColumnFilterChange(key, values);
    }
  };

  const handleMarkToggle = useCallback(() => {
    if (allVisibleSelected) {
      onDeselectVisible?.();
    } else {
      onSelectVisible?.();
    }
  }, [allVisibleSelected, onDeselectVisible, onSelectVisible]);

  const orderedVisibleColumns = useMemo(
    () =>
      visibleColumns
        .map((columnKey) =>
          BOOK_TABLE_COLUMNS.find((column) => column.key === columnKey),
        )
        .filter((column): column is (typeof BOOK_TABLE_COLUMNS)[number] =>
          Boolean(column),
        ),
    [visibleColumns],
  );

  return (
    <View style={themedStyles.row}>
      <TouchableOpacity
        key="mark"
        style={[
          themedStyles.cell,
          themedStyles.markCell,
          themedStyles.markToggleButton,
        ]}
        onPress={handleMarkToggle}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        accessibilityRole="button"
        accessibilityLabel={
          allVisibleSelected
            ? "Deselect all visible books"
            : "Select all visible books"
        }
      >
        <View
          style={[
            themedStyles.checkbox,
            allVisibleSelected && themedStyles.checkboxChecked,
          ]}
        >
          {allVisibleSelected && <Text style={themedStyles.checkmark}>✓</Text>}
        </View>
      </TouchableOpacity>

      {orderedVisibleColumns.map((column) => {
        const columnKey = column.key as FacetedColumnKey;
        const isFilterableColumn =
          column.key === "library" ||
          column.key === "collection" ||
          column.key === "title" ||
          column.key === "author" ||
          column.key === "call_no" ||
          column.key === "item_status" ||
          column.key === "only_copy" ||
          column.key === "availability" ||
          column.key === "previously_at" ||
          column.key === "item_type" ||
          column.key === "checkouts" ||
          column.key === "barcode" ||
          column.key === "notes";
        const isActiveSort = sortBy === column.sortKey;
        const hasActiveFilter = isFilterableColumn
          ? getSelectedValues(columnKey).length > 0
          : false;

        return (
          <View
            key={column.key}
            style={[themedStyles.cell, { flex: column.flex }]}
          >
            <TouchableOpacity
              style={themedStyles.labelTouch}
              onPress={() => handlePress(column.sortKey!)}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  themedStyles.label,
                  isActiveSort && themedStyles.labelActive,
                ]}
                numberOfLines={1}
              >
                {column.label}
              </Text>
              {isActiveSort && (
                <Ionicons
                  name={sortDirection === "asc" ? "arrow-up" : "arrow-down"}
                  size={12}
                  color={colours.primary}
                  style={themedStyles.icon}
                />
              )}
            </TouchableOpacity>
            {isFilterableColumn && (
              <TouchableOpacity
                style={themedStyles.filterTouch}
                onPress={() => {
                  setActiveFilterColumn(columnKey);
                }}
                hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              >
                <Ionicons
                  name="filter"
                  size={12}
                  color={hasActiveFilter ? colours.primary : colours.text}
                  style={{ opacity: hasActiveFilter ? 1 : 0.5 }}
                />
              </TouchableOpacity>
            )}
          </View>
        );
      })}

      {activeFilterColumn && (
        <ColumnFilterMenu
          visible={true}
          columnLabel={
            BOOK_TABLE_COLUMNS.find((c) => c.key === activeFilterColumn)
              ?.label ?? activeFilterColumn
          }
          values={uniqueValuesByColumn[activeFilterColumn]}
          selectedValues={getSelectedValues(activeFilterColumn)}
          textSearch={TEXT_FILTER_COLUMN_KEYS.includes(activeFilterColumn)}
          onApply={(values) => handleApplyFilter(activeFilterColumn, values)}
          onClose={() => setActiveFilterColumn(null)}
        />
      )}
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    row: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 16,
      paddingVertical: 8,
      marginHorizontal: 16,
      marginTop: 12,
      marginBottom: 8,
      backgroundColor: colours.panelBackground,
      borderTopWidth: 1,
      borderLeftWidth: 1,
      borderRightWidth: 1,
      borderBottomWidth: 1,
      borderColor: colours.border,
      borderTopLeftRadius: 12,
      borderTopRightRadius: 12,
      borderBottomLeftRadius: 12,
      borderBottomRightRadius: 12,
      overflow: "hidden",
    },
    cell: {
      flexDirection: "row",
      alignItems: "center",
      paddingRight: 6,
    },
    labelTouch: {
      flexDirection: "row",
      alignItems: "center",
      flexShrink: 1,
      minWidth: 0,
    },
    filterTouch: {
      marginLeft: 4,
      flexShrink: 0,
    },
    markCell: {
      width: MARK_COLUMN_WIDTH,
      flexGrow: 0,
      flexShrink: 0,
      justifyContent: "center",
      alignItems: "center",
    },
    markToggleButton: {
      alignItems: "center",
      justifyContent: "center",
      paddingRight: 0,
    },
    checkbox: {
      width: 18,
      height: 18,
      borderWidth: 2,
      borderColor: colours.border,
      borderRadius: 9,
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
      fontSize: 11,
      fontWeight: "bold",
    },
    label: {
      fontSize: 11,
      fontWeight: "700",
      color: colours.text,
      opacity: 0.7,
      textTransform: "uppercase",
      letterSpacing: 0.3,
    },
    labelActive: {
      color: colours.primary,
      opacity: 1,
    },
    icon: {
      marginLeft: 3,
    },
  });

export default BookTableHeader;
