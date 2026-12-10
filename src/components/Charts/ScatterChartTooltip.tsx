import React from "react";
import { View, Text, Dimensions, Platform } from "react-native";
import { useTheme } from "../../context/ThemeContext";

interface ScatterChartTooltipProps {
  item: any;
  xAxisMode:
    | "checkouts"
    | "items"
    | "price"
    | "onLoanPercent"
    | "pricePerCheckout";
  yAxisMode:
    | "checkouts"
    | "items"
    | "price"
    | "onLoanPercent"
    | "pricePerCheckout";
  xValueType: "total" | "average";
  yValueType: "total" | "average";
  sizeMode:
    | "onLoanPercent"
    | "items"
    | "checkouts"
    | "price"
    | "pricePerCheckout";
  sizeValueType: "total" | "average";
}

const ScatterChartTooltip: React.FC<ScatterChartTooltipProps> = ({
  item,
  xAxisMode,
  yAxisMode,
  xValueType,
  yValueType,
  sizeMode,
  sizeValueType,
}) => {
  const { colours } = useTheme();

  if (!item || !item.chartData) return null;

  // Get screen dimensions for responsive sizing
  const { width: screenWidth } = Dimensions.get("window");
  const isSmallScreen = screenWidth < 400;

  const chartData = item.chartData;
  const totalItems = chartData.count || 0;
  const onLoanItems = chartData.onLoan || 0;

  // Helper function to get axis label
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

  // Helper function to get size label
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

  // Format values based on axis mode
  const formatValue = (value: number, mode: string) => {
    if (mode === "price" || mode === "pricePerCheckout") {
      return `$${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    if (mode === "onLoanPercent") {
      return `${value.toFixed(1)}%`;
    }
    return value % 1 === 0 ? value.toLocaleString() : value.toFixed(2);
  };

  return (
    <View
      style={{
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
        pointerEvents: "none",
      }}
      {...(Platform.OS === "web" && {
        // @ts-ignore - web-specific styling
        style: {
          backgroundColor: colours.panelBackground,
          padding: isSmallScreen ? 12 : 16,
          borderRadius: isSmallScreen ? 8 : 12,
          minWidth: isSmallScreen ? 280 : 380,
          maxWidth: isSmallScreen ? 320 : 440,
          borderWidth: 1,
          borderColor: colours.border,
          position: "relative",
          zIndex: 1001,
          pointerEvents: "none",
        },
      })}
    >
      {/* Category Title */}
      <Text
        style={{
          fontSize: isSmallScreen ? 14 : 16,
          fontWeight: "700",
          color: colours.text,
          marginBottom: isSmallScreen ? 10 : 12,
          textAlign: "center",
        }}
        numberOfLines={isSmallScreen ? 2 : 1}
      >
        {item.category}
      </Text>

      {/* Selected Parameters - Prominent Section */}
      <View
        style={{
          backgroundColor: colours.background,
          padding: isSmallScreen ? 10 : 12,
          borderRadius: 8,
          marginBottom: 12,
          gap: isSmallScreen ? 8 : 10,
        }}
      >
        <Text
          style={{
            fontSize: isSmallScreen ? 11 : 12,
            fontWeight: "600",
            color: colours.text,
            marginBottom: 4,
          }}
        >
          Selected Parameters
        </Text>

        {/* X Axis Parameter */}
        <View>
          <Text
            style={{
              fontSize: isSmallScreen ? 10 : 11,
              color: colours.idleText,
              marginBottom: 2,
            }}
          >
            X-Axis ({getAxisLabel(xAxisMode, xValueType)}):
          </Text>
          <Text
            style={{
              fontSize: isSmallScreen ? 16 : 18,
              fontWeight: "700",
              color: colours.primary,
            }}
          >
            {formatValue(item.x, xAxisMode)}
          </Text>
        </View>

        {/* Y Axis Parameter */}
        <View>
          <Text
            style={{
              fontSize: isSmallScreen ? 10 : 11,
              color: colours.idleText,
              marginBottom: 2,
            }}
          >
            Y-Axis ({getAxisLabel(yAxisMode, yValueType)}):
          </Text>
          <Text
            style={{
              fontSize: isSmallScreen ? 16 : 18,
              fontWeight: "700",
              color: colours.secondary,
            }}
          >
            {formatValue(item.y, yAxisMode)}
          </Text>
        </View>

        {/* Bubble Size Parameter */}
        <View>
          <Text
            style={{
              fontSize: isSmallScreen ? 10 : 11,
              color: colours.idleText,
              marginBottom: 2,
            }}
          >
            Bubble Size ({getSizeLabel()}):
          </Text>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Text
              style={{
                fontSize: isSmallScreen ? 16 : 18,
                fontWeight: "700",
                color: colours.text,
              }}
            >
              {formatValue(item.sizeValue, sizeMode)}
            </Text>
            {sizeMode === "onLoanPercent" && (
              <Text
                style={{
                  fontSize: isSmallScreen ? 9 : 10,
                  color: colours.idleText,
                }}
              >
                {onLoanItems.toLocaleString()}/{totalItems.toLocaleString()} on
                loan
              </Text>
            )}
          </View>
        </View>
      </View>
    </View>
  );
};

export default ScatterChartTooltip;
