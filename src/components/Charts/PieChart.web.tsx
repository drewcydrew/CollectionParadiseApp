import React from "react";
import { View, StyleSheet } from "react-native";
import {
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import {
  PieChartProps,
  PieChartItem,
  preparePieChartData,
  formatPieValue,
} from "./PieChartTypes";
import ChartTooltip from "./ChartTooltip";

// ─── Custom hover tooltip ─────────────────────────────────────────────────────

interface WebTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: PieChartItem }>;
  displayMode?: PieChartProps["displayMode"];
  valueType?: PieChartProps["valueType"];
}

const WebTooltip: React.FC<WebTooltipProps> = ({
  active,
  payload,
  displayMode,
  valueType,
}) => {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;
  if (!item?.chartData) return null;

  const totalSelectedValue =
    item.selectedTotalValue ??
    payload.reduce((sum, entry) => sum + (entry.payload?.value || 0), 0);
  const overallValue = item.overallTotalValue ?? totalSelectedValue;
  const overallPercentage =
    overallValue > 0 ? ((item.value || 0) / overallValue) * 100 : 0;
  const selectedPercentage =
    totalSelectedValue > 0 ? ((item.value || 0) / totalSelectedValue) * 100 : 0;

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

// ─── Custom label — renders both inner % overlay and outer name+value ─────────

const RADIAN = Math.PI / 180;

const renderCustomLabel =
  (
    colours: typeof lightColours,
    displayMode: NonNullable<PieChartProps["displayMode"]>,
    valueType: NonNullable<PieChartProps["valueType"]>,
  ) =>
  (props: any) => {
    const { cx, cy, midAngle, outerRadius, percent, name, value } = props;
    if (percent < 0.02) return null;

    const elements: React.ReactElement[] = [];

    // Inner percentage overlay for slices >= 3%
    if (percent >= 0.03) {
      const rx = cx + outerRadius * 0.7 * Math.cos(-midAngle * RADIAN);
      const ry = cy + outerRadius * 0.7 * Math.sin(-midAngle * RADIAN);
      elements.push(
        <text
          key="inner"
          x={rx}
          y={ry}
          fill="#fff"
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={percent >= 0.1 ? 14 : 12}
          fontWeight="600"
          fontFamily="Roboto, sans-serif"
        >
          {(percent * 100).toFixed(0)}%
        </text>,
      );
    }

    // Outer category name + value for slices >= 5%
    if (percent >= 0.05) {
      const labelOffset = 34;
      const radius = outerRadius + labelOffset;
      const lx = cx + radius * Math.cos(-midAngle * RADIAN);
      const ly = cy + radius * Math.sin(-midAngle * RADIAN);
      const anchor = lx > cx ? "start" : "end";

      // Connector line from pie edge to label (mirrors native version)
      const lineStartX = cx + (outerRadius + 4) * Math.cos(-midAngle * RADIAN);
      const lineStartY = cy + (outerRadius + 4) * Math.sin(-midAngle * RADIAN);
      const lineEndX =
        cx + (outerRadius + labelOffset - 6) * Math.cos(-midAngle * RADIAN);
      const lineEndY =
        cy + (outerRadius + labelOffset - 6) * Math.sin(-midAngle * RADIAN);

      elements.push(
        <line
          key="connector"
          x1={lineStartX}
          y1={lineStartY}
          x2={lineEndX}
          y2={lineEndY}
          stroke={colours.text}
          strokeWidth={1}
          opacity={0.5}
        />,
        <text
          key="outer-name"
          x={lx}
          y={ly - 8}
          fill={colours.text}
          textAnchor={anchor}
          dominantBaseline="middle"
          fontSize={13}
          fontWeight="500"
          fontFamily="Roboto, sans-serif"
        >
          {name}
        </text>,
        <text
          key="outer-val"
          x={lx}
          y={ly + 8}
          fill={colours.text}
          textAnchor={anchor}
          dominantBaseline="middle"
          fontSize={12}
          opacity={0.8}
          fontFamily="Roboto, sans-serif"
        >
          {formatPieValue(value, displayMode, valueType)}
        </text>,
      );
    }

    return <g key={`label-${name}`}>{elements}</g>;
  };

// ─── Main component ───────────────────────────────────────────────────────────

const PieChartView: React.FC<PieChartProps> = ({
  chartSection,
  displayMode = "items",
  valueType = "total",
  overallTotalValue,
  selectedTotalValue,
}) => {
  const { colours } = useTheme();

  if (!chartSection?.itemsByCategory?.length) {
    return <View style={styles.container} />;
  }

  const chartData = preparePieChartData(
    chartSection,
    displayMode,
    valueType,
    colours,
  );
  chartData.sort((a, b) => b.value - a.value);

  const chartDataWithTotals = chartData.map((entry) => ({
    ...entry,
    overallTotalValue,
    selectedTotalValue,
  }));

  if (chartData.length === 0) {
    return <View style={styles.container} />;
  }

  return (
    <View style={styles.container}>
      <ResponsiveContainer width="100%" height={500}>
        <RechartsPieChart margin={{ top: 10, right: 10, bottom: 10, left: 10 }}>
          <Pie
            data={chartDataWithTotals}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            outerRadius="62%"
            startAngle={90}
            endAngle={-270}
            isAnimationActive={false}
            label={renderCustomLabel(colours, displayMode, valueType)}
            labelLine={false}
          >
            {chartDataWithTotals.map((entry) => (
              <Cell
                key={entry.name}
                fill={entry.color}
                stroke="#fff"
                strokeWidth={2}
              />
            ))}
          </Pie>
          <Tooltip
            content={(props) => (
              <WebTooltip
                {...props}
                displayMode={displayMode}
                valueType={valueType}
              />
            )}
          />
        </RechartsPieChart>
      </ResponsiveContainer>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: "100%",
    height: 500,
  },
});

export default PieChartView;
