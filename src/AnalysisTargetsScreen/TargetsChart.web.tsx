import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  PressableProps,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Button, { IconButton } from "../components/Button";
import Panel from "../components/Panel";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import {
  TargetsChartsResponse,
  TargetsChartLibraryRow,
  TargetsChartCollectionRow,
  TargetsChartType,
} from "../api/targetsCharts";
import { TargetsChartExportSnapshot } from "./targetsChartExportUtils";
import { matchingDenominator, weightedThreshold, averageNullable, formatMetricValueText, getCollectionMetricValue } from "./targetsScoreUtils";
import { getBarCropSelection } from "./grubbyCrop";
import GrubbyBarContextMenu from "./GrubbyBarContextMenu.web";

type ContextPressableProps = PressableProps & {
  onContextMenu?: (event: React.MouseEvent<HTMLElement>) => void;
};
const ContextPressable = Pressable as React.ComponentType<ContextPressableProps>;

type LibraryRow = {
  libraryCode: string;
  matchingItems: number;
  totalItems: number;
  percentage: number;
  thresholdValue: number | null;
  metricValue: number | null;
  collections: TargetsChartCollectionRow[];
};

type CollectionRow = {
  collectionCode: string;
  matchingItems: number;
  totalItems: number;
  percentage: number;
  thresholdValue: number | null;
  metricValue: number | null;
};

interface AnalysisTargetsGrubbyNewChartProps {
  data: TargetsChartsResponse | null;
  loading: boolean;
  error: string | null;
  title: string;
  subtitle?: string;
  expandedOverride?: boolean;
  onRefresh?: () => void;
  onExport?: () => void;
  onSaveCrop?: (libraries: string[], collections: string[]) => void;
  isSavingCrop?: boolean;
  isExporting?: boolean;
  captureViewRef?: React.RefObject<View | null>;
  onExportSnapshotChange?: (
    snapshot: TargetsChartExportSnapshot | null,
  ) => void;
}

const TRAFFIC_GREEN = "#2E9E5B";
const TRAFFIC_AMBER = "#E8A838";
const TRAFFIC_RED = "#D93025";

const isLifetimeTurnoverChart = (chartType?: TargetsChartType): boolean =>
  chartType === "lifetimeturnover";

const isAnnualTurnoverChart = (chartType?: TargetsChartType): boolean =>
  chartType === "annualturnover";

const isTurnoverChart = (chartType?: TargetsChartType): boolean =>
  isLifetimeTurnoverChart(chartType) ||
  isAnnualTurnoverChart(chartType) ||
  isRelativeUseChart(chartType);

const isPercentOnLoanChart = (chartType?: TargetsChartType): boolean =>
  chartType === "percentonloan";

const isRelativeUseChart = (chartType?: TargetsChartType): boolean =>
  chartType === "relativeuse";

const isShelfFillChart = (chartType?: TargetsChartType): boolean =>
  chartType === "shelffill";

const isMatchingChart = (chartType?: TargetsChartType): boolean =>
  chartType === "grubby" ||
  chartType === "dead" ||
  chartType === "doa" ||
  chartType === "age";

const minMetricValue = (
  currentValue: number | null,
  nextValue: number | null,
): number | null => {
  if (nextValue == null) return currentValue;
  if (currentValue == null) return nextValue;
  return Math.min(currentValue, nextValue);
};

const getCollectionNumerator = (
  collection: TargetsChartCollectionRow,
  chartType?: TargetsChartType,
): number => {
  if (isLifetimeTurnoverChart(chartType) || isAnnualTurnoverChart(chartType)) {
    return collection.totalCheckouts ?? 0;
  }
  if (isPercentOnLoanChart(chartType)) {
    return collection.onLoan ?? 0;
  }
  if (isRelativeUseChart(chartType)) {
    return collection.totalCheckouts ?? 0;
  }
  if (isShelfFillChart(chartType)) {
    return collection.metres ?? collection.onShelf ?? 0;
  }
  return collection.matchingItems ?? 0;
};

const getCollectionDenominator = (
  collection: TargetsChartCollectionRow,
  chartType?: TargetsChartType,
): number => {
  if (isAnnualTurnoverChart(chartType)) {
    return collection.totalDays ?? 0;
  }
  if (isPercentOnLoanChart(chartType)) {
    return collection.totalItems ?? 0;
  }
  if (isRelativeUseChart(chartType)) {
    return collection.totalItems ?? 0;
  }
  if (isShelfFillChart(chartType)) {
    return collection.availableMetres ?? collection.totalItems ?? 0;
  }
  return matchingDenominator(collection);
};

const calcRelativeUseMetric = (
  numerator: number,
  denominator: number,
  sectionNumerator: number,
  sectionDenominator: number,
): number => {
  if (
    !Number.isFinite(numerator) ||
    !Number.isFinite(denominator) ||
    !Number.isFinite(sectionNumerator) ||
    !Number.isFinite(sectionDenominator) ||
    denominator <= 0 ||
    sectionNumerator <= 0 ||
    sectionDenominator <= 0
  ) {
    return 0;
  }

  const checkoutShare = numerator / sectionNumerator;
  const itemShare = denominator / sectionDenominator;
  if (itemShare <= 0) return 0;

  return checkoutShare / itemShare;
};

const toMetricValue = (
  numerator: number,
  denominator: number,
  chartType?: TargetsChartType,
): number => {
  if (isAnnualTurnoverChart(chartType)) {
    return denominator > 0 ? (numerator / denominator) * 365 : 0;
  }
  if (isRelativeUseChart(chartType)) {
    return numerator > 0 && denominator > 0 ? numerator / denominator : 0;
  }
  if (denominator <= 0) return 0;
  return isLifetimeTurnoverChart(chartType)
    ? numerator / denominator
    : (numerator / denominator) * 100;
};

const getBarColor = (
  metricValue: number,
  thresholdValue: number | null,
  higherIsBetter = false,
): string => {
  if (thresholdValue == null) return TRAFFIC_AMBER;
  return higherIsBetter
    ? metricValue >= thresholdValue
      ? TRAFFIC_GREEN
      : TRAFFIC_RED
    : metricValue <= thresholdValue
      ? TRAFFIC_GREEN
      : TRAFFIC_RED;
};

const clampPercent = (value: number): number =>
  Math.max(0, Math.min(100, value));

const getTurnoverScaleMax = (
  metricValue: number,
  thresholdValue: number | null,
): number => Math.max(1, metricValue, thresholdValue ?? 0);

const toBarPercent = (
  metricValue: number,
  chartType?: TargetsChartType,
  turnoverScaleMax = 1,
): number =>
  isTurnoverChart(chartType)
    ? (metricValue / turnoverScaleMax) * 100
    : metricValue;

const formatThreshold = (
  thresholdValue: number | null,
  higherIsBetter: boolean,
  chartType?: TargetsChartType,
): string =>
  thresholdValue == null
    ? "No target"
    : isLifetimeTurnoverChart(chartType)
      ? `Target ${higherIsBetter ? ">=" : "<="} ${thresholdValue.toFixed(2)}x`
      : isAnnualTurnoverChart(chartType)
        ? `Target ${higherIsBetter ? ">=" : "<="} ${thresholdValue.toFixed(2)} annual`
        : isRelativeUseChart(chartType)
          ? `Target ${higherIsBetter ? ">=" : "<="} ${thresholdValue.toFixed(2)}x`
          : `Target ${higherIsBetter ? ">=" : "<="} ${thresholdValue.toFixed(2)}%`;

const toLibraryRows = (
  libraries: TargetsChartLibraryRow[],
  chartType?: TargetsChartType,
): LibraryRow[] => {
  const sectionTotalCheckouts = libraries.reduce(
    (sum, lib) =>
      sum +
      lib.collections.reduce(
        (collectionSum, col) => collectionSum + (col.totalCheckouts ?? 0),
        0,
      ),
    0,
  );
  const sectionTotalItems = libraries.reduce(
    (sum, lib) =>
      sum +
      lib.collections.reduce(
        (collectionSum, col) => collectionSum + (col.totalItems ?? 0),
        0,
      ),
    0,
  );

  return libraries.map((lib) => {
    const matchingItems = lib.collections.reduce(
      (sum, col) => sum + getCollectionNumerator(col, chartType),
      0,
    );
    const totalItems = lib.collections.reduce(
      (sum, col) => sum + getCollectionDenominator(col, chartType),
      0,
    );
    const thresholdRows = lib.collections.map((col) => ({
      thresholdValue: col.thresholdValue,
      totalItems: getCollectionDenominator(col, chartType),
    }));
    const metricValue = averageNullable(
      lib.collections.map((col) => getCollectionMetricValue(col, chartType)),
    );

    const percentage = isRelativeUseChart(chartType)
      ? calcRelativeUseMetric(
          matchingItems,
          totalItems,
          sectionTotalCheckouts,
          sectionTotalItems,
        )
      : toMetricValue(matchingItems, totalItems, chartType);

    return {
      libraryCode: lib.libraryCode,
      matchingItems,
      totalItems,
      percentage,
      thresholdValue: weightedThreshold(thresholdRows),
      metricValue,
      collections: lib.collections,
    };
  });
};

const aggregateCollections = (
  libraries: LibraryRow[],
  chartType?: TargetsChartType,
): CollectionRow[] => {
  const map = new Map<string, CollectionRow>();
  const metricTotals = new Map<string, number>();
  const metricCounts = new Map<string, number>();
  const sectionTotalCheckouts = libraries.reduce(
    (sum, lib) => sum + lib.matchingItems,
    0,
  );
  const sectionTotalItems = libraries.reduce(
    (sum, lib) => sum + lib.totalItems,
    0,
  );

  for (const lib of libraries) {
    for (const collection of lib.collections ?? []) {
      const collectionNumerator = getCollectionNumerator(collection, chartType);
      const collectionDenominator = getCollectionDenominator(
        collection,
        chartType,
      );
      const collectionMetricValue = getCollectionMetricValue(
        collection,
        chartType,
      );
      if (collectionMetricValue != null) {
        metricTotals.set(
          collection.collectionCode,
          (metricTotals.get(collection.collectionCode) ?? 0) +
            collectionMetricValue,
        );
        metricCounts.set(
          collection.collectionCode,
          (metricCounts.get(collection.collectionCode) ?? 0) + 1,
        );
      }

      const metricCount = metricCounts.get(collection.collectionCode) ?? 0;
      const averagedMetricValue =
        metricCount > 0
          ? (metricTotals.get(collection.collectionCode) ?? 0) / metricCount
          : null;

      const existing = map.get(collection.collectionCode);
      if (existing) {
        const previousDenominator = existing.totalItems;
        existing.matchingItems += collectionNumerator;
        existing.totalItems += collectionDenominator;
        existing.metricValue = averagedMetricValue;

        const currentThresholdRows = [
          {
            thresholdValue: existing.thresholdValue,
            totalItems: previousDenominator,
          },
          {
            thresholdValue: collection.thresholdValue,
            totalItems: collectionDenominator,
          },
        ];

        existing.thresholdValue = weightedThreshold(currentThresholdRows);
        existing.percentage = isRelativeUseChart(chartType)
          ? calcRelativeUseMetric(
              existing.matchingItems,
              existing.totalItems,
              sectionTotalCheckouts,
              sectionTotalItems,
            )
          : toMetricValue(
              existing.matchingItems,
              existing.totalItems,
              chartType,
            );
      } else {
        map.set(collection.collectionCode, {
          collectionCode: collection.collectionCode,
          matchingItems: collectionNumerator,
          totalItems: collectionDenominator,
          percentage: isRelativeUseChart(chartType)
            ? calcRelativeUseMetric(
                collectionNumerator,
                collectionDenominator,
                sectionTotalCheckouts,
                sectionTotalItems,
              )
            : toMetricValue(
                collectionNumerator,
                collectionDenominator,
                chartType,
              ),
          thresholdValue:
            collection.thresholdValue == null
              ? null
              : collection.thresholdValue,
          metricValue: averagedMetricValue,
        });
      }
    }
  }

  return Array.from(map.values());
};

const AnalysisTargetsGrubbyNewChart: React.FC<
  AnalysisTargetsGrubbyNewChartProps
> = ({
  data,
  loading,
  error,
  title,
  subtitle,
  expandedOverride,
  onRefresh,
  onExport,
  onSaveCrop,
  isSavingCrop = false,
  isExporting = false,
  captureViewRef,
  onExportSnapshotChange,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const pointerCursorStyle = { cursor: "pointer" } as any;
  const { width: screenWidth } = useWindowDimensions();
  const useSideBySide = screenWidth >= 600;
  const chartType = data?.chartType;
  const turnoverMode =
    isLifetimeTurnoverChart(chartType) ||
    isAnnualTurnoverChart(chartType) ||
    isRelativeUseChart(chartType);
  const higherIsBetter =
    turnoverMode ||
    isPercentOnLoanChart(chartType) ||
    isShelfFillChart(chartType);

  type SortField = "value" | "target" | "name";
  type SortState = { field: SortField; dir: "asc" | "desc" };
  const [isExpanded, setIsExpanded] = useState(true);
  const [libSort, setLibSort] = useState<SortState>({
    field: "value",
    dir: "desc",
  });
  const [colSort, setColSort] = useState<SortState>({
    field: "value",
    dir: "desc",
  });
  const [selectedLibraryCodes, setSelectedLibraryCodes] = useState<string[]>(
    [],
  );
  const [selectedCollectionCodes, setSelectedCollectionCodes] = useState<
    string[]
  >([]);
  const [barMenu, setBarMenu] = useState<{
    x: number;
    y: number;
    label: string;
    hasSelection: boolean;
    libraries: string[];
    collections: string[];
  } | null>(null);
  const closeBarMenu = useCallback(() => setBarMenu(null), []);

  const [focusedLibraryRow, setFocusedLibraryRow] = useState<string | null>(
    null,
  );
  const [focusedCollectionRow, setFocusedCollectionRow] = useState<
    string | null
  >(null);

  useEffect(() => {
    if (expandedOverride !== undefined) {
      setIsExpanded(expandedOverride);
    }
  }, [expandedOverride]);

  useEffect(() => {
    setSelectedLibraryCodes([]);
    setSelectedCollectionCodes([]);
    closeBarMenu();
  }, [data, closeBarMenu]);

  useEffect(() => {
    if (loading || error || isSavingCrop || !isExpanded) closeBarMenu();
  }, [loading, error, isSavingCrop, isExpanded, closeBarMenu]);

  const normalizedLibraries = useMemo(
    () => toLibraryRows(data?.byLibrary ?? [], chartType),
    [data?.byLibrary, chartType],
  );

  const overall = useMemo(() => {
    const matchingItems = normalizedLibraries.reduce(
      (sum, lib) => sum + lib.matchingItems,
      0,
    );
    const totalItems = normalizedLibraries.reduce(
      (sum, lib) => sum + lib.totalItems,
      0,
    );

    const thresholdValue = weightedThreshold(normalizedLibraries);

    const percentage = isRelativeUseChart(chartType)
      ? calcRelativeUseMetric(
          matchingItems,
          totalItems,
          matchingItems,
          totalItems,
        )
      : toMetricValue(matchingItems, totalItems, chartType);

    return {
      matchingItems,
      totalItems,
      percentage,
      thresholdValue,
      metricValue: normalizedLibraries.reduce<number | null>(
        (minValue, lib) => minMetricValue(minValue, lib.metricValue),
        null,
      ),
    };
  }, [normalizedLibraries, chartType]);

  const hasSelection =
    selectedLibraryCodes.length > 0 || selectedCollectionCodes.length > 0;

  const toggleExpanded = () => setIsExpanded((prev) => !prev);

  const toggleLibrarySelection = (libraryCode: string) => {
    setSelectedLibraryCodes((prev) =>
      prev.includes(libraryCode)
        ? prev.filter((code) => code !== libraryCode)
        : [...prev, libraryCode],
    );
  };

  const toggleCollectionSelection = (collectionCode: string) => {
    setSelectedCollectionCodes((prev) =>
      prev.includes(collectionCode)
        ? prev.filter((code) => code !== collectionCode)
        : [...prev, collectionCode],
    );
  };

  const clearSelections = () => {
    setSelectedLibraryCodes([]);
    setSelectedCollectionCodes([]);
  };

  const openBarMenu = (
    event: React.MouseEvent<HTMLElement>,
    dimension: "library" | "collection",
    code: string,
  ) => {
    if (chartType !== "grubby" || !onSaveCrop || !data || loading || error || isSavingCrop) return;
    event.preventDefault();
    const selection = getBarCropSelection(
      dimension,
      code,
      selectedLibraryCodes,
      selectedCollectionCodes,
    );
    setBarMenu({
      x: event.clientX,
      y: event.clientY,
      label: code,
      hasSelection,
      ...selection,
    });
  };

  const libsForLibraryColumn = useMemo(() => {
    if (selectedCollectionCodes.length === 0) return normalizedLibraries;

    const activeLibraries = normalizedLibraries
      .map((lib) => {
        const collections = lib.collections.filter((col) =>
          selectedCollectionCodes.includes(col.collectionCode),
        );
        if (collections.length === 0) return null;

        const matchingItems = collections.reduce(
          (sum, col) => sum + getCollectionNumerator(col, chartType),
          0,
        );
        const totalItems = collections.reduce(
          (sum, col) => sum + getCollectionDenominator(col, chartType),
          0,
        );
        const thresholdRows = collections.map((col) => ({
          thresholdValue: col.thresholdValue,
          totalItems: getCollectionDenominator(col, chartType),
        }));
        const metricValue = averageNullable(
          collections.map((col) => getCollectionMetricValue(col, chartType)),
        );

        return {
          ...lib,
          matchingItems,
          totalItems,
          thresholdValue: weightedThreshold(thresholdRows),
          metricValue,
          collections,
        };
      })
      .filter((lib): lib is LibraryRow => lib !== null);

    const sectionTotalCheckouts = activeLibraries.reduce(
      (sum, lib) => sum + lib.matchingItems,
      0,
    );
    const sectionTotalItems = activeLibraries.reduce(
      (sum, lib) => sum + lib.totalItems,
      0,
    );

    return activeLibraries.map((lib) => ({
      ...lib,
      percentage: isRelativeUseChart(chartType)
        ? calcRelativeUseMetric(
            lib.matchingItems,
            lib.totalItems,
            sectionTotalCheckouts,
            sectionTotalItems,
          )
        : toMetricValue(lib.matchingItems, lib.totalItems, chartType),
    }));
  }, [normalizedLibraries, selectedCollectionCodes, chartType]);

  const libsForCollectionsColumn = useMemo(() => {
    if (selectedLibraryCodes.length === 0) return normalizedLibraries;

    return normalizedLibraries.filter((lib) =>
      selectedLibraryCodes.includes(lib.libraryCode),
    );
  }, [normalizedLibraries, selectedLibraryCodes]);

  const collectionsForColumn = useMemo(
    () => aggregateCollections(libsForCollectionsColumn, chartType),
    [libsForCollectionsColumn, chartType],
  );

  const sortedLibraries = useMemo(() => {
    const copy = [...libsForLibraryColumn];
    const dirMult = libSort.dir === "asc" ? 1 : -1;
    copy.sort((a, b) => {
      if (libSort.field === "name")
        return (
          -dirMult *
          a.libraryCode.localeCompare(b.libraryCode, undefined, {
            sensitivity: "base",
          })
        );
      if (libSort.field === "target") {
        if (a.thresholdValue == null && b.thresholdValue == null) return 0;
        if (a.thresholdValue == null) return 1;
        if (b.thresholdValue == null) return -1;
        return dirMult * (a.thresholdValue - b.thresholdValue);
      }
      return dirMult * (a.percentage - b.percentage);
    });
    return copy;
  }, [libsForLibraryColumn, libSort]);

  const sortedCollections = useMemo(() => {
    const copy = [...collectionsForColumn];
    const dirMult = colSort.dir === "asc" ? 1 : -1;
    copy.sort((a, b) => {
      if (colSort.field === "name")
        return (
          -dirMult *
          a.collectionCode.localeCompare(b.collectionCode, undefined, {
            sensitivity: "base",
          })
        );
      if (colSort.field === "target") {
        if (a.thresholdValue == null && b.thresholdValue == null) return 0;
        if (a.thresholdValue == null) return 1;
        if (b.thresholdValue == null) return -1;
        return dirMult * (a.thresholdValue - b.thresholdValue);
      }
      return dirMult * (a.percentage - b.percentage);
    });
    return copy;
  }, [collectionsForColumn, colSort]);

  const activeHeaderLibraries = useMemo(
    () =>
      selectedLibraryCodes.length > 0
        ? libsForLibraryColumn.filter((lib) =>
            selectedLibraryCodes.includes(lib.libraryCode),
          )
        : libsForLibraryColumn,
    [libsForLibraryColumn, selectedLibraryCodes],
  );

  const headerOverall = useMemo(() => {
    const matchingItems = activeHeaderLibraries.reduce(
      (sum, lib) => sum + lib.matchingItems,
      0,
    );
    const totalItems = activeHeaderLibraries.reduce(
      (sum, lib) => sum + lib.totalItems,
      0,
    );

    const percentage = isRelativeUseChart(chartType)
      ? calcRelativeUseMetric(
          matchingItems,
          totalItems,
          matchingItems,
          totalItems,
        )
      : toMetricValue(matchingItems, totalItems, chartType);

    return {
      matchingItems,
      totalItems,
      percentage,
    };
  }, [activeHeaderLibraries, chartType]);

  const headerAverages = useMemo(() => {
    const targetAverage = averageNullable(
      activeHeaderLibraries.map((lib) => lib.thresholdValue),
    );

    const metricAverage = averageNullable(
      activeHeaderLibraries.map((lib) => lib.metricValue),
    );

    return {
      targetAverage,
      metricAverage,
    };
  }, [activeHeaderLibraries]);

  const headerTargetValue = headerAverages.targetAverage;

  const exportSnapshot = useMemo<TargetsChartExportSnapshot | null>(() => {
    if (!data) return null;

    const librariesForPairRows =
      selectedLibraryCodes.length > 0
        ? sortedLibraries.filter((lib) =>
            selectedLibraryCodes.includes(lib.libraryCode),
          )
        : sortedLibraries;

    return {
      chartType,
      title,
      subtitle,
      higherIsBetter,
      selectedLibraryCodes,
      selectedCollectionCodes,
      overall: {
        matchingItems: overall.matchingItems,
        totalItems: overall.totalItems,
        percentage: overall.percentage,
        thresholdValue: overall.thresholdValue,
        metricValue: overall.metricValue,
      },
      header: {
        targetAverage: headerAverages.targetAverage,
        metricAverage: headerAverages.metricAverage,
      },
      libraries: sortedLibraries.map((lib) => ({
        code: lib.libraryCode,
        matchingItems: lib.matchingItems,
        totalItems: lib.totalItems,
        percentage: lib.percentage,
        thresholdValue: lib.thresholdValue,
        metricValue: lib.metricValue,
      })),
      collections: sortedCollections.map((collection) => ({
        code: collection.collectionCode,
        matchingItems: collection.matchingItems,
        totalItems: collection.totalItems,
        percentage: collection.percentage,
        thresholdValue: collection.thresholdValue,
        metricValue: collection.metricValue,
      })),
      pairRows: librariesForPairRows.flatMap((lib) =>
        lib.collections.map((collection) => {
          const matchingItems = getCollectionNumerator(collection, chartType);
          const totalItems = getCollectionDenominator(collection, chartType);

          return {
            libraryCode: lib.libraryCode,
            collectionCode: collection.collectionCode,
            matchingItems,
            totalItems,
            percentage: toMetricValue(matchingItems, totalItems, chartType),
            thresholdValue: collection.thresholdValue ?? null,
            metricValue: getCollectionMetricValue(collection, chartType),
          };
        }),
      ),
    };
  }, [
    data,
    chartType,
    title,
    subtitle,
    higherIsBetter,
    selectedLibraryCodes,
    selectedCollectionCodes,
    overall,
    headerAverages,
    sortedLibraries,
    sortedCollections,
    selectedLibraryCodes,
  ]);

  useEffect(() => {
    onExportSnapshotChange?.(exportSnapshot);
  }, [onExportSnapshotChange, exportSnapshot]);

  const globalTurnoverScaleMax = useMemo(() => {
    if (!isTurnoverChart(chartType)) return 1;

    const candidates: number[] = [headerOverall.percentage];

    if (headerTargetValue != null) {
      candidates.push(headerTargetValue);
    }

    for (const lib of libsForLibraryColumn) {
      candidates.push(lib.percentage);
      if (lib.thresholdValue != null) {
        candidates.push(lib.thresholdValue);
      }
    }

    for (const collection of collectionsForColumn) {
      candidates.push(collection.percentage);
      if (collection.thresholdValue != null) {
        candidates.push(collection.thresholdValue);
      }
    }

    return Math.max(1, ...candidates);
  }, [
    chartType,
    headerOverall.percentage,
    headerTargetValue,
    libsForLibraryColumn,
    collectionsForColumn,
  ]);

  const renderBarRow = (
    label: string,
    metricValue: number,
    matchingItems: number,
    totalItems: number,
    thresholdValue: number | null,
    rowMetricValue: number | null,
    highlighted?: boolean,
    dimmed?: boolean,
    isOverall?: boolean,
  ) => {
    const color = getBarColor(metricValue, thresholdValue, higherIsBetter);
    const turnoverScaleMax = isTurnoverChart(chartType)
      ? globalTurnoverScaleMax
      : 1;
    const width = clampPercent(
      toBarPercent(metricValue, chartType, turnoverScaleMax),
    );
    const thresholdOffset =
      thresholdValue == null
        ? null
        : `${clampPercent(toBarPercent(thresholdValue, chartType, turnoverScaleMax))}%`;

    return (
      <View
        key={label}
        style={[
          themedStyles.barRow,
          isOverall && themedStyles.barRowOverall,
          highlighted && themedStyles.barRowHighlighted,
          dimmed && themedStyles.barRowDimmed,
        ]}
      >
        <View style={themedStyles.barRowTop}>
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
                  width: `${width}%` as any,
                  backgroundColor: color,
                },
              ]}
            />
            {thresholdOffset && (
              <View
                style={[
                  themedStyles.barThresholdOverlay,
                  { pointerEvents: "none" },
                ]}
              >
                <View
                  style={[
                    themedStyles.barThresholdLineOutline,
                    { left: thresholdOffset as any },
                  ]}
                />
                <View
                  style={[
                    themedStyles.barThresholdLine,
                    { left: thresholdOffset as any },
                  ]}
                />
              </View>
            )}
          </View>
          <Text style={[themedStyles.percentageText, { color }]}>
            {isLifetimeTurnoverChart(chartType)
              ? `${metricValue.toFixed(2)}x`
              : isAnnualTurnoverChart(chartType)
                ? `${metricValue.toFixed(2)}`
                : isRelativeUseChart(chartType)
                  ? `${metricValue.toFixed(2)}`
                  : `${metricValue.toFixed(2)}%`}
          </Text>
          <Ionicons
            name={
              thresholdValue == null
                ? "help-circle-outline"
                : (
                      higherIsBetter
                        ? metricValue >= thresholdValue
                        : metricValue <= thresholdValue
                    )
                  ? "thumbs-up"
                  : "thumbs-down"
            }
            size={14}
            color={color}
          />
        </View>
        <View style={themedStyles.barDetailsRow}>
          <Text style={themedStyles.countTextInline}>
            {isLifetimeTurnoverChart(chartType)
              ? `${matchingItems.toLocaleString()} checkouts / ${totalItems.toLocaleString()} items`
              : isAnnualTurnoverChart(chartType)
                ? `${matchingItems.toLocaleString()} checkouts / ${totalItems.toLocaleString()} days`
                : isShelfFillChart(chartType)
                  ? `${matchingItems.toFixed(1)}m filled / ${totalItems.toFixed(1)}m capacity`
                  : `${matchingItems.toLocaleString()} / ${totalItems.toLocaleString()}`}{" "}
            | {formatThreshold(thresholdValue, higherIsBetter, chartType)}
            {isMatchingChart(chartType) &&
              ` | ${formatMetricValueText(rowMetricValue, chartType) ?? "Metric: -"}`}
          </Text>
        </View>
      </View>
    );
  };

  const renderLibrariesColumn = () => {
    const collectionFilterActive = selectedCollectionCodes.length > 0;
    const libraryFilterActive = selectedLibraryCodes.length > 0;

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
                ? ` (${sortedLibraries.length} matched)`
                : ""}
          </Text>
          <View style={themedStyles.sortControls}>
            <Button
              label={
                libSort.field === "value"
                  ? "Value"
                  : libSort.field === "target"
                    ? "Target"
                    : "Name"
              }
              variant="neutral"
              size="sm"
              onPress={() =>
                setLibSort((prev) => ({
                  ...prev,
                  field:
                    prev.field === "value"
                      ? "target"
                      : prev.field === "target"
                        ? "name"
                        : "value",
                }))
              }
              accessibilityLabel={`Library sort field: ${libSort.field}`}
            />
            <IconButton
              icon={libSort.dir === "desc" ? "arrow-down" : "arrow-up"}
              variant="neutral"
              size="sm"
              onPress={() =>
                setLibSort((prev) => ({
                  ...prev,
                  dir: prev.dir === "desc" ? "asc" : "desc",
                }))
              }
              accessibilityLabel={`Sort libraries ${libSort.dir === "desc" ? "low to high" : "high to low"}`}
            />
          </View>
        </View>
        <View style={themedStyles.columnInternalDivider} />

        {sortedLibraries.map((lib) => {
          const isExplicitlySelected = selectedLibraryCodes.includes(
            lib.libraryCode,
          );
          const isHighlighted =
            isExplicitlySelected ||
            (collectionFilterActive && !libraryFilterActive);
          const isDimmed = libraryFilterActive && !isExplicitlySelected;

          return (
            <ContextPressable
              key={lib.libraryCode}
              onPress={() => toggleLibrarySelection(lib.libraryCode)}
              onContextMenu={(event) => openBarMenu(event, "library", lib.libraryCode)}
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
                lib.percentage,
                lib.matchingItems,
                lib.totalItems,
                lib.thresholdValue,
                lib.metricValue,
                isHighlighted,
                isDimmed,
              )}
            </ContextPressable>
          );
        })}
      </View>
    );
  };

  const renderCollectionsColumn = () => {
    const libraryFilterActive = selectedLibraryCodes.length > 0;
    const collectionFilterActive = selectedCollectionCodes.length > 0;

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
                ? ` (${sortedCollections.length} matched)`
                : ""}
          </Text>
          <View style={themedStyles.sortControls}>
            <Button
              label={
                colSort.field === "value"
                  ? "Value"
                  : colSort.field === "target"
                    ? "Target"
                    : "Name"
              }
              variant="neutral"
              size="sm"
              onPress={() =>
                setColSort((prev) => ({
                  ...prev,
                  field:
                    prev.field === "value"
                      ? "target"
                      : prev.field === "target"
                        ? "name"
                        : "value",
                }))
              }
              accessibilityLabel={`Collection sort field: ${colSort.field}`}
            />
            <IconButton
              icon={colSort.dir === "desc" ? "arrow-down" : "arrow-up"}
              variant="neutral"
              size="sm"
              onPress={() =>
                setColSort((prev) => ({
                  ...prev,
                  dir: prev.dir === "desc" ? "asc" : "desc",
                }))
              }
              accessibilityLabel={`Sort collections ${colSort.dir === "desc" ? "low to high" : "high to low"}`}
            />
          </View>
        </View>
        <View style={themedStyles.columnInternalDivider} />

        {sortedCollections.map((collection) => {
          const isExplicitlySelected = selectedCollectionCodes.includes(
            collection.collectionCode,
          );
          const isHighlighted =
            isExplicitlySelected ||
            (libraryFilterActive && !collectionFilterActive);
          const isDimmed = collectionFilterActive && !isExplicitlySelected;

          return (
            <ContextPressable
              key={collection.collectionCode}
              onPress={() =>
                toggleCollectionSelection(collection.collectionCode)
              }
              onContextMenu={(event) => openBarMenu(event, "collection", collection.collectionCode)}
              onFocus={() => setFocusedCollectionRow(collection.collectionCode)}
              onBlur={() => setFocusedCollectionRow(null)}
              style={({ pressed }) => [
                pointerCursorStyle,
                themedStyles.rowPressable,
                focusedCollectionRow === collection.collectionCode &&
                  themedStyles.rowPressableHovered,
                pressed && themedStyles.rowPressablePressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`${isExplicitlySelected ? "Deselect" : "Select"} collection ${collection.collectionCode}`}
            >
              {renderBarRow(
                collection.collectionCode,
                collection.percentage,
                collection.matchingItems,
                collection.totalItems,
                collection.thresholdValue,
                collection.metricValue,
                isHighlighted,
                isDimmed,
              )}
            </ContextPressable>
          );
        })}
      </View>
    );
  };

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

    if (!data || normalizedLibraries.length === 0) {
      return (
        <View style={themedStyles.centeredState}>
          <Text style={themedStyles.stateText}>No data available</Text>
        </View>
      );
    }

    return (
      <>
        <View style={themedStyles.divider} />
        <View
          style={[
            themedStyles.columnsContainer,
            useSideBySide && themedStyles.columnsContainerRow,
          ]}
        >
          {renderLibrariesColumn()}
          {sortedCollections.length > 0 && (
            <>
              {useSideBySide && <View style={themedStyles.columnDivider} />}
              {renderCollectionsColumn()}
            </>
          )}
        </View>
      </>
    );
  };

  const headerColor = getBarColor(
    headerOverall.percentage,
    headerTargetValue,
    higherIsBetter,
  );
  const overallTurnoverScaleMax = isTurnoverChart(chartType)
    ? globalTurnoverScaleMax
    : 1;
  const overallThresholdOffset =
    headerTargetValue == null
      ? null
      : (() => {
          return `${clampPercent(toBarPercent(headerTargetValue, chartType, overallTurnoverScaleMax))}%`;
        })();

  const headerPreviewContent = (
    <View>
      <View style={themedStyles.targetBarRow}>
        <View style={{ flex: 1 }}>
          <View style={themedStyles.targetBarTrack}>
            <View
              style={[
                themedStyles.targetBarFill,
                {
                  width:
                    `${Math.max(0, Math.min(100, toBarPercent(headerOverall.percentage, chartType, overallTurnoverScaleMax)))}%` as any,
                  backgroundColor: headerColor,
                },
              ]}
            />
            {overallThresholdOffset && (
              <View
                style={[
                  themedStyles.barThresholdOverlay,
                  { pointerEvents: "none" },
                ]}
              >
                <View
                  style={[
                    themedStyles.barThresholdLineOutline,
                    { left: overallThresholdOffset as any },
                  ]}
                />
                <View
                  style={[
                    themedStyles.barThresholdLine,
                    { left: overallThresholdOffset as any },
                  ]}
                />
              </View>
            )}
          </View>
        </View>
        <Text style={[themedStyles.targetBarValue, { color: headerColor }]}>
          {isLifetimeTurnoverChart(chartType)
            ? `${headerOverall.percentage.toFixed(2)}x`
            : isAnnualTurnoverChart(chartType)
              ? `${headerOverall.percentage.toFixed(2)}`
              : isRelativeUseChart(chartType)
                ? `${headerOverall.percentage.toFixed(2)}`
                : `${headerOverall.percentage.toFixed(2)}%`}
        </Text>
        <Ionicons
          name={
            headerTargetValue == null
              ? "help-circle-outline"
              : (
                    higherIsBetter
                      ? headerOverall.percentage >= headerTargetValue
                      : headerOverall.percentage <= headerTargetValue
                  )
                ? "thumbs-up"
                : "thumbs-down"
          }
          size={13}
          color={headerColor}
        />
      </View>

      <Text style={themedStyles.overallCountText}>
        {isLifetimeTurnoverChart(chartType)
          ? `${headerOverall.matchingItems.toLocaleString()} checkouts / ${headerOverall.totalItems.toLocaleString()} items`
          : isAnnualTurnoverChart(chartType)
            ? `${headerOverall.matchingItems.toLocaleString()} checkouts / ${headerOverall.totalItems.toLocaleString()} days`
            : isShelfFillChart(chartType)
              ? `${headerOverall.matchingItems.toFixed(1)}m filled / ${headerOverall.totalItems.toFixed(1)}m capacity`
              : `${headerOverall.matchingItems.toLocaleString()} / ${headerOverall.totalItems.toLocaleString()} items`}{" "}
        | {formatThreshold(headerTargetValue, higherIsBetter, chartType)}
        {isMatchingChart(chartType) &&
          ` | ${formatMetricValueText(headerAverages.metricAverage, chartType) ?? "Metric: -"}`}
      </Text>
    </View>
  );

  const headerActions = (
    <View style={themedStyles.headerActions}>
      {onRefresh && (
        <IconButton
          icon="refresh-outline"
          variant="neutral"
          size="sm"
          loading={loading}
          onPress={onRefresh}
          disabled={loading}
          accessibilityLabel="Refresh targets chart data"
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
          accessibilityLabel="Export targets chart"
        />
      )}

      {chartType === "grubby" && onSaveCrop && (
        <Button
          label="Save as Crop"
          icon="leaf-outline"
          variant="secondary"
          size="sm"
          onPress={() => onSaveCrop(selectedLibraryCodes, selectedCollectionCodes)}
          disabled={!hasSelection || !data || loading || !!error || isSavingCrop}
          accessibilityLabel="Save selected Grubby bars as crop"
        />
      )}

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
    </View>
  );

  return (
    <Panel
      collapsible
      title={title}
      summary={isExpanded ? undefined : subtitle}
      expanded={isExpanded}
      onExpandedChange={toggleExpanded}
      headerActions={headerActions}
      collapsedHeaderContent={headerPreviewContent}
      contentStyle={themedStyles.panelContent}
      style={themedStyles.panel}
    >
      <View ref={captureViewRef} style={themedStyles.container}>
        {isExpanded && (
          <>
            {headerPreviewContent}
            <View style={themedStyles.content}>{renderContent()}</View>
          </>
        )}
      </View>
      {barMenu && onSaveCrop && (
        <GrubbyBarContextMenu
          x={barMenu.x}
          y={barMenu.y}
          label={barMenu.label}
          hasSelection={barMenu.hasSelection}
          colours={colours}
          onClose={closeBarMenu}
          onSave={() => {
            closeBarMenu();
            onSaveCrop(barMenu.libraries, barMenu.collections);
          }}
        />
      )}
    </Panel>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    panel: {
      width: "100%",
      marginVertical: 8,
    },
    panelContent: {
      paddingTop: 0,
    },
    container: {
      backgroundColor: "transparent",
      padding: 0,
      marginVertical: 0,
      borderWidth: 0,
      borderColor: "transparent",
      borderRadius: 0,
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
      position: "relative",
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
    overallCountText: {
      fontSize: 11,
      color: colours.textSecondary || colours.text,
      marginLeft: 0,
      marginTop: 4,
      opacity: 0.8,
    },
    divider: {
      height: 1,
      backgroundColor: colours.border,
      marginVertical: 8,
    },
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
    columnInternalDivider: {
      height: 1,
      backgroundColor: colours.border,
      marginVertical: 8,
      opacity: 0.5,
    },
    barRow: {
      flexDirection: "column",
      marginBottom: 6,
      borderRadius: 3,
      paddingHorizontal: 4,
      paddingVertical: 2,
    },
    barRowTop: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    barDetailsRow: {
      marginTop: 3,
      marginLeft: 76,
    },
    barRowOverall: {
      marginBottom: 2,
    },
    barRowHighlighted: {
      backgroundColor: colours.background,
      borderLeftWidth: 3,
      borderLeftColor: colours.primary || colours.text,
    },
    barRowDimmed: {
      opacity: 0.35,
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
    barLabelHighlighted: {
      fontWeight: "700",
      color: colours.text,
    },
    barTrack: {
      position: "relative",
      flex: 1,
      minWidth: 120,
      height: 18,
      backgroundColor: colours.border,
      borderRadius: 3,
      overflow: "hidden",
    },
    barFill: {
      position: "relative",
      height: "100%",
      borderRadius: 3,
      zIndex: 1,
    },
    percentageText: {
      fontSize: 12,
      fontWeight: "600",
      width: 48,
      textAlign: "right",
    },
    countTextInline: {
      fontSize: 10,
      color: colours.textSecondary || colours.text,
      textAlign: "left",
      opacity: 0.8,
    },
    barThresholdOverlay: {
      ...StyleSheet.absoluteFillObject,
      zIndex: 5,
    },
    barThresholdLineOutline: {
      position: "absolute",
      top: 0,
      bottom: 0,
      width: 4,
      marginLeft: -2,
      backgroundColor: colours.panelBackground,
      opacity: 0.95,
      zIndex: 5,
    },
    barThresholdLine: {
      position: "absolute",
      top: 0,
      bottom: 0,
      width: 2,
      marginLeft: -1,
      backgroundColor: colours.primary,
      opacity: 0.95,
      zIndex: 6,
    },
    headerActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginLeft: 8,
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
    sortControls: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
  });

export default AnalysisTargetsGrubbyNewChart;
