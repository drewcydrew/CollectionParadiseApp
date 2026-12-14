import React, { useState, useEffect, useMemo, useCallback } from "react";
import { View, StyleSheet, Text, ActivityIndicator } from "react-native";
import ChartWrapper from "../../components/Charts/ChartWrapper";
import CheckoutLocationWithFiltering from "../../components/Charts/CheckoutLocationWithFiltering";
import CurrentLocationWithFiltering, {
  CURRENT_LOCATION_TITLE,
} from "../../components/Charts/CurrentLocationWithFiltering";
import {
  Crop,
  ChartSection,
  ChartData,
  Book,
  MonthlyCount,
} from "../../types/types";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { createCollectionGroupLookup } from "../../utils/collectionGroupings";
import { useCollectionGroups } from "../../hooks/useCollectionGroups";
import { buildNotesGrouping } from "./notesChartGrouping";
import { ChartType } from "../../components/Charts/ChartControls";
import {
  LibraryAvailability,
  getLibraryColor,
} from "../hooks/useBookAvailabilityLookup";

interface HarvestChartsProps {
  crop: Crop;
  books: Book[];

  // Session-only per-library title availability keyed by book _uniqueId
  libraryAvailability?: Map<string, LibraryAvailability[]>;
  locationBooks?: Book[];
  onFetchAvailability?: () => void;
  isFetchingAvailability?: boolean;

  // Barcode filtering integration from HarvestScreen
  barcodeFilter?: string[];
  onBarcodeFilterChange?: (barcodes: string[]) => void;

  // Control values from parent
  activeSectionIndex: number;
  chartType: ChartType;
  displayMode:
    | "items"
    | "checkouts"
    | "price"
    | "onLoanPercent"
    | "pricePerCheckout"
    | "relativeUse";
  valueType: "total" | "average";
  scatterXAxisMode:
    "checkouts" | "items" | "price" | "onLoanPercent" | "pricePerCheckout";
  scatterYAxisMode:
    "checkouts" | "items" | "price" | "onLoanPercent" | "pricePerCheckout";
  scatterXValueType: "total" | "average";
  scatterYValueType: "total" | "average";
  scatterSizeMode:
    "onLoanPercent" | "items" | "checkouts" | "price" | "pricePerCheckout";
  scatterSizeValueType: "total" | "average";
  showAvailableItems: boolean;
  showOnLoanItems: boolean;
  showMissingItems: boolean;
  showNotAvailableItems: boolean;

  // NEW: onChange callbacks
  onSectionChange?: (index: number) => void;
  onChartTypeChange?: (type: ChartType) => void;
  onDisplayModeChange?: (
    mode:
      | "items"
      | "checkouts"
      | "price"
      | "onLoanPercent"
      | "pricePerCheckout"
      | "relativeUse",
  ) => void;
  onValueTypeChange?: (type: "total" | "average") => void;
  onScatterXAxisModeChange?: (
    mode:
      "checkouts" | "items" | "price" | "onLoanPercent" | "pricePerCheckout",
  ) => void;
  onScatterYAxisModeChange?: (
    mode:
      "checkouts" | "items" | "price" | "onLoanPercent" | "pricePerCheckout",
  ) => void;
  onScatterXValueTypeChange?: (type: "total" | "average") => void;
  onScatterYValueTypeChange?: (type: "total" | "average") => void;
  onScatterSizeModeChange?: (
    mode:
      "onLoanPercent" | "items" | "checkouts" | "price" | "pricePerCheckout",
  ) => void;
  onScatterSizeValueTypeChange?: (type: "total" | "average") => void;
  onShowAvailableItemsChange?: (show: boolean) => void;
  onShowOnLoanItemsChange?: (show: boolean) => void;
  onShowMissingItemsChange?: (show: boolean) => void;
  onShowNotAvailableItemsChange?: (show: boolean) => void;
}

const HarvestCharts: React.FC<HarvestChartsProps> = ({
  crop,
  books,
  libraryAvailability,
  locationBooks,
  onFetchAvailability,
  isFetchingAvailability = false,
  barcodeFilter,
  onBarcodeFilterChange,
  activeSectionIndex,
  chartType,
  displayMode,
  valueType,
  scatterXAxisMode,
  scatterYAxisMode,
  scatterXValueType,
  scatterYValueType,
  scatterSizeMode,
  scatterSizeValueType,
  showAvailableItems,
  showOnLoanItems,
  showMissingItems,
  showNotAvailableItems,
  onSectionChange,
  onChartTypeChange,
  onDisplayModeChange,
  onValueTypeChange,
  onScatterXAxisModeChange,
  onScatterYAxisModeChange,
  onScatterXValueTypeChange,
  onScatterYValueTypeChange,
  onScatterSizeModeChange,
  onScatterSizeValueTypeChange,
  onShowAvailableItemsChange,
  onShowOnLoanItemsChange,
  onShowMissingItemsChange,
  onShowNotAvailableItemsChange,
}) => {
  // Use theme context instead of useColorScheme
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const collectionGroups = useCollectionGroups();

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const locationSourceBooks = useMemo(() => {
    return (crop?.books && crop.books.length > 0 ? crop.books : books).filter(
      (b) => !b.deleted,
    );
  }, [crop?.books, books]);

  const allCropBarcodes = useMemo(() => {
    return locationSourceBooks
      .filter((b) => b.humeLibraryData?.item_barcode)
      .map((b) => b.humeLibraryData!.item_barcode!);
  }, [locationSourceBooks]);

  // Books filtered by everything except the barcode filter (see useHarvestData).
  const currentLocationBooks = useMemo(
    () =>
      locationBooks
        ? locationBooks.filter((b) => !b.deleted)
        : locationSourceBooks,
    [locationBooks, locationSourceBooks],
  );

  const renderLocationChart = useCallback(
    ({ chartSection }: { chartSection: ChartSection }) => {
      if (chartSection.title === CURRENT_LOCATION_TITLE) {
        return (
          <CurrentLocationWithFiltering
            chartSection={chartSection}
            allCropBarcodes={allCropBarcodes}
            activeBarcodeFilter={barcodeFilter}
            onBarcodeFilterChange={onBarcodeFilterChange}
            onFetchAvailability={onFetchAvailability}
            isLoading={isFetchingAvailability}
          />
        );
      }
      return (
        <CheckoutLocationWithFiltering
          chartSection={chartSection}
          books={currentLocationBooks}
          allCropBarcodes={allCropBarcodes}
          activeBarcodeFilter={barcodeFilter}
          onBarcodeFilterChange={onBarcodeFilterChange}
        />
      );
    },
    [
      currentLocationBooks,
      allCropBarcodes,
      barcodeFilter,
      onBarcodeFilterChange,
      onFetchAvailability,
      isFetchingAvailability,
    ],
  );

  // "Current Location": items per library whose title is currently held there,
  // from the session availability lookup. Built from the books filtered by
  // everything except the barcode filter, so bars follow the table filters but
  // stay stable while the location filter is applied. Only items
  // with a barcode are counted, matching what the barcode filter can act on.
  const currentLocationSection = useMemo((): ChartSection => {
    const byLibrary = new Map<
      string,
      { barcodes: Set<string>; available: number; onLoan: number }
    >();

    currentLocationBooks.forEach((book) => {
      const barcode = book.humeLibraryData?.item_barcode;
      const libraries = book._uniqueId
        ? libraryAvailability?.get(book._uniqueId)
        : undefined;
      if (!barcode || !libraries) return;

      libraries.forEach((lib) => {
        if (!lib.totalQuantity || lib.totalQuantity <= 0) return;
        const entry = byLibrary.get(lib.libraryCode) ?? {
          barcodes: new Set<string>(),
          available: 0,
          onLoan: 0,
        };
        if (!entry.barcodes.has(barcode)) {
          entry.barcodes.add(barcode);
          if ((lib.statusBreakdown?.available ?? 0) > 0) entry.available++;
          if ((lib.statusBreakdown?.onLoan ?? 0) > 0) entry.onLoan++;
        }
        byLibrary.set(lib.libraryCode, entry);
      });
    });

    const itemsByCategory: ChartData[] = Array.from(byLibrary.entries())
      .map(([libraryCode, entry]) => ({
        category: libraryCode,
        count: entry.barcodes.size,
        available: entry.available,
        onLoan: entry.onLoan,
        missing: 0,
        notAvailable: 0,
        color: getLibraryColor(libraryCode),
        itemBarcodes: Array.from(entry.barcodes),
      }))
      .sort((a, b) => b.count - a.count);

    return { title: CURRENT_LOCATION_TITLE, itemsByCategory };
  }, [currentLocationBooks, libraryAvailability]);

  // Transform current books into chart data - now reactive to books prop
  const chartSections = useMemo((): ChartSection[] => {
    if (!books || books.length === 0) {
      return [];
    }

    // FIXED: Create multiple category extraction functions
    const createCategoryStats = (extractorFn: (book: any) => string) => {
      const categoryStats = new Map<
        string,
        {
          count: number;
          onLoan: number;
          available: number;
          notAvailable: number;
          missing: number;
          totalCharges: number;
          totalPrice: number;
          totalTurnover: number;
          earliestDate?: Date;
          latestDate?: Date;
          timeFrame?: number;
          books: typeof books;
          checkoutHistories: (MonthlyCount[] | undefined)[];
        }
      >();

      books.forEach((book) => {
        const category = extractorFn(book);

        // Get existing stats or create new
        const existing = categoryStats.get(category) || {
          count: 0,
          onLoan: 0,
          available: 0,
          notAvailable: 0,
          missing: 0,
          totalCharges: 0,
          totalPrice: 0,
          totalTurnover: 0,
          books: [],
          checkoutHistories: [],
        };

        // Extract financial data with proper field names and fallbacks
        const charges =
          parseFloat(book.humeLibraryData?.total_charges?.toString() || "0") ||
          parseFloat(
            book.humeLibraryData?.item_legacy_total_charges?.toString() || "0",
          ) ||
          0;

        // Extract price data with multiple fallback fields
        let price = 0;
        const priceFields = [
          book.humeLibraryData?.item_price,
          book.humeLibraryData?.price,
          book.humeLibraryData?.cost,
        ];

        for (const field of priceFields) {
          if (field != null) {
            const parsedPrice = parseFloat(
              String(field).replace(/[^\d.-]/g, ""),
            );
            if (!isNaN(parsedPrice) && parsedPrice > 0) {
              price = parsedPrice;
              break;
            }
          }
        }

        // Calculate turnover with proper field names and null checks
        let turnover = 0;
        const dateCreated =
          book.humeLibraryData?.date_created ||
          book.humeLibraryData?.item_created_date;

        if (dateCreated && charges > 0) {
          const createDate = new Date(dateCreated);
          const now = new Date();
          const ageInDays = Math.max(
            1,
            (now.getTime() - createDate.getTime()) / (1000 * 60 * 60 * 24),
          );
          const ageInYears = ageInDays / 365.25;

          if (ageInYears > 0) {
            turnover = charges / ageInYears;
          }
        }

        // Determine status from humeLibraryData
        let statusCounts = {
          onLoan: 0,
          available: 0,
          notAvailable: 0,
          missing: 0,
        };

        const status = book.humeLibraryData?.item_status?.toLowerCase() || "";
        if (
          status.includes("on-loan") ||
          status.includes("onloan") ||
          status.includes("loan")
        ) {
          statusCounts.onLoan = 1;
        } else if (
          status.includes("missing") ||
          status.includes("lost") ||
          status.includes("assumed")
        ) {
          statusCounts.missing = 1;
        } else if (
          status.includes("not available") ||
          status.includes("notavailable") ||
          status.includes("unavailable") ||
          status.includes("avail_soon")
        ) {
          statusCounts.notAvailable = 1;
        } else {
          statusCounts.available = 1;
        }

        // Extract date information with proper field names
        let itemEarliestDate = existing.earliestDate;
        let itemLatestDate = existing.latestDate;

        const createdDate =
          book.humeLibraryData?.date_created ||
          book.humeLibraryData?.item_created_date;

        if (createdDate) {
          const createDate = new Date(createdDate);
          if (!itemEarliestDate || createDate < itemEarliestDate) {
            itemEarliestDate = createDate;
          }
        }

        const activityDate =
          book.humeLibraryData?.last_activity_date ||
          book.humeLibraryData?.item_last_activity_date;

        if (activityDate) {
          const actDate = new Date(activityDate);
          if (!itemLatestDate || actDate > itemLatestDate) {
            itemLatestDate = actDate;
          }
        }

        // Update category stats
        categoryStats.set(category, {
          count: existing.count + 1,
          onLoan: existing.onLoan + statusCounts.onLoan,
          available: existing.available + statusCounts.available,
          notAvailable: existing.notAvailable + statusCounts.notAvailable,
          missing: existing.missing + statusCounts.missing,
          totalCharges: existing.totalCharges + charges,
          totalPrice: existing.totalPrice + price,
          totalTurnover: existing.totalTurnover + turnover,
          earliestDate: itemEarliestDate,
          latestDate: itemLatestDate,
          timeFrame:
            itemEarliestDate && itemLatestDate
              ? Math.max(
                  1,
                  (itemLatestDate.getTime() - itemEarliestDate.getTime()) /
                    (1000 * 60 * 60 * 24),
                )
              : existing.timeFrame,
          books: [...existing.books, book],
          checkoutHistories: [
            ...existing.checkoutHistories,
            book.checkoutHistory,
          ],
        });
      });

      return categoryStats;
    };

    // Merge per-book checkout histories into a single sorted monthly array
    const mergeMonthlyHistory = (
      histories: (MonthlyCount[] | undefined)[],
    ): MonthlyCount[] => {
      const monthMap = new Map<string, number>();
      for (const history of histories) {
        if (!history) continue;
        for (const { month, count } of history) {
          monthMap.set(month, (monthMap.get(month) ?? 0) + count);
        }
      }
      return Array.from(monthMap.entries())
        .map(([month, count]) => ({ month, count }))
        .sort((a, b) => a.month.localeCompare(b.month));
    };

    // Convert category stats to ChartData array
    const convertToChartData = (
      categoryStats: Map<string, any>,
    ): ChartData[] => {
      return Array.from(categoryStats.entries()).map(([category, stats]) => {
        const averagePrice =
          stats.count > 0 ? stats.totalPrice / stats.count : 0;
        const averageAnnualTurnover =
          stats.count > 0 && stats.timeFrame
            ? (stats.totalCharges * 365.25) / (stats.timeFrame * stats.count)
            : 0;

        // NEW: Create detailed status breakdowns for StackedChart compatibility
        const availableDetails = {
          count: stats.available,
          totalPrice: stats.totalPrice * (stats.available / stats.count || 0),
          totalCharges:
            stats.totalCharges * (stats.available / stats.count || 0),
          totalTurnover:
            stats.totalTurnover * (stats.available / stats.count || 0),
        };

        const onLoanDetails = {
          count: stats.onLoan,
          totalPrice: stats.totalPrice * (stats.onLoan / stats.count || 0),
          totalCharges: stats.totalCharges * (stats.onLoan / stats.count || 0),
          totalTurnover:
            stats.totalTurnover * (stats.onLoan / stats.count || 0),
        };

        const notAvailableDetails = {
          count: stats.notAvailable,
          totalPrice:
            stats.totalPrice * (stats.notAvailable / stats.count || 0),
          totalCharges:
            stats.totalCharges * (stats.notAvailable / stats.count || 0),
          totalTurnover:
            stats.totalTurnover * (stats.notAvailable / stats.count || 0),
        };

        const missingDetails = {
          count: stats.missing,
          totalPrice: stats.totalPrice * (stats.missing / stats.count || 0),
          totalCharges: stats.totalCharges * (stats.missing / stats.count || 0),
          totalTurnover:
            stats.totalTurnover * (stats.missing / stats.count || 0),
        };

        return {
          category,
          count: stats.count,
          onLoan: stats.onLoan,
          available: stats.available,
          notAvailable: stats.notAvailable,
          missing: stats.missing,
          totalCharges: stats.totalCharges,
          totalPrice: stats.totalPrice,
          totalTurnover: stats.totalTurnover,
          averagePrice: averagePrice,
          averageAnnualTurnover: averageAnnualTurnover,
          earliestDate: stats.earliestDate,
          latestDate: stats.latestDate,
          timeFrame: stats.timeFrame,
          percentage: 0,
          availableDetails: availableDetails,
          onLoanDetails: onLoanDetails,
          notAvailableDetails: notAvailableDetails,
          missingDetails: missingDetails,
          checkoutsHistoricByMonth: mergeMonthlyHistory(
            stats.checkoutHistories,
          ),
        };
      });
    };

    // FIXED: Create multiple chart sections for different category types
    const sections: ChartSection[] = [];

    // 1. Collection Distribution
    const collectionStats = createCategoryStats(
      (book) =>
        book.humeLibraryData?.item_location ||
        book.humeLibraryData?.home_location ||
        book.humeLibraryData?.item_collection ||
        "Unknown Collection",
    );
    if (collectionStats.size > 0) {
      sections.push({
        title: "Collection Distribution",
        itemsByCategory: convertToChartData(collectionStats),
      });
    }

    // 2. Library Distribution
    const libraryStats = createCategoryStats(
      (book) => book.humeLibraryData?.item_library_code || "Unknown Library",
    );
    if (libraryStats.size > 0) {
      // Always show if there's data
      sections.push({
        title: "Library Distribution",
        itemsByCategory: convertToChartData(libraryStats),
      });
    }

    // 3. Status Distribution
    const statusStats = createCategoryStats(
      (book) => book.humeLibraryData?.item_status || "Unknown Status",
    );
    if (statusStats.size > 0) {
      // Changed from > 1 to > 0
      sections.push({
        title: "Status Distribution",
        itemsByCategory: convertToChartData(statusStats),
      });
    }

    // 4. Item Type Distribution
    const typeStats = createCategoryStats(
      (book) => book.humeLibraryData?.item_type || "Unknown Type",
    );
    if (typeStats.size > 0) {
      // Changed from > 1 to > 0 to show even single types
      sections.push({
        title: "Item Type Distribution",
        itemsByCategory: convertToChartData(typeStats),
      });
    }

    // 5. Circulation Distribution
    if (books.length > 0) {
      const circulationBuckets = [
        { min: 0, max: 0, label: "No checkouts" },
        { min: 1, max: 5, label: "1–5 checkouts" },
        { min: 6, max: 10, label: "6–10 checkouts" },
        { min: 11, max: 25, label: "11–25 checkouts" },
        { min: 26, max: 50, label: "26–50 checkouts" },
        { min: 51, max: Infinity, label: "51+ checkouts" },
      ];

      type BucketStats = {
        count: number;
        onLoan: number;
        available: number;
        notAvailable: number;
        missing: number;
        totalCharges: number;
        totalPrice: number;
        totalTurnover: number;
        earliestDate?: Date;
        latestDate?: Date;
        timeFrame?: number;
        books: typeof books;
        checkoutHistories: (MonthlyCount[] | undefined)[];
      };

      const circulationMap = new Map<string, BucketStats>();
      for (const bucket of circulationBuckets) {
        circulationMap.set(bucket.label, {
          count: 0,
          onLoan: 0,
          available: 0,
          notAvailable: 0,
          missing: 0,
          totalCharges: 0,
          totalPrice: 0,
          totalTurnover: 0,
          books: [],
          checkoutHistories: [],
        });
      }

      books.forEach((book) => {
        const charges =
          parseFloat(book.humeLibraryData?.total_charges?.toString() || "0") ||
          parseFloat(
            book.humeLibraryData?.item_legacy_total_charges?.toString() || "0",
          ) ||
          0;

        const bucket = circulationBuckets.find(
          (b) => charges >= b.min && charges <= b.max,
        );
        if (!bucket) return;

        const existing = circulationMap.get(bucket.label)!;

        let price = 0;
        for (const field of [
          book.humeLibraryData?.item_price,
          book.humeLibraryData?.price,
          book.humeLibraryData?.cost,
        ]) {
          if (field != null) {
            const parsed = parseFloat(String(field).replace(/[^\d.-]/g, ""));
            if (!isNaN(parsed) && parsed > 0) {
              price = parsed;
              break;
            }
          }
        }

        let turnover = 0;
        const dateCreated =
          book.humeLibraryData?.date_created ||
          book.humeLibraryData?.item_created_date;
        if (dateCreated && charges > 0) {
          const ageInYears =
            Math.max(
              1,
              (Date.now() - new Date(dateCreated).getTime()) /
                (1000 * 60 * 60 * 24),
            ) / 365.25;
          turnover = charges / ageInYears;
        }

        const status = book.humeLibraryData?.item_status?.toLowerCase() || "";
        let onLoan = 0,
          missing = 0,
          notAvailable = 0,
          available = 0;
        if (
          status.includes("on-loan") ||
          status.includes("onloan") ||
          status.includes("loan")
        )
          onLoan = 1;
        else if (
          status.includes("missing") ||
          status.includes("lost") ||
          status.includes("assumed")
        )
          missing = 1;
        else if (
          status.includes("not available") ||
          status.includes("notavailable") ||
          status.includes("unavailable") ||
          status.includes("avail_soon")
        )
          notAvailable = 1;
        else available = 1;

        let itemEarliestDate = existing.earliestDate;
        let itemLatestDate = existing.latestDate;
        if (dateCreated) {
          const d = new Date(dateCreated);
          if (!itemEarliestDate || d < itemEarliestDate) itemEarliestDate = d;
        }
        const activityDate =
          book.humeLibraryData?.last_activity_date ||
          book.humeLibraryData?.item_last_activity_date;
        if (activityDate) {
          const d = new Date(activityDate);
          if (!itemLatestDate || d > itemLatestDate) itemLatestDate = d;
        }

        circulationMap.set(bucket.label, {
          count: existing.count + 1,
          onLoan: existing.onLoan + onLoan,
          available: existing.available + available,
          notAvailable: existing.notAvailable + notAvailable,
          missing: existing.missing + missing,
          totalCharges: existing.totalCharges + charges,
          totalPrice: existing.totalPrice + price,
          totalTurnover: existing.totalTurnover + turnover,
          earliestDate: itemEarliestDate,
          latestDate: itemLatestDate,
          timeFrame:
            itemEarliestDate && itemLatestDate
              ? Math.max(
                  1,
                  (itemLatestDate.getTime() - itemEarliestDate.getTime()) /
                    (1000 * 60 * 60 * 24),
                )
              : existing.timeFrame,
          books: [...existing.books, book],
          checkoutHistories: [
            ...existing.checkoutHistories,
            book.checkoutHistory,
          ],
        });
      });

      sections.push({
        title: "Circulation Distribution",
        itemsByCategory: convertToChartData(circulationMap),
      });
    }

    // 6. Category1 Distribution
    const category1Stats = createCategoryStats(
      (book) => book.humeLibraryData?.item_category1 || "Uncategorized",
    );
    if (category1Stats.size > 0) {
      // Changed from > 1 to > 0
      sections.push({
        title: "Category 1 Distribution",
        itemsByCategory: convertToChartData(category1Stats),
      });
    }

    // 6. Category2 Distribution
    const category2Stats = createCategoryStats(
      (book) => book.humeLibraryData?.item_category2 || "Uncategorized",
    );
    if (category2Stats.size > 0) {
      // Changed from true to > 0
      sections.push({
        title: "Category 2 Distribution",
        itemsByCategory: convertToChartData(category2Stats),
      });
    }

    // 7. Category3 Distribution
    const category3Stats = createCategoryStats(
      (book) => book.humeLibraryData?.item_category3 || "Uncategorized",
    );
    if (category3Stats.size > 0) {
      // Changed from > 1 to > 0
      sections.push({
        title: "Category 3 Distribution",
        itemsByCategory: convertToChartData(category3Stats),
      });
    }

    // 8. Category4 Distribution
    const category4Stats = createCategoryStats(
      (book) => book.humeLibraryData?.item_category4 || "Uncategorized",
    );
    if (category4Stats.size > 0) {
      // Changed from > 1 to > 0
      sections.push({
        title: "Category 4 Distribution",
        itemsByCategory: convertToChartData(category4Stats),
      });
    }

    // 9. Category5 Distribution
    const category5Stats = createCategoryStats(
      (book) => book.humeLibraryData?.item_category5 || "Uncategorized",
    );
    if (category5Stats.size > 0) {
      // Changed from > 1 to > 0
      sections.push({
        title: "Category 5 Distribution",
        itemsByCategory: convertToChartData(category5Stats),
      });
    }

    // 9b. Notes distribution (normalised, top 50 + Other)
    const notesGroupFor = buildNotesGrouping(books.map((book) => book.notes));
    const notesStats = createCategoryStats((book) => notesGroupFor(book.notes));
    if (notesStats.size > 0) {
      sections.push({
        title: "Notes (Top 50)",
        itemsByCategory: convertToChartData(notesStats),
      });
    }

    // 10. Author Distribution (top authors only)
    const authorStats = createCategoryStats(
      (book) =>
        book.Author || book.humeLibraryData?.catalog_author || "Unknown Author",
    );
    if (authorStats.size > 0) {
      // Changed from > 1 to > 0
      // Convert to array and sort by count
      const authorArray = convertToChartData(authorStats)
        .sort((a, b) => b.count - a.count)
        .slice(0, 50); // Limit to top 50 authors

      if (authorArray.length > 0) {
        // Changed from > 1 to > 0
        sections.push({
          title: "Author Distribution (Top 50)",
          itemsByCategory: authorArray,
        });
      }
    }

    // 11. Title Distribution (top titles only)
    const titleStats = createCategoryStats(
      (book) =>
        book.Title || book.humeLibraryData?.catalog_title || "Unknown Title",
    );
    if (titleStats.size > 0) {
      // Changed from > 1 to > 0
      // Convert to array and sort by count
      const titleArray = convertToChartData(titleStats)
        .sort((a, b) => b.count - a.count)
        .slice(0, 50); // Limit to top 50 titles

      if (titleArray.length > 0) {
        // Changed from > 1 to > 0
        sections.push({
          title: "Title Distribution (Top 50)",
          itemsByCategory: titleArray,
        });
      }
    }

    // 12. Collection Groups Distribution (using existing logic)
    if (sections.length > 0) {
      const getCollectionGroup = createCollectionGroupLookup(collectionGroups);
      const collectionGroupStats = new Map<string, ChartData>();
      const collectionChartData = sections[0].itemsByCategory; // Use collection data

      collectionChartData.forEach((item) => {
        const groupName = getCollectionGroup(item.category);

        if (collectionGroupStats.has(groupName)) {
          const existing = collectionGroupStats.get(groupName)!;
          collectionGroupStats.set(groupName, {
            ...existing,
            count: existing.count + item.count,
            onLoan: existing.onLoan + item.onLoan,
            available: existing.available + item.available,
            notAvailable: existing.notAvailable + item.notAvailable,
            missing: existing.missing + item.missing,
            totalCharges:
              (existing.totalCharges || 0) + (item.totalCharges || 0),
            totalPrice: (existing.totalPrice || 0) + (item.totalPrice || 0),
            totalTurnover:
              (existing.totalTurnover || 0) + (item.totalTurnover || 0),
            averagePrice:
              existing.count + item.count > 0
                ? ((existing.totalPrice || 0) + (item.totalPrice || 0)) /
                  (existing.count + item.count)
                : 0,
            averageAnnualTurnover:
              existing.count + item.count > 0 &&
              (existing.timeFrame || item.timeFrame)
                ? (((existing.totalTurnover || 0) + (item.totalTurnover || 0)) *
                    365.25) /
                  (((existing.timeFrame || 0) + (item.timeFrame || 0)) *
                    (existing.count + item.count))
                : 0,
            timeFrame: Math.max(existing.timeFrame || 0, item.timeFrame || 0),
            earliestDate: !existing.earliestDate
              ? item.earliestDate
              : !item.earliestDate
                ? existing.earliestDate
                : existing.earliestDate &&
                    item.earliestDate &&
                    existing.earliestDate < item.earliestDate
                  ? existing.earliestDate
                  : item.earliestDate,
            latestDate: !existing.latestDate
              ? item.latestDate
              : !item.latestDate
                ? existing.latestDate
                : existing.latestDate &&
                    item.latestDate &&
                    existing.latestDate > item.latestDate
                  ? existing.latestDate
                  : item.latestDate,
          });
        } else {
          collectionGroupStats.set(groupName, {
            ...item,
            category: groupName,
          });
        }
      });

      const groupData = Array.from(collectionGroupStats.values());
      if (groupData.length > 0) {
        // Changed from > 1 to > 0
        sections.push({
          title: "Collection Group Distribution",
          itemsByCategory: groupData,
        });
      }
    }

    // 13. Crop Type Distribution (if crop has a type) - now uses current books count
    /*if (crop.type && crop.type !== "Display") {
      const totalBooks = books.length; // Use current books count
      const collectionTotals = sections[0]?.itemsByCategory || [];

      const typeChartData: ChartData[] = [
        {
          category: crop.type,
          count: totalBooks,
          onLoan: collectionTotals.reduce((sum, item) => sum + item.onLoan, 0),
          available: collectionTotals.reduce(
            (sum, item) => sum + item.available,
            0,
          ),
          notAvailable: collectionTotals.reduce(
            (sum, item) => sum + (item.notAvailable || 0),
            0,
          ),
          missing: collectionTotals.reduce(
            (sum, item) => sum + item.missing,
            0,
          ),
          totalCharges: collectionTotals.reduce(
            (sum, item) => sum + (item.totalCharges || 0),
            0,
          ),
          totalPrice: collectionTotals.reduce(
            (sum, item) => sum + (item.totalPrice || 0),
            0,
          ),
          totalTurnover: collectionTotals.reduce(
            (sum, item) => sum + (item.totalTurnover || 0),
            0,
          ),
          averagePrice:
            totalBooks > 0
              ? collectionTotals.reduce(
                  (sum, item) => sum + (item.totalPrice || 0),
                  0,
                ) / totalBooks
              : 0,
          averageAnnualTurnover:
            totalBooks > 0
              ? collectionTotals.reduce(
                  (sum, item) => sum + (item.totalTurnover || 0),
                  0,
                ) / totalBooks
              : 0,
          percentage: 100,
        },
      ];

      sections.push({
        title: "Crop Type Distribution",
        itemsByCategory: typeChartData,
      });
    }
    */

    // 14. Checkout Location Distribution (from book checkoutHistory with location)
    const allLocationSourceBooks = currentLocationBooks;
    if (allLocationSourceBooks.length > 0) {
      type LocationStats = {
        totalCharges: number;
        monthCounts: Map<string, number>;
        bookSet: Set<string>;
      };

      const locationMap = new Map<string, LocationStats>();
      // 2D Map: homeLibrary -> location -> LocationStats
      const homeLibLocationMap = new Map<string, Map<string, LocationStats>>();
      const homeLibBookSets = new Map<string, Set<string>>();

      allLocationSourceBooks.forEach((book, bookIdx) => {
        const bookIdentifier =
          book.humeLibraryData?.item_barcode ||
          book._uniqueId ||
          `book-${bookIdx}`;

        const rawHomeLib =
          book.humeLibraryData?.item_library_code ||
          book.humeLibraryData?.home_location ||
          "Unknown Library";
        const homeLib =
          typeof rawHomeLib === "string" && rawHomeLib.trim()
            ? rawHomeLib.trim()
            : "Unknown Library";

        if (!homeLibBookSets.has(homeLib)) {
          homeLibBookSets.set(homeLib, new Set<string>());
        }
        homeLibBookSets.get(homeLib)!.add(bookIdentifier);

        if (!homeLibLocationMap.has(homeLib)) {
          homeLibLocationMap.set(homeLib, new Map<string, LocationStats>());
        }
        const libLocMap = homeLibLocationMap.get(homeLib)!;

        const history = book.checkoutHistory;
        if (Array.isArray(history)) {
          history.forEach((entry) => {
            const rawLocation = entry.location;
            const location =
              typeof rawLocation === "string" && rawLocation.trim()
                ? rawLocation.trim()
                : "Unknown";

            // Update overall flat locationMap
            if (!locationMap.has(location)) {
              locationMap.set(location, {
                totalCharges: 0,
                monthCounts: new Map<string, number>(),
                bookSet: new Set<string>(),
              });
            }

            const locStat = locationMap.get(location)!;
            const count = entry.count || 0;
            locStat.totalCharges += count;
            locStat.bookSet.add(bookIdentifier);
            locStat.monthCounts.set(
              entry.month,
              (locStat.monthCounts.get(entry.month) || 0) + count,
            );

            // Update per-home-library locationMap
            if (!libLocMap.has(location)) {
              libLocMap.set(location, {
                totalCharges: 0,
                monthCounts: new Map<string, number>(),
                bookSet: new Set<string>(),
              });
            }
            const libLocStat = libLocMap.get(location)!;
            libLocStat.totalCharges += count;
            libLocStat.bookSet.add(bookIdentifier);
            libLocStat.monthCounts.set(
              entry.month,
              (libLocStat.monthCounts.get(entry.month) || 0) + count,
            );
          });
        }
      });

      const hasAnyCheckoutHistory =
        locationMap.size > 0 ||
        allLocationSourceBooks.some(
          (b) =>
            (Array.isArray(b.titleCheckoutHistory) &&
              b.titleCheckoutHistory.length > 0) ||
            (Array.isArray(b.authorCheckoutHistory) &&
              b.authorCheckoutHistory.length > 0),
        );

      if (hasAnyCheckoutHistory) {
        const buildLocationChartData = (
          map: Map<string, LocationStats>,
          homeLibraryName?: string,
        ): ChartData[] =>
          Array.from(map.entries())
            .map(([location, stat]) => {
              const monthlyCounts: MonthlyCount[] = Array.from(
                stat.monthCounts.entries(),
              )
                .map(([month, count]) => ({
                  month,
                  count,
                  location,
                }))
                .sort((a, b) => a.month.localeCompare(b.month));

              return {
                category: location,
                count: stat.bookSet.size,
                onLoan: 0,
                available: stat.bookSet.size,
                notAvailable: 0,
                missing: 0,
                totalCharges: stat.totalCharges,
                totalPrice: 0,
                totalTurnover: 0,
                percentage: 0,
                checkoutsHistoricByMonth: monthlyCounts,
                itemBarcodes: Array.from(stat.bookSet).filter(Boolean),
              };
            })
            .sort((a, b) => (b.totalCharges || 0) - (a.totalCharges || 0));

        const locationChartData: ChartData[] =
          locationMap.size > 0 ? buildLocationChartData(locationMap) : [];

        const libraryGroups = Array.from(homeLibLocationMap.entries())
          .map(([homeLib, locsMap]) => {
            const locData = buildLocationChartData(locsMap, homeLib);
            const totalCharges = locData.reduce(
              (sum, l) => sum + (l.totalCharges || 0),
              0,
            );
            const bookCount = homeLibBookSets.get(homeLib)?.size || 0;
            return {
              homeLibrary: homeLib,
              totalCharges,
              bookCount,
              locations: locData,
            };
          })
          .filter((g) => g.locations.length > 0)
          .sort((a, b) => b.totalCharges - a.totalCharges);

        sections.push({
          title: "Checkout Location",
          itemsByCategory: locationChartData,
          libraryGroups,
        });
      }
    }

    return sections;
  }, [books, crop?.books, crop.type, currentLocationBooks, collectionGroups]);

  if (isLoading) {
    return (
      <View style={themedStyles.loadingContainer}>
        <ActivityIndicator size="large" color={colours.icon} />
        <Text style={themedStyles.loadingText}>Generating charts...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={themedStyles.errorContainer}>
        <Text style={themedStyles.errorText}>Error: {error}</Text>
      </View>
    );
  }

  const visibleChartSections =
    chartSections.length > 0
      ? [...chartSections, currentLocationSection]
      : chartSections;

  if (visibleChartSections.length === 0) {
    return (
      <View style={themedStyles.emptyContainer}>
        <Text style={themedStyles.emptyText}>No chart data available</Text>
        <Text style={themedStyles.emptySubText}>
          Add some books to this crop to see charts
        </Text>
      </View>
    );
  }

  const safeActiveSectionIndex = Math.min(
    Math.max(activeSectionIndex, 0),
    visibleChartSections.length - 1,
  );

  return (
    <View style={themedStyles.container}>
      {/* REMOVED: panelContainer wrapper - panels are now in ChartDisplay */}
      <ChartWrapper
        chartSections={visibleChartSections}
        loading={isLoading}
        error={error}
        title={`${crop.name} Analysis`}
        showExcludedItems={true}
        activeSectionIndex={safeActiveSectionIndex}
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
        onSectionChange={onSectionChange}
        onChartTypeChange={onChartTypeChange}
        onDisplayModeChange={onDisplayModeChange}
        onValueTypeChange={onValueTypeChange}
        onScatterXAxisModeChange={onScatterXAxisModeChange}
        onScatterYAxisModeChange={onScatterYAxisModeChange}
        onScatterXValueTypeChange={onScatterXValueTypeChange}
        onScatterYValueTypeChange={onScatterYValueTypeChange}
        onScatterSizeModeChange={onScatterSizeModeChange}
        onScatterSizeValueTypeChange={onScatterSizeValueTypeChange}
        onShowAvailableItemsChange={onShowAvailableItemsChange}
        onShowOnLoanItemsChange={onShowOnLoanItemsChange}
        onShowMissingItemsChange={onShowMissingItemsChange}
        onShowNotAvailableItemsChange={onShowNotAvailableItemsChange}
        renderLocationChart={renderLocationChart}
      />
    </View>
  );
};

// Update styles to accept colours as a parameter
const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    // Container provides horizontal margins to match book list items in HarvestScreen
    container: {
      flex: 1,
      backgroundColor: colours.background,
      marginHorizontal: 16,
    },
    // REMOVED: panelContainer - panels are now in ChartDisplay
    loadingContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
    },
    loadingText: {
      marginTop: 10,
      color: colours.text,
      fontSize: 16,
    },
    errorContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
    },
    errorText: {
      color: colours.text,
      fontSize: 16,
      textAlign: "center",
    },
    emptyContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
    },
    emptyText: {
      color: colours.text,
      fontSize: 18,
      fontWeight: "600",
      textAlign: "center",
      marginBottom: 8,
    },
    emptySubText: {
      color: colours.idleText,
      fontSize: 14,
      textAlign: "center",
    },
  });

export default HarvestCharts;
