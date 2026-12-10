import type {
  EntryField,
  GridCellCoord,
  GridRange,
} from "./gridSelectionTypes";
import type { EntryRow } from "./EntryInputPanel.types";

export interface EntryInputTableProps {
  entries: EntryRow[];
  onUpdateRow: (
    rowId: string,
    field: EntryField,
    value: string,
  ) => void;
  onPasteCells: (
    startRow: number,
    startField: EntryField,
    values: string[][],
  ) => void;
  onRemoveRow: (rowId: string) => void;
  onClearColumn: (field: EntryField) => void;
  onClearSelectedCells: () => void;
  selection: GridRange | null;
  activeCell: GridCellCoord | null;
  selectCell: (
    rowIndex: number,
    colIndex: number,
    expandRange?: boolean,
  ) => void;
  selectColumn: (colIndex: number) => void;
  selectRow: (rowIndex: number) => void;
  selectAll: () => void;
  clearSelection: () => void;
  startPointerSelection: (rowIndex: number, colIndex: number) => void;
  updatePointerSelection: (rowIndex: number, colIndex: number) => void;
  endPointerSelection: () => void;
}
