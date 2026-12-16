import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Platform,
  Alert,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { StatisticsParams } from "../api/statistics";
import { fetchItemsCount } from "../api/libraryCollectionStats";
import { fetchWeedingAnyCount } from "../api/weedingSearch";
import { SavedCultivation, WeedType } from "../types/types";
import { useSettings } from "../context/EndpointSettings";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import { getLibrariesInGroup } from "../utils/libraryGroupings";
import { useGarden } from "../context/garden/GardenContext";
import LoadCultivationModal from "./LoadCultivationModal";
import WeedingSlider from "./WeedingSlider";
import { useWeedingStatistics } from "./useWeedingStatistics";
import { describeWeedingFilters } from "./cultivateUtils";
import {
  canMatchAll,
  getAddBlockedReason,
  isAnySearch,
  isFiltering,
  toFiltersParam,
  toRangeParams,
  WEED_TYPE_LABELS,
  WEED_TYPES,
  WeedingFilter,
  WeedingMatch,
} from "./weedingFilters";
import Panel from "../components/Panel";
import ButtonGroup from "../components/ButtonGroup";
import Button, { IconButton } from "../components/Button";
import Badge from "../components/Badge";
import Chip from "../components/Chip";

const MATCH_OPTIONS: { value: WeedingMatch; label: string; hint: string }[] = [
  { value: "all", label: "All", hint: "Items must match every filter" },
  { value: "any", label: "Any", hint: "Items must match at least one filter" },
];

/** Window width from which sliders sit in two columns. */
const TWO_COLUMN_MIN_WIDTH = 1000;

interface CultivateFilterProps {
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;

  filters: WeedingFilter[];
  match: WeedingMatch;
  onMatchChange: (match: WeedingMatch) => void;
  onAddFilter: (type: WeedType) => void;
  onRemoveFilter: (type: WeedType) => void;
  onFilterChange: (
    type: WeedType,
    patch: { min?: string; max?: string },
  ) => void;
  onClearFilters: () => void;
  isBypassed: boolean;
  onBypassChange: (isBypassed: boolean) => void;

  // Scope from the other panels, with bypassed selections already removed
  libraryCode: string[];
  collectionCode: string[];
  statuses: string[];
  author: string;
  title: string;
  subject: string;
  /** Comma-separated codes; empty means all. */
  bisac: string;
  geography: string;
  dei: string;
  itemType: string;
  notAvailableAt: string[];
  neverBorrowedAt: string[];

  /** When false, saved scope defaults are still loading. */
  isPreferencesReady?: boolean;

  onScrollDisable?: () => void;
  onScrollEnable?: () => void;

  // Save / Load cultivation
  onSaveCultivation?: (name: string) => Promise<void>;
  cultivationSummary?: string;
  onLoadCultivation?: (cultivation: SavedCultivation) => void;
}

const splitCodes = (value: string): string[] =>
  value
    .split(",")
    .map((code) => code.trim())
    .filter(Boolean);

/** Replaces GROUP_ values with their member library codes. */
const expandLibraries = (codes: string[]): string[] =>
  codes.flatMap((code) =>
    code.startsWith("GROUP_")
      ? getLibrariesInGroup(code.replace("GROUP_", "").replace(/_/g, " "))
      : [code],
  );

const CultivateFilter: React.FC<CultivateFilterProps> = ({
  expanded,
  onExpandedChange,
  filters,
  match,
  onMatchChange,
  onAddFilter,
  onRemoveFilter,
  onFilterChange,
  onClearFilters,
  isBypassed,
  onBypassChange,
  libraryCode,
  collectionCode,
  statuses,
  author,
  title,
  subject,
  bisac,
  geography,
  dei,
  itemType,
  notAvailableAt,
  neverBorrowedAt,
  isPreferencesReady = true,
  onScrollDisable,
  onScrollEnable,
  onSaveCultivation,
  cultivationSummary,
  onLoadCultivation,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const { width } = useWindowDimensions();
  const isTwoColumn = width >= TWO_COLUMN_MIN_WIDTH;
  const { serverlessUrl } = useSettings();

  const [isAddOpen, setIsAddOpen] = useState(false);

  const [itemCount, setItemCount] = useState<number | null>(null);
  const [countLoading, setCountLoading] = useState(false);
  const [countError, setCountError] = useState<string | null>(null);

  // Save / Load cultivation state
  const [saveModalVisible, setSaveModalVisible] = useState(false);
  const [cultivationName, setCultivationName] = useState("");
  const [cultivationNameSelection, setCultivationNameSelection] = useState<
    { start: number; end: number } | undefined
  >(undefined);
  const [isSaving, setIsSaving] = useState(false);
  const [loadModalVisible, setLoadModalVisible] = useState(false);

  const { cultivations: savedCultivations } = useGarden();
  const visibleCultivations = savedCultivations.filter((c) => !c.deleted);

  // Collection groups stay as GROUP_ values here; the API functions expand them.
  const statisticsScope = useMemo<StatisticsParams>(
    () => ({
      libraryCode: expandLibraries(libraryCode).join(",") || undefined,
      collectionCode: collectionCode.join(",") || undefined,
      author: author.trim() || undefined,
      title: title.trim() || undefined,
      subject: subject.trim() || undefined,
      bisac: bisac || undefined,
      geography: geography || undefined,
      dei: dei || undefined,
      itemType: itemType || undefined,
      status: statuses.length > 0 ? statuses : undefined,
      excludedLibraries: notAvailableAt,
      excludedPreviousLibraries: neverBorrowedAt,
    }),
    [
      libraryCode,
      collectionCode,
      author,
      title,
      subject,
      bisac,
      geography,
      dei,
      itemType,
      statuses,
      notAvailableAt,
      neverBorrowedAt,
    ],
  );

  const statistics = useWeedingStatistics(
    serverlessUrl,
    statisticsScope,
    filters,
    match,
    isPreferencesReady,
  );

  const appliedFilters = isBypassed ? [] : filters;
  // Set only when the search matches any of several filters
  const anyFilters = isAnySearch(appliedFilters, match)
    ? toFiltersParam(appliedFilters)
    : null;
  const countRangeKey = JSON.stringify(
    anyFilters ? {} : toRangeParams(appliedFilters),
  );
  useEffect(() => {
    // Ignore a slower, older request that finishes after a newer one
    let isCurrent = true;
    const fetchCount = async () => {
      setCountLoading(true);
      setCountError(null);
      try {
        if (anyFilters) {
          const total = await fetchWeedingAnyCount(serverlessUrl, {
            ...statisticsScope,
            filters: anyFilters,
          });
          if (isCurrent) setItemCount(total);
          return;
        }
        const response = await fetchItemsCount(serverlessUrl, {
          libraryCodes: libraryCode,
          collectionCodes: collectionCode,
          author,
          title,
          subject,
          bisacCodes: splitCodes(bisac),
          geographyCodes: splitCodes(geography),
          deiCodes: splitCodes(dei),
          itemTypeCodes: splitCodes(itemType),
          statusType: statuses,
          excludedLibraries: notAvailableAt,
          excludedPreviousLibraries: neverBorrowedAt,
          ...JSON.parse(countRangeKey),
        });
        if (isCurrent) setItemCount(response.total);
      } catch (error) {
        if (!isCurrent) return;
        console.error("Error fetching weeding count:", error);
        setCountError(error instanceof Error ? error.message : String(error));
        setItemCount(null);
      } finally {
        if (isCurrent) setCountLoading(false);
      }
    };

    fetchCount();
    return () => {
      isCurrent = false;
    };
  }, [
    libraryCode,
    collectionCode,
    author,
    title,
    subject,
    bisac,
    geography,
    dei,
    itemType,
    statuses,
    notAvailableAt,
    neverBorrowedAt,
    statisticsScope,
    countRangeKey,
    anyFilters,
    serverlessUrl,
  ]);

  const hasActiveFilters = filters.some(isFiltering);
  // Clear also restores the starting slider, so it's available once sliders were added or removed
  const canClear =
    hasActiveFilters || filters.length !== 1 || filters[0].type !== "grubby";

  const handleClear = () => {
    setIsAddOpen(false);
    onClearFilters();
  };

  // --- Save cultivation handlers ---
  const handleSavePress = () => {
    const dateStr = new Date().toLocaleString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
    const defaultName = `Weeding - ${dateStr}`;
    setCultivationName(defaultName);
    setCultivationNameSelection({ start: 0, end: defaultName.length });
    setSaveModalVisible(true);
  };

  const handleConfirmSave = async () => {
    const trimmed = cultivationName.trim();
    if (!trimmed) {
      Alert.alert("Name required", "Please enter a name for this cultivation.");
      return;
    }
    if (!onSaveCultivation) return;
    setIsSaving(true);
    try {
      await onSaveCultivation(trimmed);
      setSaveModalVisible(false);
    } finally {
      setIsSaving(false);
    }
  };

  // --- Load cultivation handlers ---
  const handleSelectCultivation = (cultivation: SavedCultivation) => {
    setLoadModalVisible(false);
    setIsAddOpen(false);
    onLoadCultivation?.(cultivation);
  };

  const getCountText = () => {
    if (isBypassed) return "Bypassed";
    if (countLoading) return "Counting...";
    if (countError) return "Count error";
    if (itemCount === null) return "";
    if (itemCount === 0) return "No items match";
    return `${itemCount.toLocaleString()} ${itemCount === 1 ? "item" : "items"}`;
  };

  const getPanelSummary = () => {
    if (isBypassed) return "Bypassed";
    return [
      describeWeedingFilters(filters, match) || "No filters",
      itemCount !== null ? itemCount.toLocaleString() : "",
    ]
      .filter(Boolean)
      .join(", ");
  };

  const typesToAdd = WEED_TYPES.filter(
    (type) => !filters.some((filter) => filter.type === type),
  ).map((type) => ({
    type,
    blockedReason: getAddBlockedReason(filters, type, match),
  }));
  // Types blocked for the same reason share one note
  const blockedNotes = [
    ...new Set(
      typesToAdd.flatMap(({ blockedReason }) => blockedReason ?? []),
    ),
  ].map((reason) => {
    const names = typesToAdd
      .filter(({ blockedReason }) => blockedReason === reason)
      .map(({ type }) => WEED_TYPE_LABELS[type]);
    return `${names.join(" and ")}: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}.`;
  });

  const hasSeveralFilters = filters.length > 1;
  const isAllBlocked = !canMatchAll(filters);

  const handleAdd = (type: WeedType) => {
    onAddFilter(type);
    setIsAddOpen(false);
  };

  const headerActions = (
    <View style={themedStyles.headerButtons}>
      {onSaveCultivation && (
        <IconButton
          icon="bookmark-outline"
          accessibilityLabel="Save cultivation"
          size="sm"
          variant="primary"
          onPress={handleSavePress}
        />
      )}

      <View style={themedStyles.headerLoadAction}>
        <IconButton
          icon="folder-open-outline"
          accessibilityLabel="Load cultivation"
          size="sm"
          variant="neutral"
          onPress={() => setLoadModalVisible(true)}
          disabled={visibleCultivations.length === 0}
        />
        {visibleCultivations.length > 0 && (
          <Badge label={visibleCultivations.length} tone="primary" />
        )}
      </View>

      <IconButton
        icon={isBypassed ? "eye-off" : "eye"}
        accessibilityLabel={isBypassed ? "Unbypass filters" : "Bypass filters"}
        size="sm"
        variant={isBypassed ? "primary" : "ghost"}
        onPress={() => onBypassChange(!isBypassed)}
        disabled={!hasActiveFilters && !isBypassed}
      />

      <IconButton
        icon="close"
        accessibilityLabel="Clear filters"
        size="sm"
        variant="ghost"
        onPress={handleClear}
        disabled={!canClear}
      />
    </View>
  );

  return (
    <>
      <Panel
        collapsible
        expanded={expanded}
        onExpandedChange={onExpandedChange}
        title="Weeding"
        summary={expanded ? undefined : getPanelSummary()}
        headerAdornment={
          isBypassed ? (
            <View style={themedStyles.bypassIndicator}>
              <Ionicons name="eye-off" size={12} color={colours.warning} />
            </View>
          ) : undefined
        }
        headerActions={headerActions}
        style={{ marginVertical: 8 }}
        collapseAccessibilityLabel={
          expanded ? "Collapse weeding filters" : "Expand weeding filters"
        }
      >
        {expanded ? (
          <>
            {isBypassed && (
              <View style={themedStyles.bypassNotice}>
                <Ionicons name="eye-off" size={16} color={colours.warning} />
                <Text style={themedStyles.bypassNoticeText}>
                  Weeding filters bypassed - showing all items
                </Text>
              </View>
            )}

            <View
              style={[
                isBypassed ? themedStyles.bypassedFilters : undefined,
                { pointerEvents: isBypassed ? "none" : "auto" },
              ]}
            >
              <View style={themedStyles.toolbar}>
                <Text style={themedStyles.countText}>{getCountText()}</Text>
                <View style={themedStyles.toolbarControls}>
                  {/* Also shown while adding, as matching any allows more combinations */}
                  {(hasSeveralFilters || isAddOpen) && (
                    <View style={themedStyles.matchControl}>
                      <Text style={themedStyles.matchLabel}>Match</Text>
                      <ButtonGroup>
                        {MATCH_OPTIONS.map(({ value, label, hint }) => (
                          <Chip
                            key={value}
                            label={label}
                            selected={match === value}
                            disabled={value === "all" && isAllBlocked}
                            accessibilityRole="tab"
                            accessibilityLabel={`Match ${label.toLowerCase()}`}
                            accessibilityHint={hint}
                            onPress={() => onMatchChange(value)}
                          />
                        ))}
                      </ButtonGroup>
                    </View>
                  )}
                  {typesToAdd.length > 0 && (
                    <Button
                      label="Add filter"
                      icon={isAddOpen ? "chevron-up" : "add"}
                      size="sm"
                      variant="secondary"
                      accessibilityState={{ expanded: isAddOpen }}
                      onPress={() => setIsAddOpen((open) => !open)}
                    />
                  )}
                </View>
              </View>

              {isAllBlocked && (
                <Text style={themedStyles.toolbarNote}>
                  Remove Dead on Arrival to match all.
                </Text>
              )}
              {anyFilters && countError ? (
                <Text style={themedStyles.toolbarNote}>{countError}</Text>
              ) : null}

              {typesToAdd.length > 0 && isAddOpen && (
                <View style={themedStyles.addOptions}>
                  <View style={themedStyles.addChips}>
                    {typesToAdd.map(({ type, blockedReason }) => (
                      <Chip
                        key={type}
                        label={WEED_TYPE_LABELS[type]}
                        icon="add"
                        selected={false}
                        disabled={blockedReason !== null}
                        accessibilityLabel={`Add ${WEED_TYPE_LABELS[type]} filter`}
                        accessibilityHint={blockedReason ?? undefined}
                        onPress={() => handleAdd(type)}
                      />
                    ))}
                  </View>
                  {blockedNotes.map((note) => (
                    <Text key={note} style={themedStyles.addNote}>
                      {note}
                    </Text>
                  ))}
                </View>
              )}

              {filters.length === 0 ? (
                <Text style={themedStyles.emptyText}>
                  No filters. Add one to narrow the results.
                </Text>
              ) : (
                <View style={themedStyles.sliderGrid}>
                  {filters.map((filter) => (
                    <View
                      key={filter.type}
                      style={
                        isTwoColumn && filters.length > 1
                          ? themedStyles.halfWidth
                          : themedStyles.fullWidth
                      }
                    >
                      <WeedingSlider
                        filter={filter}
                        statistics={statistics}
                        note={
                          match === "any" &&
                          hasSeveralFilters &&
                          !isFiltering(filter)
                            ? "set a range to include this"
                            : undefined
                        }
                        onChange={(patch) => onFilterChange(filter.type, patch)}
                        onRemove={() => onRemoveFilter(filter.type)}
                        onScrollDisable={onScrollDisable}
                        onScrollEnable={onScrollEnable}
                      />
                    </View>
                  ))}
                </View>
              )}
            </View>
          </>
        ) : null}
      </Panel>

      {/* --- Save Cultivation Modal --- */}
      <Modal
        visible={saveModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSaveModalVisible(false)}
      >
        <KeyboardAvoidingView behavior="padding" style={themedStyles.overlay}>
          <View style={themedStyles.modalCard}>
            <Text style={themedStyles.modalTitle}>Save Cultivation</Text>
            {cultivationSummary ? (
              <Text style={themedStyles.modalSubtitle}>
                {cultivationSummary}
              </Text>
            ) : null}
            <TextInput
              style={themedStyles.nameInput}
              placeholder="Cultivation name…"
              placeholderTextColor={colours.textSecondary}
              value={cultivationName}
              onChangeText={setCultivationName}
              autoFocus
              selection={cultivationNameSelection}
              onSelectionChange={() => setCultivationNameSelection(undefined)}
            />
            <View style={themedStyles.modalButtons}>
              <Button
                label="Cancel"
                variant="neutral"
                size="sm"
                onPress={() => setSaveModalVisible(false)}
                disabled={isSaving}
              />
              <Button
                label={isSaving ? "Saving…" : "Save"}
                variant="primary"
                size="sm"
                onPress={handleConfirmSave}
                disabled={isSaving}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* --- Load Cultivation Modal --- */}
      <LoadCultivationModal
        visible={loadModalVisible}
        onClose={() => setLoadModalVisible(false)}
        onSelect={handleSelectCultivation}
      />
    </>
  );
};

const isWeb = Platform.OS === "web";
const webTextSize = (baseSize: number) => {
  if (!isWeb) return baseSize;
  if (baseSize >= 16) return baseSize + 3;
  if (baseSize >= 13) return baseSize + 2;
  return baseSize + 1.5;
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    headerButtons: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      flexShrink: 0,
    },
    headerLoadAction: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    toolbar: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      minHeight: 36,
      marginBottom: 8,
    },
    toolbarControls: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 12,
      marginLeft: "auto",
    },
    matchControl: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    matchLabel: {
      fontSize: webTextSize(13),
      color: colours.textSecondary,
    },
    toolbarNote: {
      fontSize: webTextSize(12),
      color: colours.textSecondary,
      textAlign: "right",
      marginBottom: 8,
    },
    countText: {
      fontSize: webTextSize(14),
      fontWeight: "600",
      fontStyle: "italic",
      color: colours.text,
    },
    addOptions: {
      gap: 6,
      marginBottom: 12,
    },
    addChips: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "flex-end",
      gap: 8,
    },
    addNote: {
      fontSize: webTextSize(12),
      color: colours.textSecondary,
      textAlign: "right",
    },
    emptyText: {
      fontSize: webTextSize(14),
      color: colours.textSecondary,
      paddingVertical: 12,
    },
    sliderGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      rowGap: 12,
    },
    fullWidth: {
      width: "100%",
    },
    halfWidth: {
      width: "49.5%",
    },
    bypassIndicator: {
      marginLeft: 4,
      alignItems: "center",
      justifyContent: "center",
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
      fontSize: webTextSize(12),
      color: colours.warning,
      fontWeight: "500",
    },
    bypassedFilters: {
      opacity: 0.6,
    },
    // Modal styles
    overlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.45)",
      justifyContent: "center",
      alignItems: "center",
      padding: 24,
    },
    modalCard: {
      backgroundColor: colours.panelBackground,
      borderRadius: 12,
      padding: 20,
      width: "100%",
      maxWidth: 420,
    },
    modalTitle: {
      fontSize: webTextSize(17),
      fontWeight: "700",
      color: colours.text,
      marginBottom: 8,
    },
    modalSubtitle: {
      fontSize: webTextSize(13),
      color: colours.textSecondary,
      marginBottom: 12,
    },
    nameInput: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      padding: 10,
      fontSize: webTextSize(15),
      color: colours.text,
      backgroundColor: colours.background,
      marginBottom: 16,
    },
    modalButtons: {
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: 10,
      marginTop: 8,
    },
  });

export default CultivateFilter;
