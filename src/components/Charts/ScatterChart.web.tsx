import React from "react";
import { View, StyleSheet, Text } from "react-native";
import {
  ScatterChart as RechartsScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { ChartSection } from "../../types/types";
import ScatterChartTooltip from "./ScatterChartTooltip";

interface ScatterPlotProps {
  chartSection: ChartSection;
  xAxisMode?:
    | "checkouts"
    | "items"
    | "price"
    | "onLoanPercent"
    | "pricePerCheckout";
  yAxisMode?:
    | "checkouts"
    | "items"
    | "price"
    | "onLoanPercent"
    | "pricePerCheckout";
  xValueType?: "total" | "average";
  yValueType?: "total" | "average";
  sizeMode?:
    | "onLoanPercent"
    | "items"
    | "checkouts"
    | "price"
    | "pricePerCheckout";
  sizeValueType?: "total" | "average";
}

// ─── Tooltip wrapper ───────────────────────────────────────────────────────────

interface WebTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: any }>;
  xAxisMode: NonNullable<ScatterPlotProps["xAxisMode"]>;
  yAxisMode: NonNullable<ScatterPlotProps["yAxisMode"]>;
  xValueType: NonNullable<ScatterPlotProps["xValueType"]>;
  yValueType: NonNullable<ScatterPlotProps["yValueType"]>;
  sizeMode: NonNullable<ScatterPlotProps["sizeMode"]>;
  sizeValueType: NonNullable<ScatterPlotProps["sizeValueType"]>;
}

const WebTooltip: React.FC<WebTooltipProps> = ({
  active,
  payload,
  xAxisMode,
  yAxisMode,
  xValueType,
  yValueType,
  sizeMode,
  sizeValueType,
}) => {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  if (!point) return null;

  return (
    <ScatterChartTooltip
      item={point}
      xAxisMode={xAxisMode}
      yAxisMode={yAxisMode}
      xValueType={xValueType}
      yValueType={yValueType}
      sizeMode={sizeMode}
      sizeValueType={sizeValueType}
    />
  );
};

// ─── Custom bubble shape with label ───────────────────────────────────────────

const BubbleShape = (props: any) => {
  const { cx, cy, payload } = props;
  // In Recharts 2.x, payload is the original data entry.
  // Fall back to props directly in case payload is not set.
  const data = payload ?? props;
  if (!cx || !cy) return null;

  // Use our pre-normalised z value (8–40) directly as the pixel radius.
  // The Recharts `r` prop derived from ZAxis area is unreliable for custom shapes.
  const radius = Math.max(data.z ?? 8, 8);
  const category: string = data.category ?? "";
  const color: string = data.color ?? "#4285F4";

  const MAX_LABEL = 18;
  const label =
    category.length > MAX_LABEL
      ? category.substring(0, MAX_LABEL - 1) + "…"
      : category;

  return (
    <g>
      <circle
        cx={cx}
        cy={cy}
        r={radius}
        fill={color}
        opacity={0.75}
        stroke="#fff"
        strokeWidth={1.5}
      />
      <text
        x={cx + radius + 4}
        y={cy}
        dominantBaseline="middle"
        fontSize={10}
        fontFamily="Roboto, sans-serif"
        fill="#666"
      >
        {label}
      </text>
    </g>
  );
};

// ─── Axis label helpers ────────────────────────────────────────────────────────

function getAxisLabel(mode: string, valueType: string) {
  if (mode === "onLoanPercent") return "On-Loan %";
  if (mode === "pricePerCheckout") return "Price per Checkout";
  const labels: Record<string, string> = {
    items: "Items",
    checkouts: "Checkouts",
    price: "Price",
  };
  const prefix = valueType === "total" ? "Total" : "Average";
  return `${prefix} ${labels[mode] ?? mode}`;
}

function getDefaultColor(category: string): string {
  const colors = [
    "#4285F4",
    "#EA4335",
    "#FBBC05",
    "#34A853",
    "#FF6D01",
    "#46BDC6",
    "#7B48C8",
    "#E91E63",
    "#9C27B0",
    "#673AB7",
  ];
  const hash = category.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return colors[hash % colors.length];
}

// ─── Main component ────────────────────────────────────────────────────────────

const ScatterPlot: React.FC<ScatterPlotProps> = ({
  chartSection,
  xAxisMode = "checkouts",
  yAxisMode = "items",
  xValueType = "total",
  yValueType = "total",
  sizeMode = "onLoanPercent",
  sizeValueType = "total",
}) => {
  const { colours } = useTheme();

  if (!chartSection?.itemsByCategory?.length) {
    return <View style={styles.container} />;
  }

  const scatterData = chartSection.itemsByCategory
    .filter((item) => item.count > 0)
    .map((item) => {
      const totalItems = item.count || 0;
      const totalCheckouts = item.totalCharges || 0;
      const totalPrice = item.totalPrice || 0;
      const averagePrice = item.averagePrice || 0;
      const checkoutsPerItem = totalItems > 0 ? totalCheckouts / totalItems : 0;
      const pricePerCheckout =
        totalCheckouts > 0 ? totalPrice / totalCheckouts : 0;
      const onLoanPercent =
        totalItems > 0 ? (item.onLoan / totalItems) * 100 : 0;

      let xValue = 0;
      if (xAxisMode === "onLoanPercent") xValue = onLoanPercent;
      else if (xAxisMode === "pricePerCheckout") xValue = pricePerCheckout;
      else if (xAxisMode === "items") xValue = totalItems;
      else if (xAxisMode === "checkouts")
        xValue = xValueType === "total" ? totalCheckouts : checkoutsPerItem;
      else if (xAxisMode === "price")
        xValue = xValueType === "total" ? totalPrice : averagePrice;

      let yValue = 0;
      if (yAxisMode === "onLoanPercent") yValue = onLoanPercent;
      else if (yAxisMode === "pricePerCheckout") yValue = pricePerCheckout;
      else if (yAxisMode === "items") yValue = totalItems;
      else if (yAxisMode === "checkouts")
        yValue = yValueType === "total" ? totalCheckouts : checkoutsPerItem;
      else if (yAxisMode === "price")
        yValue = yValueType === "total" ? totalPrice : averagePrice;

      let sizeValue = 0;
      if (sizeMode === "onLoanPercent") sizeValue = onLoanPercent;
      else if (sizeMode === "items") sizeValue = totalItems;
      else if (sizeMode === "checkouts")
        sizeValue =
          sizeValueType === "total" ? totalCheckouts : checkoutsPerItem;
      else if (sizeMode === "price")
        sizeValue = sizeValueType === "total" ? totalPrice : averagePrice;
      else if (sizeMode === "pricePerCheckout") sizeValue = pricePerCheckout;

      // Normalise to 8–40 radius; ZAxis range maps z² so we pass r directly
      let z =
        sizeMode === "onLoanPercent" ? 8 + (sizeValue / 100) * 32 : sizeValue; // will be normalised below

      return {
        category: item.category,
        x: xValue,
        y: yValue,
        z,
        sizeValue,
        onLoanPercent,
        color: item.color || getDefaultColor(item.category),
        chartData: item,
      };
    });

  // Normalise non-percentage sizes to 8–40
  if (sizeMode !== "onLoanPercent") {
    const maxZ = Math.max(...scatterData.map((d) => d.z), 1);
    scatterData.forEach((d) => {
      d.z = 8 + (d.z / maxZ) * 32;
    });
  }

  if (scatterData.length === 0) {
    return (
      <View style={styles.container}>
        <Text style={{ color: "#888", textAlign: "center", margin: 16 }}>
          No data available.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ResponsiveContainer width="100%" height={420}>
        <RechartsScatterChart
          margin={{ top: 20, right: 60, bottom: 40, left: 60 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke={colours.border} />
          <XAxis
            type="number"
            dataKey="x"
            name={getAxisLabel(xAxisMode, xValueType)}
            tick={{
              fill: colours.text,
              fontSize: 11,
              fontFamily: "Roboto, sans-serif",
            }}
            tickLine={false}
            axisLine={{ stroke: colours.border }}
            label={{
              value: getAxisLabel(xAxisMode, xValueType),
              position: "insideBottom",
              offset: -16,
              fill: colours.idleText,
              fontSize: 12,
              fontFamily: "Roboto, sans-serif",
            }}
          />
          <YAxis
            type="number"
            dataKey="y"
            name={getAxisLabel(yAxisMode, yValueType)}
            tick={{
              fill: colours.text,
              fontSize: 11,
              fontFamily: "Roboto, sans-serif",
            }}
            tickLine={false}
            axisLine={{ stroke: colours.border }}
            label={{
              value: getAxisLabel(yAxisMode, yValueType),
              angle: -90,
              position: "insideLeft",
              offset: 14,
              fill: colours.idleText,
              fontSize: 12,
              fontFamily: "Roboto, sans-serif",
            }}
          />
          {/* ZAxis range maps z values (radii 8-40) to area (64–1600) for perceptually correct sizing */}
          <ZAxis type="number" dataKey="z" range={[64, 1600]} />
          <Tooltip
            content={(props) => (
              <WebTooltip
                {...props}
                xAxisMode={xAxisMode}
                yAxisMode={yAxisMode}
                xValueType={xValueType}
                yValueType={yValueType}
                sizeMode={sizeMode}
                sizeValueType={sizeValueType}
              />
            )}
            cursor={{ strokeDasharray: "3 3" }}
          />
          <Scatter
            data={scatterData}
            shape={(shapeProps: any) => <BubbleShape {...shapeProps} />}
            isAnimationActive={false}
          />
        </RechartsScatterChart>
      </ResponsiveContainer>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: "100%",
    height: 420,
  },
});

export default ScatterPlot;
