import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Modal,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import BarcodeSaveModal from "./BarcodeSaveModal";
import { popularReason, rankByValue, toDisplayedAverage } from "../../utils/exportReason";
import Button from "../Button";
import { ChartData, ChartSection } from "../../types/types";
import type { TableExportSnapshot } from "./ChartExporter";

type ColumnKey =
  | "count"
  | "available"
  | "onLoan"
  | "notAvailable"
  | "missing"
  | "totalCharges"
  | "checkoutsInPeriod"
  | "averageCharges"
  | "checkoutsOneYear"
  | "checkoutsTwoYears"
  | "checkoutsThreeYears"
  | "relativeUse"
  | "totalPrice"
  | "averagePrice"
  | "pricePerCheckout"
  | "earliestDate"
  | "latestDate";

type CheckoutBasis =
  | "overall"
  | "timeframe"
  | "oneYear"
  | "twoYears"
  | "threeYears";

// Columns sorted alphabetically rather than numerically
type TextSortKey = "category" | "author";
const isTextSortKey = (key: ColumnKey | TextSortKey): key is TextSortKey =>
  key === "category" || key === "author";

interface TableChartProps {
  chartSection: ChartSection;
  valueType?: "total" | "average";
  onExportSnapshotChange?: (snapshot: TableExportSnapshot | null) => void;
}

type TableRow = {
  category: string;
  author: string;
  itemBarcodes: string[];
} & Record<ColumnKey, number>;

interface ColumnDef {
  key: ColumnKey;
  label: string;
  kind: "count" | "average" | "ratio" | "money" | "date";
  width: number;
}

const COLUMNS: ColumnDef[] = [
  { key: "count", label: "Count", kind: "count", width: 88 },
  { key: "available", label: "Available", kind: "count", width: 85 },
  { key: "onLoan", label: "On Loan", kind: "count", width: 80 },
  { key: "notAvailable", label: "Not Available", kind: "count", width: 105 },
  { key: "missing", label: "Missing", kind: "count", width: 75 },
  { key: "totalCharges", label: "Total Checkouts", kind: "count", width: 120 },
  // Top Titles / Top Authors only; label is replaced with the selected timeframe
  {
    key: "checkoutsInPeriod",
    label: "Monthly Checkouts (timeframe)",
    kind: "count",
    width: 170,
  },
  {
    key: "checkoutsThreeYears",
    label: "Checkouts (3 yrs)",
    kind: "count",
    width: 125,
  },
  {
    key: "checkoutsTwoYears",
    label: "Checkouts (2 yrs)",
    kind: "count",
    width: 125,
  },
  {
    key: "checkoutsOneYear",
    label: "Checkouts (1 yr)",
    kind: "count",
    width: 120,
  },
  {
    key: "averageCharges",
    label: "Avg Checkouts",
    kind: "average",
    width: 140,
  },
  { key: "relativeUse", label: "Relative Use", kind: "ratio", width: 105 },
  { key: "totalPrice", label: "Total Price", kind: "money", width: 100 },
  { key: "averagePrice", label: "Average Price", kind: "money", width: 110 },
  {
    key: "pricePerCheckout",
    label: "Price per Checkout",
    kind: "money",
    width: 135,
  },
  { key: "earliestDate", label: "Earliest Date", kind: "date", width: 110 },
  { key: "latestDate", label: "Latest Date", kind: "date", width: 110 },
];

const CATEGORY_WIDTH = 160;
const AUTHOR_WIDTH = 150;
const SELECT_WIDTH = 40;

const CHECKOUT_BASIS_OPTIONS: { value: CheckoutBasis; label: string }[] = [
  { value: "overall", label: "Overall" },
  { value: "threeYears", label: "3 yrs" },
  { value: "twoYears", label: "2 yrs" },
  { value: "oneYear", label: "1 yr" },
];

// Top Titles / Top Authors: monthly checkouts in the selected timeframe vs legacy total charges
const TIMEFRAME_BASIS_OPTIONS: { value: CheckoutBasis; label: string }[] = [
  { value: "timeframe", label: "Monthly" },
  { value: "overall", label: "Legacy" },
];

const getPeriodLabel = (months?: number | "all"): string => {
  if (months === undefined) return "Monthly Checkouts (timeframe)";
  return months === "all"
    ? "Monthly Checkouts (all time)"
    : `Monthly Checkouts (${months} mo)`;
};

const CHECKOUT_COUNT_COLUMN_BY_BASIS: Record<CheckoutBasis, ColumnKey> = {
  overall: "totalCharges",
  timeframe: "checkoutsInPeriod",
  oneYear: "checkoutsOneYear",
  twoYears: "checkoutsTwoYears",
  threeYears: "checkoutsThreeYears",
};

const CHECKOUT_COUNT_COLUMN_KEYS = new Set<ColumnKey>([
  "totalCharges",
  "checkoutsOneYear",
  "checkoutsTwoYears",
  "checkoutsThreeYears",
]);
const STATUS_COLUMN_KEYS = new Set<ColumnKey>([
  "available",
  "onLoan",
  "notAvailable",
  "missing",
]);

const TRAFFIC_LIGHT = {
  low: "rgba(214, 69, 65, 0.35)",
  mid: "rgba(240, 173, 78, 0.35)",
  high: "rgba(76, 175, 80, 0.35)",
};

// Relative thresholds: bottom third red, middle third amber, top third green.
// With lowIsGood, the scale is reversed so low values are green.
export const getTrafficLightColour = (
  value: number,
  min: number,
  max: number,
  lowIsGood = false,
): string | undefined => {
  if (max <= min) return undefined;
  const scaled = (value - min) / (max - min);
  const ratio = lowIsGood ? 1 - scaled : scaled;
  if (ratio < 1 / 3) return TRAFFIC_LIGHT.low;
  if (ratio < 2 / 3) return TRAFFIC_LIGHT.mid;
  return TRAFFIC_LIGHT.high;
};

const LOW_IS_GOOD_COLUMN_KEYS = new Set<ColumnKey>([
  "averagePrice",
  "pricePerCheckout",
]);

const toTime = (value?: string | Date): number => {
  if (!value) return NaN;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? NaN : time;
};

const formatValue = (kind: ColumnDef["kind"], value: number): string => {
  if (Number.isNaN(value)) return "-";
  if (kind === "date") {
    return new Date(value).toLocaleDateString();
  }
  if (kind === "money" || kind === "average" || kind === "ratio") {
    const prefix = kind === "money" ? "$" : "";
    return `${prefix}${value.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return value.toLocaleString(undefined, { maximumFractionDigits: 1 });
};

const TableChart: React.FC<TableChartProps> = ({
  chartSection,
  valueType = "total",
  onExportSnapshotChange,
}) => {
  const { colours } = useTheme();
  const styles = useMemo(() => createStyles(colours), [colours]);
  const [trafficLight, setTrafficLight] = useState(false);
  const isTopAuthors =
    chartSection?.title?.trim().toLowerCase() === "top authors";
  const isTopTitles =
    chartSection?.title?.trim().toLowerCase() === "top titles";
  // Top Titles / Top Authors always show lifetime + selected-timeframe checkout columns
  const hasTimeframeCheckouts = isTopTitles || isTopAuthors;
  const periodMonths = chartSection?.itemsByCategory?.[0]?.checkoutsPeriodMonths;
  const [checkoutBasis, setCheckoutBasis] = useState<CheckoutBasis>(
    hasTimeframeCheckouts ? "timeframe" : "overall",
  );
  // Top charts: checkouts used for Price per Checkout (lifetime by default)
  const [priceBasis, setPriceBasis] = useState<CheckoutBasis>("overall");
  const [showAllCheckoutColumns, setShowAllCheckoutColumns] = useState(false);
  const [showStatusDistribution, setShowStatusDistribution] = useState(false);
  const [activeHeaderMenu, setActiveHeaderMenu] = useState<
    "checkout" | "count" | "price" | null
  >(null);
  const [barcodeRow, setBarcodeRow] = useState<TableRow | null>(null);
  const [selectedCategories, setSelectedCategories] = useState<Set<string>>(
    () => new Set(),
  );
  const [bulkCropOpen, setBulkCropOpen] = useState(false);
  const [saveRow, setSaveRow] = useState<TableRow | null>(null);
  const [sortKey, setSortKey] = useState<ColumnKey | TextSortKey>("count");
  const [sortDesc, setSortDesc] = useState(true);
  // Top Authors rows are authors, so they get the same selection, crop and barcode actions as titles
  const hasTitleActions = isTopTitles || isTopAuthors;

  const visibleColumns = useMemo(
    () =>
      COLUMNS.filter(({ key }) => {
        if (STATUS_COLUMN_KEYS.has(key) && !showStatusDistribution) {
          return false;
        }
        if (hasTimeframeCheckouts) {
          return (
            key !== "checkoutsOneYear" &&
            key !== "checkoutsTwoYears" &&
            key !== "checkoutsThreeYears"
          );
        }
        if (key === "checkoutsInPeriod") return false;
        if (!showAllCheckoutColumns && CHECKOUT_COUNT_COLUMN_KEYS.has(key)) {
          return key === CHECKOUT_COUNT_COLUMN_BY_BASIS[checkoutBasis];
        }
        return true;
      }).map((column) =>
        column.key === "checkoutsInPeriod"
          ? { ...column, label: getPeriodLabel(periodMonths) }
          : column,
      ),
    [
      checkoutBasis,
      showAllCheckoutColumns,
      showStatusDistribution,
      hasTimeframeCheckouts,
      periodMonths,
    ],
  );

  useEffect(() => {
    if (
      !isTextSortKey(sortKey) &&
      !visibleColumns.some(({ key }) => key === sortKey)
    ) {
      setSortKey("count");
      setSortDesc(true);
    }
  }, [sortKey, visibleColumns]);

  const { rows, totalBasisCheckouts } = useMemo(() => {
    const sourceItems = chartSection?.itemsByCategory || [];
    const items = sourceItems.filter((item) => (item.count || 0) > 0);
    const totalItems = items.reduce((sum, item) => sum + (item.count || 0), 0);
    const now = new Date();
    const currentMonthIndex = now.getFullYear() * 12 + now.getMonth();
    const oneYearStart = currentMonthIndex - 11;
    const twoYearStart = currentMonthIndex - 23;
    const threeYearStart = currentMonthIndex - 35;
    const checkoutRows = items.map((item) => {
      const count = item.count || 0;
      // Top charts: totalCharges column is lifetime legacy charges; the timeframe figure has its own column
      const checkouts = hasTimeframeCheckouts
        ? (item.legacyTotalCharges ?? item.totalCharges ?? 0)
        : item.totalCharges || 0;
      const checkoutsInPeriod = hasTimeframeCheckouts
        ? (item.checkoutsInPeriod ?? item.totalCharges ?? 0)
        : 0;
      let checkoutsOneYear = 0;
      let checkoutsTwoYears = 0;
      let checkoutsThreeYears = 0;
      const monthlyCounts = hasTimeframeCheckouts
        ? []
        : item.checkoutsHistoricByMonth || [];
      for (const monthlyCount of monthlyCounts) {
        const monthParts = /^(\d{4})-(\d{2})$/.exec(monthlyCount.month);
        if (!monthParts) continue;
        const year = Number(monthParts[1]);
        const month = Number(monthParts[2]);
        if (month < 1 || month > 12) continue;
        const monthIndex = year * 12 + month - 1;
        if (monthIndex < threeYearStart || monthIndex > currentMonthIndex) {
          continue;
        }
        const monthCheckouts = monthlyCount.count || 0;
        checkoutsThreeYears += monthCheckouts;
        if (monthIndex >= twoYearStart) {
          checkoutsTwoYears += monthCheckouts;
        }
        if (monthIndex >= oneYearStart) {
          checkoutsOneYear += monthCheckouts;
        }
      }
      const basisCheckouts = {
        overall: checkouts,
        timeframe: checkoutsInPeriod,
        oneYear: checkoutsOneYear,
        twoYears: checkoutsTwoYears,
        threeYears: checkoutsThreeYears,
      }[checkoutBasis];
      return {
        item,
        count,
        checkouts,
        checkoutsInPeriod,
        checkoutsOneYear,
        checkoutsTwoYears,
        checkoutsThreeYears,
        basisCheckouts,
      };
    });
    const totalBasisCheckouts = checkoutRows.reduce(
      (sum, row) => sum + row.basisCheckouts,
      0,
    );
    const rows: TableRow[] = checkoutRows.map(
      ({
        item,
        count,
        checkouts,
        checkoutsInPeriod,
        checkoutsOneYear,
        checkoutsTwoYears,
        checkoutsThreeYears,
        basisCheckouts,
      }) => {
        // Average mode shows checkouts and total price per item
        const divisor = valueType === "average" ? count : 1;
        const totalPrice = item.totalPrice || 0;
        const relativeUse =
          totalItems > 0 && totalBasisCheckouts > 0
            ? basisCheckouts / totalBasisCheckouts / (count / totalItems)
            : 0;
        const averageCharges = basisCheckouts / count;
        const priceCheckouts =
          hasTimeframeCheckouts && priceBasis === "timeframe"
            ? checkoutsInPeriod
            : checkouts;
        return {
          category: String(item.category),
          author: item.author ? String(item.author) : "",
          itemBarcodes: item.itemBarcodes ?? [],
          count,
          available: item.available || 0,
          onLoan: item.onLoan || 0,
          notAvailable: item.notAvailable || 0,
          missing: item.missing || 0,
          totalCharges: checkouts / divisor,
          // Always per item, regardless of valueType
          averageCharges,
          checkoutsInPeriod: checkoutsInPeriod / divisor,
          checkoutsOneYear,
          checkoutsTwoYears,
          checkoutsThreeYears,
          relativeUse,
          totalPrice: totalPrice / divisor,
          averagePrice:
            item.averagePrice ?? (count > 0 ? totalPrice / count : 0),
          pricePerCheckout:
            priceCheckouts > 0 ? totalPrice / priceCheckouts : NaN,
          earliestDate: toTime(item.earliestDate),
          latestDate: toTime(item.latestDate),
        };
      },
    );

    return { rows, totalBasisCheckouts };
  }, [chartSection, checkoutBasis, priceBasis, valueType, hasTimeframeCheckouts]);

  const sortedRows = useMemo(() => {
    const sorted = [...rows].sort((a, b) => {
      if (sortKey === "category") return a.category.localeCompare(b.category);
      if (sortKey === "author") return a.author.localeCompare(b.author);
      // NaN (missing dates) always sorts as lowest
      const av = Number.isNaN(a[sortKey]) ? -Infinity : a[sortKey];
      const bv = Number.isNaN(b[sortKey]) ? -Infinity : b[sortKey];
      return av === bv ? 0 : av - bv;
    });
    return sortDesc ? sorted.reverse() : sorted;
  }, [rows, sortKey, sortDesc]);

  // Spreadsheet Reason for each Top Titles / Top Authors row, e.g.
  // "Popular title #4: 14.50 average checkouts per copy (12 months)". The rank follows the
  // Avg Checkouts column (timeframe or lifetime, as chosen), whatever the table is sorted by.
  const rowReasons = useMemo(() => {
    const reasons = new Map<string, string>();
    if (!hasTitleActions) return reasons;
    const noun = isTopAuthors ? "author" : "title";
    const basis = checkoutBasis === "overall" ? "lifetime" : "timeframe";
    const ranks = rankByValue(rows, (row) => toDisplayedAverage(row.averageCharges));
    for (const row of rows) {
      reasons.set(
        row.category,
        popularReason(noun, { months: periodMonths, rank: ranks.get(row), average: row.averageCharges, basis }),
      );
    }
    return reasons;
  }, [rows, hasTitleActions, isTopAuthors, periodMonths, checkoutBasis]);

  const withReason = useCallback(
    (row: TableRow) => ({ ...row, reason: rowReasons.get(row.category) }),
    [rowReasons],
  );

  const selectedTitles = useMemo(
    () => sortedRows.filter((row) => selectedCategories.has(row.category)).map(withReason),
    [sortedRows, selectedCategories, withReason],
  );
  const saveRowTitles = useMemo(() => (saveRow ? [withReason(saveRow)] : []), [saveRow, withReason]);

  const rowsSignature = rows.map((row) => `${row.category}:${row.count}`).join("|");
  // Top Titles / Top Authors start with every row ticked, so Save covers the whole list.
  // New data ticks every row again; sorting or switching the checkout basis keeps the
  // rows the user has ticked or unticked.
  useEffect(() => {
    setSelectedCategories(
      hasTitleActions ? new Set(rows.map((row) => row.category)) : new Set(),
    );
    // rowsSignature stands in for rows, which is a new array on every recalculation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowsSignature, hasTitleActions]);

  const ranges = useMemo(() => {
    const result = {} as Partial<
      Record<ColumnKey, { min: number; max: number }>
    >;
    visibleColumns.forEach(({ key }) => {
      const values = rows.map((r) => r[key]).filter((v) => !Number.isNaN(v));
      result[key] = {
        min: values.length ? Math.min(...values) : 0,
        max: values.length ? Math.max(...values) : 0,
      };
    });
    return result;
  }, [rows, visibleColumns]);

  const totalsRow = useMemo((): Record<ColumnKey, number> => {
    const sum = (key: ColumnKey) =>
        rows.reduce((acc, row) => acc + row[key], 0);
    const dateValues = (key: "earliestDate" | "latestDate") =>
        rows.map((row) => row[key]).filter((value) => !Number.isNaN(value));
    const earliest = dateValues("earliestDate");
    const latest = dateValues("latestDate");
    const totalCount = sum("count");

    return {
        count: totalCount,
        available: sum("available"),
        onLoan: sum("onLoan"),
        notAvailable: sum("notAvailable"),
        missing: sum("missing"),
        totalCharges: sum("totalCharges"),
        averageCharges:
          totalCount > 0
            ? rows.reduce((acc, row) => acc + row.averageCharges * row.count, 0) /
              totalCount
            : 0,
        checkoutsInPeriod: sum("checkoutsInPeriod"),
        checkoutsOneYear: sum("checkoutsOneYear"),
        checkoutsTwoYears: sum("checkoutsTwoYears"),
        checkoutsThreeYears: sum("checkoutsThreeYears"),
        relativeUse: totalCount > 0 && totalBasisCheckouts > 0 ? 1 : 0,
        totalPrice: sum("totalPrice"),
        averagePrice:
          totalCount > 0
            ? rows.reduce((acc, row) => acc + row.averagePrice * row.count, 0) /
              totalCount
            : 0,
        pricePerCheckout: (() => {
          const priceCheckouts =
            hasTimeframeCheckouts && priceBasis === "timeframe"
              ? sum("checkoutsInPeriod")
              : sum("totalCharges");
          return priceCheckouts > 0 ? sum("totalPrice") / priceCheckouts : NaN;
        })(),
        earliestDate: earliest.length ? Math.min(...earliest) : NaN,
        latestDate: latest.length ? Math.max(...latest) : NaN,
    };
  }, [rows, totalBasisCheckouts, hasTimeframeCheckouts, priceBasis]);

  const tableExportSnapshot = useMemo<TableExportSnapshot>(() => {
    const columns = visibleColumns.map(({ key, label, kind }) => ({
        key,
        label,
        kind,
    }));
    const totals: Record<string, number> = {};
    for (const { key } of visibleColumns) {
        totals[key] = totalsRow[key];
    }

    return {
        categoryLabel: chartSection.title || "Category",
        columns,
        rows: sortedRows.map((row) => {
          const values: Record<string, number> = {};
          for (const { key } of visibleColumns) {
            values[key] = row[key];
          }
          return { category: row.category, values };
        }),
        totals,
    };
  }, [chartSection.title, sortedRows, totalsRow, visibleColumns]);

  useEffect(() => {
    onExportSnapshotChange?.(tableExportSnapshot);
  }, [onExportSnapshotChange, tableExportSnapshot]);

  useEffect(
    () => () => onExportSnapshotChange?.(null),
    [onExportSnapshotChange],
  );

  if (!rows.length) {
    return (
      <View style={styles.container} />
    );
  }

  const handleSort = (key: ColumnKey | TextSortKey) => {
    if (key === sortKey) {
      setSortDesc(!sortDesc);
    } else {
      setSortKey(key);
      setSortDesc(!isTextSortKey(key));
    }
  };

  const sortIndicator = (key: ColumnKey | TextSortKey) =>
    key === sortKey ? (sortDesc ? " ▼" : " ▲") : "";

  const allRowsSelected =
    sortedRows.length > 0 &&
    sortedRows.every((row) => selectedCategories.has(row.category));
  const someRowsSelected = sortedRows.some((row) =>
    selectedCategories.has(row.category),
  );

  const toggleAllRows = () =>
    setSelectedCategories(
      allRowsSelected
        ? new Set()
        : new Set(sortedRows.map((row) => row.category)),
    );

  const toggleRow = (category: string) =>
    setSelectedCategories((current) => {
      const next = new Set(current);
      if (next.has(category)) {
        next.delete(category);
      } else {
        next.add(category);
      }
      return next;
    });

  const renderCheckbox = (checked: boolean, partial: boolean) => (
    <View
      style={[
        styles.checkbox,
        (checked || partial) && styles.checkboxChecked,
      ]}
    >
      {checked && <Ionicons name="checkmark" size={12} color="#fff" />}
      {partial && !checked && <Ionicons name="remove" size={12} color="#fff" />}
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <TouchableOpacity
          onPress={() => setTrafficLight(!trafficLight)}
          style={[styles.toggle, trafficLight && styles.toggleActive]}
          accessibilityRole="switch"
          accessibilityState={{ checked: trafficLight }}
          accessibilityLabel="Traffic light colouring"
        >
          <Text style={styles.toggleText}>
            Traffic light: {trafficLight ? "On" : "Off"}
          </Text>
        </TouchableOpacity>
        {hasTitleActions && (
          <Button
            label={`Save (${selectedTitles.length})`}
            icon="save-outline"
            variant="primary"
            size="sm"
            onPress={() => setBulkCropOpen(true)}
            disabled={selectedTitles.length === 0}
            accessibilityLabel={`Save selected ${isTopAuthors ? "authors" : "titles"} as a crop or spreadsheet`}
          />
        )}
        {valueType === "average" && (
          <Text style={styles.note}>Checkouts and price per item</Text>
        )}
      </View>
      <BarcodeSaveModal
        visible={bulkCropOpen && selectedTitles.length > 0}
        onClose={() => setBulkCropOpen(false)}
        title={`Save selected ${isTopAuthors ? "authors" : "titles"}`}
        titles={selectedTitles}
        itemNoun={isTopAuthors ? "author" : "title"}
        defaultName={`Selected ${isTopAuthors ? "authors" : "titles"}`}
      />
      <BarcodeSaveModal
        visible={saveRow !== null}
        onClose={() => setSaveRow(null)}
        title={`Save ${saveRow?.category ?? ""}`}
        titles={saveRowTitles}
        itemNoun={isTopAuthors ? "author" : "title"}
        defaultName={saveRow?.category ?? "Selected titles"}
      />
      <Modal
        visible={barcodeRow !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setBarcodeRow(null)}
      >
        <TouchableOpacity
          style={styles.dropdownOverlay}
          activeOpacity={1}
          onPress={() => setBarcodeRow(null)}
        >
          <View style={styles.dropdownModal} accessibilityViewIsModal>
            <View style={styles.dropdownHeader}>
              <Text style={styles.dropdownHeaderText} numberOfLines={1}>
                {barcodeRow?.category}
              </Text>
              <TouchableOpacity
                onPress={() => setBarcodeRow(null)}
                style={styles.dropdownCloseButton}
                accessibilityRole="button"
                accessibilityLabel="Close barcode list"
              >
                <Ionicons name="close" size={20} color={colours.text} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.dropdownScrollView}>
              <Text style={styles.dropdownSectionLabel}>
                {barcodeRow?.itemBarcodes.length ?? 0} of {barcodeRow?.count ?? 0}{" "}
                barcodes
              </Text>
              {barcodeRow?.itemBarcodes.map((barcode, index) => (
                <View key={`${barcode}-${index}`} style={styles.barcodeListItem}>
                  <Text style={styles.barcodeText}>{barcode}</Text>
                </View>
              ))}
            </ScrollView>
            {barcodeRow && (
              <View style={styles.barcodeSaveRow}>
                <Button
                  label="Save"
                  icon="save-outline"
                  variant="primary"
                  size="sm"
                  disabled={barcodeRow.itemBarcodes.length === 0}
                  onPress={() => {
                    // Close the list first so the save dialog is not stacked over it.
                    setSaveRow(barcodeRow);
                    setBarcodeRow(null);
                  }}
                  accessibilityLabel={`Save ${barcodeRow.category} as a crop or spreadsheet`}
                />
              </View>
            )}
          </View>
        </TouchableOpacity>
      </Modal>
      <Modal
        visible={activeHeaderMenu !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveHeaderMenu(null)}
      >
        <TouchableOpacity
          style={styles.dropdownOverlay}
          activeOpacity={1}
          onPress={() => setActiveHeaderMenu(null)}
        >
          <View style={styles.dropdownModal} accessibilityViewIsModal>
            <View style={styles.dropdownHeader}>
              <Text style={styles.dropdownHeaderText}>
                {activeHeaderMenu === "checkout"
                  ? "Checkout Metrics"
                  : activeHeaderMenu === "price"
                    ? "Price per Checkout"
                    : "Count"}
              </Text>
              <TouchableOpacity
                onPress={() => setActiveHeaderMenu(null)}
                style={styles.dropdownCloseButton}
                accessibilityRole="button"
                accessibilityLabel="Close table options"
              >
                <Ionicons name="close" size={20} color={colours.text} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.dropdownScrollView}>
              {activeHeaderMenu === "checkout" && (
                <>
                  <Text style={styles.dropdownSectionLabel}>
                    Checkout basis
                  </Text>
                  {(hasTimeframeCheckouts
                    ? TIMEFRAME_BASIS_OPTIONS
                    : CHECKOUT_BASIS_OPTIONS
                  ).map(({ value, label }) => {
                    const isActive = checkoutBasis === value;
                    return (
                      <TouchableOpacity
                        key={value}
                        style={[
                          styles.dropdownOption,
                          isActive && styles.dropdownOptionActive,
                        ]}
                        onPress={() => {
                          setCheckoutBasis(value);
                          setActiveHeaderMenu(null);
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isActive }}
                        accessibilityLabel={`Set checkout basis to ${label}`}
                      >
                        <Text
                          style={[
                            styles.dropdownOptionText,
                            isActive && styles.dropdownOptionTextActive,
                          ]}
                        >
                          {label}
                        </Text>
                        {isActive && (
                          <Ionicons
                            name="checkmark"
                            size={16}
                            color={colours.text}
                          />
                        )}
                      </TouchableOpacity>
                    );
                  })}
                  {!hasTimeframeCheckouts && (
                  <TouchableOpacity
                    style={styles.dropdownOption}
                    onPress={() => {
                      setShowAllCheckoutColumns(!showAllCheckoutColumns);
                      setActiveHeaderMenu(null);
                    }}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: showAllCheckoutColumns }}
                    accessibilityLabel="Show all checkout columns"
                  >
                    <Text style={styles.dropdownOptionText}>
                      Show all checkout columns
                    </Text>
                    <View
                      style={[
                        styles.checkbox,
                        showAllCheckoutColumns && styles.checkboxChecked,
                      ]}
                    >
                      {showAllCheckoutColumns && (
                        <Ionicons
                          name="checkmark"
                          size={13}
                          color={colours.background}
                        />
                      )}
                    </View>
                  </TouchableOpacity>
                  )}
                </>
              )}
              {activeHeaderMenu === "price" && (
                <>
                  <Text style={styles.dropdownSectionLabel}>
                    Checkouts used for price
                  </Text>
                  {[...TIMEFRAME_BASIS_OPTIONS].reverse().map(({ value, label }) => {
                    const isActive = priceBasis === value;
                    return (
                      <TouchableOpacity
                        key={value}
                        style={[
                          styles.dropdownOption,
                          isActive && styles.dropdownOptionActive,
                        ]}
                        onPress={() => {
                          setPriceBasis(value);
                          setActiveHeaderMenu(null);
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isActive }}
                        accessibilityLabel={`Set price per checkout basis to ${label}`}
                      >
                        <Text
                          style={[
                            styles.dropdownOptionText,
                            isActive && styles.dropdownOptionTextActive,
                          ]}
                        >
                          {label}
                        </Text>
                        {isActive && (
                          <Ionicons
                            name="checkmark"
                            size={16}
                            color={colours.text}
                          />
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </>
              )}
              {activeHeaderMenu === "count" && (
                <TouchableOpacity
                  style={styles.dropdownOption}
                  onPress={() => {
                    setShowStatusDistribution(!showStatusDistribution);
                    setActiveHeaderMenu(null);
                  }}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: showStatusDistribution }}
                  accessibilityLabel="Show status distribution"
                >
                  <Text style={styles.dropdownOptionText}>
                    Show status distribution
                  </Text>
                  <View
                    style={[
                      styles.checkbox,
                      showStatusDistribution && styles.checkboxChecked,
                    ]}
                  >
                    {showStatusDistribution && (
                      <Ionicons
                        name="checkmark"
                        size={13}
                        color={colours.background}
                      />
                    )}
                  </View>
                </TouchableOpacity>
              )}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>
      {/* Scrolls sideways only. The table takes its full height and the page scrolls it: a vertical ScrollView here
          captures drags on iOS, so the page cannot be scrolled once the table fills the screen. */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator
        style={styles.tableScroll}
      >
        <View style={styles.table}>
          <View style={styles.row}>
            {hasTitleActions && (
              <View style={[styles.cell, styles.selectCell, { width: SELECT_WIDTH }]}>
                <TouchableOpacity
                  onPress={toggleAllRows}
                  accessibilityRole="checkbox"
                  accessibilityLabel="Select all titles"
                  accessibilityState={{ checked: allRowsSelected }}
                >
                  {renderCheckbox(allRowsSelected, someRowsSelected)}
                </TouchableOpacity>
              </View>
            )}
            <TouchableOpacity
              style={[styles.cell, { width: CATEGORY_WIDTH }]}
              onPress={() => handleSort("category")}
            >
              <Text style={styles.headerText}>
                {chartSection.title || "Category"}
                {sortIndicator("category")}
              </Text>
            </TouchableOpacity>
            {isTopTitles && (
              <TouchableOpacity
                style={[styles.cell, { width: AUTHOR_WIDTH }]}
                onPress={() => handleSort("author")}
              >
                <Text style={styles.headerText}>
                  Author
                  {sortIndicator("author")}
                </Text>
              </TouchableOpacity>
            )}
            {visibleColumns.map(({ key, label, width }) =>
              key === "count" ||
              key === "averageCharges" ||
              (key === "pricePerCheckout" && hasTimeframeCheckouts) ? (
                <View
                  key={key}
                  style={[styles.cell, styles.headerControlCell, { width }]}
                >
                  <TouchableOpacity
                    style={styles.headerSortButton}
                    onPress={() => handleSort(key)}
                    accessibilityRole="button"
                    accessibilityLabel={`Sort by ${label}`}
                  >
                    <Text style={[styles.headerText, styles.numberText]}>
                      {label}
                      {sortIndicator(key)}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() =>
                      setActiveHeaderMenu(
                        key === "count"
                          ? "count"
                          : key === "pricePerCheckout"
                            ? "price"
                            : "checkout",
                      )
                    }
                    style={styles.headerMenuButton}
                    accessibilityRole="button"
                    accessibilityLabel={
                      key === "count"
                        ? "Count column options"
                        : key === "pricePerCheckout"
                          ? "Price per checkout options"
                          : "Checkout metrics options"
                    }
                  >
                    <Ionicons
                      name="chevron-down"
                      size={14}
                      color={colours.text}
                    />
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  key={key}
                  style={[styles.cell, { width }]}
                  onPress={() => handleSort(key)}
                >
                  <Text style={[styles.headerText, styles.numberText]}>
                    {label}
                    {sortIndicator(key)}
                  </Text>
                </TouchableOpacity>
              ),
            )}
          </View>

          {sortedRows.map((row) => (
            <View key={row.category} style={styles.row}>
              {hasTitleActions && (
                <View style={[styles.cell, styles.selectCell, { width: SELECT_WIDTH }]}>
                  <TouchableOpacity
                    onPress={() => toggleRow(row.category)}
                    accessibilityRole="checkbox"
                    accessibilityLabel={`Select ${row.category}`}
                    accessibilityState={{ checked: selectedCategories.has(row.category) }}
                  >
                    {renderCheckbox(selectedCategories.has(row.category), false)}
                  </TouchableOpacity>
                </View>
              )}
              <View style={[styles.cell, { width: CATEGORY_WIDTH }]}>
                <Text style={styles.text} numberOfLines={2}>
                  {row.category}
                </Text>
              </View>
              {isTopTitles && (
                <View style={[styles.cell, { width: AUTHOR_WIDTH }]}>
                  <Text style={styles.text} numberOfLines={2}>
                    {row.author || "—"}
                  </Text>
                </View>
              )}
              {visibleColumns.map(({ key, kind, width }) => {
                const range = ranges[key];
                return (
                  <View
                    key={key}
                    style={[
                      styles.cell,
                      { width },
                      trafficLight &&
                      kind !== "date" &&
                      range &&
                      !Number.isNaN(row[key])
                        ? {
                            backgroundColor: getTrafficLightColour(
                              row[key],
                              range.min,
                              range.max,
                              LOW_IS_GOOD_COLUMN_KEYS.has(key),
                            ),
                          }
                        : null,
                    ]}
                  >
                    {hasTitleActions && key === "count" ? (
                      <TouchableOpacity
                        onPress={() => setBarcodeRow(row)}
                        style={styles.countButton}
                        accessibilityRole="button"
                        accessibilityLabel={`Show barcodes for ${row.category}`}
                      >
                        <Text
                          style={[
                            styles.text,
                            styles.numberText,
                            styles.linkText,
                          ]}
                        >
                          {formatValue(kind, row[key])}
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <Text style={[styles.text, styles.numberText]}>
                        {formatValue(kind, row[key])}
                      </Text>
                    )}
                  </View>
                );
              })}
            </View>
          ))}

          <View style={[styles.row, styles.totalRow]}>
            {hasTitleActions && (
              <View style={[styles.cell, { width: SELECT_WIDTH }]} />
            )}
            <View style={[styles.cell, { width: CATEGORY_WIDTH }]}>
              <Text style={styles.headerText}>Total</Text>
            </View>
            {isTopTitles && (
              <View style={[styles.cell, { width: AUTHOR_WIDTH }]} />
            )}
            {visibleColumns.map(({ key, kind, width }) => (
              <View key={key} style={[styles.cell, { width }]}>
                <Text style={[styles.headerText, styles.numberText]}>
                  {formatValue(kind, totalsRow[key])}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
};

const createStyles = (colours: any) =>
  StyleSheet.create({
    container: { width: "100%", padding: 8 },
    tableScroll: { flexGrow: 0, flexShrink: 0 },
    table: { flexGrow: 1 },
    toolbar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: 8,
      marginBottom: 8,
    },
    toggle: {
      paddingVertical: 4,
      paddingHorizontal: 10,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colours.border,
    },
    toggleActive: { backgroundColor: "rgba(76, 175, 80, 0.35)" },
    toggleText: { color: colours.text, fontSize: 12 },
    note: { color: colours.textSecondary, fontSize: 12 },
    checkbox: {
      width: 16,
      height: 16,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 3,
    },
    checkboxChecked: {
      backgroundColor: colours.primary,
      borderColor: colours.primary,
    },
    selectCell: { alignItems: "center", justifyContent: "center" },
    barcodeSaveRow: {
      flexDirection: "row",
      justifyContent: "flex-end",
      padding: 12,
      borderTopWidth: 1,
      borderTopColor: colours.border,
    },
    headerControlCell: {
      flexDirection: "row",
      alignItems: "center",
    },
    headerSortButton: { flex: 1 },
    headerMenuButton: {
      padding: 2,
      alignItems: "center",
      justifyContent: "center",
    },
    dropdownOverlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "center",
      alignItems: "center",
      padding: 10,
    },
    dropdownModal: {
      backgroundColor: colours.panelBackground,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      width: "100%",
      maxWidth: 320,
      maxHeight: "60%",
      elevation: 8,
    },
    dropdownHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: 12,
      paddingHorizontal: 16,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    dropdownHeaderText: {
      fontSize: 16,
      fontWeight: "600",
      color: colours.text,
    },
    dropdownCloseButton: { padding: 4 },
    dropdownScrollView: { maxHeight: 320 },
    dropdownSectionLabel: {
      color: colours.textSecondary,
      fontSize: 12,
      fontWeight: "600",
      paddingVertical: 8,
      paddingHorizontal: 16,
    },
    dropdownOption: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: 12,
      paddingHorizontal: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colours.border,
    },
    dropdownOptionActive: { backgroundColor: colours.primary },
    dropdownOptionText: {
      color: colours.text,
      fontSize: 14,
      flex: 1,
    },
    dropdownOptionTextActive: { fontWeight: "700" },
    row: {
      flexDirection: "row",
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colours.border,
    },
    totalRow: { borderTopWidth: 1, borderTopColor: colours.border },
    cell: {
      paddingVertical: 8,
      paddingHorizontal: 6,
      justifyContent: "center",
    },
    headerText: { color: colours.text, fontWeight: "bold", fontSize: 13 },
    text: { color: colours.text, fontSize: 13 },
    numberText: { textAlign: "right" },
    countButton: { width: "100%", alignItems: "flex-end" },
    linkText: {
      color: colours.primary,
      textDecorationLine: "underline",
    },
    barcodeListItem: {
      paddingVertical: 8,
      paddingHorizontal: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colours.border,
    },
    barcodeText: {
      color: colours.text,
      fontSize: 14,
      fontVariant: ["tabular-nums"],
    },
  });

export default TableChart;
