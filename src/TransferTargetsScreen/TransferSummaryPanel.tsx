import React, { useEffect, useMemo, useState } from "react";
import { useReducedMotion } from "react-native-reanimated";
import { Platform, Pressable, Text, View, useWindowDimensions } from "react-native";
import type { LayoutChangeEvent } from "react-native";
import Panel from "../components/Panel";
import Button, { IconButton } from "../components/Button";
import { describeStatuses } from "../constants/itemStatuses";
import { useTheme } from "../context/ThemeContext";
import type { ResultsParams } from "../api/results";
import type { TransferTargetsCounts, TransferTargetsResponse } from "../api/transferTargets";
import { createTargetsSummaryStyles } from "../AnalysisTargetsScreen/TargetsSummaryGaugeCards";
import SummaryLoadingFrame from "../AnalysisTargetsScreen/SummaryLoadingFrame";
import { formatUpdatedAgo } from "../AnalysisTargetsScreen/summaryFormat";
import { getNativeLibraryPlan, splitRowsByCounts } from "../AnalysisTargetsScreen/libraryGridPlan";
import {
  GRID_GAP,
  NATIVE_MIN_LIBRARY_CARD_WIDTH,
  NATIVE_MIN_TRANSFER_COLLECTION_CARD_WIDTH,
  getNativeContentWidth,
  getNativeGridColumns,
  gridRows,
} from "../AnalysisTargetsScreen/summaryGridLayout";
import type { TransferTargetsState } from "./useTransferTargetsData";
import { getTransferSaveLimitReason, useTransferCropSave } from "./useTransferCropSave";
import type { TransferCropScope, TransferScopePair } from "./useTransferCropSave";
import {
  CRITERION_LABELS,
  CRITERION_ORDER,
  TransferCollectionCard,
  TransferLibraryCard,
} from "./TransferSummaryCards";
import type { CriterionKey } from "./TransferSummaryCards";

export type TransferCriteria = {
  createdMonths: string;
  maxCreatedMonths: string;
  minCharges: string;
  maxCharges: string;
  inactiveMonths: string;
  maxInactiveMonths: string;
};

const toInt = (value: string) => {
  const n = parseInt(value, 10);
  return Number.isFinite(n) ? n : 0;
};

const formatMonths = (months: number) =>
  months >= 12 && months % 12 === 0
    ? `${months / 12} yr${months === 12 ? "" : "s"}`
    : `${months} mth${months === 1 ? "" : "s"}`;

const range = (min: number, max: string, format: (n: number) => string) => {
  const maxValue = max.trim() ? toInt(max) : null;
  if (maxValue !== null) return `${format(min)} – ${format(maxValue)}`;
  return min > 0 ? `≥ ${format(min)}` : "Any";
};

/** One-line rule for each criterion, e.g. "Created ≥ 5 yrs ago". */
export const describeCriterion = (criteria: TransferCriteria, key: CriterionKey): string => {
  switch (key) {
    case "age": {
      const text = range(toInt(criteria.createdMonths), criteria.maxCreatedMonths, formatMonths);
      return text === "Any" ? "Created any time" : `Created ${text} ago`;
    }
    case "use": {
      const text = range(toInt(criteria.minCharges), criteria.maxCharges, (n) => `${n}`);
      return text === "Any" ? "Borrowed any number of times" : `Borrowed ${text} times`;
    }
    case "activity": {
      const text = range(toInt(criteria.inactiveMonths), criteria.maxInactiveMonths, formatMonths);
      return text === "Any" ? "Last active any time" : `Last active ${text} ago`;
    }
  }
};

export const describeCriteria = (criteria: TransferCriteria) =>
  CRITERION_ORDER.map((key) => describeCriterion(criteria, key)).join(" · ");

const HELP_TEXT = [
  "A transfer plan is a crop of items to move. Build it from top to bottom. Under From, choose the libraries, collections and item statuses to pick from. Under To, choose the library the items are going to, if you know it; otherwise skip this. Under Which items, set the criteria or use Snap to. Under Choose and save, pick cards, then save the plan as a crop or spreadsheet.",
  "An item qualifies when it meets all three criteria: Age (how long ago it was created), Use (how many times it has been borrowed) and Activity (how long since it was last borrowed or used). Each library card shows how many items meet each criterion on its own; the smallest is the one limiting the plan most.",
  "Under To, choose the destination under Not available at, so the plan leaves out titles it already holds. Never borrowed at also leaves out titles its borrowers have already had.",
  "Tap cards to narrow the plan to particular libraries and collections. Save on the bar saves everything in the plan; Save on a card saves just that card. A saved crop remembers the plan, so refreshing it later re-runs it with the same settings.",
];

const emptyCounts = (): TransferTargetsCounts => ({
  totalItems: 0,
  matchingItems: 0,
  ageItems: 0,
  useItems: 0,
  activityItems: 0,
});

const addCounts = (into: TransferTargetsCounts, from: TransferTargetsCounts) => {
  into.totalItems += from.totalItems;
  into.matchingItems += from.matchingItems;
  into.ageItems += from.ageItems;
  into.useItems += from.useItems;
  into.activityItems += from.activityItems;
};

/** Counts for every library/collection pair inside the scope (empty lists mean all). */
export const sumScope = (data: TransferTargetsResponse | null, scope: TransferCropScope): TransferTargetsCounts => {
  const total = emptyCounts();
  if (!data) return total;
  for (const library of data.byLibrary) {
    if (scope.libraries.length && !scope.libraries.includes(library.libraryCode)) continue;
    for (const row of library.collections) {
      if (scope.collections.length && !scope.collections.includes(row.collectionCode)) continue;
      addCounts(total, row);
    }
  }
  return total;
};

type Props = {
  state: TransferTargetsState;
  params: ResultsParams;
  criteria: TransferCriteria;
  /** Changes whenever the library/collection scope changes; clears card targeting. */
  scopeKey: string;
  /** Controlled expansion (follows the panel expansion setting). Uncontrolled when omitted. */
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
};

const TransferSummaryPanel: React.FC<Props> = ({
  state,
  params,
  criteria,
  scopeKey,
  expanded: expandedProp,
  onExpandedChange,
}) => {
  const { colours } = useTheme();
  const reducedMotion = useReducedMotion();
  const themed = useMemo(() => createTargetsSummaryStyles(colours), [colours]);
  const [expandedState, setExpandedState] = useState(true);
  const expanded = expandedProp ?? expandedState;
  const setExpanded = (next: boolean) => {
    setExpandedState(next);
    onExpandedChange?.(next);
  };
  const [helpOpen, setHelpOpen] = useState(false);
  const [hideEmpty, setHideEmpty] = useState(false);
  const [libraries, setLibraries] = useState<string[]>([]);
  const [collections, setCollections] = useState<string[]>([]);
  // Native: the content sets each card's height and the window sets the columns. Web: fixed sizes from a measured width.
  const contentSized = Platform.OS !== "web";
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const cropSave = useTransferCropSave(params);
  const { data } = state;
  const hasData = data !== null;

  useEffect(() => {
    setLibraries([]);
    setCollections([]);
  }, [scopeKey]);

  const toggle = (setter: React.Dispatch<React.SetStateAction<string[]>>) => (code: string) =>
    setter((previous) => (previous.includes(code) ? previous.filter((c) => c !== code) : [...previous, code]));
  const toggleLibrary = toggle(setLibraries);
  const toggleCollection = toggle(setCollections);

  const libraryRows = useMemo(
    () => (data?.byLibrary ?? []).filter((library) => !hideEmpty || library.matchingItems > 0),
    [data, hideEmpty],
  );

  // Collections are combined across the targeted libraries (or all libraries).
  const collectionRows = useMemo(() => {
    const byCode = new Map<string, TransferTargetsCounts>();
    for (const library of data?.byLibrary ?? []) {
      if (libraries.length && !libraries.includes(library.libraryCode)) continue;
      for (const row of library.collections) {
        const entry = byCode.get(row.collectionCode) ?? emptyCounts();
        addCounts(entry, row);
        byCode.set(row.collectionCode, entry);
      }
    }
    return Array.from(byCode, ([code, counts]) => ({ code, counts }))
      .filter((row) => !hideEmpty || row.counts.matchingItems > 0)
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [data, libraries, hideEmpty]);

  const selection: TransferCropScope = { libraries, collections };
  const scopeCounts = sumScope(data, selection);

  const statusSummary = describeStatuses(params.status);
  const criteriaSummary = [describeCriteria(criteria), statusSummary && `Status: ${statusSummary}`]
    .filter(Boolean)
    .join(" · ");
  /** Library/collection pairs in the scope that have candidates (used to fetch large saves in parts). */
  const pairsIn = (scope: TransferCropScope): TransferScopePair[] =>
    (data?.byLibrary ?? []).flatMap((library) =>
      scope.libraries.length && !scope.libraries.includes(library.libraryCode)
        ? []
        : library.collections
            .filter((row) => row.matchingItems > 0 &&
              (!scope.collections.length || scope.collections.includes(row.collectionCode)))
            .map((row) => ({ libraryCode: library.libraryCode, collectionCode: row.collectionCode, count: row.matchingItems })));
  const openCrop = (scope: TransferCropScope) => {
    const estimate = sumScope(data, scope).matchingItems;
    cropSave.open(scope, { estimate, pairs: pairsIn(scope), criteriaSummary });
  };
  // Saving stays available above the crop limit: the dialog then opens on Spreadsheet.
  const cardCropState = (scope: TransferCropScope) => {
    const reason = getTransferSaveLimitReason(sumScope(data, scope).matchingItems);
    return { disabled: cropSave.isSaving || reason !== null, reason };
  };

  const toolbarReason = getTransferSaveLimitReason(scopeCounts.matchingItems);

  const onLayout = (event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.width);
    if (next !== width) setWidth(next);
  };
  const columnsFor = (minWidth: number, max = Infinity) =>
    Math.max(1, Math.min(max, Math.floor((width + GRID_GAP) / (minWidth + GRID_GAP))));
  const nativeWidth = getNativeContentWidth(windowWidth);
  const libraryColumns = contentSized
    ? getNativeGridColumns(nativeWidth, NATIVE_MIN_LIBRARY_CARD_WIDTH, fontScale)
    : columnsFor(320, 3);
  // On native a few collections share the full width instead of leaving empty columns.
  const collectionColumns = contentSized
    ? Math.max(1, Math.min(
      collectionRows.length,
      getNativeGridColumns(nativeWidth, NATIVE_MIN_TRANSFER_COLLECTION_CARD_WIDTH, fontScale),
    ))
    : columnsFor(150);
  const libraryGrid = contentSized
    ? splitRowsByCounts(
      libraryRows,
      getNativeLibraryPlan(libraryRows.length, libraryColumns, nativeWidth, GRID_GAP).rows,
    )
    : gridRows(libraryRows, libraryColumns);

  const sectionTitle = (title: string, badge: string) => (
    <View style={themed.sectionTitleRow}>
      <Text style={[themed.heading, contentSized && { marginBottom: 0 }]}>{title}</Text>
      <Text style={themed.sectionBadge}>{badge}</Text>
    </View>
  );
  // Native cards flex directly inside their row: on iPad, a cell that went from flex to a fixed width stayed collapsed.
  const inCell = (key: string, columns: number, card: React.ReactElement) =>
    contentSized
      ? <React.Fragment key={key}>{card}</React.Fragment>
      : <View key={key} style={cell(columns)}>{card}</View>;
  // Fixed cell widths keep a short last row the same width as the rows above it.
  const cell = (columns: number) => {
    const cellWidth = width > 0 ? Math.floor((width - (columns - 1) * GRID_GAP) / columns) : undefined;
    return cellWidth
      ? { flexDirection: "row" as const, flexGrow: 0, flexShrink: 0, flexBasis: cellWidth, width: cellWidth }
      : { flexDirection: "row" as const, flex: 1 };
  };

  const chips = (codes: string[], onRemove: (code: string) => void) =>
    codes.length === 0 ? (
      <Text style={themed.selectionAll}>All</Text>
    ) : (
      codes.map((code) => (
        <Pressable key={code} onPress={() => onRemove(code)} style={themed.selectionChip}
          accessibilityRole="button" accessibilityLabel={`Remove ${code} from the plan`}>
          <Text style={themed.selectionChipText}>{code} ✕</Text>
        </Pressable>
      ))
    );

  const librariesWithCandidates = (data?.byLibrary ?? []).filter((l) => l.matchingItems > 0).length;
  const collectionsWithCandidates = collectionRows.filter((c) => c.counts.matchingItems > 0).length;
  // Bars on each card are scaled to the biggest card in the same section.
  const libraryMaxMatching = hasData
    ? Math.max(0, ...libraryRows.map((library) =>
        sumScope(data, { libraries: [library.libraryCode], collections }).matchingItems))
    : 0;
  const collectionMaxMatching = Math.max(0, ...collectionRows.map((c) => c.counts.matchingItems));
  const updatedLabel = formatUpdatedAgo(state.updatedAt, Date.now());

  return (
    <View style={themed.container}>
      <Panel
        collapsible
        title="Choose and save"
        summary={hasData ? `${scopeCounts.matchingItems.toLocaleString("en-US")} candidates · ${criteriaSummary}` : criteriaSummary}
        expanded={expanded}
        onExpandedChange={setExpanded}
        headerActions={
          <View style={themed.actions}>
            {updatedLabel !== null && <Text style={themed.selectionHint}>Updated {updatedLabel}</Text>}
            <IconButton icon="refresh-outline" variant="neutral" size="sm" onPress={state.refresh}
              loading={state.loading} accessibilityLabel="Refresh transfer summary" />
          </View>
        }
      >
        <SummaryLoadingFrame
          themed={themed}
          colours={colours}
          hasData={hasData}
          loading={state.loading}
          stale={state.stale}
          error={state.error}
          updatedAt={state.updatedAt}
          onRetry={state.refresh}
        >
          <View style={themed.selectionBar} testID="transfer-selection-bar">
            <View style={themed.selectionRow}>
              <Text style={themed.selectionLabel}>In this plan</Text>
              <Text style={themed.selectionHint}>Tap cards to narrow the plan to particular libraries and collections. With none chosen, the plan covers everything above.</Text>
            </View>
            <View style={themed.selectionRow}>
              <View style={themed.selectionGroup}>
                <Text style={themed.selectionGroupLabel}>Libraries:</Text>
                {chips(libraries, toggleLibrary)}
              </View>
              <View style={themed.selectionGroup}>
                <Text style={themed.selectionGroupLabel}>Collections:</Text>
                {chips(collections, toggleCollection)}
              </View>
            </View>
            <View style={themed.selectionDivider} />
            <View style={themed.selectionRow}>
              <Pressable
                onPress={() => setHideEmpty((previous) => !previous)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: hideEmpty }}
                style={themed.filterCheckbox}
              >
                <View style={[themed.checkbox, hideEmpty && themed.checkboxChecked]}>
                  {hideEmpty && <Text style={themed.checkboxMark}>✓</Text>}
                </View>
                <Text style={themed.selectionChipText}>Hide cards with no candidates</Text>
              </Pressable>
              {(libraries.length > 0 || collections.length > 0) && (
                <Button label="Clear choices" size="sm" variant="secondary"
                  onPress={() => { setLibraries([]); setCollections([]); }} />
              )}
              <Button
                label={hasData ? `Save (about ${scopeCounts.matchingItems.toLocaleString("en-US")} items)` : "Save"}
                icon="save-outline"
                size="sm"
                onPress={() => openCrop(selection)}
                disabled={!hasData || cropSave.isSaving || toolbarReason !== null}
                accessibilityLabel="Save the transfer plan as a crop or spreadsheet"
              />
            </View>
            {hasData && toolbarReason && <Text style={themed.selectionHint}>{toolbarReason}</Text>}
          </View>

          <Pressable
            onPress={() => setHelpOpen((previous) => !previous)}
            accessibilityRole="button"
            accessibilityState={{ expanded: helpOpen }}
            style={[themed.filterCheckbox, contentSized && themed.nativeHelpToggle]}
          >
            <Text style={themed.selectionChipText}>{helpOpen ? "▾" : "▸"} How transfer planning works</Text>
          </Pressable>
          {helpOpen && (
            <View style={{ gap: 4 }}>
              {HELP_TEXT.map((paragraph) => (
                <Text key={paragraph} style={themed.explanation}>{paragraph}</Text>
              ))}
            </View>
          )}

          {!hasData ? (
            <Text style={themed.detail}>{state.loading ? "Loading transfer summary…" : "Transfer data unavailable."}</Text>
          ) : (
            <View style={themed.columns} onLayout={contentSized ? undefined : onLayout}>
              <View style={themed.column}>
                <View style={themed.columnHeader}>
                  {sectionTitle("Libraries", `${librariesWithCandidates} of ${data.byLibrary.length} with candidates`)}
                </View>
                {libraryRows.length === 0 ? (
                  <Text style={themed.detail}>{data.byLibrary.length === 0 ? "No items in scope." : "No library has transfer candidates."}</Text>
                ) : (
                  <View style={themed.cardGrid}>
                    {libraryGrid.map((row, rowIndex) => (
                      <View key={`library-row-${rowIndex}`} style={themed.cardGridRow}>
                        {row.map((library) => {
                          const scope = { libraries: [library.libraryCode], collections };
                          const crop = cardCropState(scope);
                          return inCell(library.libraryCode, libraryColumns, (
                            <TransferLibraryCard
                              label={library.libraryCode}
                              counts={sumScope(data, scope)}
                              height={contentSized ? undefined : 200}
                              contentSized={contentSized}
                              maxMatching={libraryMaxMatching}
                              selected={libraries.includes(library.libraryCode)}
                              dimmed={libraries.length > 0 && !libraries.includes(library.libraryCode)}
                              onPress={() => toggleLibrary(library.libraryCode)}
                              onCreateCrop={() => openCrop(scope)}
                              createCropDisabled={crop.disabled}
                              createCropDisabledReason={crop.reason}
                              colours={colours}
                              themed={themed}
                              reducedMotion={reducedMotion}
                            />
                          ));
                        })}
                      </View>
                    ))}
                  </View>
                )}
              </View>

              <View style={themed.column}>
                <View style={themed.columnHeader}>
                  {sectionTitle("Collections", `${collectionsWithCandidates} of ${collectionRows.length} shown with candidates`)}
                </View>
                {collectionRows.length === 0 ? (
                  <Text style={themed.detail}>No collection has transfer candidates.</Text>
                ) : (
                  <View style={themed.cardGrid}>
                    {gridRows(collectionRows, collectionColumns).map((row, rowIndex) => (
                      <View key={`collection-row-${rowIndex}`} style={themed.cardGridRow}>
                        {row.map((collection) => {
                          const scope = { libraries, collections: [collection.code] };
                          const crop = cardCropState(scope);
                          return inCell(collection.code, collectionColumns, (
                            <TransferCollectionCard
                              label={collection.code}
                              counts={collection.counts}
                              height={contentSized ? undefined : 150}
                              contentSized={contentSized}
                              maxMatching={collectionMaxMatching}
                              selected={collections.includes(collection.code)}
                              dimmed={collections.length > 0 && !collections.includes(collection.code)}
                              onPress={() => toggleCollection(collection.code)}
                              onCreateCrop={() => openCrop(scope)}
                              createCropDisabled={crop.disabled}
                              createCropDisabledReason={crop.reason}
                              colours={colours}
                              themed={themed}
                              reducedMotion={reducedMotion}
                            />
                          ));
                        })}
                        {contentSized && Array.from({ length: collectionColumns - row.length }, (_, index) => (
                          <View key={`collection-spacer-${index}`} style={themed.nativeDenseCardSpacer} />
                        ))}
                      </View>
                    ))}
                  </View>
                )}
              </View>
            </View>
          )}
        </SummaryLoadingFrame>
      </Panel>
      {cropSave.modal}
    </View>
  );
};

export default TransferSummaryPanel;

export { CRITERION_LABELS };
