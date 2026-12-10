import type { AcquisitionSearchEntry } from "../api/acquisitionsSearch";
import type { EntryField } from "./gridSelectionTypes";
import type { PresetList } from "../utils/presetLists";

export type EntryRow = AcquisitionSearchEntry & {
  _rowId: string;
  _qtyText?: string;
};

export interface EntryInputPanelProps {
  entries: EntryRow[];
  onAddRow: () => void;
  onUpdateRow: (
    rowId: string,
    field: "isbn" | "author" | "title" | "qty",
    value: string,
  ) => void;
  onBatchUpdateCells?: (
    updates: {
      rowId: string;
      field: "isbn" | "author" | "title" | "qty";
      value: string;
    }[],
  ) => void;
  onPasteCells: (
    startRow: number,
    startField: EntryField,
    values: string[][],
  ) => void;
  onClearColumn?: (field: "isbn" | "author" | "title" | "qty") => void;
  onBatchRemoveRows?: (rowIds: string[]) => void;
  onRemoveRow: (rowId: string) => void;
  onBulkPaste: (text: string) => void;
  activePreset: PresetList | null;
  onOpenPresets: () => void;
  onClearPreset: () => void;
  canSearch: boolean;
  isLoading: boolean;
  onSearch: () => void;
  requestedCopyCount: number;
  entryInputExpanded: boolean;
  onToggleExpanded: () => void;
}
