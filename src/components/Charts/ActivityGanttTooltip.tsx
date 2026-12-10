import React from "react";
import { View, Text, Dimensions, Platform } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { ChartData } from "../../types/types";

interface ActivityGanttTooltipProps {
  item: ChartData;
}

const ActivityGanttTooltip: React.FC<ActivityGanttTooltipProps> = ({
  item,
}) => {
  const { colours } = useTheme();

  if (!item) return null;

  // Get screen dimensions for responsive sizing
  const { width: screenWidth } = Dimensions.get("window");
  const isSmallScreen = screenWidth < 400;

  // Helper for date formatting
  const formatDate = (date: Date) =>
    `${date.getMonth() + 1}/${date.getDate()}/${date.getFullYear()}`;

  // Calculate duration
  const calculateDuration = (start?: Date, end?: Date): string => {
    if (!start || !end) return "Unknown duration";

    const durationMs = end.getTime() - start.getTime();
    const days = Math.floor(durationMs / (1000 * 60 * 60 * 24));
    const years = Math.floor(days / 365.25);
    const months = Math.floor((days % 365.25) / 30.44);
    const remainingDays = Math.floor(days % 30.44);

    if (years > 0) {
      if (months > 0) {
        return `${years}y ${months}m`;
      }
      return `${years} year${years > 1 ? "s" : ""}`;
    } else if (months > 0) {
      if (remainingDays > 0) {
        return `${months}m ${remainingDays}d`;
      }
      return `${months} month${months > 1 ? "s" : ""}`;
    } else {
      return `${days} day${days !== 1 ? "s" : ""}`;
    }
  };

  // Calculate metrics
  const totalItems = item.count || 0;
  const totalCharges = item.totalCharges || 0;
  const totalPrice = item.totalPrice || 0;
  const avgPrice =
    item.averagePrice || (totalItems > 0 ? totalPrice / totalItems : 0);
  const avgCheckouts = totalItems > 0 ? totalCharges / totalItems : 0;
  const avgPricePerCheckout = avgCheckouts > 0 ? avgPrice / avgCheckouts : 0;

  // Calculate per-year metrics if we have date range
  let checkoutsPerYear = 0;
  let itemsPerYear = 0;
  let pricePerYear = 0;

  if (item.earliestDate && item.latestDate) {
    const durationMs = item.latestDate.getTime() - item.earliestDate.getTime();
    const durationYears = durationMs / (1000 * 60 * 60 * 24 * 365.25);
    if (durationYears > 0) {
      checkoutsPerYear = totalCharges / durationYears;
      itemsPerYear = totalItems / durationYears;
      pricePerYear = totalPrice / durationYears;
    }
  }

  // Responsive styling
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
    ...(Platform.OS === "web" && {
      boxShadow: "0 4px 12px rgba(0, 0, 0, 0.3)",
      position: "relative" as const,
      zIndex: 1001,
    }),
  };

  return (
    <View style={[containerStyle, { pointerEvents: "none" }]}>
      {/* Header - Category Name */}
      <Text
        style={{
          color: colours.text,
          fontWeight: "700",
          fontSize: isSmallScreen ? 14 : 16,
          marginBottom: 8,
          textAlign: "center",
        }}
        numberOfLines={2}
      >
        {item.category}
      </Text>

      {/* Date Range Section */}
      <View
        style={{
          backgroundColor: colours.background,
          padding: isSmallScreen ? 8 : 10,
          borderRadius: 8,
          marginBottom: 12,
        }}
      >
        <Text
          style={{
            color: colours.text,
            fontSize: isSmallScreen ? 11 : 12,
            fontWeight: "600",
            marginBottom: 4,
          }}
        >
          Activity Period
        </Text>

        {/* Active from X to Y with duration */}
        <Text
          style={{
            color: colours.text,
            fontSize: isSmallScreen ? 10 : 11,
          }}
        >
          Active from{" "}
          <Text style={{ fontWeight: "600" }}>
            {item.earliestDate ? formatDate(item.earliestDate) : "Unknown"}
          </Text>{" "}
          to{" "}
          <Text style={{ fontWeight: "600" }}>
            {item.latestDate ? formatDate(item.latestDate) : "Unknown"}
          </Text>{" "}
          <Text style={{ color: colours.idleText }}>
            ({calculateDuration(item.earliestDate, item.latestDate)})
          </Text>
        </Text>
      </View>

      {/* Metrics Section */}
      <View style={{ gap: isSmallScreen ? 4 : 6 }}>
        <Text
          style={{
            color: colours.text,
            fontSize: isSmallScreen ? 11 : 12,
            fontWeight: "600",
            marginBottom: 4,
          }}
        >
          Metrics
        </Text>

        {/* Header row */}
        <View
          style={{
            flexDirection: "row",
            paddingBottom: isSmallScreen ? 6 : 8,
            borderBottomWidth: 1,
            borderBottomColor: colours.border,
          }}
        >
          <Text
            style={{
              flex: 2,
              color: colours.text,
              fontSize: isSmallScreen ? 10 : 11,
              fontWeight: "600",
            }}
          >
            Metric
          </Text>
          <Text
            style={{
              flex: 1,
              color: colours.text,
              fontSize: isSmallScreen ? 10 : 11,
              fontWeight: "600",
              textAlign: "right",
            }}
          >
            Total
          </Text>
          <Text
            style={{
              flex: 1,
              color: colours.text,
              fontSize: isSmallScreen ? 10 : 11,
              fontWeight: "600",
              textAlign: "right",
            }}
          >
            Per Year
          </Text>
        </View>

        {/* Items row */}
        <View style={{ flexDirection: "row", paddingVertical: 2 }}>
          <Text
            style={{
              flex: 2,
              color: colours.idleText,
              fontSize: isSmallScreen ? 10 : 11,
            }}
          >
            Items
          </Text>
          <Text
            style={{
              flex: 1,
              color: colours.text,
              fontSize: isSmallScreen ? 10 : 11,
              fontWeight: "500",
              textAlign: "right",
            }}
          >
            {totalItems.toLocaleString()}
          </Text>
          <Text
            style={{
              flex: 1,
              color: colours.idleText,
              fontSize: isSmallScreen ? 10 : 11,
              textAlign: "right",
            }}
          >
            {itemsPerYear > 0 ? itemsPerYear.toFixed(1) : "-"}
          </Text>
        </View>

        {/* Checkouts row */}
        <View style={{ flexDirection: "row", paddingVertical: 2 }}>
          <Text
            style={{
              flex: 2,
              color: colours.idleText,
              fontSize: isSmallScreen ? 10 : 11,
            }}
          >
            Checkouts
          </Text>
          <Text
            style={{
              flex: 1,
              color: colours.text,
              fontSize: isSmallScreen ? 10 : 11,
              fontWeight: "500",
              textAlign: "right",
            }}
          >
            {totalCharges.toLocaleString()}
          </Text>
          <Text
            style={{
              flex: 1,
              color: colours.idleText,
              fontSize: isSmallScreen ? 10 : 11,
              textAlign: "right",
            }}
          >
            {checkoutsPerYear > 0 ? checkoutsPerYear.toFixed(1) : "-"}
          </Text>
        </View>

        {/* Price row */}
        <View style={{ flexDirection: "row", paddingVertical: 2 }}>
          <Text
            style={{
              flex: 2,
              color: colours.idleText,
              fontSize: isSmallScreen ? 10 : 11,
            }}
          >
            Price
          </Text>
          <Text
            style={{
              flex: 1,
              color: colours.secondary,
              fontSize: isSmallScreen ? 10 : 11,
              fontWeight: "500",
              textAlign: "right",
            }}
          >
            $
            {totalPrice.toLocaleString(undefined, {
              minimumFractionDigits: 0,
              maximumFractionDigits: 0,
            })}
          </Text>
          <Text
            style={{
              flex: 1,
              color: colours.idleText,
              fontSize: isSmallScreen ? 10 : 11,
              textAlign: "right",
            }}
          >
            {pricePerYear > 0 ? `$${pricePerYear.toFixed(0)}` : "-"}
          </Text>
        </View>
      </View>
    </View>
  );
};

export default ActivityGanttTooltip;
