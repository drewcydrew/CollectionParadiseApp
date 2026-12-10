import React, { useState, useMemo } from "react";
import {
  StyleSheet,
  Text,
  View,
  Platform,
  ScrollView,
  ActivityIndicator,
  Switch,
  TouchableOpacity,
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

import colours from "../styles/colours";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";

// Define the chart data structure
interface ChartItem {
  category: string;
  count: number;
  percentage: number;
  color: string;
}

interface ChartSection {
  includedItems?: number;
  excludedItems?: number;
  itemsByCategory?: ChartItem[];
  pieChartData?: any;
}

interface AllChartData {
  age?: ChartSection;
  inactivity?: ChartSection;
  charges?: ChartSection;
}

// Define the updated props for the TransferPieChart component
interface TransferPieChartProps {
  // Complete chart data for all chart types
  chartData: {
    totalItems?: number;
    criteria?: {
      libraryCode?: string;
      collectionCode?: string;
      minCharges?: number;
      inactiveMonths?: number;
      createdYears?: number;
    };
    charts?: AllChartData;
  };

  // UI states
  loading?: boolean;
  error?: string | null;
}

const TransferPieChart: React.FC<TransferPieChartProps> = ({
  chartData,
  loading = false,
  error = null,
}) => {
  // Add local state for chart type selection (default to age)
  const [selectedChartType, setSelectedChartType] = useState<
    "age" | "inactivity" | "charges"
  >("age");

  // Add state for showing/hiding excluded items
  const [showExcluded, setShowExcluded] = useState<boolean>(true);
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  // Get appropriate title based on chart type
  const getChartTitle = () => {
    const baseTitle = "Transfer Analysis";

    switch (selectedChartType) {
      case "age":
        return `${baseTitle} - Age Distribution`;
      case "inactivity":
        return `${baseTitle} - Inactivity Distribution`;
      case "charges":
        return `${baseTitle} - Circulation Distribution`;
      default:
        return baseTitle;
    }
  };

  // Get the appropriate chart data for the selected type
  const currentChartData = useMemo(() => {
    if (!chartData?.charts) {
      return [];
    }

    // Get the section data for the selected chart type
    const sectionData = chartData.charts[selectedChartType];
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
          !item.name.toLowerCase().includes("not eligible"),
      );
    }

    return data;
  }, [chartData, selectedChartType, showExcluded]);

  // Calculate total for percentage calculations
  const totalItems = currentChartData.reduce(
    (sum, item) => sum + item.value,
    0,
  );

  // Get included and total counts
  const includedItems =
    chartData?.charts?.[selectedChartType]?.includedItems || 0;
  const totalItemsCount = chartData?.totalItems || 0;

  if (totalItemsCount === 0 && !loading) {
    return null;
  }

  if (loading) {
    return (
      <View style={themedStyles.container}>
        <Text style={themedStyles.chartTitle}>Transfer Analysis</Text>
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
        <Text style={themedStyles.chartTitle}>Transfer Analysis</Text>
        <View style={themedStyles.errorContainer}>
          <Text style={themedStyles.errorText}>Error: {error}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={themedStyles.container}>
      <Text style={themedStyles.chartTitle}>{getChartTitle()}</Text>

      {/* Chart type selector */}
      <View style={themedStyles.chartTypeContainer}>
        <TouchableOpacity
          style={[
            themedStyles.chartTypeButton,
            selectedChartType === "age" && themedStyles.chartTypeButtonSelected,
          ]}
          onPress={() => setSelectedChartType("age")}
        >
          <Text
            style={[
              themedStyles.chartTypeText,
              selectedChartType === "age" && themedStyles.chartTypeTextSelected,
            ]}
          >
            Age
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            themedStyles.chartTypeButton,
            selectedChartType === "inactivity" &&
              themedStyles.chartTypeButtonSelected,
          ]}
          onPress={() => setSelectedChartType("inactivity")}
        >
          <Text
            style={[
              themedStyles.chartTypeText,
              selectedChartType === "inactivity" &&
                themedStyles.chartTypeTextSelected,
            ]}
          >
            Inactivity
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            themedStyles.chartTypeButton,
            selectedChartType === "charges" &&
              themedStyles.chartTypeButtonSelected,
          ]}
          onPress={() => setSelectedChartType("charges")}
        >
          <Text
            style={[
              themedStyles.chartTypeText,
              selectedChartType === "charges" &&
                themedStyles.chartTypeTextSelected,
            ]}
          >
            Circulation
          </Text>
        </TouchableOpacity>
      </View>

      {/* Show excluded toggle */}
      <View style={themedStyles.toggleContainer}>
        <Text style={themedStyles.toggleLabel}>Show excluded items:</Text>
        <Switch
          value={showExcluded}
          onValueChange={setShowExcluded}
          trackColor={{ false: colours.border, true: colours.primary }}
          thumbColor={showExcluded ? "#fff" : colours.idleText}
          ios_backgroundColor={colours.border}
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

      {/* Description text */}
      <Text style={themedStyles.chartDescription}>
        <Text style={themedStyles.highlightText}>{includedItems}</Text> of{" "}
        <Text style={themedStyles.highlightText}>{totalItemsCount}</Text> items
        analyzed by{" "}
        <Text style={themedStyles.highlightText}>
          {selectedChartType === "age"
            ? "age"
            : selectedChartType === "inactivity"
              ? "inactivity period"
              : "circulation count"}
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
    chartTypeContainer: {
      flexDirection: "row",
      justifyContent: "center",
      marginBottom: 12,
      width: "100%",
      flexWrap: "wrap", // Allow wrapping for small screens
    },
    chartTypeButton: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      marginHorizontal: 4,
      marginBottom: 4,
      borderRadius: 16,
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border, // was hardcoded "#ddd"
    },
    chartTypeButtonSelected: {
      backgroundColor: colours.primary, // Persian Teal — active chart type
      borderColor: colours.primary,
    },
    chartTypeText: {
      fontSize: 12,
      color: colours.text,
    },
    chartTypeTextSelected: {
      color: "#fff", // White on Persian Teal
      fontWeight: "bold",
    },
    toggleContainer: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 16,
    },
    toggleLabel: {
      fontSize: 12,
      color: colours.idleText, // BUG FIX: was colours.border (border token used as text colour)
      marginRight: 8,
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

export default TransferPieChart;
