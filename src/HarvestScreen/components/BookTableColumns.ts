// Shared column layout for the list-mode table view. BookTableHeader and
// BookTableRow both import this so column widths can never drift out of sync.

export type TableColumnKey =
  | "mark"
  | "library"
  | "collection"
  | "title"
  | "author"
  | "call_no"
  | "item_status"
  | "only_copy"
  | "availability"
  | "previously_at"
  | "item_type"
  | "checkouts"
  | "created"
  | "activity"
  | "barcode"
  | "notes";

export type TableSortKey = Exclude<TableColumnKey, "mark">;

export interface BookTableColumn {
  key: TableColumnKey;
  label: string;
  /** Flex ratio for this column's width (ignored for the fixed "mark" column). */
  flex: number;
  /** Sort key to apply when the header is pressed; undefined = not sortable. */
  sortKey?: TableSortKey;
}

/** Fixed pixel width of the leading checkbox column. */
export const MARK_COLUMN_WIDTH = 40;

export const BOOK_TABLE_COLUMNS: BookTableColumn[] = [
  { key: "mark", label: "", flex: 0 },
  { key: "library", label: "Library", flex: 1.0, sortKey: "library" },
  { key: "collection", label: "Collection", flex: 1.2, sortKey: "collection" },
  { key: "title", label: "Title", flex: 2.2, sortKey: "title" },
  { key: "author", label: "Author", flex: 1.6, sortKey: "author" },
  { key: "call_no", label: "Call No.", flex: 1.3, sortKey: "call_no" },
  { key: "item_status", label: "Status", flex: 1.1, sortKey: "item_status" },
  { key: "only_copy", label: "Only Copy", flex: 0.9, sortKey: "only_copy" },
  {
    key: "availability",
    label: "Available At",
    flex: 1.3,
    sortKey: "availability",
  },
  {
    key: "previously_at",
    label: "Previously At",
    flex: 1.3,
    sortKey: "previously_at",
  },
  { key: "item_type", label: "Item Type", flex: 1.0, sortKey: "item_type" },
  { key: "checkouts", label: "Loans", flex: 0.8, sortKey: "checkouts" },
  { key: "created", label: "Created", flex: 1.0, sortKey: "created" },
  { key: "activity", label: "Last Activity", flex: 1.0, sortKey: "activity" },
  { key: "barcode", label: "Barcode", flex: 1.1, sortKey: "barcode" },
  { key: "notes", label: "Notes", flex: 1.8, sortKey: "notes" },
];

export const DEFAULT_VISIBLE_TABLE_COLUMNS: Exclude<TableColumnKey, "mark">[] = [
  "author",
  "title",
  "created",
  "checkouts",
  "activity",
  //"library",
  //"collection",
  //"call_no",
  //"item_status",
  //"only_copy",
  //"availability",
  //"previously_at",
  //"item_type",
  //"barcode",
];

export const HARVEST_VISIBLE_TABLE_COLUMNS_STORAGE_KEY =
  "userHarvestVisibleTableColumns";

export const normalizeVisibleTableColumns = (
  columns: unknown,
): Exclude<TableColumnKey, "mark">[] => {
  if (!Array.isArray(columns) || columns.length === 0) {
    return [...DEFAULT_VISIBLE_TABLE_COLUMNS];
  }

  const validKeys = new Set<TableColumnKey>(
    BOOK_TABLE_COLUMNS.map((column) => column.key).filter(
      (key): key is TableColumnKey => key !== "mark",
    ),
  );

  // "location" was the pre-rename key for the item_status column; map saved preferences across.
  const sanitized = columns
    .map((column) => (column === "location" ? "item_status" : column))
    .filter(
      (column): column is Exclude<TableColumnKey, "mark"> =>
        typeof column === "string" &&
        column !== "mark" &&
        validKeys.has(column as TableColumnKey),
    );

  return sanitized.length > 0
    ? sanitized.filter(
        (column, index, list) => list.indexOf(column) === index,
      )
    : [...DEFAULT_VISIBLE_TABLE_COLUMNS];
};

/** Row height used by HarvestScreen's getItemLayout for list mode. */
export const TABLE_ROW_HEIGHT = 48;

/** Case-insensitive "contains" match for the Notes column filter. An empty query matches everything. */
export const notesContainsQuery = (
  notes: string | undefined,
  query: string,
): boolean => {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return (notes ?? "").toLowerCase().includes(needle);
};
