import React, { useState, useEffect, useRef } from "react";
import {
  View,
  StyleSheet,
  Text,
  TouchableOpacity,
  Modal,
  Dimensions,
} from "react-native";
import Svg, { Rect, G, Text as SvgText } from "react-native-svg";
import { useTheme } from "../../context/ThemeContext";

import { ChartSection } from "../../types/types";
import { lightColours, darkColours } from "../../styles/colours";
import StackedChartTooltip from "./StackedChartTooltip";

// Simplified props interface - similar to BarChart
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

/**
 * A cross-platform stacked bar chart component that renders bar charts from ChartSection data
 * Showing both available and on-loan items in stacked bars
 */
const StackedChartView: React.FC<BarChartProps> = ({
  chartSection,
  displayMode = "items",
  valueType = "total",
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const [chartWidth, setChartWidth] = useState(0);
  const [chartHeight, setChartHeight] = useState(0);
  const containerRef = useRef<View>(null);
  const [tooltip, setTooltip] = useState<{
    visible: boolean;
    x: number;
    y: number;
    pageLeft: number;
    pageTop: number;
    item?: any;
  }>({ visible: false, x: 0, y: 0, pageLeft: 0, pageTop: 0 });

  // Guard against empty data
  if (!chartSection?.itemsByCategory?.length) {
    return <View style={themedStyles.container} />;
  }

  // Define colors using valid colors from colours.ts
  const availableColor = colours.primary;
  const onLoanColor = colours.secondary;
  const notAvailableColor = colours.graphExcluded;
  const missingColor = colours.quaternary;

  // Transform data for chart libraries - SIMPLIFIED to use raw totals
  const chartData = chartSection.itemsByCategory.map((item) => {
    // Use the data directly from ChartData (already filtered by ChartDisplay)
    const totalItems = item.count || 0;
    const totalCheckouts = item.totalCharges || 0;
    const totalPrice = item.totalPrice || 0;
    const averagePrice = item.averagePrice || 0;

    // Calculate on-loan percentage
    const onLoanPercent =
      totalItems > 0 ? ((item.onLoan || 0) / totalItems) * 100 : 0;

    // Calculate price per checkout
    const pricePerCheckout =
      totalCheckouts > 0 ? totalPrice / totalCheckouts : 0;

    // SIMPLIFIED: Always use totals, no averages or per-checkout calculations
    let displayValue = 0;
    if (displayMode === "items") {
      displayValue = totalItems;
    } else if (displayMode === "checkouts") {
      displayValue = totalCheckouts;
    } else if (displayMode === "price") {
      displayValue = totalPrice;
    } else if (displayMode === "onLoanPercent") {
      displayValue = onLoanPercent;
    } else if (displayMode === "pricePerCheckout") {
      displayValue = pricePerCheckout;
    }

    return {
      category: item.category,
      available: item.available,
      onLoan: item.onLoan,
      notAvailable: item.notAvailable || 0,
      missing: item.missing || 0,
      excluded: item.excludedItems || 0,
      total: item.count,
      displayValue,
      // Keep original ChartData for tooltip
      chartData: item,
    };
  });

  // SIMPLIFIED: Calculate dynamic total based on display mode only
  const calculateTotal = () => {
    if (displayMode === "items") {
      return chartData.reduce((sum, item) => sum + item.total, 0);
    } else if (displayMode === "checkouts") {
      return chartSection.itemsByCategory.reduce(
        (sum, item) => sum + (item.totalCharges || 0),
        0,
      );
    } else if (displayMode === "price") {
      return chartSection.itemsByCategory.reduce(
        (sum, item) => sum + (item.totalPrice || 0),
        0,
      );
    } else if (displayMode === "onLoanPercent") {
      // For on-loan percentage, calculate overall percentage
      const totalOnLoan = chartSection.itemsByCategory.reduce(
        (sum, item) => sum + (item.onLoan || 0),
        0,
      );
      const totalItems = chartSection.itemsByCategory.reduce(
        (sum, item) => sum + item.count,
        0,
      );
      return totalItems > 0 ? (totalOnLoan / totalItems) * 100 : 0;
    } else if (displayMode === "pricePerCheckout") {
      // For price per checkout, calculate overall average
      const totalPrice = chartSection.itemsByCategory.reduce(
        (sum, item) => sum + (item.totalPrice || 0),
        0,
      );
      const totalCheckouts = chartSection.itemsByCategory.reduce(
        (sum, item) => sum + (item.totalCharges || 0),
        0,
      );
      return totalCheckouts > 0 ? totalPrice / totalCheckouts : 0;
    }
    return 0;
  };

  // SIMPLIFIED: Format the total value for display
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
    return Math.round(value).toLocaleString();
  };

  // SIMPLIFIED: Get the total label
  const getTotalLabel = () => {
    const modeLabels = {
      items: "total items",
      checkouts: "total checkouts",
      price: "total value",
      onLoanPercent: "on loan",
      pricePerCheckout: "avg per checkout",
      relativeUse: "relative use",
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

    return modeLabels[displayMode];
  };

  const total = calculateTotal();

  // Sort by display value descending
  chartData.sort((a, b) => b.displayValue - a.displayValue);

  // Chart dimensions for native SVG (flipped axes)
  const barHeight = 30;
  const barGap = 20;
  const topPadding = 20;
  const leftPadding = 80; // Increased from 50 to 80 for more label space
  const rightPadding = 20;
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

  // SIMPLIFIED: Create tooltip content using ChartData directly
  const getTooltipContent = (item: any) => {
    if (!item || !item.chartData) return null;

    return (
      <StackedChartTooltip
        item={item.chartData}
        displayMode={displayMode}
        valueType={valueType}
      />
    );
  };

  // SIMPLIFIED: Helper to get bar segments - always show status breakdown but scale appropriately
  const getBarSegments = (item: any) => {
    const totalWidth = (chartWidth || 350) - leftPadding - rightPadding;

    if (displayMode === "items") {
      // For items mode, show actual item counts in segments
      const scale = totalWidth / xMax;
      const availableW = item.available * scale;
      const onLoanW = item.onLoan * scale;
      const notAvailableW = item.notAvailable * scale;
      const missingW = item.missing * scale;

      return [
        { x: leftPadding, w: availableW, color: availableColor },
        { x: leftPadding + availableW, w: onLoanW, color: onLoanColor },
        {
          x: leftPadding + availableW + onLoanW,
          w: notAvailableW,
          color: notAvailableColor,
        },
        {
          x: leftPadding + availableW + onLoanW + notAvailableW,
          w: missingW,
          color: missingColor,
        },
      ];
    } else {
      // For checkouts and price modes, calculate the status-based breakdown from the raw totals
      const scale = totalWidth / xMax;
      const barWidth = item.displayValue * scale;
      const totalItems =
        item.available + item.onLoan + item.notAvailable + item.missing;

      if (totalItems === 0 || barWidth === 0) {
        return [{ x: leftPadding, w: 0, color: availableColor }];
      }

      // Get the raw status totals from the original chart data
      const originalItem = item.chartData;
      let availableValue = 0,
        onLoanValue = 0,
        notAvailableValue = 0,
        missingValue = 0,
        excludedValue = 0;

      if (displayMode === "checkouts") {
        // Use status-specific checkout data if available
        availableValue = originalItem.availableDetails?.totalCharges || 0;
        onLoanValue = originalItem.onLoanDetails?.totalCharges || 0;
        notAvailableValue = originalItem.notAvailableDetails?.totalCharges || 0;
        missingValue = originalItem.missingDetails?.totalCharges || 0;
      } else if (displayMode === "price") {
        // Use status-specific price data if available
        availableValue = originalItem.availableDetails?.totalPrice || 0;
        onLoanValue = originalItem.onLoanDetails?.totalPrice || 0;
        notAvailableValue = originalItem.notAvailableDetails?.totalPrice || 0;
        missingValue = originalItem.missingDetails?.totalPrice || 0;
      } else if (displayMode === "onLoanPercent") {
        const percentScale = totalItems > 0 ? 100 / totalItems : 0;
        availableValue = item.available * percentScale;
        onLoanValue = item.onLoan * percentScale;
        notAvailableValue = item.notAvailable * percentScale;
        missingValue = item.missing * percentScale;
      }

      // Calculate segment widths based on actual values
      let totalValue =
        availableValue +
        onLoanValue +
        notAvailableValue +
        missingValue +
        excludedValue;

      // For onLoanPercent mode, total is always 100
      if (displayMode === "onLoanPercent") {
        totalValue = 100;
      }

      const valueScale = totalValue > 0 ? barWidth / totalValue : 0;

      const availableW = availableValue * valueScale;
      const onLoanW = onLoanValue * valueScale;
      const notAvailableW = notAvailableValue * valueScale;
      const missingW = missingValue * valueScale;

      return [
        { x: leftPadding, w: availableW, color: availableColor },
        { x: leftPadding + availableW, w: onLoanW, color: onLoanColor },
        {
          x: leftPadding + availableW + onLoanW,
          w: notAvailableW,
          color: notAvailableColor,
        },
        {
          x: leftPadding + availableW + onLoanW + notAvailableW,
          w: missingW,
          color: missingColor,
        },
      ];
    }
  };

  // SIMPLIFIED: Helper function to get display label
  const getDisplayLabel = () => {
    const modeLabels = {
      items: "Items",
      checkouts: "Checkouts",
      price: "Price",
      onLoanPercent: "On-Loan %",
      pricePerCheckout: "Price per Checkout",
      relativeUse: "Relative Use",
    };

    if (displayMode === "onLoanPercent") {
      return "On-Loan Percentage";
    }

    return `Total ${modeLabels[displayMode]}`;
  };

  // SIMPLIFIED: Helper function to format display value
  const formatDisplayValue = (value: number) => {
    if (displayMode === "price") {
      return `$${value.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    }
    if (displayMode === "onLoanPercent") {
      return `${value.toFixed(1)}%`;
    }
    return Math.round(value).toString();
  };

  // Helper function to truncate text
  const truncateText = (text: string, maxLength: number): string => {
    return text.length > maxLength
      ? text.substring(0, maxLength - 2) + "..."
      : text;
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

  // Calculate tooltip position using absolute screen coordinates
  const getTooltipPosition = (pageX: number, pageY: number) => {
    const { width: screenWidth, height: screenHeight } =
      Dimensions.get("window");

    const tooltipWidth =
      screenWidth < 400 ? Math.min(320, screenWidth - 20) : 380;
    const tooltipHeight = 280;
    const margin = 10;

    let leftPos = pageX - tooltipWidth / 2;
    if (leftPos < margin) {
      leftPos = margin;
    } else if (leftPos + tooltipWidth > screenWidth - margin) {
      leftPos = screenWidth - tooltipWidth - margin;
    }

    let topPos = pageY - tooltipHeight - 10;
    if (topPos < margin) {
      topPos = pageY + 30;
    }
    if (topPos + tooltipHeight > screenHeight - margin) {
      topPos = Math.max(margin, screenHeight - tooltipHeight - margin);
    }

    return { left: leftPos, top: topPos, width: tooltipWidth };
  };

  // IMPROVED: Enhanced bar press handler with better touch targeting
  const createBarPressHandler = (item: any, barIndex: number) => (e: any) => {
    // Calculate position based on bar properties
    const y = getBarY(barIndex);
    const segments = getBarSegments(item);
    const totalWidth = segments.reduce((acc, seg) => acc + seg.w, 0);
    const clickX = leftPadding + totalWidth / 2;
    const clickY = y + barHeight / 2;

    containerRef.current?.measure((_fx, _fy, _w, _h, px, py) => {
      const position = getTooltipPosition(px + clickX, py + clickY);
      setTooltip({
        visible: true,
        x: clickX,
        y: clickY,
        pageLeft: position.left,
        pageTop: position.top,
        item,
      });
    });
  };

  return (
    <View ref={containerRef} style={themedStyles.container}>
      {/* Remove Display Mode Controls - now handled by ChartDisplay */}

      {/* Legend - show for all modes */}
      <View style={themedStyles.legendContainer}>
        <View style={themedStyles.legendItem}>
          <View style={themedStyles.legendRow}>
            <View
              style={[
                themedStyles.legendColorBox,
                { backgroundColor: availableColor },
              ]}
            />
            <Text style={themedStyles.legendText}>Available</Text>
          </View>

          <View style={themedStyles.legendRow}>
            <View
              style={[
                themedStyles.legendColorBox,
                { backgroundColor: onLoanColor },
              ]}
            />
            <Text style={themedStyles.legendText}>On Loan</Text>
          </View>

          <View style={themedStyles.legendRow}>
            <View
              style={[
                themedStyles.legendColorBox,
                { backgroundColor: notAvailableColor },
              ]}
            />
            <Text style={themedStyles.legendText}>Not Available</Text>
          </View>

          <View style={themedStyles.legendRow}>
            <View
              style={[
                themedStyles.legendColorBox,
                { backgroundColor: missingColor },
              ]}
            />
            <Text style={themedStyles.legendText}>Missing</Text>
          </View>
        </View>
      </View>

      <View
        style={{ height: calculatedChartHeight, width: "100%" }}
        onLayout={(e) => {
          setChartWidth(e.nativeEvent.layout.width);
          setChartHeight(e.nativeEvent.layout.height);
        }}
      >
        <Svg width={chartWidth || 350} height={calculatedChartHeight}>
          {/* Y axis: category labels - updated with wrapping */}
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
          {/* X axis: value labels - updated for new scaling */}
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
                  y={calculatedChartHeight - bottomPadding + 12}
                  fontSize={9}
                  fill={colours.text}
                  textAnchor="middle"
                >
                  {displayMode === "price" ? `$${value}` : value}
                </SvgText>
              );
            })}
          </G>
          {/* Bars - updated for new display modes */}
          <G>
            {chartData.map((item, idx) => {
              const y = getBarY(idx);
              const segments = getBarSegments(item);
              const handleBarPress = createBarPressHandler(item, idx);

              return (
                <G key={item.category}>
                  {/* IMPROVED: Larger invisible touch target */}
                  <Rect
                    x={leftPadding - 5}
                    y={y - 5}
                    width={Math.max(
                      segments.reduce((acc, seg) => acc + seg.w, 0) + 10,
                      50,
                    )}
                    height={barHeight + 10}
                    fill="transparent"
                    onPress={handleBarPress}
                    onPressIn={handleBarPress}
                  />

                  {/* Visible bar segments */}
                  {segments.map((seg, i) =>
                    seg.w > 0 ? (
                      <Rect
                        key={i}
                        x={seg.x}
                        y={y}
                        width={seg.w}
                        height={barHeight}
                        fill={seg.color}
                        ry={3}
                        pointerEvents="none"
                      />
                    ) : null,
                  )}

                  {/* Value label at end of bar */}
                  <SvgText
                    x={Math.min(
                      leftPadding +
                        segments.reduce((acc, seg) => acc + seg.w, 0) +
                        6,
                      (chartWidth || 350) - rightPadding,
                    )}
                    y={y + barHeight / 2 + 2}
                    fontSize={10}
                    fill={colours.text}
                    textAnchor="start"
                    alignmentBaseline="middle"
                    pointerEvents="none"
                  >
                    {formatDisplayValue(item.displayValue)}
                  </SvgText>
                </G>
              );
            })}
          </G>
          {/* X axis line */}
          <Rect
            x={leftPadding}
            y={calculatedChartHeight - bottomPadding}
            width={(chartWidth || 350) - leftPadding - rightPadding}
            height={1}
            fill="#bbb"
          />
        </Svg>
      </View>

      {/* Modal tooltip overlay — renders above all container bounds */}
      <Modal
        visible={tooltip.visible}
        transparent
        animationType="none"
        onRequestClose={() =>
          setTooltip({ visible: false, x: 0, y: 0, pageLeft: 0, pageTop: 0 })
        }
      >
        <TouchableOpacity
          style={{ flex: 1 }}
          onPress={() =>
            setTooltip({ visible: false, x: 0, y: 0, pageLeft: 0, pageTop: 0 })
          }
          activeOpacity={1}
        >
          {tooltip.item && (
            <View
              style={{
                position: "absolute",
                left: tooltip.pageLeft,
                top: tooltip.pageTop,
                zIndex: 9999,
                pointerEvents: "none",
              }}
            >
              {getTooltipContent(tooltip.item)}
            </View>
          )}
        </TouchableOpacity>
      </Modal>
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
    // Remove all control-related styles
    legendContainer: {
      paddingHorizontal: 0,
      paddingVertical: 4,
      marginBottom: 6,
      backgroundColor: colours.panelBackground,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colours.border,
    },
    legendItem: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      justifyContent: "space-around",
      gap: 4,
    },
    legendRow: {
      flexDirection: "row",
      alignItems: "center",
      marginHorizontal: 1,
    },
    legendColorBox: {
      width: 10,
      height: 10,
      borderRadius: 2,
      marginRight: 3,
    },
    legendText: {
      fontSize: 9,
      color: colours.text,
      flexShrink: 0,
    },
  });

export default StackedChartView;
