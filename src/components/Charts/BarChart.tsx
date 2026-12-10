import React, { useState, useEffect } from "react";
import { View, StyleSheet, Text, TouchableOpacity } from "react-native";
import Svg, { Rect, G, Text as SvgText } from "react-native-svg";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import ChartTooltip from "./ChartTooltip";
import {
  BarChartProps as CheckoutsChartProps,
  prepareBarChartData,
  formatBarValue,
} from "./BarChartTypes";

const BarChart: React.FC<CheckoutsChartProps> = ({
  chartSection,
  displayMode = "checkouts",
  valueType = "total",
  overallTotalValue,
  selectedTotalValue,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const [chartWidth, setChartWidth] = useState(0);
  const [chartHeight, setChartHeight] = useState(0);
  const [tooltip, setTooltip] = useState<{
    visible: boolean;
    x: number;
    y: number;
    item?: any;
  }>({ visible: false, x: 0, y: 0 });

  // Remove the useEffect that tries to setValueType since it's now a prop

  // FIXED: Now we can safely do early returns after all hooks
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

  // Prepare data using shared helper (also used by BarChart.web.tsx)
  const chartData = prepareBarChartData(
    chartSection,
    displayMode,
    valueType,
    colours,
  );

  // FIXED: Second early return check after data processing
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

  // Sort by display value descending
  chartData.sort((a, b) => b.displayValue - a.displayValue);

  // Calculate dynamic total based on display mode and value type
  const calculateTotal = () => {
    if (displayMode === "items") {
      return valueType === "total"
        ? chartData.reduce((sum, item) => sum + item.totalItems, 0)
        : chartData.length; // For items average, show number of categories
    } else if (displayMode === "checkouts") {
      if (valueType === "total") {
        return chartData.reduce((sum, item) => sum + item.totalCheckouts, 0);
      } else {
        // For average checkouts, calculate overall average
        const totalCheckouts = chartData.reduce(
          (sum, item) => sum + item.totalCheckouts,
          0,
        );
        const totalItems = chartData.reduce(
          (sum, item) => sum + item.totalItems,
          0,
        );
        return totalItems > 0 ? totalCheckouts / totalItems : 0;
      }
    } else if (displayMode === "price") {
      if (valueType === "total") {
        return chartData.reduce((sum, item) => sum + item.totalPrice, 0);
      } else {
        // For average price, calculate overall average
        const totalPrice = chartData.reduce(
          (sum, item) => sum + item.totalPrice,
          0,
        );
        const totalItems = chartData.reduce(
          (sum, item) => sum + item.totalItems,
          0,
        );
        return totalItems > 0 ? totalPrice / totalItems : 0;
      }
    } else if (displayMode === "onLoanPercent") {
      // For on-loan percentage, calculate overall percentage
      const totalOnLoan = chartData.reduce(
        (sum, item) => sum + (item.chartData.onLoan || 0),
        0,
      );
      const totalItems = chartData.reduce(
        (sum, item) => sum + item.totalItems,
        0,
      );
      return totalItems > 0 ? (totalOnLoan / totalItems) * 100 : 0;
    } else if (displayMode === "pricePerCheckout") {
      // For price per checkout, calculate overall average
      const totalPrice = chartData.reduce(
        (sum, item) => sum + item.totalPrice,
        0,
      );
      const totalCheckouts = chartData.reduce(
        (sum, item) => sum + item.totalCheckouts,
        0,
      );
      return totalCheckouts > 0 ? totalPrice / totalCheckouts : 0;
    } else if (displayMode === "relativeUse") {
      // Neutral baseline for relative use is 1.0 (proportional use)
      return 1.0;
    }
    return 0;
  };

  // Format the total value for display
  const formatTotal = (value: number) => {
    if (displayMode === "price" || displayMode === "pricePerCheckout") {
      return `$${value.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    }

    if (displayMode === "onLoanPercent") {
      return `${value.toFixed(1)}%`;
    }

    if (displayMode === "relativeUse") {
      return value.toFixed(2);
    }

    if (displayMode === "checkouts" && valueType === "average") {
      return value.toFixed(2);
    }

    return Math.round(value).toLocaleString();
  };

  // Get the total label
  const getTotalLabel = () => {
    const modeLabels = {
      items: "items",
      checkouts: "checkouts",
      price:
        displayMode === "price"
          ? valueType === "total"
            ? "total value"
            : "avg value"
          : "",
      onLoanPercent: "on loan",
      pricePerCheckout: "avg per checkout",
    };

    if (displayMode === "onLoanPercent") {
      return "Overall on-loan percentage";
    }

    if (displayMode === "pricePerCheckout") {
      return "Overall average price per checkout";
    }

    if (displayMode === "relativeUse") {
      return "Baseline (1.0 = proportional use)";
    }

    if (displayMode === "items") {
      return valueType === "total" ? "total items" : "categories";
    }

    const typePrefix = valueType === "total" ? "Total" : "Overall average";
    return `${typePrefix} ${modeLabels[displayMode]}`;
  };

  const total = calculateTotal();

  // Chart dimensions for native SVG (horizontal bars)
  const barHeight = 30;
  const barGap = 20;
  const topPadding = 20;
  const leftPadding = 80; // Increased from 45 to 80 for more label space
  const rightPadding = 35;
  const bottomPadding = 30;
  const numBars = chartData.length;
  const calculatedChartHeight =
    topPadding +
    bottomPadding +
    numBars * barHeight +
    (numBars > 0 ? (numBars - 1) * barGap : 0);

  // Calculate max X value for scaling
  const maxValue = chartData.reduce(
    (max, item) => Math.max(max, item.displayValue),
    0,
  );
  const xMax = Math.ceil(maxValue * 1.1) || 1;

  // Helper to get bar Y position
  const getBarY = (index: number) => topPadding + index * (barHeight + barGap);

  // Helper to get bar X and width
  const getBarProps = (item: any) => {
    const totalWidth = (chartWidth || 350) - leftPadding - rightPadding;
    const scale = totalWidth / xMax;
    const width = item.displayValue * scale;
    return {
      x: leftPadding,
      w: width,
      color: item.color,
    };
  };

  const truncateText = (text: string, maxLength: number): string => {
    return text.length > maxLength
      ? text.substring(0, maxLength - 2) + "..."
      : text;
  };

  // Helper function to get display label
  const getDisplayLabel = () => {
    const modeLabels = {
      items: "Items",
      checkouts: "Checkouts",
      price: "Price",
      onLoanPercent: "On-Loan %",
      pricePerCheckout: "Price per C.O.",
      relativeUse: "Relative Use",
    };

    if (displayMode === "onLoanPercent") {
      return "On-Loan Percentage";
    }

    if (displayMode === "pricePerCheckout") {
      return "Total Price per Checkout";
    }

    const typePrefix = valueType === "total" ? "Total" : "Average";
    return `${typePrefix} ${modeLabels[displayMode]}`;
  };

  // Format a bar value for display (shared helper)
  const formatDisplayValue = (value: number) =>
    formatBarValue(value, displayMode, valueType);

  // Create tooltip content using ChartData directly
  const getTooltipContent = (item: any) => {
    if (!item || !item.chartData) return null;

    const totalSelectedValue =
      selectedTotalValue ??
      chartData.reduce(
        (sum, currentItem) => sum + (currentItem.displayValue || 0),
        0,
      );
    const overallValue = overallTotalValue ?? totalSelectedValue;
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

  // Calculate tooltip dimensions and position
  const getTooltipPosition = (x: number, y: number) => {
    // Responsive tooltip sizing
    const screenWidth = chartWidth || 350;
    const screenHeight = chartHeight || calculatedChartHeight;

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

  // Enhanced bar press handler with better touch targeting
  const createBarPressHandler = (item: any, barIndex: number) => (e: any) => {
    // Calculate position based on bar properties
    const { x, w } = getBarProps(item);
    const y = getBarY(barIndex);
    const clickX = x + w / 2;
    const clickY = y + barHeight / 2;

    setTooltip({
      visible: true,
      x: clickX,
      y: clickY,
      item,
    });
  };

  // Helper function to wrap text to two lines and truncate if necessary
  const wrapAndTruncateText = (
    text: string,
    maxLineLength: number = 12,
  ): string[] => {
    const words = text.split(" ");
    const lines: string[] = [];
    let currentLine = "";

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;

      if (testLine.length <= maxLineLength) {
        currentLine = testLine;
      } else {
        if (currentLine) {
          lines.push(currentLine);
          currentLine = word;
        } else {
          // Single word longer than max length, truncate it
          lines.push(word.substring(0, maxLineLength - 2) + "...");
          currentLine = "";
        }

        // If we already have 2 lines, stop processing
        if (lines.length >= 2) {
          break;
        }
      }
    }

    if (currentLine && lines.length < 2) {
      lines.push(currentLine);
    }

    // If we have more than 2 lines or the text is still too long, truncate
    if (
      lines.length > 2 ||
      (lines.length === 2 && lines[1].length > maxLineLength)
    ) {
      if (lines.length > 1) {
        lines[1] = lines[1].substring(0, maxLineLength - 2) + "...";
      }
      return lines.slice(0, 2);
    }

    return lines;
  };

  return (
    <View style={themedStyles.container}>
      <View
        style={{ height: calculatedChartHeight, width: "100%" }}
        onLayout={(e) => {
          setChartWidth(e.nativeEvent.layout.width);
          setChartHeight(e.nativeEvent.layout.height);
        }}
      >
        <Svg width={chartWidth || 350} height={calculatedChartHeight}>
          {/* Y axis: category labels */}
          <G>
            {chartData.map((item, idx) => {
              const y = getBarY(idx) + barHeight / 2;
              const wrappedLines = wrapAndTruncateText(item.category);

              return (
                <G key={item.category}>
                  {wrappedLines.map((line, lineIndex) => (
                    <SvgText
                      key={`${item.category}-line-${lineIndex}`}
                      x={leftPadding - 4}
                      y={y + (lineIndex - (wrappedLines.length - 1) / 2) * 10} // Center multi-line text
                      fontSize={9}
                      fill={colours.text}
                      textAnchor="end"
                    >
                      {line}
                    </SvgText>
                  ))}
                </G>
              );
            })}
          </G>
          {/* X axis: value labels */}
          <G>
            {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
              const totalWidth =
                (chartWidth || 350) - leftPadding - rightPadding;
              const x = leftPadding + t * totalWidth;
              const value = Math.round(xMax * t);
              return (
                <SvgText
                  key={i}
                  x={x}
                  y={chartHeight - bottomPadding + 12}
                  fontSize={9}
                  fill={colours.text}
                  textAnchor="middle"
                >
                  {value}
                </SvgText>
              );
            })}
          </G>
          {/* Bars */}
          <G>
            {chartData.map((item, idx) => {
              const y = getBarY(idx);
              const { x, w } = getBarProps(item);
              const handleBarPress = createBarPressHandler(item, idx);

              return (
                <G key={item.category}>
                  {/* IMPROVED: Larger invisible touch target for better Android support */}
                  <Rect
                    x={x - 5}
                    y={y - 5}
                    width={Math.max(w + 10, 40)}
                    height={barHeight + 10}
                    fill="transparent"
                    onPress={handleBarPress}
                    onPressIn={handleBarPress}
                  />

                  {/* Visible bar */}
                  <Rect
                    x={x}
                    y={y}
                    width={w}
                    height={barHeight}
                    fill={item.color}
                    ry={3}
                    onPress={handleBarPress}
                    pointerEvents="none"
                  />

                  {/* Value label */}
                  <SvgText
                    x={Math.min(x + w + 6, (chartWidth || 350) - rightPadding)}
                    y={y + barHeight / 2 + 2}
                    fontSize={10}
                    fill={colours.text}
                    textAnchor="start"
                    alignmentBaseline="middle"
                    pointerEvents="none"
                  >
                    {formatDisplayValue(item.displayValue)}
                  </SvgText>

                  {/* Secondary label for checkouts per item */}
                  {displayMode === "checkouts" &&
                    valueType === "total" &&
                    item.checkoutsPerItem > 0 &&
                    idx < numBars - 1 && (
                      <SvgText
                        x={Math.min(
                          x + w + 6,
                          (chartWidth || 350) - rightPadding - 45,
                        )}
                        y={y + barHeight / 2 + 16}
                        fontSize={8}
                        fill={colours.idleText}
                        textAnchor="start"
                        alignmentBaseline="middle"
                        pointerEvents="none"
                      >
                        {item.checkoutsPerItem.toFixed(2)} c/i
                      </SvgText>
                    )}
                </G>
              );
            })}
          </G>
          <Rect
            x={leftPadding}
            y={chartHeight - bottomPadding}
            width={(chartWidth || 350) - leftPadding - rightPadding}
            height={1}
            fill="#bbb"
          />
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
      paddingHorizontal: 0,
    },
    totalContainer: {
      alignItems: "center",
      paddingVertical: 12,
      paddingHorizontal: 16,
      backgroundColor: colours.panelBackground,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    totalValue: {
      fontSize: 20,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 2,
    },
    totalLabel: {
      fontSize: 12,
      color: colours.text,
      opacity: 0.7,
      textAlign: "center",
    },
    // Remove all control-related styles:
    // controlsContainer, controlGroup, controlsLabel, controlButton, etc.
  });

export default BarChart;
