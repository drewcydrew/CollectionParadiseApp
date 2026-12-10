import React from "react";
import { View, StyleSheet, Text } from "react-native";
import {
  BarChart as RechartsBarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { useTheme } from "../../context/ThemeContext";
import { ChartSection } from "../../types/types";
import { getDefaultColor } from "./BarChartTypes";

interface MonthlyCheckoutsChartProps {
  chartSection?: ChartSection | null;
}

/** Formats "2024-07" → "Jul '24" */
function formatMonth(month: string): string {
  const [year, monthNum] = month.split("-");
  const date = new Date(parseInt(year, 10), parseInt(monthNum, 10) - 1, 1);
  const shortMonth = date.toLocaleDateString("en-US", { month: "short" });
  return `${shortMonth} '${year.slice(-2)}`;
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

  // Collect all unique months and sort chronologically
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

  // Build recharts format: [{ month: "Jul '24", "CategoryA": 500, "CategoryB": 300, ... }]
  const chartData = sortedMonths.map((month) => {
    const entry: Record<string, string | number> = {
      month: formatMonth(month),
    };
    categoriesWithData.forEach((item) => {
      entry[item.category] =
        item.checkoutsHistoricByMonth?.find((mc) => mc.month === month)
          ?.count ?? 0;
    });
    return entry;
  });

  // Derive bar size: narrower when there are many months
  const barSize = Math.max(
    8,
    Math.min(28, Math.floor(300 / sortedMonths.length)),
  );

  return (
    <View style={styles.container}>
      <ResponsiveContainer width="100%" height={350}>
        <RechartsBarChart
          data={chartData}
          barSize={barSize}
          margin={{ top: 10, right: 12, bottom: 10, left: 8 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke={colours.border} />
          <XAxis
            dataKey="month"
            tick={{ fontSize: 10, fill: colours.idleText }}
            interval="preserveStartEnd"
          />
          <YAxis tick={{ fontSize: 10, fill: colours.idleText }} />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
          {categoriesWithData.map((item, idx) => (
            <Bar
              key={item.category}
              dataKey={item.category}
              stackId="stack"
              fill={item.color || getDefaultColor(item.category, colours)}
              // Only round the top of the topmost bar in the stack
              radius={idx === categoriesWithData.length - 1 ? [3, 3, 0, 0] : 0}
            />
          ))}
        </RechartsBarChart>
      </ResponsiveContainer>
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
