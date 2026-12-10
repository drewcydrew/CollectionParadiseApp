/**
 * Every column the CSV export can produce, in default order.
 * Library column keys are the LibraryFieldToggles property names.
 */
export const CSV_COLUMN_KEYS: readonly string[] = [
  "includeLibraryCode",
  "includeCollection",
  "includeCallNumber",
  "author",
  "title",
  "includeBarcode",
  "includeStatus",
  "includeItemType",
  "includeCreatedDate",
  "includeOnlyCopy",
  "includeLoans",
  "includeLastActivity",
  "includePreviouslyAt",
  "includeAvailableAt",
  "includeIsOnLoan",
  "includeLegacyCharges",
  "includeCategories",
  "includeItemPrice",
  "includeItemStatus",
  "isbn",
  "publisher",
  "publishedDate",
  "subjects",
  "pageCount",
  "description",
  "notes",
];

const KNOWN_KEYS = new Set(CSV_COLUMN_KEYS);
/** Columns enabled for a new user or after Reset to defaults. */
const DEFAULT_ENABLED_KEYS = new Set([
  "includeCollection",
  "includeCallNumber",
  "author",
  "title",
  "includeBarcode",
  "includeCreatedDate",
  "includeOnlyCopy",
  "includeLoans",
  "includeLastActivity",
]);

export interface CsvColumnPreference {
  key: string;
  enabled: boolean;
}

export const createDefaultCsvColumns = (): CsvColumnPreference[] =>
  CSV_COLUMN_KEYS.map((key) => ({ key, enabled: DEFAULT_ENABLED_KEYS.has(key) }));

/**
 * Moves the column at `from` so it ends up at index `to`. Returns the same array
 * when the move is a no-op or either index is out of range.
 */
export const moveCsvColumn = (
  columns: CsvColumnPreference[],
  from: number,
  to: number,
): CsvColumnPreference[] => {
  const max = columns.length - 1;
  if (from === to || from < 0 || to < 0 || from > max || to > max) return columns;
  const next = [...columns];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
};

/**
 * Keeps known keys in their saved order (first occurrence wins) and drops unknown keys.
 * Keys missing from the saved list are appended in default order using their default enabled state.
 */
export const normalizeCsvColumns = (saved: unknown): CsvColumnPreference[] => {
  const enabledByKey = new Map<string, boolean>();
  if (Array.isArray(saved)) {
    for (const item of saved) {
      const key = (item as { key?: unknown } | null)?.key;
      if (typeof key !== "string" || !KNOWN_KEYS.has(key) || enabledByKey.has(key)) continue;
      enabledByKey.set(key, (item as { enabled?: unknown }).enabled === true);
    }
  }
  CSV_COLUMN_KEYS.forEach((key) => {
    if (!enabledByKey.has(key)) enabledByKey.set(key, DEFAULT_ENABLED_KEYS.has(key));
  });
  return Array.from(enabledByKey, ([key, enabled]) => ({ key, enabled }));
};
