import React from "react";
import { View, Text, Dimensions } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { ChartData } from "../../types/types";

interface ActivityWithCheckoutsTooltipProps {
  item: ChartData;
  month: string; // "YYYY-MM"
  monthCount: number;
  homeLibrary?: string;
  relativePerformance?: boolean;
  copyCount?: number;
  totalCopiesAll?: number;
  monthTotalAll?: number;
  totalCheckoutsAll?: number;
}

const ActivityWithCheckoutsTooltip: React.FC<
  ActivityWithCheckoutsTooltipProps
> = ({
  item,
  month,
  monthCount,
  homeLibrary,
  relativePerformance,
  copyCount,
  totalCopiesAll = 0,
  monthTotalAll = 0,
  totalCheckoutsAll = 0,
}) => {
  const { colours } = useTheme();

  if (!item) return null;

  const { width: screenWidth } = Dimensions.get("window");
  const isSmallScreen = screenWidth < 400;

  // Effective copies: passed copyCount (e.g. from holding library) or item's count
  const effectiveCopies = copyCount ?? item.count ?? 0;

  // Relative Performance (Relative Use) calculations:
  // Monthly: (monthly checkouts at location / total monthly checkouts) / (copies / total copies)
  const monthlyCheckoutShare =
    monthTotalAll > 0 ? (monthCount / monthTotalAll) * 100 : 0;
  const copyShare =
    totalCopiesAll > 0 ? (effectiveCopies / totalCopiesAll) * 100 : 0;
  const monthlyRelativePerformance =
    copyShare > 0 && monthTotalAll > 0
      ? monthCount / monthTotalAll / (effectiveCopies / totalCopiesAll)
      : 0;

  // Total Lifetime: (total checkouts at location / total lifetime checkouts) / (copies / total copies)
  const totalItemCheckouts = item.totalCharges ?? 0;
  const totalCheckoutShare =
    totalCheckoutsAll > 0 ? (totalItemCheckouts / totalCheckoutsAll) * 100 : 0;
  const totalRelativePerformance =
    copyShare > 0 && totalCheckoutsAll > 0
      ? totalItemCheckouts /
        totalCheckoutsAll /
        (effectiveCopies / totalCopiesAll)
      : 0;

  // Format "YYYY-MM" → "Jul 2024"
  const formatMonth = (m: string): string => {
    const [year, monthNum] = m.split("-");
    const date = new Date(parseInt(year, 10), parseInt(monthNum, 10) - 1, 1);
    return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  };

  const containerStyle = {
    backgroundColor: colours.panelBackground,
    padding: isSmallScreen ? 10 : 14,
    borderRadius: isSmallScreen ? 8 : 10,
    minWidth: isSmallScreen ? 180 : 220,
    maxWidth: isSmallScreen ? 240 : 300,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
    elevation: 4,
    borderWidth: 1,
    borderColor: colours.border,
  };

  const headerStyle = {
    fontSize: isSmallScreen ? 12 : 13,
    fontWeight: "700" as const,
    color: colours.text,
    marginBottom: 8,
  };

  const labelStyle = {
    fontSize: isSmallScreen ? 10 : 11,
    color: colours.idleText,
    marginBottom: 2,
  };

  const valueStyle = {
    fontSize: isSmallScreen ? 11 : 12,
    color: colours.text,
    fontWeight: "600" as const,
    marginBottom: 6,
  };

  const dividerStyle = {
    height: 1,
    backgroundColor: colours.border,
    marginVertical: 6,
  };

  return (
    <View style={containerStyle}>
      <Text style={headerStyle} numberOfLines={2}>
        {item.category}
      </Text>

      {homeLibrary ? (
        <Text style={[labelStyle, { marginBottom: 4, color: colours.primary }]}>
          Holding: {homeLibrary}
        </Text>
      ) : null}

      <View style={dividerStyle} />

      <Text style={labelStyle}>Month</Text>
      <Text style={valueStyle}>{formatMonth(month)}</Text>

      <Text style={labelStyle}>Checkouts this month</Text>
      <Text style={valueStyle}>
        {monthCount.toLocaleString()}
        {relativePerformance && totalCopiesAll > 0 && monthTotalAll > 0
          ? ` (${monthlyRelativePerformance.toFixed(2)}x rel. use)`
          : ""}
      </Text>

      {relativePerformance && totalCopiesAll > 0 && monthTotalAll > 0 ? (
        <Text
          style={[
            labelStyle,
            { marginBottom: 6, fontSize: isSmallScreen ? 9 : 10 },
          ]}
        >
          {monthlyCheckoutShare.toFixed(1)}% checkout share vs{" "}
          {copyShare.toFixed(1)}% copy share
        </Text>
      ) : null}

      {item.totalCharges !== undefined && item.totalCharges > 0 && (
        <>
          <Text style={labelStyle}>Total checkouts</Text>
          <Text style={valueStyle}>
            {item.totalCharges.toLocaleString()}
            {relativePerformance && totalCopiesAll > 0 && totalCheckoutsAll > 0
              ? ` (${totalRelativePerformance.toFixed(2)}x rel. use)`
              : ""}
          </Text>
          {relativePerformance &&
          totalCopiesAll > 0 &&
          totalCheckoutsAll > 0 ? (
            <Text
              style={[
                labelStyle,
                { marginBottom: 6, fontSize: isSmallScreen ? 9 : 10 },
              ]}
            >
              {totalCheckoutShare.toFixed(1)}% total share vs{" "}
              {copyShare.toFixed(1)}% copy share
            </Text>
          ) : null}
        </>
      )}

      {effectiveCopies > 0 && (
        <>
          <Text style={labelStyle}>
            {homeLibrary ? "Copies at holding library" : "Items in collection"}
          </Text>
          <Text style={{ ...valueStyle, marginBottom: 0 }}>
            {effectiveCopies.toLocaleString()}
            {totalCopiesAll > 0
              ? ` (${copyShare.toFixed(1)}% of all copies)`
              : ""}
          </Text>
        </>
      )}
    </View>
  );
};

export default ActivityWithCheckoutsTooltip;
