import React, { useState, useEffect } from "react";
import {
  Platform,
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { RangeSlider } from "../CultivateScreen/CustomSilder";
import CustomPicker from "../components/CustomPicker";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import Button, { IconButton } from "../components/Button";
import Badge from "../components/Badge";
import { fetchStatistics, StatisticsResponse } from "../api/statistics";
import { useSettings } from "../context/EndpointSettings";
import { getCollectionsInGroup } from "../utils/collectionGroupings";

export type AnalysisTargetsFilterType =
  | "age"
  | "activity"
  | "checkouts"
  | "doa";

const FILTER_TYPE_OPTIONS = [
  { label: "Age", value: "age" },
  { label: "Activity", value: "activity" },
  { label: "Checkouts", value: "checkouts" },
  { label: "DOA", value: "doa" },
];

interface FilterConfig {
  label: string;
  unit: string;
  staticMax: number;
}

const getFilterConfig = (type: AnalysisTargetsFilterType): FilterConfig => {
  switch (type) {
    case "age":
      return { label: "Item age", unit: "months old", staticMax: 360 };
    case "activity":
      return { label: "Last active", unit: "months ago", staticMax: 120 };
    case "checkouts":
      return { label: "Checkouts", unit: "checkouts", staticMax: 100 };
    case "doa":
      return {
        label: "Never borrowed, created",
        unit: "months ago",
        staticMax: 360,
      };
  }
};

// --- helpers for processing code arrays into comma-joined strings for the API ---

const processLibraryCode = (
  code: string | string[] | undefined,
): string | undefined => {
  if (!code) return undefined;
  const arr = Array.isArray(code) ? code : [code];
  const filtered = arr.filter((c) => c !== "ALL_LIBRARIES" && c !== "");
  return filtered.length > 0 ? filtered.join(",") : undefined;
};

const processCollectionCode = (
  code: string | string[] | undefined,
): string | undefined => {
  if (!code) return undefined;
  const arr = Array.isArray(code) ? code : [code];
  const filtered = arr.filter((c) => c !== "ALL" && c !== "");
  if (filtered.length === 0) return undefined;
  const expanded: string[] = [];
  filtered.forEach((c) => {
    if (c.startsWith("GROUP_")) {
      const groupName = c.replace("GROUP_", "").replace(/_/g, " ");
      expanded.push(...getCollectionsInGroup(groupName));
    } else {
      expanded.push(c);
    }
  });
  return expanded.length > 0 ? expanded.join(",") : undefined;
};

const processBisac = (
  code: string | string[] | undefined,
): string | undefined => {
  if (!code) return undefined;
  const arr = Array.isArray(code) ? code : [code];
  const filtered = arr.filter((c) => c !== "ALL_BISAC" && c !== "");
  return filtered.length > 0 ? filtered.join(",") : undefined;
};

const processGeo = (
  code: string | string[] | undefined,
): string | undefined => {
  if (!code) return undefined;
  const arr = Array.isArray(code) ? code : [code];
  const filtered = arr.filter((c) => c !== "ALL_GEO" && c !== "");
  return filtered.length > 0 ? filtered.join(",") : undefined;
};

interface AnalysisTargetsFilterPanelProps {
  filterType: AnalysisTargetsFilterType;
  onFilterTypeChange: (type: AnalysisTargetsFilterType) => void;
  minValue: string;
  onMinValueChange: (value: string) => void;
  maxValue: string;
  onMaxValueChange: (value: string) => void;
  // Library/collection context used for statistics fetch
  libraryCode?: string | string[];
  collectionCode?: string | string[];
  author?: string;
  title?: string;
  subject?: string;
  bisac?: string | string[];
  geography?: string | string[];
  isBypassed?: boolean;
  isLibraryCollectionBypassed?: boolean;
  onBypassChange?: (bypassed: boolean) => void;
  onClearFilters?: () => void;
  onScrollDisable?: () => void;
  onScrollEnable?: () => void;
}

const AnalysisTargetsFilterPanel: React.FC<AnalysisTargetsFilterPanelProps> = ({
  filterType,
  onFilterTypeChange,
  minValue,
  onMinValueChange,
  maxValue,
  onMaxValueChange,
  libraryCode,
  collectionCode,
  author,
  title,
  subject,
  bisac,
  geography,
  isBypassed = false,
  isLibraryCollectionBypassed = false,
  onBypassChange,
  onClearFilters,
  onScrollDisable,
  onScrollEnable,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isFiltersBypassed, setIsFiltersBypassed] = useState(false);
  const [stats, setStats] = useState<StatisticsResponse | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);

  const { colours } = useTheme();
  const { serverlessUrl } = useSettings();
  const themedStyles = styles(colours);

  // Fetch statistics whenever library/collection/author/title/bypass context changes
  useEffect(() => {
    const fetchStats = async () => {
      if (!serverlessUrl) return;
      try {
        setStatsLoading(true);
        const effectiveLibrary = isLibraryCollectionBypassed
          ? undefined
          : processLibraryCode(libraryCode);
        const effectiveCollection = isLibraryCollectionBypassed
          ? undefined
          : processCollectionCode(collectionCode);
        const effectiveBisac =
          isBypassed || isLibraryCollectionBypassed
            ? undefined
            : processBisac(bisac);
        const effectiveGeo =
          isBypassed || isLibraryCollectionBypassed
            ? undefined
            : processGeo(geography);
        const data = await fetchStatistics(serverlessUrl, {
          libraryCode: effectiveLibrary,
          collectionCode: effectiveCollection,
          author: isBypassed ? undefined : author?.trim() || undefined,
          title: isBypassed ? undefined : title?.trim() || undefined,
          subject: isBypassed ? undefined : subject?.trim() || undefined,
          bisac: effectiveBisac,
          geography: effectiveGeo,
        });
        setStats(data);
      } catch {
        setStats(null);
      } finally {
        setStatsLoading(false);
      }
    };
    fetchStats();
  }, [
    libraryCode,
    collectionCode,
    author,
    title,
    subject,
    bisac,
    geography,
    isBypassed,
    isLibraryCollectionBypassed,
    serverlessUrl,
  ]);

  const toggleExpanded = () => setIsExpanded((prev) => !prev);

  const hasFilterValues = (): boolean => minValue !== "0" || maxValue !== "";

  const handleBypass = () => {
    const newState = !isFiltersBypassed;
    setIsFiltersBypassed(newState);
    if (onBypassChange) onBypassChange(newState);
  };

  const handleClear = () => {
    onMinValueChange("0");
    onMaxValueChange("");
    setIsFiltersBypassed(false);
    if (onBypassChange) onBypassChange(false);
    if (onClearFilters) onClearFilters();
  };

  const config = getFilterConfig(filterType);

  // Compute dynamic slider max from statistics, falling back to static defaults
  const getSliderMax = (): number => {
    const currentMaxValue = maxValue ? parseInt(maxValue) : 0;
    if (!stats) return Math.max(config.staticMax, currentMaxValue);
    switch (filterType) {
      case "age":
        return Math.max(
          stats.max_age_months || config.staticMax,
          currentMaxValue,
        );
      case "activity":
        return Math.max(
          stats.max_inactive_months || config.staticMax,
          currentMaxValue,
        );
      case "checkouts":
        return Math.max(stats.max_charges || config.staticMax, currentMaxValue);
      case "doa": {
        const doaDist = stats.doa_months_distribution;
        const doaMax =
          doaDist && doaDist.length > 0
            ? Math.max(...doaDist.map(([m]) => m))
            : stats.max_age_months || config.staticMax;
        return Math.max(doaMax, currentMaxValue);
      }
    }
  };

  // Pick the matching distribution array for the histogram background
  const getDistributionData = (): [number, number][] => {
    if (!stats) return [];
    switch (filterType) {
      case "age":
        return stats.age_months_distribution || [];
      case "activity":
        return stats.inactivity_distribution || [];
      case "checkouts":
        return stats.charges_distribution || [];
      case "doa":
        return stats.doa_months_distribution || [];
    }
  };

  const getSliderLabel = (): string => {
    const min = parseInt(minValue) || 0;
    const max = maxValue ? parseInt(maxValue) : 0;
    const hasMin = min > 0;
    const hasMax = max > 0 && max !== min;

    if (!hasMin && !hasMax) return `${config.label}: Any`;
    if (hasMin && hasMax)
      return `${config.label}: ${min}–${max} ${config.unit}`;
    if (hasMin) return `${config.label}: > ${min} ${config.unit}`;
    return `${config.label}: < ${max} ${config.unit}`;
  };

  return (
    <View style={themedStyles.container}>
      {/* Header row */}
      <View
        style={[
          themedStyles.headerRow,
          !isExpanded && themedStyles.headerRowCollapsed,
        ]}
      >
        <Button
          variant="ghost"
          size="sm"
          style={themedStyles.titleContainer}
          onPress={toggleExpanded}
          accessibilityLabel={
            isExpanded ? "Collapse filter range" : "Expand filter range"
          }
        >
          <Ionicons
            name={isExpanded ? "chevron-down" : "chevron-forward"}
            size={18}
            color={colours.text}
            style={themedStyles.chevron}
          />
          <Text style={themedStyles.sectionTitle}>
            Filter Range
            {!isExpanded && (
              <Text style={themedStyles.titleCount}>
                {isFiltersBypassed
                  ? " (Bypassed)"
                  : hasFilterValues()
                    ? ` (${getSliderLabel()})`
                    : ""}
              </Text>
            )}
          </Text>
          {isFiltersBypassed && isExpanded && (
            <Badge
              label="Bypassed"
              tone="warning"
              size="sm"
              icon="eye-off"
            />
          )}
        </Button>

        <View style={themedStyles.headerButtons}>
          {/* Bypass button */}
          <IconButton
            icon={isFiltersBypassed ? "eye-off" : "eye"}
            variant={isFiltersBypassed ? "primary" : "neutral"}
            size="sm"
            accessibilityLabel={
              isFiltersBypassed ? "Restore filters" : "Bypass filters"
            }
            onPress={handleBypass}
            disabled={!hasFilterValues() && !isFiltersBypassed}
          />

          {/* Clear button */}
          <IconButton
            icon="close"
            variant="neutral"
            size="sm"
            accessibilityLabel="Clear filters"
            onPress={handleClear}
            disabled={!hasFilterValues()}
          />
        </View>
      </View>

      {isExpanded && (
        <>
          {/* Bypass notice banner */}
          {isFiltersBypassed && (
            <View style={themedStyles.bypassNotice}>
              <Ionicons name="eye-off" size={16} color={colours.warning} />
              <Text style={themedStyles.bypassNoticeText}>
                Filter settings bypassed – showing all items
              </Text>
            </View>
          )}

          {/* Filter controls – dimmed when bypassed */}
          <View
            style={[
              isFiltersBypassed ? themedStyles.bypassedFilters : undefined,
              { pointerEvents: isFiltersBypassed ? "none" : "auto" },
            ]}
          >
            <View style={themedStyles.inputGroup}>
              <Text style={themedStyles.inputLabel}>Filter Type:</Text>
              <CustomPicker
                value={filterType}
                onValueChange={(value) =>
                  onFilterTypeChange(value as AnalysisTargetsFilterType)
                }
                options={FILTER_TYPE_OPTIONS}
                label=""
              />
            </View>

            {statsLoading ? (
              <View style={themedStyles.loadingContainer}>
                <ActivityIndicator size="small" color={colours.primary} />
                <Text style={themedStyles.loadingText}>Loading ranges...</Text>
              </View>
            ) : (
              <RangeSlider
                label={getSliderLabel()}
                value={minValue}
                onValueChange={onMinValueChange}
                maxValue={maxValue}
                onMaxValueChange={onMaxValueChange}
                showMaxSlider={true}
                placeholder={`${config.label} (optional)`}
                min={0}
                max={getSliderMax()}
                step={1}
                unit={config.unit}
                showBackground={true}
                distributionData={getDistributionData()}
                onScrollDisable={onScrollDisable}
                onScrollEnable={onScrollEnable}
              />
            )}
          </View>
        </>
      )}
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      backgroundColor: colours.panelBackground,
      padding: 16,
      marginVertical: 8,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.2,
            shadowRadius: 2,
            elevation: 2,
          }
        : null),
    },
    headerRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
      marginBottom: 16,
    },
    headerRowCollapsed: {
      marginBottom: 0,
    },
    titleContainer: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "flex-start",
      flex: 1,
      marginRight: 8,
      paddingHorizontal: 0,
    },
    chevron: {
      marginRight: 8,
      marginTop: 2,
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colours.text,
      flex: 1,
      flexWrap: "wrap",
    },
    titleCount: {
      fontSize: 14,
      fontWeight: "400",
      color: colours.text,
    },
    headerButtons: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      flexShrink: 0,
    },
    bypassNotice: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colours.warningBackground || "#FFF3CD",
      borderColor: colours.warning,
      borderWidth: 1,
      borderRadius: 6,
      padding: 8,
      marginBottom: 16,
    },
    bypassNoticeText: {
      marginLeft: 8,
      fontSize: 12,
      color: colours.warning,
      fontWeight: "500",
    },
    bypassedFilters: {
      opacity: 0.6,
    },
    inputGroup: {
      marginBottom: 16,
    },
    inputLabel: {
      fontSize: 14,
      fontWeight: "600",
      marginBottom: 8,
      color: colours.text,
    },
    loadingContainer: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      padding: 10,
    },
    loadingText: {
      marginLeft: 10,
      fontSize: 14,
      color: colours.text,
    },
  });

export default AnalysisTargetsFilterPanel;
