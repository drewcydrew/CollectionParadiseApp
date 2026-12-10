import React, { useMemo, useState } from "react";
// @ts-ignore - react-dom types may not be declared; package is present at runtime
import ReactDOM from "react-dom";
import { View, StyleSheet, Text, TouchableOpacity } from "react-native";
import { ChartData, ChartSection } from "../../types/types";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import ActivityGanttTooltip from "./ActivityGanttTooltip";

interface ActivityGanttChartProps {
  chartSection: ChartSection;
  displayMode?:
    | "items"
    | "checkouts"
    | "price"
    | "onLoanPercent"
    | "pricePerCheckout";
  valueType?: "total" | "average";
  onBarPress?: (item: any) => void;
}

// ─── Color palette (matches native) ───────────────────────────────────────────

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

// ─── Main component ────────────────────────────────────────────────────────────

const ActivityGanttChart: React.FC<ActivityGanttChartProps> = ({
  chartSection,
  displayMode = "items",
  valueType = "total",
  onBarPress,
}) => {
  const { colours } = useTheme();

  const [scaleBarHeight, setScaleBarHeight] = useState(false);
  const [tooltip, setTooltip] = useState<{
    visible: boolean;
    clientX: number;
    clientY: number;
    item: ChartData | null;
  }>({ visible: false, clientX: 0, clientY: 0, item: null });
  const [containerWidth, setContainerWidth] = useState(600);
  const chartStyles = styles(colours);

  const formatDisplayValue = (value: number): string => {
    if (displayMode === "price" || displayMode === "pricePerCheckout") {
      return `$${value.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    }
    if (displayMode === "onLoanPercent") return `${value.toFixed(1)}%`;
    return Math.round(value).toString();
  };

  const formatBarText = (
    value: number,
    startDate: Date,
    endDate: Date,
  ): string => {
    const totalText = formatDisplayValue(value);
    if (!scaleBarHeight) return totalText;
    const durationYears =
      (endDate.getTime() - startDate.getTime()) /
      (1000 * 60 * 60 * 24 * 365.25);
    if (durationYears === 0) return totalText;
    const perYear = value / durationYears;
    let perYearText: string;
    if (displayMode === "price" || displayMode === "pricePerCheckout") {
      perYearText = `$${perYear.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    } else if (displayMode === "onLoanPercent") {
      perYearText = `${perYear.toFixed(1)}%`;
    } else {
      perYearText = Math.round(perYear).toString();
    }
    return `${totalText} (${perYearText}/yr)`;
  };

  // ─── Data preparation ──────────────────────────────────────────────────────

  const ganttData = useMemo(() => {
    if (!chartSection?.itemsByCategory?.length) {
      return {
        items: [],
        startDate: new Date(),
        endDate: new Date(),
        totalDays: 1,
      };
    }

    const items = chartSection.itemsByCategory
      .map((cat, idx) => {
        const totalItems = cat.count || 0;
        const totalCheckouts = cat.totalCharges || 0;
        const totalPrice = cat.totalPrice || 0;
        const onLoan = cat.onLoan || 0;
        const onLoanPercent = totalItems > 0 ? (onLoan / totalItems) * 100 : 0;
        const pricePerCheckout =
          totalCheckouts > 0 ? totalPrice / totalCheckouts : 0;

        let displayValue = 0;
        if (displayMode === "items") displayValue = totalItems;
        else if (displayMode === "checkouts") displayValue = totalCheckouts;
        else if (displayMode === "price") displayValue = totalPrice;
        else if (displayMode === "onLoanPercent") displayValue = onLoanPercent;
        else if (displayMode === "pricePerCheckout")
          displayValue = pricePerCheckout;

        const earliestDate = cat.earliestDate
          ? new Date(cat.earliestDate)
          : undefined;
        const latestDate = cat.latestDate
          ? new Date(cat.latestDate)
          : undefined;

        return {
          ...cat,
          count: totalItems,
          totalCharges: totalCheckouts,
          totalPrice,
          displayValue,
          earliestDate,
          latestDate,
          color: cat.color || getCategoryColor(idx),
          displayTitle: cat.category,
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
          cat.count > 0,
      );

    if (items.length === 0) {
      return {
        items: [],
        startDate: new Date(),
        endDate: new Date(),
        totalDays: 1,
      };
    }

    const allDates = items.flatMap((i) => [i.earliestDate!, i.latestDate!]);
    const minDate = new Date(Math.min(...allDates.map((d) => d.getTime())));
    const maxDate = new Date(Math.max(...allDates.map((d) => d.getTime())));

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

  // ─── Layout constants ──────────────────────────────────────────────────────

  const leftPadding = 120;
  const rightPadding = 30;
  const topPadding = 50;
  const barGap = 14;
  const minBarHeight = 8;
  const maxBarHeight = 96;
  const uniformBarHeight = 18;

  // ─── Bar sizing helpers ────────────────────────────────────────────────────

  const getBarHeight = (
    displayValue: number,
    startDate: Date,
    endDate: Date,
  ): number => {
    if (!scaleBarHeight) return uniformBarHeight;
    if (displayValue === 0) return minBarHeight;
    const durationYears =
      (endDate.getTime() - startDate.getTime()) /
      (1000 * 60 * 60 * 24 * 365.25);
    if (durationYears === 0) return minBarHeight;
    const metricPerYear = displayValue / durationYears;
    const maxMetricPerYear = Math.max(
      ...ganttData.items.map((item) => {
        const dur =
          (item.latestDate!.getTime() - item.earliestDate!.getTime()) /
          (1000 * 60 * 60 * 24 * 365.25);
        return dur > 0 ? item.displayValue / dur : 0;
      }),
    );
    if (maxMetricPerYear === 0) return minBarHeight;
    const ratio = metricPerYear / maxMetricPerYear;
    return Math.max(
      minBarHeight + ratio * (maxBarHeight - minBarHeight),
      minBarHeight,
    );
  };

  const calculatedChartHeight = useMemo(() => {
    if (ganttData.items.length === 0) return 180;
    const totalBarH = ganttData.items.reduce(
      (sum, item) =>
        sum +
        getBarHeight(item.displayValue, item.earliestDate!, item.latestDate!),
      0,
    );
    return (
      topPadding +
      60 +
      totalBarH +
      Math.max(0, ganttData.items.length - 1) * barGap +
      10
    );
  }, [ganttData.items, displayMode, scaleBarHeight]);

  const getBarY = (index: number): number => {
    let y = topPadding + 10;
    for (let i = 0; i < index; i++) {
      y +=
        getBarHeight(
          ganttData.items[i].displayValue,
          ganttData.items[i].earliestDate!,
          ganttData.items[i].latestDate!,
        ) + barGap;
    }
    return y;
  };

  // ─── Timeline position helpers ─────────────────────────────────────────────

  const getBarX = (startDate: Date): number => {
    const totalMs = ganttData.endDate.getTime() - ganttData.startDate.getTime();
    return (
      leftPadding +
      ((startDate.getTime() - ganttData.startDate.getTime()) / totalMs) *
        (containerWidth - leftPadding - rightPadding)
    );
  };

  const getBarWidth = (startDate: Date, endDate: Date): number => {
    const totalMs = ganttData.endDate.getTime() - ganttData.startDate.getTime();
    return Math.max(
      ((endDate.getTime() - startDate.getTime()) / totalMs) *
        (containerWidth - leftPadding - rightPadding),
      2,
    );
  };

  // ─── Gridlines ─────────────────────────────────────────────────────────────

  const gridlines = useMemo(() => {
    const lines: Array<{ x: number; year: number }> = [];
    const startYear = ganttData.startDate.getFullYear();
    const endYear = ganttData.endDate.getFullYear();
    for (let year = startYear; year <= endYear; year++) {
      const date = new Date(year, 0, 1);
      if (date < ganttData.startDate) continue;
      if (date > ganttData.endDate) break;
      lines.push({ x: getBarX(date), year });
    }
    return lines;
  }, [
    ganttData.startDate,
    ganttData.endDate,
    containerWidth,
    leftPadding,
    rightPadding,
  ]);

  // ─── Tooltip positioning ───────────────────────────────────────────────────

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
    if (top + estimatedHeight > vh - margin)
      top = vh - estimatedHeight - margin;
    return { left, top, width: tooltipWidth };
  };

  // ─── Guard ─────────────────────────────────────────────────────────────────

  if (!chartSection?.itemsByCategory?.length || ganttData.items.length === 0) {
    return (
      <View style={chartStyles.containerWrapper}>
        <Text
          style={{ color: colours.idleText, textAlign: "center", margin: 16 }}
        >
          No activity data available.
        </Text>
      </View>
    );
  }

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <View style={chartStyles.containerWrapper}>
      {/* Scale bar height toggle */}
      <View style={chartStyles.controlsContainer}>
        <TouchableOpacity
          style={chartStyles.checkboxContainer}
          onPress={() => setScaleBarHeight(!scaleBarHeight)}
        >
          <View
            style={[
              chartStyles.checkbox,
              scaleBarHeight && chartStyles.checkboxChecked,
            ]}
          >
            {scaleBarHeight && <Text style={chartStyles.checkboxIcon}>✓</Text>}
          </View>
          <Text style={chartStyles.checkboxLabel}>Scale bar height</Text>
        </TouchableOpacity>
      </View>

      <View
        style={{ position: "relative", width: "100%" }}
        onLayout={(e) => setContainerWidth(e.nativeEvent.layout.width)}
      >
        {/* HTML SVG — react-native-svg is not used on web */}
        {/* @ts-ignore — svg is a valid HTML element on web via react-native-web */}
        <svg
          width={containerWidth}
          height={calculatedChartHeight}
          style={{ display: "block", overflow: "visible" }}
        >
          {/* Axis baseline */}
          {/* @ts-ignore */}
          <rect
            x={leftPadding}
            y={topPadding}
            width={containerWidth - leftPadding - rightPadding}
            height={1}
            fill={colours.border}
          />

          {/* Year gridlines + labels */}
          {gridlines.map((line, idx) => (
            <g key={idx}>
              {/* @ts-ignore */}
              <line
                x1={line.x}
                y1={topPadding}
                x2={line.x}
                y2={calculatedChartHeight - 24}
                stroke="#e0e0e0"
                strokeWidth={1}
              />
              {/* @ts-ignore */}
              <text
                x={line.x}
                y={topPadding - 18}
                fontSize={10}
                fill={colours.text}
                textAnchor="middle"
                transform={`rotate(-90, ${line.x}, ${topPadding - 18})`}
              >
                {line.year}
              </text>
              {/* @ts-ignore */}
              <text
                x={line.x}
                y={calculatedChartHeight - 10}
                fontSize={10}
                fill={colours.text}
                textAnchor="middle"
                transform={`rotate(-90, ${line.x}, ${calculatedChartHeight - 10})`}
              >
                {line.year}
              </text>
            </g>
          ))}

          {/* Category labels (Y-axis) */}
          {ganttData.items.map((item, idx) => {
            const y = getBarY(idx);
            const h = getBarHeight(
              item.displayValue,
              item.earliestDate!,
              item.latestDate!,
            );
            const label =
              item.displayTitle.length > 15
                ? item.displayTitle.substring(0, 13) + "..."
                : item.displayTitle;
            return (
              // @ts-ignore
              <text
                key={`label-${idx}`}
                x={leftPadding - 10}
                y={y + h / 2}
                fontSize={11}
                fill={colours.text}
                textAnchor="end"
                dominantBaseline="middle"
                fontFamily="Roboto, sans-serif"
                fontWeight="500"
              >
                {label}
              </text>
            );
          })}

          {/* Bars */}
          {ganttData.items.map((item, idx) => {
            const x = getBarX(item.earliestDate!);
            const w = getBarWidth(item.earliestDate!, item.latestDate!);
            const y = getBarY(idx);
            const h = getBarHeight(
              item.displayValue,
              item.earliestDate!,
              item.latestDate!,
            );

            // Yearly tick marks inside the bar
            const durationYears =
              (item.latestDate!.getTime() - item.earliestDate!.getTime()) /
              (1000 * 60 * 60 * 24 * 365.25);
            const yearMarks = Math.floor(durationYears);
            const tickSpacing = yearMarks > 0 ? w / durationYears : 0;

            return (
              <g key={`bar-${idx}`}>
                {/* @ts-ignore */}
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  fill={item.color}
                  rx={4}
                  style={{ cursor: "pointer" }}
                  onMouseEnter={(e: React.MouseEvent<SVGRectElement>) => {
                    setTooltip({
                      visible: true,
                      clientX: e.clientX,
                      clientY: e.clientY,
                      item: item.chartData,
                    });
                  }}
                  onMouseMove={(e: React.MouseEvent<SVGRectElement>) => {
                    setTooltip({
                      visible: true,
                      clientX: e.clientX,
                      clientY: e.clientY,
                      item: item.chartData,
                    });
                  }}
                  onMouseLeave={() =>
                    setTooltip({
                      visible: false,
                      clientX: 0,
                      clientY: 0,
                      item: null,
                    })
                  }
                />

                {/* Yearly tick marks */}
                {durationYears > 1 &&
                  yearMarks >= 2 &&
                  Array.from({ length: yearMarks - 1 }, (_, i) => i + 1).map(
                    (i) => {
                      const tickX = x + i * tickSpacing;
                      return (
                        // @ts-ignore
                        <line
                          key={`tick-${idx}-${i}`}
                          x1={tickX}
                          y1={y + 2}
                          x2={tickX}
                          y2={y + h - 2}
                          stroke="rgba(0,0,0,0.35)"
                          strokeWidth={0.5}
                          style={{ pointerEvents: "none" }}
                        />
                      );
                    },
                  )}

                {/* Value label on wider bars */}
                {w > 60 && (
                  <>
                    {/* @ts-ignore */}
                    <text
                      x={x + w / 2}
                      y={y + h / 2 + 3}
                      fontSize={Math.min(15, Math.max(10, h / 2.2))}
                      fill="rgba(0,0,0,0.35)"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fontWeight="700"
                      stroke="rgba(0,0,0,0.25)"
                      strokeWidth={1.5}
                      style={{ pointerEvents: "none" }}
                    >
                      {formatBarText(
                        item.displayValue,
                        item.earliestDate!,
                        item.latestDate!,
                      )}
                    </text>
                    {/* @ts-ignore */}
                    <text
                      x={x + w / 2}
                      y={y + h / 2 + 3}
                      fontSize={Math.min(15, Math.max(10, h / 2.2))}
                      fill="#fff"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fontWeight="700"
                      style={{ pointerEvents: "none" }}
                    >
                      {formatBarText(
                        item.displayValue,
                        item.earliestDate!,
                        item.latestDate!,
                      )}
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </svg>

        {/* Hover tooltip */}
        {tooltip.visible &&
          tooltip.item &&
          (() => {
            const pos = getFixedTooltipPosition(
              tooltip.clientX,
              tooltip.clientY,
            );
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
                <ActivityGanttTooltip item={tooltip.item} />
              </div>,
              document.body,
            );
          })()}
      </View>
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    containerWrapper: {
      width: "100%",
    },
    controlsContainer: {
      paddingHorizontal: 4,
      paddingVertical: 6,
      backgroundColor: colours.panelBackground,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      marginBottom: 4,
    },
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
