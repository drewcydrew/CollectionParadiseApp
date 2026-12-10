import React, { useMemo, useState } from "react";
// @ts-ignore - react-dom types may not be declared; package is present at runtime
import ReactDOM from "react-dom";
import {
  View,
  StyleSheet,
  Text,
  TouchableOpacity,
  ScrollView,
} from "react-native";
import {
  ChartData,
  ChartSection,
  LibraryLocationGroup,
} from "../../types/types";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { getDefaultColor } from "./BarChartTypes";
import ActivityWithCheckoutsTooltip from "./ActivityWithCheckoutsTooltip";

interface CheckoutLocationChartProps {
  chartSection?: ChartSection | null;
}

const ROW_HEIGHT = 34;
const ROW_GAP = 10;
const LEFT_PADDING = 130;
const RIGHT_PADDING = 12;
const TOP_PADDING = 40;
const BOTTOM_PADDING = 16;
const MAX_LABEL_LEN = 18;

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
  libraryCopyCount?: number;
  totalCopiesAll: number;
  monthTotalsMap: Map<string, number>;
  totalCheckoutsAll: number;
  containerWidth: number;
  colours: typeof lightColours;
  homeLibraryLabel?: string;
  onSelectSegment: (info: {
    x: number;
    y: number;
    clientX: number;
    clientY: number;
    item: ChartData;
    month: string;
    monthCount: number;
    homeLibrary?: string;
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
  libraryCopyCount,
  totalCopiesAll,
  monthTotalsMap,
  totalCheckoutsAll,
  containerWidth,
  colours,
  homeLibraryLabel,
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
          No checkouts recorded for this library.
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

    const copies = libraryCopyCount ?? item.count ?? 0;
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
    // @ts-ignore
    <svg
      width={svgWidth}
      height={svgHeight}
      style={{ display: "block" }}
      onMouseLeave={onDismissTooltip}
    >
      {/* Vertical year gridlines */}
      {yearGridlines.map((line) => (
        // @ts-ignore
        <React.Fragment key={`grid-${line.year}`}>
          {/* @ts-ignore */}
          <line
            x1={line.x}
            y1={TOP_PADDING}
            x2={line.x}
            y2={svgHeight - BOTTOM_PADDING}
            stroke={colours.border}
            strokeWidth={1}
          />
          {/* @ts-ignore */}
          <text
            x={line.x}
            y={TOP_PADDING - 6}
            textAnchor="middle"
            fontSize={9}
            fill={colours.idleText}
          >
            {line.year}
            {/* @ts-ignore */}
          </text>
        </React.Fragment>
      ))}

      {/* Category timeline rows */}
      {categoriesWithData.map((item, rowIdx) => {
        const baseline = getRowBaseline(rowIdx);
        const color = item.color || getDefaultColor(item.category, colours);
        const label = truncateLabel(item.category);

        return (
          // @ts-ignore
          <g key={`row-${item.category}-${rowIdx}`}>
            {/* Checkout station location label */}
            {/* @ts-ignore */}
            <text
              x={LEFT_PADDING - 8}
              y={baseline - ROW_HEIGHT / 2}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize={11}
              fill={colours.text}
              fontWeight="500"
            >
              {label}
              {/* @ts-ignore */}
            </text>

            {/* Month segments */}
            {sortedMonths.map((month) => {
              const count =
                item.checkoutsHistoricByMonth?.find((mc) => mc.month === month)
                  ?.count ?? 0;
              const segX = getMonthX(month);
              const segW = getMonthWidth(month);

              if (count === 0) {
                return (
                  // @ts-ignore
                  <rect
                    key={`seg-${rowIdx}-${month}`}
                    x={segX}
                    y={baseline - 1}
                    width={segW}
                    height={1}
                    fill={colours.border}
                  />
                );
              }

              const segHeight = getSegmentHeight(count, item, month);
              const segY = baseline - segHeight;

              return (
                // @ts-ignore
                <rect
                  key={`seg-${rowIdx}-${month}`}
                  x={segX}
                  y={segY}
                  width={segW}
                  height={segHeight}
                  fill={color}
                  style={{ cursor: "pointer" }}
                  onMouseEnter={(e: any) =>
                    onSelectSegment({
                      x: segX + segW / 2,
                      y: segY,
                      clientX: e.nativeEvent.clientX,
                      clientY: e.nativeEvent.clientY,
                      item,
                      month,
                      monthCount: count,
                      homeLibrary: homeLibraryLabel,
                      relativePerformance,
                      copyCount: libraryCopyCount ?? item.count,
                      totalCopiesAll,
                      monthTotalAll: monthTotalsMap.get(month) ?? 0,
                      totalCheckoutsAll,
                    })
                  }
                />
              );
            })}
            {/* @ts-ignore */}
          </g>
        );
      })}
      {/* @ts-ignore */}
    </svg>
  );
};

const CheckoutLocationChart: React.FC<CheckoutLocationChartProps> = ({
  chartSection,
}) => {
  const { colours } = useTheme();
  const chartStyles = styles(colours);

  const [groupByLibrary, setGroupByLibrary] = useState(false);
  const [relativePerformance, setRelativePerformance] = useState(false);
  const [minCopies, setMinCopies] = useState<number>(1);
  const [containerWidth, setContainerWidth] = useState(320);

  const [tooltip, setTooltip] = useState<{
    visible: boolean;
    x: number;
    y: number;
    clientX: number;
    clientY: number;
    item?: ChartData;
    month: string;
    monthCount: number;
    homeLibrary?: string;
    relativePerformance?: boolean;
    copyCount?: number;
    totalCopiesAll?: number;
    monthTotalAll?: number;
    totalCheckoutsAll?: number;
  }>({
    visible: false,
    x: 0,
    y: 0,
    clientX: 0,
    clientY: 0,
    month: "",
    monthCount: 0,
  });

  const rawAllItems = chartSection?.itemsByCategory ?? [];
  const rawLibraryGroups: LibraryLocationGroup[] =
    chartSection?.libraryGroups ?? [];

  // Filter items and library groups by minimum copies threshold
  const filteredAllItems = useMemo(() => {
    if (minCopies <= 1) return rawAllItems;
    return rawAllItems.filter((item) => (item.count || 0) >= minCopies);
  }, [rawAllItems, minCopies]);

  const filteredLibraryGroups = useMemo(() => {
    if (minCopies <= 1) return rawLibraryGroups;
    return rawLibraryGroups.filter((group) => group.bookCount >= minCopies);
  }, [rawLibraryGroups, minCopies]);

  // Pre-calculate system-wide total copies strictly across the INCLUDED dataset
  const totalCopiesAll = useMemo(() => {
    if (groupByLibrary) {
      return filteredLibraryGroups.reduce((sum, g) => sum + g.bookCount, 0);
    }
    return filteredAllItems.reduce((sum, item) => sum + (item.count || 0), 0);
  }, [groupByLibrary, filteredLibraryGroups, filteredAllItems]);

  // Pre-calculate system-wide total lifetime checkouts strictly across the INCLUDED dataset
  const totalCheckoutsAll = useMemo(() => {
    if (groupByLibrary) {
      return filteredLibraryGroups.reduce(
        (sum, g) =>
          sum +
          g.locations.reduce(
            (locSum, loc) => locSum + (loc.totalCharges || 0),
            0,
          ),
        0,
      );
    }
    return filteredAllItems.reduce(
      (sum, item) => sum + (item.totalCharges || 0),
      0,
    );
  }, [groupByLibrary, filteredLibraryGroups, filteredAllItems]);

  // Pre-calculate month totals map across INCLUDED locations/groups in the dataset
  const monthTotalsMap = useMemo(() => {
    const map = new Map<string, number>();
    if (groupByLibrary) {
      filteredLibraryGroups.forEach((group) => {
        group.locations.forEach((loc) => {
          (loc.checkoutsHistoricByMonth ?? []).forEach((mc) => {
            map.set(mc.month, (map.get(mc.month) ?? 0) + mc.count);
          });
        });
      });
    } else {
      filteredAllItems.forEach((item) => {
        (item.checkoutsHistoricByMonth ?? []).forEach((mc) => {
          map.set(mc.month, (map.get(mc.month) ?? 0) + mc.count);
        });
      });
    }
    return map;
  }, [groupByLibrary, filteredLibraryGroups, filteredAllItems]);

  // Extract all unique months across active filtered items/groups
  const sortedMonths = useMemo(() => {
    const allMonths = new Set<string>();
    if (groupByLibrary) {
      filteredLibraryGroups.forEach((group) => {
        group.locations.forEach((loc) => {
          (loc.checkoutsHistoricByMonth ?? []).forEach((mc) =>
            allMonths.add(mc.month),
          );
        });
      });
    } else {
      filteredAllItems.forEach((item) => {
        (item.checkoutsHistoricByMonth ?? []).forEach((mc) =>
          allMonths.add(mc.month),
        );
      });
    }
    return Array.from(allMonths).sort();
  }, [groupByLibrary, filteredLibraryGroups, filteredAllItems]);

  const hasData =
    Boolean(chartSection) &&
    (groupByLibrary
      ? filteredLibraryGroups.length > 0
      : filteredAllItems.length > 0) &&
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

  if (!hasData) {
    return (
      <View style={chartStyles.emptyContainer}>
        <Text style={chartStyles.emptyText}>
          {minCopies > 1
            ? `No libraries or locations match the minimum ${minCopies} copies threshold.`
            : "No checkout location history available."}
        </Text>
      </View>
    );
  }

  // Returns position for a portal tooltip using viewport (fixed) coordinates.
  // Tooltip is centred horizontally on the cursor and placed above it, flipping
  // below if too close to the top edge. All values clamped to the visible viewport.
  const getFixedTooltipPosition = (clientX: number, clientY: number) => {
    const tooltipWidth = 300;
    const estimatedHeight = 260;
    const margin = 12;
    const vw = typeof window !== "undefined" ? window.innerWidth : 1000;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    let left = clientX - tooltipWidth / 2;
    if (left < margin) left = margin;
    if (left + tooltipWidth > vw - margin) left = vw - tooltipWidth - margin;
    let top = clientY - estimatedHeight - 16;
    if (top < margin) top = clientY + 20;
    if (top + estimatedHeight > vh - margin)
      top = vh - estimatedHeight - margin;
    return { left, top, width: tooltipWidth };
  };

  const handleSelectSegment = (info: {
    x: number;
    y: number;
    clientX: number;
    clientY: number;
    item: ChartData;
    month: string;
    monthCount: number;
    homeLibrary?: string;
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
      homeLibrary: info.homeLibrary,
      relativePerformance: info.relativePerformance,
      copyCount: info.copyCount,
      totalCopiesAll: info.totalCopiesAll,
      monthTotalAll: info.monthTotalAll,
      totalCheckoutsAll: info.totalCheckoutsAll,
    });
  };

  return (
    <View
      style={chartStyles.container}
      onLayout={(e) => setContainerWidth(e.nativeEvent.layout.width)}
    >
      {/* Top Toolbar Controls */}
      <View style={chartStyles.toolbarRow}>
        {/* Group by Library checkbox - only show when library groups exist in data */}
        {rawLibraryGroups.length > 0 && (
          <TouchableOpacity
            style={chartStyles.checkboxContainer}
            onPress={() => {
              setGroupByLibrary(!groupByLibrary);
              setTooltip((t) => ({ ...t, visible: false }));
            }}
            accessibilityLabel={
              groupByLibrary
                ? "Disable group by library"
                : "Group checkouts by holding library"
            }
          >
            <View
              style={[
                chartStyles.checkbox,
                groupByLibrary && chartStyles.checkboxChecked,
              ]}
            >
              {groupByLibrary && (
                <Text style={chartStyles.checkboxIcon}>✓</Text>
              )}
            </View>
            <Text style={chartStyles.checkboxLabel}>Group by library</Text>
          </TouchableOpacity>
        )}

        {/* Relative performance toggle */}
        <TouchableOpacity
          style={chartStyles.checkboxContainer}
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
              chartStyles.checkbox,
              relativePerformance && chartStyles.checkboxChecked,
            ]}
          >
            {relativePerformance && (
              <Text style={chartStyles.checkboxIcon}>✓</Text>
            )}
          </View>
          <Text style={chartStyles.checkboxLabel}>Relative performance</Text>
        </TouchableOpacity>

        {/* Minimum Copies Filter Pills */}
        <View style={chartStyles.minCopiesGroup}>
          <Text style={chartStyles.minCopiesLabel}>Min copies:</Text>
          <View style={chartStyles.minCopiesPillsRow}>
            {[1, 2, 3, 5, 10, 50, 100].map((val) => {
              const isSelected = minCopies === val;
              return (
                <TouchableOpacity
                  key={`min-copies-${val}`}
                  style={[
                    chartStyles.minCopiesPill,
                    isSelected && chartStyles.minCopiesPillActive,
                  ]}
                  onPress={() => {
                    setMinCopies(val);
                    setTooltip((t) => ({ ...t, visible: false }));
                  }}
                  accessibilityLabel={`Filter libraries with at least ${val} copies`}
                >
                  <Text
                    style={[
                      chartStyles.minCopiesPillText,
                      isSelected && chartStyles.minCopiesPillTextActive,
                    ]}
                  >
                    {val === 100 ? "100+" : val}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>

      {/* Chart Canvas Area */}
      <View style={{ position: "relative" }}>
        {groupByLibrary && filteredLibraryGroups.length > 0 ? (
          <View style={chartStyles.groupedList}>
            {filteredLibraryGroups.map((group) => (
              <View
                key={`lib-group-${group.homeLibrary}`}
                style={chartStyles.groupCard}
              >
                {/* Home Library Header */}
                <View style={chartStyles.groupHeader}>
                  <View style={chartStyles.groupTitleWrap}>
                    <Text style={chartStyles.groupTitleText}>
                      Holding Library: {group.homeLibrary}
                    </Text>
                    <Text style={chartStyles.groupSubtitleText}>
                      {group.bookCount} item{group.bookCount === 1 ? "" : "s"} •{" "}
                      {group.totalCharges.toLocaleString()} total checkout
                      {group.totalCharges === 1 ? "" : "s"}
                      {relativePerformance &&
                      totalCopiesAll > 0 &&
                      totalCheckoutsAll > 0
                        ? ` • ${(group.totalCharges / totalCheckoutsAll / (group.bookCount / totalCopiesAll)).toFixed(2)}x rel. use`
                        : ""}
                    </Text>
                  </View>
                </View>

                {/* Sub-chart of checkout stations for this holding library */}
                <TimelineSvg
                  items={group.locations}
                  sortedMonths={sortedMonths}
                  rangeStartMs={rangeStartMs}
                  rangeTotalMs={rangeTotalMs}
                  yearGridlines={yearGridlines}
                  relativePerformance={relativePerformance}
                  libraryCopyCount={group.bookCount}
                  totalCopiesAll={totalCopiesAll}
                  monthTotalsMap={monthTotalsMap}
                  totalCheckoutsAll={totalCheckoutsAll}
                  containerWidth={containerWidth}
                  colours={colours}
                  homeLibraryLabel={group.homeLibrary}
                  onSelectSegment={handleSelectSegment}
                  onDismissTooltip={() =>
                    setTooltip((t) => ({ ...t, visible: false }))
                  }
                />
              </View>
            ))}
          </View>
        ) : (
          /* Flat unified timeline across all locations */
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
            onSelectSegment={handleSelectSegment}
            onDismissTooltip={() =>
              setTooltip((t) => ({ ...t, visible: false }))
            }
          />
        )}

        {/* Floating Tooltip rendered via portal directly into document.body */}
        {tooltip.visible &&
          tooltip.item &&
          typeof document !== "undefined" &&
          (() => {
            const pos = getFixedTooltipPosition(
              tooltip.clientX,
              tooltip.clientY,
            );
            return ReactDOM.createPortal(
              <div
                style={{
                  position: "fixed",
                  left: pos.left,
                  top: pos.top,
                  width: pos.width,
                  zIndex: 9999,
                  pointerEvents: "none",
                }}
              >
                <ActivityWithCheckoutsTooltip
                  item={tooltip.item}
                  month={tooltip.month}
                  monthCount={tooltip.monthCount}
                  homeLibrary={tooltip.homeLibrary}
                  relativePerformance={tooltip.relativePerformance}
                  copyCount={tooltip.copyCount}
                  totalCopiesAll={tooltip.totalCopiesAll}
                  monthTotalAll={tooltip.monthTotalAll}
                  totalCheckoutsAll={tooltip.totalCheckoutsAll}
                />
              </div>,
              document.body,
            );
          })()}
      </View>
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
    groupedList: {
      gap: 16,
    },
    groupCard: {
      backgroundColor: colours.background,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      overflow: "hidden",
      paddingBottom: 6,
    },
    groupHeader: {
      backgroundColor: colours.panelBackground,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    groupTitleWrap: {
      gap: 2,
    },
    groupTitleText: {
      fontSize: 13,
      fontWeight: "700",
      color: colours.text,
    },
    groupSubtitleText: {
      fontSize: 11,
      color: colours.idleText,
    },
  });

export default CheckoutLocationChart;
