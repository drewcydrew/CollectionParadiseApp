import React, { useRef, useState } from "react";
import { useTheme } from "../context/ThemeContext";
import { parseAcquisitionQuantity } from "./quotaUtils";
import {
  GRID_COLUMNS,
  isCellInRange,
  isFullRowSelected,
  normalizeRange,
} from "./gridSelectionTypes";
import type { EntryField } from "./gridSelectionTypes";
import type { EntryInputTableProps } from "./EntryInputTable.types";

const COLUMN_LABELS: Record<EntryField, string> = {
  isbn: "ISBN",
  author: "Author",
  title: "Title",
  qty: "Qty",
};

const parsePastedCells = (text: string): string[][] => {
  if (!text) return [];

  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  return lines.map((line) => line.split("\t"));
};

const EntryInputTable: React.FC<EntryInputTableProps> = ({
  entries,
  onUpdateRow,
  onPasteCells,
  onRemoveRow,
  onClearColumn,
  onClearSelectedCells,
  selection,
  activeCell,
  selectCell,
  selectColumn,
  selectRow,
  selectAll,
  clearSelection,
  startPointerSelection,
  updatePointerSelection,
  endPointerSelection,
}) => {
  const { colours } = useTheme();
  const [focusedCell, setFocusedCell] = useState<{
    rowIndex: number;
    colIndex: number;
  } | null>(null);
  const isPointerGestureRef = useRef(false);
  const normalizedSelection = selection ? normalizeRange(selection) : null;
  const isAllSelected =
    normalizedSelection !== null &&
    normalizedSelection.minRow === 0 &&
    normalizedSelection.maxRow === entries.length - 1 &&
    normalizedSelection.minCol === 0 &&
    normalizedSelection.maxCol === GRID_COLUMNS.length - 1;
  const handlePointerSelectionEnd = () => {
    isPointerGestureRef.current = false;
    endPointerSelection();
  };
  const tableStyle: React.CSSProperties = {
    width: "100%",
    minWidth: 620,
    borderCollapse: "collapse",
    tableLayout: "fixed",
    color: colours.text,
    fontSize: 13,
  };
  const headerCellStyle: React.CSSProperties = {
    backgroundColor: colours.background,
    border: `1px solid ${colours.border}`,
    padding: "6px 8px",
    textAlign: "left",
    fontSize: 11,
    fontWeight: 600,
    textTransform: "uppercase",
  };
  const cellStyle: React.CSSProperties = {
    border: `1px solid ${colours.border}`,
    padding: 2,
    height: 36,
  };
  const inputBaseStyle: React.CSSProperties = {
    width: "100%",
    height: 32,
    boxSizing: "border-box",
    border: "1px solid transparent",
    borderRadius: 3,
    padding: "4px 7px",
    backgroundColor: colours.background,
    color: colours.text,
    font: "inherit",
    outline: "none",
  };
  const rowButtonStyle: React.CSSProperties = {
    border: 0,
    background: "transparent",
    color: colours.idleText,
    cursor: "pointer",
  };

  return (
    <div
      style={{ width: "100%", overflowX: "auto", marginBottom: 4 }}
      onMouseUp={handlePointerSelectionEnd}
      onMouseLeave={handlePointerSelectionEnd}
    >
      <table
        role="grid"
        aria-label="Acquisition entries"
        style={tableStyle}
      >
        <colgroup>
          <col style={{ width: 42 }} />
          <col style={{ width: "24%" }} />
          <col style={{ width: "24%" }} />
          <col style={{ width: "34%" }} />
          <col style={{ width: 80 }} />
          <col style={{ width: 38 }} />
        </colgroup>
        <thead>
          <tr>
            <th style={{ ...headerCellStyle, textAlign: "center" }}>
              <button
                type="button"
                aria-label="Select all cells"
                title="Select all cells"
                onClick={isAllSelected ? clearSelection : selectAll}
                style={rowButtonStyle}
              >
                ▦
              </button>
            </th>
            {GRID_COLUMNS.map((field, columnIndex) => (
              <th
                key={field}
                style={{
                  ...headerCellStyle,
                  borderColor:
                    normalizedSelection &&
                    normalizedSelection.minCol <= columnIndex &&
                    normalizedSelection.maxCol >= columnIndex
                      ? colours.primary
                      : colours.border,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 4,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => selectColumn(columnIndex)}
                    aria-label={`Select ${COLUMN_LABELS[field]} column`}
                    style={{
                      ...rowButtonStyle,
                      color: colours.idleText,
                      font: "inherit",
                      fontWeight: 600,
                      padding: 0,
                    }}
                  >
                    {COLUMN_LABELS[field]}
                  </button>
                  <button
                    type="button"
                    onClick={() => onClearColumn(field)}
                    aria-label={`Clear all ${COLUMN_LABELS[field]}s`}
                    title={`Clear all ${COLUMN_LABELS[field]}s`}
                    style={rowButtonStyle}
                  >
                    ×
                  </button>
                </div>
              </th>
            ))}
            <th style={headerCellStyle} aria-label="Remove row" />
          </tr>
        </thead>
        <tbody>
          {entries.map((row, rowIndex) => (
            <tr key={row._rowId}>
              <td
                style={{
                  ...cellStyle,
                  textAlign: "center",
                  backgroundColor:
                    isFullRowSelected(selection, rowIndex)
                      ? `${colours.primary}38`
                      : colours.background,
                }}
              >
                <button
                  type="button"
                  onClick={() => selectRow(rowIndex)}
                  aria-label={`Select row ${rowIndex + 1}`}
                  tabIndex={-1}
                  style={rowButtonStyle}
                >
                  {rowIndex + 1}
                </button>
              </td>
              {GRID_COLUMNS.map((field, columnIndex) => {
                const value =
                  field === "qty"
                    ? (row._qtyText ?? String(row.qty ?? 1))
                    : (row[field] ?? "");
                const selected = isCellInRange(rowIndex, columnIndex, selection);
                const focused =
                  focusedCell?.rowIndex === rowIndex &&
                  focusedCell?.colIndex === columnIndex;
                const invalidQuantity =
                  field === "qty" && parseAcquisitionQuantity(row.qty) === null;

                return (
                  <td
                    key={field}
                    style={{
                      ...cellStyle,
                      backgroundColor: selected
                        ? `${colours.primary}38`
                        : colours.background,
                      borderColor: selected ? colours.primary : colours.border,
                    }}
                  >
                    <input
                      aria-label={`${COLUMN_LABELS[field]} row ${rowIndex + 1}`}
                      type="text"
                      inputMode={field === "qty" ? "numeric" : undefined}
                      autoCapitalize={field === "isbn" ? "off" : "words"}
                      autoCorrect="off"
                      value={value}
                      onChange={(event) =>
                        onUpdateRow(row._rowId, field, event.currentTarget.value)
                      }
                      onFocus={() => {
                        setFocusedCell({ rowIndex, colIndex: columnIndex });
                        const isActiveCell =
                          activeCell?.rowIndex === rowIndex &&
                          activeCell?.colIndex === columnIndex;
                        if (!isPointerGestureRef.current && !isActiveCell) {
                          selectCell(rowIndex, columnIndex);
                        }
                      }}
                      onBlur={() => setFocusedCell(null)}
                      onPaste={(event: React.ClipboardEvent<HTMLInputElement>) => {
                        const pastedCells = parsePastedCells(
                          event.clipboardData.getData("text/plain"),
                        );
                        if (pastedCells.length === 0) return;
                        event.preventDefault();
                        onPasteCells(rowIndex, field, pastedCells);
                      }}
                      onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>) => {
                        if (event.key === "Delete") {
                          event.preventDefault();
                          onClearSelectedCells();
                        }
                        event.stopPropagation();
                      }}
                      onMouseDown={(event) => {
                        isPointerGestureRef.current = true;
                        if (event.shiftKey) {
                          selectCell(rowIndex, columnIndex, true);
                        } else {
                          startPointerSelection(rowIndex, columnIndex);
                        }
                      }}
                      onMouseEnter={() =>
                        updatePointerSelection(rowIndex, columnIndex)
                      }
                      style={{
                        ...inputBaseStyle,
                        backgroundColor: selected
                          ? `${colours.primary}38`
                          : colours.background,
                        borderColor: focused
                          ? colours.primary
                          : invalidQuantity
                            ? colours.warning
                            : selected
                              ? `${colours.primary}A0`
                              : "transparent",
                        borderWidth: focused ? 2 : 1,
                        boxShadow: focused
                          ? `0 0 0 2px ${colours.primary}`
                          : "none",
                        position: focused ? "relative" : undefined,
                        zIndex: focused ? 1 : undefined,
                        textAlign: field === "qty" ? "center" : "left",
                      }}
                    />
                  </td>
                );
              })}
              <td style={{ ...cellStyle, textAlign: "center" }}>
                <button
                  type="button"
                  onClick={() => onRemoveRow(row._rowId)}
                  aria-label={`Remove row ${rowIndex + 1}`}
                  title={`Remove row ${rowIndex + 1}`}
                  tabIndex={-1}
                  style={rowButtonStyle}
                >
                  ×
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default EntryInputTable;
