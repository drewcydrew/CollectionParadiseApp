import React, { useState } from "react";
import {
  StyleSheet,
  View,
  TouchableOpacity,
  Modal,
  Text,
  Platform,
  Switch,
  ScrollView,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";

interface ToggleItem {
  key: string;
  label: string;
  description: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}

interface AnalyzeSettingsProps {
  modalVisible?: boolean;
  setModalVisible?: (visible: boolean) => void;
  showFloatingButton?: boolean;
}

type ExpandableSectionKey = "data" | "display" | "chart";

const AnalyzeSettings: React.FC<AnalyzeSettingsProps> = ({
  modalVisible: externalModalVisible,
  setModalVisible: externalSetModalVisible,
  showFloatingButton = true,
}) => {
  const [internalModalVisible, setInternalModalVisible] =
    useState<boolean>(false);
  const [expandedSections, setExpandedSections] = useState<
    Record<ExpandableSectionKey, boolean>
  >({
    data: false,
    display: false,
    chart: false,
  });

  const modalVisible =
    externalModalVisible !== undefined
      ? externalModalVisible
      : internalModalVisible;

  const setModalVisible = externalSetModalVisible || setInternalModalVisible;

  const {
    colours,
    showBisacFilter,
    setShowBisacFilter,
    showGeographicFilter,
    setShowGeographicFilter,
    showDeiFilter,
    setShowDeiFilter,
    showItemTypeFilter,
    setShowItemTypeFilter,
    showExcludedLibrariesFilter,
    setShowExcludedLibrariesFilter,
    analyzeDataVisibility,
    setAnalyzeDataVisibility,
    analyzeDisplayVisibility,
    setAnalyzeDisplayVisibility,
    analyzeChartVisibility,
    setAnalyzeChartVisibility,
  } = useTheme();
  const { width } = useWindowDimensions();
  const isWideModal = width >= 700;
  const isMediumModal = width >= 500;

  const columns = isWideModal ? 3 : isMediumModal ? 2 : 1;

  const themedStyles = styles(colours);

  const toggleSection = (section: ExpandableSectionKey) => {
    setExpandedSections((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  const filterToggles: ToggleItem[] = [
    {
      key: "bisac-filter",
      label: "BISAC Filter",
      description: "Show BISAC subject filter",
      value: showBisacFilter,
      onValueChange: setShowBisacFilter,
    },
    {
      key: "geography-filter",
      label: "Geographic Filter",
      description: "Show geographic location filter",
      value: showGeographicFilter,
      onValueChange: setShowGeographicFilter,
    },
    {
      key: "dei-filter",
      label: "DEI Filter",
      description: "Show DEI category filter",
      value: showDeiFilter,
      onValueChange: setShowDeiFilter,
    },
    {
      key: "item-type-filter",
      label: "Item Type Filter",
      description: "Show item type filter",
      value: showItemTypeFilter,
      onValueChange: setShowItemTypeFilter,
    },
    {
      key: "excluded-libraries-filter",
      label: "Excluded Libraries Filter",
      description: "Show library exclusion filters",
      value: showExcludedLibrariesFilter,
      onValueChange: setShowExcludedLibrariesFilter,
    },
  ];

  const dataToggles: ToggleItem[] = [
    {
      key: "data-library",
      label: "Library",
      description: "Show library chart data",
      value: analyzeDataVisibility.library,
      onValueChange: (value) => setAnalyzeDataVisibility("library", value),
    },
    {
      key: "data-collection",
      label: "Collection",
      description: "Show collection chart data",
      value: analyzeDataVisibility.collection,
      onValueChange: (value) => setAnalyzeDataVisibility("collection", value),
    },
    {
      key: "data-collection-groups",
      label: "Collection Groups",
      description: "Show grouped collection distribution",
      value: analyzeDataVisibility.collectionGroups,
      onValueChange: (value) =>
        setAnalyzeDataVisibility("collectionGroups", value),
    },
    {
      key: "data-status",
      label: "Status",
      description: "Show status chart data",
      value: analyzeDataVisibility.status,
      onValueChange: (value) => setAnalyzeDataVisibility("status", value),
    },
    {
      key: "data-age",
      label: "Age",
      description: "Show age chart data",
      value: analyzeDataVisibility.age,
      onValueChange: (value) => setAnalyzeDataVisibility("age", value),
    },
    {
      key: "data-inactivity",
      label: "Inactivity",
      description: "Show inactivity chart data",
      value: analyzeDataVisibility.inactivity,
      onValueChange: (value) => setAnalyzeDataVisibility("inactivity", value),
    },
    {
      key: "data-circulation",
      label: "Circulation",
      description: "Show circulation chart data",
      value: analyzeDataVisibility.circulation,
      onValueChange: (value) => setAnalyzeDataVisibility("circulation", value),
    },
    {
      key: "data-bisac",
      label: "BISAC",
      description: "Show BISAC chart data",
      value: analyzeDataVisibility.bisac,
      onValueChange: (value) => setAnalyzeDataVisibility("bisac", value),
    },
    {
      key: "data-geography",
      label: "Geography",
      description: "Show geography chart data",
      value: analyzeDataVisibility.geography,
      onValueChange: (value) => setAnalyzeDataVisibility("geography", value),
    },
    {
      key: "data-dei",
      label: "DEI",
      description: "Show DEI chart data",
      value: analyzeDataVisibility.dei,
      onValueChange: (value) => setAnalyzeDataVisibility("dei", value),
    },
    {
      key: "data-type",
      label: "Type",
      description: "Show type chart data",
      value: analyzeDataVisibility.type,
      onValueChange: (value) => setAnalyzeDataVisibility("type", value),
    },
    {
      key: "data-top-authors",
      label: "Top Authors",
      description: "Show top authors chart data",
      value: analyzeDataVisibility.topAuthors,
      onValueChange: (value) => setAnalyzeDataVisibility("topAuthors", value),
    },
    {
      key: "data-top-titles",
      label: "Top Titles",
      description: "Show top titles chart data",
      value: analyzeDataVisibility.topTitles,
      onValueChange: (value) => setAnalyzeDataVisibility("topTitles", value),
    },
  ];

  const displayToggles: ToggleItem[] = [
    {
      key: "display-on-loan",
      label: "On-Loan %",
      description: "Show on-loan percentage display mode",
      value: analyzeDisplayVisibility.onLoanPercent,
      onValueChange: (value) =>
        setAnalyzeDisplayVisibility("onLoanPercent", value),
    },
    {
      key: "display-relative-use",
      label: "Relative Use",
      description: "Show relative use display mode",
      value: analyzeDisplayVisibility.relativeUse,
      onValueChange: (value) =>
        setAnalyzeDisplayVisibility("relativeUse", value),
    },
    {
      key: "display-items",
      label: "Items",
      description: "Show item count display mode",
      value: analyzeDisplayVisibility.items,
      onValueChange: (value) => setAnalyzeDisplayVisibility("items", value),
    },
    {
      key: "display-checkouts",
      label: "Checkouts",
      description: "Show checkout display modes",
      value: analyzeDisplayVisibility.checkouts,
      onValueChange: (value) => setAnalyzeDisplayVisibility("checkouts", value),
    },
    {
      key: "display-price",
      label: "Price",
      description: "Show price display modes",
      value: analyzeDisplayVisibility.price,
      onValueChange: (value) => setAnalyzeDisplayVisibility("price", value),
    },
    {
      key: "display-price-per-checkout",
      label: "Price/C.O.",
      description: "Show price per checkout display mode",
      value: analyzeDisplayVisibility.pricePerCheckout,
      onValueChange: (value) =>
        setAnalyzeDisplayVisibility("pricePerCheckout", value),
    },
  ];

  const chartToggles: ToggleItem[] = [
    {
      key: "chart-pie",
      label: "Pie",
      description: "Show pie chart option",
      value: analyzeChartVisibility.pie,
      onValueChange: (value) => setAnalyzeChartVisibility("pie", value),
    },
    {
      key: "chart-bar",
      label: "Bar",
      description: "Show bar chart option",
      value: analyzeChartVisibility.bar,
      onValueChange: (value) => setAnalyzeChartVisibility("bar", value),
    },
    {
      key: "chart-stacked",
      label: "Stack",
      description: "Show stacked chart option",
      value: analyzeChartVisibility.stacked,
      onValueChange: (value) => setAnalyzeChartVisibility("stacked", value),
    },
    {
      key: "chart-timeline",
      label: "Timeline",
      description: "Show timeline chart option",
      value: analyzeChartVisibility.timeline,
      onValueChange: (value) => setAnalyzeChartVisibility("timeline", value),
    },
    {
      key: "chart-history",
      label: "History",
      description: "Show history chart option",
      value: analyzeChartVisibility.history,
      onValueChange: (value) => setAnalyzeChartVisibility("history", value),
    },
    {
      key: "chart-table",
      label: "Table",
      description: "Show table option",
      value: analyzeChartVisibility.table,
      onValueChange: (value) => setAnalyzeChartVisibility("table", value),
    },
    {
      key: "chart-plot",
      label: "Plot",
      description: "Show scatter plot option",
      value: analyzeChartVisibility.plot,
      onValueChange: (value) => setAnalyzeChartVisibility("plot", value),
    },
  ];

  const renderToggleCard = (title: string, toggles: ToggleItem[]) => (
    <View style={themedStyles.groupBlock}>
      <Text style={themedStyles.groupTitle}>{title}</Text>
      <View style={themedStyles.gridCard}>
        {toggles.map((toggle, index) => (
          <React.Fragment key={toggle.key}>
            <View
              style={[
                themedStyles.toggleRow,
                columns === 3
                  ? themedStyles.toggleRowThird
                  : columns === 2
                    ? themedStyles.toggleRowHalf
                    : themedStyles.toggleRowFull,
              ]}
            >
              <View style={themedStyles.toggleText}>
                <Text style={themedStyles.optionLabel}>{toggle.label}</Text>
                {isWideModal && (
                  <Text style={themedStyles.optionDescription}>
                    {toggle.description}
                  </Text>
                )}
              </View>
              <Switch
                value={toggle.value}
                onValueChange={toggle.onValueChange}
                trackColor={{ false: colours.border, true: colours.primary }}
                thumbColor={colours.panelBackground}
              />
            </View>
            {index < toggles.length - 1 && columns === 1 && (
              <View style={themedStyles.rowDivider} />
            )}
          </React.Fragment>
        ))}
      </View>
    </View>
  );

  const renderExpandableToggleCard = (
    section: ExpandableSectionKey,
    title: string,
    toggles: ToggleItem[],
  ) => {
    const expanded = expandedSections[section];
    return (
      <View style={themedStyles.groupBlock}>
        <TouchableOpacity
          style={themedStyles.groupHeaderButton}
          onPress={() => toggleSection(section)}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={`${title} settings ${expanded ? "collapse" : "expand"}`}
        >
          <Text style={themedStyles.groupTitle}>{title}</Text>
          <Ionicons
            name={expanded ? "chevron-up" : "chevron-down"}
            size={16}
            color={colours.idleText}
          />
        </TouchableOpacity>

        {expanded && (
          <View style={themedStyles.gridCard}>
            {toggles.map((toggle, index) => (
              <React.Fragment key={toggle.key}>
                <View
                  style={[
                    themedStyles.toggleRow,
                    columns === 3
                      ? themedStyles.toggleRowThird
                      : columns === 2
                        ? themedStyles.toggleRowHalf
                        : themedStyles.toggleRowFull,
                  ]}
                >
                  <View style={themedStyles.toggleText}>
                    <Text style={themedStyles.optionLabel}>{toggle.label}</Text>
                    {isWideModal && (
                      <Text style={themedStyles.optionDescription}>
                        {toggle.description}
                      </Text>
                    )}
                  </View>
                  <Switch
                    value={toggle.value}
                    onValueChange={toggle.onValueChange}
                    trackColor={{
                      false: colours.border,
                      true: colours.primary,
                    }}
                    thumbColor={colours.panelBackground}
                  />
                </View>
                {index < toggles.length - 1 && columns === 1 && (
                  <View style={themedStyles.rowDivider} />
                )}
              </React.Fragment>
            ))}
          </View>
        )}
      </View>
    );
  };

  return (
    <>
      {showFloatingButton && (
        <TouchableOpacity
          style={themedStyles.floatingButton}
          onPress={() => setModalVisible(true)}
          accessibilityLabel="View analysis settings"
        >
          <Ionicons name="settings-outline" size={24} color={colours.icon} />
        </TouchableOpacity>
      )}

      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <SafeAreaView style={themedStyles.centeredView}>
          <View style={themedStyles.modalView}>
            <View style={themedStyles.modalHeader}>
              <Text style={themedStyles.modalTitle}>Analysis Settings</Text>
              <TouchableOpacity
                onPress={() => setModalVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={24} color={colours.text} />
              </TouchableOpacity>
            </View>

            <Text style={themedStyles.modalSubtitle}>
              Manage Analyze filter, data, display, and chart options.
            </Text>

            <ScrollView
              style={themedStyles.settingsScroll}
              contentContainerStyle={themedStyles.settingsScrollContent}
              showsVerticalScrollIndicator={false}
            >
              {renderToggleCard("Filters", filterToggles)}
              {renderExpandableToggleCard("data", "Data", dataToggles)}
              {renderExpandableToggleCard("display", "Display", displayToggles)}
              {renderExpandableToggleCard("chart", "Chart", chartToggles)}
            </ScrollView>

            <Text style={themedStyles.footerHint}>
              All options are enabled by default.
            </Text>
          </View>
        </SafeAreaView>
      </Modal>
    </>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    floatingButton: {
      position: "absolute",
      top: 20,
      right: 20,
      width: 50,
      height: 50,
      borderRadius: 25,
      backgroundColor: colours.panelBackground,
      alignItems: "center",
      justifyContent: "center",
      ...(Platform.OS !== "web"
        ? {
            elevation: 5,
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.25,
            shadowRadius: 3.84,
          }
        : null),
      zIndex: 1000,
      borderWidth: 1.5,
      borderColor: colours.border || "#d1d1d1",
    },
    centeredView: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.5)",
      justifyContent: "center",
    },
    modalView: {
      marginHorizontal: 20,
      backgroundColor: colours.panelBackground,
      borderRadius: 14,
      padding: 12,
      maxHeight: "92%",
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: {
              width: 0,
              height: 2,
            },
            shadowOpacity: 0.25,
            shadowRadius: 4,
            elevation: 5,
          }
        : null),
      borderWidth: 1,
      borderColor: colours.border,
    },
    modalHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 6,
      paddingBottom: 8,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: "700",
      color: colours.text,
    },
    modalSubtitle: {
      marginBottom: 8,
      fontSize: 12,
      color: colours.textSecondary,
      lineHeight: 16,
    },
    settingsScroll: {
      maxHeight: "82%",
    },
    settingsScrollContent: {
      paddingBottom: 4,
    },
    groupBlock: {
      marginBottom: 8,
    },
    groupTitle: {
      fontSize: 12,
      fontWeight: "700",
      color: colours.idleText,
      textTransform: "uppercase",
      letterSpacing: 0.2,
    },
    groupHeaderButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 4,
      paddingVertical: 2,
    },
    gridCard: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 14,
      backgroundColor: colours.panelBackground,
      padding: 8,
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
    },
    toggleRow: {
      flexDirection: "row",
      alignItems: "center",
      minHeight: 42,
      paddingVertical: 8,
      paddingHorizontal: 8,
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 10,
      marginBottom: 6,
    },
    toggleRowFull: {
      width: "100%",
    },
    toggleRowHalf: {
      width: "49%",
    },
    toggleRowThird: {
      width: "32%",
    },
    toggleText: {
      flex: 1,
      marginRight: 8,
    },
    optionLabel: {
      fontSize: 13,
      fontWeight: "600",
      color: colours.text,
    },
    optionDescription: {
      marginTop: 2,
      fontSize: 11,
      color: colours.textSecondary,
      lineHeight: 14,
    },
    rowDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colours.border,
      marginHorizontal: 8,
      marginBottom: 6,
    },
    footerHint: {
      marginTop: 6,
      fontSize: 11,
      color: colours.idleText,
    },
  });

export default AnalyzeSettings;
