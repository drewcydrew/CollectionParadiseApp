import React from "react";
import { View, StyleSheet, Text } from "react-native";
import {
  BarChart as RechartsBarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import {
  BarChartProps,
  prepareBarChartData,
  formatBarValue,
  getBarAxisLabel,
} from "./BarChartTypes";
import ChartTooltip from "./ChartTooltip";

// ─── Custom recharts tooltip ───────────────────────────────────────────────────

interface WebTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: ReturnType<typeof prepareBarChartData>[number] }>;
  displayMode?: BarChartProps["displayMode"];
  valueType?: BarChartProps["valueType"];
}

const WebTooltip: React.FC<WebTooltipProps> = ({
  active,
  payload,
  displayMode,
  valueType,
}) => {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload as any;
  if (!item?.chartData) return null;

  const totalSelectedValue =
    item.selectedTotalValue ??
    payload.reduce((sum, entry) => sum + (entry.payload?.displayValue || 0), 0);
  const overallValue = item.overallTotalValue ?? totalSelectedValue;
  const overallPercentage =
    overallValue > 0 ? ((item.displayValue || 0) / overallValue) * 100 : 0;
  const selectedPercentage =
    totalSelectedValue > 0
      ? ((item.displayValue || 0) / totalSelectedValue) * 100
      : 0;

  return (
    <ChartTooltip
      item={item.chartData}
      overallPercentage={overallPercentage}
      selectedPercentage={selectedPercentage}
      displayMode={displayMode}
      valueType={valueType}
    />
  );
};

// ─── Custom Y-axis tick (category labels) ─────────────────────────────────────

interface CategoryTickProps {
  x?: number;
  y?: number;
  payload?: { value: string };
  colours: typeof lightColours;
}

const CategoryTick: React.FC<CategoryTickProps> = ({
  x = 0,
  y = 0,
  payload,
  colours,
}) => {
  if (!payload?.value) return null;

  const MAX = 26;
  const label =
    payload.value.length > MAX
      ? payload.value.substring(0, MAX - 1) + "…"
      : payload.value;

  return (
    <g transform={`translate(${x},${y})`}>
      <text
        x={-6}
        y={0}
        dy={4}
        textAnchor="end"
        fill={colours.text}
        fontSize={13}
        fontFamily="Roboto, sans-serif"
      >
        {label}
      </text>
    </g>
  );
};

// ─── Custom value label on bar end ────────────────────────────────────────────

interface BarLabelProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  value?: number;
  displayMode: NonNullable<BarChartProps["displayMode"]>;
  valueType: NonNullable<BarChartProps["valueType"]>;
  colours: typeof lightColours;
}

const BarLabel: React.FC<BarLabelProps> = ({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  value = 0,
  displayMode,
  valueType,
  colours,
}) => (
  <text
    x={x + width + 6}
    y={y + height / 2}
    dominantBaseline="middle"
    fontSize={13}
    fontFamily="Roboto, sans-serif"
    fill={colours.text}
  >
    {formatBarValue(value, displayMode, valueType)}
  </text>
);

// ─── Main component ────────────────────────────────────────────────────────────

const BarChart: React.FC<BarChartProps> = ({
  chartSection,
  displayMode = "checkouts",
  valueType = "total",
  overallTotalValue,
  selectedTotalValue,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  if (
    !chartSection ||
    !Array.isArray(chartSection.itemsByCategory) ||
    chartSection.itemsByCategory.length === 0
  ) {
    return (
      <View style={themedStyles.container}>
        <Text
          style={{ color: colours.idleText, textAlign: "center", margin: 16 }}
        >
          No checkout data available.
        </Text>
      </View>
    );
  }

  const chartData = prepareBarChartData(
    chartSection,
    displayMode,
    valueType,
    colours,
  );

  if (chartData.length === 0) {
    return (
      <View style={themedStyles.container}>
        <Text
          style={{ color: colours.idleText, textAlign: "center", margin: 16 }}
        >
          No checkout data available.
        </Text>
      </View>
    );
  }

  chartData.sort((a, b) => b.displayValue - a.displayValue);

  const chartDataWithTotals = chartData.map((entry) => ({
    ...entry,
    overallTotalValue,
    selectedTotalValue,
  }));

  // Height scales with number of bars
  const barSize = 26;
  const barGap = 12;
  const chartHeight = Math.max(240, chartData.length * (barSize + barGap) + 80);
  const axisLabel = getBarAxisLabel(displayMode, valueType);

  return (
    <View style={themedStyles.container}>
      <ResponsiveContainer width="100%" height={chartHeight}>
        <RechartsBarChart
          data={chartDataWithTotals}
          layout="vertical"
          margin={{ top: 12, right: 80, bottom: 32, left: 0 }}
          barSize={barSize}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            horizontal={false}
            stroke={colours.border}
          />
          <XAxis
            type="number"
            tick={{ fill: colours.text, fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: colours.border }}
            label={{
              value: axisLabel,
              position: "insideBottom",
              offset: -14,
              fill: colours.idleText,
              fontSize: 12,
            }}
          />
          <YAxis
            type="category"
            dataKey="category"
            width={175}
            tick={(props) => <CategoryTick {...props} colours={colours} />}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            content={(props) => (
              <WebTooltip
                {...props}
                displayMode={displayMode}
                valueType={valueType}
              />
            )}
            cursor={{ fill: colours.border, opacity: 0.3 }}
          />
          <Bar
            dataKey="displayValue"
            radius={[0, 3, 3, 0]}
            isAnimationActive={false}
            label={(props) => (
              <BarLabel
                {...props}
                displayMode={displayMode}
                valueType={valueType}
                colours={colours}
              />
            )}
          >
            {chartData.map((entry) => (
              <Cell key={entry.category} fill={entry.color} />
            ))}
          </Bar>
        </RechartsBarChart>
      </ResponsiveContainer>
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      width: "100%",
      paddingHorizontal: 0,
    },
  });

export default BarChart;
