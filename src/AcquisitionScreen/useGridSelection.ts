import { useState, useCallback, useRef } from "react";
import * as Clipboard from "expo-clipboard";
import {
  EntryField,
  GRID_COLUMNS,
  GridCellCoord,
  GridRange,
  normalizeRange,
} from "./gridSelectionTypes";
import type { EntryRow } from "./EntryInputPanel.types";

export interface SelectedCellData {
  rowIndex: number;
  colIndex: number;
  field: EntryField;
  rowId: string;
  value: string;
}

export interface UseGridSelectionProps {
  entries: EntryRow[];
  onAddRow?: () => void;
}

export const useGridSelection = ({ entries, onAddRow }: UseGridSelectionProps) => {
  const [selection, setSelection] = useState<GridRange | null>(null);
  const [activeCell, setActiveCell] = useState<GridCellCoord | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const isPointerSelectingRef = useRef(false);

  const rowCount = entries.length;
  const colCount = GRID_COLUMNS.length;

  const clampRow = useCallback(
    (row: number) => Math.max(0, Math.min(row, rowCount - 1)),
    [rowCount],
  );
  const clampCol = useCallback(
    (col: number) => Math.max(0, Math.min(col, colCount - 1)),
    [colCount],
  );

  const selectCell = useCallback(
    (rowIndex: number, colIndex: number, expandRange = false) => {
      const r = clampRow(rowIndex);
      const c = clampCol(colIndex);

      if (expandRange && activeCell) {
        setSelection({
          startRow: activeCell.rowIndex,
          startCol: activeCell.colIndex,
          endRow: r,
          endCol: c,
        });
      } else {
        setActiveCell({ rowIndex: r, colIndex: c });
        setSelection({
          startRow: r,
          startCol: c,
          endRow: r,
          endCol: c,
        });
      }
      setIsEditing(false);
    },
    [activeCell, clampCol, clampRow],
  );

  const selectColumn = useCallback(
    (colIndex: number) => {
      if (rowCount === 0) return;
      const c = clampCol(colIndex);
      setActiveCell({ rowIndex: 0, colIndex: c });
      setSelection({
        startRow: 0,
        startCol: c,
        endRow: rowCount - 1,
        endCol: c,
      });
      setIsEditing(false);
    },
    [clampCol, rowCount],
  );

  const selectRow = useCallback(
    (rowIndex: number) => {
      if (rowCount === 0) return;
      const r = clampRow(rowIndex);
      setActiveCell({ rowIndex: r, colIndex: 0 });
      setSelection({
        startRow: r,
        startCol: 0,
        endRow: r,
        endCol: colCount - 1,
      });
      setIsEditing(false);
    },
    [clampRow, colCount, rowCount],
  );

  const selectAll = useCallback(() => {
    if (rowCount === 0) return;
    setActiveCell({ rowIndex: 0, colIndex: 0 });
    setSelection({
      startRow: 0,
      startCol: 0,
      endRow: rowCount - 1,
      endCol: colCount - 1,
    });
    setIsEditing(false);
  }, [colCount, rowCount]);

  const clearSelection = useCallback(() => {
    setSelection(null);
    setActiveCell(null);
    setIsEditing(false);
  }, []);

  const startPointerSelection = useCallback(
    (rowIndex: number, colIndex: number) => {
      isPointerSelectingRef.current = true;
      const r = clampRow(rowIndex);
      const c = clampCol(colIndex);
      setActiveCell({ rowIndex: r, colIndex: c });
      setSelection({
        startRow: r,
        startCol: c,
        endRow: r,
        endCol: c,
      });
      setIsEditing(false);
    },
    [clampCol, clampRow],
  );

  const updatePointerSelection = useCallback(
    (rowIndex: number, colIndex: number) => {
      if (!isPointerSelectingRef.current || !activeCell) return;
      const r = clampRow(rowIndex);
      const c = clampCol(colIndex);
      setSelection({
        startRow: activeCell.rowIndex,
        startCol: activeCell.colIndex,
        endRow: r,
        endCol: c,
      });
    },
    [activeCell, clampCol, clampRow],
  );

  const endPointerSelection = useCallback(() => {
    isPointerSelectingRef.current = false;
  }, []);

  const navigateCell = useCallback(
    (
      direction: "up" | "down" | "left" | "right",
      expandSelection = false,
    ) => {
      if (!activeCell && rowCount > 0) {
        selectCell(0, 0);
        return;
      }
      if (!activeCell) return;

      const currentSelection = selection || {
        startRow: activeCell.rowIndex,
        startCol: activeCell.colIndex,
        endRow: activeCell.rowIndex,
        endCol: activeCell.colIndex,
      };

      const targetRow = expandSelection ? currentSelection.endRow : activeCell.rowIndex;
      const targetCol = expandSelection ? currentSelection.endCol : activeCell.colIndex;

      let nextRow = targetRow;
      let nextCol = targetCol;

      switch (direction) {
        case "up":
          nextRow = Math.max(0, targetRow - 1);
          break;
        case "down":
          if (targetRow + 1 >= rowCount && onAddRow && !expandSelection) {
            onAddRow();
            nextRow = targetRow + 1;
          } else {
            nextRow = Math.min(rowCount - 1, targetRow + 1);
          }
          break;
        case "left":
          nextCol = Math.max(0, targetCol - 1);
          break;
        case "right":
          nextCol = Math.min(colCount - 1, targetCol + 1);
          break;
      }

      if (expandSelection) {
        setSelection({
          startRow: activeCell.rowIndex,
          startCol: activeCell.colIndex,
          endRow: nextRow,
          endCol: nextCol,
        });
      } else {
        setActiveCell({ rowIndex: nextRow, colIndex: nextCol });
        setSelection({
          startRow: nextRow,
          startCol: nextCol,
          endRow: nextRow,
          endCol: nextCol,
        });
      }
      setIsEditing(false);
    },
    [activeCell, colCount, onAddRow, rowCount, selectCell, selection],
  );

  const getSelectedCells = useCallback((): SelectedCellData[] => {
    if (!selection) return [];
    const { minRow, maxRow, minCol, maxCol } = normalizeRange(selection);
    const result: SelectedCellData[] = [];

    for (let r = minRow; r <= maxRow; r++) {
      const entry = entries[r];
      if (!entry) continue;
      for (let c = minCol; c <= maxCol; c++) {
        const field = GRID_COLUMNS[c];
        result.push({
          rowIndex: r,
          colIndex: c,
          field,
          rowId: entry._rowId,
          value: (entry[field] ?? "") as string,
        });
      }
    }
    return result;
  }, [entries, selection]);

  const copySelectedCellsToClipboard = useCallback(async () => {
    if (!selection) return;
    const { minRow, maxRow, minCol, maxCol } = normalizeRange(selection);
    const lines: string[] = [];

    for (let r = minRow; r <= maxRow; r++) {
      const entry = entries[r];
      if (!entry) continue;
      const rowCells: string[] = [];
      for (let c = minCol; c <= maxCol; c++) {
        const field = GRID_COLUMNS[c];
        rowCells.push((entry[field] ?? "") as string);
      }
      lines.push(rowCells.join("\t"));
    }

    if (lines.length > 0) {
      await Clipboard.setStringAsync(lines.join("\n"));
    }
  }, [entries, selection]);

  return {
    selection,
    activeCell,
    isEditing,
    setIsEditing,
    selectCell,
    selectColumn,
    selectRow,
    selectAll,
    clearSelection,
    startPointerSelection,
    updatePointerSelection,
    endPointerSelection,
    navigateCell,
    getSelectedCells,
    copySelectedCellsToClipboard,
  };
};
