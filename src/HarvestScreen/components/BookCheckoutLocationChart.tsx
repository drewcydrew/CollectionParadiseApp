import React, { useMemo, useState } from "react";
import {
  View,
  StyleSheet,
  Text,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import Svg, { Rect, Line, Text as SvgText, G } from "react-native-svg";
import { MonthlyCount } from "../../types/types";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { getDefaultColor } from "../../components/Charts/BarChartTypes";
import { buildCheckoutLocationSeries } from "../checkoutLocationSeries";

interface BookCheckoutLocationChartProps {
  checkoutHistory?: MonthlyCount[];
  totalItems?: number;
  barcode?: string;
  title?: string;
  subtitle?: string;
  emptyMessage?: string;
  fetchButtonLabel?: string;
  canFetch?: boolean;
  isLoadingHistory?: boolean;
  loadingText?: string;
  onFetchHistory?: () => Promise<void>;
  onCreateCrop?: () => Promise<void>;
  isCreatingCrop?: boolean;
  createCropButtonLabel?: string;
  showRenewals?: boolean;
}

const ROW_HEIGHT = 26;
const ROW_GAP = 6;
const LEFT_PADDING = 120;
const RIGHT_PADDING = 10;
const TOP_PADDING = 28;
const BOTTOM_PADDING = 12;
const MAX_LABEL_LEN = 16;
const RENEWAL_OPACITY = 0.4;

function monthToDate(month: string): Date {
  const [year, mon] = month.split("-").map(Number);
  return new Date(year, mon - 1, 1);
}

function monthEndDate(month: string): Date {
  const [year, mon] = month.split("-").map(Number);
  return new Date(year, mon, 1); // first day of next month
}

function truncateLabel(label: string): string {
  return label.length > MAX_LABEL_LEN
    ? label.substring(0, MAX_LABEL_LEN - 1) + "…"
    : label;
}

function formatMonthLabel(m: string): string {
  const [year, monthNum] = m.split("-");
  const date = new Date(parseInt(year, 10), parseInt(monthNum, 10) - 1, 1);
  return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

interface TooltipState {
  visible: boolean;
  x: number;
  y: number;
  location: string;
  month: string;
  charges: number;
  renewals: number;
}

const BookCheckoutLocationChart: React.FC<BookCheckoutLocationChartProps> = ({
  checkoutHistory,
  totalItems,
  barcode,
  title = "Checkout History",
  subtitle,
  emptyMessage,
  fetchButtonLabel,
  canFetch,
  isLoadingHistory = false,
  loadingText = "Loading checkout history…",
  onFetchHistory,
  onCreateCrop,
  isCreatingCrop = false,
  createCropButtonLabel = "Create as crop",
  showRenewals = true,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const shouldShowFetchButton = Boolean(
    onFetchHistory && (canFetch !== undefined ? canFetch : !!barcode),
  );
  const shouldShowCreateCropButton = Boolean(
    onCreateCrop && (canFetch !== undefined ? canFetch : !!barcode),
  );

  const [containerWidth, setContainerWidth] = useState(300);
  const [tooltip, setTooltip] = useState<TooltipState>({
    visible: false,
    x: 0,
    y: 0,
    location: "",
    month: "",
    charges: 0,
    renewals: 0,
  });

  const {
    locationSeries,
    sortedMonths,
    totalCharges,
    totalRenewals,
    maxMonthlyTotal,
  } = useMemo(
    () => buildCheckoutLocationSeries(checkoutHistory, { includeRenewals: showRenewals }),
    [checkoutHistory, showRenewals],
  );

  const hasData = locationSeries.length > 0 && sortedMonths.length > 0;

  const rangeStartMs = useMemo(() => {
    if (!hasData) return 0;
    return monthToDate(sortedMonths[0]).getTime();
  }, [hasData, sortedMonths]);

  const rangeEndMs = useMemo(() => {
    if (!hasData) return 0;
    return monthEndDate(sortedMonths[sortedMonths.length - 1]).getTime();
  }, [hasData, sortedMonths]);

  const rangeTotalMs = Math.max(1, rangeEndMs - rangeStartMs);

  const svgWidth = Math.max(
    containerWidth - 8,
    LEFT_PADDING + RIGHT_PADDING + 10,
  );
  const usableWidth = svgWidth - LEFT_PADDING - RIGHT_PADDING;
  const numRows = locationSeries.length;
  const svgHeight =
    TOP_PADDING + numRows * (ROW_HEIGHT + ROW_GAP) - ROW_GAP + BOTTOM_PADDING;

  // Year gridlines across January 1st
  const yearGridlines = useMemo(() => {
    if (!hasData) return [];
    const lines: Array<{ x: number; year: number }> = [];
    const startYear = monthToDate(sortedMonths[0]).getFullYear();
    const endYear = monthEndDate(
      sortedMonths[sortedMonths.length - 1],
    ).getFullYear();
    for (let year = startYear; year <= endYear; year++) {
      const janDate = new Date(year, 0, 1);
      if (janDate.getTime() < rangeStartMs || janDate.getTime() > rangeEndMs)
        continue;
      const x =
        LEFT_PADDING +
        ((janDate.getTime() - rangeStartMs) / rangeTotalMs) * usableWidth;
      lines.push({ x, year });
    }
    return lines;
  }, [
    hasData,
    sortedMonths,
    rangeStartMs,
    rangeEndMs,
    rangeTotalMs,
    usableWidth,
  ]);

  const getMonthX = (month: string): number => {
    const ms = monthToDate(month).getTime();
    return LEFT_PADDING + ((ms - rangeStartMs) / rangeTotalMs) * usableWidth;
  };

  const getMonthWidth = (month: string): number => {
    const startMs = monthToDate(month).getTime();
    const endMs = monthEndDate(month).getTime();
    return Math.max(2, ((endMs - startMs) / rangeTotalMs) * usableWidth);
  };

  const getSegmentHeight = (total: number): number => {
    if (total === 0) return 0;
    return Math.max(2, (total / maxMonthlyTotal) * ROW_HEIGHT);
  };

  const getRowBaseline = (rowIdx: number): number =>
    TOP_PADDING + rowIdx * (ROW_HEIGHT + ROW_GAP) + ROW_HEIGHT;

  const summaryText = subtitle
    ? subtitle
    : (() => {
        const locationLabel = `${locationSeries.length} location${
          locationSeries.length === 1 ? "" : "s"
        }`;
        const checkoutLabel = `${totalCharges.toLocaleString()} checkout${
          totalCharges === 1 ? "" : "s"
        }`;
        const renewalLabel =
          totalRenewals > 0
            ? `, ${totalRenewals.toLocaleString()} renewal${
                totalRenewals === 1 ? "" : "s"
              }`
            : "";

        if (typeof totalItems === "number" && totalItems > 0) {
          return `${checkoutLabel}${renewalLabel} across ${locationLabel} / ${totalItems.toLocaleString()} total item${
            totalItems === 1 ? "" : "s"
          }`;
        }

        return `${checkoutLabel}${renewalLabel} across ${locationLabel}`;
      })();

  return (
    <View
      style={themedStyles.container}
      onLayout={(e) => setContainerWidth(e.nativeEvent.layout.width)}
    >
      {/* Header with Title and Summary Badge / Load Action */}
      <View style={themedStyles.headerRow}>
        <View style={themedStyles.titleWrap}>
          <Text
            style={themedStyles.sectionTitle}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {title}
          </Text>
          {hasData && (
            <Text
              style={themedStyles.subtitleText}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {summaryText}
            </Text>
          )}
        </View>

        <View style={themedStyles.headerActions}>
          {shouldShowCreateCropButton ? (
            <TouchableOpacity
              style={[themedStyles.actionButton, themedStyles.createCropButton]}
              onPress={onCreateCrop}
              disabled={isCreatingCrop || isLoadingHistory}
              accessibilityRole="button"
              accessibilityLabel={`Create crop from ${title.toLowerCase()}`}
            >
              {isCreatingCrop ? (
                <ActivityIndicator size="small" color={colours.primary} />
              ) : (
                <Text style={themedStyles.createCropButtonText}>
                  {createCropButtonLabel}
                </Text>
              )}
            </TouchableOpacity>
          ) : null}

          {shouldShowFetchButton ? (
            <TouchableOpacity
              style={themedStyles.actionButton}
              onPress={onFetchHistory}
              disabled={isLoadingHistory || isCreatingCrop}
              accessibilityRole="button"
              accessibilityLabel={`Fetch ${title.toLowerCase()}`}
            >
              {isLoadingHistory ? (
                <ActivityIndicator size="small" color={colours.primary} />
              ) : (
                <Text style={themedStyles.fetchButtonText}>
                  {hasData ? "Refresh" : fetchButtonLabel || "Load history"}
                </Text>
              )}
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* Content Area */}
      {isLoadingHistory ? (
        <View style={themedStyles.loadingBox}>
          <ActivityIndicator size="small" color={colours.primary} />
          <Text style={themedStyles.loadingText}>{loadingText}</Text>
        </View>
      ) : hasData ? (
        <View>
          {totalRenewals > 0 && (
            <View style={themedStyles.legendRow}>
              <View style={themedStyles.legendItem}>
                <View
                  style={[themedStyles.legendSwatch, { backgroundColor: colours.text }]}
                />
                <Text style={themedStyles.legendText}>Checkouts</Text>
              </View>
              <View style={themedStyles.legendItem}>
                <View
                  style={[
                    themedStyles.legendSwatch,
                    { backgroundColor: colours.text, opacity: RENEWAL_OPACITY },
                  ]}
                />
                <Text style={themedStyles.legendText}>Renewals</Text>
              </View>
            </View>
          )}
        <View style={{ position: "relative" }}>
          <Svg width={svgWidth} height={svgHeight}>
            {/* Background to dismiss tooltip on tap */}
            <Rect
              x={0}
              y={0}
              width={svgWidth}
              height={svgHeight}
              fill="transparent"
              onPress={() => setTooltip((t) => ({ ...t, visible: false }))}
            />

            {/* Vertical year gridlines */}
            <G>
              {yearGridlines.map((line) => (
                <React.Fragment key={`grid-${line.year}`}>
                  <Line
                    x1={line.x}
                    y1={TOP_PADDING}
                    x2={line.x}
                    y2={svgHeight - BOTTOM_PADDING}
                    stroke={colours.border}
                    strokeWidth={1}
                  />
                  <SvgText
                    x={line.x}
                    y={TOP_PADDING - 6}
                    textAnchor="middle"
                    fontSize={8}
                    fill={colours.idleText}
                  >
                    {line.year}
                  </SvgText>
                </React.Fragment>
              ))}
            </G>

            {/* Location rows */}
            {locationSeries.map((series, rowIdx) => {
              const baseline = getRowBaseline(rowIdx);
              const color = getDefaultColor(series.location, colours);
              const label = truncateLabel(series.location);

              return (
                <G key={`loc-${series.location}-${rowIdx}`}>
                  {/* Location label */}
                  <SvgText
                    x={LEFT_PADDING - 6}
                    y={baseline - ROW_HEIGHT / 2 + 4}
                    textAnchor="end"
                    fontSize={10}
                    fill={colours.text}
                    fontWeight="500"
                  >
                    {label}
                  </SvgText>

                  {/* Continuous axis for the row, drawn beneath the segments */}
                  <Line
                    x1={LEFT_PADDING}
                    y1={baseline}
                    x2={svgWidth - RIGHT_PADDING}
                    y2={baseline}
                    stroke={colours.border}
                    strokeWidth={1}
                  />

                  {/* Monthly segments: checkouts at the base, renewals stacked above */}
                  {sortedMonths.map((month) => {
                    const split = series.monthMap.get(month);
                    const segX = getMonthX(month);
                    const segW = getMonthWidth(month);
                    const total = (split?.charges ?? 0) + (split?.renewals ?? 0);

                    if (!split || total === 0) {
                      return null;
                    }

                    const totalHeight = getSegmentHeight(total);
                    const chargesHeight = (split.charges / total) * totalHeight;
                    const renewalsHeight = totalHeight - chargesHeight;
                    const segY = baseline - totalHeight;
                    const openTooltip = () =>
                      setTooltip({
                        visible: true,
                        x: segX + segW / 2,
                        y: segY,
                        location: series.location,
                        month,
                        charges: split.charges,
                        renewals: split.renewals,
                      });

                    return (
                      <G key={`seg-${rowIdx}-${month}`}>
                        {split.charges > 0 && (
                          <Rect
                            x={segX}
                            y={baseline - chargesHeight}
                            width={segW}
                            height={chargesHeight}
                            fill={color}
                            rx={1}
                            onPress={openTooltip}
                          />
                        )}
                        {split.renewals > 0 && (
                          <Rect
                            x={segX}
                            y={segY}
                            width={segW}
                            height={renewalsHeight}
                            fill={color}
                            fillOpacity={RENEWAL_OPACITY}
                            rx={1}
                            onPress={openTooltip}
                          />
                        )}
                      </G>
                    );
                  })}
                </G>
              );
            })}
          </Svg>

          {/* Floating Tooltip */}
          {tooltip.visible && (
            <View
              style={[
                themedStyles.tooltipCard,
                {
                  left: Math.max(8, Math.min(svgWidth - 140, tooltip.x - 60)),
                  top: Math.max(0, tooltip.y - 48),
                },
              ]}
              pointerEvents="none"
            >
              <Text style={themedStyles.tooltipTitle} numberOfLines={1}>
                {tooltip.location}
              </Text>
              <Text style={themedStyles.tooltipSub}>
                {formatMonthLabel(tooltip.month)}:{" "}
                <Text style={themedStyles.tooltipCount}>
                  {tooltip.charges} checkout{tooltip.charges === 1 ? "" : "s"}
                </Text>
                {tooltip.renewals > 0 && (
                  <Text style={themedStyles.tooltipCount}>
                    , {tooltip.renewals} renewal{tooltip.renewals === 1 ? "" : "s"}
                  </Text>
                )}
              </Text>
            </View>
          )}
        </View>
        </View>
      ) : (
        <View style={themedStyles.emptyBox}>
          <Text style={themedStyles.emptyText}>
            {emptyMessage
              ? emptyMessage
              : barcode
                ? "No checkout history recorded for this barcode."
                : "No barcode available to fetch checkout history."}
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      backgroundColor: colours.panelBackground,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colours.border,
      padding: 12,
      marginBottom: 12,
    },
    headerRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 6,
    },
    titleWrap: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    sectionTitle: {
      fontSize: 13,
      fontWeight: "700",
      color: colours.text,
      flexShrink: 1,
      includeFontPadding: false,
    },
    subtitleText: {
      fontSize: 11,
      color: colours.idleText,
      flexShrink: 1,
    },
    headerActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      flexShrink: 0,
    },
    actionButton: {
      paddingVertical: 4,
      paddingHorizontal: 8,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
    },
    createCropButton: {
      borderColor: colours.border,
    },
    createCropButtonText: {
      fontSize: 11,
      fontWeight: "600",
      color: colours.text,
    },
    fetchButtonText: {
      fontSize: 11,
      fontWeight: "600",
      color: colours.primary,
    },
    loadingBox: {
      paddingVertical: 18,
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
      gap: 8,
    },
    loadingText: {
      fontSize: 12,
      color: colours.idleText,
    },
    emptyBox: {
      paddingVertical: 14,
      alignItems: "center",
    },
    legendRow: {
      flexDirection: "row",
      gap: 12,
      marginBottom: 4,
    },
    legendItem: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    legendSwatch: {
      width: 8,
      height: 8,
      borderRadius: 2,
    },
    legendText: {
      fontSize: 10,
      color: colours.idleText,
    },
    emptyText: {
      fontSize: 11,
      fontStyle: "italic",
      color: colours.idleText,
      textAlign: "center",
    },
    tooltipCard: {
      position: "absolute",
      backgroundColor: colours.panelBackground,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colours.border,
      paddingHorizontal: 8,
      paddingVertical: 4,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.2,
      shadowRadius: 3,
      elevation: 4,
      zIndex: 100,
    },
    tooltipTitle: {
      fontSize: 10,
      fontWeight: "700",
      color: colours.text,
    },
    tooltipSub: {
      fontSize: 9,
      color: colours.idleText,
    },
    tooltipCount: {
      fontWeight: "700",
      color: colours.text,
    },
  });

export default BookCheckoutLocationChart;
