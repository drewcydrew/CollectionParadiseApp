import React, { useState } from "react";
import {
  ActivityIndicator,
  Image,
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { CropIndexEntry } from "../context/garden/GardenTypes";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import Badge from "../components/Badge";
import {
  mixColour,
  useControlInteraction,
} from "../components/ui/controlTokens";
import CropTypePill from "./CropTypePill";
import type { CropItemsProps } from "./CropGallery";
import { formatCropDate, getCreatorName, getDisplayDate } from "./cropDisplay";
import type { GardenSortKey, SortDirection } from "./cropDisplay";

const isWeb = Platform.OS === "web";

/** From this width the list becomes a table with aligned columns. */
const TABLE_MIN_WIDTH = 720;
/** From this width the table shows both the created and edited dates. */
const TABLE_BOTH_DATES_WIDTH = 900;

const COLUMN_WIDTHS = {
  select: 32,
  thumb: 44,
  type: 130,
  items: 64,
  date: 112,
  creator: 140,
  refresh: 44,
};

type Layout = {
  table: boolean;
  showCreatedColumn: boolean;
  showEditedColumn: boolean;
  showCreatorColumn: boolean;
};

type CropRowListProps = CropItemsProps & {
  sortDirection: SortDirection;
  /** Sort by a column (table header); called with the column's sort key. */
  onSortPress?: (key: GardenSortKey) => void;
};

/** Crops as rows: a sortable table on wide screens, two-line rows on narrow ones. */
const CropRowList: React.FC<CropRowListProps> = ({
  sortDirection,
  onSortPress,
  ...itemProps
}) => {
  const { colours, displayCreatedBy } = useTheme();
  const themedStyles = styles(colours);
  const [width, setWidth] = useState(0);

  const handleLayout = (event: LayoutChangeEvent) => {
    setWidth(Math.floor(event.nativeEvent.layout.width));
  };

  const table = width >= TABLE_MIN_WIDTH;
  const bothDates = width >= TABLE_BOTH_DATES_WIDTH;
  const layout: Layout = {
    table,
    showCreatedColumn: bothDates || itemProps.sortKey === "created",
    showEditedColumn: bothDates || itemProps.sortKey !== "created",
    showCreatorColumn: displayCreatedBy,
  };

  return (
    <View onLayout={handleLayout}>
      {width > 0 && (
        <>
          {table && (
            <TableHeader
              layout={layout}
              showType={itemProps.showType}
              isSelectionMode={itemProps.isSelectionMode}
              sortKey={itemProps.sortKey}
              sortDirection={sortDirection}
              onSortPress={onSortPress}
            />
          )}
          <View style={!table && themedStyles.cardList}>
            {itemProps.crops.map((entry) => (
              <CropRow
                key={entry.id}
                entry={entry}
                layout={layout}
                {...itemProps}
              />
            ))}
          </View>
        </>
      )}
    </View>
  );
};

const TableHeader: React.FC<{
  layout: Layout;
  showType: boolean;
  isSelectionMode: boolean;
  sortKey: GardenSortKey;
  sortDirection: SortDirection;
  onSortPress?: (key: GardenSortKey) => void;
}> = ({
  layout,
  showType,
  isSelectionMode,
  sortKey,
  sortDirection,
  onSortPress,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const renderColumn = (
    key: GardenSortKey,
    label: string,
    style: object,
    align: "left" | "right" = "left",
  ) => {
    const active = sortKey === key;
    return (
      <Pressable
        key={key}
        style={[
          themedStyles.headerCell,
          align === "right" && themedStyles.headerCellRight,
          style,
        ]}
        onPress={() => onSortPress?.(key)}
        disabled={!onSortPress}
        accessibilityRole="button"
        accessibilityLabel={`Sort by ${label}`}
        accessibilityState={{ selected: active }}
      >
        <Text
          style={[
            themedStyles.headerText,
            active && themedStyles.headerTextActive,
          ]}
          numberOfLines={1}
        >
          {label}
        </Text>
        {active && (
          <Ionicons
            name={sortDirection === "asc" ? "arrow-up" : "arrow-down"}
            size={12}
            color={colours.text}
          />
        )}
      </Pressable>
    );
  };

  return (
    <View style={themedStyles.headerRow}>
      {isSelectionMode && <View style={{ width: COLUMN_WIDTHS.select }} />}
      <View style={{ width: COLUMN_WIDTHS.thumb }} />
      {renderColumn("name", "Name", themedStyles.flexCell)}
      {showType && renderColumn("type", "Type", { width: COLUMN_WIDTHS.type })}
      {renderColumn("items", "Items", { width: COLUMN_WIDTHS.items }, "right")}
      {layout.showCreatedColumn &&
        renderColumn("created", "Created", { width: COLUMN_WIDTHS.date })}
      {layout.showEditedColumn &&
        renderColumn("edited", "Last edited", { width: COLUMN_WIDTHS.date })}
      {layout.showCreatorColumn &&
        renderColumn("creator", "Creator", { width: COLUMN_WIDTHS.creator })}
      {/* Matches the row's refresh cell, less this row's gap and padding. */}
      <View style={{ width: COLUMN_WIDTHS.refresh + 8 - 12 - 8 }} />
    </View>
  );
};

const CropRow: React.FC<
  Omit<CropItemsProps, "crops"> & { entry: CropIndexEntry; layout: Layout }
> = ({
  entry,
  layout,
  sortKey,
  showType,
  failedImageIds,
  onImageError,
  onItemPress,
  onLongPress,
  isSelectionMode,
  selectedCropIds,
  isCropRefreshing,
  onRefreshPress,
}) => {
  const { colours, displayCreatedBy } = useTheme();
  const themedStyles = styles(colours);
  const { handlers, getInteractionStyle } = useControlInteraction();

  const isSelected = selectedCropIds.has(entry.id);
  const isUnsynced = entry.isDirty === true;
  const isRefreshing = isCropRefreshing?.(entry.id) ?? false;
  const showRefresh =
    !isSelectionMode && !!entry.cultivation && !!onRefreshPress;
  const imageUri = entry.localImageUri ?? entry.remoteImageUrl;
  const notePreview = entry.notes?.trim();
  const creatorName = getCreatorName(entry);
  const itemsText = `${entry.bookCount} item${
    entry.bookCount === 1 ? "" : "s"
  }`;
  const displayDate = getDisplayDate(entry, sortKey);

  const thumbnail = (
    <View style={themedStyles.thumbnailContainer}>
      {imageUri && !failedImageIds.has(entry.id) ? (
        <Image
          source={{ uri: imageUri }}
          style={themedStyles.thumbnail}
          onError={() => onImageError(entry.id)}
        />
      ) : (
        <View
          style={[themedStyles.thumbnail, themedStyles.thumbnailPlaceholder]}
        >
          <Image
            source={require("../../assets/logonew.png")}
            style={themedStyles.thumbnailPlaceholderImage}
            resizeMode="contain"
          />
        </View>
      )}
    </View>
  );

  const titleLine = (
    <View style={themedStyles.titleLine}>
      <Text style={themedStyles.title} numberOfLines={1} ellipsizeMode="tail">
        {entry.name}
        {notePreview && !layout.table ? (
          <Text style={themedStyles.note}>
            {" - "}
            {notePreview}
          </Text>
        ) : null}
      </Text>
      {isUnsynced && (
        <Badge
          label="Unsynced"
          uppercase
          size="xs"
          variant="solid"
          colour={colours.text}
        />
      )}
      {entry.notifiedTarget ? (
        <Badge
          label={entry.notifiedTarget}
          size="xs"
          variant="solid"
          tone="secondary"
          style={themedStyles.notifyBadge}
        />
      ) : null}
    </View>
  );

  const selectionIcon = isSelectionMode && (
    <View style={themedStyles.selectionIndicator}>
      <Ionicons
        name={isSelected ? "checkmark-circle" : "ellipse-outline"}
        size={22}
        color={colours.text}
      />
    </View>
  );

  const refreshCell = (
    <View style={themedStyles.refreshCell}>
      {showRefresh && (
        <TouchableOpacity
          style={themedStyles.refreshButton}
          onPress={() => onRefreshPress?.(entry)}
          disabled={isRefreshing}
          accessibilityRole="button"
          accessibilityLabel={`Refresh ${entry.name}`}
          hitSlop={8}
        >
          {isRefreshing ? (
            <ActivityIndicator size="small" color={colours.text} />
          ) : (
            <Ionicons name="refresh" size={20} color={colours.text} />
          )}
        </TouchableOpacity>
      )}
    </View>
  );

  const rowContent = layout.table ? (
    <>
      {selectionIcon}
      {thumbnail}
      <View style={themedStyles.flexCell}>
        {titleLine}
        {notePreview ? (
          <Text style={themedStyles.note} numberOfLines={1}>
            {notePreview}
          </Text>
        ) : null}
      </View>
      {showType && (
        <View style={[themedStyles.cell, { width: COLUMN_WIDTHS.type }]}>
          <CropTypePill type={entry.type} />
        </View>
      )}
      <Text
        style={[
          themedStyles.cellText,
          themedStyles.cellTextRight,
          { width: COLUMN_WIDTHS.items },
        ]}
      >
        {entry.bookCount}
      </Text>
      {layout.showCreatedColumn && (
        <Text style={[themedStyles.cellText, { width: COLUMN_WIDTHS.date }]}>
          {formatCropDate(entry.dateCreated)}
        </Text>
      )}
      {layout.showEditedColumn && (
        <Text style={[themedStyles.cellText, { width: COLUMN_WIDTHS.date }]}>
          {isRefreshing ? "Refreshing…" : formatCropDate(entry.lastEdited)}
        </Text>
      )}
      {layout.showCreatorColumn && (
        <Text
          style={[themedStyles.cellText, { width: COLUMN_WIDTHS.creator }]}
          numberOfLines={1}
        >
          {creatorName ?? "—"}
        </Text>
      )}
    </>
  ) : (
    <>
      {selectionIcon}
      {thumbnail}
      <View style={themedStyles.flexCell}>
        {titleLine}
        <View style={themedStyles.detailsLine}>
          {showType && <CropTypePill type={entry.type} size="xs" />}
          <Text style={themedStyles.details} numberOfLines={1}>
            {itemsText} •{" "}
            {isRefreshing
              ? "Refreshing…"
              : `${displayDate.label} ${formatCropDate(displayDate.value)}`}
            {displayCreatedBy && creatorName ? ` • by ${creatorName}` : ""}
          </Text>
        </View>
      </View>
    </>
  );

  return (
    <View
      style={[
        layout.table ? themedStyles.tableRow : themedStyles.cardRow,
        isSelected && themedStyles.rowSelected,
      ]}
    >
      {/* The refresh button is a sibling, not a child: buttons can't be nested on web. */}
      <Pressable
        {...handlers}
        style={({ pressed }) => [
          themedStyles.rowPressable,
          getInteractionStyle({
            pressed,
            disabled: false,
            tintColour: colours.text,
            focusColour: colours.primary,
          }),
        ]}
        onPress={() => onItemPress(entry)}
        onLongPress={() => onLongPress?.(entry)}
        delayLongPress={500}
        accessibilityRole="button"
        accessibilityLabel={[
          entry.name,
          isWeb && isSelected ? "Selected" : null,
          itemsText,
          isUnsynced ? "Unsynced" : null,
        ]
          .filter(Boolean)
          .join(", ")}
        accessibilityState={{ selected: isSelected }}
      >
        {rowContent}
      </Pressable>
      {refreshCell}
    </View>
  );
};

const webTextSize = (baseSize: number) => (isWeb ? baseSize + 1.5 : baseSize);

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    cardList: {
      gap: 8,
    },
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 8,
      paddingBottom: 6,
      borderBottomWidth: 1,
      borderBottomColor: mixColour(colours.border, 60, colours.border),
    },
    headerCell: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingVertical: 4,
    },
    headerCellRight: {
      justifyContent: "flex-end",
    },
    headerText: {
      fontSize: webTextSize(12),
      fontWeight: "600",
      color: colours.textSecondary,
      textTransform: "uppercase",
      letterSpacing: 0.4,
    },
    headerTextActive: {
      color: colours.text,
    },
    tableRow: {
      flexDirection: "row",
      alignItems: "center",
      borderBottomWidth: 1,
      borderBottomColor: mixColour(colours.border, 30, colours.border),
    },
    cardRow: {
      flexDirection: "row",
      alignItems: "center",
      borderWidth: 1,
      borderColor: mixColour(colours.border, 60, colours.border),
      borderRadius: 8,
      backgroundColor: colours.panelBackground,
      overflow: "hidden",
    },
    rowSelected: {
      backgroundColor: mixColour(colours.primary, 14),
      borderColor: colours.primary,
    },
    rowPressable: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingVertical: 8,
      paddingLeft: 8,
      minHeight: 60,
    },
    flexCell: {
      flex: 1,
      minWidth: 0,
    },
    cell: {
      justifyContent: "center",
    },
    cellText: {
      fontSize: webTextSize(13),
      color: colours.text,
    },
    cellTextRight: {
      textAlign: "right",
    },
    thumbnailContainer: {
      width: COLUMN_WIDTHS.thumb,
    },
    thumbnail: {
      width: COLUMN_WIDTHS.thumb,
      height: COLUMN_WIDTHS.thumb,
      borderRadius: 4,
      backgroundColor: colours.background,
    },
    thumbnailPlaceholder: {
      justifyContent: "center",
      alignItems: "center",
      overflow: "hidden",
    },
    thumbnailPlaceholderImage: {
      width: 32,
      height: 32,
    },
    titleLine: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    title: {
      flexShrink: 1,
      fontSize: webTextSize(15),
      fontWeight: "600",
      color: colours.text,
    },
    note: {
      fontSize: webTextSize(13),
      fontWeight: "400",
      color: colours.textSecondary,
    },
    notifyBadge: {
      maxWidth: 140,
    },
    detailsLine: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      marginTop: 4,
    },
    details: {
      flexShrink: 1,
      fontSize: webTextSize(13),
      color: colours.text,
    },
    selectionIndicator: {
      width: COLUMN_WIDTHS.select,
      alignItems: "center",
    },
    refreshCell: {
      width: COLUMN_WIDTHS.refresh + 8,
      alignItems: "center",
      justifyContent: "center",
    },
    refreshButton: {
      minWidth: 44,
      minHeight: 44,
      alignItems: "center",
      justifyContent: "center",
    },
  });

export default CropRowList;
