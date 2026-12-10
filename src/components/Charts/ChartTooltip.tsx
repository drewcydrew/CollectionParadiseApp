import React from "react";
import { View, Text, Dimensions, Platform } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { ChartData } from "../../types/types";

type TooltipDisplayMode =
  | "checkouts"
  | "items"
  | "price"
  | "onLoanPercent"
  | "pricePerCheckout"
  | "relativeUse";

/**
 * A share of the set only means something when the displayed metric is additive
 * (its category values sum to the set total). Averages, ratios and percentages
 * are not, so the share row is suppressed for those modes.
 */
export const isShareOfSetMeaningful = (
  displayMode?: TooltipDisplayMode,
  valueType?: "total" | "average",
): boolean => {
  if (!displayMode) return true;
  if (displayMode === "items") return true;
  if (displayMode === "checkouts" || displayMode === "price") {
    return valueType !== "average";
  }
  return false;
};

interface ChartTooltipProps {
  item: ChartData;
  overallPercentage?: number;
  selectedPercentage?: number;
  displayMode?: TooltipDisplayMode;
  valueType?: "total" | "average";
}

const ChartTooltip: React.FC<ChartTooltipProps> = ({
  item,
  overallPercentage: incomingOverallPercentage,
  selectedPercentage: incomingSelectedPercentage,
  displayMode,
  valueType,
}) => {
  const { colours } = useTheme();

  if (!item) return null;

  // Get screen dimensions for responsive sizing
  const { width: screenWidth } = Dimensions.get("window");
  const isSmallScreen = screenWidth < 400;

  // Calculate totals directly from the item data
  const totalItems = item.count;
  const totalCharges = item.totalCharges || 0;
  const totalPrice = item.totalPrice || 0;

  const overallPercentage = Number.isFinite(incomingOverallPercentage)
    ? (incomingOverallPercentage ?? 0)
    : Number.isFinite(item.percentage)
      ? (item.percentage ?? 0)
      : 0;

  const selectedSharePercentage = Number.isFinite(incomingSelectedPercentage)
    ? (incomingSelectedPercentage ?? 0)
    : overallPercentage;

  const showShareOfSet = isShareOfSetMeaningful(displayMode, valueType);

  // Calculate averages
  const avgCheckouts = totalItems > 0 ? totalCharges / totalItems : 0;
  const avgPrice =
    item.averagePrice || (totalItems > 0 ? totalPrice / totalItems : 0);
  const avgPricePerCheckout = avgCheckouts > 0 ? avgPrice / avgCheckouts : 0;

  // Enhanced responsive styling with web z-index support
  const containerStyle = {
    backgroundColor: colours.panelBackground,
    padding: isSmallScreen ? 12 : 16,
    borderRadius: isSmallScreen ? 8 : 12,
    minWidth: isSmallScreen ? 280 : 380,
    maxWidth: isSmallScreen ? 320 : 440,
    borderWidth: 1,
    borderColor: colours.border,
    // Web-specific styles for better z-index handling
    ...(Platform.OS === "web" && {
      boxShadow: "0 4px 12px rgba(0, 0, 0, 0.3)",
      position: "relative" as const,
      zIndex: 1001,
    }),
    ...(Platform.OS !== "web" && {
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
      elevation: 8,
    }),
  };

  const headerStyle = {
    color: colours.text,
    fontWeight: "700" as const,
    fontSize: isSmallScreen ? 14 : 16,
    marginBottom: 4,
    textAlign: "center" as const,
  };

  const totalItemsStyle = {
    backgroundColor: colours.background,
    padding: isSmallScreen ? 6 : 8,
    borderRadius: isSmallScreen ? 6 : 8,
    marginBottom: isSmallScreen ? 12 : 16,
    alignItems: "center" as const,
  };

  const mainValueStyle = {
    color: colours.text,
    fontSize: isSmallScreen ? 16 : 18,
    fontWeight: "700" as const,
  };

  const headerRowStyle = {
    flexDirection: "row" as const,
    paddingBottom: isSmallScreen ? 6 : 8,
  };

  const columnHeaderStyle = {
    flex: 1,
    color: colours.text,
    fontWeight: "600" as const,
    fontSize: isSmallScreen ? 12 : 14,
    textAlign: "center" as const,
    borderBottomWidth: 1,
    borderBottomColor: colours.border,
    paddingBottom: 4,
  };

  const dataRowStyle = {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    paddingVertical: isSmallScreen ? 2 : 0,
  };

  const labelStyle = {
    width: isSmallScreen ? 80 : 100,
    color: colours.idleText,
    fontSize: isSmallScreen ? 10 : 12,
    fontWeight: "500" as const,
  };

  const valueStyle = {
    flex: 1,
    fontSize: isSmallScreen ? 10 : 12,
    fontWeight: "500" as const,
    textAlign: "center" as const,
  };

  return (
    <View
      style={[containerStyle, { pointerEvents: "none" }]}
      // Add web-specific props for better stacking
      {...(Platform.OS === "web" && {
        // @ts-ignore - web-specific styling
        style: {
          ...containerStyle,
          position: "relative",
          zIndex: 1001,
        },
      })}
    >
      {/* Header */}
      <Text style={headerStyle} numberOfLines={isSmallScreen ? 2 : 1}>
        {item.category}
      </Text>

      {/* Total Items - prominent display */}
      <View style={totalItemsStyle}>
        <Text style={mainValueStyle}>{totalItems}</Text>
        <Text
          style={{
            color: colours.textSecondary,
            fontSize: isSmallScreen ? 10 : 12,
          }}
        >
          Items
        </Text>
      </View>

      {showShareOfSet && (
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            paddingVertical: 6,
            paddingHorizontal: isSmallScreen ? 8 : 10,
            backgroundColor: colours.background,
            borderRadius: isSmallScreen ? 6 : 8,
            marginBottom: isSmallScreen ? 10 : 12,
          }}
        >
          <Text
            style={{
              color: colours.idleText,
              fontSize: isSmallScreen ? 10 : 12,
              fontWeight: "500",
            }}
          >
            Share of set
          </Text>
          <Text
            style={{
              color: colours.text,
              fontSize: isSmallScreen ? 11 : 13,
              fontWeight: "700",
              textAlign: "right",
            }}
          >
            {selectedSharePercentage.toFixed(1)}% (
            {overallPercentage.toFixed(1)}% of total)
          </Text>
        </View>
      )}

      {/* Data rows */}
      <View style={{ gap: isSmallScreen ? 6 : 8 }}>
        {/* Header row */}
        <View style={headerRowStyle}>
          <View style={{ width: isSmallScreen ? 80 : 100 }} />
          <Text style={columnHeaderStyle}>Total</Text>
          <Text style={columnHeaderStyle}>Average</Text>
        </View>

        {/* Checkouts row */}
        <View style={dataRowStyle}>
          <Text style={labelStyle}>Checkouts:</Text>
          <Text style={[valueStyle, { color: colours.text }]}>
            {Math.round(totalCharges).toLocaleString()}
          </Text>
          <Text style={[valueStyle, { color: colours.text }]}>
            {avgCheckouts.toFixed(1)}
          </Text>
        </View>

        {/* Price row */}
        <View style={dataRowStyle}>
          <Text style={labelStyle}>Price:</Text>
          <Text style={[valueStyle, { color: colours.secondary }]}>
            $
            {totalPrice.toLocaleString(undefined, {
              minimumFractionDigits: 0,
              maximumFractionDigits: 0,
            })}
          </Text>
          <Text style={[valueStyle, { color: colours.secondary }]}>
            ${avgPrice.toFixed(2)}
          </Text>
        </View>

        {/* Price per Checkout row */}
        <View style={dataRowStyle}>
          <Text style={labelStyle}>Price per C/O:</Text>
          <Text style={[valueStyle, { color: colours.idleText }]}>N/A</Text>
          <Text style={[valueStyle, { color: colours.text }]}>
            ${avgPricePerCheckout.toFixed(2)}
          </Text>
        </View>
      </View>
    </View>
  );
};

export default ChartTooltip;
