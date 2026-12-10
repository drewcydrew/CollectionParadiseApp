import React, { useMemo, useState } from "react";
import { View, StyleSheet, Text, TouchableOpacity } from "react-native";
import { ChartData, ChartSection } from "../../types/types";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { getDefaultColor } from "./BarChartTypes";
import ActivityWithCheckoutsTooltip from "./ActivityWithCheckoutsTooltip";

interface ActivityWithCheckoutsChartProps {
  chartSection?: ChartSection | null;
}

const ROW_HEIGHT = 36;
const ROW_GAP = 12;
const LEFT_PADDING = 120;
const RIGHT_PADDING = 10;
const TOP_PADDING = 50;
const BOTTOM_PADDING = 16;

function monthToDate(month: string): Date {
  const [year, mon] = month.split("-").map(Number);
  return new Date(year, mon - 1, 1);
}

function monthEndDate(month: string): Date {
  const [year, mon] = month.split("-").map(Number);
  return new Date(year, mon, 1); // first day of the NEXT month
}

const ActivityWithCheckoutsChart: React.FC<ActivityWithCheckoutsChartProps> = ({
  chartSection,
}) => {
  const { colours } = useTheme();
  const chartStyles = styles(colours);

  const [normalizeRows, setNormalizeRows] = useState(false);
  const [containerWidth, setContainerWidth] = useState(300);
  const [tooltip, setTooltip] = useState<{
    visible: boolean;
    x: number;
    y: number;
    item?: ChartData;
    month: string;
    monthCount: number;
  }>({ visible: false, x: 0, y: 0, month: "", monthCount: 0 });

  const categoriesWithData = useMemo(
    () =>
      (chartSection?.itemsByCategory ?? []).filter(
        (item) =>
          item.checkoutsHistoricByMonth &&
          item.checkoutsHistoricByMonth.length > 0,
      ),
    [chartSection],
  );

  const sortedMonths = useMemo(() => {
    const allMonths = new Set<string>();
    categoriesWithData.forEach((item) => {
      (item.checkoutsHistoricByMonth ?? []).forEach((mc) =>
        allMonths.add(mc.month),
      );
    });
    return Array.from(allMonths).sort();
  }, [categoriesWithData]);

  const hasData =
    Boolean(chartSection) &&
    categoriesWithData.length > 0 &&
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

  // Year gridlines at January of each year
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
          No checkout history available.
        </Text>
      </View>
    );
  }

  const rowMaxes = categoriesWithData.map((item) =>
    Math.max(1, ...(item.checkoutsHistoricByMonth ?? []).map((mc) => mc.count)),
  );

  const globalMax = Math.max(1, ...rowMaxes);

  const numRows = categoriesWithData.length;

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

  const getSegmentHeight = (count: number, rowIdx: number): number => {
    if (count === 0) return 0;
    const max = normalizeRows ? rowMaxes[rowIdx] : globalMax;
    return Math.max(1, (count / max) * ROW_HEIGHT);
  };

  const getRowBaseline = (rowIdx: number): number =>
    TOP_PADDING + rowIdx * (ROW_HEIGHT + ROW_GAP) + ROW_HEIGHT;

  const MAX_LABEL_LEN = 18;
  const truncateLabel = (label: string) =>
    label.length > MAX_LABEL_LEN
      ? label.substring(0, MAX_LABEL_LEN - 1) + "…"
      : label;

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

  return (
    <View
      style={chartStyles.container}
      onLayout={(e) => setContainerWidth(e.nativeEvent.layout.width)}
    >
      {/* Normalize toggle */}
      <TouchableOpacity
        style={chartStyles.checkboxContainer}
        onPress={() => setNormalizeRows(!normalizeRows)}
        accessibilityLabel={
          normalizeRows
            ? "Disable row normalization"
            : "Normalize each row to its own maximum"
        }
      >
        <View
          style={[
            chartStyles.checkbox,
            normalizeRows && chartStyles.checkboxChecked,
          ]}
        >
          {normalizeRows && <Text style={chartStyles.checkboxIcon}>✓</Text>}
        </View>
        <Text style={chartStyles.checkboxLabel}>Normalize rows</Text>
      </TouchableOpacity>

      <View style={{ position: "relative" }}>
        {/* @ts-ignore */}
        <svg
          width={svgWidth}
          height={svgHeight}
          style={{ display: "block" }}
          onMouseLeave={() => setTooltip((t) => ({ ...t, visible: false }))}
        >
          {/* Vertical year gridlines */}
          {yearGridlines.map((line) => (
            // @ts-ignore
            <React.Fragment key={`gridline-${line.year}`}>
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

          {/* Rows */}
          {categoriesWithData.map((item, rowIdx) => {
            const baseline = getRowBaseline(rowIdx);
            const color = item.color || getDefaultColor(item.category, colours);
            const label = truncateLabel(item.category);

            return (
              // @ts-ignore
              <g key={`row-${rowIdx}`}>
                {/* Category label */}
                {/* @ts-ignore */}
                <text
                  x={LEFT_PADDING - 6}
                  y={baseline - ROW_HEIGHT / 2}
                  textAnchor="end"
                  dominantBaseline="middle"
                  fontSize={10}
                  fill={colours.text}
                >
                  {label}
                  {/* @ts-ignore */}
                </text>

                {/* Month segments — flush, no gap, height = checkout count */}
                {sortedMonths.map((month) => {
                  const count =
                    item.checkoutsHistoricByMonth?.find(
                      (mc) => mc.month === month,
                    )?.count ?? 0;
                  const segX = getMonthX(month);
                  const segW = getMonthWidth(month);

                  if (count === 0) {
                    // 1px stub keeps the band visually continuous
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

                  const segHeight = getSegmentHeight(count, rowIdx);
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
                      onMouseEnter={() =>
                        setTooltip({
                          visible: true,
                          x: segX + segW / 2,
                          y: segY,
                          item,
                          month,
                          monthCount: count,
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
    checkboxContainer: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 6,
      paddingHorizontal: 4,
      marginBottom: 4,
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
    tooltipContainer: {
      marginTop: 8,
      paddingHorizontal: 4,
    },
  });

export default ActivityWithCheckoutsChart;
