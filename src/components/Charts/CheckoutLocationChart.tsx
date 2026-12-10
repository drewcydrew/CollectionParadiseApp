import React, { useMemo, useState } from "react";
import { View, StyleSheet, Text, TouchableOpacity } from "react-native";
import Svg, { Rect, Line, Text as SvgText, G } from "react-native-svg";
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
  onDismissTooltip: () => void;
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
    <Svg width={svgWidth} height={svgHeight}>
      {/* Dismiss background */}
      <Rect
        x={0}
        y={0}
        width={svgWidth}
        height={svgHeight}
        fill="transparent"
        onPress={onDismissTooltip}
      />

      {/* Vertical year gridlines */}
      <G>
        {yearGridlines.map((line) => (
          <React.Fragment key={`grid-${line.year}`}>
            <Line
              x1={line.x}
              y1={TOP_PADDING}
              x2={line.x}
              y2={svgHeight - BOTTOM_PADDING}
              stroke={colours.border}
              strokeWidth={1}
            />
            <SvgText
              x={line.x}
              y={TOP_PADDING - 6}
              textAnchor="middle"
              fontSize={9}
              fill={colours.idleText}
            >
              {line.year}
            </SvgText>
          </React.Fragment>
        ))}
      </G>

      {/* Category timeline rows */}
      {categoriesWithData.map((item, rowIdx) => {
        const baseline = getRowBaseline(rowIdx);
        const color = item.color || getDefaultColor(item.category, colours);
        const label = truncateLabel(item.category);

        return (
          <G key={`row-${item.category}-${rowIdx}`}>
            {/* Checkout location label */}
            <SvgText
              x={LEFT_PADDING - 8}
              y={baseline - ROW_HEIGHT / 2 + 4}
              textAnchor="end"
              fontSize={11}
              fill={colours.text}
              fontWeight="500"
            >
              {label}
            </SvgText>

            {/* Month segments */}
            {sortedMonths.map((month) => {
              const count =
                item.checkoutsHistoricByMonth?.find((mc) => mc.month === month)
                  ?.count ?? 0;
              const segX = getMonthX(month);
              const segW = getMonthWidth(month);

              if (count === 0) {
                return (
                  <Rect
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
                <Rect
                  key={`seg-${rowIdx}-${month}`}
                  x={segX}
                  y={segY}
                  width={segW}
                  height={segHeight}
                  fill={color}
                  onPress={() =>
                    onSelectSegment({
                      x: segX + segW / 2,
                      y: segY,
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
          </G>
        );
      })}
    </Svg>
  );
};

const CheckoutLocationChart: React.FC<CheckoutLocationChartProps> = ({
  chartSection,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const [groupByLibrary, setGroupByLibrary] = useState(false);
  const [relativePerformance, setRelativePerformance] = useState(false);
  const [minCopies, setMinCopies] = useState<number>(1);
  const [containerWidth, setContainerWidth] = useState(320);

  const [tooltip, setTooltip] = useState<{
    visible: boolean;
    x: number;
    y: number;
    item?: ChartData;
    month: string;
    monthCount: number;
    homeLibrary?: string;
    relativePerformance?: boolean;
    copyCount?: number;
    totalCopiesAll?: number;
    monthTotalAll?: number;
    totalCheckoutsAll?: number;
  }>({ visible: false, x: 0, y: 0, month: "", monthCount: 0 });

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
      <View style={themedStyles.emptyContainer}>
        <Text style={themedStyles.emptyText}>
          {minCopies > 1
            ? `No libraries or locations match the minimum ${minCopies} copies threshold.`
            : "No checkout location history available."}
        </Text>
      </View>
    );
  }

  const getTooltipPosition = (x: number, y: number) => {
    const tooltipWidth = Math.min(300, svgWidth - 20);
    const tooltipHeight = 160;
    const margin = 8;

    let left = x - tooltipWidth / 2;
    if (left < LEFT_PADDING) left = LEFT_PADDING;
    else if (left + tooltipWidth > svgWidth - margin)
      left = svgWidth - tooltipWidth - margin;

    let top = y - tooltipHeight - 8;
    if (top < margin) top = y + 20;
    return { left, top, width: tooltipWidth };
  };

  const handleSelectSegment = (info: {
    x: number;
    y: number;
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
      style={themedStyles.container}
      onLayout={(e) => setContainerWidth(e.nativeEvent.layout.width)}
    >
      {/* Top Toolbar Controls */}
      <View style={themedStyles.toolbarRow}>
        {/* Group by Library checkbox - only show when library groups exist in data */}
        {rawLibraryGroups.length > 0 && (
          <TouchableOpacity
            style={themedStyles.checkboxContainer}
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
                themedStyles.checkbox,
                groupByLibrary && themedStyles.checkboxChecked,
              ]}
            >
              {groupByLibrary && (
                <Text style={themedStyles.checkboxIcon}>✓</Text>
              )}
            </View>
            <Text style={themedStyles.checkboxLabel}>Group by library</Text>
          </TouchableOpacity>
        )}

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
          <Text style={themedStyles.checkboxLabel}>Relative performance</Text>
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
                  accessibilityLabel={`Filter libraries with at least ${val} copies`}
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
      </View>

      {/* Chart Canvas Area */}
      <View style={{ position: "relative" }}>
        {groupByLibrary && filteredLibraryGroups.length > 0 ? (
          <View style={themedStyles.groupedList}>
            {filteredLibraryGroups.map((group) => (
              <View
                key={`lib-group-${group.homeLibrary}`}
                style={themedStyles.groupCard}
              >
                {/* Home Library Header */}
                <View style={themedStyles.groupHeader}>
                  <View style={themedStyles.groupTitleWrap}>
                    <Text style={themedStyles.groupTitleText}>
                      Holding Library: {group.homeLibrary}
                    </Text>
                    <Text style={themedStyles.groupSubtitleText}>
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

        {/* Floating Tooltip */}
        {tooltip.visible &&
          tooltip.item &&
          (() => {
            const pos = getTooltipPosition(tooltip.x, tooltip.y);
            return (
              <View
                style={{
                  position: "absolute",
                  left: pos.left,
                  top: pos.top,
                  width: pos.width,
                  zIndex: 1000,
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
              </View>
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
