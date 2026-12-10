import React, { useState, useMemo } from "react";
import {
  StyleSheet,
  Text,
  View,
  Platform,
  ScrollView,
  ActivityIndicator,
  Switch,
} from "react-native";
import { Pie, PolarChart } from "victory-native";

// Recharts imports (used only on web)
import {
  PieChart,
  Pie as RechartsPie,
  Cell,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { FindStatusType, FindAllPieChartResponse } from "../api/find";

import colours from "../styles/colours";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import Chip from "../components/Chip";

// Define the chart data structure
interface ChartItem {
  category: string;
  count: number;
  percentage: number;
  color: string;
}

interface ChartSection {
  includedItems: number;
  excludedItems: number;
  itemsByCategory: ChartItem[];
  pieChartData?: any;
}

// Simplified props interface - remove legacy props
interface FindPieChartProps {
  // Only use the new all chart data format
  allChartData: FindAllPieChartResponse;

  // UI states
  loading?: boolean;
  error?: string | null;
}

const FindPieChart: React.FC<FindPieChartProps> = ({
  allChartData,
  loading = false,
  error = null,
}) => {
  // Add local state for chart type selection (default to status)
  const [selectedChartType, setSelectedChartType] = useState<
    "status" | "age" | "inactivity"
  >("status");

  // Add state for showing/hiding excluded items
  const [showExcluded, setShowExcluded] = useState<boolean>(true);
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  // Get appropriate title based on chart type
  const getChartTitle = () => {
    const baseTitle = "Find Analysis";

    switch (selectedChartType) {
      case "status":
        return `${baseTitle} - Status Distribution`;
      case "age":
        return `${baseTitle} - Age Distribution`;
      case "inactivity":
        return `${baseTitle} - Inactivity Distribution`;
      default:
        return baseTitle;
    }
  };

  // Process chart data for the selected chart type
  const currentChartData = useMemo(() => {
    if (!allChartData?.charts?.[selectedChartType]) {
      return [];
    }

    const sectionData = allChartData.charts[selectedChartType];
    if (!sectionData?.itemsByCategory) {
      return [];
    }

    // Convert to the format needed for the chart
    let data = sectionData.itemsByCategory.map((item) => ({
      name: item.category,
      value: item.count,
      color: item.color,
    }));

    // Filter out excluded items if needed
    if (!showExcluded) {
      data = data.filter(
        (item) =>
          !item.name.toLowerCase().includes("excluded") &&
          !item.name.toLowerCase().includes("not matching") &&
          !item.name.toLowerCase().includes("not found"),
      );
    }

    return data;
  }, [allChartData, selectedChartType, showExcluded]);

  // Calculate total for percentage calculations
  const totalItems = currentChartData.reduce(
    (sum, item) => sum + item.value,
    0,
  );

  // Get included and total counts from allChartData
  const includedItems =
    allChartData?.charts?.[selectedChartType]?.includedItems || 0;
  const totalItemsCount = allChartData?.totalItems || 0;

  // Only show visualization if we have either results or total items
  if (totalItemsCount === 0 && !loading) {
    return null;
  }

  if (loading) {
    return (
      <View style={themedStyles.container}>
        <Text style={themedStyles.chartTitle}>Item Status Analysis</Text>
        <View style={themedStyles.loadingContainer}>
          <ActivityIndicator size="large" color="#0071bb" />
          <Text style={themedStyles.loadingText}>
            Loading visualization data...
          </Text>
        </View>
      </View>
    );
  }

  if (error) {
    return (
      <View style={themedStyles.container}>
        <Text style={themedStyles.chartTitle}>Item Status Analysis</Text>
        <View style={themedStyles.errorContainer}>
          <Text style={themedStyles.errorText}>Error: {error}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={themedStyles.container}>
      <Text style={themedStyles.chartTitle}>{getChartTitle()}</Text>

      {/* Chart type selector - show available chart types */}
      <View style={themedStyles.chartTypeContainer}>
        {/* Only show status tab if available in the data */}
        {allChartData?.charts?.status && (
          <Chip
            label="Status"
            size="sm"
            selected={selectedChartType === "status"}
            accessibilityRole="tab"
            onPress={() => setSelectedChartType("status")}
          />
        )}

        <Chip
          label="Age"
          size="sm"
          selected={selectedChartType === "age"}
          accessibilityRole="tab"
          onPress={() => setSelectedChartType("age")}
        />

        <Chip
          label="Inactivity"
          size="sm"
          selected={selectedChartType === "inactivity"}
          accessibilityRole="tab"
          onPress={() => setSelectedChartType("inactivity")}
        />
      </View>

      {/* Toggle for showing/hiding excluded items */}
      <View style={themedStyles.toggleContainer}>
        <Text style={themedStyles.toggleLabel}>Show excluded items:</Text>
        <Switch
          value={showExcluded}
          onValueChange={setShowExcluded}
          trackColor={{ false: "#dddddd", true: "#ec008c40" }}
          thumbColor={showExcluded ? "#ec008c" : "#f4f3f4"}
          ios_backgroundColor="#dddddd"
        />
      </View>

      {/* Chart display */}
      <View style={themedStyles.chartContainer}>
        {Platform.OS !== "web" && (
          <PolarChart
            data={currentChartData}
            labelKey="name"
            valueKey="value"
            colorKey="color"
          >
            <Pie.Chart />
          </PolarChart>
        )}

        {Platform.OS === "web" && currentChartData.length > 0 && (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <RechartsPie
                data={currentChartData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                outerRadius={80}
                label
              >
                {currentChartData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </RechartsPie>
              <Tooltip
                formatter={(value) => [value, "Items"]}
                labelFormatter={(label) => label}
              />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        )}

        {currentChartData.length === 0 && !loading && (
          <View style={themedStyles.noDataContainer}>
            <Text style={themedStyles.noDataText}>No chart data available</Text>
          </View>
        )}
      </View>

      {/* Chart description - simplified */}
      <Text style={themedStyles.chartDescription}>
        <Text style={themedStyles.highlightText}>{includedItems}</Text> of{" "}
        <Text style={themedStyles.highlightText}>{totalItemsCount}</Text> items
        analyzed by{" "}
        <Text style={themedStyles.highlightText}>
          {selectedChartType === "age"
            ? "age"
            : selectedChartType === "inactivity"
              ? "inactivity period"
              : "status"}
        </Text>
        {!showExcluded && " (excluded items hidden)"}
      </Text>

      {/* Legend */}
      <ScrollView style={themedStyles.legendContainer}>
        {currentChartData.map((dataPoint, index) => (
          <View key={index} style={themedStyles.legendItem}>
            <View
              style={[
                themedStyles.legendColor,
                { backgroundColor: dataPoint.color },
              ]}
            />
            <Text style={themedStyles.legendText}>
              {dataPoint.name}: {dataPoint.value} items
              {totalItems > 0 &&
                ` (${((dataPoint.value / totalItems) * 100).toFixed(1)}%)`}
            </Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
};

// Keep the styles unchanged
const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      padding: 16,
      backgroundColor: colours.background,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      marginVertical: 16,
      alignItems: "center",
      width: "100%",
    },
    chartTitle: {
      fontSize: 16,
      fontWeight: "bold",
      marginBottom: 10,
      color: colours.text,
    },
    chartContainer: {
      height: 250,
      width: "100%",
    },
    chartDescription: {
      fontSize: 12,
      color: colours.text,
      marginTop: 8,
      marginBottom: 12,
      textAlign: "center",
    },
    highlightText: {
      color: colours.text,
      fontWeight: "bold",
    },
    legendContainer: {
      width: "100%",
      paddingHorizontal: 10,
      maxHeight: 150,
    },
    legendItem: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 6,
    },
    legendColor: {
      width: 12,
      height: 12,
      borderRadius: 6,
      marginRight: 6,
    },
    legendText: {
      fontSize: 12,
      color: colours.text,
    },
    loadingContainer: {
      height: 250,
      justifyContent: "center",
      alignItems: "center",
    },
    loadingText: {
      marginTop: 10,
      color: colours.text,
    },
    errorContainer: {
      height: 250,
      justifyContent: "center",
      alignItems: "center",
      padding: 16,
    },
    errorText: {
      color: colours.text,
      textAlign: "center",
    },
    toggleContainer: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 16,
    },
    toggleLabel: {
      fontSize: 12,
      color: colours.text,
      marginRight: 8,
    },
    chartTypeContainer: {
      flexDirection: "row",
      justifyContent: "center",
      marginBottom: 12,
      width: "100%",
      flexWrap: "wrap", // Allow wrapping for small screens
      gap: 8,
    },
    noDataContainer: {
      height: 200,
      justifyContent: "center",
      alignItems: "center",
    },
    noDataText: {
      color: colours.text,
      fontSize: 14,
      fontStyle: "italic",
    },
  });

export default FindPieChart;
