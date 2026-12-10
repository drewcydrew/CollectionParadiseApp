import React, { useCallback } from "react";
import { StyleSheet, Text, View, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../../context/ThemeContext";
import { lightColours } from "../../../styles/colours";

type SortOption =
  | "none"
  | "checkouts"
  | "activity"
  | "created"
  | "call_no"
  | "author"
  | "title"
  | "collection"
  | "barcode"
  | "notes";
type SortDirection = "asc" | "desc";

interface SortOptionsProps {
  sortBy: SortOption;
  sortDirection: SortDirection;
  onSortByChange: (sortBy: SortOption) => void;
  onSortDirectionChange: (direction: SortDirection) => void;
}

const SortOptions: React.FC<SortOptionsProps> = ({
  sortBy,
  sortDirection,
  onSortByChange,
  onSortDirectionChange,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const sortOptions = [
    { value: "author", label: "Author" },
    { value: "title", label: "Title" },
    { value: "call_no", label: "Call Number" },
    { value: "collection", label: "Collection" },
    { value: "barcode", label: "Barcode" },
    { value: "notes", label: "Notes" },
    { value: "checkouts", label: "Checkouts" },
    { value: "activity", label: "Last Activity" },
    { value: "created", label: "Creation Date" },
  ];

  const isStringSort = (value: SortOption) =>
    value === "call_no" ||
    value === "author" ||
    value === "title" ||
    value === "collection" ||
    value === "barcode" ||
    value === "notes";

  const getDirectionLabel = () => {
    if (isStringSort(sortBy)) {
      return sortDirection === "asc" ? "A→Z" : "Z→A";
    }
    return sortDirection === "asc" ? "Ascending" : "Descending";
  };

  const getDirectionIcon = () => {
    if (isStringSort(sortBy)) {
      return "arrow-down";
    }
    return sortDirection === "asc" ? "arrow-up" : "arrow-down";
  };

  const toggleSortDirection = useCallback(() => {
    onSortDirectionChange(sortDirection === "asc" ? "desc" : "asc");
  }, [sortDirection, onSortDirectionChange]);

  const handleSortPress = useCallback(
    (optionValue: string) => {
      if (sortBy === optionValue) {
        onSortByChange("none");
      } else {
        onSortByChange(optionValue as SortOption);
        if (isStringSort(optionValue as SortOption)) {
          onSortDirectionChange("asc");
        } else {
          onSortDirectionChange("desc");
        }
      }
    },
    [sortBy, onSortByChange, onSortDirectionChange],
  );

  return (
    <>
      <View style={themedStyles.sectionHeader}>
        <Text style={themedStyles.filterLabel}>Sort Options</Text>
        {sortBy !== "none" && (
          <TouchableOpacity
            style={themedStyles.directionButton}
            onPress={toggleSortDirection}
          >
            <Ionicons
              name={getDirectionIcon()}
              size={16}
              color={colours.text}
              style={{ marginRight: 4 }}
            />
            <Text style={themedStyles.directionText}>
              {getDirectionLabel()}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={themedStyles.sortContainer}>
        {sortOptions.map((option) => (
          <TouchableOpacity
            key={option.value}
            style={[
              themedStyles.sortButton,
              sortBy === option.value && themedStyles.sortButtonActive,
            ]}
            onPress={() => handleSortPress(option.value)}
          >
            <Text
              style={[
                themedStyles.sortText,
                sortBy === option.value && themedStyles.sortTextActive,
              ]}
            >
              {option.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    sectionHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: 14,
      marginBottom: 8,
    },
    filterLabel: {
      fontSize: 15,
      fontWeight: "600",
      color: colours.text,
    },
    directionButton: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colours.background,
      paddingVertical: 4,
      paddingHorizontal: 8,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colours.border,
    },
    directionText: {
      color: colours.text,
      fontSize: 12,
      fontWeight: "500",
    },
    sortContainer: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 8,
      marginBottom: 16,
    },
    sortButton: {
      backgroundColor: colours.background,
      borderColor: colours.border,
      borderWidth: 1,
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 16,
      marginRight: 4,
      marginBottom: 4,
    },
    sortButtonActive: {
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
    },
    sortText: {
      color: colours.text,
      fontSize: 13,
    },
    sortTextActive: {
      color: colours.text,
      fontSize: 13,
      fontWeight: "500",
    },
  });

export default SortOptions;
