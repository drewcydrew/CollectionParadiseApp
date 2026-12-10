import React, { useState, useCallback, useRef, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import Panel from "../components/Panel";
import Button, { IconButton } from "../components/Button";
import Badge from "../components/Badge";
import { parseEntryLines } from "../utils/acquisitionEntries";
import { parseAcquisitionQuantity } from "./quotaUtils";
import {
  EntryField,
  GRID_COLUMNS,
  isCellInRange,
  isCellActive,
  getSelectedCellCount,
  isFullColumnSelected,
  isFullRowSelected,
  normalizeRange,
} from "./gridSelectionTypes";
import { useGridSelection } from "./useGridSelection";
import EntryInputTable from "./EntryInputTable";
import type {
  EntryInputPanelProps,
  EntryRow,
} from "./EntryInputPanel.types";

export type { EntryInputPanelProps, EntryRow } from "./EntryInputPanel.types";

const COLUMN_LABELS: Record<EntryField, string> = {
  isbn: "ISBN",
  author: "Author",
  title: "Title",
  qty: "Qty",
};

const EntryInputPanel: React.FC<EntryInputPanelProps> = ({
  entries,
  onAddRow,
  onUpdateRow,
  onPasteCells,
  onBatchUpdateCells,
  onClearColumn,
  onBatchRemoveRows,
  onRemoveRow,
  onBulkPaste,
  activePreset,
  onOpenPresets,
  onClearPreset,
  canSearch,
  isLoading,
  onSearch,
  requestedCopyCount,
  entryInputExpanded,
  onToggleExpanded,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const [pasteExpanded, setPasteExpanded] = useState(false);
  const [pasteText, setPasteText] = useState("");

  const {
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
  } = useGridSelection({ entries, onAddRow });

  const pasteRowCount = pasteText.trim()
    ? parseEntryLines(pasteText).length
    : 0;

  const handleParseAndAdd = () => {
    if (!pasteText.trim()) return;
    onBulkPaste(pasteText);
    setPasteText("");
    setPasteExpanded(false);
  };

  const selectedCellCount = getSelectedCellCount(selection);
  const isAllSelected =
    selection !== null &&
    entries.length > 0 &&
    selection.startRow === 0 &&
    selection.startCol === 0 &&
    selection.endRow === entries.length - 1 &&
    selection.endCol === GRID_COLUMNS.length - 1;

  // Clear selected cells
  const handleClearSelectedCells = useCallback(() => {
    if (!selection || selectedCellCount === 0) return;

    // Check if entire column is selected
    for (let c = 0; c < GRID_COLUMNS.length; c++) {
      if (isFullColumnSelected(selection, c, entries.length)) {
        if (onClearColumn) {
          onClearColumn(GRID_COLUMNS[c]);
          return;
        }
      }
    }

    const selectedCells = getSelectedCells();
    if (selectedCells.length === 0) return;

    if (onBatchUpdateCells) {
      onBatchUpdateCells(
        selectedCells.map((c) => ({
          rowId: c.rowId,
          field: c.field,
          value: "",
        })),
      );
    } else {
      for (const cell of selectedCells) {
        onUpdateRow(cell.rowId, cell.field, "");
      }
    }
  }, [
    entries.length,
    getSelectedCells,
    onBatchUpdateCells,
    onClearColumn,
    onUpdateRow,
    selectedCellCount,
    selection,
  ]);

  // Delete selected rows
  const handleDeleteSelectedRows = useCallback(() => {
    if (!selection) return;
    const { minRow, maxRow } = normalizeRange(selection);
    const rowIdsToDelete: string[] = [];
    for (let r = minRow; r <= maxRow; r++) {
      if (entries[r]) {
        rowIdsToDelete.push(entries[r]._rowId);
      }
    }

    if (rowIdsToDelete.length === 0) return;

    if (onBatchRemoveRows) {
      onBatchRemoveRows(rowIdsToDelete);
    } else {
      for (const rowId of rowIdsToDelete) {
        onRemoveRow(rowId);
      }
    }
    clearSelection();
  }, [clearSelection, entries, onBatchRemoveRows, onRemoveRow, selection]);

  // Handle column header clear button click
  const handleDirectColumnClear = (field: EntryField) => {
    if (onClearColumn) {
      onClearColumn(field);
    } else if (onBatchUpdateCells) {
      onBatchUpdateCells(
        entries.map((row) => ({
          rowId: row._rowId,
          field,
          value: "",
        })),
      );
    } else {
      for (const row of entries) {
        onUpdateRow(row._rowId, field, "");
      }
    }
  };

  // Keyboard navigation on Web
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent | any) => {
      const key = e.key;

      if (isEditing) {
        if (key === "Escape") {
          setIsEditing(false);
          e.preventDefault?.();
        } else if (key === "Enter") {
          setIsEditing(false);
          navigateCell("down");
          e.preventDefault?.();
        } else if (key === "Tab") {
          setIsEditing(false);
          navigateCell(e.shiftKey ? "left" : "right");
          e.preventDefault?.();
        }
        return;
      }

      if (key === "Backspace" || key === "Delete") {
        handleClearSelectedCells();
        e.preventDefault?.();
      } else if (key === "ArrowUp") {
        navigateCell("up", e.shiftKey);
        e.preventDefault?.();
      } else if (key === "ArrowDown") {
        navigateCell("down", e.shiftKey);
        e.preventDefault?.();
      } else if (key === "ArrowLeft") {
        navigateCell("left", e.shiftKey);
        e.preventDefault?.();
      } else if (key === "ArrowRight") {
        navigateCell("right", e.shiftKey);
        e.preventDefault?.();
      } else if (key === "Tab") {
        navigateCell(e.shiftKey ? "left" : "right");
        e.preventDefault?.();
      } else if (key === "Enter" || key === "F2") {
        if (activeCell) {
          setIsEditing(true);
        }
        e.preventDefault?.();
      } else if (key === "Escape") {
        clearSelection();
        e.preventDefault?.();
      } else if ((e.ctrlKey || e.metaKey) && (key === "a" || key === "A")) {
        selectAll();
        e.preventDefault?.();
      } else if ((e.ctrlKey || e.metaKey) && (key === "c" || key === "C")) {
        void copySelectedCellsToClipboard();
        e.preventDefault?.();
      } else if (
        key &&
        key.length === 1 &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
        // Alphanumeric key pressed on a cell -> enter editing mode with this key
        if (activeCell) {
          setIsEditing(true);
        }
      }
    },
    [
      activeCell,
      copySelectedCellsToClipboard,
      clearSelection,
      handleClearSelectedCells,
      isEditing,
      navigateCell,
      selectAll,
      setIsEditing,
    ],
  );

  // Focus management when editing mode changes
  const activeInputRef = useRef<TextInput>(null);
  useEffect(() => {
    if (isEditing && activeInputRef.current) {
      activeInputRef.current.focus();
    }
  }, [isEditing, activeCell]);

  // Selection summary label
  const getSelectionSummaryText = (): string => {
    if (!selection) return "";
    if (isAllSelected) return `All cells selected (${selectedCellCount})`;

    for (let c = 0; c < GRID_COLUMNS.length; c++) {
      if (isFullColumnSelected(selection, c, entries.length)) {
        return `All ${COLUMN_LABELS[GRID_COLUMNS[c]]}s selected (${entries.length})`;
      }
    }

    const { minRow, maxRow } = normalizeRange(selection);
    if (isFullRowSelected(selection, minRow) && minRow === maxRow) {
      return `Row ${minRow + 1} selected`;
    }
    if (isFullRowSelected(selection, minRow) && maxRow > minRow) {
      return `${maxRow - minRow + 1} rows selected`;
    }

    return `${selectedCellCount} cell${selectedCellCount !== 1 ? "s" : ""} selected`;
  };

  const isFullRowSelectionActive =
    selection !== null &&
    isFullRowSelected(selection, normalizeRange(selection).minRow);

  const renderSearchButton = () => (
    <Button
      label="Search"
      variant="primary"
      size="sm"
      icon="search-outline"
      loading={isLoading}
      onPress={onSearch}
      disabled={!canSearch}
      accessibilityLabel={
        isLoading ? "Searching acquisitions" : "Search acquisitions"
      }
      accessibilityState={{ disabled: !canSearch, busy: isLoading }}
    />
  );

  return (
    <Panel
      style={[
        themedStyles.panel,
        Platform.OS === "web" && themedStyles.webFocusablePanel,
      ]}
      title="Acquisition Titles"
      summary={
        !entryInputExpanded && activePreset ? ` (${activePreset.label})` : ""
      }
      collapsible
      expanded={entryInputExpanded}
      onExpandedChange={onToggleExpanded}
      collapseAccessibilityLabel={
        entryInputExpanded ? "Collapse input panel" : "Expand input panel"
      }
      titleAdornment={
        <Badge
          label={requestedCopyCount}
          accessibilityLabel={`${requestedCopyCount} requested ${requestedCopyCount === 1 ? "copy" : "copies"}`}
          variant="solid"
          tone="primary"
          size="sm"
        />
      }
      headerActions={
        <>
          {renderSearchButton()}
          <Button
            label="Presets"
            variant="secondary"
            size="sm"
            icon="library-outline"
            onPress={onOpenPresets}
            accessibilityLabel="Open preset lists"
          />
        </>
      }
      {...(Platform.OS === "web"
        ? ({
            onKeyDown: handleKeyDown,
            tabIndex: 0,
          } as any)
        : {})}
    >
      <>
        {/* Active preset chip */}
        {activePreset !== null && (
          <View style={themedStyles.presetChip}>
            <View style={themedStyles.presetChipLeft}>
              <Ionicons
                name="checkmark-circle"
                size={16}
                color={colours.primary}
                style={{ marginRight: 6 }}
              />
              <View>
                <Text style={themedStyles.presetChipLabel}>
                  {activePreset.label}
                </Text>
                <Text style={themedStyles.presetChipDescription}>
                  {activePreset.description} · loaded below for review
                </Text>
              </View>
            </View>
            <IconButton
              icon="close"
              variant="ghost"
              size="sm"
              accessibilityLabel="Clear active preset"
              onPress={onClearPreset}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            />
          </View>
        )}

        {/* Contextual Selection Toolbar */}
        {selection !== null && selectedCellCount > 0 && (
          <View style={themedStyles.selectionToolbar}>
            <View style={themedStyles.selectionToolbarLeft}>
              <Ionicons
                name="checkbox-outline"
                size={15}
                color={colours.primary}
                style={{ marginRight: 6 }}
              />
              <Text style={themedStyles.selectionSummaryText}>
                {getSelectionSummaryText()}
              </Text>
            </View>
            <View style={themedStyles.selectionToolbarActions}>
              <Button
                label="Clear"
                variant="neutral"
                size="sm"
                icon="backspace-outline"
                onPress={handleClearSelectedCells}
                accessibilityLabel="Clear values in selected cells"
              />

              {isFullRowSelectionActive && (
                <Button
                  label="Delete Rows"
                  variant="destructive"
                  size="sm"
                  icon="trash-outline"
                  onPress={handleDeleteSelectedRows}
                  accessibilityLabel="Delete selected rows"
                />
              )}

              <Button
                label="Copy"
                variant="neutral"
                size="sm"
                icon="copy-outline"
                onPress={() => void copySelectedCellsToClipboard()}
                accessibilityLabel="Copy selected cells"
              />

              <IconButton
                icon="close"
                variant="ghost"
                size="sm"
                accessibilityLabel="Deselect cells"
                style={themedStyles.toolbarCloseButton}
                onPress={clearSelection}
              />
            </View>
          </View>
        )}

        {Platform.OS === "web" ? (
          <EntryInputTable
            entries={entries}
            onUpdateRow={onUpdateRow}
            onPasteCells={onPasteCells}
            onRemoveRow={onRemoveRow}
            onClearColumn={handleDirectColumnClear}
            onClearSelectedCells={handleClearSelectedCells}
            selection={selection}
            activeCell={activeCell}
            selectCell={selectCell}
            selectColumn={selectColumn}
            selectRow={selectRow}
            selectAll={selectAll}
            clearSelection={clearSelection}
            startPointerSelection={startPointerSelection}
            updatePointerSelection={updatePointerSelection}
            endPointerSelection={endPointerSelection}
          />
        ) : (
          <View style={themedStyles.gridTable}>
          {/* Table Header Row */}
          <View style={themedStyles.gridHeaderRow}>
            {/* Top-Left Select All Corner Gutter */}
            <TouchableOpacity
              style={[
                themedStyles.gutterCell,
                themedStyles.gutterHeaderCell,
                isAllSelected && themedStyles.gutterHeaderActive,
              ]}
              onPress={isAllSelected ? clearSelection : selectAll}
              accessibilityLabel="Select all cells"
            >
              <Ionicons
                name={isAllSelected ? "checkbox" : "grid-outline"}
                size={13}
                color={isAllSelected ? colours.primary : colours.idleText}
              />
            </TouchableOpacity>

            {/* Column Headers */}
            {GRID_COLUMNS.map((colField, colIdx) => {
              const isColSelected = isFullColumnSelected(
                selection,
                colIdx,
                entries.length,
              );
              return (
                <View
                  key={colField}
                  style={[
                    themedStyles.gridHeaderCellWrap,
                    colField === "isbn" && themedStyles.isbnCol,
                    colField === "author" && themedStyles.authorCol,
                    colField === "title" && themedStyles.titleCol,
                    colField === "qty" && [
                      themedStyles.qtyCol,
                      themedStyles.qtyHeaderCellWrap,
                    ],
                    isColSelected && themedStyles.gridHeaderCellSelected,
                  ]}
                >
                  <TouchableOpacity
                    style={themedStyles.gridHeaderCellContent}
                    onPress={() => selectColumn(colIdx)}
                    accessibilityLabel={`Select ${COLUMN_LABELS[colField]} column`}
                  >
                    <Text
                      style={[
                        themedStyles.rowHeaderCell,
                        isColSelected && { color: colours.primary },
                      ]}
                    >
                      {COLUMN_LABELS[colField]}
                    </Text>
                  </TouchableOpacity>

                  {/* Quick clear column icon */}
                  <TouchableOpacity
                    style={themedStyles.columnClearButton}
                    onPress={() => handleDirectColumnClear(colField)}
                    accessibilityLabel={`Clear all ${COLUMN_LABELS[colField]}s`}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  >
                    <Ionicons
                      name="backspace-outline"
                      size={13}
                      color={colours.idleText}
                    />
                  </TouchableOpacity>
                </View>
              );
            })}

            <View style={themedStyles.removeColSpacer} />
          </View>

          {/* Grid Data Rows */}
          {entries.map((row, rowIdx) => {
            const isRowFullySelected = isFullRowSelected(selection, rowIdx);

            return (
              <View key={row._rowId} style={themedStyles.gridRow}>
                {/* Row Number Gutter */}
                <TouchableOpacity
                  style={[
                    themedStyles.gutterCell,
                    isRowFullySelected && themedStyles.gutterCellSelected,
                  ]}
                  onPress={() => selectRow(rowIdx)}
                  accessibilityLabel={`Select row ${rowIdx + 1}`}
                >
                  <Text
                    style={[
                      themedStyles.gutterText,
                      isRowFullySelected && themedStyles.gutterTextSelected,
                    ]}
                  >
                    {rowIdx + 1}
                  </Text>
                </TouchableOpacity>

                {/* Cell: ISBN (Col 0), Author (Col 1), Title (Col 2), Qty (Col 3) */}
                {GRID_COLUMNS.map((colField, colIdx) => {
                  const inRange = isCellInRange(rowIdx, colIdx, selection);
                  const active = isCellActive(rowIdx, colIdx, activeCell);
                  const cellEditing = active && isEditing;
                  const cellValue =
                    colField === "qty"
                      ? (row._qtyText ??
                        (row.qty !== undefined && row.qty !== null
                          ? String(row.qty)
                          : "1"))
                      : ((row[colField] ?? "") as string);

                  if (cellEditing) {
                    return (
                      <View
                        key={colField}
                        style={[
                          themedStyles.cellWrap,
                          colField === "isbn" && themedStyles.isbnCol,
                          colField === "author" && themedStyles.authorCol,
                          colField === "title" && themedStyles.titleCol,
                          colField === "qty" && [
                            themedStyles.qtyCol,
                            themedStyles.qtyCellWrap,
                          ],
                          themedStyles.cellActiveEditing,
                        ]}
                      >
                        <TextInput
                          ref={activeInputRef}
                          style={[
                            themedStyles.editingInput,
                            colField === "qty" && themedStyles.qtyEditingInput,
                          ]}
                          value={cellValue}
                          keyboardType={
                            colField === "qty" ? "number-pad" : "default"
                          }
                          onChangeText={(val) =>
                            onUpdateRow(row._rowId, colField, val)
                          }
                          autoCapitalize={
                            colField === "isbn"
                              ? "none"
                              : colField === "qty"
                                ? "none"
                                : "words"
                          }
                          autoCorrect={false}
                          onBlur={() => setIsEditing(false)}
                          onSubmitEditing={() => {
                            setIsEditing(false);
                            navigateCell("down");
                          }}
                        />
                      </View>
                    );
                  }

                  return (
                    <TouchableOpacity
                      key={colField}
                      activeOpacity={0.85}
                      style={[
                        themedStyles.cellWrap,
                        colField === "isbn" && themedStyles.isbnCol,
                        colField === "author" && themedStyles.authorCol,
                        colField === "title" && themedStyles.titleCol,
                        colField === "qty" && [
                          themedStyles.qtyCol,
                          themedStyles.qtyCellWrap,
                        ],
                        inRange && themedStyles.cellSelected,
                        active && themedStyles.cellActive,
                        colField === "qty" &&
                          parseAcquisitionQuantity(row.qty) === null && {
                            borderColor: colours.warning,
                            borderWidth: 1,
                          },
                      ]}
                      onPress={() => {
                        if (active && !isEditing) {
                          setIsEditing(true);
                        } else {
                          selectCell(rowIdx, colIdx);
                        }
                      }}
                      {...(Platform.OS === "web"
                        ? ({
                            onMouseDown: (e: any) => {
                              if (e.shiftKey) {
                                selectCell(rowIdx, colIdx, true);
                              } else {
                                startPointerSelection(rowIdx, colIdx);
                              }
                            },
                            onMouseEnter: () =>
                              updatePointerSelection(rowIdx, colIdx),
                            onDoubleClick: () => {
                              selectCell(rowIdx, colIdx);
                              setIsEditing(true);
                            },
                          } as any)
                        : {})}
                    >
                      <Text
                        numberOfLines={1}
                        style={[
                          themedStyles.cellText,
                          colField === "qty" && themedStyles.qtyCellText,
                          !cellValue && themedStyles.cellTextPlaceholder,
                          inRange && themedStyles.cellTextSelected,
                        ]}
                      >
                        {cellValue || COLUMN_LABELS[colField]}
                      </Text>
                    </TouchableOpacity>
                  );
                })}

                {/* Remove Row Button */}
                <TouchableOpacity
                  style={themedStyles.removeRowButton}
                  onPress={() => onRemoveRow(row._rowId)}
                  accessibilityLabel={`Remove row ${rowIdx + 1}`}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                >
                  <Ionicons
                    name="close-circle"
                    size={18}
                    color={colours.idleText}
                  />
                </TouchableOpacity>
              </View>
            );
          })}
          </View>
        )}

        {/* Add Row Button & Quick Clear Buttons */}
        <View style={themedStyles.gridFooterRow}>
          <Button
            label="Add Row"
            variant="ghost"
            size="sm"
            icon="add"
            style={themedStyles.addRowButton}
            onPress={onAddRow}
          />

          <View style={themedStyles.quickClearActions}>
            <Button
              label="Clear ISBNs"
              variant="neutral"
              size="sm"
              icon="trash-outline"
              onPress={() => handleDirectColumnClear("isbn")}
              accessibilityLabel="Clear all ISBNs"
            />
          </View>
        </View>

        {/* Bulk paste */}
        <Button
          label="Paste ISBN / Author / Title rows"
          variant="ghost"
          size="sm"
          icon={pasteExpanded ? "chevron-up" : "chevron-down"}
          style={themedStyles.pasteToggle}
          onPress={() => setPasteExpanded((v) => !v)}
        />

        {pasteExpanded && (
          <View>
            <TextInput
              style={themedStyles.pasteInput}
              multiline
              placeholder={
                'Paste spreadsheet columns: ISBN, Author, Title\nOr CSV: "0","Micallef, Shaun","Title"'
              }
              placeholderTextColor={colours.idleText}
              value={pasteText}
              onChangeText={setPasteText}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {pasteText.trim() ? (
              <Text style={themedStyles.pastePreviewText}>
                {pasteRowCount} {pasteRowCount === 1 ? "row" : "rows"} detected
              </Text>
            ) : null}
            <Button
              label="Parse & Add"
              variant="secondary"
              size="sm"
              style={themedStyles.parseButton}
              onPress={handleParseAndAdd}
              disabled={!pasteText.trim()}
            />
          </View>
        )}

        {entries.some((row) => parseAcquisitionQuantity(row.qty) === null) && (
          <Text
            style={{ color: colours.warning, fontSize: 12, marginBottom: 6 }}
          >
            Quantities must be positive whole numbers.
          </Text>
        )}
      </>
    </Panel>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    panel: {
      marginVertical: 8,
    },
    webFocusablePanel: {
      outlineStyle: "none" as any,
    },
    presetChip: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      padding: 12,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.primary,
      backgroundColor: colours.background,
      marginBottom: 10,
    },
    presetChipLeft: {
      flexDirection: "row",
      alignItems: "center",
      flex: 1,
    },
    presetChipLabel: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.text,
    },
    presetChipDescription: {
      fontSize: 12,
      color: colours.idleText,
      marginTop: 2,
    },

    // Selection Toolbar
    selectionToolbar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.primary,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 6,
      marginBottom: 10,
    },
    selectionToolbarLeft: {
      flexDirection: "row",
      alignItems: "center",
      flex: 1,
    },
    selectionSummaryText: {
      fontSize: 12,
      fontWeight: "600",
      color: colours.text,
    },
    selectionToolbarActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    toolbarCloseButton: { marginLeft: 4 },

    // Grid Layout
    gridTable: {
      width: "100%",
      marginBottom: 4,
    },
    gridHeaderRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 2,
      marginBottom: 4,
    },
    gutterCell: {
      width: 28,
      height: 32,
      alignItems: "center",
      justifyContent: "center",
      marginRight: 6,
      borderRadius: 4,
    },
    gutterHeaderCell: {
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
    },
    gutterHeaderActive: {
      borderColor: colours.primary,
      backgroundColor: colours.background,
    },
    gutterCellSelected: {
      backgroundColor: colours.primary,
    },
    gutterText: {
      fontSize: 10,
      fontWeight: "600",
      color: colours.idleText,
    },
    gutterTextSelected: {
      color: colours.panelBackground,
      fontWeight: "700",
    },
    gridHeaderCellWrap: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 6,
      paddingHorizontal: 8,
      paddingVertical: 4,
      marginRight: 6,
      height: 30,
    },
    gridHeaderCellSelected: {
      borderColor: colours.primary,
      backgroundColor: colours.background,
    },
    gridHeaderCellContent: {
      flex: 1,
    },
    rowHeaderCell: {
      fontSize: 11,
      fontWeight: "600",
      color: colours.idleText,
      textTransform: "uppercase",
    },
    columnClearButton: {
      padding: 2,
      marginLeft: 4,
    },

    // Column flex ratios
    isbnCol: {
      flex: 1,
    },
    authorCol: {
      flex: 1,
    },
    titleCol: {
      flex: 1.4,
    },
    qtyCol: {
      width: 68,
      minWidth: 68,
      maxWidth: 68,
      flexShrink: 0,
      flexGrow: 0,
    },
    qtyHeaderCellWrap: {
      paddingHorizontal: 6,
      justifyContent: "space-between",
    },
    qtyCellWrap: {
      paddingHorizontal: 4,
      alignItems: "center",
      justifyContent: "center",
    },
    qtyCellText: {
      textAlign: "center",
      width: "100%",
      fontWeight: "600",
    },
    qtyEditingInput: {
      textAlign: "center",
      paddingHorizontal: 0,
    },
    removeColSpacer: {
      width: 24,
    },

    // Row & Cells
    gridRow: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 6,
    },
    cellWrap: {
      height: 34,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 6,
      paddingHorizontal: 8,
      justifyContent: "center",
      backgroundColor: colours.background,
      marginRight: 6,
    },
    cellSelected: {
      borderColor: colours.primary,
      backgroundColor: `${colours.primary}18`,
    },
    cellActive: {
      borderWidth: 2,
      borderColor: colours.primary,
    },
    cellActiveEditing: {
      borderWidth: 2,
      borderColor: colours.primary,
      paddingHorizontal: 0,
    },
    cellText: {
      fontSize: 13,
      color: colours.text,
    },
    cellTextPlaceholder: {
      color: colours.idleText,
      fontSize: 12,
      fontStyle: "italic",
    },
    cellTextSelected: {
      fontWeight: "500",
    },
    editingInput: {
      flex: 1,
      paddingHorizontal: 8,
      paddingVertical: 0,
      fontSize: 13,
      color: colours.text,
      backgroundColor: colours.background,
      borderRadius: 4,
    },
    removeRowButton: {
      width: 24,
      alignItems: "center",
      justifyContent: "center",
    },

    // Footer actions
    gridFooterRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: 4,
      marginBottom: 10,
    },
    addRowButton: { alignSelf: "flex-start" },
    quickClearActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },

    // Paste & Search
    pasteToggle: { alignSelf: "flex-start", marginBottom: 8 },
    pasteInput: {
      height: 90,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      fontSize: 13,
      color: colours.text,
      backgroundColor: colours.background,
      textAlignVertical: "top",
      marginBottom: 8,
    },
    pastePreviewText: {
      fontSize: 12,
      color: colours.idleText,
      marginBottom: 8,
    },
    parseButton: { alignSelf: "flex-start", marginBottom: 8 },
  });

export default EntryInputPanel;
