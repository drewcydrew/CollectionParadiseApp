import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  ScrollView,
  Platform,
  StyleProp,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Button, { IconButton } from "../components/Button";
import ButtonGroup from "../components/ButtonGroup";
import Chip from "../components/Chip";
import { useControlInteraction } from "../components/ui/controlTokens";
import * as Clipboard from "expo-clipboard";
import { useTheme } from "../context/ThemeContext";
import { Crop } from "../types/types";
import { CsvExportPreferences } from "../context/ExportPreferencesContext";
import { filterActiveBooks, sortBooksByColumn } from "../utils/bookHelpers";
import {
  DEFAULT_RECENT_LOAN_MONTHS,
  RECENT_LOAN_MONTH_OPTIONS,
} from "../utils/bookExportFields";
import {
  createDefaultCsvColumns,
  CsvColumnPreference,
  moveCsvColumn,
} from "../utils/csvColumnKeys";
import {
  CsvFormatOptions,
  CsvOutputColumn,
  CsvTable,
  buildCsvOutputColumns,
  buildCsvTable,
  formatColumnForClipboard,
  formatCropForClipboard,
  formatCropForCSV,
  formatCropForTxt,
  getCsvColumnLabel,
} from "./exportFormatters";
import { csvPreviewStyles } from "./csvPreviewStyles";
import {
  DATE_MODE_FIELD_BY_COLUMN_KEY,
  DATE_MODE_OPTIONS,
  DEFAULT_DATE_MODES,
  DateMode,
  DateModes,
} from "../utils/dateFormatting";

const PREVIEW_ROW_LIMIT = 50;

interface CsvPreviewProps {
  crop: Crop | null;
  csvConfig: CsvExportPreferences;
  onConfigChange?: (updates: Partial<CsvExportPreferences>) => void;
  onFormattedTextChange: (text: string) => void;
  onTableChange?: (table: CsvTable | null) => void;
  onCodeReady?: (code: string) => void;
}

type IconName = React.ComponentProps<typeof Ionicons>["name"];

const sortIconFor = (
  columnId: string,
  sortKey: string | null,
  sortDirection: CsvExportPreferences["sortDirection"],
): IconName => {
  if (sortKey !== columnId) return "swap-vertical-outline";
  return sortDirection === "asc" ? "arrow-up-outline" : "arrow-down-outline";
};

interface SortHeaderCellProps {
  label: string;
  icon: IconName;
  active: boolean;
  onPress: () => void;
  onCopy: () => void;
  copied: boolean;
}

// The label and arrow are the sort control; the copy icon beside it is a
// separate control so pressing it never changes the sort.
const SortHeaderCell: React.FC<SortHeaderCellProps> = ({
  label,
  icon,
  active,
  onPress,
  onCopy,
  copied,
}) => {
  const { colours } = useTheme();
  const shared = csvPreviewStyles(colours);
  const sortInteraction = useControlInteraction();
  const copyInteraction = useControlInteraction();

  return (
    <View style={shared.csvHeaderCell}>
      <Pressable
        {...sortInteraction.handlers}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`Sort by ${label}`}
        accessibilityState={{ selected: active }}
        style={({ pressed }) => [
          shared.csvHeaderSort,
          sortInteraction.getInteractionStyle({
            pressed,
            disabled: false,
            tintColour: colours.text,
            focusColour: colours.primary,
          }),
        ]}
      >
        <Text style={shared.csvHeaderLabel}>{label}</Text>
        <Ionicons
          name={icon}
          size={14}
          color={active ? colours.primary : colours.idleText}
          style={active ? undefined : { opacity: 0.6 }}
        />
      </Pressable>
      <Pressable
        {...copyInteraction.handlers}
        onPress={onCopy}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={copied ? `${label} column copied` : `Copy ${label} column`}
        style={({ pressed }) => [
          shared.csvHeaderCopy,
          copyInteraction.getInteractionStyle({
            pressed,
            disabled: false,
            tintColour: colours.text,
            focusColour: colours.primary,
          }),
        ]}
      >
        <Ionicons
          name={copied ? "checkmark-outline" : "copy-outline"}
          size={14}
          color={copied ? colours.primary : colours.idleText}
          style={copied ? undefined : { opacity: 0.6 }}
        />
      </Pressable>
    </View>
  );
};

interface ColumnOrderRowProps {
  index: number;
  onDropAt: (from: number, to: number) => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

// Web-only drag and drop. react-native-web does not forward drag props, so the
// native HTML5 listeners are attached to the rendered DOM node.
const ColumnOrderRow: React.FC<ColumnOrderRowProps> = ({
  index,
  onDropAt,
  style,
  children,
}) => {
  const { colours } = useTheme();
  const local = styles(colours);
  const ref = useRef<View>(null);
  const [dragging, setDragging] = useState(false);
  const [dropOver, setDropOver] = useState(false);

  const onDropAtRef = useRef(onDropAt);
  useEffect(() => {
    onDropAtRef.current = onDropAt;
  });

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const node = ref.current as unknown as HTMLElement | null;
    if (!node) return;
    node.draggable = true;
    node.style.cursor = "grab";

    const handleDragStart = (event: DragEvent) => {
      event.dataTransfer?.setData("text/plain", String(index));
      if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
      setDragging(true);
    };
    const handleDragOver = (event: DragEvent) => {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      setDropOver(true);
    };
    const handleDragLeave = () => setDropOver(false);
    const handleDrop = (event: DragEvent) => {
      event.preventDefault();
      setDropOver(false);
      const raw = event.dataTransfer?.getData("text/plain") ?? "";
      if (/^\d+$/.test(raw)) onDropAtRef.current(Number(raw), index);
    };
    const handleDragEnd = () => {
      setDragging(false);
      setDropOver(false);
    };

    node.addEventListener("dragstart", handleDragStart);
    node.addEventListener("dragover", handleDragOver);
    node.addEventListener("dragleave", handleDragLeave);
    node.addEventListener("drop", handleDrop);
    node.addEventListener("dragend", handleDragEnd);
    return () => {
      node.removeEventListener("dragstart", handleDragStart);
      node.removeEventListener("dragover", handleDragOver);
      node.removeEventListener("dragleave", handleDragLeave);
      node.removeEventListener("drop", handleDrop);
      node.removeEventListener("dragend", handleDragEnd);
    };
  }, [index]);

  return (
    <View
      ref={ref}
      style={[
        style,
        dropOver && !dragging && local.dropTarget,
        dragging && local.dragging,
      ]}
    >
      {children}
    </View>
  );
};

const CsvPreview: React.FC<CsvPreviewProps> = ({
  crop,
  csvConfig,
  onConfigChange,
  onFormattedTextChange,
  onTableChange,
  onCodeReady,
}) => {
  const { colours } = useTheme();
  const shared = csvPreviewStyles(colours);
  const local = styles(colours);
  const [showConfigPanel, setShowConfigPanel] = useState(false);
  const [copiedTable, setCopiedTable] = useState(false);
  const [copiedColumnId, setCopiedColumnId] = useState<string | null>(null);

  const {
    columns,
    sortKey,
    sortDirection,
    dateModes,
    stripCallNumberLeadingText,
    includeLifetimeAverage,
    includeRecentAverage,
    recentLoanMonths,
    flipAuthorName,
    exportAsTxt,
    exportAsXlsx,
  } = csvConfig;

  const formatOptions: CsvFormatOptions = useMemo(
    () => ({
      dateModes,
      stripCallNumberLeadingText,
      includeLifetimeAverage,
      includeRecentAverage,
      recentLoanMonths,
      flipAuthorName,
    }),
    [dateModes, stripCallNumberLeadingText, includeLifetimeAverage, includeRecentAverage, recentLoanMonths, flipAuthorName],
  );

  const outputColumns = useMemo(
    () => buildCsvOutputColumns(columns, formatOptions),
    [columns, formatOptions],
  );

  // Sort applies only while the sorted column is enabled; otherwise original order.
  const sortedBooks = useMemo(() => {
    const activeBooks = crop ? filterActiveBooks(crop.books) : [];
    const sortColumn = outputColumns.find((column) => column.id === sortKey);
    return sortColumn
      ? sortBooksByColumn(activeBooks, sortColumn.getValue, sortDirection)
      : activeBooks;
  }, [crop, outputColumns, sortKey, sortDirection]);

  const sortedCrop = useMemo(
    () => (crop ? { ...crop, books: sortedBooks } : null),
    [crop, sortedBooks],
  );

  const text = useMemo(() => {
    if (!sortedCrop) return "";
    const format = exportAsTxt ? formatCropForTxt : formatCropForCSV;
    return format(sortedCrop, columns, formatOptions);
  }, [sortedCrop, columns, formatOptions, exportAsTxt]);

  const table = useMemo(
    () => (sortedCrop && exportAsXlsx ? buildCsvTable(sortedCrop, columns, formatOptions) : null),
    [sortedCrop, columns, formatOptions, exportAsXlsx],
  );

  // Parent callbacks arrive as inline arrows, so they are held in refs to keep
  // them out of the effect dependency arrays.
  const onFormattedTextChangeRef = useRef(onFormattedTextChange);
  const onTableChangeRef = useRef(onTableChange);
  const onCodeReadyRef = useRef(onCodeReady);
  useEffect(() => {
    onFormattedTextChangeRef.current = onFormattedTextChange;
    onTableChangeRef.current = onTableChange;
    onCodeReadyRef.current = onCodeReady;
  });

  useEffect(() => {
    onFormattedTextChangeRef.current(text);
    onCodeReadyRef.current?.(text);
  }, [text]);

  useEffect(() => {
    onTableChangeRef.current?.(table);
  }, [table]);

  const handleCopyTable = useCallback(async () => {
    if (!sortedCrop) return;
    try {
      const tsv = formatCropForClipboard(sortedCrop, columns, formatOptions);
      await Clipboard.setStringAsync(tsv);
      setCopiedTable(true);
      setTimeout(() => setCopiedTable(false), 1500);
    } catch (e) {
      console.error("Copy table failed", e);
    }
  }, [sortedCrop, columns, formatOptions]);

  // Copies every row of one column (not just the preview rows), in the current sort.
  const handleCopyColumn = useCallback(
    async (column: CsvOutputColumn) => {
      try {
        await Clipboard.setStringAsync(formatColumnForClipboard(sortedBooks, column));
        setCopiedColumnId(column.id);
        setTimeout(
          () => setCopiedColumnId((current) => (current === column.id ? null : current)),
          1500,
        );
      } catch (e) {
        console.error("Copy column failed", e);
      }
    },
    [sortedBooks],
  );

  // Cycles one column through ascending, descending, then off.
  const cycleSort = (columnId: string) => {
    if (!onConfigChange) return;
    if (sortKey !== columnId) {
      onConfigChange({ sortKey: columnId, sortDirection: "asc" });
    } else if (sortDirection === "asc") {
      onConfigChange({ sortDirection: "desc" });
    } else {
      onConfigChange({ sortKey: null, sortDirection: "asc" });
    }
  };

  const setColumns = (next: CsvColumnPreference[]) =>
    onConfigChange?.({ columns: next });

  const toggleColumn = (key: string) =>
    setColumns(
      columns.map((column) =>
        column.key === key ? { ...column, enabled: !column.enabled } : column,
      ),
    );

  const setAllColumns = (enabled: boolean) =>
    setColumns(columns.map((column) => ({ ...column, enabled })));

  const moveColumnTo = (from: number, to: number) =>
    setColumns(moveCsvColumn(columns, from, to));

  const moveColumn = (index: number, direction: -1 | 1) =>
    moveColumnTo(index, index + direction);


  // Restores the default columns, order, sort and date modes.
  const resetToDefaults = () => {
    onConfigChange?.({
      columns: createDefaultCsvColumns(),
      sortKey: null,
      sortDirection: "asc",
      dateModes: { ...DEFAULT_DATE_MODES },
      stripCallNumberLeadingText: true,
      includeLifetimeAverage: false,
      includeRecentAverage: false,
      recentLoanMonths: DEFAULT_RECENT_LOAN_MONTHS,
      flipAuthorName: false,
      exportAsTxt: false,
      exportAsXlsx: false,
    });
  };

  const setDateMode = (field: keyof DateModes, mode: DateMode) =>
    onConfigChange?.({ dateModes: { ...dateModes, [field]: mode } });

  const hasAnyColumnEnabled = columns.some((column) => column.enabled);
  const enabledCount = columns.filter((column) => column.enabled).length;

  // Compact toggle shown inline on a column's row, e.g. "Flip name" or "Avg".
  const optionChip = (
    label: string,
    checked: boolean,
    onToggle: () => void,
    accessibilityLabel: string = label,
  ) => (
    <Chip
      label={label}
      selected={checked}
      icon={checked ? "checkmark" : undefined}
      tone="primary"
      size="sm"
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel}
      onPress={onToggle}
      style={local.compactChip}
      textStyle={local.compactChipText}
    />
  );

  // Compact segmented single-select shown inline on a column's row.
  const optionSegments = <T extends string | number>(
    options: ReadonlyArray<{ value: T; label: string; accessibilityLabel: string }>,
    selected: T,
    onSelect: (value: T) => void,
  ) => (
    <ButtonGroup style={local.segments}>
      {options.map((option) => (
        <Chip
          key={String(option.value)}
          label={option.label}
          selected={selected === option.value}
          tone="primary"
          size="sm"
          accessibilityLabel={option.accessibilityLabel}
          onPress={() => onSelect(option.value)}
          style={local.compactChip}
          textStyle={local.compactChipText}
        />
      ))}
    </ButtonGroup>
  );

  if (!crop || !sortedCrop) {
    return (
      <View style={shared.emptyContainer}>
        <Text style={shared.emptyText}>No crop selected</Text>
      </View>
    );
  }

  const previewBooks = sortedBooks.slice(0, PREVIEW_ROW_LIMIT);
  const remaining = sortedBooks.length - previewBooks.length;

  return (
    <View style={shared.container}>
      <View style={shared.contentArea}>
        {showConfigPanel && (
          <View style={shared.configPanel}>
            <View style={shared.configHeader}>
              <View style={shared.configHeaderRow}>
                <Text style={shared.configSectionTitle}>Columns</Text>
                <Text style={shared.configCount}>
                  {enabledCount} of {columns.length}
                </Text>
                <TouchableOpacity
                  style={shared.textAction}
                  onPress={() => setAllColumns(!hasAnyColumnEnabled)}
                >
                  <Text style={shared.textActionLabel}>
                    {hasAnyColumnEnabled ? "Clear all" : "Select all"}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={shared.textAction}
                  onPress={resetToDefaults}
                >
                  <Text style={shared.textActionLabel}>Reset</Text>
                </TouchableOpacity>
              </View>
              <Text style={shared.configHint}>
                {Platform.OS === "web"
                  ? "Click a preview header to sort, or its copy icon to copy that column. Drag rows to reorder."
                  : "Tap a preview header to sort, or its copy icon to copy that column."}
              </Text>
            </View>

            <ScrollView
              style={shared.configScrollView}
              showsVerticalScrollIndicator={true}
              nestedScrollEnabled={true}
            >
              <View style={shared.configList}>
                {columns.map((column, index) => {
                  const label = getCsvColumnLabel(column.key);
                  const dateModeField = DATE_MODE_FIELD_BY_COLUMN_KEY[column.key];
                  const isLast = index === columns.length - 1;
                  return (
                    <React.Fragment key={column.key}>
                      <ColumnOrderRow
                        index={index}
                        onDropAt={moveColumnTo}
                        style={shared.columnOrderRow}
                      >
                        {Platform.OS === "web" && (
                          <Ionicons
                            name="reorder-two-outline"
                            size={16}
                            color={colours.idleText}
                          />
                        )}
                        <TouchableOpacity
                          style={[shared.configToggle, shared.columnOrderToggle]}
                          onPress={() => toggleColumn(column.key)}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: column.enabled }}
                          accessibilityLabel={label}
                        >
                          <View
                            style={[
                              shared.checkbox,
                              column.enabled && shared.checkboxChecked,
                            ]}
                          >
                            {column.enabled && (
                              <Ionicons name="checkmark" size={12} color="white" />
                            )}
                          </View>
                          <Text
                            style={[
                              shared.configToggleText,
                              !column.enabled && shared.configToggleTextOff,
                            ]}
                            numberOfLines={1}
                          >
                            {label}
                          </Text>
                        </TouchableOpacity>

                        {column.enabled && column.key === "author" &&
                          optionChip("Flip name", flipAuthorName, () =>
                            onConfigChange?.({ flipAuthorName: !flipAuthorName }),
                          )}
                        {column.enabled && column.key === "includeCallNumber" &&
                          optionChip("Strip leading text", stripCallNumberLeadingText, () =>
                            onConfigChange?.({
                              stripCallNumberLeadingText: !stripCallNumberLeadingText,
                            }),
                          )}
                        {column.enabled && column.key === "includeLegacyCharges" &&
                          optionChip(
                            "Avg",
                            includeLifetimeAverage,
                            () =>
                              onConfigChange?.({
                                includeLifetimeAverage: !includeLifetimeAverage,
                              }),
                            "Include average checkouts per year",
                          )}
                        {column.enabled && dateModeField &&
                          optionSegments(
                            DATE_MODE_OPTIONS.map((option) => ({
                              value: option.value,
                              label: option.shortLabel,
                              accessibilityLabel: option.label,
                            })),
                            dateModes[dateModeField],
                            (mode) => setDateMode(dateModeField, mode),
                          )}
                        {column.enabled && column.key === "includeLoans" && (
                          <>
                            {optionSegments(
                              RECENT_LOAN_MONTH_OPTIONS.map((months) => ({
                                value: months,
                                label: `${months}m`,
                                accessibilityLabel: `${months} months`,
                              })),
                              recentLoanMonths,
                              (months) => onConfigChange?.({ recentLoanMonths: months }),
                            )}
                            {optionChip(
                              "Avg",
                              includeRecentAverage,
                              () =>
                                onConfigChange?.({
                                  includeRecentAverage: !includeRecentAverage,
                                }),
                              "Include average checkouts per year",
                            )}
                          </>
                        )}
                        <TouchableOpacity
                          style={shared.moveButton}
                          onPress={() => moveColumn(index, -1)}
                          disabled={index === 0}
                          accessibilityLabel={`Move ${label} up`}
                        >
                          <Ionicons
                            name="chevron-up"
                            size={16}
                            color={index === 0 ? colours.border : colours.text}
                          />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={shared.moveButton}
                          onPress={() => moveColumn(index, 1)}
                          disabled={isLast}
                          accessibilityLabel={`Move ${label} down`}
                        >
                          <Ionicons
                            name="chevron-down"
                            size={16}
                            color={isLast ? colours.border : colours.text}
                          />
                        </TouchableOpacity>
                      </ColumnOrderRow>
                    </React.Fragment>
                  );
                })}
              </View>
            </ScrollView>

            <View style={shared.configFooter}>
              <TouchableOpacity
                style={shared.configToggle}
                onPress={() =>
                  onConfigChange?.(exportAsTxt ? { exportAsTxt: false } : { exportAsTxt: true, exportAsXlsx: false })
                }
                accessibilityRole="checkbox"
                accessibilityState={{ checked: exportAsTxt }}
              >
                <View style={[shared.checkbox, exportAsTxt && shared.checkboxChecked]}>
                  {exportAsTxt && <Ionicons name="checkmark" size={12} color="white" />}
                </View>
                <Text style={shared.configToggleText} numberOfLines={1}>
                  Export as TXT file
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={shared.configToggle}
                onPress={() =>
                  onConfigChange?.(exportAsXlsx ? { exportAsXlsx: false } : { exportAsXlsx: true, exportAsTxt: false })
                }
                accessibilityRole="checkbox"
                accessibilityState={{ checked: exportAsXlsx }}
              >
                <View style={[shared.checkbox, exportAsXlsx && shared.checkboxChecked]}>
                  {exportAsXlsx && <Ionicons name="checkmark" size={12} color="white" />}
                </View>
                <Text style={shared.configToggleText} numberOfLines={1}>
                  Export as XLSX file
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        <View style={shared.previewContainer}>
          <View style={shared.toolbar}>
            <View style={shared.toolbarTitleContainer}>
              <Text style={shared.toolbarTitle} numberOfLines={1}>
                {crop.name}
              </Text>
              <Text style={shared.toolbarSubtitle}>
                CSV Preview - {sortedBooks.length} book
                {sortedBooks.length !== 1 ? "s" : ""}
              </Text>
            </View>
            <Button
              label={copiedTable ? "Copied!" : "Copy table for Excel"}
              icon={copiedTable ? "checkmark-outline" : "copy-outline"}
              variant={copiedTable ? "primary" : "neutral"}
              size="sm"
              onPress={handleCopyTable}
            />
            <IconButton
              icon="options-outline"
              accessibilityLabel={
                showConfigPanel ? "Hide export options" : "Show export options"
              }
              variant={showConfigPanel ? "primary" : "neutral"}
              size="sm"
              onPress={() => setShowConfigPanel(!showConfigPanel)}
            />
          </View>

          <View style={shared.csvPreviewWrapper}>
            {outputColumns.length === 0 ? (
              <View style={shared.csvMoreIndicator}>
                <Text style={shared.csvMoreText}>
                  No columns selected. Open the options to choose columns.
                </Text>
              </View>
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={true}
                style={shared.csvPreview}
                contentContainerStyle={shared.csvPreviewContent}
              >
                <View style={shared.csvTable}>
                  <View style={shared.csvHeader}>
                    {outputColumns.map((column) => (
                      <SortHeaderCell
                        key={column.id}
                        label={column.label}
                        icon={sortIconFor(column.id, sortKey, sortDirection)}
                        active={sortKey === column.id}
                        onPress={() => cycleSort(column.id)}
                        onCopy={() => handleCopyColumn(column)}
                        copied={copiedColumnId === column.id}
                      />
                    ))}
                  </View>

                  <ScrollView
                    style={shared.csvBody}
                    showsVerticalScrollIndicator={true}
                    nestedScrollEnabled={true}
                  >
                    {previewBooks.map((book, rowIndex) => (
                      <View
                        key={rowIndex}
                        style={[
                          shared.csvRow,
                          rowIndex % 2 === 1 ? shared.csvRowAlternate : undefined,
                        ]}
                      >
                        {outputColumns.map((column, colIndex) => (
                          <View key={colIndex} style={shared.csvCell}>
                            <Text
                              style={shared.csvCellText}
                              numberOfLines={1}
                              ellipsizeMode="tail"
                            >
                              {column.getValue(book) ?? ""}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ))}

                    {remaining > 0 && (
                      <View style={shared.csvMoreIndicator}>
                        <Text style={shared.csvMoreText}>
                          ... and {remaining} more rows
                        </Text>
                      </View>
                    )}
                  </ScrollView>
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = (colours: ReturnType<typeof useTheme>["colours"]) =>
  StyleSheet.create({
    compactChip: {
      minHeight: 24,
      paddingHorizontal: 6,
    },
    compactChipText: {
      fontSize: 11,
    },
    segments: {
      flexShrink: 0,
    },
    dropTarget: {
      borderTopWidth: 2,
      borderTopColor: colours.primary,
    },
    dragging: {
      opacity: 0.4,
    },
  });


export default CsvPreview;
