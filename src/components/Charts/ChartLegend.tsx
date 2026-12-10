import React from "react";
import { Ionicons } from "@expo/vector-icons";
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Platform,
  ScrollView,
} from "react-native";
import { lightColours } from "../../styles/colours";

interface ChartLegendItem {
  category: string;
  color: string;
  count: number;
}

interface ChartLegendProps {
  items: ChartLegendItem[];
  visibleCategories: Set<string>;
  onToggleCategory: (category: string) => void;
  legendCollapsed: boolean;
  onToggleLegend: () => void;
  allSelected: boolean;
  onToggleAllCategories: () => void;
  colours: typeof lightColours;
}

const ChartLegend: React.FC<ChartLegendProps> = ({
  items,
  visibleCategories,
  onToggleCategory,
  legendCollapsed,
  onToggleLegend,
  allSelected,
  onToggleAllCategories,
  colours,
}) => {
  const themedStyles = styles(colours);

  return (
    <View style={themedStyles.legendPanel}>
      <View style={themedStyles.legendHeaderContainer}>
        <TouchableOpacity
          style={themedStyles.legendToggleButton}
          onPress={onToggleLegend}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityLabel={legendCollapsed ? "Show legend" : "Hide legend"}
        >
          <Ionicons
            name={legendCollapsed ? "chevron-forward" : "chevron-back"}
            size={18}
            color={colours.text}
          />
          <Text style={themedStyles.legendHeaderText}>Legend</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={themedStyles.selectAllButton}
          onPress={onToggleAllCategories}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityLabel={allSelected ? "Deselect all" : "Select all"}
        >
          <Text style={themedStyles.selectAllText}>
            {allSelected ? "Deselect All" : "Select All"}
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={themedStyles.legendScrollView}
        contentContainerStyle={themedStyles.legendScrollContent}
        showsVerticalScrollIndicator
      >
        {items.map((item, idx) => {
          if (item.count === 0) return null;

          const checked = visibleCategories.has(item.category);

          return (
            <TouchableOpacity
              key={`legend-${idx}`}
              style={[
                themedStyles.legendItem,
                !checked && themedStyles.legendItemInactive,
              ]}
              onPress={() => onToggleCategory(item.category)}
            >
              <View style={themedStyles.legendRow}>
                <View style={themedStyles.checkboxContainer}>
                  <View style={themedStyles.checkbox}>
                    {checked && <View style={themedStyles.checkboxInner} />}
                  </View>
                  <View
                    style={[
                      themedStyles.legendColor,
                      { backgroundColor: item.color },
                    ]}
                  />
                </View>
                <Text
                  style={[
                    themedStyles.legendText,
                    !checked && themedStyles.legendTextInactive,
                  ]}
                >
                  {item.category}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    legendPanel: {
      position: "absolute",
      top: 0,
      bottom: 0,
      left: 0,
      width: 200,
      maxWidth: "70%",
      backgroundColor: colours.panelBackground,
      borderTopRightRadius: 12,
      borderBottomRightRadius: 12,
      borderWidth: 0,
      borderColor: "transparent",
      paddingHorizontal: 12,
      paddingTop: 8,
      paddingBottom: 12,
      ...(Platform.OS === "web"
        ? {
            boxShadow: "0 2px 8px rgba(0, 0, 0, 0.16)",
          }
        : {
            shadowColor: "#000",
            shadowOffset: { width: 2, height: 0 },
            shadowOpacity: 0.12,
            shadowRadius: 8,
          }),
      elevation: 6,
      zIndex: 20,
      overflow: "visible",
    },
    legendHeaderContainer: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      width: "100%",
      paddingBottom: 8,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      marginBottom: 8,
      gap: 8,
    },
    legendToggleButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      minHeight: 32,
      paddingHorizontal: 8,
      paddingVertical: 6,
      borderRadius: 8,
      flexShrink: 1,
    },
    legendHeaderText: {
      fontSize: 15,
      fontWeight: "600",
      color: colours.text,
      marginLeft: 6,
    },
    selectAllButton: {
      minHeight: 32,
      minWidth: 92,
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
    },
    selectAllText: {
      color: colours.text,
      fontSize: 11,
      fontWeight: "600",
    },
    legendScrollView: {
      flex: 1,
      width: "100%",
    },
    legendScrollContent: {
      paddingBottom: 6,
      gap: 8,
    },
    legendItem: {
      width: "100%",
      paddingVertical: 8,
      paddingHorizontal: 8,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
    },
    legendItemInactive: {
      opacity: 0.6,
    },
    legendRow: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "nowrap",
    },
    checkboxContainer: {
      flexDirection: "row",
      alignItems: "center",
      marginRight: 8,
      flexShrink: 0,
    },
    checkbox: {
      width: 16,
      height: 16,
      borderWidth: 1,
      borderColor: colours.border,
      marginRight: 8,
      justifyContent: "center",
      alignItems: "center",
      borderRadius: 4,
      backgroundColor: colours.panelBackground,
    },
    checkboxInner: {
      width: 9,
      height: 9,
      backgroundColor: colours.text,
      borderRadius: 2,
    },
    legendColor: {
      width: 16,
      height: 16,
      borderRadius: 4,
    },
    legendText: {
      fontSize: 13,
      color: colours.text,
      flex: 1,
      flexWrap: "wrap",
    },
    legendTextInactive: {
      color: colours.idleText,
    },
  });

export default ChartLegend;
