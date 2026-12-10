import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Button, { IconButton } from "../components/Button";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import {
  ResultsPercentageResponse,
  LibraryPercentage,
  CollectionPercentage,
} from "../api/resultsPercentage";

type MetricMode =
  | "percentage"
  | "turnover"
  | "onLoan"
  | "shelfFullness"
  | "annualTurnover"
  | "acquiredLastYear"
  | "acquiredLast5Years";

interface MetricItem {
  matchingItems: number;
  turnoverEligibleItems?: number;
  matchingItemsIncludingLost?: number;
  totalItems: number;
  totalCheckouts?: number;
  totalCheckoutsTurnoverEligible?: number;
  totalDays?: number;
  averageAnnualCheckouts?: number;
  acquiredLastYear?: number;
  acquiredLast5Years?: number;
  onLoan?: number;
  onShelf?: number;
  capacity?: number | null;
  averageWidth?: number | null;
  shelfWidthMm?: number;
  shelfCapacityMm?: number;
  collections?: CollectionPercentage[];
}

const computeMetricValue = (item: MetricItem, mode: MetricMode): number => {
  switch (mode) {
    case "acquiredLastYear": {
      const denom = item.matchingItemsIncludingLost ?? item.totalItems;
      return denom > 0 ? ((item.acquiredLastYear ?? 0) / denom) * 100 : 0;
    }
    case "acquiredLast5Years": {
      const denom = item.matchingItemsIncludingLost ?? item.totalItems;
      return denom > 0 ? ((item.acquiredLast5Years ?? 0) / denom) * 100 : 0;
    }
    case "annualTurnover": {
      const totalDays = item.totalDays ?? 0;
      return totalDays > 0 ? ((item.totalCheckouts ?? 0) / totalDays) * 365 : 0;
    }
    case "turnover": {
      const denominator = item.totalItems;
      return denominator > 0 ? (item.totalCheckouts ?? 0) / denominator : 0;
    }
    case "onLoan": {
      const total = (item.onLoan ?? 0) + (item.onShelf ?? 0);
      return total > 0 ? ((item.onLoan ?? 0) / total) * 100 : 0;
    }
    case "shelfFullness": {
      if (item.shelfCapacityMm != null && item.shelfCapacityMm > 0) {
        return ((item.shelfWidthMm ?? 0) / item.shelfCapacityMm) * 100;
      }
      if (item.collections != null && item.collections.length > 0) {
        let widthMm = 0;
        let capMm = 0;
        for (const col of item.collections) {
          if (
            col.capacity != null &&
            col.averageWidth != null &&
            col.capacity > 0
          ) {
            widthMm += (col.onShelf ?? col.totalItems) * col.averageWidth;
            capMm += col.capacity * 1000;
          }
        }
        return capMm > 0 ? (widthMm / capMm) * 100 : 0;
      }
      if (
        item.capacity != null &&
        item.capacity > 0 &&
        item.averageWidth != null
      ) {
        return (
          (((item.onShelf ?? item.totalItems) * item.averageWidth) /
            (item.capacity * 1000)) *
          100
        );
      }
      return 0;
    }
    case "percentage":
    default:
      return item.totalItems > 0
        ? (item.matchingItems / item.totalItems) * 100
        : 0;
  }
};

const formatMetricValue = (value: number, mode: MetricMode): string => {
  if (mode === "turnover" || mode === "annualTurnover") return value.toFixed(1);
  return `${value.toFixed(1)}%`;
};

const sumCollectionTotalDays = (
  collections: CollectionPercentage[] | undefined,
): number =>
  (collections ?? []).reduce((sum, col) => sum + (col.totalDays ?? 0), 0);

const sumCollectionTotalCheckouts = (
  collections: CollectionPercentage[] | undefined,
): number =>
  (collections ?? []).reduce((sum, col) => sum + (col.totalCheckouts ?? 0), 0);

interface AnalysisTargetsPercentageChartProps {
  data: ResultsPercentageResponse | null;
  loading: boolean;
  error: string | null;
  title: string;
  subtitle?: string;
  greenThreshold: number;
  orangeThreshold: number;
  metricMode?: MetricMode;
  higherIsBetter?: boolean;
  maxBarScale?: number;
  onExport?: () => void;
  isExporting?: boolean;
  captureViewRef?: React.RefObject<View | null>;
  onExportPng?: () => void;
  isExportingPng?: boolean;
  onExportCsv?: () => void;
  isExportingCsv?: boolean;
  expandedOverride?: boolean;
}

const AnalysisTargetsPercentageChart: React.FC<
  AnalysisTargetsPercentageChartProps
> = ({
  data,
  loading,
  error,
  title,
  subtitle,
  greenThreshold,
  orangeThreshold,
  metricMode = "percentage",
  higherIsBetter = false,
  maxBarScale = 100,
  onExport,
  isExporting = false,
  captureViewRef,
  onExportPng,
  isExportingPng = false,
  onExportCsv,
  isExportingCsv = false,
  expandedOverride,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);

  useEffect(() => {
    if (expandedOverride !== undefined) {
      setIsExpanded(expandedOverride);
    }
  }, [expandedOverride]);
  const [focusedHeader, setFocusedHeader] = useState(false);
  const [focusedLibraryRow, setFocusedLibraryRow] = useState<string | null>(
    null,
  );
  const [focusedCollectionRow, setFocusedCollectionRow] = useState<
    string | null
  >(null);

  // ── sort order state ──────────────────────────────────────────────────────
  const [libSortOrder, setLibSortOrder] = useState<"desc" | "asc">("desc");
  const [colSortOrder, setColSortOrder] = useState<"desc" | "asc">("desc");

  // ── cross-filter selection state ─────────────────────────────────────────
  const [selectedLibraryCodes, setSelectedLibraryCodes] = useState<string[]>(
    [],
  );
  const [selectedCollectionCodes, setSelectedCollectionCodes] = useState<
    string[]
  >([]);

  // Reset selections whenever data changes (new search results)
  useEffect(() => {
    setSelectedLibraryCodes([]);
    setSelectedCollectionCodes([]);
  }, [data]);

  const toggleLibrarySelection = (code: string) => {
    setSelectedLibraryCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  };

  const toggleCollectionSelection = (code: string) => {
    setSelectedCollectionCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  };

  const clearSelections = () => {
    setSelectedLibraryCodes([]);
    setSelectedCollectionCodes([]);
  };

  const hasSelection =
    selectedLibraryCodes.length > 0 || selectedCollectionCodes.length > 0;

  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const pointerCursorStyle = { cursor: "pointer" } as any;
  const { width: screenWidth } = useWindowDimensions();
  const useSideBySide = screenWidth >= 600;

  const normalizedLibraries: LibraryPercentage[] = (data?.byLibrary ?? []).map(
    (lib) => ({
      ...lib,
      totalDays: lib.totalDays ?? sumCollectionTotalDays(lib.collections),
      totalCheckouts:
        lib.totalCheckouts ?? sumCollectionTotalCheckouts(lib.collections),
    }),
  );

  const toggleExpanded = () => setIsExpanded((prev) => !prev);

  // ── color logic ───────────────────────────────────────────────────────────
  // Traffic-light colors are fixed regardless of theme so bar charts remain
  // immediately readable across all colour schemes (including monochromatic).
  const TRAFFIC_GREEN = "#2E9E5B"; // Green  — good / target achieved
  const TRAFFIC_AMBER = "#E8A838"; // Amber  — approaching threshold
  const TRAFFIC_RED = "#D93025"; // Red    — at risk / over threshold

  const getBarColor = (value: number, t1: number, t2: number): string => {
    if (higherIsBetter) {
      if (value > t1) return TRAFFIC_GREEN;
      if (value > t2) return TRAFFIC_AMBER;
      return TRAFFIC_RED;
    }
    if (value < t1) return TRAFFIC_GREEN;
    if (value < t2) return TRAFFIC_AMBER;
    return TRAFFIC_RED;
  };

  const formatCount = (matching: number, total: number): string =>
    `${matching.toLocaleString()} / ${total.toLocaleString()}`;

  const formatCountForMetric = (item: MetricItem, mode: MetricMode): string => {
    if (mode === "onLoan") {
      return formatCount(item.onLoan ?? 0, item.totalItems);
    }
    if (mode === "acquiredLastYear") {
      const denom = item.matchingItemsIncludingLost ?? item.totalItems;
      return `${(item.acquiredLastYear ?? 0).toLocaleString()} / ${denom.toLocaleString()} acquired last year`;
    }
    if (mode === "acquiredLast5Years") {
      const denom = item.matchingItemsIncludingLost ?? item.totalItems;
      return `${(item.acquiredLast5Years ?? 0).toLocaleString()} / ${denom.toLocaleString()} acquired last 5 yrs`;
    }
    if (mode === "annualTurnover") {
      return `${(item.totalCheckouts ?? 0).toLocaleString()} checkouts / ${(item.totalDays ?? 0).toLocaleString()} days`;
    }
    if (mode === "turnover") {
      return formatCount(item.totalCheckouts ?? 0, item.totalItems);
    }
    if (mode === "shelfFullness") {
      const capMm =
        item.shelfCapacityMm ??
        (item.capacity != null ? item.capacity * 1000 : null);
      if (capMm != null && capMm > 0) {
        return `${(item.onShelf ?? item.totalItems).toLocaleString()} on shelf / ${(capMm / 1000).toFixed(1)}m capacity`;
      }
      return `${(item.onShelf ?? item.totalItems).toLocaleString()} on shelf`;
    }
    return formatCount(item.matchingItems, item.totalItems);
  };

  // ── bar row renderer ───────────────────────────────────────────────────────
  const renderBarRow = (
    label: string,
    metricValue: number,
    matchingItems: number,
    totalItems: number,
    t1: number,
    t2: number,
    isOverall?: boolean,
    highlighted?: boolean,
    dimmed?: boolean,
  ) => {
    const barColor = getBarColor(metricValue, t1, t2);
    const clamped = Math.min(
      Math.max((metricValue / maxBarScale) * 100, 0),
      100,
    );
    return (
      <View
        style={[
          themedStyles.barRow,
          isOverall && themedStyles.barRowOverall,
          highlighted && themedStyles.barRowHighlighted,
          dimmed && themedStyles.barRowDimmed,
        ]}
        key={label}
      >
        <Text
          style={[
            themedStyles.barLabel,
            isOverall && themedStyles.barLabelOverall,
            highlighted && themedStyles.barLabelHighlighted,
          ]}
          numberOfLines={1}
        >
          {label}
        </Text>
        <View style={themedStyles.barTrack}>
          <View
            style={[
              themedStyles.barFill,
              {
                width: `${clamped}%` as any,
                backgroundColor: barColor,
              },
            ]}
          />
        </View>
        <Text style={[themedStyles.percentageText, { color: barColor }]}>
          {formatMetricValue(metricValue, metricMode)}
        </Text>
      </View>
    );
  };

  // ── threshold overlay (over full bars section) ──────────────────────────────
  // Positioned to align with the bar track area:
  //   left  = barLabel.width (68) + barRow.gap (8) = 76
  //   right = percentageText.width (44) + barRow.gap (8) = 52
  const renderBarsOverlay = (t1: number, t2: number) => (
    <View style={[themedStyles.barsOverlay, { pointerEvents: "none" }]}>
      <View
        style={[
          themedStyles.barsOverlayLine,
          {
            left: `${(t1 / maxBarScale) * 100}%` as any,
            backgroundColor: colours.primary,
          },
        ]}
      />
      <View
        style={[
          themedStyles.barsOverlayLine,
          {
            left: `${(t2 / maxBarScale) * 100}%` as any,
            backgroundColor: colours.secondary,
          },
        ]}
      />
    </View>
  );

  // ── libraries column ───────────────────────────────────────────────────────
  // `displayData` is pre-filtered by collection selection; full `allData` drives dimming.
  const renderLibrariesColumn = (
    displayData: LibraryPercentage[],
    allData: LibraryPercentage[],
  ) => {
    const collectionFilterActive = selectedCollectionCodes.length > 0;
    const libraryFilterActive = selectedLibraryCodes.length > 0;

    const sortedDisplayData = [...displayData].sort((a, b) =>
      libSortOrder === "desc"
        ? computeMetricValue(b, metricMode) - computeMetricValue(a, metricMode)
        : computeMetricValue(a, metricMode) - computeMetricValue(b, metricMode),
    );

    return (
      <View
        style={[themedStyles.column, useSideBySide && themedStyles.columnSide]}
      >
        <View style={themedStyles.columnHeaderRow}>
          <Text style={themedStyles.columnHeader}>
            Libraries
            {libraryFilterActive
              ? ` (${selectedLibraryCodes.length} selected)`
              : collectionFilterActive
                ? ` (${displayData.length} matched)`
                : ""}
          </Text>
          <IconButton
            icon={libSortOrder === "desc" ? "arrow-down" : "arrow-up"}
            variant="neutral"
            size="sm"
            onPress={() =>
              setLibSortOrder((prev) => (prev === "desc" ? "asc" : "desc"))
            }
            accessibilityLabel={`Sort libraries ${libSortOrder === "desc" ? "low to high" : "high to low"}`}
          />
        </View>
        <View style={themedStyles.columnInternalDivider} />
        <View style={themedStyles.barsContainer}>
          {sortedDisplayData.map((lib) => {
            const isExplicitlySelected = selectedLibraryCodes.includes(
              lib.libraryCode,
            );
            // When the column is filtered because of a collection selection (and no
            // library is explicitly picked), all shown bars are filter matches — highlight them.
            const isHighlighted =
              isExplicitlySelected ||
              (collectionFilterActive && !libraryFilterActive);
            const isDimmed = libraryFilterActive && !isExplicitlySelected;
            return (
              <Pressable
                key={lib.libraryCode}
                onPress={() => toggleLibrarySelection(lib.libraryCode)}
                onFocus={() => setFocusedLibraryRow(lib.libraryCode)}
                onBlur={() => setFocusedLibraryRow(null)}
                style={({ pressed }) => [
                  pointerCursorStyle,
                  themedStyles.rowPressable,
                  focusedLibraryRow === lib.libraryCode &&
                    themedStyles.rowPressableHovered,
                  pressed && themedStyles.rowPressablePressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={`${isExplicitlySelected ? "Deselect" : "Select"} library ${lib.libraryCode}`}
              >
                {renderBarRow(
                  lib.libraryCode,
                  computeMetricValue(lib, metricMode),
                  lib.matchingItems,
                  lib.totalItems,
                  greenThreshold,
                  orangeThreshold,
                  false,
                  isHighlighted,
                  isDimmed,
                )}
                <Text
                  style={[
                    themedStyles.countText,
                    isDimmed && themedStyles.countTextDimmed,
                  ]}
                >
                  {formatCountForMetric(lib, metricMode)}
                </Text>
              </Pressable>
            );
          })}
          {renderBarsOverlay(greenThreshold, orangeThreshold)}
        </View>
      </View>
    );
  };

  // ── collections column ─────────────────────────────────────────────────────
  // `displayData` is pre-filtered by library selection.
  const renderCollectionsColumn = (displayData: LibraryPercentage[]) => {
    const hasCollections = displayData.some(
      (l) => (l.collections?.length ?? 0) > 0,
    );
    if (!hasCollections) return null;

    const libraryFilterActive = selectedLibraryCodes.length > 0;
    const collectionFilterActive = selectedCollectionCodes.length > 0;

    // ── aggregate collections across all displayed libraries ──────────────
    // Each collection code appears once; matchingItems, totalItems, totalCheckouts,
    // onLoan and onShelf are summed across libraries.
    const aggregatedMap = new Map<
      string,
      {
        matchingItems: number;
        turnoverEligibleItems: number;
        matchingItemsIncludingLost: number;
        totalItems: number;
        totalCheckouts: number;
        totalDays: number;
        totalCheckoutsTurnoverEligible: number;
        acquiredLastYear: number;
        acquiredLast5Years: number;
        onLoan: number;
        onShelf: number;
        shelfWidthMm: number;
        shelfCapacityMm: number;
      }
    >();
    for (const lib of displayData) {
      for (const col of lib.collections ?? []) {
        const existing = aggregatedMap.get(col.collectionCode);
        if (existing) {
          existing.matchingItems += col.matchingItems;
          existing.turnoverEligibleItems +=
            col.turnoverEligibleItems ??
            col.matchingItemsIncludingLost ??
            col.totalItems;
          existing.matchingItemsIncludingLost +=
            col.matchingItemsIncludingLost ?? col.matchingItems;
          existing.totalItems += col.totalItems;
          existing.totalCheckouts += col.totalCheckouts ?? 0;
          existing.totalDays += col.totalDays ?? 0;
          existing.totalCheckoutsTurnoverEligible +=
            col.totalCheckoutsTurnoverEligible ?? 0;
          existing.acquiredLastYear += col.acquiredLastYear ?? 0;
          existing.acquiredLast5Years += col.acquiredLast5Years ?? 0;
          existing.onLoan += col.onLoan ?? 0;
          existing.onShelf += col.onShelf ?? 0;
          if (col.capacity != null && col.averageWidth != null) {
            existing.shelfWidthMm +=
              (col.onShelf ?? col.totalItems) * col.averageWidth;
            existing.shelfCapacityMm += col.capacity * 1000;
          }
        } else {
          aggregatedMap.set(col.collectionCode, {
            matchingItems: col.matchingItems,
            turnoverEligibleItems:
              col.turnoverEligibleItems ??
              col.matchingItemsIncludingLost ??
              col.totalItems,
            matchingItemsIncludingLost:
              col.matchingItemsIncludingLost ?? col.matchingItems,
            totalItems: col.totalItems,
            totalCheckouts: col.totalCheckouts ?? 0,
            totalDays: col.totalDays ?? 0,
            totalCheckoutsTurnoverEligible:
              col.totalCheckoutsTurnoverEligible ?? 0,
            acquiredLastYear: col.acquiredLastYear ?? 0,
            acquiredLast5Years: col.acquiredLast5Years ?? 0,
            onLoan: col.onLoan ?? 0,
            onShelf: col.onShelf ?? 0,
            shelfWidthMm:
              col.capacity != null && col.averageWidth != null
                ? (col.onShelf ?? col.totalItems) * col.averageWidth
                : 0,
            shelfCapacityMm: col.capacity != null ? col.capacity * 1000 : 0,
          });
        }
      }
    }
    const aggregatedCollections = Array.from(aggregatedMap.entries())
      .map(([code, agg]) => ({
        collectionCode: code,
        ...agg,
        averageAnnualCheckouts:
          agg.totalDays > 0
            ? ((agg.totalCheckouts ?? 0) / agg.totalDays) * 365
            : 0,
        acquiredLastYear: agg.acquiredLastYear,
        acquiredLast5Years: agg.acquiredLast5Years,
        percentage:
          agg.totalItems > 0 ? (agg.matchingItems / agg.totalItems) * 100 : 0,
      }))
      .sort((a, b) =>
        colSortOrder === "desc"
          ? computeMetricValue(b, metricMode) -
            computeMetricValue(a, metricMode)
          : computeMetricValue(a, metricMode) -
            computeMetricValue(b, metricMode),
      );

    return (
      <View
        style={[themedStyles.column, useSideBySide && themedStyles.columnSide]}
      >
        <View style={themedStyles.columnHeaderRow}>
          <Text style={themedStyles.columnHeader}>
            Collections
            {collectionFilterActive
              ? ` (${selectedCollectionCodes.length} selected)`
              : libraryFilterActive
                ? ` (${aggregatedCollections.length} matched)`
                : ""}
          </Text>
          <IconButton
            icon={colSortOrder === "desc" ? "arrow-down" : "arrow-up"}
            variant="neutral"
            size="sm"
            onPress={() =>
              setColSortOrder((prev) => (prev === "desc" ? "asc" : "desc"))
            }
            accessibilityLabel={`Sort collections ${colSortOrder === "desc" ? "low to high" : "high to low"}`}
          />
        </View>
        <View style={themedStyles.columnInternalDivider} />
        <View style={themedStyles.barsContainer}>
          {aggregatedCollections.map((col) => {
            const isExplicitlySelected = selectedCollectionCodes.includes(
              col.collectionCode,
            );
            // When the column is filtered because of a library selection (and no
            // collection is explicitly picked), all shown bars are filter matches.
            const isHighlighted =
              isExplicitlySelected ||
              (libraryFilterActive && !collectionFilterActive);
            const isDimmed = collectionFilterActive && !isExplicitlySelected;
            return (
              <Pressable
                key={col.collectionCode}
                onPress={() => toggleCollectionSelection(col.collectionCode)}
                onFocus={() => setFocusedCollectionRow(col.collectionCode)}
                onBlur={() => setFocusedCollectionRow(null)}
                style={({ pressed }) => [
                  pointerCursorStyle,
                  themedStyles.rowPressable,
                  focusedCollectionRow === col.collectionCode &&
                    themedStyles.rowPressableHovered,
                  pressed && themedStyles.rowPressablePressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={`${isExplicitlySelected ? "Deselect" : "Select"} collection ${col.collectionCode}`}
              >
                {renderBarRow(
                  col.collectionCode,
                  computeMetricValue(col, metricMode),
                  col.matchingItems,
                  col.totalItems,
                  greenThreshold,
                  orangeThreshold,
                  false,
                  isHighlighted,
                  isDimmed,
                )}
                <Text
                  style={[
                    themedStyles.countText,
                    isDimmed && themedStyles.countTextDimmed,
                  ]}
                >
                  {formatCountForMetric(col, metricMode)}
                </Text>
              </Pressable>
            );
          })}
          {renderBarsOverlay(greenThreshold, orangeThreshold)}
        </View>
      </View>
    );
  };

  // ── main content ───────────────────────────────────────────────────────────
  const renderContent = () => {
    if (loading) {
      return (
        <View style={themedStyles.centeredState}>
          <ActivityIndicator size="small" color={colours.primary} />
          <Text style={themedStyles.stateText}>Loading...</Text>
        </View>
      );
    }

    if (error) {
      return (
        <View style={themedStyles.centeredState}>
          <Ionicons
            name="alert-circle-outline"
            size={20}
            color={colours.warning}
          />
          <Text style={[themedStyles.stateText, { color: colours.warning }]}>
            {error}
          </Text>
        </View>
      );
    }

    if (!data) {
      return (
        <View style={themedStyles.centeredState}>
          <Text style={themedStyles.stateText}>No data available</Text>
        </View>
      );
    }

    // ── derive filtered data for cross-filter interactivity ──────────────
    // Libraries column: if collections are selected, show each library's
    // metric for those specific collections only (mirroring how selecting
    // libraries shows collection data scoped to those libraries).
    const libsForLibraryColumn: LibraryPercentage[] =
      selectedCollectionCodes.length > 0
        ? (normalizedLibraries
            .map((lib) => {
              const matchingCols = (lib.collections ?? []).filter((col) =>
                selectedCollectionCodes.includes(col.collectionCode),
              );
              if (matchingCols.length === 0) return null;
              const matchingItems = matchingCols.reduce(
                (s, c) => s + c.matchingItems,
                0,
              );
              const matchingItemsIncludingLost = matchingCols.reduce(
                (s, c) => s + (c.matchingItemsIncludingLost ?? c.matchingItems),
                0,
              );
              const turnoverEligibleItems = matchingCols.reduce(
                (s, c) =>
                  s +
                  (c.turnoverEligibleItems ??
                    c.matchingItemsIncludingLost ??
                    c.totalItems),
                0,
              );
              const totalItems = matchingCols.reduce(
                (s, c) => s + c.totalItems,
                0,
              );
              const totalCheckouts = matchingCols.reduce(
                (s, c) => s + (c.totalCheckouts ?? 0),
                0,
              );
              const totalDays = matchingCols.reduce(
                (s, c) => s + (c.totalDays ?? 0),
                0,
              );
              const totalCheckoutsTurnoverEligible = matchingCols.reduce(
                (s, c) => s + (c.totalCheckoutsTurnoverEligible ?? 0),
                0,
              );
              const acquiredLastYear = matchingCols.reduce(
                (s, c) => s + (c.acquiredLastYear ?? 0),
                0,
              );
              const acquiredLast5Years = matchingCols.reduce(
                (s, c) => s + (c.acquiredLast5Years ?? 0),
                0,
              );
              const onLoan = matchingCols.reduce(
                (s, c) => s + (c.onLoan ?? 0),
                0,
              );
              const onShelf = matchingCols.reduce(
                (s, c) => s + (c.onShelf ?? 0),
                0,
              );
              return {
                ...lib,
                matchingItems,
                turnoverEligibleItems,
                matchingItemsIncludingLost,
                totalItems,
                percentage:
                  totalItems > 0 ? (matchingItems / totalItems) * 100 : 0,
                totalCheckouts,
                totalDays,
                totalCheckoutsTurnoverEligible,
                averageAnnualCheckouts:
                  totalDays > 0 ? (totalCheckouts / totalDays) * 365 : 0,
                acquiredLastYear,
                acquiredLast5Years,
                onLoan,
                onShelf,
                collections: matchingCols,
              };
            })
            .filter((lib) => lib !== null) as LibraryPercentage[])
        : normalizedLibraries;

    // Collections column: if libraries are selected, show only those library groups.
    const libsForCollectionsColumn =
      selectedLibraryCodes.length > 0
        ? normalizedLibraries.filter((lib) =>
            selectedLibraryCodes.includes(lib.libraryCode),
          )
        : normalizedLibraries;

    const collectionsColumn = renderCollectionsColumn(libsForCollectionsColumn);

    return (
      <>
        <View style={themedStyles.divider} />

        {/* Side-by-side library & collection columns (each has its own thresholds) */}
        <View
          style={[
            themedStyles.columnsContainer,
            useSideBySide && themedStyles.columnsContainerRow,
          ]}
        >
          {renderLibrariesColumn(libsForLibraryColumn, data.byLibrary)}
          {collectionsColumn && (
            <>
              {useSideBySide && <View style={themedStyles.columnDivider} />}
              {collectionsColumn}
            </>
          )}
        </View>
      </>
    );
  };

  // ── header status icon (computed once for both chevron position and accessibility) ──
  const headerOverallValue = (() => {
    if (!data) return null;
    if (metricMode === "acquiredLastYear") {
      return data.totalItemsInScope > 0
        ? ((data.totalAcquiredLastYear ?? 0) / data.totalItemsInScope) * 100
        : 0;
    }
    if (metricMode === "acquiredLast5Years") {
      return data.totalItemsInScope > 0
        ? ((data.totalAcquiredLast5Years ?? 0) / data.totalItemsInScope) * 100
        : 0;
    }
    if (metricMode === "annualTurnover") {
      const totalDays =
        data.totalDays ??
        normalizedLibraries.reduce((sum, lib) => sum + (lib.totalDays ?? 0), 0);
      const totalCheckouts =
        data.totalCheckouts ??
        normalizedLibraries.reduce(
          (sum, lib) => sum + (lib.totalCheckouts ?? 0),
          0,
        );
      return totalDays > 0 ? (totalCheckouts / totalDays) * 365 : 0;
    }
    if (metricMode === "turnover") {
      const denominator = data.totalItemsInScope ?? 0;
      return denominator > 0 ? (data.totalCheckouts ?? 0) / denominator : 0;
    }
    if (metricMode === "onLoan") {
      const onLoan = data.totalOnLoan ?? 0;
      const onShelf = data.totalOnShelf ?? 0;
      const total = onLoan + onShelf;
      return total > 0 ? (onLoan / total) * 100 : 0;
    }
    if (metricMode === "shelfFullness") {
      let widthMm = 0;
      let capMm = 0;
      for (const lib of data.byLibrary) {
        for (const col of lib.collections ?? []) {
          if (
            col.capacity != null &&
            col.averageWidth != null &&
            col.capacity > 0
          ) {
            widthMm += (col.onShelf ?? col.totalItems) * col.averageWidth;
            capMm += col.capacity * 1000;
          }
        }
      }
      return capMm > 0 ? (widthMm / capMm) * 100 : 0;
    }
    return data.overallPercentage;
  })();
  const headerBarColor =
    headerOverallValue !== null
      ? getBarColor(headerOverallValue, greenThreshold, orangeThreshold)
      : null;
  const headerStatusIcon =
    headerBarColor === TRAFFIC_GREEN
      ? "thumbs-up"
      : headerBarColor === TRAFFIC_AMBER
        ? "remove-outline"
        : headerBarColor === TRAFFIC_RED
          ? "thumbs-down"
          : null;

  return (
    <View
      style={themedStyles.container}
      ref={captureViewRef}
      collapsable={false}
    >
      {/* Header */}
      <View
        style={[
          themedStyles.headerRow,
          !isExpanded && themedStyles.headerRowCollapsed,
        ]}
      >
        <Button
          variant="ghost"
          size="sm"
          onFocus={() => setFocusedHeader(true)}
          onBlur={() => setFocusedHeader(false)}
          style={[
            themedStyles.titleContainer,
            focusedHeader && themedStyles.titleContainerHovered,
          ]}
          onPress={toggleExpanded}
          accessibilityLabel={
            isExpanded ? "Collapse percentage chart" : "Expand percentage chart"
          }
        >
          <Ionicons
            name={isExpanded ? "chevron-down" : "chevron-forward"}
            size={18}
            color={colours.text}
            style={themedStyles.chevron}
          />
          <View style={{ flex: 1 }}>
            <Text style={themedStyles.sectionTitle}>{title}</Text>
            {isExpanded && subtitle ? (
              <Text style={themedStyles.chartSubtitle}>{subtitle}</Text>
            ) : null}
            {/* Status bar — always visible; detail level depends on expanded state */}
            {data &&
              (() => {
                let overallValue: number;
                let overallCountText: string;
                if (metricMode === "acquiredLastYear") {
                  const denom =
                    data.matchingItemsIncludingLost ?? data.totalItemsInScope;
                  overallValue =
                    denom > 0
                      ? ((data.totalAcquiredLastYear ?? 0) / denom) * 100
                      : 0;
                  overallCountText = `${(data.totalAcquiredLastYear ?? 0).toLocaleString()} / ${denom.toLocaleString()} acquired last year`;
                } else if (metricMode === "acquiredLast5Years") {
                  const denom =
                    data.matchingItemsIncludingLost ?? data.totalItemsInScope;
                  overallValue =
                    denom > 0
                      ? ((data.totalAcquiredLast5Years ?? 0) / denom) * 100
                      : 0;
                  overallCountText = `${(data.totalAcquiredLast5Years ?? 0).toLocaleString()} / ${denom.toLocaleString()} acquired last 5 years`;
                } else if (metricMode === "annualTurnover") {
                  const totalDays =
                    data.totalDays ??
                    normalizedLibraries.reduce(
                      (sum, lib) => sum + (lib.totalDays ?? 0),
                      0,
                    );
                  const totalCheckouts =
                    data.totalCheckouts ??
                    normalizedLibraries.reduce(
                      (sum, lib) => sum + (lib.totalCheckouts ?? 0),
                      0,
                    );
                  overallValue =
                    totalDays > 0 ? (totalCheckouts / totalDays) * 365 : 0;
                  overallCountText = `${totalCheckouts.toLocaleString()} checkouts / ${totalDays.toLocaleString()} days`;
                } else if (metricMode === "turnover") {
                  const denominator = data.totalItemsInScope ?? 0;
                  overallValue =
                    denominator > 0
                      ? (data.totalCheckouts ?? 0) / denominator
                      : 0;
                  overallCountText = `${(data.totalCheckouts ?? 0).toLocaleString()} checkouts / ${denominator.toLocaleString()} items`;
                } else if (metricMode === "onLoan") {
                  const onLoan = data.totalOnLoan ?? 0;
                  const onShelf = data.totalOnShelf ?? 0;
                  const total = onLoan + onShelf;
                  overallValue = total > 0 ? (onLoan / total) * 100 : 0;
                  overallCountText = `${onLoan.toLocaleString()} on loan / ${(data.totalItemsInScope ?? 0).toLocaleString()} items`;
                } else if (metricMode === "shelfFullness") {
                  let widthMm = 0;
                  let capMm = 0;
                  for (const lib of data.byLibrary) {
                    for (const col of lib.collections ?? []) {
                      if (
                        col.capacity != null &&
                        col.averageWidth != null &&
                        col.capacity > 0
                      ) {
                        widthMm +=
                          (col.onShelf ?? col.totalItems) * col.averageWidth;
                        capMm += col.capacity * 1000;
                      }
                    }
                  }
                  overallValue = capMm > 0 ? (widthMm / capMm) * 100 : 0;
                  overallCountText =
                    capMm > 0
                      ? `${(data.totalOnShelf ?? data.totalItemsInScope ?? 0).toLocaleString()} on shelf / ${(capMm / 1000).toFixed(1)}m capacity`
                      : `${(data.totalOnShelf ?? data.totalItemsInScope ?? 0).toLocaleString()} on shelf`;
                } else {
                  overallValue = data.overallPercentage;
                  overallCountText = `${formatCount(data.totalMatchingItems, data.totalItemsInScope)} items`;
                }
                const barColor = getBarColor(
                  overallValue,
                  greenThreshold,
                  orangeThreshold,
                );
                const clamped = Math.min(
                  Math.max((overallValue / maxBarScale) * 100, 0),
                  100,
                );
                const formatThresholdLabel = (v: number): string =>
                  metricMode === "turnover" || metricMode === "annualTurnover"
                    ? String(v)
                    : `${v}%`;
                const statusIcon =
                  barColor === TRAFFIC_GREEN
                    ? "thumbs-up"
                    : barColor === TRAFFIC_AMBER
                      ? "remove-outline"
                      : "thumbs-down";
                const thresholds = [
                  {
                    value: greenThreshold,
                    color: colours.primary,
                    icon: "thumbs-up" as const,
                  },
                  {
                    value: orangeThreshold,
                    color: colours.secondary,
                    icon: "thumbs-down" as const,
                  },
                ];
                return (
                  <>
                    {/* Threshold value labels above bar — expanded only */}
                    {isExpanded && (
                      <View style={themedStyles.thresholdLabelRow}>
                        {thresholds.map(({ value, color, icon }) => (
                          <View
                            key={value}
                            style={[
                              themedStyles.thresholdLabel,
                              {
                                left: `${(value / maxBarScale) * 100}%` as any,
                              },
                            ]}
                          >
                            <Ionicons name={icon} size={12} color="#E8A838" />
                            <Text
                              style={{ fontSize: 9, fontWeight: "600", color }}
                            >
                              {formatThresholdLabel(value)}
                            </Text>
                          </View>
                        ))}
                      </View>
                    )}
                    <View style={themedStyles.targetBarRow}>
                      {/* bar track with threshold lines */}
                      <View style={{ flex: 1, position: "relative" }}>
                        <View style={themedStyles.targetBarTrack}>
                          <View
                            style={[
                              themedStyles.targetBarFill,
                              {
                                width: `${clamped}%` as any,
                                backgroundColor: barColor,
                              },
                            ]}
                          />
                        </View>
                        {/* threshold lines */}
                        <View
                          style={[
                            StyleSheet.absoluteFillObject,
                            { pointerEvents: "none" },
                          ]}
                        >
                          {thresholds.map(({ value, color }) => (
                            <View
                              key={value}
                              style={{
                                position: "absolute",
                                left: `${(value / maxBarScale) * 100}%` as any,
                                top: 0,
                                bottom: 0,
                                width: 2,
                                backgroundColor: color,
                                opacity: 0.9,
                              }}
                            />
                          ))}
                        </View>
                      </View>
                      {/* value + status icon */}
                      <Text
                        style={[
                          themedStyles.targetBarValue,
                          { color: barColor },
                        ]}
                      >
                        {formatMetricValue(overallValue, metricMode)}
                      </Text>
                      <Ionicons
                        name={statusIcon as any}
                        size={13}
                        color={barColor}
                      />
                    </View>
                    {/* Count text — expanded only */}
                    {isExpanded && (
                      <Text style={themedStyles.overallCountText}>
                        {overallCountText}
                      </Text>
                    )}
                  </>
                );
              })()}
          </View>
        </Button>
        {hasSelection && (
          <Button
            label="Clear"
            icon="close-circle"
            variant="secondary"
            size="sm"
            onPress={clearSelections}
            accessibilityLabel="Clear chart selection"
          />
        )}
        {onExport && (
          <IconButton
            icon="share-outline"
            variant="neutral"
            size="sm"
            loading={isExporting}
            onPress={onExport}
            disabled={!data || loading || isExporting}
            accessibilityLabel="Export chart"
          />
        )}
      </View>

      {isExpanded && (
        <View style={themedStyles.content}>{renderContent()}</View>
      )}
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      backgroundColor: colours.panelBackground,
      padding: 16,
      marginVertical: 8,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
    },
    headerRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
      marginBottom: 16,
    },
    headerRowCollapsed: {
      marginBottom: 0,
    },
    titleContainer: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "flex-start",
      flex: 1,
      borderRadius: 6,
      padding: 2,
      paddingHorizontal: 0,
      marginLeft: -2,
    },
    titleContainerHovered: {
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
    },
    chevron: {
      marginRight: 8,
      marginTop: 2,
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colours.text,
      flex: 1,
      flexWrap: "wrap",
    },
    titleCount: {
      fontSize: 14,
      fontWeight: "400",
      color: colours.text,
    },
    content: {
      gap: 2,
    },
    centeredState: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 16,
      gap: 8,
    },
    stateText: {
      fontSize: 14,
      color: colours.text,
      fontStyle: "italic",
    },
    // ── overall row ────────────────────────────────────────────────────────
    barRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginBottom: 2,
    },
    barRowOverall: {
      marginBottom: 2,
    },
    barLabel: {
      fontSize: 12,
      color: colours.text,
      width: 68,
    },
    barLabelOverall: {
      fontSize: 13,
      fontWeight: "700",
    },
    barTrack: {
      flex: 1,
      height: 18,
      backgroundColor: colours.border,
      borderRadius: 3,
      overflow: "hidden",
    },
    barFill: {
      height: "100%",
      borderRadius: 3,
    },
    percentageText: {
      fontSize: 12,
      fontWeight: "600",
      width: 44,
      textAlign: "right",
    },
    overallCountText: {
      fontSize: 11,
      color: colours.textSecondary || colours.text,
      marginLeft: 76,
      marginBottom: 4,
      opacity: 0.8,
    },
    countText: {
      fontSize: 10,
      color: colours.textSecondary || colours.text,
      marginLeft: 76,
      marginBottom: 6,
      opacity: 0.75,
    },
    divider: {
      height: 1,
      backgroundColor: colours.border,
      marginVertical: 8,
    },
    chartSubtitle: {
      fontSize: 12,
      color: colours.textSecondary || colours.text,
      opacity: 0.85,
      marginTop: 1,
      marginBottom: 1,
    },
    targetBarRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      marginTop: 6,
    },
    targetBarTrack: {
      height: 10,
      backgroundColor: colours.border,
      borderRadius: 5,
      overflow: "hidden",
    },
    targetBarFill: {
      height: "100%" as any,
      borderRadius: 5,
    },
    targetBarValue: {
      fontSize: 11,
      fontWeight: "600" as const,
      minWidth: 36,
      textAlign: "right",
    },
    thresholdLabelRow: {
      position: "relative",
      height: 16,
      marginBottom: 1,
    },
    thresholdLabel: {
      position: "absolute",
      flexDirection: "row",
      alignItems: "center",
      gap: 2,
    },
    // ── side-by-side columns ───────────────────────────────────────────────
    columnsContainer: {
      flexDirection: "column",
      gap: 12,
      marginTop: 4,
    },
    columnsContainerRow: {
      flexDirection: "row",
      gap: 0,
      alignItems: "flex-start",
    },
    column: {
      flex: 1,
    },
    columnSide: {
      flex: 1,
      minWidth: 0,
    },
    columnDivider: {
      width: 1,
      backgroundColor: colours.border,
      alignSelf: "stretch",
      marginHorizontal: 12,
    },
    columnHeaderRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 8,
    },
    columnHeader: {
      fontSize: 13,
      fontWeight: "700",
      color: colours.text,
      textTransform: "uppercase",
      letterSpacing: 0.5,
    },
    collectionGroup: {
      marginBottom: 6,
    },
    collectionGroupLabel: {
      fontSize: 10,
      fontWeight: "700",
      color: colours.textSecondary || colours.text,
      textTransform: "uppercase",
      letterSpacing: 0.4,
      marginTop: 6,
      marginBottom: 2,
      opacity: 0.8,
    },
    columnInternalDivider: {
      height: 1,
      backgroundColor: colours.border,
      marginVertical: 8,
      opacity: 0.5,
    },
    // ── bars overlay ──────────────────────────────────────────────────────────
    barsContainer: {
      position: "relative",
    },
    barsOverlay: {
      position: "absolute",
      top: 0,
      bottom: 0,
      left: 76, // barLabel.width (68) + barRow.gap (8)
      right: 52, // percentageText.width (44) + barRow.gap (8)
    },
    barsOverlayLine: {
      position: "absolute",
      top: 0,
      bottom: 0,
      width: 2,
      opacity: 0.75,
    },
    // ── selection / interactivity styles ──────────────────────────────────────
    barRowHighlighted: {
      backgroundColor: colours.background,
      borderRadius: 3,
      borderLeftWidth: 3,
      borderLeftColor: colours.primary || colours.text,
      paddingLeft: 4,
    },
    barRowDimmed: {
      opacity: 0.35,
    },
    barLabelHighlighted: {
      fontWeight: "700",
      color: colours.text,
    },
    countTextDimmed: {
      opacity: 0.4,
    },
    rowPressable: {
      borderRadius: 4,
      borderWidth: 1,
      borderColor: "transparent",
    },
    rowPressableHovered: {
      backgroundColor: colours.background,
      borderColor: colours.border,
    },
    rowPressablePressed: {
      opacity: 0.9,
    },
  });

export default AnalysisTargetsPercentageChart;
