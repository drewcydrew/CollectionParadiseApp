import React, { useEffect } from "react";
import {
  View,
  StyleSheet,
  Text,
  TouchableOpacity,
  // useColorScheme,
} from "react-native";
import { useTheme } from "../../context/ThemeContext";

// ────────── Cross-platform SVG ──────────
import Svg, { Path, Text as SvgText, G, Line } from "react-native-svg";

import { lightColours } from "../../styles/colours";
import ChartTooltip from "./ChartTooltip";
import {
  PieChartProps,
  PieChartItem,
  preparePieChartData,
  formatPieValue,
} from "./PieChartTypes";

// Native-only slice type — extends PieChartItem with SVG angle data
type PieSlice = PieChartItem & { startAngle: number; endAngle: number };

/**
 * A cross-platform pie chart component that renders pie charts from ChartSection data
 */
const PieChartView: React.FC<PieChartProps> = ({
  chartSection,
  displayMode = "items",
  valueType = "total",
  overallTotalValue,
  selectedTotalValue,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const [tooltip, setTooltip] = React.useState<{
    visible: boolean;
    x: number;
    y: number;
    item?: any;
  }>({ visible: false, x: 0, y: 0 });
  const [containerWidth, setContainerWidth] = React.useState(400);
  const [containerHeight, setContainerHeight] = React.useState(300);

  // Remove the useEffect and displayMode/valueType state since they come from props

  // Guard against empty data
  if (!chartSection?.itemsByCategory?.length) {
    return <View style={themedStyles.container} />;
  }

  // Prepare data using shared helper (also used by PieChart.web.tsx)
  const preparedItems = preparePieChartData(
    chartSection,
    displayMode,
    valueType,
    colours,
  );
  preparedItems.sort((a, b) => b.value - a.value);

  // Format a slice value for display (shared helper)
  const formatDisplayValue = (value: number) =>
    formatPieValue(value, displayMode, valueType);

  // Helper functions for SVG pie chart
  const polarToCartesian = (
    centerX: number,
    centerY: number,
    radius: number,
    angleInDegrees: number,
  ) => {
    const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180.0;
    return {
      x: centerX + radius * Math.cos(angleInRadians),
      y: centerY + radius * Math.sin(angleInRadians),
    };
  };

  const describeArc = (
    x: number,
    y: number,
    radius: number,
    startAngle: number,
    endAngle: number,
  ) => {
    const start = polarToCartesian(x, y, radius, endAngle);
    const end = polarToCartesian(x, y, radius, startAngle);
    const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";

    return [
      "M",
      x,
      y,
      "L",
      start.x,
      start.y,
      "A",
      radius,
      radius,
      0,
      largeArcFlag,
      0,
      end.x,
      end.y,
      "Z",
    ].join(" ");
  };

  // Compute SVG arc angles (native-only — recharts handles layout on web)
  const slices: PieSlice[] = preparedItems.map((item) => ({
    ...item,
    startAngle: 0,
    endAngle: 0,
  }));
  let currentAngle = 0;
  slices.forEach((slice) => {
    slice.startAngle = currentAngle;
    slice.endAngle = currentAngle + (slice.percentage / 100) * 360;
    currentAngle = slice.endAngle;
  });

  // SIMPLIFIED: Create tooltip content using ChartData directly
  const getTooltipContent = (item: any) => {
    if (!item || !item.chartData) return null;

    const totalSelectedValue =
      selectedTotalValue ??
      preparedItems.reduce(
        (sum, currentItem) => sum + (currentItem.value || 0),
        0,
      );
    const overallValue = overallTotalValue ?? totalSelectedValue;
    const overallPercentage =
      overallValue > 0 ? ((item.value || 0) / overallValue) * 100 : 0;
    const selectedPercentage =
      totalSelectedValue > 0
        ? ((item.value || 0) / totalSelectedValue) * 100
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

  // IMPROVED: Calculate tooltip dimensions and position
  const getTooltipPosition = (x: number, y: number) => {
    // Responsive tooltip sizing
    const screenWidth = containerWidth;
    const screenHeight = containerHeight;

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

  // IMPROVED: Enhanced slice press handler with better touch targeting
  const createSlicePressHandler =
    (slice: any, centerX: number, centerY: number, radius: number) =>
    (e: any) => {
      // Calculate position based on slice angle for consistent behavior
      const midAngle = (slice.startAngle + slice.endAngle) / 2;
      const labelDistance = radius + 20;
      const labelPos = polarToCartesian(
        centerX,
        centerY,
        labelDistance,
        midAngle,
      );
      const clickX = labelPos.x;
      const clickY = labelPos.y;

      setTooltip({
        visible: true,
        x: clickX,
        y: clickY,
        item: slice,
      });
    };

  return (
    <View style={themedStyles.container}>
      {/* Cross-platform implementation using react-native-svg */}
      <View
        style={{ position: "relative", flex: 1 }}
        onLayout={(e) => {
          setContainerWidth(e.nativeEvent.layout.width);
          setContainerHeight(e.nativeEvent.layout.height);
        }}
      >
        <Svg width="100%" height="100%" viewBox="0 0 400 380">
          <G>
            {slices.map((slice, index) => {
              const centerX = 200;
              const centerY = 190;
              const radius = 110;

              // Handle single slice (full circle) case
              if (slices.length === 1) {
                const handlePress = createSlicePressHandler(
                  slice,
                  centerX,
                  centerY,
                  radius,
                );

                return (
                  <G key={index}>
                    {/* IMPROVED: Larger invisible touch target for better Android support */}
                    <Path
                      d={`M ${centerX} ${centerY} m -${radius + 10} 0 a ${
                        radius + 10
                      } ${radius + 10} 0 1 0 ${(radius + 10) * 2} 0 a ${
                        radius + 10
                      } ${radius + 10} 0 1 0 -${(radius + 10) * 2} 0`}
                      fill="transparent"
                      onPress={handlePress}
                      onPressIn={handlePress}
                    />

                    {/* Visible circle */}
                    <Path
                      d={`M ${centerX} ${centerY} m -${radius} 0 a ${radius} ${radius} 0 1 0 ${
                        radius * 2
                      } 0 a ${radius} ${radius} 0 1 0 -${radius * 2} 0`}
                      fill={slice.color}
                      stroke="#fff"
                      strokeWidth={2}
                      pointerEvents="none"
                    />

                    {/* NEW: Center percentage for single slice */}
                    <SvgText
                      x={centerX}
                      y={centerY}
                      fontSize={16}
                      fill="#fff"
                      fontWeight="600"
                      textAnchor="middle"
                      alignmentBaseline="central"
                      pointerEvents="none"
                    >
                      100%
                    </SvgText>

                    <SvgText
                      x={centerX + radius + 30}
                      y={centerY}
                      fontSize={12}
                      fill={colours.text}
                      textAnchor="start"
                      alignmentBaseline="middle"
                      pointerEvents="none"
                    >
                      {slice.name}: {slice.percentage.toFixed(1)}%
                    </SvgText>
                    <Line
                      x1={centerX + radius}
                      y1={centerY}
                      x2={centerX + radius + 25}
                      y2={centerY}
                      stroke={colours.text}
                      strokeWidth={1}
                      pointerEvents="none"
                    />
                  </G>
                );
              }

              // Skip slices with no value
              if (slice.value === 0) return null;

              const pathData = describeArc(
                centerX,
                centerY,
                radius,
                slice.startAngle,
                slice.endAngle,
              );

              // Create larger touch target path for small slices
              const touchRadius = Math.max(radius + 15, radius * 1.3);
              const touchPathData = describeArc(
                centerX,
                centerY,
                touchRadius,
                Math.max(0, slice.startAngle - 5),
                Math.min(360, slice.endAngle + 5),
              );

              const handlePress = createSlicePressHandler(
                slice,
                centerX,
                centerY,
                radius,
              );

              // Calculate label position
              const midAngle = (slice.startAngle + slice.endAngle) / 2;
              const labelDistance = radius + 40;
              const arrowStartDistance = radius + 5;
              const arrowEndDistance = radius + 35;

              const labelPos = polarToCartesian(
                centerX,
                centerY,
                labelDistance,
                midAngle,
              );
              const arrowStart = polarToCartesian(
                centerX,
                centerY,
                arrowStartDistance,
                midAngle,
              );
              const arrowEnd = polarToCartesian(
                centerX,
                centerY,
                arrowEndDistance,
                midAngle,
              );

              // NEW: Calculate percentage overlay position (on the slice)
              const percentageRadius = radius * 0.7; // Position at 70% of radius
              const percentagePos = polarToCartesian(
                centerX,
                centerY,
                percentageRadius,
                midAngle,
              );

              const textAnchor = labelPos.x > centerX ? "start" : "end";

              return (
                <G key={index}>
                  {/* Larger invisible touch target */}
                  <Path
                    d={touchPathData}
                    fill="transparent"
                    onPress={handlePress}
                    onPressIn={handlePress}
                  />

                  {/* Visible pie slice */}
                  <Path
                    d={pathData}
                    fill={slice.color}
                    stroke="#fff"
                    strokeWidth={2}
                    pointerEvents="none"
                  />

                  {/* NEW: Percentage overlay on slice - only show for slices >= 3% */}
                  {slice.percentage >= 3 && (
                    <SvgText
                      x={percentagePos.x}
                      y={percentagePos.y}
                      fontSize={slice.percentage >= 10 ? 12 : 10}
                      fill="#fff"
                      fontWeight="600"
                      textAnchor="middle"
                      alignmentBaseline="central"
                      pointerEvents="none"
                      stroke={slice.color}
                      strokeWidth={0.5}
                    >
                      {slice.percentage.toFixed(0)}%
                    </SvgText>
                  )}

                  {slice.percentage >= 5 && (
                    <>
                      <Line
                        x1={arrowStart.x}
                        y1={arrowStart.y}
                        x2={arrowEnd.x}
                        y2={arrowEnd.y}
                        stroke={colours.text}
                        strokeWidth={1}
                        pointerEvents="none"
                      />
                      <SvgText
                        x={labelPos.x}
                        y={labelPos.y - 6}
                        fontSize={11}
                        fill={colours.text}
                        textAnchor={textAnchor}
                        alignmentBaseline="middle"
                        pointerEvents="none"
                      >
                        {slice.name}
                      </SvgText>
                      <SvgText
                        x={labelPos.x}
                        y={labelPos.y + 8}
                        fontSize={10}
                        fill={colours.text}
                        textAnchor={textAnchor}
                        alignmentBaseline="middle"
                        opacity={0.8}
                        pointerEvents="none"
                      >
                        {formatDisplayValue(slice.value)}
                      </SvgText>
                    </>
                  )}
                </G>
              );
            })}
          </G>
        </Svg>

        {/* Enhanced tooltip overlay with better touch handling */}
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

        {/* Responsive tooltip with better positioning */}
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
      height: 500,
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
  });

export default PieChartView;
