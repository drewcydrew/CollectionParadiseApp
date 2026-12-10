export type EntryField = "isbn" | "author" | "title" | "qty";

export const GRID_COLUMNS: readonly EntryField[] = [
  "isbn",
  "author",
  "title",
  "qty",
] as const;

export interface GridCellCoord {
  rowIndex: number;
  colIndex: number;
}

export interface GridRange {
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number;
}

export interface NormalizedRange {
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
}

export const normalizeRange = (range: GridRange): NormalizedRange => ({
  minRow: Math.min(range.startRow, range.endRow),
  maxRow: Math.max(range.startRow, range.endRow),
  minCol: Math.min(range.startCol, range.endCol),
  maxCol: Math.max(range.startCol, range.endCol),
});

export const isCellInRange = (
  rowIndex: number,
  colIndex: number,
  range: GridRange | null,
): boolean => {
  if (!range) return false;
  const { minRow, maxRow, minCol, maxCol } = normalizeRange(range);
  return (
    rowIndex >= minRow &&
    rowIndex <= maxRow &&
    colIndex >= minCol &&
    colIndex <= maxCol
  );
};

export const isCellActive = (
  rowIndex: number,
  colIndex: number,
  activeCell: GridCellCoord | null,
): boolean => {
  if (!activeCell) return false;
  return activeCell.rowIndex === rowIndex && activeCell.colIndex === colIndex;
};

export const getSelectedCellCount = (range: GridRange | null): number => {
  if (!range) return 0;
  const { minRow, maxRow, minCol, maxCol } = normalizeRange(range);
  return (maxRow - minRow + 1) * (maxCol - minCol + 1);
};

export const isFullColumnSelected = (
  range: GridRange | null,
  colIndex: number,
  totalRows: number,
): boolean => {
  if (!range || totalRows === 0) return false;
  const { minRow, maxRow, minCol, maxCol } = normalizeRange(range);
  return (
    minRow === 0 &&
    maxRow === totalRows - 1 &&
    minCol <= colIndex &&
    maxCol >= colIndex
  );
};

export const isFullRowSelected = (
  range: GridRange | null,
  rowIndex: number,
): boolean => {
  if (!range) return false;
  const { minRow, maxRow, minCol, maxCol } = normalizeRange(range);
  return (
    minCol === 0 &&
    maxCol === GRID_COLUMNS.length - 1 &&
    rowIndex >= minRow &&
    rowIndex <= maxRow
  );
};
