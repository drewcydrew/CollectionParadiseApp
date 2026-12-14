import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { FlatList, Keyboard, Linking, Platform, StyleSheet, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { StackNavigationProp } from "@react-navigation/stack";
import type { CompositeNavigationProp } from "@react-navigation/native";
import { useIsFocused } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import type { RootStackParamList, TabParamList } from "../types/types";
import type { ResultsParams } from "../api/results";
import type { FindStatusType } from "../api/find";
import LibraryCollectionSelector from "../components/LibraryCollectionSelector";
import Panel from "../components/Panel";
import { IconButton } from "../components/Button";
import ButtonGroup from "../components/ButtonGroup";
import Chip from "../components/Chip";
import { Ionicons } from "@expo/vector-icons";
import { usePreferences } from "../context/CultivatePreferences";
import { useSettings } from "../context/EndpointSettings";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import { normalizeStatuses } from "../constants/itemStatuses";
import { TransferFilterInputs } from "../CultivateScreen/TransferFilterInputs";
import CultivateSettings from "../CultivateScreen/CultivateSettings";
import { processCollectionCode, processLibraryCode } from "../AnalysisTargetsScreen/targetsSharedData";
import TransferDestinationPanel from "./TransferDestinationPanel";
import TransferSummaryPanel, { describeCriteria } from "./TransferSummaryPanel";
import type { TransferCriteria } from "./TransferSummaryPanel";
import { useTransferTargetsData } from "./useTransferTargetsData";
import { fetchTransferSuggestion } from "../api/transferTargets";

type NavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<TabParamList, "TransferTargets">,
  StackNavigationProp<RootStackParamList>
>;

type Props = { navigation: NavigationProp };

const CRITERIA_STORAGE_KEY = "transferTargetsCriteria";
const INTRO_DISMISSED_KEY = "transferPlannerIntroDismissed";

/** Starting point: once popular (borrowed 15+ times), now quiet for over a year, at least 5 years old. */
const DEFAULT_CRITERIA: TransferCriteria = {
  createdMonths: "60",
  maxCreatedMonths: "",
  minCharges: "15",
  maxCharges: "",
  inactiveMonths: "13",
  maxInactiveMonths: "",
};

/** What "Clear" resets the sliders to, the same as Cultivate's Clear. */
const CLEARED_CRITERIA: TransferCriteria = {
  createdMonths: "0",
  maxCreatedMonths: "",
  minCharges: "0",
  maxCharges: "",
  inactiveMonths: "0",
  maxInactiveMonths: "",
};

/** Item counts the "Snap to" chips aim for. */
const SNAP_TARGETS = [100, 250, 500, 1000] as const;

const DEFAULT_BISAC_CODE: string[] = ["ALL_BISAC"];
const DEFAULT_GEO_CODE: string[] = ["ALL_GEO"];
const DEFAULT_DEI_CODE: string[] = ["ALL_DEI"];
const DEFAULT_ITEM_TYPE_CODE: string[] = ["ALL_ITEM_TYPES"];
const EMPTY_LOCATIONS: string[] = [];

type PanelKey = "libraryCollection" | "destination" | "criteria" | "summary";
const ALL_COLLAPSED: Record<PanelKey, boolean> = {
  libraryCollection: false, destination: false, criteria: false, summary: false,
};

/** Joins a multi-select value, dropping its "all" sentinel. */
const joinCodes = (value: string | string[] | undefined, allValue: string) =>
  (Array.isArray(value) ? value : value ? [value] : [])
    .filter((code) => code && code !== allValue)
    .join(",");

const parseCriterion = (value: string): number | undefined =>
  value.trim() === "" ? undefined : parseInt(value, 10);

const TransferTargetsScreen: React.FC<Props> = ({ navigation }) => {
  const {
    colours,
    showBisacFilter,
    showGeographicFilter,
    showDeiFilter,
    showItemTypeFilter,
    allowSimultaneousPanelExpansion,
  } = useTheme();
  const themedStyles = useMemo(() => styles(colours), [colours]);
  const flatListRef = useRef<FlatList>(null);
  const isFocused = useIsFocused();
  const { serverlessUrl } = useSettings();

  // Library / collection scope: shared with Targets and Cultivate through the analyze defaults.
  // Filter selections are shared with Cultivate and the other filter-enabled screens.
  const { getAnalyzeDefaults, patchAnalyzeDefaults } = usePreferences();
  const analyzeDefaults = getAnalyzeDefaults();
  const libraryCode = analyzeDefaults?.libraryCode || "";
  const collectionCode = analyzeDefaults?.collectionCode || "ALL";
  const bisacCode = analyzeDefaults?.bisacCode || DEFAULT_BISAC_CODE;
  const geoCode = analyzeDefaults?.geoCode || DEFAULT_GEO_CODE;
  const deiCode = analyzeDefaults?.deiCode || DEFAULT_DEI_CODE;
  const itemTypeCode = analyzeDefaults?.itemTypeCode || DEFAULT_ITEM_TYPE_CODE;
  const notAvailableAt = analyzeDefaults?.notAvailableAt ?? EMPTY_LOCATIONS;
  const neverBorrowedAt = analyzeDefaults?.neverBorrowedAt ?? EMPTY_LOCATIONS;
  const [isLibraryCollectionBypassed, setIsLibraryCollectionBypassed] = useState(false);
  const [isDestinationBypassed, setIsDestinationBypassed] = useState(false);

  const updateDefaults = (patch: Record<string, string | string[]>) => patchAnalyzeDefaults(patch);

  // Transfer criteria (months / counts as strings, like CultivateScreen).
  const [criteria, setCriteria] = useState<TransferCriteria>(DEFAULT_CRITERIA);
  // Item statuses to include (empty = all), chosen in the From panel.
  const [statusCodes, setStatusCodes] = useState<string[]>([]);
  const criteriaLoaded = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(CRITERIA_STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw) as Partial<TransferCriteria> & {
          statusFilterEnabled?: boolean;
          statusType?: string[];
        };
        setCriteria((previous) => {
          const next = { ...previous };
          (Object.keys(DEFAULT_CRITERIA) as (keyof TransferCriteria)[]).forEach((key) => {
            if (typeof saved[key] === "string") next[key] = saved[key] as string;
          });
          return next;
        });
        // statusFilterEnabled: saved by earlier versions, which had a separate on/off toggle.
        if (saved.statusFilterEnabled !== false) setStatusCodes(normalizeStatuses(saved.statusType));
      })
      .catch((error) => console.warn("[TransferTargets] Could not load saved criteria:", error))
      .finally(() => { criteriaLoaded.current = true; });
  }, []);

  useEffect(() => {
    if (!criteriaLoaded.current) return;
    const payload = JSON.stringify({ ...criteria, statusType: statusCodes });
    AsyncStorage.setItem(CRITERIA_STORAGE_KEY, payload).catch((error) =>
      console.warn("[TransferTargets] Could not save criteria:", error));
  }, [criteria, statusCodes]);

  const setCriterion = (key: keyof TransferCriteria) => (value: string) =>
    setCriteria((previous) => (previous[key] === value ? previous : { ...previous, [key]: value }));

  // A filter applies only while it is shown (Settings) and the panel is not bypassed.
  const applies = (shown: boolean) => shown && !isLibraryCollectionBypassed;
  const effectiveBisac = applies(showBisacFilter) ? joinCodes(bisacCode, "ALL_BISAC") : "";
  const effectiveGeo = applies(showGeographicFilter) ? joinCodes(geoCode, "ALL_GEO") : "";
  const effectiveDei = applies(showDeiFilter) ? joinCodes(deiCode, "ALL_DEI") : "";
  const effectiveItemType = applies(showItemTypeFilter) ? joinCodes(itemTypeCode, "ALL_ITEM_TYPES") : "";
  // The destination has its own panel (always shown here) and its own bypass.
  const effectiveNotAvailableAt = isDestinationBypassed ? EMPTY_LOCATIONS : notAvailableAt;
  const effectiveNeverBorrowedAt = isDestinationBypassed ? EMPTY_LOCATIONS : neverBorrowedAt;
  const excludedLibraries = joinCodes(effectiveNotAvailableAt, "NONE");
  const excludedPreviousLibraries = joinCodes(effectiveNeverBorrowedAt, "NONE");
  const effectiveStatuses = applies(true) ? statusCodes : EMPTY_LOCATIONS;

  // One parameter set drives the summary counts and the crops saved from it.
  const params = useMemo<ResultsParams>(() => ({
    mode: "transfer",
    libraryCode: isLibraryCollectionBypassed ? undefined : processLibraryCode(libraryCode),
    collectionCode: isLibraryCollectionBypassed ? undefined : processCollectionCode(collectionCode),
    bisac: effectiveBisac || undefined,
    geography: effectiveGeo || undefined,
    dei: effectiveDei || undefined,
    itemType: effectiveItemType || undefined,
    excludedLibraries: excludedLibraries || undefined,
    excludedPreviousLibraries: excludedPreviousLibraries || undefined,
    ...(effectiveStatuses.length ? { status: effectiveStatuses } : {}),
    minCharges: parseCriterion(criteria.minCharges),
    maxCharges: parseCriterion(criteria.maxCharges),
    inactiveMonths: parseCriterion(criteria.inactiveMonths),
    maxInactiveMonths: parseCriterion(criteria.maxInactiveMonths),
    createdMonths: parseCriterion(criteria.createdMonths),
    maxCreatedMonths: parseCriterion(criteria.maxCreatedMonths),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [
    isLibraryCollectionBypassed, JSON.stringify(libraryCode), JSON.stringify(collectionCode),
    effectiveBisac, effectiveGeo, effectiveDei, effectiveItemType, excludedLibraries,
    excludedPreviousLibraries, effectiveStatuses, criteria,
  ]);

  const transferData = useTransferTargetsData(params, isFocused);
  // Counts for the collapsed panels; hidden while the data on show is for older choices.
  const currentTotals = transferData.data && !transferData.stale ? transferData.data.totals : null;

  // Clear: reset every slider. Status is cleared with the other filters in the From panel.
  const hasCriteriaValues =
    (Object.keys(CLEARED_CRITERIA) as (keyof TransferCriteria)[]).some(
      (key) => (criteria[key] || CLEARED_CRITERIA[key]) !== CLEARED_CRITERIA[key],
    );
  // No criteria set: every item in scope counts, which new users don't expect.
  const noCriteria = (Object.keys(CLEARED_CRITERIA) as (keyof TransferCriteria)[]).every(
    (key) => (criteria[key] || CLEARED_CRITERIA[key]) === CLEARED_CRITERIA[key],
  );

  // One-line intro, dismissible and remembered.
  const [introDismissed, setIntroDismissed] = useState(true);
  useEffect(() => {
    AsyncStorage.getItem(INTRO_DISMISSED_KEY)
      .then((value) => setIntroDismissed(value === "true"))
      .catch(() => setIntroDismissed(false));
  }, []);
  const dismissIntro = () => {
    setIntroDismissed(true);
    AsyncStorage.setItem(INTRO_DISMISSED_KEY, "true").catch((error) =>
      console.warn("[TransferTargets] Could not save intro state:", error));
  };

  const [snapNotice, setSnapNotice] = useState<{ tone: "info" | "warning"; text: string } | null>(null);
  // Which target is being fetched, and which one the sliders currently match.
  const [snapLoading, setSnapLoading] = useState<number | null>(null);
  const [snapped, setSnapped] = useState<{ target: number; criteriaKey: string } | null>(null);
  const criteriaKey = JSON.stringify(criteria);
  const activeSnapTarget = snapped && snapped.criteriaKey === criteriaKey ? snapped.target : null;
  const snapRequest = useRef(0);

  const handleClearCriteria = useCallback(() => {
    snapRequest.current += 1;
    setSnapLoading(null);
    setSnapped(null);
    setCriteria(CLEARED_CRITERIA);
    setSnapNotice(null);
  }, []);

  // Snap: ask the server for age / use / activity values that match about
  // `target` items in the current scope, favouring items that were borrowed
  // a lot and have been quiet the longest.
  const handleSnap = useCallback(async (target: number) => {
    if (!serverlessUrl) return;
    const request = ++snapRequest.current;
    setSnapLoading(target);
    setSnapNotice({ tone: "info", text: `Finding criteria for about ${target.toLocaleString()} items…` });
    try {
      const { suggestion, totalItems } = await fetchTransferSuggestion(serverlessUrl, params, target);
      if (request !== snapRequest.current) return;
      if (!suggestion) {
        setSnapNotice({
          tone: "warning",
          text: `None of the ${totalItems.toLocaleString()} items in scope are at least a year old, borrowed 3+ times and quiet for 6+ months, so there is nothing to snap to. Widen the library or collection selection.`,
        });
        return;
      }
      const next: TransferCriteria = {
        createdMonths: String(suggestion.createdMonths),
        maxCreatedMonths: "",
        minCharges: String(suggestion.minCharges),
        maxCharges: "",
        inactiveMonths: String(suggestion.inactiveMonths),
        maxInactiveMonths: "",
      };
      setCriteria(next);
      setSnapped({ target, criteriaKey: JSON.stringify(next) });
      const off = Math.abs(suggestion.matchingItems - target) > target * 0.2;
      setSnapNotice({
        tone: off ? "warning" : "info",
        text: off
          ? `Closest match is ${suggestion.matchingItems.toLocaleString()} items: this scope has too few (or too many similar) candidates to land nearer ${target.toLocaleString()}.`
          : `Snapped to ${suggestion.matchingItems.toLocaleString()} items: the most-borrowed, longest-quiet items in this scope.`,
      });
    } catch (error) {
      if (request !== snapRequest.current) return;
      console.error("[TransferTargets] Snap failed:", error);
      setSnapNotice({ tone: "warning", text: "Could not work out criteria for this scope. Try again." });
    } finally {
      if (request === snapRequest.current) setSnapLoading(null);
    }
  }, [serverlessUrl, params]);
  const scopeKey = JSON.stringify([serverlessUrl, params.libraryCode, params.collectionCode]);

  const [settingsVisible, setSettingsVisible] = useState(false);
  // Panels follow the "Allow simultaneous panel expansion" setting, as in Cultivate.
  const [expandedPanels, setExpandedPanels] = useState<Record<PanelKey, boolean>>({
    ...ALL_COLLAPSED,
    criteria: true,
    summary: true,
  });
  const setPanelExpanded = useCallback((panel: PanelKey, expanded: boolean) => {
    setExpandedPanels((previous) => {
      if (expanded && !allowSimultaneousPanelExpansion) {
        return { ...ALL_COLLAPSED, [panel]: true };
      }
      return { ...previous, [panel]: expanded };
    });
  }, [allowSimultaneousPanelExpansion]);
  useEffect(() => {
    if (allowSimultaneousPanelExpansion) return;
    // Keep only one panel open when the setting is switched off.
    setExpandedPanels((previous) => {
      const open = (["summary", "criteria", "destination", "libraryCollection"] as PanelKey[]).find((key) => previous[key]);
      return { ...ALL_COLLAPSED, ...(open ? { [open]: true } : {}) };
    });
  }, [allowSimultaneousPanelExpansion]);
  const [scrollEnabled, setScrollEnabled] = useState(true);

  const handleOpenHelp = useCallback(() => {
    const url = "https://collectionparadisewiki.onrender.com/docs/analysis/transfer-targets-screen";
    if (Platform.OS === "web") {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    void Linking.openURL(url).catch((error) => console.warn("[TransferTargets] Failed to open help:", error));
  }, []);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <View style={{ flexDirection: "row", alignItems: "center", marginRight: 12, gap: 8 }}>
          <IconButton icon="help-circle-outline" variant="ghost" size="sm"
            accessibilityLabel="Open transfer planner help" onPress={handleOpenHelp} />
          <IconButton icon="settings-outline" variant="ghost" size="sm"
            accessibilityLabel="Open transfer planner settings" onPress={() => setSettingsVisible(true)} />
        </View>
      ),
    });
  }, [navigation, handleOpenHelp]);

  useEffect(() => {
    const listener = Keyboard.addListener("keyboardDidHide", () => {
      flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
    });
    return () => listener.remove();
  }, []);

  const sections = [
    ...(introDismissed ? [] : [{
      key: "intro",
      render: () => (
        <View style={themedStyles.intro} accessibilityRole="summary">
          <Ionicons name="swap-horizontal-outline" size={18} color={colours.primary} />
          <Text style={themedStyles.introText}>
            Build a transfer plan: choose where items come from and, if you know it, where they're going.
            Then set which items qualify and save them as a crop to act on.
          </Text>
          <IconButton icon="close" variant="ghost" size="sm" accessibilityLabel="Dismiss transfer planner introduction"
            onPress={dismissIntro} />
        </View>
      ),
    }]),
    {
      key: "libraryCollectionPanel",
      render: () => (
        <LibraryCollectionSelector
          expanded={expandedPanels.libraryCollection}
          onExpandedChange={(expanded: boolean) => setPanelExpanded("libraryCollection", expanded)}
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          onLibraryChange={(code: string | string[]) => updateDefaults({ libraryCode: code })}
          onCollectionChange={(code: string | string[]) => updateDefaults({ collectionCode: code })}
          onBypassChange={(bypass: boolean) => setIsLibraryCollectionBypassed(bypass)}
          bisacCode={bisacCode}
          onBisacChange={(code: string | string[]) => updateDefaults({ bisacCode: code })}
          geoCode={geoCode}
          onGeoChange={(code: string | string[]) => updateDefaults({ geoCode: code })}
          deiCode={deiCode}
          onDeiChange={(code: string | string[]) => updateDefaults({ deiCode: code })}
          itemTypeCode={itemTypeCode}
          onItemTypeChange={(code: string | string[]) => updateDefaults({ itemTypeCode: code })}
          statusCodes={statusCodes}
          onStatusChange={setStatusCodes}
          isLibraryCollectionBypassed={isLibraryCollectionBypassed}
          panelTitle="1. From"
        />
      ),
    },
    {
      key: "destinationPanel",
      render: () => (
        <TransferDestinationPanel
          notAvailableAt={notAvailableAt}
          onNotAvailableAtChange={(codes) => patchAnalyzeDefaults({ notAvailableAt: codes })}
          neverBorrowedAt={neverBorrowedAt}
          onNeverBorrowedAtChange={(codes) => patchAnalyzeDefaults({ neverBorrowedAt: codes })}
          bypassed={isDestinationBypassed}
          onBypassChange={setIsDestinationBypassed}
          itemsLeft={currentTotals?.totalItems ?? null}
          expanded={expandedPanels.destination}
          onExpandedChange={(expanded) => setPanelExpanded("destination", expanded)}
        />
      ),
    },
    {
      key: "transferCriteriaPanel",
      render: () => (
        <Panel
          collapsible
          title="3. Which items"
          summary={
            // Expanded, the panel already says "Found N items".
            !expandedPanels.criteria && currentTotals
              ? `${describeCriteria(criteria)} · ${currentTotals.matchingItems.toLocaleString()} items left`
              : describeCriteria(criteria)
          }
          expanded={expandedPanels.criteria}
          onExpandedChange={(expanded) => setPanelExpanded("criteria", expanded)}
          headerActions={
            <View style={themedStyles.headerActions}>
              <View style={themedStyles.snapLabel}>
                <Ionicons name="magnet-outline" size={14} color={colours.textSecondary} />
                <Text style={themedStyles.snapLabelText}>Snap to</Text>
              </View>
              <ButtonGroup>
                {SNAP_TARGETS.map((target) => (
                  <Chip
                    key={target}
                    label={snapLoading === target ? "…" : target.toLocaleString()}
                    selected={activeSnapTarget === target}
                    disabled={snapLoading !== null || !serverlessUrl}
                    onPress={() => handleSnap(target)}
                    accessibilityLabel={`Snap sliders to about ${target.toLocaleString()} transfer candidates`}
                  />
                ))}
              </ButtonGroup>
              <IconButton
                icon="close"
                accessibilityLabel="Clear transfer criteria"
                size="sm"
                variant="ghost"
                onPress={handleClearCriteria}
                disabled={!hasCriteriaValues}
              />
            </View>
          }
        >
          {noCriteria && !snapNotice ? (
            <Text style={themedStyles.snapNotice} accessibilityLiveRegion="polite">
              No criteria set, so every item in scope counts. Move the sliders or use Snap to.
            </Text>
          ) : null}
          {snapNotice ? (
            <Text
              style={[themedStyles.snapNotice, snapNotice.tone === "warning" && themedStyles.snapNoticeWarning]}
              accessibilityLiveRegion="polite"
            >
              {snapNotice.text}
            </Text>
          ) : null}
          <TransferFilterInputs
            createdMonths={criteria.createdMonths}
            onCreatedMonthsChange={setCriterion("createdMonths")}
            maxCreatedMonths={criteria.maxCreatedMonths}
            onMaxCreatedMonthsChange={setCriterion("maxCreatedMonths")}
            minCharges={criteria.minCharges}
            onMinChargesChange={setCriterion("minCharges")}
            maxCharges={criteria.maxCharges}
            onMaxChargesChange={setCriterion("maxCharges")}
            inactiveMonths={criteria.inactiveMonths}
            onInactiveMonthsChange={setCriterion("inactiveMonths")}
            maxInactiveMonths={criteria.maxInactiveMonths}
            onMaxInactiveMonthsChange={setCriterion("maxInactiveMonths")}
            libraryCode={libraryCode}
            collectionCode={collectionCode}
            bisac={effectiveBisac}
            dei={effectiveDei}
            itemType={effectiveItemType}
            geography={effectiveGeo}
            notAvailableAt={effectiveNotAvailableAt}
            neverBorrowedAt={effectiveNeverBorrowedAt}
            statusType={effectiveStatuses as FindStatusType[]}
            hideStatusFilter
            isLibraryCollectionBypassed={isLibraryCollectionBypassed}
            isAuthorTitleBypassed
            onScrollDisable={() => setScrollEnabled(false)}
            onScrollEnable={() => setScrollEnabled(true)}
          />
        </Panel>
      ),
    },
    {
      key: "transferSummary",
      render: () => (
        <TransferSummaryPanel
          state={transferData}
          params={params}
          criteria={criteria}
          scopeKey={scopeKey}
          expanded={expandedPanels.summary}
          onExpandedChange={(expanded) => setPanelExpanded("summary", expanded)}
        />
      ),
    },
  ];

  return (
    <View style={themedStyles.container}>
      <FlatList
        ref={flatListRef}
        data={sections}
        keyExtractor={(item) => item.key}
        renderItem={({ item }) => <View style={themedStyles.section}>{item.render()}</View>}
        contentContainerStyle={themedStyles.content}
        keyboardShouldPersistTaps="handled"
        scrollEnabled={scrollEnabled}
      />
      <CultivateSettings
        modalVisible={settingsVisible}
        setModalVisible={setSettingsVisible}
        showFloatingButton={false}
        title="Transfer Planner Settings"
        subtitle="Choose which library and collection filters to show, panel expansion, and slider indicators. Not Available at and Never borrowed at are always shown here."
        hideExcludedLibrariesToggle
        hideStatusToggle
      />
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colours.background },
    content: { padding: 8, paddingBottom: 48 },
    section: { marginBottom: 8 },
    headerActions: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" },
    snapLabel: { flexDirection: "row", alignItems: "center", gap: 3 },
    snapLabelText: { fontSize: 12, color: colours.textSecondary },
    snapNotice: {
      fontSize: 12,
      color: colours.textSecondary,
      backgroundColor: colours.background,
      borderRadius: 6,
      paddingHorizontal: 10,
      paddingVertical: 6,
      marginBottom: 8,
    },
    snapNoticeWarning: { color: colours.warning },
    intro: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: colours.panelBackground,
      borderRadius: 8,
      borderLeftWidth: 4,
      borderLeftColor: colours.primary,
      paddingLeft: 12,
      paddingVertical: 6,
    },
    introText: { flex: 1, fontSize: 13, color: colours.text },
  });

export default TransferTargetsScreen;
