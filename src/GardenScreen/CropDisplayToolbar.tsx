import React, { useState } from "react";
import {
  LayoutChangeEvent,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { ComponentProps } from "react";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import type { GardenViewMode } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import Button, { IconButton } from "../components/Button";
import ButtonGroup from "../components/ButtonGroup";
import Chip from "../components/Chip";
import {
  CONTROL_RADIUS,
  CONTROL_SIZES,
  mixColour,
} from "../components/ui/controlTokens";
import { getCropTypeIcon } from "../utils/cropType";
import { GROUP_BY_OPTIONS, SORT_OPTIONS, getSortOption } from "./cropDisplay";
import type { GardenCropDisplay, GardenSortKey } from "./cropDisplay";

type IoniconName = ComponentProps<typeof Ionicons>["name"];

const isWeb = Platform.OS === "web";
/** Below this width, grouping, sorting and filters fold behind "Display options". */
const NARROW_WIDTH = 600;

type CropDisplayToolbarProps = {
  query: string;
  onQueryChange: (query: string) => void;
  viewMode: GardenViewMode;
  onViewModeChange: (mode: GardenViewMode) => void;
  display: GardenCropDisplay;
  onSortPress: (key: GardenSortKey) => void;
  onDisplayChange: (patch: Partial<GardenCropDisplay>) => void;
  /** Offer Creator grouping and sorting (only when creators are known and shown). */
  showCreatorOptions: boolean;
  typeCounts: { type: string; count: number }[];
  selectedTypes: Set<string>;
  onToggleType: (type: string) => void;
  unsyncedCount: number;
  unsyncedOnly: boolean;
  onToggleUnsynced: () => void;
  hasFilters: boolean;
  onClearFilters: () => void;
};

/** Words for the sort direction, chosen to suit the sort key. */
export const getDirectionLabel = (
  key: GardenSortKey,
  direction: "asc" | "desc",
) => {
  if (key === "edited" || key === "created") {
    return direction === "desc" ? "Newest first" : "Oldest first";
  }
  if (key === "items") {
    return direction === "desc" ? "Most items" : "Fewest items";
  }
  return direction === "asc" ? "A→Z" : "Z→A";
};

/** Search, view, grouping, sorting and filter controls for the Garden's crops. */
const CropDisplayToolbar: React.FC<CropDisplayToolbarProps> = ({
  query,
  onQueryChange,
  viewMode,
  onViewModeChange,
  display,
  onSortPress,
  onDisplayChange,
  showCreatorOptions,
  typeCounts,
  selectedTypes,
  onToggleType,
  unsyncedCount,
  unsyncedOnly,
  onToggleUnsynced,
  hasFilters,
  onClearFilters,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const [width, setWidth] = useState(0);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);

  const isNarrow = width > 0 && width < NARROW_WIDTH;
  const showOptions = !isNarrow || optionsOpen;

  const groupOptions = GROUP_BY_OPTIONS.filter(
    (option) => option.key !== "creator" || showCreatorOptions,
  );
  const sortOptions = SORT_OPTIONS.filter(
    (option) => option.key !== "creator" || showCreatorOptions,
  );
  const sortLabel = getSortOption(display.sortBy).label;
  const directionLabel = getDirectionLabel(
    display.sortBy,
    display.sortDirection,
  );

  const summary = [
    `Sorted by ${sortLabel.toLowerCase()} (${directionLabel.toLowerCase()})`,
    display.groupBy !== "none" ? `grouped by ${display.groupBy}` : null,
    hasFilters ? "filtered" : null,
  ]
    .filter(Boolean)
    .join(" · ");

  /** Chip rows wrap on wide screens and scroll sideways on narrow ones. */
  const renderChipRow = (key: string, children: React.ReactNode) =>
    isNarrow ? (
      <ScrollView
        key={key}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={themedStyles.chipRowContent}
      >
        {children}
      </ScrollView>
    ) : (
      <View
        key={key}
        style={[themedStyles.chipRowContent, themedStyles.chipRowWrap]}
      >
        {children}
      </View>
    );

  const groupControl = (
    <View style={themedStyles.control}>
      <Text style={themedStyles.controlLabel}>Group</Text>
      <ButtonGroup>
        {groupOptions.map((option) => (
          <Chip
            key={option.key}
            label={option.label}
            selected={display.groupBy === option.key}
            accessibilityRole="tab"
            accessibilityLabel={`Group by ${option.label.toLowerCase()}`}
            onPress={() => onDisplayChange({ groupBy: option.key })}
          />
        ))}
      </ButtonGroup>
    </View>
  );

  const sortControl = (
    <View style={themedStyles.control}>
      <Text style={themedStyles.controlLabel}>Sort</Text>
      <ButtonGroup>
        {sortOptions.map((option) => (
          <Chip
            key={option.key}
            label={option.label}
            selected={display.sortBy === option.key}
            accessibilityRole="tab"
            accessibilityLabel={`Sort by ${option.label.toLowerCase()}`}
            onPress={() => onSortPress(option.key)}
          />
        ))}
      </ButtonGroup>
      <Button
        label={directionLabel}
        icon={display.sortDirection === "asc" ? "arrow-up" : "arrow-down"}
        size="sm"
        variant="neutral"
        accessibilityLabel={`Sort direction: ${directionLabel}. Tap to reverse.`}
        onPress={() =>
          onDisplayChange({
            sortDirection: display.sortDirection === "asc" ? "desc" : "asc",
          })
        }
      />
    </View>
  );

  const filterControl = (typeCounts.length > 1 || unsyncedCount > 0) && (
    <View style={themedStyles.control}>
      <Text style={themedStyles.controlLabel}>Show</Text>
      {typeCounts.length > 1 &&
        typeCounts.map(({ type, count }) => (
          <Chip
            key={type}
            label={type}
            icon={getCropTypeIcon(type) as IoniconName}
            count={count}
            subtle
            selected={selectedTypes.has(type)}
            accessibilityRole="checkbox"
            accessibilityLabel={`Show ${type} crops`}
            onPress={() => onToggleType(type)}
          />
        ))}
      {unsyncedCount > 0 && (
        <Chip
          label="Unsynced"
          icon="cloud-offline-outline"
          count={unsyncedCount}
          subtle
          selected={unsyncedOnly}
          accessibilityRole="checkbox"
          accessibilityLabel="Show only unsynced crops"
          onPress={onToggleUnsynced}
        />
      )}
      {hasFilters && (
        <Button
          label="Clear"
          icon="close"
          size="sm"
          variant="ghost"
          accessibilityLabel="Clear search and filters"
          onPress={onClearFilters}
        />
      )}
    </View>
  );

  return (
    <View
      style={themedStyles.toolbar}
      onLayout={(event: LayoutChangeEvent) =>
        setWidth(Math.floor(event.nativeEvent.layout.width))
      }
    >
      <View style={themedStyles.topRow}>
        <View
          style={[
            themedStyles.searchBox,
            searchFocused && themedStyles.searchBoxFocused,
          ]}
        >
          <Ionicons name="search" size={16} color={colours.textSecondary} />
          <TextInput
            value={query}
            onChangeText={onQueryChange}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            placeholder="Search crops"
            placeholderTextColor={colours.textSecondary}
            style={themedStyles.searchInput}
            accessibilityLabel="Search crops by name or notes"
            returnKeyType="search"
            autoCorrect={false}
          />
          {query.length > 0 && (
            <IconButton
              icon="close-circle"
              size="sm"
              iconColour={colours.textSecondary}
              accessibilityLabel="Clear search"
              onPress={() => onQueryChange("")}
            />
          )}
        </View>
        <ButtonGroup>
          {(
            [
              { key: "list", label: "List", icon: "list" },
              { key: "gallery", label: "Gallery", icon: "grid" },
            ] as const
          ).map((mode) => (
            <Chip
              key={mode.key}
              label={isNarrow ? "" : mode.label}
              icon={mode.icon}
              selected={viewMode === mode.key}
              accessibilityRole="tab"
              accessibilityLabel={`Show crops as ${mode.label.toLowerCase()}`}
              onPress={() => onViewModeChange(mode.key)}
            />
          ))}
        </ButtonGroup>
        {isNarrow && (
          <IconButton
            icon="options-outline"
            size="sm"
            variant={optionsOpen ? "primary" : "neutral"}
            accessibilityLabel={
              optionsOpen ? "Hide display options" : "Show display options"
            }
            accessibilityState={{ expanded: optionsOpen }}
            onPress={() => setOptionsOpen((open) => !open)}
          />
        )}
      </View>

      {isNarrow && !optionsOpen && (
        <Text style={themedStyles.summary} numberOfLines={1}>
          {summary}
        </Text>
      )}

      {width > 0 && showOptions && (
        <View style={themedStyles.options}>
          {isNarrow ? (
            <>
              {renderChipRow("group", groupControl)}
              {renderChipRow("sort", sortControl)}
              {filterControl ? renderChipRow("filter", filterControl) : null}
            </>
          ) : (
            // One wrapping row: Show drops to the next line only when it doesn't fit.
            renderChipRow(
              "all",
              <>
                {groupControl}
                {sortControl}
                {filterControl || null}
              </>,
            )
          )}
        </View>
      )}
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    toolbar: {
      gap: 10,
      marginBottom: 12,
    },
    topRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    searchBox: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      minHeight: CONTROL_SIZES.sm.height,
      paddingLeft: 10,
      borderWidth: 1,
      borderRadius: CONTROL_RADIUS,
      borderColor: isWeb
        ? mixColour(colours.border, 70, colours.border)
        : colours.border,
      backgroundColor: colours.panelBackground,
    },
    searchBoxFocused: {
      borderColor: colours.primary,
      ...(isWeb ? { boxShadow: `0 0 0 1px ${colours.primary}` } : null),
    },
    searchInput: {
      flex: 1,
      minWidth: 0,
      paddingVertical: 6,
      fontSize: isWeb ? 14 : 13,
      color: colours.text,
      // The search box draws the focus ring instead.
      ...(isWeb ? ({ outlineStyle: "none" } as object) : null),
    },
    summary: {
      fontSize: 12,
      color: colours.textSecondary,
    },
    options: {
      gap: 10,
    },
    chipRowContent: {
      flexDirection: "row",
      alignItems: "center",
      columnGap: 20,
      rowGap: 10,
    },
    chipRowWrap: {
      flexWrap: "wrap",
    },
    control: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 6,
    },
    controlLabel: {
      fontSize: 12,
      fontWeight: "600",
      color: colours.textSecondary,
      textTransform: "uppercase",
      letterSpacing: 0.4,
      marginRight: 2,
    },
  });

export default CropDisplayToolbar;
