import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  StyleSheet,
  Text,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { ChartData, ChartSection } from "../../types/types";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { getLibraryColor } from "../../HarvestScreen/hooks/useBookAvailabilityLookup";

export const CURRENT_LOCATION_TITLE = "Current Location";

export interface CurrentLocationWithFilteringProps {
  chartSection?: ChartSection | null;
  allCropBarcodes?: string[];
  activeBarcodeFilter?: string[];
  onBarcodeFilterChange?: (allowedBarcodes: string[]) => void;
  onFetchAvailability?: () => void;
  isLoading?: boolean;
}

/**
 * Bar chart of how many crop items (by title) are currently held at each
 * library, with positive ("only at") and negative ("NOT at") filtering that
 * drives the shared barcode filter. Title-level availability only.
 */
const CurrentLocationWithFiltering: React.FC<
  CurrentLocationWithFilteringProps
> = ({
  chartSection,
  allCropBarcodes = [],
  activeBarcodeFilter = [],
  onBarcodeFilterChange,
  onFetchAvailability,
  isLoading = false,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const [excludedLocations, setExcludedLocations] = useState<Set<string>>(
    new Set(),
  );
  const [positiveLocations, setPositiveLocations] = useState<Set<string>>(
    new Set(),
  );

  const items = useMemo(
    (): ChartData[] =>
      [...(chartSection?.itemsByCategory ?? [])].sort(
        (a, b) => (b.count || 0) - (a.count || 0),
      ),
    [chartSection?.itemsByCategory],
  );

  const maxCount = useMemo(
    () => items.reduce((max, item) => Math.max(max, item.count || 0), 0),
    [items],
  );

  // Reset local selections if the barcode filter is cleared externally
  useEffect(() => {
    if (!activeBarcodeFilter || activeBarcodeFilter.length === 0) {
      setExcludedLocations(new Set());
      setPositiveLocations(new Set());
    }
  }, [activeBarcodeFilter]);

  const allKnownBarcodes = useMemo(() => {
    if (allCropBarcodes.length > 0) return allCropBarcodes;
    const set = new Set<string>();
    items.forEach((item) =>
      (item.itemBarcodes ?? []).forEach((b) => set.add(b)),
    );
    return Array.from(set);
  }, [allCropBarcodes, items]);

  const applyCombinedFilters = (
    nextExcluded: Set<string>,
    nextPositive: Set<string>,
  ) => {
    if (!onBarcodeFilterChange) return;

    if (nextExcluded.size === 0 && nextPositive.size === 0) {
      onBarcodeFilterChange([]);
      return;
    }

    // Positive filter: only items held at any of the selected locations
    let base: Set<string>;
    if (nextPositive.size > 0) {
      base = new Set<string>();
      items.forEach((item) => {
        if (nextPositive.has(item.category)) {
          (item.itemBarcodes ?? []).forEach((b) => base.add(b));
        }
      });
    } else {
      base = new Set<string>(allKnownBarcodes);
    }

    // Negative filter: drop items held at any of the excluded locations
    items.forEach((item) => {
      if (nextExcluded.has(item.category)) {
        (item.itemBarcodes ?? []).forEach((b) => base.delete(b));
      }
    });

    const allowed = Array.from(base);
    onBarcodeFilterChange(
      allowed.length > 0 ? allowed : ["__NO_MATCHING_ITEMS__"],
    );
  };

  const toggle = (
    set: Set<string>,
    location: string,
  ): Set<string> => {
    const next = new Set(set);
    if (next.has(location)) next.delete(location);
    else next.add(location);
    return next;
  };

  const handleTogglePositive = (location: string) => {
    const next = toggle(positiveLocations, location);
    // A location can't be both required and excluded
    const nextExcluded = new Set(excludedLocations);
    nextExcluded.delete(location);
    setPositiveLocations(next);
    setExcludedLocations(nextExcluded);
    applyCombinedFilters(nextExcluded, next);
  };

  const handleToggleNegative = (location: string) => {
    const next = toggle(excludedLocations, location);
    const nextPositive = new Set(positiveLocations);
    nextPositive.delete(location);
    setExcludedLocations(next);
    setPositiveLocations(nextPositive);
    applyCombinedFilters(next, nextPositive);
  };

  const handleReset = () => {
    setExcludedLocations(new Set());
    setPositiveLocations(new Set());
    onBarcodeFilterChange?.([]);
  };

  const hasActiveSelection =
    excludedLocations.size > 0 || positiveLocations.size > 0;

  return (
    <View style={themedStyles.container}>
      <View style={themedStyles.toolbarRow}>
        <Text style={themedStyles.helpText}>
          Items whose title is currently held at each library. Use + to show
          only items at a library, − to hide items at a library.
        </Text>
        <View style={themedStyles.toolbarActions}>
          {onFetchAvailability && (
            <TouchableOpacity
              style={themedStyles.actionBtn}
              onPress={onFetchAvailability}
              disabled={isLoading}
              accessibilityLabel="Refresh library availability"
            >
              {isLoading ? (
                <ActivityIndicator size="small" color={colours.icon} />
              ) : (
                <Text style={themedStyles.actionBtnText}>
                  {items.length > 0 ? "Refresh" : "Run lookup"}
                </Text>
              )}
            </TouchableOpacity>
          )}
          {hasActiveSelection && (
            <TouchableOpacity
              style={themedStyles.actionBtn}
              onPress={handleReset}
              accessibilityLabel="Reset location filters"
            >
              <Text style={themedStyles.actionBtnText}>Reset</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {items.length === 0 ? (
        <View style={themedStyles.emptyContainer}>
          <Text style={themedStyles.emptyText}>
            {isLoading
              ? "Looking up availability..."
              : "No availability data loaded. Run the availability lookup to see where each title is currently held."}
          </Text>
        </View>
      ) : (
        items.map((item) => {
          const isPositive = positiveLocations.has(item.category);
          const isExcluded = excludedLocations.has(item.category);
          const widthPct =
            maxCount > 0 ? Math.max(2, ((item.count || 0) / maxCount) * 100) : 0;
          return (
            <View
              key={item.category}
              style={[themedStyles.row, isExcluded && themedStyles.rowExcluded]}
            >
              <Text
                style={themedStyles.rowLabel}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {item.category}
              </Text>
              <View style={themedStyles.barTrack}>
                <View
                  style={[
                    themedStyles.bar,
                    {
                      width: `${widthPct}%`,
                      backgroundColor:
                        item.color ?? getLibraryColor(item.category),
                    },
                  ]}
                />
              </View>
              <Text style={themedStyles.rowCount}>{item.count}</Text>
              <TouchableOpacity
                style={[
                  themedStyles.toggleBtn,
                  isPositive && themedStyles.togglePositiveActive,
                ]}
                onPress={() => handleTogglePositive(item.category)}
                accessibilityLabel={`Only show items at ${item.category}`}
              >
                <Text
                  style={[
                    themedStyles.toggleText,
                    isPositive && themedStyles.toggleTextActive,
                  ]}
                >
                  +
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  themedStyles.toggleBtn,
                  isExcluded && themedStyles.toggleNegativeActive,
                ]}
                onPress={() => handleToggleNegative(item.category)}
                accessibilityLabel={`Hide items at ${item.category}`}
              >
                <Text
                  style={[
                    themedStyles.toggleText,
                    isExcluded && themedStyles.toggleTextActive,
                  ]}
                >
                  −
                </Text>
              </TouchableOpacity>
            </View>
          );
        })
      )}
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      width: "100%",
      paddingVertical: 8,
    },
    toolbarRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      marginBottom: 10,
    },
    helpText: {
      flex: 1,
      color: colours.idleText,
      fontSize: 12,
    },
    toolbarActions: {
      flexDirection: "row",
      gap: 6,
    },
    actionBtn: {
      paddingVertical: 4,
      paddingHorizontal: 10,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
      minWidth: 64,
      alignItems: "center",
    },
    actionBtnText: {
      color: colours.text,
      fontSize: 12,
      fontWeight: "500",
    },
    emptyContainer: {
      padding: 20,
      alignItems: "center",
    },
    emptyText: {
      color: colours.text,
      fontSize: 14,
      textAlign: "center",
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginBottom: 6,
    },
    rowExcluded: {
      opacity: 0.4,
    },
    rowLabel: {
      width: 90,
      color: colours.text,
      fontSize: 13,
    },
    barTrack: {
      flex: 1,
      height: 22,
      justifyContent: "center",
    },
    bar: {
      height: 18,
      borderRadius: 4,
    },
    rowCount: {
      width: 36,
      textAlign: "right",
      color: colours.text,
      fontSize: 13,
      fontWeight: "600",
    },
    toggleBtn: {
      width: 28,
      height: 28,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
      alignItems: "center",
      justifyContent: "center",
    },
    togglePositiveActive: {
      backgroundColor: colours.primary,
      borderColor: colours.primary,
    },
    toggleNegativeActive: {
      backgroundColor: colours.text,
      borderColor: colours.text,
    },
    toggleText: {
      color: colours.text,
      fontSize: 16,
      fontWeight: "700",
      lineHeight: 18,
    },
    toggleTextActive: {
      color: colours.background,
    },
  });

export default CurrentLocationWithFiltering;
