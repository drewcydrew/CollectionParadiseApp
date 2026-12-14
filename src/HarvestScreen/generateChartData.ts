import {
  createCollectionGroupLookup,
  type CollectionGroups,
} from "../utils/collectionGroupings";
import { ChartSection, ChartData, Book, HumeLibraryData } from "../types/types";

/**
 * Chart Data Generator
 *
 * Generates comprehensive statistical analysis and visualization data from a collection of books.
 * Creates multiple chart sections covering various aspects of library data including:
 * - Library codes, collections, and types
 * - Status distribution and availability
 * - Categories and classifications
 * - Age analysis and pricing data
 * - Turnover and usage statistics
 *
 * Features:
 * - Performance monitoring with timing logs
 * - Comprehensive data categorization
 * - Status-specific breakdowns (available, not available, on-loan, missing)
 * - Financial analysis (pricing, turnover rates)
 * - Date-based analysis (age, activity tracking)
 * - Collection grouping and organization
 */
export const generateChartData = (
  books: Book[],
  collectionGroups: CollectionGroups,
): ChartSection[] | null => {
  const startTime = performance.now();

  // Early return for empty datasets
  if (!books || books.length === 0) {
    return null;
  }

  const items = books;
  const getCollectionGroup = createCollectionGroupLookup(collectionGroups);

  /**
   * Category Value Extractor
   *
   * Extracts and formats category values from Hume library data for chart generation.
   * Handles various data types including dates, prices, and turnover rates.
   * Provides fallback values for missing or invalid data.
   *
   * @param humeData - Library metadata from Hume system
   * @param title - Category type to extract
   * @returns Formatted category value for charting
   */
  const getCategoryValue = (
    humeData: HumeLibraryData | undefined,
    title: keyof typeof dataMaps
  ): string => {
    if (!humeData) return "Unknown";

    switch (title) {
      case "Library Code":
        return humeData.item_library_code || "Unknown";

      case "Collection":
        return humeData.item_collection || "Unknown";

      case "Collection Groups":
        return getCollectionGroup(humeData.item_collection || "Unknown");

      case "Type":
        return humeData.item_type || "Unknown";

      case "Status":
        return humeData.item_status || "Unknown";

      case "Author": {
        const author = humeData.catalog_author || "Unknown";
        // Extract first author name for grouping
        return author !== "Unknown"
          ? author.includes(",")
            ? author.split(",")[0]
            : author.split(" ")[0]
          : author;
      }

      case "Title":
        return humeData.catalog_title || "Unknown";

      // Category classifications
      case "Category 1":
        return humeData.item_category1 || "Uncategorized";
      case "Category 2":
        return humeData.item_category2 || "Uncategorized";
      case "Category 3":
        return humeData.item_category3 || "Uncategorized";
      case "Category 4":
        return humeData.item_category4 || "Uncategorized";
      case "Category 5":
        return humeData.item_category5 || "Uncategorized";

      case "Age (Years)": {
        const pubYear = humeData.item_created_date;
        if (pubYear && !isNaN(parseInt(pubYear))) {
          const currentYear = new Date().getFullYear();
          const itemAge = currentYear - parseInt(pubYear);
          return itemAge >= 0
            ? `${itemAge} ${itemAge === 1 ? "year" : "years"}`
            : "Unknown";
        }
        return "Unknown";
      }

      case "Price Range": {
        const price = humeData.item_price || 0;
        if (price === 0) return "No price";
        if (price < 10) return "$0-$10";
        if (price < 25) return "$10-$25";
        if (price < 50) return "$25-$50";
        if (price < 100) return "$50-$100";
        return "$100+";
      }

      case "Turnover Range": {
        const turnover = humeData.average_annual_turnover || 0;
        if (turnover === 0) return "No turnover";
        if (turnover < 0.5) return "0-0.5/year";
        if (turnover < 1) return "0.5-1/year";
        if (turnover < 2) return "1-2/year";
        if (turnover < 5) return "2-5/year";
        return "5+/year";
      }

      case "Time Frame": {
        const timeFrameYears = (humeData.time_frame || 0) / 365.25;
        if (timeFrameYears === 0) return "No data";
        if (timeFrameYears < 1) return "< 1 year";
        if (timeFrameYears < 3) return "1-3 years";
        if (timeFrameYears < 5) return "3-5 years";
        if (timeFrameYears < 10) return "5-10 years";
        return "10+ years";
      }

      default:
        return "Unknown";
    }
  };

  /**
   * Data Maps Initialization
   * Creates storage maps for counting items in each category across all chart types
   */
  const dataMaps: Record<string, Map<string, number>> = {
    "Library Code": new Map(),
    Collection: new Map(),
    "Collection Groups": new Map(),
    Status: new Map(),
    Type: new Map(),
    Author: new Map(),
    Title: new Map(),
    "Category 1": new Map(),
    "Category 2": new Map(),
    "Category 3": new Map(),
    "Category 4": new Map(),
    "Category 5": new Map(),
    "Age (Years)": new Map(),
    "Price Range": new Map(),
    "Turnover Range": new Map(),
    "Time Frame": new Map(),
  };

  /**
   * Data Population Phase
   * Iterates through all books and populates category counts
   * Provides progress logging for large datasets
   */
  items.forEach((item, index) => {
    const humeData = item.humeLibraryData;

    // Populate all category maps
    Object.keys(dataMaps).forEach((title) => {
      const category = getCategoryValue(humeData, title);
      dataMaps[title].set(category, (dataMaps[title].get(category) || 0) + 1);
    });
  });

  /**
   * Chart Section Generator
   *
   * Creates detailed chart data for a specific category including:
   * - Item counts and percentages
   * - Status breakdowns (available, not available, on-loan, missing)
   * - Financial analysis (total/average prices and turnover)
   * - Date analysis (creation and activity dates)
   * - Color generation for visualization
   *
   * @param dataMap - Category count data
   * @param title - Chart section title
   * @returns Complete chart section with detailed breakdowns
   */
  const generateChartSectionData = (
    dataMap: Map<string, number>,
    title: string
  ): ChartSection => {

    // Status tracking maps
    const onLoanByCategory = new Map<string, number>();
    const notAvailableByCategory = new Map<string, number>();
    const missingByCategory = new Map<string, number>();

    // Populate status counts by category
    items.forEach((item) => {
      const humeData = item.humeLibraryData;
      const category = getCategoryValue(humeData, title);

      const status = humeData?.item_status?.toUpperCase() || "";
      if (status === "ON-LOAN") {
        onLoanByCategory.set(
          category,
          (onLoanByCategory.get(category) || 0) + 1
        );
      } else if (status === "AVAIL_SOON") {
        notAvailableByCategory.set(
          category,
          (notAvailableByCategory.get(category) || 0) + 1
        );
      } else if (status === "MISSING" || status.startsWith("LOST")) {
        missingByCategory.set(
          category,
          (missingByCategory.get(category) || 0) + 1
        );
      }
    });

    /**
     * Chart Data Item Generator
     * Creates detailed analysis for each category including financial and usage metrics
     */
    const itemsByCategory: ChartData[] = Array.from(dataMap.entries())
      .map(([key, value], index) => {
        // Generate unique color for each category
        const hash = [...key].reduce(
          (acc, char) => acc + char.charCodeAt(0) * 17,
          0
        );
        const hue = (hash + index * 37) % 360;
        const color = `hsl(${hue}, 70%, 55%)`;

        // Calculate status distribution
        const onLoan = onLoanByCategory.get(key) || 0;
        const missing = missingByCategory.get(key) || 0;
        const notAvailable = notAvailableByCategory.get(key) || 0;
        const available = value - onLoan - notAvailable - missing;

        // Get all items in this category for detailed analysis
        const itemsInCategory = items.filter((item) => {
          const humeData = item.humeLibraryData;
          return getCategoryValue(humeData, title) === key;
        });

        /**
         * Status Details Calculator
         * Calculates financial and temporal metrics for items in a specific status
         */
        const calculateStatusDetails = (statusItems: Book[]) => {
          const totalCharges = statusItems.reduce(
            (sum, item) =>
              sum + (item.humeLibraryData?.item_legacy_total_charges || 0),
            0
          );

          const totalPrice = statusItems.reduce(
            (sum, item) =>
              sum +
              (parseFloat(
                item.humeLibraryData?.item_price?.toString() || "0"
              ) || 0),
            0
          );

          const totalTurnover = statusItems.reduce(
            (sum, item) =>
              sum +
              (parseFloat(
                item.humeLibraryData?.average_annual_turnover?.toString() ||
                  "0"
              ) || 0),
            0
          );

          // Date analysis - creation dates
          const validCreatedDates = statusItems
            .map((item) => {
              const created = item.humeLibraryData?.item_created_date
                ? new Date(item.humeLibraryData.item_created_date)
                : undefined;
              return created && !isNaN(created.getTime()) ? created : null;
            })
            .filter(Boolean) as Date[];

          // Date analysis - activity dates
          const validActivityDates = statusItems
            .map((item) => {
              const lastActivity = item.humeLibraryData?.item_last_activity_date
                ? new Date(item.humeLibraryData.item_last_activity_date)
                : undefined;
              return lastActivity && !isNaN(lastActivity.getTime())
                ? lastActivity
                : null;
            })
            .filter(Boolean) as Date[];

          const earliestDate =
            validCreatedDates.length > 0
              ? new Date(
                  Math.min(...validCreatedDates.map((d) => d.getTime()))
                )
              : undefined;
          const latestDate =
            validActivityDates.length > 0
              ? new Date(
                  Math.max(...validActivityDates.map((d) => d.getTime()))
                )
              : undefined;

          return {
            count: statusItems.length,
            totalCharges,
            totalPrice,
            totalTurnover,
            earliestDate,
            latestDate,
          };
        };

        // Calculate detailed breakdowns by status
        const availableItems = itemsInCategory.filter(
          (item) => item.humeLibraryData?.item_status === "AVAILABLE"
        );
        const onLoanItems = itemsInCategory.filter(
          (item) => item.humeLibraryData?.item_status === "ON-LOAN"
        );
        const notAvailableItems = itemsInCategory.filter(
          (item) => item.humeLibraryData?.item_status === "AVAIL_SOON"
        );
        const missingItems = itemsInCategory.filter((item) => {
          const status = item.humeLibraryData?.item_status?.toUpperCase() || "";
          return status === "MISSING" || status.startsWith("LOST");
        });

        const availableDetails = calculateStatusDetails(availableItems);
        const onLoanDetails = calculateStatusDetails(onLoanItems);
        const notAvailableDetails = calculateStatusDetails(notAvailableItems);
        const missingDetails = calculateStatusDetails(missingItems);

        // Calculate category-wide totals
        const totalCharges = itemsInCategory.reduce((sum, item) => {
          return sum + (item.humeLibraryData?.item_legacy_total_charges || 0);
        }, 0);

        const totalPrice = itemsInCategory.reduce((sum, item) => {
          const price =
            parseFloat(item.humeLibraryData?.item_price?.toString() || "0") ||
            0;
          return sum + price;
        }, 0);

        const totalTurnover = itemsInCategory.reduce((sum, item) => {
          const convertedValue =
            parseFloat(
              item.humeLibraryData?.average_annual_turnover?.toString() || "0"
            ) || 0;
          return sum + convertedValue;
        }, 0);

        const averageAnnualTurnover =
          itemsInCategory.length > 0
            ? totalTurnover / itemsInCategory.length
            : 0;

        // Date analysis for the entire category
        let earliestDate: Date | undefined = undefined;
        let latestDate: Date | undefined = undefined;

        const validCreatedDates = itemsInCategory
          .map((item) => {
            const created = item.humeLibraryData?.item_created_date
              ? new Date(item.humeLibraryData.item_created_date)
              : undefined;
            return created && !isNaN(created.getTime()) ? created : null;
          })
          .filter(Boolean) as Date[];

        if (validCreatedDates.length > 0) {
          const avgTimestamp =
            validCreatedDates.reduce((sum, date) => sum + date.getTime(), 0) /
            validCreatedDates.length;
          earliestDate = new Date(avgTimestamp);
        }

        const validActivityDates = itemsInCategory
          .map((item) => {
            const lastActivity = item.humeLibraryData?.item_last_activity_date
              ? new Date(item.humeLibraryData.item_last_activity_date)
              : undefined;
            return lastActivity && !isNaN(lastActivity.getTime())
              ? lastActivity
              : null;
          })
          .filter(Boolean) as Date[];

        if (validActivityDates.length > 0) {
          latestDate = new Date(
            Math.max(...validActivityDates.map((d) => d.getTime()))
          );
        }

        // Default latest date to current date if no activity data
        if (!latestDate && earliestDate) {
          latestDate = new Date();
        }

        return {
          category: key,
          count: value,
          onLoan,
          missing,
          notAvailable,
          available,
          totalCharges,
          percentage: (value / items.length) * 100,
          color,
          earliestDate,
          latestDate,
          totalPrice,
          totalTurnover,
          averagePrice:
            itemsInCategory.length > 0
              ? totalPrice / itemsInCategory.length
              : 0,
          averageAnnualTurnover,
          availableDetails,
          onLoanDetails,
          notAvailableDetails,
          missingDetails,
        };
      })
      .sort((a, b) => b.count - a.count); // Sort by count descending

    return {
      title: `${title} Distribution`,
      itemsByCategory,
    };
  };

  /**
   * Regular Chart Sections Generation
   * Generate chart sections for all categories except Collection Groups (handled separately)
   */
  const regularChartSections = Object.entries(dataMaps)
    .filter(([title]) => title !== "Collection Groups")
    .map(([title, map]) => generateChartSectionData(map, title));

  /**
   * Collection Groups Section Generation
   * Handles Collection Groups separately with simplified data structure
   * This section doesn't need full financial analysis
   */
  const collectionGroupsSection: ChartSection = {
    title: "Collection Groups Distribution",
    itemsByCategory: [],
  };

  if (dataMaps["Collection Groups"].size > 0) {
    // Status tracking for collection groups
    const onLoanByCategory = new Map<string, number>();
    const notAvailableByCategory = new Map<string, number>();
    const missingByCategory = new Map<string, number>();

    items.forEach((item) => {
      const humeData = item.humeLibraryData;
      const category = getCategoryValue(humeData, "Collection Groups");
      const status = humeData?.item_status?.toUpperCase() || "";

      if (status === "ON-LOAN") {
        onLoanByCategory.set(
          category,
          (onLoanByCategory.get(category) || 0) + 1
        );
      } else if (status === "AVAIL_SOON") {
        notAvailableByCategory.set(
          category,
          (notAvailableByCategory.get(category) || 0) + 1
        );
      } else if (status === "MISSING" || status.startsWith("LOST")) {
        missingByCategory.set(
          category,
          (missingByCategory.get(category) || 0) + 1
        );
      }
    });

    // Generate simplified chart data for collection groups
    collectionGroupsSection.itemsByCategory = Array.from(dataMaps["Collection Groups"].entries())
      .map(([key, value], index) => {
        // Generate unique color
        const hash = [...key].reduce(
          (acc, char) => acc + char.charCodeAt(0) * 17,
          0
        );
        const hue = (hash + index * 37) % 360;
        const color = `hsl(${hue}, 70%, 55%)`;

        const onLoan = onLoanByCategory.get(key) || 0;
        const missing = missingByCategory.get(key) || 0;
        const notAvailable = notAvailableByCategory.get(key) || 0;
        const available = value - onLoan - notAvailable - missing;

        return {
          category: key,
          count: value,
          onLoan,
          missing,
          notAvailable,
          available,
          totalCharges: 0,
          percentage: (value / items.length) * 100,
          color,
          earliestDate: undefined,
          latestDate: undefined,
          totalPrice: 0,
          totalTurnover: 0,
          averagePrice: 0,
          averageAnnualTurnover: 0,
          // Simplified status details (no financial analysis needed)
          availableDetails: { count: 0, totalCharges: 0, totalPrice: 0, totalTurnover: 0 },
          onLoanDetails: { count: 0, totalCharges: 0, totalPrice: 0, totalTurnover: 0 },
          notAvailableDetails: { count: notAvailable, totalCharges: 0, totalPrice: 0, totalTurnover: 0 },
          missingDetails: { count: 0, totalCharges: 0, totalPrice: 0, totalTurnover: 0 },
        };
      })
      .sort((a, b) => b.count - a.count);
  }

  // Performance logging
  const endTime = performance.now();
  const duration = endTime - startTime;

  return [...regularChartSections, collectionGroupsSection];
};