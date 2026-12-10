import React from "react";
import { View, StyleSheet, Text, ScrollView } from "react-native";
import Svg, { Rect, G, Text as SvgText, Line } from "react-native-svg";
import { useTheme } from "../../context/ThemeContext";
import { ChartSection } from "../../types/types";
import { getDefaultColor } from "./BarChartTypes";

interface MonthlyCheckoutsChartProps {
  chartSection?: ChartSection | null;
}

const CHART_HEIGHT = 260;
const TOP_PADDING = 20;
const BOTTOM_PADDING = 44; // room for two-line month labels
const LEFT_PADDING = 52; // room for Y-axis value labels
const RIGHT_PADDING = 12;
const BAR_WIDTH = 36;
const BAR_GAP = 6;
const TICK_COUNT = 5;

/** Formats "2024-07" → ["Jul", "'24"] (two lines for the X-axis label) */
function formatMonthParts(month: string): [string, string] {
  const [year, monthNum] = month.split("-");
  const date = new Date(parseInt(year, 10), parseInt(monthNum, 10) - 1, 1);
  const shortMonth = date.toLocaleDateString("en-US", { month: "short" });
  return [shortMonth, `'${year.slice(-2)}`];
}

const MonthlyCheckoutsChart: React.FC<MonthlyCheckoutsChartProps> = ({
  chartSection,
}) => {
  const { colours } = useTheme();

  const hasData =
    chartSection &&
    Array.isArray(chartSection.itemsByCategory) &&
    chartSection.itemsByCategory.some(
      (item) =>
        item.checkoutsHistoricByMonth &&
        item.checkoutsHistoricByMonth.length > 0,
    );

  if (!hasData) {
    return (
      <View style={styles.container}>
        <Text
          style={{ color: colours.idleText, textAlign: "center", margin: 16 }}
        >
          No monthly checkout data available.
        </Text>
      </View>
    );
  }

  // Collect all unique months across all categories
  const allMonths = new Set<string>();
  chartSection!.itemsByCategory.forEach((item) => {
    (item.checkoutsHistoricByMonth || []).forEach((mc) =>
      allMonths.add(mc.month),
    );
  });
  const sortedMonths = Array.from(allMonths).sort();

  // Only include categories that have at least one monthly data point
  const categoriesWithData = chartSection!.itemsByCategory.filter(
    (item) =>
      item.checkoutsHistoricByMonth && item.checkoutsHistoricByMonth.length > 0,
  );

  // Build per-month stacked data
  const monthData = sortedMonths.map((month) => {
    const segments = categoriesWithData.map((item) => ({
      category: item.category,
      count:
        item.checkoutsHistoricByMonth?.find((mc) => mc.month === month)
          ?.count ?? 0,
      color: item.color || getDefaultColor(item.category, colours),
    }));
    const total = segments.reduce((s, seg) => s + seg.count, 0);
    return { month, segments, total };
  });

  const maxTotal = Math.max(...monthData.map((d) => d.total), 1);
  const usableHeight = CHART_HEIGHT - TOP_PADDING - BOTTOM_PADDING;
  const totalWidth =
    LEFT_PADDING +
    sortedMonths.length * (BAR_WIDTH + BAR_GAP) -
    BAR_GAP +
    RIGHT_PADDING;

  // Y-axis tick values
  const yTicks = Array.from({ length: TICK_COUNT }, (_, i) =>
    Math.round((maxTotal * i) / (TICK_COUNT - 1)),
  );

  const baselineY = TOP_PADDING + usableHeight;

  return (
    <View style={styles.container}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Svg width={totalWidth} height={CHART_HEIGHT}>
          {/* Y-axis grid lines and labels */}
          <G>
            {yTicks.map((tick, i) => {
              const y =
                TOP_PADDING + usableHeight - (tick / maxTotal) * usableHeight;
              const label =
                tick >= 1000
                  ? `${(tick / 1000).toFixed(tick >= 10000 ? 0 : 1)}k`
                  : String(tick);
              return (
                <G key={`ytick-${i}`}>
                  <SvgText
                    x={LEFT_PADDING - 4}
                    y={y + 4}
                    textAnchor="end"
                    fontSize={9}
                    fill={colours.idleText}
                  >
                    {label}
                  </SvgText>
                  <Line
                    x1={LEFT_PADDING}
                    y1={y}
                    x2={totalWidth - RIGHT_PADDING}
                    y2={y}
                    stroke={colours.border}
                    strokeWidth={0.5}
                    strokeDasharray="2,4"
                  />
                </G>
              );
            })}
          </G>

          {/* Stacked bars */}
          <G>
            {monthData.map(({ month, segments }, monthIdx) => {
              const barX = LEFT_PADDING + monthIdx * (BAR_WIDTH + BAR_GAP);
              let cumulativeHeight = 0;
              const [line1, line2] = formatMonthParts(month);

              return (
                <G key={month}>
                  {segments.map((seg, segIdx) => {
                    if (seg.count === 0) return null;
                    const segHeight = Math.max(
                      1,
                      (seg.count / maxTotal) * usableHeight,
                    );
                    const segY = baselineY - cumulativeHeight - segHeight;
                    cumulativeHeight += segHeight;
                    return (
                      <Rect
                        key={`${month}-${segIdx}`}
                        x={barX}
                        y={segY}
                        width={BAR_WIDTH}
                        height={segHeight}
                        fill={seg.color}
                        rx={2}
                        ry={2}
                      />
                    );
                  })}

                  {/* Month label — two lines */}
                  <SvgText
                    x={barX + BAR_WIDTH / 2}
                    y={baselineY + 14}
                    textAnchor="middle"
                    fontSize={9}
                    fill={colours.idleText}
                  >
                    {line1}
                  </SvgText>
                  <SvgText
                    x={barX + BAR_WIDTH / 2}
                    y={baselineY + 26}
                    textAnchor="middle"
                    fontSize={9}
                    fill={colours.idleText}
                  >
                    {line2}
                  </SvgText>
                </G>
              );
            })}
          </G>

          {/* Baseline */}
          <Line
            x1={LEFT_PADDING}
            y1={baselineY}
            x2={totalWidth - RIGHT_PADDING}
            y2={baselineY}
            stroke={colours.border}
            strokeWidth={1}
          />
        </Svg>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
});

export default MonthlyCheckoutsChart;
