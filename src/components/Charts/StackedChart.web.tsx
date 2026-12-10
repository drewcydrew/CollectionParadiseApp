import React, { useState } from "react";
// @ts-ignore - react-dom types may not be declared; package is present at runtime
import ReactDOM from "react-dom";
import { View, StyleSheet, Text } from "react-native";
import {
  BarChart as RechartsBarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { ChartSection } from "../../types/types";
import StackedChartTooltip from "./StackedChartTooltip";

interface BarChartProps {
  chartSection: ChartSection;
  displayMode?:
    | "items"
    | "checkouts"
    | "price"
    | "onLoanPercent"
    | "pricePerCheckout"
    | "relativeUse";
  valueType?: "total" | "average";
}

// ─── Tooltip wrapper ───────────────────────────────────────────────────────────

interface WebTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: any }>;
  displayMode: NonNullable<BarChartProps["displayMode"]>;
  valueType: NonNullable<BarChartProps["valueType"]>;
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

  return (
    <StackedChartTooltip
      item={item.chartData}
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

// ─── Prepare stacked chart data ───────────────────────────────────────────────

function prepareStackedData(
  chartSection: ChartSection,
  displayMode: NonNullable<BarChartProps["displayMode"]>,
) {
  return chartSection.itemsByCategory.map((item) => {
    const totalItems = item.count || 0;
    const totalCheckouts = item.totalCharges || 0;
    const totalPrice = item.totalPrice || 0;
    const onLoan = item.onLoan || 0;
    const available = item.available || 0;
    const notAvailable = item.notAvailable || 0;
    const missing = item.missing || 0;

    let displayValue = 0;
    let segAvailable = 0,
      segOnLoan = 0,
      segNotAvailable = 0,
      segMissing = 0;

    if (displayMode === "items") {
      displayValue = totalItems;
      segAvailable = available;
      segOnLoan = onLoan;
      segNotAvailable = notAvailable;
      segMissing = missing;
    } else if (displayMode === "checkouts") {
      displayValue = totalCheckouts;
      segAvailable = item.availableDetails?.totalCharges || 0;
      segOnLoan = item.onLoanDetails?.totalCharges || 0;
      segNotAvailable = item.notAvailableDetails?.totalCharges || 0;
      segMissing = item.missingDetails?.totalCharges || 0;
    } else if (displayMode === "price") {
      displayValue = totalPrice;
      segAvailable = item.availableDetails?.totalPrice || 0;
      segOnLoan = item.onLoanDetails?.totalPrice || 0;
      segNotAvailable = item.notAvailableDetails?.totalPrice || 0;
      segMissing = item.missingDetails?.totalPrice || 0;
    } else if (displayMode === "onLoanPercent") {
      const percentScale = totalItems > 0 ? 100 / totalItems : 0;
      displayValue = totalItems > 0 ? (onLoan / totalItems) * 100 : 0;
      segAvailable = available * percentScale;
      segOnLoan = onLoan * percentScale;
      segNotAvailable = notAvailable * percentScale;
      segMissing = missing * percentScale;
    } else if (displayMode === "pricePerCheckout") {
      // No meaningful status breakdown — use displayValue as single block keyed to available
      displayValue = totalCheckouts > 0 ? totalPrice / totalCheckouts : 0;
      segAvailable = displayValue;
    } else if (displayMode === "relativeUse") {
      // Relative use is a cross-item metric; show as single block (computed by parent)
      segAvailable = displayValue;
    }

    return {
      category: item.category,
      segAvailable,
      segOnLoan,
      segNotAvailable,
      segMissing,
      displayValue,
      chartData: item,
    };
  });
}

function getAxisLabel(displayMode: NonNullable<BarChartProps["displayMode"]>) {
  const labels: Record<string, string> = {
    items: "Items",
    checkouts: "Checkouts",
    price: "Price ($)",
    onLoanPercent: "On-Loan %",
    pricePerCheckout: "Price per Checkout ($)",
  };
  return labels[displayMode] ?? "";
}

// ─── Main component ────────────────────────────────────────────────────────────

// Helper: compute a viewport-fixed position for the portal tooltip
const getFixedTooltipPosition = (clientX: number, clientY: number) => {
  const tooltipWidth = 300;
  const estimatedHeight = 260;
  const margin = 12;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let left = clientX - tooltipWidth / 2;
  if (left < margin) left = margin;
  if (left + tooltipWidth > vw - margin) left = vw - tooltipWidth - margin;
  let top = clientY - estimatedHeight - 16;
  if (top < margin) top = clientY + 20;
  if (top + estimatedHeight > vh - margin) top = vh - estimatedHeight - margin;
  return { left, top, width: tooltipWidth };
};

const StackedChartView: React.FC<BarChartProps> = ({
  chartSection,
  displayMode = "items",
  valueType = "total",
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const [tooltip, setTooltip] = useState<{
    visible: boolean;
    clientX: number;
    clientY: number;
    item: ReturnType<typeof prepareStackedData>[0] | null;
  }>({ visible: false, clientX: 0, clientY: 0, item: null });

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
          No data available.
        </Text>
      </View>
    );
  }

  const chartData = prepareStackedData(chartSection, displayMode);
  chartData.sort((a, b) => b.displayValue - a.displayValue);

  if (chartData.length === 0) {
    return (
      <View style={themedStyles.container}>
        <Text
          style={{ color: colours.idleText, textAlign: "center", margin: 16 }}
        >
          No data available.
        </Text>
      </View>
    );
  }

  const barSize = 26;
  const barGap = 12;
  const chartHeight = Math.max(240, chartData.length * (barSize + barGap) + 80);
  const axisLabel = getAxisLabel(displayMode);

  const availableColor = colours.primary;
  const onLoanColor = colours.secondary;
  const notAvailableColor = colours.graphExcluded;
  const missingColor = colours.quaternary;

  // For pricePerCheckout, use the category's own color for the single bar
  const isPricePerCheckout = displayMode === "pricePerCheckout";

  return (
    <View style={themedStyles.container}>
      {/* Status legend */}
      {!isPricePerCheckout && (
        <View style={themedStyles.legendRow}>
          {[
            { label: "Available", color: availableColor },
            { label: "On Loan", color: onLoanColor },
            { label: "Not Available", color: notAvailableColor },
            { label: "Missing", color: missingColor },
          ].map(({ label, color }) => (
            <View key={label} style={themedStyles.legendItem}>
              <View
                style={[themedStyles.legendDot, { backgroundColor: color }]}
              />
              <Text style={themedStyles.legendText}>{label}</Text>
            </View>
          ))}
        </View>
      )}

      <ResponsiveContainer width="100%" height={chartHeight}>
        <RechartsBarChart
          data={chartData}
          layout="vertical"
          margin={{ top: 12, right: 80, bottom: 32, left: 0 }}
          barSize={barSize}
          onMouseMove={(data: any, event: any) => {
            if (data?.activePayload?.[0]?.payload) {
              setTooltip({
                visible: true,
                clientX: event.clientX,
                clientY: event.clientY,
                item: data.activePayload[0].payload,
              });
            }
          }}
          onMouseLeave={() =>
            setTooltip({ visible: false, clientX: 0, clientY: 0, item: null })
          }
        >
          <CartesianGrid
            strokeDasharray="3 3"
            horizontal={false}
            stroke={colours.border}
          />
          <XAxis
            type="number"
            tick={{
              fill: colours.text,
              fontSize: 12,
              fontFamily: "Roboto, sans-serif",
            }}
            tickLine={false}
            axisLine={{ stroke: colours.border }}
            label={{
              value: axisLabel,
              position: "insideBottom",
              offset: -14,
              fill: colours.idleText,
              fontSize: 12,
              fontFamily: "Roboto, sans-serif",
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
          {/* recharts 2.x cannot find children nested in a Fragment under React 19
              (its react-is@18 dep no longer recognises React 19 elements), so these
              Bars must stay direct children of the chart. */}
          {isPricePerCheckout && (
            <Bar
              dataKey="segAvailable"
              stackId="s"
              isAnimationActive={false}
              radius={[0, 3, 3, 0]}
            >
              {chartData.map((entry) => (
                <Cell
                  key={entry.category}
                  fill={entry.chartData.color || availableColor}
                />
              ))}
            </Bar>
          )}
          {!isPricePerCheckout && (
            <Bar
              dataKey="segAvailable"
              stackId="s"
              fill={availableColor}
              isAnimationActive={false}
              name="Available"
            />
          )}
          {!isPricePerCheckout && (
            <Bar
              dataKey="segOnLoan"
              stackId="s"
              fill={onLoanColor}
              isAnimationActive={false}
              name="On Loan"
            />
          )}
          {!isPricePerCheckout && (
            <Bar
              dataKey="segNotAvailable"
              stackId="s"
              fill={notAvailableColor}
              isAnimationActive={false}
              name="Not Available"
            />
          )}
          {!isPricePerCheckout && (
            <Bar
              dataKey="segMissing"
              stackId="s"
              fill={missingColor}
              isAnimationActive={false}
              name="Missing"
            />
          )}
        </RechartsBarChart>
      </ResponsiveContainer>

      {tooltip.visible &&
        tooltip.item &&
        (() => {
          const pos = getFixedTooltipPosition(tooltip.clientX, tooltip.clientY);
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
              <StackedChartTooltip
                item={tooltip.item.chartData}
                displayMode={displayMode}
                valueType={valueType}
              />
            </div>,
            document.body,
          );
        })()}
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      width: "100%",
      paddingHorizontal: 0,
    },
    legendRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      paddingHorizontal: 4,
      paddingVertical: 6,
      marginBottom: 4,
    },
    legendItem: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    legendDot: {
      width: 10,
      height: 10,
      borderRadius: 2,
    },
    legendText: {
      fontSize: 11,
      color: colours.text,
      fontFamily: "Roboto_400Regular",
    },
  });

export default StackedChartView;
