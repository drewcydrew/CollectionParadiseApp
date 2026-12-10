import React, { useState, useEffect } from "react";
import { StyleSheet, View, Text, ActivityIndicator } from "react-native";

import { fetchWeedingPieData } from "../api/analysis";
import {
  fetchAllFindPieData,
  FindAllPieChartResponse,
  FindStatusType,
} from "../api/find";
import {
  fetchAllTransferPieData,
  TransferPieChartResponse,
} from "../api/transfers";
import FindPieChart from "./FindPieChart";
import TransferPieChart from "./TransferPieChart"; // Import the TransferPieChart component
import WeedingPieChart from "./WeedingPieChart";
import { WeedingPieChartResponse, WeedingDevParams } from "../api/analysis";
import { useSettings } from "../context/EndpointSettings";
import colours from "../styles/colours";

// Updated props interface
interface VisualizePanelProps {
  mode: "weeding" | "find" | "transfer";
  filterType: string;
  libraryCode?: string;
  collectionCode?: string;
  filterParams?: {
    threshold?: string;
    inactiveMonths?: string;
    yearsOld?: string;
    createdYears?: string;
    statusType?: FindStatusType | FindStatusType[];
    inactiveWeeks?: string;
    minCharges?: string;
  };
}

const VisualisePanel: React.FC<VisualizePanelProps> = ({
  mode = "weeding",
  filterType = "",
  libraryCode = "",
  collectionCode = "",
  filterParams = {},
}) => {
  const { serverlessUrl } = useSettings();
  const {
    threshold = "",
    inactiveMonths = "",
    yearsOld = "",
    createdYears = "",
    statusType = "",
    inactiveWeeks = "",
    minCharges = "",
  } = filterParams;

  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [chartData, setChartData] = useState<
    Array<{ name: string; value: number; color: string }>
  >([]);
  const [resultsCount, setResultsCount] = useState<number>(0);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [showExcluded, setShowExcluded] = useState<boolean>(true);
  const [findChartType, setFindChartType] = useState<
    "status" | "age" | "inactivity"
  >("age");

  const [selectedChartType, setSelectedChartType] = useState<
    "age" | "inactivity" | "charges"
  >(
    filterType === "age" ||
      filterType === "inactivity" ||
      filterType === "charges"
      ? (filterType as "age" | "inactivity" | "charges")
      : "charges",
  );

  const [weedingChartType, setWeedingChartType] = useState<
    "age" | "inactivity" | "charges"
  >("age");

  const [allWeedingChartData, setAllWeedingChartData] = useState<
    WeedingPieChartResponse | undefined
  >(undefined);

  const [allTransferChartData, setAllTransferChartData] = useState<
    TransferPieChartResponse | undefined
  >(undefined);

  const [allFindChartData, setAllFindChartData] = useState<
    FindAllPieChartResponse | undefined
  >(undefined);

  // Fetch pie chart data based on mode
  useEffect(() => {
    // Clear previous data when params change
    setChartData([]);
    setAllWeedingChartData(undefined);
    setAllTransferChartData(undefined);

    // Exit early if missing required parameters
    if (!libraryCode) return;

    // Handle weeding mode
    if (mode === "weeding" && filterType) {
      // Check if we have required parameters for the specific filter type
      let canFetch = true;
      if (filterType === "grubby" && !threshold) canFetch = false;
      if (filterType === "dead" && !inactiveMonths) canFetch = false;
      if (filterType === "tooold" && !yearsOld) canFetch = false;
      if (filterType === "doa" && !createdYears) canFetch = false;

      if (!canFetch) return;

      const fetchWeedingData = async () => {
        try {
          setLoading(true);
          setError(null);

          // Build params object for weeding API call
          const params: WeedingDevParams = {
            filterType: filterType as "grubby" | "dead" | "tooold" | "doa",
            libraryCode,
            collectionCode,
            // No chartType parameter needed for fetchAllWeedingPieData
          };

          // Add filter-specific parameters
          if (filterType === "grubby" && threshold) {
            params.threshold = parseInt(threshold);
          } else if (filterType === "dead" && inactiveMonths) {
            params.inactiveMonths = parseInt(inactiveMonths);
          } else if (filterType === "tooold" && yearsOld) {
            params.yearsOld = parseInt(yearsOld);
          } else if (filterType === "doa" && createdYears) {
            params.createdYears = parseInt(createdYears);
          }

          console.log("Fetching all weeding data with params:", params);

          // Use fetchAllWeedingPieData instead of fetchWeedingPieData
          const data = await fetchWeedingPieData(params);
          console.log("All weeding data received:", data);

          // Store the complete response data
          setAllWeedingChartData(data);

          // Update basic state for backward compatibility
          setTotalCount(data.totalItems || 0);

          // Use included items from the criteria chart
          const ageChart = data.charts?.age;
          const includedItems = ageChart?.includedItems ?? 0;
          setResultsCount(includedItems);

          if (
            ageChart?.itemsByCategory &&
            ageChart.itemsByCategory.length > 0
          ) {
            const formattedData = ageChart.itemsByCategory.map((item) => ({
              name: item.category,
              value: item.count,
              color: item.color || "#FF6384", // Add fallback color
            }));

            console.log("Setting weeding chart data:", formattedData);
            setChartData(formattedData);
          }
        } catch (err) {
          console.error("Error fetching weeding pie chart data:", err);
          setError(err instanceof Error ? err.message : String(err));
          // Set default data on error
          setChartData([{ name: "Error", value: 1, color: "#ff0000" }]);
        } finally {
          setLoading(false);
        }
      };

      fetchWeedingData();
    }
    // Handle find mode - this will be handled by FindPieChart
    else if (mode === "find") {
      console.log("Find mode detected, statusType:", statusType);

      // Always provide a default status if none is specified
      let effectiveStatusType = statusType;
      if (
        !effectiveStatusType ||
        (Array.isArray(effectiveStatusType) &&
          effectiveStatusType.length === 0) ||
        (typeof effectiveStatusType === "string" && !effectiveStatusType)
      ) {
        effectiveStatusType = "missing"; // Default to missing if no status
        console.log(
          "No status type provided, using default:",
          effectiveStatusType,
        );
      }

      const fetchFindData = async () => {
        try {
          setLoading(true);
          setError(null);

          // Convert statusType to array if it's a single value
          const statuses = Array.isArray(effectiveStatusType)
            ? effectiveStatusType
            : [effectiveStatusType as FindStatusType];

          console.log("Fetching all find chart data for statuses:", statuses);

          // Use fetchAllFindPieData instead of fetchFindPieData
          const data = (await fetchAllFindPieData(serverlessUrl, {
            status: statuses,
            libraryCode,
            collectionCode,
            inactiveWeeks: inactiveWeeks ? parseInt(inactiveWeeks) : undefined,
          })) as unknown as FindAllPieChartResponse;

          console.log("All find chart data received:", data);

          // Store the complete response data
          setAllFindChartData(data);

          // Update basic state for backward compatibility
          setTotalCount(data.totalItems || 0);
          setResultsCount(data.totalItems || 0);

          // Set chart data for legacy support (use status data if available, otherwise age)
          const sourceSection = data.charts?.status || data.charts?.age;
          if (
            sourceSection?.itemsByCategory &&
            sourceSection.itemsByCategory.length > 0
          ) {
            const formattedData = sourceSection.itemsByCategory.map((item) => ({
              name: item.category,
              value: item.count,
              color: item.color || "#FF6384", // Add fallback color
            }));

            console.log("Setting find chart data:", formattedData);
            setChartData(formattedData);
          } else {
            console.warn("No chart data available, using placeholder");
            setChartData([
              { name: "No Data Available", value: 1, color: "#cccccc" },
            ]);
          }
        } catch (err) {
          console.error("Error fetching all find pie chart data:", err);
          setError(err instanceof Error ? err.message : String(err));
          setChartData([{ name: "Error", value: 1, color: "#ff0000" }]);
        } finally {
          setLoading(false);
        }
      };

      fetchFindData();
    }
    // Handle transfer mode - this will be handled by TransferPieChart
    else if (mode === "transfer") {
      const fetchAllTransferData = async () => {
        try {
          setLoading(true);
          setError(null);

          console.log("Fetching all transfer pie chart data");

          const data = (await fetchAllTransferPieData(serverlessUrl, {
            libraryCode,
            collectionCode,
            minCharges: minCharges ? parseInt(minCharges) : undefined,
            inactiveMonths: inactiveMonths
              ? parseInt(inactiveMonths)
              : undefined,
            createdYears: createdYears ? parseInt(createdYears) : undefined,
          })) as unknown as TransferPieChartResponse;

          // Store the complete response data
          setAllTransferChartData(data);

          // Update basic state for backward compatibility
          setTotalCount(data.totalItems);
          setResultsCount(data.totalItems);

          // For backward compatibility, use age chart data as default
          const transferAgeChart = data.charts?.age;
          if (
            transferAgeChart?.itemsByCategory &&
            transferAgeChart.itemsByCategory.length > 0
          ) {
            const formattedData = transferAgeChart.itemsByCategory.map(
              (item) => ({
                name: item.category,
                value: item.count,
                color: item.color || "#FF6384", // Add fallback color
              }),
            );

            console.log("Setting transfer chart data:", formattedData);
            setChartData(formattedData);
          }
        } catch (err) {
          console.error("Error fetching all transfer pie chart data:", err);
          setError(err instanceof Error ? err.message : String(err));
          // Set default data on error
          setChartData([{ name: "Error", value: 1, color: "#ff0000" }]);
        } finally {
          setLoading(false);
        }
      };

      fetchAllTransferData();
    }
  }, [
    mode,
    filterType,
    libraryCode,
    collectionCode,
    threshold,
    inactiveMonths,
    yearsOld,
    createdYears,
    statusType,
    inactiveWeeks,
    minCharges,
    selectedChartType,
    findChartType,
    weedingChartType,
  ]);

  // Calculate 'other' or 'excluded' items (for weeding mode)
  const excludedCount = Math.max(0, totalCount - resultsCount);

  // Only show visualization if we have either results or total items
  if (resultsCount === 0 && totalCount === 0 && !loading) {
    return null;
  }

  // Show loading indicator while data is being fetched
  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#ec008c" />
          <Text style={styles.loadingText}>Loading visualization data...</Text>
        </View>
      </View>
    );
  }

  // If there's an error, display it
  if (error) {
    return (
      <View style={styles.container}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      </View>
    );
  }

  // For Find mode, use the dedicated component
  if (mode === "find") {
    if (allFindChartData) {
      return (
        <FindPieChart
          allChartData={allFindChartData}
          loading={loading}
          error={error}
        />
      );
    }
  }

  // For Transfer mode, use the dedicated component
  if (mode === "transfer") {
    if (allTransferChartData) {
      return (
        <TransferPieChart
          chartData={allTransferChartData}
          loading={loading}
          error={error}
        />
      );
    }
  }

  // The rest of the component handles weeding mode

  if (allWeedingChartData) {
    return (
      <WeedingPieChart
        chartData={allWeedingChartData}
        filterType={filterType}
        loading={loading}
        error={error}
      />
    );
  }
};

const styles = StyleSheet.create({
  container: {
    padding: 0, // Remove padding
    backgroundColor: colours.panelBackground, // Make background transparent
    borderRadius: 0, // Remove border radius
    borderWidth: 0, // Remove border
    marginVertical: 0, // Remove vertical margin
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
    maxHeight: 120,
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
    height: 200, // Slightly reduce height for better integration
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colours.background, // Make background transparent
  },
  loadingText: {
    marginTop: 10,
    color: colours.text,
  },
  errorContainer: {
    height: 200, // Slightly reduce height for better integration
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
});

export default VisualisePanel;
