import React, { useState, useEffect, useRef } from "react";
import { View, StyleSheet } from "react-native";
import ChartDisplayWrapper from "../components/Charts/ChartWrapper";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import { LibraryChartDataResponse } from "../api/analysis";
import { ChartSection } from "../types/types";
import { ChartData } from "../types/types";
import { createCollectionGroupLookup } from "../utils/collectionGroupings";
import { useCollectionGroups } from "../hooks/useCollectionGroups";
import { unpackBarcodes } from "../components/Charts/barcodeList";
import {
  ChartType,
  DEFAULT_TOP_TITLES_MONTHS,
  TopTitlesMonths,
} from "../components/Charts/ChartControlsShared";

// Static mapping of API chart type keys to display titles, in the order they appear in the selector
const CHART_TYPE_KEYS: { key: string; title: string }[] = [
  { key: "library", title: "Library" },
  { key: "collection", title: "Collection" },
  { key: "collection_groups", title: "Collection Groups" },
  { key: "status", title: "Status" },
  { key: "itemType", title: "Type" },
  { key: "age", title: "Age" },
  { key: "inactivity", title: "Inactivity" },
  { key: "charges", title: "Circulation" },
  { key: "bisac", title: "BISAC" },
  { key: "geography", title: "Geography" },
  { key: "dei", title: "DEI" },
  { key: "top_authors", title: "Top Authors" },
  { key: "top_titles", title: "Top Titles" },
  { key: "transaction_location_history", title: "Transaction History" },
];

const CHART_TYPE_KEY_TO_DATA_VISIBILITY: Record<string, string> = {
  library: "library",
  collection: "collection",
  collection_groups: "collectionGroups",
  status: "status",
  age: "age",
  inactivity: "inactivity",
  charges: "circulation",
  bisac: "bisac",
  geography: "geography",
  dei: "dei",
  top_authors: "topAuthors",
  top_titles: "topTitles",
  itemType: "type",
  transaction_location_history: "transactionHistory",
};

// Chart types fetched for a timeframe; their data is reloaded when the timeframe changes
// Table is the most intuitive starting view for most data types (especially
// Top Authors / Top Titles); users can switch to other chart types as needed.
const DEFAULT_CHART_TYPE: ChartType = "table";

const TIMEFRAME_CHART_KEYS =["top_titles", "top_authors"];

// Reverse map: section title → API key, for on-demand chart loading
const CHART_TITLE_TO_KEY: Record<string, string> = {
  Collection: "collection",
  Library: "library",
  Status: "status",
  Age: "age",
  Inactivity: "inactivity",
  Circulation: "charges",
  BISAC: "bisac",
  Geography: "geography",
  DEI: "dei",
  Type: "itemType",
  "Top Authors": "top_authors",
  "Top Titles": "top_titles",
  "Transaction History": "transaction_location_history",
  // Built from the collection data, so that is what has to be loaded
  "Collection Groups": "collection",
};

// Normalizes raw API items from both /chartdata (flat numbers) and /chartdata-detailed
// (nested status objects) response formats into the ChartData interface.
const normalizeChartItems = (
  rawItems: any[],
  periodMonths?: number | "all",
): ChartData[] => {
  const total = rawItems.reduce((sum, item) => sum + (item.count || 0), 0);
  return rawItems.map((item): ChartData => {
    // /chartdata-detailed returns onLoan/missing/available as objects; /chartdata returns numbers
    const isDetailedFormat =
      item.onLoan !== null && typeof item.onLoan === "object";
    const onLoan = isDetailedFormat
      ? (item.onLoan?.count ?? 0)
      : item.onLoan || 0;
    const missingBase = isDetailedFormat
      ? (item.missing?.count ?? 0)
      : item.missing || 0;
    const missingDetails = isDetailedFormat
      ? {
          count: item.missing?.count ?? 0,
          totalPrice: item.missing?.totalPrice || 0,
          totalCharges: item.missing?.totalCharges || 0,
          totalTurnover: item.missing?.totalTurnover || 0,
        }
      : item.missingDetails
        ? {
            count: item.missingDetails.count || 0,
            totalPrice: item.missingDetails.totalPrice || 0,
            totalCharges: item.missingDetails.totalCharges || 0,
            totalTurnover: item.missingDetails.totalTurnover || 0,
          }
        : undefined;
    const notAvailable = isDetailedFormat
      ? (item.notAvailable?.count ?? 0)
      : item.notAvailable || 0;
    const available = isDetailedFormat
      ? Math.max(
          0,
          item.available?.count ??
            item.count - onLoan - missingBase - notAvailable,
        )
      : Math.max(0, (item.available || item.count - onLoan) - notAvailable);

    // Top Titles and Top Authors checkout figures are for the selected timeframe
    return {
      category: item.category,
      author: item.author ?? null,
      count: item.count,
      onLoan,
      missing: missingBase,
      notAvailable,
      available,
      totalCharges: item.checkoutsInPeriod ?? item.totalCharges,
      totalPrice: item.totalPrice,
      totalTurnover: item.totalTurnover,
      standingOrderCopies:
        typeof item.standingOrderCopies === "number" &&
        Number.isFinite(item.standingOrderCopies)
          ? item.standingOrderCopies
          : undefined,
      averagePrice: item.count > 0 ? (item.totalPrice || 0) / item.count : 0,
      averageAnnualTurnover:
        item.count > 0 ? (item.totalTurnover || 0) / item.count : 0,
      earliestDate: item.earliestDate ? new Date(item.earliestDate) : undefined,
      latestDate: item.latestDate ? new Date(item.latestDate) : undefined,
      excludedItems: item.excluded ?? item.excludedItems,
      itemBarcodes: unpackBarcodes(item.barcodes),
      color: item.color,
      percentage:
        item.percentage != null
          ? item.percentage
          : total > 0
            ? (item.count / total) * 100
            : 0,
      onLoanDetails: isDetailedFormat
        ? {
            count: item.onLoan.count,
            totalPrice: item.onLoan.totalPrice || 0,
            totalCharges: item.onLoan.totalCharges || 0,
            totalTurnover: item.onLoan.totalTurnover || 0,
          }
        : item.onLoanDetails,
      notAvailableDetails: isDetailedFormat
        ? {
            count: item.notAvailable?.count ?? 0,
            totalPrice: item.notAvailable?.totalPrice || 0,
            totalCharges: item.notAvailable?.totalCharges || 0,
            totalTurnover: item.notAvailable?.totalTurnover || 0,
          }
        : item.notAvailableDetails,
      missingDetails,
      availableDetails: isDetailedFormat
        ? {
            count: item.available.count,
            totalPrice: item.available.totalPrice || 0,
            totalCharges: item.available.totalCharges || 0,
            totalTurnover: item.available.totalTurnover || 0,
          }
        : item.availableDetails,
      checkoutsHistoricByMonth:
        item.checkoutsByMonth ?? item.checkoutsHistoricByMonth,
      checkoutsInPeriod: item.checkoutsInPeriod,
      checkoutsHistoric: item.checkoutsHistoric,
      // The server's totalCharges is the legacy lifetime figure; it is kept here because
      // totalCharges above is replaced by the timeframe figure for Top Titles / Top Authors
      legacyTotalCharges: item.totalCharges,
      checkoutsPeriodMonths: periodMonths,
    };
  });
};

// Aggregates normalized collection items into collection group buckets
const buildCollectionGroups = (
  collectionItems: ChartData[],
  getCollectionGroup: (collection: string) => string,
): ChartData[] => {
  const groupedCollections = new Map<string, ChartData>();

  collectionItems.forEach((item) => {
    const groupName = getCollectionGroup(item.category);

    if (groupedCollections.has(groupName)) {
      const existing = groupedCollections.get(groupName)!;
      existing.count += item.count;
      existing.onLoan += item.onLoan;
      existing.available += item.available;
      existing.notAvailable += item.notAvailable;
      existing.missing += item.missing;
      existing.totalCharges =
        (existing.totalCharges || 0) + (item.totalCharges || 0);
      existing.totalPrice = (existing.totalPrice || 0) + (item.totalPrice || 0);
      existing.totalTurnover =
        (existing.totalTurnover || 0) + (item.totalTurnover || 0);

      if (!existing.availableDetails) {
        existing.availableDetails = {
          count: 0,
          totalPrice: 0,
          totalCharges: 0,
          totalTurnover: 0,
        };
      }
      existing.availableDetails.count += item.availableDetails?.count || 0;
      existing.availableDetails.totalPrice +=
        item.availableDetails?.totalPrice || 0;
      existing.availableDetails.totalCharges +=
        item.availableDetails?.totalCharges || 0;
      existing.availableDetails.totalTurnover +=
        item.availableDetails?.totalTurnover || 0;

      if (!existing.notAvailableDetails) {
        existing.notAvailableDetails = {
          count: 0,
          totalPrice: 0,
          totalCharges: 0,
          totalTurnover: 0,
        };
      }
      existing.notAvailableDetails.count +=
        item.notAvailableDetails?.count || 0;
      existing.notAvailableDetails.totalPrice +=
        item.notAvailableDetails?.totalPrice || 0;
      existing.notAvailableDetails.totalCharges +=
        item.notAvailableDetails?.totalCharges || 0;
      existing.notAvailableDetails.totalTurnover +=
        item.notAvailableDetails?.totalTurnover || 0;

      if (!existing.onLoanDetails) {
        existing.onLoanDetails = {
          count: 0,
          totalPrice: 0,
          totalCharges: 0,
          totalTurnover: 0,
        };
      }
      existing.onLoanDetails.count += item.onLoanDetails?.count || 0;
      existing.onLoanDetails.totalPrice += item.onLoanDetails?.totalPrice || 0;
      existing.onLoanDetails.totalCharges +=
        item.onLoanDetails?.totalCharges || 0;
      existing.onLoanDetails.totalTurnover +=
        item.onLoanDetails?.totalTurnover || 0;

      if (!existing.missingDetails) {
        existing.missingDetails = {
          count: 0,
          totalPrice: 0,
          totalCharges: 0,
          totalTurnover: 0,
        };
      }
      existing.missingDetails.count += item.missingDetails?.count || 0;
      existing.missingDetails.totalPrice +=
        item.missingDetails?.totalPrice || 0;
      existing.missingDetails.totalCharges +=
        item.missingDetails?.totalCharges || 0;
      existing.missingDetails.totalTurnover +=
        item.missingDetails?.totalTurnover || 0;

      // Merge monthly checkout arrays by month key
      if (
        item.checkoutsHistoricByMonth &&
        item.checkoutsHistoricByMonth.length > 0
      ) {
        if (!existing.checkoutsHistoricByMonth) {
          existing.checkoutsHistoricByMonth = item.checkoutsHistoricByMonth.map(
            (mc) => ({ ...mc }),
          );
        } else {
          item.checkoutsHistoricByMonth.forEach((mc) => {
            const existingMonth = existing.checkoutsHistoricByMonth!.find(
              (em) => em.month === mc.month,
            );
            if (existingMonth) {
              existingMonth.count += mc.count;
            } else {
              existing.checkoutsHistoricByMonth!.push({ ...mc });
            }
          });
        }
      }

      existing.averagePrice =
        existing.count > 0 ? (existing.totalPrice || 0) / existing.count : 0;
      existing.averageAnnualTurnover =
        existing.count > 0 ? (existing.totalTurnover || 0) / existing.count : 0;

      if (item.earliestDate) {
        const itemEarliestDate = new Date(item.earliestDate);
        if (
          !existing.earliestDate ||
          itemEarliestDate < existing.earliestDate
        ) {
          existing.earliestDate = itemEarliestDate;
        }
      }
      if (item.latestDate) {
        const itemLatestDate = new Date(item.latestDate);
        if (!existing.latestDate || itemLatestDate > existing.latestDate) {
          existing.latestDate = itemLatestDate;
        }
      }
    } else {
      groupedCollections.set(groupName, {
        category: groupName,
        count: item.count,
        onLoan: item.onLoan,
        available: item.available,
        notAvailable: item.notAvailable,
        missing: item.missing,
        totalCharges: item.totalCharges,
        totalPrice: item.totalPrice,
        totalTurnover: item.totalTurnover,
        averagePrice: item.count > 0 ? (item.totalPrice || 0) / item.count : 0,
        averageAnnualTurnover:
          item.count > 0 ? (item.totalTurnover || 0) / item.count : 0,
        earliestDate: item.earliestDate
          ? new Date(item.earliestDate)
          : undefined,
        latestDate: item.latestDate ? new Date(item.latestDate) : undefined,
        excludedItems: item.excludedItems,
        color: item.color,
        percentage: item.percentage,
        availableDetails: item.availableDetails
          ? { ...item.availableDetails }
          : undefined,
        notAvailableDetails: item.notAvailableDetails
          ? { ...item.notAvailableDetails }
          : undefined,
        onLoanDetails: item.onLoanDetails
          ? { ...item.onLoanDetails }
          : undefined,
        missingDetails: item.missingDetails
          ? { ...item.missingDetails }
          : undefined,
        checkoutsHistoricByMonth: item.checkoutsHistoricByMonth
          ? item.checkoutsHistoricByMonth.map((mc) => ({ ...mc }))
          : undefined,
      });
    }
  });

  const totalCount = Array.from(groupedCollections.values()).reduce(
    (sum, item) => sum + item.count,
    0,
  );
  groupedCollections.forEach((item) => {
    item.percentage = totalCount > 0 ? (item.count / totalCount) * 100 : 0;
  });

  return Array.from(groupedCollections.values());
};

// Updated props interface with proper type
interface AnalyzeChartContainerProps {
  chartData: LibraryChartDataResponse | null;
  loading?: boolean;
  error?: string | null;
  initiallyExpanded?: boolean;
  title?: string;
  onChartTypeRequest?: (
    apiChartKey: string,
    options?: { months: TopTitlesMonths },
  ) => void;
  loadingChartType?: string | null;
}

/**
 * Container component that manages chart state and data transformation
 * for AnalyzeScreen, delegating chart rendering to ChartDisplayWrapper
 */
const AnalyzeChartContainer: React.FC<AnalyzeChartContainerProps> = ({
  chartData,
  loading = false,
  error = null,
  initiallyExpanded = false,
  title = "Chart Data",
  onChartTypeRequest,
  loadingChartType = null,
}) => {
  // Chart control state
  const [activeSectionIndex, setActiveSectionIndex] = useState(0);
  const [topTitlesMonths, setTopTitlesMonths] = useState<TopTitlesMonths>(
    DEFAULT_TOP_TITLES_MONTHS,
  );
  const [chartType, setChartType] = useState<ChartType>(DEFAULT_CHART_TYPE);
  const [displayMode, setDisplayMode] = useState<
    | "items"
    | "checkouts"
    | "price"
    | "onLoanPercent"
    | "pricePerCheckout"
    | "relativeUse"
  >("items");
  const [valueType, setValueType] = useState<"total" | "average">("total");
  const [scatterXAxisMode, setScatterXAxisMode] = useState<
    "checkouts" | "items" | "price" | "onLoanPercent" | "pricePerCheckout"
  >("checkouts");
  const [scatterYAxisMode, setScatterYAxisMode] = useState<
    "checkouts" | "items" | "price" | "onLoanPercent" | "pricePerCheckout"
  >("items");
  const [scatterXValueType, setScatterXValueType] = useState<
    "total" | "average"
  >("total");
  const [scatterYValueType, setScatterYValueType] = useState<
    "total" | "average"
  >("total");
  const [scatterSizeMode, setScatterSizeMode] = useState<
    "onLoanPercent" | "items" | "checkouts" | "price" | "pricePerCheckout"
  >("onLoanPercent");
  const [scatterSizeValueType, setScatterSizeValueType] = useState<
    "total" | "average"
  >("total");
  const [showAvailableItems, setShowAvailableItems] = useState(true);
  const [showOnLoanItems, setShowOnLoanItems] = useState(true);
  const [showNotAvailableItems, setShowNotAvailableItems] = useState(true);
  const [showMissingItems, setShowMissingItems] = useState(true);

  // Chart types incompatible with onLoanPercent and pricePerCheckout display modes
  const INCOMPATIBLE_CHART_TYPES: ChartType[] = [
    "stacked",
    "activity",
    "scatter",
    "activityCheckouts",
    "checkoutOverTime",
  ];

  // When switching to an incompatible display mode while on an incompatible chart type,
  // fall back to the default (table) chart automatically
  const handleDisplayModeChange = (
    mode:
      | "items"
      | "checkouts"
      | "price"
      | "onLoanPercent"
      | "pricePerCheckout"
      | "relativeUse",
  ) => {
    if (
      (mode === "onLoanPercent" ||
        mode === "pricePerCheckout" ||
        mode === "relativeUse") &&
      INCOMPATIBLE_CHART_TYPES.includes(chartType)
    ) {
      setChartType(DEFAULT_CHART_TYPE);
    }
    setDisplayMode(mode);
  };

  // Use theme context instead of useColorScheme
  const {
    colours,
    analyzeDataVisibility,
    analyzeDisplayVisibility,
    analyzeChartVisibility,
  } = useTheme();
  const themedStyles = styles(colours);
  const collectionGroups = useCollectionGroups();
  const isInitialLoadPending = !chartData && !error;

  const visibleChartTypeKeys = CHART_TYPE_KEYS.filter(({ key }) => {
    if (key === "transaction_location_history") {
      return false;
    }

    const visibilityKey = CHART_TYPE_KEY_TO_DATA_VISIBILITY[key];
    if (!visibilityKey) return true;
    return analyzeDataVisibility[
      visibilityKey as keyof typeof analyzeDataVisibility
    ];
  });

  const loadedDataTypes = CHART_TYPE_KEYS.filter(({ key, title }) => {
    if (!title) return false;

    if (key === "collection_groups") {
      const collectionData = chartData?.charts?.collection as any;
      return !!collectionData && !!collectionData.itemsByCategory?.length;
    }

    return !!chartData?.charts?.[key];
  }).map(({ title }) => title);

  useEffect(() => {
    if (activeSectionIndex < visibleChartTypeKeys.length) return;
    setActiveSectionIndex(visibleChartTypeKeys.length > 0 ? 0 : 0);
  }, [activeSectionIndex, visibleChartTypeKeys.length]);

  // When chartData resets after a filter change (only contains "collection"),
  // re-request the active section's chart type if its data is now missing.
  const activeSectionIndexRef = useRef(activeSectionIndex);
  activeSectionIndexRef.current = activeSectionIndex;

  // Timeframe-specific data (Top Titles, Top Authors) is loaded for a specific timeframe. The response
  // echoes the timeframe it was built for, so a mismatch means that chart needs refetching.
  const staleTimeframeKey = TIMEFRAME_CHART_KEYS.find((key) => {
    const chart = chartData?.charts?.[key] as
      | { months?: number | "all" }
      | undefined;
    return !!chart && String(chart.months) !== String(topTitlesMonths);
  });

  useEffect(() => {
    if (!chartData || !onChartTypeRequest || loadingChartType) return;
    const visibleKeys = visibleChartTypeKeys;
    const entry = visibleKeys[activeSectionIndexRef.current];
    if (!entry) return;
    const apiKey = CHART_TITLE_TO_KEY[entry.title];
    if (apiKey && !chartData.charts?.[apiKey]) {
      onChartTypeRequest(apiKey, { months: topTitlesMonths });
    }
  }, [chartData, visibleChartTypeKeys, onChartTypeRequest, loadingChartType]);

  useEffect(() => {
    if (!staleTimeframeKey || !onChartTypeRequest || loadingChartType) return;
    onChartTypeRequest(staleTimeframeKey, { months: topTitlesMonths });
  }, [staleTimeframeKey, topTitlesMonths, onChartTypeRequest, loadingChartType]);

  // Trigger a lazy load for chart types not yet fetched when the user selects them
  const handleSectionChange = (index: number) => {
    setActiveSectionIndex(index);
    const visibleKeys = visibleChartTypeKeys;
    const entry = visibleKeys[index];
    if (!entry) return;
    const apiKey = CHART_TITLE_TO_KEY[entry.title];
    if (
      apiKey &&
      !chartData?.charts?.[apiKey] &&
      !loadingChartType &&
      onChartTypeRequest
    ) {
      onChartTypeRequest(apiKey, { months: topTitlesMonths });
    }
  };

  // Build chart sections from the static type list so the dropdown always shows all options.
  // Unloaded chart types appear as empty placeholder sections until their data arrives.
  const getAllChartSections = (): ChartSection[] => {
    const visibleKeys = visibleChartTypeKeys;

    return visibleKeys.map(({ key, title }) => {
      if (key === "collection_groups") {
        const collectionItems = normalizeChartItems(
          (chartData?.charts?.collection as any)?.itemsByCategory ?? [],
        );
        return {
          title,
          itemsByCategory: buildCollectionGroups(
            collectionItems,
            createCollectionGroupLookup(collectionGroups),
          ),
        };
      }
      const chartTypeData = chartData?.charts?.[key] as any;
      return {
        title,
        itemsByCategory: chartTypeData?.itemsByCategory
          ? normalizeChartItems(
              chartTypeData.itemsByCategory,
              TIMEFRAME_CHART_KEYS.includes(key as any)
                ? chartTypeData.months
                : undefined,
            )
          : [],
      };
    });
  };

  return (
    <View style={themedStyles.container}>
      <ChartDisplayWrapper
        chartSections={getAllChartSections()}
        loading={loading || loadingChartType !== null || isInitialLoadPending}
        error={error}
        initiallyExpanded={true}
        title={null}
        loadedDataTypes={loadedDataTypes}
        activeSectionIndex={activeSectionIndex}
        chartType={chartType}
        displayMode={displayMode}
        valueType={valueType}
        scatterXAxisMode={scatterXAxisMode}
        scatterYAxisMode={scatterYAxisMode}
        scatterXValueType={scatterXValueType}
        scatterYValueType={scatterYValueType}
        scatterSizeMode={scatterSizeMode}
        scatterSizeValueType={scatterSizeValueType}
        showAvailableItems={showAvailableItems}
        showOnLoanItems={showOnLoanItems}
        showNotAvailableItems={showNotAvailableItems}
        showMissingItems={showMissingItems}
        onSectionChange={handleSectionChange}
        topTitlesMonths={topTitlesMonths}
        onTopTitlesMonthsChange={setTopTitlesMonths}
        onChartTypeChange={setChartType}
        onDisplayModeChange={handleDisplayModeChange}
        onValueTypeChange={setValueType}
        onScatterXAxisModeChange={setScatterXAxisMode}
        onScatterYAxisModeChange={setScatterYAxisMode}
        onScatterXValueTypeChange={setScatterXValueType}
        onScatterYValueTypeChange={setScatterYValueType}
        onScatterSizeModeChange={setScatterSizeMode}
        onScatterSizeValueTypeChange={setScatterSizeValueType}
        onShowAvailableItemsChange={setShowAvailableItems}
        onShowOnLoanItemsChange={setShowOnLoanItems}
        onShowNotAvailableItemsChange={setShowNotAvailableItems}
        onShowMissingItemsChange={setShowMissingItems}
        analyzeDisplayVisibility={analyzeDisplayVisibility}
        analyzeChartVisibility={analyzeChartVisibility}
      />
    </View>
  );
};

// Updated styles to accept colours as a parameter
const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      width: "100%",
      marginVertical: 8,
    },
  });

export default AnalyzeChartContainer;
