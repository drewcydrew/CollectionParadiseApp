import React, { useMemo, useState, useEffect } from "react";
// @ts-ignore - react-dom types may not be declared; package is present at runtime
import ReactDOM from "react-dom";
import {
  View,
  StyleSheet,
  Text,
  TouchableOpacity,
  ScrollView,
} from "react-native";
import { Book, ChartData, ChartSection, MonthlyCount } from "../../types/types";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { getDefaultColor } from "./BarChartTypes";
import ActivityWithCheckoutsTooltip from "./ActivityWithCheckoutsTooltip";

export type CheckoutHistoryMode = "barcode" | "title" | "author";

export interface CheckoutLocationWithFilteringProps {
  chartSection?: ChartSection | null;
  books?: Book[];
  allCropBarcodes?: string[];
  activeBarcodeFilter?: string[];
  onBarcodeFilterChange?: (allowedBarcodes: string[]) => void;
  defaultMode?: CheckoutHistoryMode;
}

const ROW_HEIGHT = 34;
const ROW_GAP = 10;
const LEFT_PADDING = 185;
const RIGHT_PADDING = 12;
const TOP_PADDING = 40;
const BOTTOM_PADDING = 16;
const MAX_LABEL_LEN = 16;

function monthToDate(month: string): Date {
  const [year, mon] = month.split("-").map(Number);
  return new Date(year, mon - 1, 1);
}

function monthEndDate(month: string): Date {
  const [year, mon] = month.split("-").map(Number);
  return new Date(year, mon, 1); // first day of next month
}

function truncateLabel(label: string): string {
  return label.length > MAX_LABEL_LEN
    ? label.substring(0, MAX_LABEL_LEN - 1) + "…"
    : label;
}

interface TimelineSvgProps {
  items: ChartData[];
  sortedMonths: string[];
  rangeStartMs: number;
  rangeTotalMs: number;
  yearGridlines: Array<{ x: number; year: number }>;
  relativePerformance: boolean;
  totalCopiesAll: number;
  monthTotalsMap: Map<string, number>;
  totalCheckoutsAll: number;
  containerWidth: number;
  colours: typeof lightColours;
  excludedLocations: Set<string>;
  positiveLocations: Set<string>;
  onToggleNegative: (location: string) => void;
  onTogglePositive: (location: string) => void;
  onSelectSegment: (info: {
    x: number;
    y: number;
    clientX: number;
    clientY: number;
    item: ChartData;
    month: string;
    monthCount: number;
    relativePerformance?: boolean;
    copyCount?: number;
    totalCopiesAll?: number;
    monthTotalAll?: number;
    totalCheckoutsAll?: number;
  }) => void;
  onDismissTooltip?: () => void;
}

const TimelineSvg: React.FC<TimelineSvgProps> = ({
  items,
  sortedMonths,
  rangeStartMs,
  rangeTotalMs,
  yearGridlines,
  relativePerformance,
  totalCopiesAll,
  monthTotalsMap,
  totalCheckoutsAll,
  containerWidth,
  colours,
  excludedLocations,
  positiveLocations,
  onToggleNegative,
  onTogglePositive,
  onSelectSegment,
  onDismissTooltip,
}) => {
  const categoriesWithData = items.filter(
    (item) =>
      item.checkoutsHistoricByMonth && item.checkoutsHistoricByMonth.length > 0,
  );

  const numRows = categoriesWithData.length;
  if (numRows === 0) {
    return (
      <View style={{ padding: 16 }}>
        <Text
          style={{ color: colours.idleText, fontSize: 13, fontStyle: "italic" }}
        >
          No checkout location history recorded.
        </Text>
      </View>
    );
  }

  // Calculate Relative Performance ratio for an item at a specific month:
  // (monthly checkouts at location / total monthly checkouts across system) / (item copies / total copies across system)
  const getEffectiveValue = (
    count: number,
    item: ChartData,
    month: string,
  ): number => {
    if (!relativePerformance) return count;

    const copies = item.count ?? 0;
    const copyShare = totalCopiesAll > 0 ? copies / totalCopiesAll : 0;
    const monthTotal = monthTotalsMap.get(month) ?? 0;
    const checkoutShare = monthTotal > 0 ? count / monthTotal : 0;

    if (copyShare <= 0 || checkoutShare <= 0) return 0;
    return checkoutShare / copyShare;
  };

  const rowMaxes = categoriesWithData.map((item) =>
    Math.max(
      0.0001,
      ...(item.checkoutsHistoricByMonth ?? []).map((mc) =>
        getEffectiveValue(mc.count, item, mc.month),
      ),
    ),
  );
  const globalMax = Math.max(0.0001, ...rowMaxes);

  const svgWidth = Math.max(
    containerWidth - 16,
    LEFT_PADDING + RIGHT_PADDING + 10,
  );
  const usableWidth = svgWidth - LEFT_PADDING - RIGHT_PADDING;
  const svgHeight =
    TOP_PADDING + numRows * (ROW_HEIGHT + ROW_GAP) - ROW_GAP + BOTTOM_PADDING;

  const getMonthX = (month: string): number => {
    const ms = monthToDate(month).getTime();
    return LEFT_PADDING + ((ms - rangeStartMs) / rangeTotalMs) * usableWidth;
  };

  const getMonthWidth = (month: string): number => {
    const startMs = monthToDate(month).getTime();
    const endMs = monthEndDate(month).getTime();
    return Math.max(1, ((endMs - startMs) / rangeTotalMs) * usableWidth);
  };

  const getSegmentHeight = (
    count: number,
    item: ChartData,
    month: string,
  ): number => {
    if (count === 0) return 0;
    const value = getEffectiveValue(count, item, month);
    return Math.max(1, (value / globalMax) * ROW_HEIGHT);
  };

  const getRowBaseline = (rowIdx: number): number =>
    TOP_PADDING + rowIdx * (ROW_HEIGHT + ROW_GAP) + ROW_HEIGHT;

  return (
    <svg
      width={svgWidth}
      height={svgHeight}
      style={{ overflow: "visible", display: "block" }}
      onMouseLeave={onDismissTooltip}
    >
      {/* Dismiss background */}
      <rect
        x={0}
        y={0}
        width={svgWidth}
        height={svgHeight}
        fill="transparent"
        onClick={onDismissTooltip}
      />

      {/* Column Headers for Filter Controls */}
      <text
        x={16}
        y={TOP_PADDING - 18}
        textAnchor="middle"
        fontSize={8}
        fill={colours.idleText}
        fontWeight="600"
      >
        EXCL
      </text>
      <text
        x={36}
        y={TOP_PADDING - 18}
        textAnchor="middle"
        fontSize={8}
        fill={colours.idleText}
        fontWeight="600"
      >
        ONLY
      </text>

      {/* Vertical year gridlines */}
      <g>
        {yearGridlines.map((line) => (
          <React.Fragment key={`grid-${line.year}`}>
            <line
              x1={line.x}
              y1={TOP_PADDING}
              x2={line.x}
              y2={svgHeight - BOTTOM_PADDING}
              stroke={colours.border}
              strokeWidth={1}
            />
            <text
              x={line.x}
              y={TOP_PADDING - 6}
              textAnchor="middle"
              fontSize={9}
              fill={colours.idleText}
            >
              {line.year}
            </text>
          </React.Fragment>
        ))}
      </g>

      {/* Category timeline rows */}
      {categoriesWithData.map((item, rowIdx) => {
        const baseline = getRowBaseline(rowIdx);
        const isNegExcluded = excludedLocations.has(item.category);
        const isPosIncluded = positiveLocations.has(item.category);
        const hasPosFilterActive = positiveLocations.size > 0;
        const color = item.color || getDefaultColor(item.category, colours);
        const label = truncateLabel(item.category);
        const controlY = baseline - ROW_HEIGHT / 2 - 8;

        return (
          <g key={`row-${item.category}-${rowIdx}`}>
            {/* Control 1: Negative Exclusion Checkbox at x=8 */}
            <g
              onClick={() => onToggleNegative(item.category)}
              style={{ cursor: "pointer" }}
            >
              <rect
                x={8}
                y={controlY}
                width={16}
                height={16}
                rx={3}
                fill={isNegExcluded ? colours.panelBackground : colours.primary}
                stroke={isNegExcluded ? colours.border : colours.primary}
                strokeWidth={1.5}
              />
              {!isNegExcluded && (
                <text
                  x={16}
                  y={controlY + 12}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight="bold"
                  fill="#fff"
                >
                  ✓
                </text>
              )}
            </g>

            {/* Control 2: Positive Filter (+) Button at x=28 */}
            <g
              onClick={() => onTogglePositive(item.category)}
              style={{ cursor: "pointer" }}
            >
              <rect
                x={28}
                y={controlY}
                width={16}
                height={16}
                rx={8}
                fill={isPosIncluded ? colours.primary : colours.panelBackground}
                stroke={isPosIncluded ? colours.primary : colours.border}
                strokeWidth={1.5}
              />
              <text
                x={36}
                y={controlY + 12}
                textAnchor="middle"
                fontSize={11}
                fontWeight="bold"
                fill={isPosIncluded ? "#fff" : colours.text}
              >
                +
              </text>
            </g>

            {/* Location Label (click toggles positive filter) */}
            <g
              onClick={() => onTogglePositive(item.category)}
              style={{ cursor: "pointer" }}
            >
              <text
                x={50}
                y={baseline - ROW_HEIGHT / 2 + 4}
                textAnchor="start"
                fontSize={11}
                fill={
                  isPosIncluded
                    ? colours.primary
                    : isNegExcluded
                      ? colours.idleText
                      : hasPosFilterActive
                        ? colours.idleText
                        : colours.text
                }
                fontWeight={
                  isPosIncluded ? "700" : isNegExcluded ? "400" : "600"
                }
                opacity={
                  isNegExcluded
                    ? 0.45
                    : hasPosFilterActive && !isPosIncluded
                      ? 0.6
                      : 1
                }
              >
                {label}
              </text>
            </g>

            {/* Month segments */}
            {sortedMonths.map((month) => {
              const count =
                item.checkoutsHistoricByMonth?.find((mc) => mc.month === month)
                  ?.count ?? 0;
              const segX = getMonthX(month);
              const segW = getMonthWidth(month);

              if (count === 0) {
                return (
                  <rect
                    key={`seg-${rowIdx}-${month}`}
                    x={segX}
                    y={baseline - 1}
                    width={segW}
                    height={1}
                    fill={colours.border}
                    opacity={isNegExcluded ? 0.3 : 1}
                  />
                );
              }

              const segHeight = getSegmentHeight(count, item, month);
              const segY = baseline - segHeight;
              const isDimmed =
                isNegExcluded || (hasPosFilterActive && !isPosIncluded);

              return (
                <rect
                  key={`seg-${rowIdx}-${month}`}
                  x={segX}
                  y={segY}
                  width={segW}
                  height={segHeight}
                  fill={color}
                  opacity={isDimmed ? 0.2 : 1}
                  style={{ cursor: "pointer" }}
                  onMouseEnter={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    onSelectSegment({
                      x: segX + segW / 2,
                      y: segY,
                      clientX: rect.left + rect.width / 2,
                      clientY: rect.top,
                      item,
                      month,
                      monthCount: count,
                      relativePerformance,
                      copyCount: item.count,
                      totalCopiesAll,
                      monthTotalAll: monthTotalsMap.get(month) ?? 0,
                      totalCheckoutsAll,
                    });
                  }}
                  onMouseMove={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    onSelectSegment({
                      x: segX + segW / 2,
                      y: segY,
                      clientX: rect.left + rect.width / 2,
                      clientY: rect.top,
                      item,
                      month,
                      monthCount: count,
                      relativePerformance,
                      copyCount: item.count,
                      totalCopiesAll,
                      monthTotalAll: monthTotalsMap.get(month) ?? 0,
                      totalCheckoutsAll,
                    });
                  }}
                />
              );
            })}
          </g>
        );
      })}
    </svg>
  );
};

const CheckoutLocationWithFiltering: React.FC<
  CheckoutLocationWithFilteringProps
> = ({
  chartSection,
  books,
  allCropBarcodes = [],
  activeBarcodeFilter = [],
  onBarcodeFilterChange,
  defaultMode = "barcode",
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const [historyMode, setHistoryMode] =
    useState<CheckoutHistoryMode>(defaultMode);
  const [relativePerformance, setRelativePerformance] = useState(false);
  const [minCopies, setMinCopies] = useState<number>(1);
  const [containerWidth, setContainerWidth] = useState(320);
  const [excludedLocations, setExcludedLocations] = useState<Set<string>>(
    new Set(),
  );
  const [positiveLocations, setPositiveLocations] = useState<Set<string>>(
    new Set(),
  );

  const [tooltip, setTooltip] = useState<{
    visible: boolean;
    x: number;
    y: number;
    clientX?: number;
    clientY?: number;
    item?: ChartData;
    month: string;
    monthCount: number;
    relativePerformance?: boolean;
    copyCount?: number;
    totalCopiesAll?: number;
    monthTotalAll?: number;
    totalCheckoutsAll?: number;
  }>({ visible: false, x: 0, y: 0, month: "", monthCount: 0 });

  const historyCounts = useMemo(() => {
    const list = books || [];
    let itemLoaded = 0;
    let titleLoaded = 0;
    let authorLoaded = 0;
    list.forEach((b) => {
      if (!b.deleted) {
        if (Array.isArray(b.checkoutHistory) && b.checkoutHistory.length > 0)
          itemLoaded++;
        if (
          Array.isArray(b.titleCheckoutHistory) &&
          b.titleCheckoutHistory.length > 0
        )
          titleLoaded++;
        if (
          Array.isArray(b.authorCheckoutHistory) &&
          b.authorCheckoutHistory.length > 0
        )
          authorLoaded++;
      }
    });
    return {
      itemLoaded,
      titleLoaded,
      authorLoaded,
      total: list.filter((b) => !b.deleted).length,
    };
  }, [books]);

  const rawAllItems = useMemo((): ChartData[] => {
    if (!books || books.length === 0) {
      return chartSection?.itemsByCategory ?? [];
    }

    const nonDeletedBooks = books.filter((b) => !b.deleted);
    if (nonDeletedBooks.length === 0) {
      return chartSection?.itemsByCategory ?? [];
    }

    type LocationStats = {
      totalCharges: number;
      monthCounts: Map<string, number>;
      bookSet: Set<string>;
    };

    const locationMap = new Map<string, LocationStats>();

    if (historyMode === "barcode") {
      nonDeletedBooks.forEach((book, bookIdx) => {
        const bookIdentifier =
          book.humeLibraryData?.item_barcode ||
          book._uniqueId ||
          `book-${bookIdx}`;

        const history = book.checkoutHistory;
        if (Array.isArray(history)) {
          history.forEach((entry) => {
            const rawLocation = entry.location;
            const location =
              typeof rawLocation === "string" && rawLocation.trim()
                ? rawLocation.trim()
                : "Unknown";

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
            if (book.humeLibraryData?.item_barcode) {
              locStat.bookSet.add(book.humeLibraryData.item_barcode);
            } else if (bookIdentifier) {
              locStat.bookSet.add(bookIdentifier);
            }
            locStat.monthCounts.set(
              entry.month,
              (locStat.monthCounts.get(entry.month) || 0) + count,
            );
          });
        }
      });
    } else if (historyMode === "title") {
      // Group books by normalized title
      const titleGroups = new Map<string, Book[]>();
      nonDeletedBooks.forEach((book) => {
        const titleKey = (book.Title || "").trim().toLowerCase();
        if (!titleKey) return;
        if (!titleGroups.has(titleKey)) {
          titleGroups.set(titleKey, []);
        }
        titleGroups.get(titleKey)!.push(book);
      });

      titleGroups.forEach((groupBooks) => {
        const bookWithHistory = groupBooks.find(
          (b) =>
            Array.isArray(b.titleCheckoutHistory) &&
            b.titleCheckoutHistory.length > 0,
        );
        const history = bookWithHistory?.titleCheckoutHistory;
        if (!Array.isArray(history) || history.length === 0) return;

        const groupBarcodes = groupBooks
          .map((b) => b.humeLibraryData?.item_barcode || b._uniqueId)
          .filter(Boolean) as string[];

        history.forEach((entry) => {
          const rawLocation = entry.location;
          const location =
            typeof rawLocation === "string" && rawLocation.trim()
              ? rawLocation.trim()
              : "Unknown";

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
          groupBarcodes.forEach((barcode) => locStat.bookSet.add(barcode));
          locStat.monthCounts.set(
            entry.month,
            (locStat.monthCounts.get(entry.month) || 0) + count,
          );
        });
      });
    } else if (historyMode === "author") {
      // Group books by normalized author
      const authorGroups = new Map<string, Book[]>();
      nonDeletedBooks.forEach((book) => {
        const authorKey = (book.Author || "").trim().toLowerCase();
        if (!authorKey) return;
        if (!authorGroups.has(authorKey)) {
          authorGroups.set(authorKey, []);
        }
        authorGroups.get(authorKey)!.push(book);
      });

      authorGroups.forEach((groupBooks) => {
        const bookWithHistory = groupBooks.find(
          (b) =>
            Array.isArray(b.authorCheckoutHistory) &&
            b.authorCheckoutHistory.length > 0,
        );
        const history = bookWithHistory?.authorCheckoutHistory;
        if (!Array.isArray(history) || history.length === 0) return;

        const groupBarcodes = groupBooks
          .map((b) => b.humeLibraryData?.item_barcode || b._uniqueId)
          .filter(Boolean) as string[];

        history.forEach((entry) => {
          const rawLocation = entry.location;
          const location =
            typeof rawLocation === "string" && rawLocation.trim()
              ? rawLocation.trim()
              : "Unknown";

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
          groupBarcodes.forEach((barcode) => locStat.bookSet.add(barcode));
          locStat.monthCounts.set(
            entry.month,
            (locStat.monthCounts.get(entry.month) || 0) + count,
          );
        });
      });
    }

    if (locationMap.size === 0) {
      if (historyMode === "barcode" && chartSection?.itemsByCategory) {
        return chartSection.itemsByCategory;
      }
      return [];
    }

    return Array.from(locationMap.entries())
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
  }, [books, historyMode, chartSection?.itemsByCategory]);

  // If activeBarcodeFilter is cleared externally (e.g. from header or table), sync state
  useEffect(() => {
    if (!activeBarcodeFilter || activeBarcodeFilter.length === 0) {
      setExcludedLocations(new Set());
      setPositiveLocations(new Set());
    }
  }, [activeBarcodeFilter]);

  // All known barcodes from the crop
  const allKnownBarcodes = useMemo(() => {
    if (allCropBarcodes && allCropBarcodes.length > 0) {
      return allCropBarcodes;
    }
    const set = new Set<string>();
    rawAllItems.forEach((item) => {
      (item.itemBarcodes ?? []).forEach((b) => set.add(b));
    });
    return Array.from(set);
  }, [allCropBarcodes, rawAllItems]);

  // Filter items by minimum copies threshold
  const filteredAllItems = useMemo(() => {
    if (minCopies <= 1) return rawAllItems;
    return rawAllItems.filter((item) => (item.count || 0) >= minCopies);
  }, [rawAllItems, minCopies]);

  // Pre-calculate system-wide total copies strictly across the INCLUDED dataset
  const totalCopiesAll = useMemo(() => {
    return filteredAllItems.reduce((sum, item) => sum + (item.count || 0), 0);
  }, [filteredAllItems]);

  // Pre-calculate system-wide total lifetime checkouts strictly across the INCLUDED dataset
  const totalCheckoutsAll = useMemo(() => {
    return filteredAllItems.reduce(
      (sum, item) => sum + (item.totalCharges || 0),
      0,
    );
  }, [filteredAllItems]);

  // Pre-calculate month totals map across INCLUDED locations in the dataset
  const monthTotalsMap = useMemo(() => {
    const map = new Map<string, number>();
    filteredAllItems.forEach((item) => {
      (item.checkoutsHistoricByMonth ?? []).forEach((mc) => {
        map.set(mc.month, (map.get(mc.month) ?? 0) + mc.count);
      });
    });
    return map;
  }, [filteredAllItems]);

  // Extract all unique months across active filtered items
  const sortedMonths = useMemo(() => {
    const allMonths = new Set<string>();
    filteredAllItems.forEach((item) => {
      (item.checkoutsHistoricByMonth ?? []).forEach((mc) =>
        allMonths.add(mc.month),
      );
    });
    return Array.from(allMonths).sort();
  }, [filteredAllItems]);

  const hasData =
    Boolean(chartSection) &&
    filteredAllItems.length > 0 &&
    sortedMonths.length > 0;

  const rangeStartMs = useMemo(() => {
    if (!hasData) return 0;
    return monthToDate(sortedMonths[0]).getTime();
  }, [hasData, sortedMonths]);

  const rangeEndMs = useMemo(() => {
    if (!hasData) return 0;
    return monthEndDate(sortedMonths[sortedMonths.length - 1]).getTime();
  }, [hasData, sortedMonths]);

  const rangeTotalMs = Math.max(1, rangeEndMs - rangeStartMs);

  const svgWidth = Math.max(
    containerWidth - 16,
    LEFT_PADDING + RIGHT_PADDING + 10,
  );
  const usableWidth = svgWidth - LEFT_PADDING - RIGHT_PADDING;

  // Year gridlines across January 1st of every calendar year
  const yearGridlines = useMemo(() => {
    if (!hasData) return [];
    const lines: Array<{ x: number; year: number }> = [];
    const startYear = monthToDate(sortedMonths[0]).getFullYear();
    const endYear = monthEndDate(
      sortedMonths[sortedMonths.length - 1],
    ).getFullYear();
    for (let year = startYear; year <= endYear; year++) {
      const janDate = new Date(year, 0, 1);
      if (janDate.getTime() < rangeStartMs || janDate.getTime() > rangeEndMs)
        continue;
      const x =
        LEFT_PADDING +
        ((janDate.getTime() - rangeStartMs) / rangeTotalMs) * usableWidth;
      lines.push({ x, year });
    }
    return lines;
  }, [
    hasData,
    sortedMonths,
    rangeStartMs,
    rangeEndMs,
    rangeTotalMs,
    usableWidth,
  ]);

  // Helper to recompute allowed barcodes based on both positive and negative sets
  const applyCombinedFilters = (
    nextExcluded: Set<string>,
    nextPositive: Set<string>,
  ) => {
    if (!onBarcodeFilterChange) return;

    if (nextExcluded.size === 0 && nextPositive.size === 0) {
      onBarcodeFilterChange([]);
      return;
    }

    // Determine baseline barcodes: if positive filter is active, only include items from positive locations
    let baseBarcodes: Set<string>;
    if (nextPositive.size > 0) {
      baseBarcodes = new Set<string>();
      rawAllItems.forEach((item) => {
        if (nextPositive.has(item.category)) {
          (item.itemBarcodes ?? []).forEach((b) => baseBarcodes.add(b));
        }
      });
    } else {
      baseBarcodes = new Set<string>(allKnownBarcodes);
    }

    // Subtract barcodes from negatively excluded locations
    if (nextExcluded.size > 0) {
      const excludedBarcodes = new Set<string>();
      rawAllItems.forEach((item) => {
        if (nextExcluded.has(item.category)) {
          (item.itemBarcodes ?? []).forEach((b) => excludedBarcodes.add(b));
        }
      });
      excludedBarcodes.forEach((b) => baseBarcodes.delete(b));
    }

    const allowed = Array.from(baseBarcodes);
    onBarcodeFilterChange(
      allowed.length > 0 ? allowed : ["__NO_MATCHING_ITEMS__"],
    );
  };

  // Toggle negative filter (include / exclude items with checkouts at location)
  const handleToggleNegative = (location: string) => {
    const nextExcluded = new Set(excludedLocations);
    if (nextExcluded.has(location)) {
      nextExcluded.delete(location);
    } else {
      nextExcluded.add(location);
    }
    setExcludedLocations(nextExcluded);
    setTooltip((t) => ({ ...t, visible: false }));
    applyCombinedFilters(nextExcluded, positiveLocations);
  };

  // Toggle positive filter (only include items with checkouts at location)
  const handleTogglePositive = (location: string) => {
    const nextPositive = new Set(positiveLocations);
    if (nextPositive.has(location)) {
      nextPositive.delete(location);
    } else {
      nextPositive.add(location);
    }
    setPositiveLocations(nextPositive);
    setTooltip((t) => ({ ...t, visible: false }));
    applyCombinedFilters(excludedLocations, nextPositive);
  };

  const handleSelectAll = () => {
    setExcludedLocations(new Set());
    setTooltip((t) => ({ ...t, visible: false }));
    applyCombinedFilters(new Set(), positiveLocations);
  };

  const handleClearExclusions = () => {
    const allLocs = new Set(rawAllItems.map((i) => i.category));
    setExcludedLocations(allLocs);
    setTooltip((t) => ({ ...t, visible: false }));
    applyCombinedFilters(allLocs, positiveLocations);
  };

  const handleClearPositive = () => {
    setPositiveLocations(new Set());
    setTooltip((t) => ({ ...t, visible: false }));
    applyCombinedFilters(excludedLocations, new Set());
  };

  const handleResetAll = () => {
    setExcludedLocations(new Set());
    setPositiveLocations(new Set());
    setTooltip((t) => ({ ...t, visible: false }));
    onBarcodeFilterChange?.([]);
  };

  const activeLocationCount = rawAllItems.length - excludedLocations.size;

  const emptyMessage = useMemo(() => {
    if (
      minCopies > 1 &&
      rawAllItems.length > 0 &&
      filteredAllItems.length === 0
    ) {
      return `No locations match the minimum ${minCopies} copies threshold.`;
    }
    if (historyMode === "title") {
      return historyCounts.titleLoaded === 0
        ? "No title checkout history loaded. Use 'Title History' in the header to fetch checkout history for titles."
        : "No title checkout location history available.";
    }
    if (historyMode === "author") {
      return historyCounts.authorLoaded === 0
        ? "No author checkout history loaded. Use 'Author History' in the header to fetch checkout history for authors."
        : "No author checkout location history available.";
    }
    return historyCounts.itemLoaded === 0
      ? "No item checkout history loaded. Use 'Item History' in the header to fetch checkout history for items."
      : "No checkout location history available.";
  }, [
    minCopies,
    rawAllItems.length,
    filteredAllItems.length,
    historyMode,
    historyCounts,
  ]);

  const handleSelectSegment = (info: {
    x: number;
    y: number;
    clientX: number;
    clientY: number;
    item: ChartData;
    month: string;
    monthCount: number;
    relativePerformance?: boolean;
    copyCount?: number;
    totalCopiesAll?: number;
    monthTotalAll?: number;
    totalCheckoutsAll?: number;
  }) => {
    setTooltip({
      visible: true,
      x: info.x,
      y: info.y,
      clientX: info.clientX,
      clientY: info.clientY,
      item: info.item,
      month: info.month,
      monthCount: info.monthCount,
      relativePerformance: info.relativePerformance,
      copyCount: info.copyCount,
      totalCopiesAll: info.totalCopiesAll,
      monthTotalAll: info.monthTotalAll,
      totalCheckoutsAll: info.totalCheckoutsAll,
    });
  };

  return (
    <View
      style={themedStyles.container}
      onLayout={(e) => setContainerWidth(e.nativeEvent.layout.width)}
    >
      {/* Top Toolbar Controls */}
      <View style={themedStyles.toolbarRow}>
        {/* History Mode Switcher */}
        <View style={themedStyles.modeSelectorGroup}>
          <Text style={themedStyles.modeSelectorLabel}>History:</Text>
          <View style={themedStyles.modePillsRow}>
            {(
              [
                {
                  key: "barcode",
                  label: "Item",
                  count: historyCounts.itemLoaded,
                },
                {
                  key: "title",
                  label: "Title",
                  count: historyCounts.titleLoaded,
                },
                {
                  key: "author",
                  label: "Author",
                  count: historyCounts.authorLoaded,
                },
              ] as const
            ).map((tab) => {
              const isSelected = historyMode === tab.key;
              return (
                <TouchableOpacity
                  key={`history-mode-${tab.key}`}
                  style={[
                    themedStyles.modePill,
                    isSelected && themedStyles.modePillActive,
                  ]}
                  onPress={() => {
                    setHistoryMode(tab.key);
                    setTooltip((t) => ({ ...t, visible: false }));
                  }}
                  accessibilityLabel={`Display ${tab.label} checkout history`}
                >
                  <Text
                    style={[
                      themedStyles.modePillText,
                      isSelected && themedStyles.modePillTextActive,
                    ]}
                  >
                    {tab.label}
                    {historyCounts.total > 0 ? ` (${tab.count})` : ""}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {hasData && (
          <>
            {/* Quick Selection Actions */}
            <View style={themedStyles.quickActionsGroup}>
              <Text style={themedStyles.locationsCountText}>
                Locations ({activeLocationCount}/{rawAllItems.length}
                {positiveLocations.size > 0
                  ? ` • ${positiveLocations.size} only`
                  : ""}
                ):
              </Text>
              <TouchableOpacity
                onPress={handleSelectAll}
                style={themedStyles.quickActionBtn}
              >
                <Text style={themedStyles.quickActionText}>Select All</Text>
              </TouchableOpacity>
              {positiveLocations.size > 0 ? (
                <TouchableOpacity
                  onPress={handleClearPositive}
                  style={[
                    themedStyles.quickActionBtn,
                    themedStyles.quickActionBtnActive,
                  ]}
                >
                  <Text style={themedStyles.quickActionTextActive}>
                    Clear Only ({positiveLocations.size})
                  </Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  onPress={handleClearExclusions}
                  style={themedStyles.quickActionBtn}
                >
                  <Text style={themedStyles.quickActionText}>Excl All</Text>
                </TouchableOpacity>
              )}
              {(excludedLocations.size > 0 || positiveLocations.size > 0) && (
                <TouchableOpacity
                  onPress={handleResetAll}
                  style={themedStyles.quickActionBtn}
                >
                  <Text style={themedStyles.quickActionText}>Reset</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Relative performance toggle */}
            <TouchableOpacity
              style={themedStyles.checkboxContainer}
              onPress={() => {
                setRelativePerformance(!relativePerformance);
                setTooltip((t) => ({ ...t, visible: false }));
              }}
              accessibilityLabel={
                relativePerformance
                  ? "Disable relative performance"
                  : "Compare location share of checkouts to share of copies"
              }
            >
              <View
                style={[
                  themedStyles.checkbox,
                  relativePerformance && themedStyles.checkboxChecked,
                ]}
              >
                {relativePerformance && (
                  <Text style={themedStyles.checkboxIcon}>✓</Text>
                )}
              </View>
              <Text style={themedStyles.checkboxLabel}>
                Relative performance
              </Text>
            </TouchableOpacity>

            {/* Minimum Copies Filter Pills */}
            <View style={themedStyles.minCopiesGroup}>
              <Text style={themedStyles.minCopiesLabel}>Min copies:</Text>
              <View style={themedStyles.minCopiesPillsRow}>
                {[1, 2, 3, 5, 10, 50, 100].map((val) => {
                  const isSelected = minCopies === val;
                  return (
                    <TouchableOpacity
                      key={`min-copies-${val}`}
                      style={[
                        themedStyles.minCopiesPill,
                        isSelected && themedStyles.minCopiesPillActive,
                      ]}
                      onPress={() => {
                        setMinCopies(val);
                        setTooltip((t) => ({ ...t, visible: false }));
                      }}
                      accessibilityLabel={`Filter locations with at least ${val} copies`}
                    >
                      <Text
                        style={[
                          themedStyles.minCopiesPillText,
                          isSelected && themedStyles.minCopiesPillTextActive,
                        ]}
                      >
                        {val === 100 ? "100+" : val}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </>
        )}
      </View>

      {!hasData ? (
        <View style={themedStyles.emptyContainer}>
          <Text style={themedStyles.emptyText}>{emptyMessage}</Text>
        </View>
      ) : (
        /* Chart Canvas Area */
        <View style={{ position: "relative" }}>
          <TimelineSvg
            items={filteredAllItems}
            sortedMonths={sortedMonths}
            rangeStartMs={rangeStartMs}
            rangeTotalMs={rangeTotalMs}
            yearGridlines={yearGridlines}
            relativePerformance={relativePerformance}
            totalCopiesAll={totalCopiesAll}
            monthTotalsMap={monthTotalsMap}
            totalCheckoutsAll={totalCheckoutsAll}
            containerWidth={containerWidth}
            colours={colours}
            excludedLocations={excludedLocations}
            positiveLocations={positiveLocations}
            onToggleNegative={handleToggleNegative}
            onTogglePositive={handleTogglePositive}
            onSelectSegment={handleSelectSegment}
            onDismissTooltip={() =>
              setTooltip((t) => ({ ...t, visible: false }))
            }
          />

          {/* Floating Tooltip via ReactDOM Portal */}
          {tooltip.visible &&
            tooltip.item &&
            typeof document !== "undefined" &&
            ReactDOM.createPortal(
              (() => {
                const tooltipWidth = 260;
                const tooltipHeight = 180;
                const margin = 12;
                let left = (tooltip.clientX ?? 0) - tooltipWidth / 2;
                if (left < margin) left = margin;
                else if (left + tooltipWidth > window.innerWidth - margin)
                  left = window.innerWidth - tooltipWidth - margin;

                let top = (tooltip.clientY ?? 0) - tooltipHeight - 12;
                if (top < margin) top = (tooltip.clientY ?? 0) + 24;

                return (
                  <div
                    style={{
                      position: "fixed",
                      left: `${left}px`,
                      top: `${top}px`,
                      width: `${tooltipWidth}px`,
                      zIndex: 99999,
                      pointerEvents: "none",
                    }}
                  >
                    <ActivityWithCheckoutsTooltip
                      item={tooltip.item}
                      month={tooltip.month}
                      monthCount={tooltip.monthCount}
                      relativePerformance={tooltip.relativePerformance}
                      copyCount={tooltip.copyCount}
                      totalCopiesAll={tooltip.totalCopiesAll}
                      monthTotalAll={tooltip.monthTotalAll}
                      totalCheckoutsAll={tooltip.totalCheckoutsAll}
                    />
                  </div>
                );
              })(),
              document.body,
            )}
        </View>
      )}
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      flex: 1,
      paddingHorizontal: 8,
      paddingVertical: 8,
    },
    emptyContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: 32,
    },
    emptyText: {
      color: colours.idleText,
      textAlign: "center",
      fontSize: 14,
    },
    toolbarRow: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 16,
      paddingVertical: 6,
      paddingHorizontal: 4,
      marginBottom: 8,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    modeSelectorGroup: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    modeSelectorLabel: {
      fontSize: 12,
      fontWeight: "700",
      color: colours.text,
    },
    modePillsRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    modePill: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
      alignItems: "center",
      justifyContent: "center",
    },
    modePillActive: {
      backgroundColor: colours.primary,
      borderColor: colours.primary,
    },
    modePillText: {
      fontSize: 11,
      fontWeight: "600",
      color: colours.text,
    },
    modePillTextActive: {
      color: "#fff",
    },
    quickActionsGroup: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    locationsCountText: {
      fontSize: 12,
      fontWeight: "700",
      color: colours.text,
    },
    quickActionBtn: {
      paddingVertical: 2,
      paddingHorizontal: 6,
      borderRadius: 4,
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
    },
    quickActionBtnActive: {
      backgroundColor: colours.primary,
      borderColor: colours.primary,
    },
    quickActionText: {
      fontSize: 11,
      fontWeight: "600",
      color: colours.primary,
    },
    quickActionTextActive: {
      fontSize: 11,
      fontWeight: "600",
      color: "#fff",
    },
    checkboxContainer: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 2,
    },
    checkbox: {
      width: 16,
      height: 16,
      borderRadius: 3,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
      marginRight: 8,
      justifyContent: "center",
      alignItems: "center",
    },
    checkboxChecked: {
      backgroundColor: colours.primary,
      borderColor: colours.primary,
    },
    checkboxIcon: {
      color: "#fff",
      fontSize: 10,
      fontWeight: "bold",
    },
    checkboxLabel: {
      fontSize: 12,
      color: colours.text,
      fontWeight: "500",
    },
    minCopiesGroup: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    minCopiesLabel: {
      fontSize: 12,
      fontWeight: "500",
      color: colours.text,
    },
    minCopiesPillsRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    minCopiesPill: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
      minWidth: 24,
      alignItems: "center",
      justifyContent: "center",
    },
    minCopiesPillActive: {
      backgroundColor: colours.primary,
      borderColor: colours.primary,
    },
    minCopiesPillText: {
      fontSize: 11,
      fontWeight: "600",
      color: colours.text,
    },
    minCopiesPillTextActive: {
      color: "#fff",
    },
  });

export default CheckoutLocationWithFiltering;
