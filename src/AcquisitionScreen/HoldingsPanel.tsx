import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import Panel from "../components/Panel";
import Button, { IconButton } from "../components/Button";
import ButtonGroup from "../components/ButtonGroup";
import Chip from "../components/Chip";
import Badge from "../components/Badge";
import { AcquisitionSearchResponse } from "../api/acquisitionsSearch";
import { RangeSlider } from "../CultivateScreen/CustomSilder";
import {
  AcquisitionRequirement,
  HoldingSelections,
  getHoldingSelectionReason,
} from "./quotaUtils";
import {
  GroupedHoldingEntry,
  HoldingCopy,
  HoldingStatusCategory,
  LibraryOption,
  STATUS_CATEGORY_LABELS,
} from "./holdingsTypes";

export interface HoldingsPanelProps {
  advancedOptionsEnabled: boolean;
  searchResults: AcquisitionSearchResponse;
  groupedEntries: GroupedHoldingEntry[];
  allGroupedEntries: GroupedHoldingEntry[];
  libraryOptions: LibraryOption[];
  selectedHoldingLibraries: string[];
  onToggleHoldingLibrary: (libraryCode: string) => void;
  onSelectAllLibraries: () => void;
  totalCopyCount: number;
  holdingsExpanded: boolean;
  onToggleExpanded: () => void;
  showAvailable: boolean;
  onToggleAvailable: () => void;
  showOnLoan: boolean;
  onToggleOnLoan: () => void;
  showMissing: boolean;
  onToggleMissing: () => void;
  showLost: boolean;
  onToggleLost: () => void;
  statusCounts: Record<HoldingStatusCategory, number>;
  holdingsYearRange: {
    min: string;
    max: string;
  };
  holdingsYearBounds: { min: number; max: number } | null;
  holdingsYearDistribution: [number, number][];
  onSetHoldingsYearRange: (range: { min: string; max: string }) => void;
  onResetHoldingsYearRange: () => void;
  isSaving: boolean;
  saveError: string | null;
  onSaveCrop: () => void;
  requirements: AcquisitionRequirement[];
  selectedCopies: HoldingSelections;
  selectedCopyCount: number;
  hiddenSelectedCopyCount: number;
  allowExceedingRequestedQuantity: boolean;
  onToggleAllowExceedingRequestedQuantity: () => void;
  onToggleCopy: (entryKey: string, copyId: string) => void;
  onToggleAllCopies: () => void;
  onClearFilters: () => void;
}

const HoldingsPanel: React.FC<HoldingsPanelProps> = ({
  advancedOptionsEnabled,
  searchResults,
  groupedEntries,
  allGroupedEntries,
  libraryOptions,
  selectedHoldingLibraries,
  onToggleHoldingLibrary,
  onSelectAllLibraries,
  totalCopyCount,
  holdingsExpanded,
  onToggleExpanded,
  showAvailable,
  onToggleAvailable,
  showOnLoan,
  onToggleOnLoan,
  showMissing,
  onToggleMissing,
  showLost,
  onToggleLost,
  statusCounts,
  holdingsYearRange,
  holdingsYearBounds,
  holdingsYearDistribution,
  onSetHoldingsYearRange,
  onResetHoldingsYearRange,
  isSaving,
  saveError,
  onSaveCrop,
  requirements,
  selectedCopies,
  selectedCopyCount,
  hiddenSelectedCopyCount,
  allowExceedingRequestedQuantity,
  onToggleAllowExceedingRequestedQuantity,
  onToggleCopy,
  onToggleAllCopies,
  onClearFilters,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const [expandedEntryKeys, setExpandedEntryKeys] = useState<Set<string>>(
    new Set(),
  );
  const [groupBy, setGroupBy] = useState<"title" | "library">("library");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [failedCoverUrls, setFailedCoverUrls] = useState<Set<string>>(
    new Set(),
  );
  const [collapsedLibraries, setCollapsedLibraries] = useState<Set<string>>(
    new Set(),
  );

  const toggleLibraryCollapsed = (libraryCode: string) => {
    setCollapsedLibraries((prev) => {
      const next = new Set(prev);
      if (next.has(libraryCode)) {
        next.delete(libraryCode);
      } else {
        next.add(libraryCode);
      }
      return next;
    });
  };

  const toggleEntryExpansion = (key: string) => {
    setExpandedEntryKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const isAllLibrariesSelected =
    selectedHoldingLibraries.length === 0 ||
    selectedHoldingLibraries.includes("ALL");

  const currentRangeMin =
    holdingsYearBounds !== null
      ? Number.isNaN(parseInt(holdingsYearRange.min, 10))
        ? holdingsYearBounds.min
        : parseInt(holdingsYearRange.min, 10)
      : null;

  const currentRangeMax =
    holdingsYearBounds !== null
      ? Number.isNaN(parseInt(holdingsYearRange.max, 10))
        ? holdingsYearBounds.max
        : parseInt(holdingsYearRange.max, 10)
      : null;

  const isYearRangeNarrowed =
    holdingsYearBounds !== null &&
    currentRangeMin !== null &&
    currentRangeMax !== null &&
    (currentRangeMin !== holdingsYearBounds.min ||
      currentRangeMax !== holdingsYearBounds.max);

  const hasActiveFilters =
    !isAllLibrariesSelected ||
    !showAvailable ||
    !showOnLoan ||
    showMissing ||
    showLost ||
    isYearRangeNarrowed;

  const requirementByKey = new Map(
    requirements.map((request) => [request._key, request]),
  );
  const bulkTargetEntries = allowExceedingRequestedQuantity
    ? allGroupedEntries
    : groupedEntries;
  const bulkSelectedCopies = bulkTargetEntries.flatMap((entry) =>
    entry.filteredCopies
      .filter((copy) => selectedCopies[copy.id] === entry.entryKey)
      .map((copy) => ({ entryKey: entry.entryKey, copy })),
  );
  const bulkEligibleCopies = bulkTargetEntries.flatMap((entry) => {
    const request = requirementByKey.get(entry.entryKey);
    if (!request) return [];
    return entry.filteredCopies
      .map((copy) => ({ entryKey: entry.entryKey, copy, request }))
      .filter(
        ({ copy, request: candidateRequest, entryKey }) =>
          selectedCopies[copy.id] !== entryKey &&
          getHoldingSelectionReason(
            copy.rawBook,
            candidateRequest,
            selectedCopies,
            entryKey,
            allowExceedingRequestedQuantity,
          ) === null,
      );
  });
  const hasBulkSelections = bulkSelectedCopies.length > 0;
  const hasBulkSelectableCopies = bulkEligibleCopies.length > 0;
  const bulkActionLabel = hasBulkSelections
    ? "Deselect all"
    : "Select all";
  const bulkActionDisabled = !hasBulkSelections && !hasBulkSelectableCopies;

  const summaryText = `${selectedCopyCount.toLocaleString()} items selected (${totalCopyCount.toLocaleString()} found)`;

  const activeFilterCount =
    (isAllLibrariesSelected ? 0 : 1) +
    [showAvailable, showOnLoan].filter((v) => !v).length +
    [showMissing, showLost].filter((v) => v).length +
    (isYearRangeNarrowed ? 1 : 0);

  const librarySections = useMemo(() => {
    const sections = new Map<
      string,
      { entry: GroupedHoldingEntry; copy: HoldingCopy }[]
    >();
    for (const entry of groupedEntries) {
      for (const copy of entry.filteredCopies) {
        const code = copy.libraryCode || "Unknown library";
        const rows = sections.get(code) ?? [];
        rows.push({ entry, copy });
        sections.set(code, rows);
      }
    }
    return [...sections.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([libraryCode, rows]) => ({
        libraryCode,
        rows: rows.sort(
          (first, second) =>
            first.entry.title.localeCompare(second.entry.title) ||
            first.copy.barcode.localeCompare(second.copy.barcode),
        ),
        titleCount: new Set(rows.map((row) => row.entry.entryKey)).size,
        selectedTitleCount: new Set(
          rows
            .filter(
              (row) => selectedCopies[row.copy.id] === row.entry.entryKey,
            )
            .map((row) => row.entry.entryKey),
        ).size,
      }));
  }, [groupedEntries, selectedCopies]);

  const statusBadgeTone = (
    category: HoldingStatusCategory,
  ): "primary" | "tertiary" | "warning" | "quaternary" =>
    category === "available"
      ? "primary"
      : category === "onLoan"
        ? "tertiary"
        : category === "missing"
          ? "warning"
          : "quaternary";

  const renderCollectProgress = (
    requirement: AcquisitionRequirement | undefined,
  ) => {
    const found = requirement?.foundQty ?? 0;
    const desired = requirement?.desiredQty ?? 0;
    const complete = desired > 0 && found >= desired;
    return (
      <Badge
        label={`Collecting ${found} / ${desired}`}
        icon={complete ? "checkmark-circle" : undefined}
        tone="primary"
        variant={complete ? "solid" : "subtle"}
        size="sm"
      />
    );
  };

  const renderCopyRow = (
    entry: GroupedHoldingEntry,
    copy: HoldingCopy,
    showTitle: boolean,
  ) => {
    const requirement = requirementByKey.get(entry.entryKey);
    const isSelected = selectedCopies[copy.id] === entry.entryKey;
    const reason = getHoldingSelectionReason(
      copy.rawBook,
      requirement ?? undefined,
      selectedCopies,
      entry.entryKey,
      allowExceedingRequestedQuantity,
    );
    const disabled = !isSelected && reason !== null;
    const coverUrl = entry.coverUrl;
    const actionLabel = `${isSelected ? "Stop collecting" : "Collect"} ${entry.title} from ${copy.libraryCode || "library"}, barcode ${copy.barcode || "unavailable"}`;

    return (
      <View
        key={`${entry.entryKey}:${copy.id}`}
        style={[
          themedStyles.copyDetailRow,
          isSelected && themedStyles.copyDetailRowSelected,
        ]}
      >
        {showTitle &&
          (coverUrl && !failedCoverUrls.has(coverUrl) ? (
            <Image
              source={{ uri: coverUrl }}
              style={themedStyles.coverThumb}
              resizeMode="cover"
              onError={() =>
                setFailedCoverUrls((previous) => {
                  if (previous.has(coverUrl)) return previous;
                  const next = new Set(previous);
                  next.add(coverUrl);
                  return next;
                })
              }
            />
          ) : (
            <View style={themedStyles.coverPlaceholder}>
              <Ionicons
                name="book-outline"
                size={16}
                color={colours.idleText}
              />
            </View>
          ))}
        <View style={themedStyles.copyDetailLeft}>
          {showTitle ? (
            <>
              <Text style={themedStyles.copyLibraryText} numberOfLines={1}>
                {entry.title}
              </Text>
              {!!entry.author && (
                <Text style={themedStyles.copyDetailMeta} numberOfLines={1}>
                  {entry.author}
                </Text>
              )}
            </>
          ) : (
            <Text style={themedStyles.copyLibraryText}>
              {copy.libraryCode || "Unknown library"}
            </Text>
          )}
          <View style={themedStyles.copyMetaLine}>
            <Badge
              label={STATUS_CATEGORY_LABELS[copy.statusCategory]}
              variant="subtle"
              tone={statusBadgeTone(copy.statusCategory)}
              size="sm"
            />
            {copy.callNumber ? (
              <Text style={themedStyles.copyDetailMeta}>{copy.callNumber}</Text>
            ) : null}
            {copy.collection ? (
              <Text style={themedStyles.copyDetailMeta}>{copy.collection}</Text>
            ) : null}
            {copy.barcode ? (
              <Text style={themedStyles.copyDetailMeta}>#{copy.barcode}</Text>
            ) : null}
          </View>
          {showTitle && requirement && (
            <Text style={themedStyles.copyDetailMeta}>
              Collecting {requirement.foundQty} of {requirement.desiredQty}{" "}
              wanted
            </Text>
          )}
          {disabled && reason && (
            <Text style={themedStyles.reasonText}>{reason}</Text>
          )}
        </View>
        <Button
          label={isSelected ? "Collecting" : "Collect"}
          icon={isSelected ? "checkmark" : "add"}
          variant={isSelected ? "primary" : "secondary"}
          size="sm"
          disabled={disabled}
          onPress={() => onToggleCopy(entry.entryKey, copy.id)}
          accessibilityLabel={actionLabel}
          accessibilityHint={reason ?? undefined}
          accessibilityState={{ checked: isSelected }}
          {...(Platform.OS === "web"
            ? ({ title: reason ?? actionLabel } as Record<string, string>)
            : {})}
        />
      </View>
    );
  };

  const renderStatusSummary = (entry: GroupedHoldingEntry) => (
    <View style={themedStyles.metaTagsRow}>
      {(Object.keys(entry.filteredStatusBreakdown) as HoldingStatusCategory[])
        .filter((category) => entry.filteredStatusBreakdown[category] > 0)
        .map((category) => (
          <Badge
            key={category}
            label={`${entry.filteredStatusBreakdown[category]} ${STATUS_CATEGORY_LABELS[category].toLowerCase()}`}
            variant="subtle"
            tone={statusBadgeTone(category)}
            size="sm"
          />
        ))}
    </View>
  );

  const renderByTitle = () =>
    groupedEntries.map((entry) => {
      const isExpanded = expandedEntryKeys.has(entry.entryKey);
      const selectedTitleCount = entry.filteredCopies.some(
        (copy) => selectedCopies[copy.id] === entry.entryKey,
      )
        ? 1
        : 0;
      const requirement = requirementByKey.get(entry.entryKey);
      const libraries = entry.filteredBranchBreakdown
        .map((branch) => branch.libraryCode)
        .filter(Boolean);

      return (
        <View key={entry.entryKey} style={themedStyles.itemCard}>
          <TouchableOpacity
            style={themedStyles.itemCardHeader}
            activeOpacity={0.7}
            onPress={() => toggleEntryExpansion(entry.entryKey)}
            accessibilityRole="button"
            accessibilityState={{ expanded: isExpanded }}
            accessibilityLabel={`${isExpanded ? "Hide" : "Show"} copies of ${entry.title}`}
          >
            {entry.coverUrl ? (
              <Image
                source={{ uri: entry.coverUrl }}
                style={themedStyles.coverThumb}
                resizeMode="cover"
              />
            ) : (
              <View style={themedStyles.coverPlaceholder}>
                <Ionicons
                  name="book-outline"
                  size={16}
                  color={colours.idleText}
                />
              </View>
            )}

            <View style={themedStyles.itemCardInfo}>
              <Text style={themedStyles.itemTitle} numberOfLines={2}>
                {entry.title}
              </Text>
              <Text style={themedStyles.itemMetaText}>
                1 title ({selectedTitleCount} selected)
              </Text>
              {!!entry.author && (
                <Text style={themedStyles.itemAuthor} numberOfLines={1}>
                  {entry.author}
                </Text>
              )}
              {renderStatusSummary(entry)}
              {libraries.length > 0 && (
                <Text style={themedStyles.itemMetaText} numberOfLines={2}>
                  <Ionicons
                    name="location-outline"
                    size={11}
                    color={colours.idleText}
                  />{" "}
                  {libraries.join(", ")}
                </Text>
              )}
            </View>

            <View style={themedStyles.itemCardRight}>
              {renderCollectProgress(requirement)}
              <Text style={themedStyles.quantityBadgeSubText}>
                {entry.filteredCopies.length}{" "}
                {entry.filteredCopies.length === 1 ? "copy" : "copies"}
              </Text>
              <Ionicons
                name={isExpanded ? "chevron-up" : "chevron-down"}
                size={18}
                color={colours.textSecondary}
                style={themedStyles.expansionButton}
              />
            </View>
          </TouchableOpacity>

          {isExpanded && (
            <View style={themedStyles.copiesDrawer}>
              {entry.filteredCopies.map((copy) =>
                renderCopyRow(entry, copy, false),
              )}
            </View>
          )}
        </View>
      );
    });

  const renderByLibrary = () =>
    librarySections.map((section) => {
      const isCollapsed = collapsedLibraries.has(section.libraryCode);
      return (
        <View key={section.libraryCode} style={themedStyles.itemCard}>
          <TouchableOpacity
            style={themedStyles.librarySectionHeader}
            activeOpacity={0.7}
            onPress={() => toggleLibraryCollapsed(section.libraryCode)}
            accessibilityRole="button"
            accessibilityState={{ expanded: !isCollapsed }}
            accessibilityLabel={`${isCollapsed ? "Show" : "Hide"} holdings at ${section.libraryCode}`}
          >
            <Ionicons name="library-outline" size={18} color={colours.text} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={themedStyles.itemTitle}>{section.libraryCode}</Text>
              <Text style={themedStyles.itemMetaText}>
                {section.titleCount}{" "}
                {section.titleCount === 1 ? "title" : "titles"} (
                {section.selectedTitleCount} selected)
              </Text>
            </View>
            <Ionicons
              name={isCollapsed ? "chevron-down" : "chevron-up"}
              size={18}
              color={colours.textSecondary}
            />
          </TouchableOpacity>
          {!isCollapsed && (
            <View style={themedStyles.copiesDrawer}>
              {section.rows.map(({ entry, copy }) =>
                renderCopyRow(entry, copy, true),
              )}
            </View>
          )}
        </View>
      );
    });

  return (
    <Panel
      style={themedStyles.panel}
      title="Current Holdings"
      summary={holdingsExpanded ? "" : summaryText}
      collapsible
      expanded={holdingsExpanded}
      onExpandedChange={onToggleExpanded}
      collapseAccessibilityLabel={
        holdingsExpanded ? "Collapse holdings panel" : "Expand holdings panel"
      }
      titleAdornment={
        <Badge
          label={selectedCopyCount}
          variant="solid"
          tone="primary"
          size="sm"
        />
      }
      headerActions={
        <Button
          label={isSaving ? "Creating\u2026" : "Create as Crop"}
          variant="secondary"
          size="sm"
          icon="save-outline"
          loading={isSaving}
          onPress={onSaveCrop}
          disabled={isSaving || selectedCopyCount === 0}
          accessibilityLabel={
            "Create a Crop with " + selectedCopyCount + " selected copies"
          }
        />
      }
    >
      {holdingsExpanded && (
        <>
          <Text style={themedStyles.hintText}>
            Pick copies to collect from your libraries — each one you collect
            comes off the shopping list.
          </Text>

          {/* Primary controls */}
          <View style={themedStyles.modeToolbar}>
            <ButtonGroup>
              {(["library", "title"] as const).map((mode) => (
                <Chip
                  key={mode}
                  label={mode === "title" ? "By title" : "By library"}
                  icon={mode === "title" ? "book-outline" : "location-outline"}
                  selected={groupBy === mode}
                  onPress={() => setGroupBy(mode)}
                  accessibilityRole="tab"
                  accessibilityLabel={
                    mode === "title"
                      ? "Group holdings by title"
                      : "Group holdings by library"
                  }
                  size="sm"
                />
              ))}
            </ButtonGroup>
            <View style={themedStyles.bulkActions}>
              <Button
                label={bulkActionLabel}
                variant="secondary"
                size="sm"
                icon={hasBulkSelections ? "remove-circle-outline" : "add-circle-outline"}
                onPress={onToggleAllCopies}
                accessibilityLabel={
                  hasBulkSelections
                    ? "Deselect all holdings in the current selection scope"
                    : "Select all eligible holdings in the current selection scope"
                }
                disabled={bulkActionDisabled}
              />
              <Chip
                label="Allow exceeding requested quantity"
                icon={
                  allowExceedingRequestedQuantity
                    ? "checkbox"
                    : "square-outline"
                }
                selected={allowExceedingRequestedQuantity}
                onPress={onToggleAllowExceedingRequestedQuantity}
                accessibilityRole="checkbox"
                accessibilityLabel="Allow exceeding requested quantity"
                size="sm"
              />
            </View>
          </View>
          <View style={themedStyles.modeToolbar}>
            <Text style={themedStyles.summaryText}>{summaryText}</Text>
            <View style={themedStyles.bulkActions}>
              {advancedOptionsEnabled && (
                <Button
                  label={
                    showAdvanced
                      ? "Hide advanced"
                      : activeFilterCount > 0
                        ? `Advanced (${activeFilterCount})`
                        : "Advanced"
                  }
                  variant="ghost"
                  size="sm"
                  icon={showAdvanced ? "chevron-up" : "options-outline"}
                  onPress={() => setShowAdvanced((value) => !value)}
                  accessibilityState={{ expanded: showAdvanced }}
                  accessibilityLabel={
                    showAdvanced
                      ? "Hide advanced filters"
                      : "Show advanced filters: status, library, created year and save"
                  }
                />
              )}
            </View>
          </View>
          {hiddenSelectedCopyCount > 0 && (
            <View style={themedStyles.noticeRow}>
              <Text style={themedStyles.summaryText}>
                {hiddenSelectedCopyCount} collected{" "}
                {hiddenSelectedCopyCount === 1 ? "copy is" : "copies are"}{" "}
                hidden by filters.
              </Text>
              <Button
                label="Clear filters"
                variant="ghost"
                size="sm"
                onPress={onClearFilters}
              />
            </View>
          )}
          {(!advancedOptionsEnabled || !showAdvanced) &&
            hasActiveFilters &&
            hiddenSelectedCopyCount === 0 && (
              <View style={themedStyles.noticeRow}>
                <Text style={themedStyles.summaryText}>
                  Filters are active.
                </Text>
                <Button
                  label="Clear filters"
                  variant="ghost"
                  size="sm"
                  onPress={onClearFilters}
                />
              </View>
            )}

          {saveError !== null && (
            <Text style={themedStyles.saveErrorText}>{saveError}</Text>
          )}

          {advancedOptionsEnabled && showAdvanced && (
            <View style={themedStyles.advancedSection}>
              <View style={themedStyles.filterSection}>
                <Text style={themedStyles.filterSectionLabel}>Status</Text>
                <View style={themedStyles.filterRow}>
                  {[
                    {
                      key: "available" as HoldingStatusCategory,
                      label: "Available",
                      count: statusCounts.available,
                      active: showAvailable,
                      toggle: onToggleAvailable,
                    },
                    {
                      key: "onLoan" as HoldingStatusCategory,
                      label: "On Loan",
                      count: statusCounts.onLoan,
                      active: showOnLoan,
                      toggle: onToggleOnLoan,
                    },
                    {
                      key: "missing" as HoldingStatusCategory,
                      label: "Missing",
                      count: statusCounts.missing,
                      active: showMissing,
                      toggle: onToggleMissing,
                    },
                    {
                      key: "lost" as HoldingStatusCategory,
                      label: "Lost",
                      count: statusCounts.lost,
                      active: showLost,
                      toggle: onToggleLost,
                    },
                  ].map((pill) => (
                    <Chip
                      key={pill.key}
                      label={pill.label}
                      count={pill.count}
                      selected={pill.active}
                      tone={statusBadgeTone(pill.key)}
                      onPress={pill.toggle}
                      accessibilityLabel={"Toggle " + pill.label + " items"}
                    />
                  ))}
                </View>
              </View>

              {libraryOptions.length > 0 && (
                <View style={themedStyles.filterSection}>
                  <Text style={themedStyles.filterSectionLabel}>Library</Text>
                  <View style={themedStyles.filterRow}>
                    <Chip
                      label="All Libraries"
                      count={totalCopyCount}
                      tone="primary"
                      selected={isAllLibrariesSelected}
                      onPress={onSelectAllLibraries}
                    />
                    {libraryOptions.map((lib) => {
                      const isSelected =
                        !isAllLibrariesSelected &&
                        selectedHoldingLibraries.includes(lib.libraryCode);
                      return (
                        <Chip
                          key={lib.libraryCode}
                          label={lib.libraryCode}
                          count={lib.copyCount}
                          tone="primary"
                          selected={isSelected}
                          onPress={() =>
                            onToggleHoldingLibrary(lib.libraryCode)
                          }
                        />
                      );
                    })}
                  </View>
                </View>
              )}

              <View style={themedStyles.yearFilterContainer}>
                <View style={themedStyles.yearFilterHeader}>
                  <Text style={themedStyles.yearFilterLabel}>
                    Created year range
                  </Text>
                  {isYearRangeNarrowed && (
                    <Button
                      label="Reset"
                      variant="ghost"
                      size="sm"
                      onPress={onResetHoldingsYearRange}
                    />
                  )}
                </View>
                {holdingsYearBounds === null ? (
                  <Text style={themedStyles.yearFilterUnavailableText}>
                    No valid created years available yet.
                  </Text>
                ) : holdingsYearBounds.min === holdingsYearBounds.max ? (
                  <Text style={themedStyles.yearFilterUnavailableText}>
                    All known items are from {holdingsYearBounds.min}.
                  </Text>
                ) : (
                  <>
                    <Text style={themedStyles.yearFilterValueText}>
                      {currentRangeMin} to {currentRangeMax}
                    </Text>
                    <RangeSlider
                      label=""
                      value={String(currentRangeMin)}
                      onValueChange={(nextMin) => {
                        if (
                          currentRangeMax === null ||
                          holdingsYearBounds === null
                        )
                          return;
                        const parsed = parseInt(nextMin, 10);
                        const clampedMin = Number.isNaN(parsed)
                          ? holdingsYearBounds.min
                          : Math.min(
                              Math.max(parsed, holdingsYearBounds.min),
                              currentRangeMax,
                            );
                        onSetHoldingsYearRange({
                          min: String(clampedMin),
                          max: String(currentRangeMax),
                        });
                      }}
                      placeholder="Created year"
                      min={holdingsYearBounds.min}
                      max={holdingsYearBounds.max}
                      step={1}
                      unit="year"
                      maxValue={String(currentRangeMax)}
                      onMaxValueChange={(nextMax) => {
                        if (
                          currentRangeMin === null ||
                          holdingsYearBounds === null
                        )
                          return;
                        const parsed = parseInt(nextMax, 10);
                        const clampedMax = Number.isNaN(parsed)
                          ? holdingsYearBounds.max
                          : Math.max(
                              Math.min(parsed, holdingsYearBounds.max),
                              currentRangeMin,
                            );
                        onSetHoldingsYearRange({
                          min: String(currentRangeMin),
                          max: String(clampedMax),
                        });
                      }}
                      showMaxSlider={true}
                      showBackground={true}
                      distributionData={holdingsYearDistribution}
                      showPercentageMarkers={true}
                    />
                    <Text style={themedStyles.yearFilterHintText}>
                      Items without a known created date remain visible.
                    </Text>
                  </>
                )}
              </View>

              {hasActiveFilters && (
                <View style={[themedStyles.actionButtonRow, { marginTop: 10 }]}>
                  <Button
                    label="Clear filters"
                    variant="ghost"
                    size="sm"
                    onPress={onClearFilters}
                    accessibilityRole="button"
                  />
                </View>
              )}
            </View>
          )}

          <View style={themedStyles.resultsSection}>
            {groupedEntries.length === 0 && (
              <Text style={themedStyles.summaryText}>
                {totalCopyCount === 0
                  ? "None of your titles were found in the selected libraries."
                  : "No holdings match the current filters."}
              </Text>
            )}
            {groupBy === "title" ? renderByTitle() : renderByLibrary()}
          </View>
        </>
      )}
    </Panel>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    panel: {
      marginVertical: 8,
    },
    panelActionHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 4,
      marginBottom: 8,
    },
    summaryText: {
      fontSize: 13,
      color: colours.textSecondary,
      flex: 1,
      minWidth: 0,
      marginRight: 8,
    },
    modeToolbar: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 8,
      marginVertical: 8,
      justifyContent: "space-between",
    },
    bulkActions: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 8,
    },
    copyCheckbox: {
      width: 36,
      height: 36,
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },
    actionButtonRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      flexWrap: "wrap",
      maxWidth: "100%",
      flexShrink: 1,
    },
    saveErrorText: {
      fontSize: 13,
      color: colours.warning,
      marginTop: 6,
    },

    // Filter Sections
    filterSection: {
      marginTop: 8,
    },
    filterSectionLabel: {
      fontSize: 11,
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 0.5,
      color: colours.idleText,
      marginBottom: 4,
    },
    libraryFilterHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 4,
    },
    filterRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6,
    },

    // Year Filter
    yearFilterContainer: {
      marginTop: 10,
      padding: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
    },
    yearFilterHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 4,
    },
    yearFilterLabel: {
      fontSize: 12,
      fontWeight: "600",
      color: colours.text,
    },
    yearFilterValueText: {
      fontSize: 12,
      color: colours.textSecondary,
      marginBottom: 4,
    },
    yearFilterHintText: {
      fontSize: 11,
      color: colours.idleText,
      marginTop: 4,
    },
    yearFilterUnavailableText: {
      fontSize: 12,
      color: colours.idleText,
    },

    // Results Section & Cards
    resultsSection: {
      marginTop: 14,
      gap: 10,
    },
    itemCard: {
      backgroundColor: colours.background,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colours.border,
      overflow: "hidden",
    },
    itemCardHeader: {
      flexDirection: "row",
      alignItems: "flex-start",
      padding: 12,
      gap: 12,
    },
    coverThumb: {
      width: 44,
      height: 62,
      borderRadius: 4,
      backgroundColor: colours.border,
      flexShrink: 0,
    },
    coverPlaceholder: {
      width: 44,
      height: 62,
      borderRadius: 4,
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      justifyContent: "center",
      alignItems: "center",
      flexShrink: 0,
    },
    itemCardInfo: {
      flex: 1,
      minWidth: 0,
      gap: 3,
    },
    itemTitleRow: {
      flexDirection: "row",
      alignItems: "center",
    },
    itemTitle: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.text,
      lineHeight: 18,
      flexShrink: 1,
    },
    itemAuthor: {
      fontSize: 12,
      color: colours.textSecondary,
    },
    metaTagsRow: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 6,
      marginTop: 2,
    },
    itemMetaText: {
      fontSize: 11,
      color: colours.idleText,
    },
    branchBreakdownRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6,
      marginTop: 4,
    },
    branchBreakdownItem: { flexDirection: "row", alignItems: "center", gap: 6 },
    branchStatusDots: { flexDirection: "row", alignItems: "center" },
    statusDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      marginLeft: 4,
    },

    itemCardRight: {
      alignItems: "flex-end",
      justifyContent: "flex-start",
      flexShrink: 0,
    },
    quantityBadge: { alignSelf: "flex-end", alignItems: "center" },
    quantityBadgeSubText: {
      fontSize: 10,
      color: colours.idleText,
      marginTop: 1,
    },
    expansionButton: { marginTop: 6 },

    // Drawer for copies
    copiesDrawer: {
      borderTopWidth: 1,
      borderTopColor: colours.border,
      backgroundColor: colours.panelBackground,
      padding: 12,
      gap: 8,
    },
    copiesDrawerTitle: {
      fontSize: 11,
      fontWeight: "700",
      textTransform: "uppercase",
      color: colours.textSecondary,
      marginBottom: 2,
    },
    copyDetailRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 6,
      paddingHorizontal: 10,
      paddingVertical: 6,
      gap: 8,
    },
    copyDetailLeft: {
      flex: 1,
      minWidth: 120,
    },
    copyLibraryText: {
      fontSize: 12,
      fontWeight: "600",
      color: colours.text,
    },
    copyMetaLine: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 2,
    },
    copyDetailMeta: {
      fontSize: 11,
      color: colours.idleText,
    },
    copyStatusBadge: { alignSelf: "flex-start" },
    copyDetailRowSelected: {
      borderColor: colours.primary,
    },
    reasonText: {
      fontSize: 11,
      color: colours.textSecondary,
      fontStyle: "italic",
      marginTop: 2,
    },
    hintText: {
      fontSize: 12,
      color: colours.textSecondary,
      marginBottom: 4,
    },
    noticeRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    advancedSection: {
      marginTop: 4,
      padding: 10,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
    },
    librarySectionHeader: {
      flexDirection: "row",
      alignItems: "center",
      padding: 12,
      gap: 10,
    },
  });

export default HoldingsPanel;
