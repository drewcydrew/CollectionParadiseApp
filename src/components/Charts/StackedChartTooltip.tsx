import React from "react";
import { View, Text, Dimensions, Platform } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { ChartData } from "../../types/types";

interface StackedChartTooltipProps {
  item: ChartData;
  displayMode?:
    | "items"
    | "checkouts"
    | "price"
    | "onLoanPercent"
    | "pricePerCheckout"
    | "relativeUse";
  valueType?: "total" | "average";
}

const StackedChartTooltip: React.FC<StackedChartTooltipProps> = ({
  item,
  displayMode = "items",
  valueType = "total",
}) => {
  const { colours } = useTheme();

  if (!item) return null;

  // Get screen dimensions for responsive sizing
  const { width: screenWidth } = Dimensions.get("window");
  const isSmallScreen = screenWidth < 400;

  // Calculate status totals
  const available = item.available || 0;
  const onLoan = item.onLoan || 0;
  const notAvailable = item.notAvailable || 0;
  const missing = item.missing || 0;
  const totalItems = item.count;

  // Calculate percentages
  const availablePercent = totalItems > 0 ? (available / totalItems) * 100 : 0;
  const onLoanPercent = totalItems > 0 ? (onLoan / totalItems) * 100 : 0;
  const missingPercent = totalItems > 0 ? (missing / totalItems) * 100 : 0;
  // Use theme colors
  const statusColors = {
    available: colours.graphAvailable || "#4CAF50",
    onLoan: colours.idleText || "#2196F3",
    notAvailable: colours.graphExcluded || "#757575",
    missing: colours.graphMissing || "#FF5722",
  };

  // Responsive styling with theme colors
  const containerStyle = {
    backgroundColor: colours.panelBackground,
    padding: isSmallScreen ? 12 : 16,
    borderRadius: isSmallScreen ? 8 : 12,
    minWidth: isSmallScreen ? 280 : 380,
    maxWidth: isSmallScreen ? 320 : 440,
    borderWidth: 1,
    borderColor: colours.border,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    // Web-specific styles for better z-index handling
    ...(Platform.OS === "web" && {
      boxShadow: "0 4px 12px rgba(0, 0, 0, 0.3)",
      position: "relative" as const,
      zIndex: 1001,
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

  // Helper to get metric label based on display mode
  const getMetricLabel = () => {
    switch (displayMode) {
      case "checkouts":
        return "Checkouts";
      case "price":
        return "Price";
      case "onLoanPercent":
        return "On-Loan %";
      case "pricePerCheckout":
        return "Price/C.O.";
      case "relativeUse":
        return "Rel. Use";
      case "items":
      default:
        return "Items";
    }
  };

  // Helper to get value for a status based on display mode
  const getStatusValue = (
    status: "available" | "onLoan" | "notAvailable" | "missing",
  ): number => {
    const details = item[`${status}Details` as keyof ChartData] as any;

    switch (displayMode) {
      case "checkouts":
        return details?.totalCharges || 0;
      case "price":
        return details?.totalPrice || 0;
      case "onLoanPercent":
        // For on-loan percentage, calculate the percentage of items
        const statusItems =
          status === "available"
            ? available
            : status === "onLoan"
              ? onLoan
              : status === "notAvailable"
                ? notAvailable
                : status === "missing"
                  ? missing
                  : 0;
        return totalItems > 0 ? (statusItems / totalItems) * 100 : 0;
      case "pricePerCheckout":
        // For price per checkout, calculate ratio
        const charges = details?.totalCharges || 0;
        const price = details?.totalPrice || 0;
        return charges > 0 ? price / charges : 0;
      case "items":
      default:
        // For items mode, use the direct count properties
        if (status === "available") return available;
        if (status === "onLoan") return onLoan;
        if (status === "notAvailable") return notAvailable;
        if (status === "missing") return missing;
        return 0;
    }
  };

  // Helper to format value based on display mode
  const formatValue = (value: number): string => {
    if (displayMode === "price" || displayMode === "pricePerCheckout") {
      return `$${value.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: displayMode === "pricePerCheckout" ? 2 : 0 })}`;
    } else if (displayMode === "onLoanPercent") {
      return `${value.toFixed(1)}%`;
    } else if (displayMode === "relativeUse") {
      return value.toFixed(2);
    } else {
      return value % 1 === 0 ? value.toLocaleString() : value.toFixed(1);
    }
  };

  // Calculate totals for the selected metric
  const getTotalValue = (): number => {
    const availableVal = getStatusValue("available");
    const onLoanVal = getStatusValue("onLoan");
    const notAvailableVal = getStatusValue("notAvailable");
    const missingVal = getStatusValue("missing");

    // For onLoanPercent, the total should be 100%
    if (displayMode === "onLoanPercent") {
      return 100;
    }

    // For pricePerCheckout, calculate overall average
    if (displayMode === "pricePerCheckout") {
      const totalPrice = item.totalPrice || 0;
      const totalCharges = item.totalCharges || 0;
      return totalCharges > 0 ? totalPrice / totalCharges : 0;
    }

    return availableVal + onLoanVal + notAvailableVal + missingVal;
  };

  const totalValue = getTotalValue();

  const headerRowStyle = {
    flexDirection: "row" as const,
    paddingBottom: isSmallScreen ? 6 : 8,
  };

  const columnHeaderStyle = {
    flex: 1,
    color: colours.text,
    fontWeight: "600" as const,
    fontSize: isSmallScreen ? 11 : 13,
    textAlign: "center" as const,
    borderBottomWidth: 1,
    borderBottomColor: colours.border,
    paddingBottom: 4,
  };

  const dataRowStyle = {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    paddingVertical: isSmallScreen ? 3 : 4,
  };

  const labelStyle = {
    width: isSmallScreen ? 70 : 85,
    fontSize: isSmallScreen ? 10 : 12,
    fontWeight: "500" as const,
  };

  const valueStyle = {
    flex: 1,
    fontSize: isSmallScreen ? 10 : 12,
    fontWeight: "500" as const,
    textAlign: "center" as const,
  };

  // Helper to render status rows with selected metric
  const renderStatusRow = (
    label: string,
    status: "available" | "onLoan" | "notAvailable" | "missing",
    color: string,
  ) => {
    const value = getStatusValue(status);
    if (
      value === 0 &&
      displayMode !== "onLoanPercent" &&
      displayMode !== "pricePerCheckout"
    )
      return null;

    const percentage = totalValue > 0 ? (value / totalValue) * 100 : 0;

    return (
      <View style={dataRowStyle}>
        <Text style={[labelStyle, { color }]}>{label}:</Text>
        <Text style={[valueStyle, { color }]}>{formatValue(value)}</Text>
        <Text style={[valueStyle, { color }]}>{percentage.toFixed(1)}%</Text>
      </View>
    );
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

      {/* Total Value - prominent display */}
      <View style={totalItemsStyle}>
        <Text style={mainValueStyle}>{formatValue(totalValue)}</Text>
        <Text
          style={{ color: colours.idleText, fontSize: isSmallScreen ? 10 : 12 }}
        >
          Total {getMetricLabel()}
        </Text>
      </View>

      {/* Status Breakdown */}
      <View style={{ gap: isSmallScreen ? 4 : 6 }}>
        {/* Header row */}
        <View style={headerRowStyle}>
          <View style={{ width: isSmallScreen ? 70 : 85 }} />
          <Text style={columnHeaderStyle}>{getMetricLabel()}</Text>
          <Text style={columnHeaderStyle}>Percent</Text>
        </View>

        {/* Status rows */}
        {renderStatusRow("Available", "available", statusColors.available)}
        {renderStatusRow("On Loan", "onLoan", statusColors.onLoan)}
        {renderStatusRow(
          "Not Available",
          "notAvailable",
          statusColors.notAvailable,
        )}
        {renderStatusRow("Missing", "missing", statusColors.missing)}
      </View>
    </View>
  );
};

export default StackedChartTooltip;
