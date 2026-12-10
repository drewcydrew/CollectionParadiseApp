import React, { useState, useEffect } from "react";
import {
  View,
  StyleSheet,
  Text,
  Text as RNText,
  Modal,
  TouchableOpacity,
} from "react-native";
import Svg, { Circle, G, Text as SvgText, Line } from "react-native-svg";

import { ChartSection } from "../../types/types";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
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
  const themedStyles = styles(colours);

  const [chartWidth, setChartWidth] = useState(0);
  const [chartHeight, setChartHeight] = useState(350);
  const [tooltip, setTooltip] = useState<{
    visible: boolean;
    x: number;
    y: number;
    item?: any;
  }>({ visible: false, x: 0, y: 0 });

  if (!chartSection?.itemsByCategory?.length) {
    return <View style={themedStyles.container} />;
  }

  // Helper functions
  const getDefaultColor = (category: string): string => {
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
    const hash = category
      .split("")
      .reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return colors[hash % colors.length];
  };

  const getAxisLabel = (mode: string, valueType: string) => {
    if (mode === "onLoanPercent") {
      return "On-Loan %";
    } else if (mode === "pricePerCheckout") {
      return "Price per Checkout";
    }

    const labels = {
      items: "Items",
      checkouts: "Checkouts",
      price: "Price",
    };

    const typePrefix = valueType === "total" ? "Total" : "Average";
    return `${typePrefix} ${labels[mode as keyof typeof labels]}`;
  };
  const getSizeLabel = () => {
    if (sizeMode === "onLoanPercent") {
      return "On-Loan %";
    } else if (sizeMode === "items") {
      return "Total Items";
    } else if (sizeMode === "checkouts") {
      return sizeValueType === "total" ? "Total Checkouts" : "Avg Checkouts";
    } else if (sizeMode === "price") {
      return sizeValueType === "total" ? "Total Price" : "Avg Price";
    } else if (sizeMode === "pricePerCheckout") {
      return "Price per Checkout";
    }
    return "Size";
  };
  const formatAxisValue = (value: number, mode: string) => {
    if (mode === "price" || mode === "pricePerCheckout") {
      return `$${value.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    }
    if (mode === "onLoanPercent") {
      return `${value.toFixed(1)}%`;
    }
    return mode === "checkouts"
      ? value.toFixed(2)
      : Math.round(value).toString();
  };

  const scatterData = chartSection.itemsByCategory
    .filter((item) => item.count > 0)
    .map((item) => {
      // Use the filtered data directly from ChartData (filtering is done upstream)
      const totalItems = item.count || 0;
      const totalCheckouts = item.totalCharges || 0;
      const totalPrice = item.totalPrice || 0;
      const averagePrice = item.averagePrice || 0;

      // Calculate checkouts per item
      const checkoutsPerItem = totalItems > 0 ? totalCheckouts / totalItems : 0;

      // Calculate price per checkout
      const pricePerCheckout =
        totalCheckouts > 0 ? totalPrice / totalCheckouts : 0;

      // Calculate X axis value
      let xValue = 0;
      if (xAxisMode === "onLoanPercent") {
        const onLoanPercent =
          totalItems > 0 ? (item.onLoan / totalItems) * 100 : 0;
        xValue = onLoanPercent;
      } else if (xAxisMode === "pricePerCheckout") {
        xValue = pricePerCheckout;
      } else if (xAxisMode === "items") {
        xValue = totalItems; // Always use total for items
      } else if (xAxisMode === "checkouts") {
        xValue = xValueType === "total" ? totalCheckouts : checkoutsPerItem;
      } else if (xAxisMode === "price") {
        xValue = xValueType === "total" ? totalPrice : averagePrice;
      }

      // Calculate Y axis value
      let yValue = 0;
      if (yAxisMode === "onLoanPercent") {
        const onLoanPercent =
          totalItems > 0 ? (item.onLoan / totalItems) * 100 : 0;
        yValue = onLoanPercent;
      } else if (yAxisMode === "pricePerCheckout") {
        yValue = pricePerCheckout;
      } else if (yAxisMode === "items") {
        yValue = totalItems; // Always use total for items
      } else if (yAxisMode === "checkouts") {
        yValue = yValueType === "total" ? totalCheckouts : checkoutsPerItem;
      } else if (yAxisMode === "price") {
        yValue = yValueType === "total" ? totalPrice : averagePrice;
      }

      const onLoanPercent =
        totalItems > 0 ? (item.onLoan / totalItems) * 100 : 0;

      // Calculate bubble size based on selected size mode
      let sizeValue = 0;
      if (sizeMode === "onLoanPercent") {
        sizeValue = onLoanPercent;
      } else if (sizeMode === "items") {
        sizeValue = totalItems; // Always use total for items
      } else if (sizeMode === "checkouts") {
        sizeValue =
          sizeValueType === "total" ? totalCheckouts : checkoutsPerItem;
      } else if (sizeMode === "price") {
        sizeValue = sizeValueType === "total" ? totalPrice : averagePrice;
      } else if (sizeMode === "pricePerCheckout") {
        sizeValue = pricePerCheckout;
      }

      // Normalize size value to bubble size (8-43 pixels)
      // For onLoanPercent, it's already 0-100
      // For other metrics, we need to scale relative to max value
      let normalizedSize = 0;
      if (sizeMode === "onLoanPercent") {
        normalizedSize = 8 + (sizeValue / 100) * 35;
      } else {
        // Will calculate max later and normalize
        normalizedSize = sizeValue;
      }

      return {
        category: item.category,
        x: xValue,
        y: yValue,
        z: normalizedSize,
        sizeValue,
        onLoanPercent,
        color: item.color || getDefaultColor(item.category),
        // Keep original ChartData for tooltip
        chartData: item,
      };
    });

  // Normalize bubble sizes if not using onLoanPercent
  if (sizeMode !== "onLoanPercent") {
    const maxSize = Math.max(...scatterData.map((d) => d.z), 1);
    scatterData.forEach((d) => {
      d.z = 8 + (d.z / maxSize) * 35; // Scale to 8-43 pixel range
    });
  }

  const maxX = Math.max(...scatterData.map((d) => d.x)) * 1.1;
  const maxY = Math.ceil(Math.max(...scatterData.map((d) => d.y)) * 1.1);

  const paddingTop = 20;
  const paddingRight = 20;
  const paddingBottom = 28; // Reduced from 40 to minimize space below x-axis
  const paddingLeft = 90; // Increased from 80 to 90 for more space

  const getScaledX = (x: number) => {
    const availableWidth = (chartWidth || 350) - paddingLeft - paddingRight;
    return paddingLeft + (x / maxX) * availableWidth;
  };

  const getScaledY = (y: number) => {
    const availableHeight = chartHeight - paddingTop - paddingBottom;
    return paddingTop + availableHeight - (y / maxY) * availableHeight;
  };

  const yTicks = Array.from(
    new Set(Array.from({ length: 5 }, (_, i) => Math.round((i * maxY) / 4))),
  );
  const xTicks = Array.from(
    new Set(Array.from({ length: 5 }, (_, i) => Math.round((i * maxX) / 4))),
  );

  // Create custom scatter chart tooltip
  const getTooltipContent = (item: any) => {
    return (
      <ScatterChartTooltip
        item={item}
        xAxisMode={xAxisMode}
        yAxisMode={yAxisMode}
        xValueType={xValueType}
        yValueType={yValueType}
        sizeMode={sizeMode}
        sizeValueType={sizeValueType}
      />
    );
  };

  // Calculate tooltip dimensions and position
  const getTooltipPosition = (x: number, y: number) => {
    // Responsive tooltip sizing
    const screenWidth = chartWidth || 350;
    const screenHeight = chartHeight;

    // Adjust tooltip width based on screen size
    const tooltipWidth =
      screenWidth < 400 ? Math.min(320, screenWidth - 20) : 380;
    const tooltipHeight = 280; // Approximate tooltip height
    const margin = 10;

    // Calculate left position
    let leftPos = x - tooltipWidth / 2;
    if (leftPos < margin) {
      leftPos = margin;
    } else if (leftPos + tooltipWidth > screenWidth - margin) {
      leftPos = screenWidth - tooltipWidth - margin;
    }

    // Calculate top position
    let topPos = y - tooltipHeight - 10; // Prefer above the click point
    if (topPos < margin) {
      topPos = y + 30; // Show below if no room above
    }
    if (topPos + tooltipHeight > screenHeight - margin) {
      topPos = Math.max(margin, screenHeight - tooltipHeight - margin);
    }

    return { left: leftPos, top: topPos, width: tooltipWidth };
  };

  // Enhanced circle press handler with better touch targeting
  const createCirclePressHandler = (point: any) => (e: any) => {
    // Calculate position based on circle position for consistent behavior
    const clickX = getScaledX(point.x);
    const clickY = getScaledY(point.y);

    setTooltip({
      visible: true,
      x: clickX,
      y: clickY,
      item: point,
    });
  };

  // Calculate dynamic total based on X axis mode and value type
  const calculateXTotal = () => {
    if (xAxisMode === "onLoanPercent") {
      // Calculate overall on-loan percentage
      const totalItems = chartSection.itemsByCategory.reduce(
        (sum, item) => sum + item.count,
        0,
      );
      const totalOnLoan = chartSection.itemsByCategory.reduce(
        (sum, item) => sum + (item.onLoan || 0),
        0,
      );
      return totalItems > 0 ? (totalOnLoan / totalItems) * 100 : 0;
    } else if (xAxisMode === "pricePerCheckout") {
      // Calculate overall price per checkout
      const totalPrice = chartSection.itemsByCategory.reduce(
        (sum, item) => sum + (item.totalPrice || 0),
        0,
      );
      const totalCheckouts = chartSection.itemsByCategory.reduce(
        (sum, item) => sum + (item.totalCharges || 0),
        0,
      );
      return totalCheckouts > 0 ? totalPrice / totalCheckouts : 0;
    } else if (xAxisMode === "items") {
      return scatterData.reduce((sum, item) => sum + item.x, 0);
    } else if (xAxisMode === "checkouts") {
      if (xValueType === "total") {
        return scatterData.reduce((sum, item) => sum + item.x, 0);
      } else {
        // For average checkouts, calculate overall average
        const totalCheckouts = chartSection.itemsByCategory.reduce(
          (sum, item) => sum + (item.totalCharges || 0),
          0,
        );
        const totalItems = chartSection.itemsByCategory.reduce(
          (sum, item) => sum + item.count,
          0,
        );
        return totalItems > 0 ? totalCheckouts / totalItems : 0;
      }
    } else if (xAxisMode === "price") {
      if (xValueType === "total") {
        return scatterData.reduce((sum, item) => sum + item.x, 0);
      } else {
        // For average price, calculate overall average
        const totalPrice = chartSection.itemsByCategory.reduce(
          (sum, item) => sum + (item.totalPrice || 0),
          0,
        );
        const totalItems = chartSection.itemsByCategory.reduce(
          (sum, item) => sum + item.count,
          0,
        );
        return totalItems > 0 ? totalPrice / totalItems : 0;
      }
    }
    return 0;
  };

  // Calculate dynamic total based on Y axis mode and value type
  const calculateYTotal = () => {
    if (yAxisMode === "onLoanPercent") {
      // Calculate overall on-loan percentage
      const totalItems = chartSection.itemsByCategory.reduce(
        (sum, item) => sum + item.count,
        0,
      );
      const totalOnLoan = chartSection.itemsByCategory.reduce(
        (sum, item) => sum + (item.onLoan || 0),
        0,
      );
      return totalItems > 0 ? (totalOnLoan / totalItems) * 100 : 0;
    } else if (yAxisMode === "pricePerCheckout") {
      // Calculate overall price per checkout
      const totalPrice = chartSection.itemsByCategory.reduce(
        (sum, item) => sum + (item.totalPrice || 0),
        0,
      );
      const totalCheckouts = chartSection.itemsByCategory.reduce(
        (sum, item) => sum + (item.totalCharges || 0),
        0,
      );
      return totalCheckouts > 0 ? totalPrice / totalCheckouts : 0;
    } else if (yAxisMode === "items") {
      return scatterData.reduce((sum, item) => sum + item.y, 0);
    } else if (yAxisMode === "checkouts") {
      if (yValueType === "total") {
        return scatterData.reduce((sum, item) => sum + item.y, 0);
      } else {
        // For average checkouts, calculate overall average
        const totalCheckouts = chartSection.itemsByCategory.reduce(
          (sum, item) => sum + (item.totalCharges || 0),
          0,
        );
        const totalItems = chartSection.itemsByCategory.reduce(
          (sum, item) => sum + item.count,
          0,
        );
        return totalItems > 0 ? totalCheckouts / totalItems : 0;
      }
    } else if (yAxisMode === "price") {
      if (yValueType === "total") {
        return scatterData.reduce((sum, item) => sum + item.y, 0);
      } else {
        // For average price, calculate overall average
        const totalPrice = chartSection.itemsByCategory.reduce(
          (sum, item) => sum + (item.totalPrice || 0),
          0,
        );
        const totalItems = chartSection.itemsByCategory.reduce(
          (sum, item) => sum + item.count,
          0,
        );
        return totalItems > 0 ? totalPrice / totalItems : 0;
      }
    }
    return 0;
  };

  // Format the total value for display
  const formatTotal = (value: number, mode: string, valueType: string) => {
    if (mode === "price" || mode === "pricePerCheckout") {
      return `$${value.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    }

    if (mode === "onLoanPercent") {
      return `${value.toFixed(1)}%`;
    }

    if (mode === "checkouts" && valueType === "average") {
      return value.toFixed(2);
    }

    return Math.round(value).toLocaleString();
  };

  // Get the total label
  const getTotalLabel = (mode: string, valueType: string) => {
    if (mode === "onLoanPercent") {
      return "overall on-loan %";
    }
    if (mode === "pricePerCheckout") {
      return "overall price per checkout";
    }

    const modeLabels = {
      items: "items",
      checkouts: "checkouts",
      price:
        mode === "price"
          ? valueType === "total"
            ? "total value"
            : "avg value"
          : "",
    };

    if (mode === "items") {
      return "total items";
    }

    const typePrefix = valueType === "total" ? "Total" : "Overall average";
    return `${typePrefix} ${modeLabels[mode as keyof typeof modeLabels]}`;
  };

  const xTotal = calculateXTotal();
  const yTotal = calculateYTotal();

  return (
    <View style={themedStyles.container}>
      {/* Cross-platform SVG implementation */}
      <View
        style={{ height: chartHeight, width: "100%" }}
        onLayout={(e) => {
          setChartWidth(e.nativeEvent.layout.width);
          setChartHeight(e.nativeEvent.layout.height);
        }}
      >
        <Svg width={chartWidth || 350} height={chartHeight}>
          <Line
            x1={paddingLeft}
            y1={paddingTop}
            x2={paddingLeft}
            y2={chartHeight - paddingBottom}
            stroke="#bbb"
            strokeWidth={1}
          />
          <Line
            x1={paddingLeft}
            y1={chartHeight - paddingBottom}
            x2={chartWidth - paddingRight}
            y2={chartHeight - paddingBottom}
            stroke="#bbb"
            strokeWidth={1}
          />

          {yTicks.map((tick) => (
            <G key={`y-tick-${tick}`}>
              <Line
                x1={paddingLeft - 5}
                y1={getScaledY(tick)}
                x2={paddingLeft}
                y2={getScaledY(tick)}
                stroke="#bbb"
                strokeWidth={1}
              />
              <SvgText
                x={paddingLeft - 10}
                y={getScaledY(tick)}
                fontSize={10}
                fill={colours.text}
                textAnchor="end"
                alignmentBaseline="middle"
              >
                {tick}
              </SvgText>
            </G>
          ))}

          {xTicks.map((tick) => (
            <G key={`x-tick-${tick}`}>
              <Line
                x1={getScaledX(tick)}
                y1={chartHeight - paddingBottom}
                x2={getScaledX(tick)}
                y2={chartHeight - paddingBottom + 5}
                stroke="#bbb"
                strokeWidth={1}
              />
              <SvgText
                x={getScaledX(tick)}
                y={chartHeight - paddingBottom + 12}
                fontSize={10}
                fill={colours.text}
                textAnchor="middle"
              >
                {tick}
              </SvgText>
            </G>
          ))}

          <SvgText
            x={(chartWidth || 350) / 2}
            y={chartHeight - 3}
            fontSize={12}
            fill={colours.text}
            textAnchor="middle"
          >
            {getAxisLabel(xAxisMode, xValueType)}
          </SvgText>
          <SvgText
            x={paddingLeft - 45}
            y={chartHeight / 2}
            fontSize={12}
            fill={colours.text}
            textAnchor="middle"
            alignmentBaseline="middle"
            transform={`rotate(-90, ${paddingLeft - 45}, ${chartHeight / 2})`}
          >
            {getAxisLabel(yAxisMode, yValueType)}
          </SvgText>

          {/* IMPROVED: Enhanced scatter plot points with better touch targeting */}
          {scatterData.map((point, idx) => {
            const scaledX = getScaledX(point.x);
            const scaledY = getScaledY(point.y);
            const handlePress = createCirclePressHandler(point);

            return (
              <G key={`point-${idx}`}>
                {/* IMPROVED: Larger invisible touch target for better Android support */}
                <Circle
                  cx={scaledX}
                  cy={scaledY}
                  r={Math.max(point.z + 10, 20)} // Extend touch area around circle
                  fill="transparent"
                  onPress={handlePress}
                  onPressIn={handlePress}
                />

                {/* Visible circle */}
                <Circle
                  cx={scaledX}
                  cy={scaledY}
                  r={point.z}
                  fill={point.color}
                  opacity={0.6}
                  stroke="#fff"
                  strokeWidth={1}
                  pointerEvents="none" // Let the invisible circle handle events
                />

                {/* Category label */}
                <SvgText
                  x={scaledX + point.z + 3}
                  y={scaledY}
                  fontSize={10}
                  fill={colours.text}
                  textAnchor="start"
                  alignmentBaseline="middle"
                  pointerEvents="none"
                >
                  {point.category}
                </SvgText>
              </G>
            );
          })}
        </Svg>

        {/* IMPROVED: Enhanced tooltip overlay with better touch handling */}
        {tooltip.visible && (
          <TouchableOpacity
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 999,
              backgroundColor: "transparent",
            }}
            onPress={() => setTooltip({ visible: false, x: 0, y: 0 })}
            activeOpacity={1}
            // Ensure this overlay captures touches on Android
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          />
        )}

        {/* IMPROVED: Responsive tooltip with better positioning */}
        {tooltip.visible &&
          tooltip.item &&
          (() => {
            const position = getTooltipPosition(tooltip.x, tooltip.y);
            return (
              <View
                style={{
                  position: "absolute",
                  left: position.left,
                  top: position.top,
                  width: position.width,
                  zIndex: 1000,
                  pointerEvents: "none",
                }}
              >
                {getTooltipContent(tooltip.item)}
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
      width: "100%",
      height: 520,
    },
    totalContainer: {
      alignItems: "center",
      paddingVertical: 12,
      paddingHorizontal: 16,
      backgroundColor: colours.panelBackground,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    totalRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      width: "100%",
      gap: 16,
    },
    totalItem: {
      flex: 1,
      alignItems: "center",
    },
    totalValue: {
      fontSize: 18,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 2,
    },
    totalLabel: {
      fontSize: 10,
      color: colours.text,
      opacity: 0.7,
      textAlign: "center",
    },
  });

export default ScatterPlot;
