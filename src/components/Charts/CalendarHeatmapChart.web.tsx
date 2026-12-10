import React, { useMemo, useState } from "react";
import { View, StyleSheet, Text } from "react-native";
import { ChartSection } from "../../types/types";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";

interface CalendarHeatmapChartProps {
  chartSection?: ChartSection | null;
}

const CELL_SIZE = 13;
const CELL_GAP = 4;
const CELL_SLOT = CELL_SIZE + CELL_GAP;
const LEFT_PADDING = 44;
const RIGHT_PADDING = 8;
const TOP_PADDING = 24;
const BOTTOM_PADDING = 8;

const MONTH_ABBREVS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const CalendarHeatmapChart: React.FC<CalendarHeatmapChartProps> = ({
  chartSection,
}) => {
  const { colours } = useTheme();
  const chartStyles = styles(colours);

  const [containerWidth, setContainerWidth] = useState(300);
  const [tooltip, setTooltip] = useState<{
    visible: boolean;
    label: string;
    count: number;
  }>({ visible: false, label: "", count: 0 });

  const { yearData, sortedYears, maxCount } = useMemo(() => {
    const data = chartSection?.checkoutsHistoricByMonth ?? [];
    if (data.length === 0) {
      return {
        yearData: new Map<string, Map<number, number>>(),
        sortedYears: [] as string[],
        maxCount: 0,
      };
    }

    const yearMap = new Map<string, Map<number, number>>();
    let max = 0;

    data.forEach(({ month, count }) => {
      const [yearStr, monthStr] = month.split("-");
      const monthIdx = parseInt(monthStr, 10) - 1;

      if (!yearMap.has(yearStr)) {
        yearMap.set(yearStr, new Map());
      }
      yearMap.get(yearStr)!.set(monthIdx, count);
      if (count > max) max = count;
    });

    return {
      yearData: yearMap,
      sortedYears: Array.from(yearMap.keys()).sort(),
      maxCount: max,
    };
  }, [chartSection]);

  if (sortedYears.length === 0) {
    return (
      <View style={chartStyles.emptyContainer}>
        <Text style={chartStyles.emptyText}>
          No checkout history available.
        </Text>
      </View>
    );
  }

  const numYears = sortedYears.length;
  const gridWidth = LEFT_PADDING + 12 * CELL_SLOT - CELL_GAP + RIGHT_PADDING;
  const svgWidth = Math.max(gridWidth, containerWidth - 16);
  const svgHeight =
    TOP_PADDING + numYears * CELL_SLOT - CELL_GAP + BOTTOM_PADDING;

  const getCellOpacity = (count: number): number => {
    if (maxCount === 0) return 0.2;
    return 0.2 + (count / maxCount) * 0.8;
  };

  const formatMonthLabel = (yearStr: string, monthIdx: number): string => {
    const date = new Date(parseInt(yearStr, 10), monthIdx, 1);
    return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  };

  return (
    <View
      style={chartStyles.container}
      // @ts-ignore
      onLayout={(e: { nativeEvent: { layout: { width: number } } }) =>
        setContainerWidth(e.nativeEvent.layout.width)
      }
    >
      {/* @ts-ignore */}
      <svg
        width={svgWidth}
        height={svgHeight}
        style={{ display: "block" }}
        onMouseLeave={() => setTooltip((t) => ({ ...t, visible: false }))}
      >
        {/* Month column headers */}
        {MONTH_ABBREVS.map((abbrev, mIdx) => (
          // @ts-ignore
          <text
            key={`header-${mIdx}`}
            x={LEFT_PADDING + mIdx * CELL_SLOT + CELL_SIZE / 2}
            y={TOP_PADDING - 8}
            textAnchor="middle"
            fontSize={8}
            fill={colours.idleText}
          >
            {abbrev}
            {/* @ts-ignore */}
          </text>
        ))}

        {/* Year rows */}
        {sortedYears.map((yearStr, rowIdx) => {
          const monthMap = yearData.get(yearStr)!;
          const rowY = TOP_PADDING + rowIdx * CELL_SLOT;

          return (
            // @ts-ignore
            <g key={`year-${yearStr}`}>
              {/* Year label */}
              {/* @ts-ignore */}
              <text
                x={LEFT_PADDING - 6}
                y={rowY + CELL_SIZE / 2 + 3}
                textAnchor="end"
                fontSize={9}
                fill={colours.idleText}
              >
                {yearStr}
                {/* @ts-ignore */}
              </text>

              {/* 12 month cells */}
              {Array.from({ length: 12 }, (_, mIdx) => {
                const count = monthMap.get(mIdx) ?? 0;
                const cellX = LEFT_PADDING + mIdx * CELL_SLOT;
                const opacity = count === 0 ? 1 : getCellOpacity(count);
                const fill = count === 0 ? colours.border : colours.primary;

                return (
                  // @ts-ignore
                  <rect
                    key={`cell-${rowIdx}-${mIdx}`}
                    x={cellX}
                    y={rowY}
                    width={CELL_SIZE}
                    height={CELL_SIZE}
                    rx={2}
                    fill={fill}
                    fillOpacity={opacity}
                    style={count > 0 ? { cursor: "pointer" } : undefined}
                    onMouseEnter={
                      count > 0
                        ? () =>
                            setTooltip({
                              visible: true,
                              label: formatMonthLabel(yearStr, mIdx),
                              count,
                            })
                        : undefined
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

      {/* Color scale legend */}
      <View style={chartStyles.legend}>
        <Text style={chartStyles.legendText}>Less</Text>
        {[0.2, 0.4, 0.6, 0.8, 1.0].map((opacity, i) => (
          <View
            key={i}
            style={[
              chartStyles.legendCell,
              { backgroundColor: colours.primary, opacity },
            ]}
          />
        ))}
        <Text style={chartStyles.legendText}>More</Text>
      </View>

      {/* Tooltip card */}
      {tooltip.visible && (
        <View style={chartStyles.tooltipCard}>
          <Text style={chartStyles.tooltipMonth}>{tooltip.label}</Text>
          <Text style={chartStyles.tooltipCount}>
            {tooltip.count.toLocaleString()}{" "}
            {tooltip.count === 1 ? "checkout" : "checkouts"}
          </Text>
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
    legend: {
      flexDirection: "row",
      alignItems: "center",
      marginTop: 6,
      paddingLeft: LEFT_PADDING,
    },
    legendText: {
      fontSize: 9,
      color: colours.idleText,
      marginHorizontal: 4,
    },
    legendCell: {
      width: 10,
      height: 10,
      borderRadius: 2,
      marginHorizontal: 1,
    },
    tooltipCard: {
      marginTop: 10,
      marginLeft: LEFT_PADDING,
      paddingVertical: 8,
      paddingHorizontal: 12,
      backgroundColor: colours.panelBackground,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      alignSelf: "flex-start",
    },
    tooltipMonth: {
      fontSize: 13,
      fontWeight: "600",
      color: colours.text,
    },
    tooltipCount: {
      fontSize: 12,
      color: colours.idleText,
      marginTop: 2,
    },
  });

export default CalendarHeatmapChart;
