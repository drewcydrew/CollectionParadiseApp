import React, { useMemo, useState, useEffect } from "react";
import { View, StyleSheet, Text, TouchableOpacity } from "react-native";
import Svg, { Rect, Text as SvgText, Line } from "react-native-svg";
import { ChartData, ChartSection } from "../../types/types";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { Platform } from "react-native";
import ActivityGanttTooltip from "./ActivityGanttTooltip";

interface ActivityGanttChartProps {
  chartSection: ChartSection;
  displayMode?:
    | "items"
    | "checkouts"
    | "price"
    | "onLoanPercent"
    | "pricePerCheckout"
    | "relativeUse";
  valueType?: "total" | "average";
  onBarPress?: (item: any) => void;
}

const ActivityGanttChart: React.FC<ActivityGanttChartProps> = ({
  chartSection,
  displayMode = "items",
  valueType = "total",
  onBarPress,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  // NEW: Scale bar height toggle - keep this internal control
  const [scaleBarHeight, setScaleBarHeight] = useState<boolean>(false);

  const [tooltip, setTooltip] = React.useState<{
    visible: boolean;
    x: number;
    y: number;
    item?: any;
  }>({ visible: false, x: 0, y: 0 });

  // Screen width state
  const [screenWidth, setScreenWidth] = React.useState(400);

  // Helper for date formatting - moved before early return
  const formatDate = (date: Date) =>
    `${date.getMonth() + 1}/${date.getDate()}/${date.getFullYear()}`;

  // Prepare data - SIMPLIFIED to use only totals
  const ganttData = useMemo(() => {
    // Guard against empty data
    if (!chartSection?.itemsByCategory?.length) {
      return { items: [], startDate: new Date(), endDate: new Date() };
    }

    // Only use categories with valid earliestDate and latestDate
    const items = chartSection.itemsByCategory
      .map((cat, idx) => {
        // Use the data directly from ChartData (already filtered by ChartDisplay)
        const totalItems = cat.count || 0;
        const totalCheckouts = cat.totalCharges || 0;
        const totalPrice = cat.totalPrice || 0;
        const onLoan = cat.onLoan || 0;

        // Calculate on-loan percentage
        const onLoanPercent = totalItems > 0 ? (onLoan / totalItems) * 100 : 0;

        // Calculate price per checkout
        const pricePerCheckout =
          totalCheckouts > 0 ? totalPrice / totalCheckouts : 0;

        // SIMPLIFIED: Always use totals, no averages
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

        // Get dates - use original dates directly from ChartData
        let filteredEarliestDate: Date | undefined;
        let filteredLatestDate: Date | undefined;

        if (cat.earliestDate) {
          filteredEarliestDate = new Date(cat.earliestDate);
        }
        if (cat.latestDate) {
          filteredLatestDate = new Date(cat.latestDate);
        }

        return {
          ...cat,
          count: totalItems,
          totalCharges: totalCheckouts,
          totalPrice: totalPrice,
          displayValue, // Add display value
          // Use dates from ChartData
          earliestDate: filteredEarliestDate,
          latestDate: filteredLatestDate,
          color: cat.color || getCategoryColor(idx),
          displayTitle: cat.category,
          // Keep original ChartData for tooltip
          chartData: cat,
        };
      })
      .filter(
        (cat) =>
          cat.earliestDate &&
          cat.latestDate &&
          !isNaN(cat.earliestDate.getTime()) &&
          !isNaN(cat.latestDate.getTime()) &&
          cat.earliestDate <= cat.latestDate &&
          cat.count > 0, // Only show categories with items
      );

    if (items.length === 0)
      return { items: [], startDate: new Date(), endDate: new Date() };

    const allDates: Date[] = items.flatMap((item) => [
      item.earliestDate!,
      item.latestDate!,
    ]);

    const minDate =
      allDates.length > 0
        ? new Date(Math.min(...allDates.map((date: Date) => date.getTime())))
        : new Date(new Date().getFullYear() - 10, 0, 1);

    const maxDate =
      allDates.length > 0
        ? new Date(Math.max(...allDates.map((date: Date) => date.getTime())))
        : new Date();

    return {
      items,
      startDate: minDate,
      endDate: maxDate,
      totalDays:
        Math.floor(
          (maxDate.getTime() - minDate.getTime()) / (1000 * 60 * 60 * 24),
        ) || 1,
    };
  }, [chartSection, displayMode]);

  // SIMPLIFIED: Calculate dynamic total based on display mode only
  const calculateTotal = () => {
    if (displayMode === "items") {
      return ganttData.items.reduce((sum, item) => sum + item.count, 0);
    } else if (displayMode === "checkouts") {
      return ganttData.items.reduce((sum, item) => sum + item.totalCharges, 0);
    } else if (displayMode === "price") {
      return ganttData.items.reduce((sum, item) => sum + item.totalPrice, 0);
    } else if (displayMode === "onLoanPercent") {
      // For on-loan percentage, calculate overall average percentage
      const totalItems = ganttData.items.reduce(
        (sum, item) => sum + item.count,
        0,
      );
      const totalOnLoan = ganttData.items.reduce(
        (sum, item) => sum + (item.chartData.onLoan || 0),
        0,
      );
      return totalItems > 0 ? (totalOnLoan / totalItems) * 100 : 0;
    } else if (displayMode === "pricePerCheckout") {
      // For price per checkout, calculate overall average
      const totalPrice = ganttData.items.reduce(
        (sum, item) => sum + item.totalPrice,
        0,
      );
      const totalCheckouts = ganttData.items.reduce(
        (sum, item) => sum + item.totalCharges,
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
      onLoanPercent: "avg on-loan %",
      pricePerCheckout: "avg per checkout",
      relativeUse: "relative use",
    };

    if (displayMode === "onLoanPercent") {
      return "Overall average on-loan percentage";
    }

    if (displayMode === "pricePerCheckout") {
      return "Overall average price per checkout";
    }

    if (displayMode === "relativeUse") {
      return "Baseline (1.0 = proportional use)";
    }

    return modeLabels[displayMode];
  };

  // NEW: Helper function to format display value
  const formatDisplayValue = (value: number) => {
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
    return Math.round(value).toString();
  };

  // NEW: Helper function to format bar text including per-year info in scaled mode
  const formatBarText = (value: number, startDate: Date, endDate: Date) => {
    const totalText = formatDisplayValue(value);

    if (!scaleBarHeight) {
      // Uniform mode: just show total
      return totalText;
    }

    // Scaled mode: show total and per-year rate
    const durationMs = endDate.getTime() - startDate.getTime();
    const durationYears = durationMs / (1000 * 60 * 60 * 24 * 365.25);

    if (durationYears === 0) return totalText;

    const perYear = value / durationYears;

    // Format per-year value based on display mode
    let perYearText: string;
    if (displayMode === "price" || displayMode === "pricePerCheckout") {
      perYearText = `$${perYear.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    } else if (displayMode === "onLoanPercent") {
      perYearText = `${perYear.toFixed(1)}%`;
    } else {
      perYearText = Math.round(perYear).toString();
    }

    return `${totalText} (${perYearText}/yr)`;
  };

  const total = calculateTotal();

  // Helper for bar positions
  const getBarX = (startDate: Date) => {
    const totalMs = ganttData.endDate.getTime() - ganttData.startDate.getTime();
    return (
      leftPadding +
      ((startDate.getTime() - ganttData.startDate.getTime()) / totalMs) *
        (chartWidth - leftPadding - rightPadding)
    );
  };
  const getBarWidth = (startDate: Date, endDate: Date) => {
    const totalMs = ganttData.endDate.getTime() - ganttData.startDate.getTime();
    return Math.max(
      ((endDate.getTime() - startDate.getTime()) / totalMs) *
        (chartWidth - leftPadding - rightPadding),
      2,
    );
  };

  // Chart dimensions - use screen width directly
  const chartWidth = screenWidth;
  const leftPadding = 120; // Increased for y-axis labels
  const rightPadding = 30;
  const topPadding = 50;
  const minBarHeight = 8; // Minimum bar height
  const maxBarHeight = 96; // NEW: Increased from 32 to 96 (3x larger)
  const uniformBarHeight = 18; // Default uniform height (original height)
  const barGap = 14;

  // SIMPLIFIED: Calculate bar height based on metric per year of activity
  const getBarHeight = (
    displayValue: number,
    startDate: Date,
    endDate: Date,
  ): number => {
    // If scaling is disabled, return uniform height
    if (!scaleBarHeight) {
      return uniformBarHeight;
    }

    if (displayValue === 0) return minBarHeight;

    // Calculate duration in years
    const durationMs = endDate.getTime() - startDate.getTime();
    const durationYears = durationMs / (1000 * 60 * 60 * 24 * 365.25);

    if (durationYears === 0) return minBarHeight;

    // Calculate metric per year
    const metricPerYear = displayValue / durationYears;

    // Find max metric per year across all items for scaling
    const maxMetricPerYear = Math.max(
      ...ganttData.items.map((item) => {
        const dur =
          (item.latestDate!.getTime() - item.earliestDate!.getTime()) /
          (1000 * 60 * 60 * 24 * 365.25);
        return dur > 0 ? item.displayValue / dur : 0;
      }),
    );

    if (maxMetricPerYear === 0) return minBarHeight;

    // Scale height proportionally
    const ratio = metricPerYear / maxMetricPerYear;
    const scaledHeight = minBarHeight + ratio * (maxBarHeight - minBarHeight);

    return Math.max(scaledHeight, minBarHeight);
  };

  // UPDATED: Calculate dynamic chart height using simplified formula
  const calculatedChartHeight = useMemo(() => {
    if (ganttData.items.length === 0) return 120 + 60;

    const totalBarHeight = ganttData.items.reduce((sum, item) => {
      return (
        sum +
        getBarHeight(item.displayValue, item.earliestDate!, item.latestDate!)
      );
    }, 0);

    const totalGaps = Math.max(0, ganttData.items.length - 1) * barGap;

    return topPadding + 60 + totalBarHeight + totalGaps + 10;
  }, [ganttData.items, displayMode, scaleBarHeight]);

  const chartHeight = calculatedChartHeight;

  // UPDATED: Helper to get bar Y position using simplified formula
  const getBarY = (index: number): number => {
    let yPosition = topPadding + 10;

    // Sum up heights of all previous bars and gaps
    for (let i = 0; i < index; i++) {
      yPosition +=
        getBarHeight(
          ganttData.items[i].displayValue,
          ganttData.items[i].earliestDate!,
          ganttData.items[i].latestDate!,
        ) + barGap;
    }

    return yPosition;
  };

  // Generate gridlines (every year) - moved after chart dimensions are defined
  const gridlines = useMemo(() => {
    const lines = [];
    const startYear = ganttData.startDate.getFullYear();
    const endYear = ganttData.endDate.getFullYear();
    for (let year = startYear; year <= endYear; year++) {
      const date = new Date(year, 0, 1);
      if (date < ganttData.startDate) continue;
      if (date > ganttData.endDate) break;
      const x = getBarX(date);
      lines.push({ x, year });
    }
    return lines;
  }, [
    ganttData.startDate,
    ganttData.endDate,
    leftPadding,
    rightPadding,
    chartWidth,
  ]);

  // Custom Gantt tooltip showing date information
  const getTooltipContent = (item: ChartData) => {
    return <ActivityGanttTooltip item={item} />;
  };

  // Guard against empty data - moved after all hooks
  if (!chartSection?.itemsByCategory?.length || ganttData.items.length === 0) {
    return (
      <View style={themedStyles.container}>
        <Text
          style={{ color: colours.idleText, textAlign: "center", margin: 16 }}
        >
          No activity data available.
        </Text>
      </View>
    );
  }

  // IMPROVED: Calculate tooltip dimensions and position
  const getTooltipPosition = (x: number, y: number) => {
    const tooltipWidth =
      screenWidth < 400 ? Math.min(320, screenWidth - 20) : 420;
    const tooltipHeight = 280;
    const margin = 20;

    let leftPos = x - tooltipWidth / 2;
    if (leftPos < margin) {
      leftPos = margin;
    } else if (leftPos + tooltipWidth > chartWidth - margin) {
      leftPos = chartWidth - tooltipWidth - margin;
    }

    let topPos = y - tooltipHeight - 10;
    if (topPos < margin) {
      topPos = y + 30;
    }
    if (topPos + tooltipHeight > chartHeight - margin) {
      topPos = Math.max(margin, (chartHeight - tooltipHeight) / 2);
    }

    return { left: leftPos, top: topPos, width: tooltipWidth };
  };

  // IMPROVED: Enhanced bar press handler with variable bar heights
  const createBarPressHandler =
    (
      item: any,
      barX: number,
      barY: number,
      barWidth: number,
      barHeight: number,
    ) =>
    (e: any) => {
      let clickX, clickY;

      if (Platform.OS === "web") {
        const containerRect = e.currentTarget
          .closest("div")
          .getBoundingClientRect();
        clickX = e.clientX - containerRect.left;
        clickY = e.clientY - containerRect.top;
      } else {
        // For mobile, calculate position based on bar center
        clickX = barX + barWidth / 2;
        clickY = barY + barHeight / 2;
      }

      setTooltip({
        visible: true,
        x: clickX,
        y: clickY,
        item: item.chartData,
      });

      if (onBarPress) {
        onBarPress(item);
      }
    };

  return (
    <View style={themedStyles.containerWrapper}>
      <View
        style={{ width: "100%" }}
        onLayout={(e) => setScreenWidth(e.nativeEvent.layout.width)}
      >
        {/* Scale bar height control above the graph */}
        <View style={themedStyles.controlsContainer}>
          <View style={themedStyles.controlGroup}>
            <TouchableOpacity
              style={themedStyles.checkboxContainer}
              onPress={() => setScaleBarHeight(!scaleBarHeight)}
              accessibilityLabel={`${
                scaleBarHeight ? "Disable" : "Enable"
              } bar height scaling`}
            >
              <View
                style={[
                  themedStyles.checkbox,
                  scaleBarHeight && themedStyles.checkboxChecked,
                ]}
              >
                {scaleBarHeight && (
                  <Text style={themedStyles.checkboxIcon}>✓</Text>
                )}
              </View>
              <Text style={themedStyles.checkboxLabel}>Scale bar height</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={{ position: "relative", width: "100%" }}>
          <Svg width={chartWidth} height={chartHeight}>
            {/* Timeline axis */}
            <Rect
              x={leftPadding}
              y={topPadding}
              width={chartWidth - leftPadding - rightPadding}
              height={1}
              fill={colours.border}
            />
            {/* Vertical gridlines and year labels */}
            {gridlines.map((line, idx) => (
              <React.Fragment key={idx}>
                <Line
                  x1={line.x}
                  y1={topPadding}
                  x2={line.x}
                  y2={chartHeight - 24}
                  stroke="#e0e0e0"
                  strokeWidth={1}
                />
                {/* Year label at top */}
                <SvgText
                  x={line.x}
                  y={topPadding - 18}
                  fontSize={10}
                  fill={colours.text}
                  textAnchor="middle"
                  transform={`rotate(-90, ${line.x}, ${topPadding - 18})`}
                >
                  {line.year}
                </SvgText>
                {/* Year label at bottom */}
                <SvgText
                  x={line.x}
                  y={chartHeight - 10}
                  fontSize={10}
                  fill={colours.text}
                  textAnchor="middle"
                  transform={`rotate(-90, ${line.x}, ${chartHeight - 10})`}
                >
                  {line.year}
                </SvgText>
              </React.Fragment>
            ))}
            {/* Y-axis labels for each category */}
            {ganttData.items.map((item, idx) => {
              const y = getBarY(idx);
              const height = getBarHeight(
                item.displayValue,
                item.earliestDate!,
                item.latestDate!,
              );

              return (
                <SvgText
                  key={`label-${idx}`}
                  x={leftPadding - 10}
                  y={y + height / 2}
                  fontSize={11}
                  fill={colours.text}
                  textAnchor="end"
                  alignmentBaseline="middle"
                  fontWeight="500"
                >
                  {item.displayTitle.length > 15
                    ? item.displayTitle.substring(0, 13) + "..."
                    : item.displayTitle}
                </SvgText>
              );
            })}

            {/* Bars with simplified height scaling */}
            {ganttData.items.map((item, idx) => {
              const x = getBarX(item.earliestDate!);
              const width = getBarWidth(item.earliestDate!, item.latestDate!);
              const y = getBarY(idx);
              const height = getBarHeight(
                item.displayValue,
                item.earliestDate!,
                item.latestDate!,
              );
              const handleBarPress = createBarPressHandler(
                item,
                x,
                y,
                width,
                height,
              );

              return (
                <React.Fragment key={idx}>
                  {/* IMPROVED: Larger invisible touch target for better Android support */}
                  <Rect
                    x={Math.max(0, x - 10)} // Extend touch area left
                    y={y - 5} // Extend touch area up
                    width={Math.max(width + 20, 40)} // Ensure minimum touch width
                    height={height + 10} // Use variable height + padding
                    fill="transparent"
                    onPress={handleBarPress}
                    onPressIn={handleBarPress}
                  />

                  {/* Visible bar with area-based variable height */}
                  <Rect
                    x={x}
                    y={y}
                    width={width}
                    height={height} // Use area-calculated height
                    fill={item.color}
                    rx={4}
                    pointerEvents="none" // Let the invisible rect handle events
                  />

                  {/* UPDATED: Yearly tick marks adjusted for variable height */}
                  {typeof item.totalCharges === "number" &&
                    item.totalCharges > 0 &&
                    item.earliestDate &&
                    item.latestDate &&
                    (() => {
                      // Calculate duration in years
                      const durationYears =
                        (item.latestDate.getTime() -
                          item.earliestDate.getTime()) /
                        (1000 * 60 * 60 * 24 * 365.25);

                      // Only show tick marks if duration is more than 1 year
                      if (durationYears <= 1) return null;

                      // Calculate the number of year marks (rounded to nearest integer)
                      const yearMarks = Math.floor(durationYears);

                      // Only show if we have at least 2 year marks
                      if (yearMarks < 2) return null;

                      const tickSpacing = width / durationYears; // Space per year
                      const ticks = [];

                      // Create tick marks for each year
                      for (let i = 1; i < yearMarks; i++) {
                        const tickX = x + i * tickSpacing;
                        ticks.push(
                          <Line
                            key={`tick-${idx}-${i}`}
                            x1={tickX}
                            y1={y + 2}
                            x2={tickX}
                            y2={y + height - 2} // Use area-calculated height
                            stroke={"rgba(0, 0, 0, 0.4)"}
                            strokeWidth={0.5}
                          />,
                        );
                      }
                      return ticks;
                    })()}

                  {/* Optional: Display value on wider bars */}
                  {width > 60 && (
                    <>
                      {/* Text shadow/outline for better readability */}
                      <SvgText
                        x={x + width / 2}
                        y={y + height / 2 + 3}
                        fontSize={Math.min(15, Math.max(10, height / 2.2))}
                        fill="rgba(0, 0, 0, 0.4)"
                        textAnchor="middle"
                        alignmentBaseline="middle"
                        fontWeight="700"
                        pointerEvents="none"
                        stroke="rgba(0, 0, 0, 0.3)"
                        strokeWidth={1.5}
                      >
                        {formatBarText(
                          item.displayValue,
                          item.earliestDate!,
                          item.latestDate!,
                        )}
                      </SvgText>
                      {/* Main white text */}
                      <SvgText
                        x={x + width / 2}
                        y={y + height / 2 + 3}
                        fontSize={Math.min(15, Math.max(10, height / 2.2))}
                        fill="#fff"
                        textAnchor="middle"
                        alignmentBaseline="middle"
                        fontWeight="700"
                        pointerEvents="none"
                      >
                        {formatBarText(
                          item.displayValue,
                          item.earliestDate!,
                          item.latestDate!,
                        )}
                      </SvgText>
                    </>
                  )}
                </React.Fragment>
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
    </View>
  );
};

// Use a color palette for bars
const getCategoryColor = (idx: number): string => {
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
    "#00B8D4",
    "#C51162",
    "#FFD600",
    "#00C853",
    "#FF3D00",
    "#2962FF",
    "#AA00FF",
    "#AEEA00",
    "#FF6D00",
    "#00BFAE",
  ];
  return colors[idx % colors.length];
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      width: "100%",
      height: 250,
      alignItems: "center",
      justifyContent: "center",
    },
    // NEW: Wrapper container for the entire component
    containerWrapper: {
      width: "100%",
    },
    // NEW: Total display styles (matching other charts)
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
    // NEW: Control styles (matching other charts)
    controlsContainer: {
      paddingHorizontal: 4,
      paddingVertical: 6,
      backgroundColor: colours.panelBackground,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    controlGroup: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 4,
      flexWrap: "wrap",
    },
    // Remove display mode control styles, keep checkbox styles
    checkboxContainer: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 4,
      paddingHorizontal: 8,
    },
    checkbox: {
      width: 16,
      height: 16,
      borderRadius: 3,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
      marginRight: 8,
      justifyContent: "center",
      alignItems: "center",
    },
    checkboxChecked: {
      backgroundColor: colours.primary,
      borderColor: colours.primary,
    },
    checkboxIcon: {
      color: "#fff",
      fontSize: 10,
      fontWeight: "bold",
    },
    checkboxLabel: {
      fontSize: 12,
      color: colours.text,
      fontWeight: "500",
    },
  });

export default ActivityGanttChart;
