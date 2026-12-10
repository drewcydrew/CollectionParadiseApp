import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Book } from "../types/types";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import Badge from "../components/Badge";
import {
  cleanTitle,
  formatAuthorName,
  formatTableDate,
  getStatusInfo,
} from "./cultivateUtils";

interface ResultsListProps {
  items: Book[];
  onItemPress: (item: Book) => void;
}

const RESULTS_TABLE_COLUMNS = [
  { key: "title", label: "Title", flex: 2.8 },
  { key: "author", label: "Author", flex: 2.0 },
  { key: "status", label: "Status", flex: 1.2 },
  { key: "activity", label: "Last Activity", flex: 1.2 },
  { key: "barcode", label: "Barcode", flex: 1.3 },
] as const;

const getStatusBadgeColour = (
  variant: string,
  themedStyles: Record<string, any>,
): string => {
  switch (variant) {
    case "assumedLost":
      return themedStyles.assumedLostBadge.backgroundColor;
    case "missing":
      return themedStyles.missingBadge.backgroundColor;
    case "claimed":
      return themedStyles.claimedBadge.backgroundColor;
    case "intransit":
      return themedStyles.intransitBadge.backgroundColor;
    case "hold":
      return themedStyles.holdsBadge.backgroundColor;
    case "availableSoon":
      return themedStyles.availableSoonBadge.backgroundColor;
    case "loan":
      return themedStyles.loanBadge.backgroundColor;
    default:
      return themedStyles.availableBadge.backgroundColor;
  }
};

type SortDirection = "asc" | "desc";
type SortKey = "title" | "author" | "status" | "activity" | "barcode";

const ResultsListHeader = ({
  themedStyles,
  sortKey,
  sortDirection,
  onSortChange,
}: {
  themedStyles: any;
  sortKey: SortKey;
  sortDirection: SortDirection;
  onSortChange: (columnKey: SortKey) => void;
}) => (
  <View style={themedStyles.headerRow}>
    {RESULTS_TABLE_COLUMNS.map((column) => {
      const isActive = sortKey === column.key;
      return (
        <TouchableOpacity
          key={column.key}
          style={[themedStyles.headerCell, { flex: column.flex }]}
          onPress={() => onSortChange(column.key as SortKey)}
          activeOpacity={0.7}
        >
          <View style={themedStyles.headerLabelContainer}>
            <Text style={themedStyles.headerText} numberOfLines={1}>
              {column.label}
            </Text>
            {isActive && (
              <Ionicons
                name={sortDirection === "asc" ? "arrow-up" : "arrow-down"}
                size={12}
                color={themedStyles.headerText.color}
                style={themedStyles.headerSortIcon}
              />
            )}
          </View>
        </TouchableOpacity>
      );
    })}
  </View>
);

const ResultsListItem = ({
  item,
  onPress,
  themedStyles,
}: {
  item: Book;
  onPress: () => void;
  themedStyles: any;
}) => {
  const statusInfo = getStatusInfo(item);
  const badgeColour = getStatusBadgeColour(statusInfo.variant, themedStyles);

  const title = cleanTitle(item.Title || item.humeLibraryData?.catalog_title);
  const author = formatAuthorName(
    item.Author || item.humeLibraryData?.catalog_author || undefined,
  );
  const activity = formatTableDate(
    item.humeLibraryData?.item_last_activity_date,
  );
  const barcode = item.humeLibraryData?.item_barcode || "—";

  return (
    <TouchableOpacity onPress={onPress} style={themedStyles.row}>
      {[
        { key: "title", value: title, flex: 2.8 },
        { key: "author", value: author, flex: 2.0 },
        {
          key: "status",
          value: (
            <Badge
              label={statusInfo.label}
              colour={badgeColour}
              variant="subtle"
              size="sm"
            />
          ),
          flex: 1.2,
        },
        { key: "activity", value: activity, flex: 1.2 },
        { key: "barcode", value: barcode, flex: 1.3 },
      ].map((column) => (
        <View
          key={column.key}
          style={[themedStyles.cell, { flex: column.flex }]}
        >
          {typeof column.value === "string" ? (
            <Text
              style={themedStyles.cellText}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {column.value}
            </Text>
          ) : (
            column.value
          )}
        </View>
      ))}
    </TouchableOpacity>
  );
};

export const ResultsList: React.FC<ResultsListProps> = ({
  items,
  onItemPress,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const [sortKey, setSortKey] = useState<SortKey>("activity");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");

  const handleSortChange = (columnKey: SortKey) => {
    if (sortKey === columnKey) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }

    setSortKey(columnKey);
    setSortDirection(columnKey === "activity" ? "desc" : "asc");
  };

  const sortedItems = useMemo(() => {
    return [...items].sort((a, b) => {
      const compareValues = (left: string, right: string) =>
        left.localeCompare(right, undefined, { sensitivity: "base" });

      const statusValue = (item: Book) => {
        const info = getStatusInfo(item);
        const rank: Record<string, number> = {
          assumedLost: 0,
          missing: 1,
          claimed: 2,
          intransit: 3,
          hold: 4,
          availableSoon: 5,
          loan: 6,
          available: 7,
        };

        return rank[info.variant] ?? 99;
      };

      let comparison = 0;

      switch (sortKey) {
        case "title": {
          const left = cleanTitle(a.Title || a.humeLibraryData?.catalog_title);
          const right = cleanTitle(b.Title || b.humeLibraryData?.catalog_title);
          comparison = compareValues(left, right);
          break;
        }
        case "author": {
          const left = formatAuthorName(
            a.Author || a.humeLibraryData?.catalog_author || undefined,
          );
          const right = formatAuthorName(
            b.Author || b.humeLibraryData?.catalog_author || undefined,
          );
          comparison = compareValues(left, right);
          break;
        }
        case "status": {
          comparison = statusValue(a) - statusValue(b);
          break;
        }
        case "activity": {
          const dateA = a.humeLibraryData?.item_last_activity_date || "";
          const dateB = b.humeLibraryData?.item_last_activity_date || "";

          if (!dateA && !dateB) comparison = 0;
          else if (!dateA) comparison = 1;
          else if (!dateB) comparison = -1;
          else
            comparison = new Date(dateA).getTime() - new Date(dateB).getTime();
          break;
        }
        case "barcode": {
          const left = a.humeLibraryData?.item_barcode || "";
          const right = b.humeLibraryData?.item_barcode || "";
          comparison = compareValues(left, right);
          break;
        }
        default:
          comparison = 0;
      }

      return sortDirection === "asc" ? comparison : -comparison;
    });
  }, [items, sortDirection, sortKey]);

  return (
    <FlatList
      data={sortedItems}
      keyExtractor={(item) =>
        item.humeLibraryData?.item_barcode ||
        item.Title ||
        Math.random().toString()
      }
      ListHeaderComponent={
        <ResultsListHeader
          themedStyles={themedStyles}
          sortKey={sortKey}
          sortDirection={sortDirection}
          onSortChange={handleSortChange}
        />
      }
      renderItem={({ item }) => (
        <ResultsListItem
          item={item}
          onPress={() => onItemPress(item)}
          themedStyles={themedStyles}
        />
      )}
      contentContainerStyle={themedStyles.listContainer}
      showsVerticalScrollIndicator={false}
    />
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    listContainer: {
      paddingBottom: 20,
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 1,
      borderRadius: 12,
      overflow: "hidden",
    },
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 12,
      paddingVertical: 8,
      backgroundColor: colours.background,
      borderBottomWidth: 1,
      borderColor: colours.border,
    },
    headerCell: {
      justifyContent: "center",
      paddingRight: 6,
    },
    headerText: {
      fontSize: 11,
      fontWeight: "700",
      color: colours.text,
      opacity: 0.75,
      textTransform: "uppercase",
      letterSpacing: 0.3,
    },
    headerLabelContainer: {
      flexDirection: "row",
      alignItems: "center",
    },
    headerSortIcon: {
      marginLeft: 4,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      minHeight: 44,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderBottomWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    cell: {
      justifyContent: "center",
      paddingRight: 8,
      minHeight: 30,
    },
    cellText: {
      fontSize: 12.5,
      color: colours.text,
    },
    availableBadge: {
      backgroundColor: colours.primary,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 10,
      alignSelf: "flex-start",
    },
    availableBadgeText: {
      color: colours.background,
      fontSize: 9,
      fontWeight: "700",
    },
    loanBadge: {
      backgroundColor: colours.idleText,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 10,
      alignSelf: "flex-start",
    },
    loanBadgeText: {
      color: colours.background,
      fontSize: 9,
      fontWeight: "700",
    },
    assumedLostBadge: {
      backgroundColor: colours.graphLostAssumed,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 10,
      alignSelf: "flex-start",
    },
    assumedLostBadgeText: {
      color: colours.background,
      fontSize: 9,
      fontWeight: "700",
    },
    holdsBadge: {
      backgroundColor: colours.tertiary,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 10,
      alignSelf: "flex-start",
    },
    holdsBadgeText: {
      color: colours.background,
      fontSize: 9,
      fontWeight: "700",
    },
    missingBadge: {
      backgroundColor: colours.warning,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 10,
      alignSelf: "flex-start",
    },
    missingBadgeText: {
      color: colours.background,
      fontSize: 9,
      fontWeight: "700",
    },
    intransitBadge: {
      backgroundColor: colours.secondary,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 10,
      alignSelf: "flex-start",
    },
    intransitBadgeText: {
      color: colours.background,
      fontSize: 9,
      fontWeight: "700",
    },
    claimedBadge: {
      backgroundColor: colours.warningBackground,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 10,
      alignSelf: "flex-start",
    },
    claimedBadgeText: {
      color: colours.background,
      fontSize: 9,
      fontWeight: "700",
    },
    availableSoonBadge: {
      backgroundColor: colours.idleText,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 10,
      alignSelf: "flex-start",
    },
    availableSoonBadgeText: {
      color: colours.background,
      fontSize: 9,
      fontWeight: "700",
    },
  });
