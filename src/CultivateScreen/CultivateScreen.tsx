import React, {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useMemo,
  useCallback,
} from "react";
import {
  StyleSheet,
  StatusBar,
  FlatList,
  Platform,
  ToastAndroid,
  Alert,
  View,
  Linking,
} from "react-native";
import type { StackNavigationProp } from "@react-navigation/stack";
import { RouteProp } from "@react-navigation/native";
import { CompositeNavigationProp } from "@react-navigation/native";
import { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import {
  RootStackParamList,
  TabParamList,
  WeedType,
} from "../types/types";

import LibraryCollectionSelector from "../components/LibraryCollectionSelector";
import AuthorTitleSelector from "../components/AuthorTitleSelector";
import CultivateFilter from "./CultivateFilter";
import SearchPanel from "./SearchPanel";
import { buildSummary } from "./cultivateUtils";
import {
  addFilter,
  DEFAULT_WEEDING_FILTERS,
  fromSavedCultivation,
  removeFilter,
  toSavedFields,
  updateFilter,
  WeedingFilter,
  WeedingMatch,
} from "./weedingFilters";
import { FindStatusType } from "../api/find";

import { usePreferences } from "../context/CultivatePreferences";
import { useGarden } from "../context/garden/GardenContext";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import CultivateSettings from "./CultivateSettings";

import OnboardingTooltip from "../components/OnboardingTooltip";
import { IconButton } from "../components/Button";
import { normalizeStatuses } from "../constants/itemStatuses";
import { useOnboarding } from "../hooks/useOnboarding";
import { guideDocUrl } from "../config/links";

type CultivatePanelKey =
  | "libraryCollection"
  | "authorTitle"
  | "filter"
  | "searchResults";

const CULTIVATE_PANEL_KEYS: CultivatePanelKey[] = [
  "libraryCollection",
  "authorTitle",
  "filter",
  "searchResults",
];

const createPanelExpansionState = (
  expandedPanel: CultivatePanelKey | null,
): Record<CultivatePanelKey, boolean> => ({
  libraryCollection: expandedPanel === "libraryCollection",
  authorTitle: expandedPanel === "authorTitle",
  filter: expandedPanel === "filter",
  searchResults: expandedPanel === "searchResults",
});

// Update the navigation type
type CultivateScreenNavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<TabParamList, "Weed">,
  StackNavigationProp<RootStackParamList>
>;

interface CultivateScreenProps {
  navigation: CultivateScreenNavigationProp;
  route: RouteProp<TabParamList, "Cultivate">;
}

const EMPTY_LOCATIONS: string[] = [];
const NO_STATUSES: FindStatusType[] = [];
const NO_FILTERS: WeedingFilter[] = [];

const CultivateScreen: React.FC<CultivateScreenProps> = ({
  navigation,
  route,
}) => {
  // Track if we've already processed the route params
  const initializedFromParams = useRef<number | boolean>(false);
  const { editMode = false } = route.params || {};

  const [settingsModalVisible, setSettingsModalVisible] =
    useState<boolean>(false);
  const { colours, allowSimultaneousPanelExpansion } = useTheme();
  const [expandedPanels, setExpandedPanels] = useState<
    Record<CultivatePanelKey, boolean>
  >(() => createPanelExpansionState(null));
  const lastExpandedPanelRef = useRef<CultivatePanelKey | null>(null);

  const handlePanelExpandedChange = useCallback(
    (panel: CultivatePanelKey, expanded: boolean) => {
      if (expanded) {
        lastExpandedPanelRef.current = panel;
      }

      setExpandedPanels((previous) => {
        if (!expanded || allowSimultaneousPanelExpansion) {
          return { ...previous, [panel]: expanded };
        }

        return createPanelExpansionState(panel);
      });
    },
    [allowSimultaneousPanelExpansion],
  );

  useEffect(() => {
    if (allowSimultaneousPanelExpansion) {
      return;
    }

    setExpandedPanels((previous) => {
      const openPanels = CULTIVATE_PANEL_KEYS.filter(
        (panel) => previous[panel],
      );
      if (openPanels.length <= 1) {
        return previous;
      }

      const lastExpandedPanel = lastExpandedPanelRef.current;
      const panelToKeep =
        lastExpandedPanel && previous[lastExpandedPanel]
          ? lastExpandedPanel
          : openPanels[openPanels.length - 1];
      return createPanelExpansionState(panelToKeep);
    });
  }, [allowSimultaneousPanelExpansion]);

  // State for error and search criteria
  const [error, setError] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState<boolean>(false);

  // NEW: Add scroll control state
  const [isScrollDisabled, setIsScrollDisabled] = useState(false);
  const flatListRef = useRef<FlatList>(null);
  const [searchPanelAutoCollapseVersion, setSearchPanelAutoCollapseVersion] =
    useState(0);
  useEffect(() => {
    setExpandedPanels((previous) =>
      previous.searchResults
        ? { ...previous, searchResults: false }
        : previous,
    );
  }, [searchPanelAutoCollapseVersion]);
  const previousAllSelectionStateRef = useRef<{
    isAllLibraries: boolean;
    isAllCollections: boolean;
  } | null>(null);

  // Get context values including analyze defaults
  const {
    getAnalyzeDefaults,
    saveAnalyzeDefaults,
    patchAnalyzeDefaults,
    isPreferencesReady,
  } = usePreferences();

  const { saveCultivation } = useGarden();

  const handleOpenCultivateHelp = useCallback(() => {
    const url =
      guideDocUrl("cultivation/cultivate-screen");

    if (Platform.OS === "web") {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }

    void Linking.openURL(url).catch((error) => {
      console.warn("[CultivateScreen] Failed to open Cultivate help:", error);
    });
  }, []);

  // Use context values directly instead of local state - updated to handle arrays
  const analyzeDefaults = getAnalyzeDefaults();
  const libraryCode = analyzeDefaults?.libraryCode || ["ALL_LIBRARIES"]; // Default to array
  const collectionCode = analyzeDefaults?.collectionCode || ["ALL"]; // Default to array
  const bisacCode = analyzeDefaults?.bisacCode || ["ALL_BISAC"]; // Default to array
  const geoCode = analyzeDefaults?.geoCode || ["ALL_GEO"]; // Default to array
  const deiCode = (analyzeDefaults as any)?.deiCode || ["ALL_DEI"];
  const itemTypeCode =
    (analyzeDefaults as any)?.itemTypeCode || (["ALL_ITEM_TYPES"] as string[]);

  const isAllLibrariesSelection = (value: string | string[]) => {
    if (Array.isArray(value)) {
      return value.length === 0 || value.includes("ALL_LIBRARIES");
    }

    return value === "" || value === "ALL_LIBRARIES";
  };

  const isAllCollectionsSelection = (value: string | string[]) => {
    if (Array.isArray(value)) {
      return value.length === 0 || value.includes("ALL");
    }

    return value === "" || value === "ALL";
  };

  const isAllLibraries = isAllLibrariesSelection(libraryCode);
  const isAllCollections = isAllCollectionsSelection(collectionCode);

  useEffect(() => {
    const previous = previousAllSelectionStateRef.current;
    const current = {
      isAllLibraries,
      isAllCollections,
    };

    if (!previous) {
      previousAllSelectionStateRef.current = current;
      return;
    }

    const transitionedToAllLibraries =
      !previous.isAllLibraries && current.isAllLibraries;
    const transitionedToAllCollections =
      !previous.isAllCollections && current.isAllCollections;

    if (transitionedToAllLibraries || transitionedToAllCollections) {
      setSearchPanelAutoCollapseVersion((prev) => prev + 1);
    }

    previousAllSelectionStateRef.current = current;
  }, [isAllLibraries, isAllCollections]);

  const [filters, setFilters] = useState<WeedingFilter[]>(
    DEFAULT_WEEDING_FILTERS,
  );
  const [match, setMatch] = useState<WeedingMatch>("all");

  // Add search form state
  const [author, setAuthor] = useState(analyzeDefaults?.author || "");
  const [title, setTitle] = useState(analyzeDefaults?.title || "");
  const [subject, setSubject] = useState(
    (analyzeDefaults as any)?.subject || "",
  ); // NEW: Add subject state with safe access
  // Shared with other filter-enabled screens (e.g. TransferTargets) through the analyze defaults.
  const notAvailableAt = useMemo(
    () => analyzeDefaults?.notAvailableAt ?? EMPTY_LOCATIONS,
    [analyzeDefaults?.notAvailableAt],
  );
  const neverBorrowedAt = useMemo(
    () => analyzeDefaults?.neverBorrowedAt ?? EMPTY_LOCATIONS,
    [analyzeDefaults?.neverBorrowedAt],
  );
  const setNotAvailableAt = (codes: string[]) =>
    patchAnalyzeDefaults({ notAvailableAt: codes });
  const setNeverBorrowedAt = (codes: string[]) =>
    patchAnalyzeDefaults({ neverBorrowedAt: codes });

  // Status filter in the Library & Collection panel
  const panelStatusCodes = useMemo(
    () =>
      normalizeStatuses(analyzeDefaults?.statusCodes) as FindStatusType[],
    [analyzeDefaults?.statusCodes],
  );
  const setPanelStatusCodes = (codes: string[]) =>
    patchAnalyzeDefaults({ statusCodes: codes });

  // NEW: Add bypass state
  const [isBypassed, setIsBypassed] = useState(false);
  // NEW: Add filter bypass state
  const [isFiltersBypassed, setIsFiltersBypassed] = useState(false);
  // NEW: Add library/collection bypass state
  const [isLibraryCollectionBypassed, setIsLibraryCollectionBypassed] =
    useState(false);

  // Add effect to keep author/title/subject in sync with preferences
  useEffect(() => {
    const currentDefaults = getAnalyzeDefaults();
    if (currentDefaults) {
      if (currentDefaults.author !== author) {
        setAuthor(currentDefaults.author || "");
      }
      if (currentDefaults.title !== title) {
        setTitle(currentDefaults.title || "");
      }
      if ((currentDefaults as any).subject !== subject) {
        // NEW: Sync subject with safe access
        setSubject((currentDefaults as any).subject || "");
      }
    }
  }, [
    analyzeDefaults?.author,
    analyzeDefaults?.title,
    (analyzeDefaults as any)?.subject, // NEW: Safe access to subject
  ]);

  // Create wrapper functions for setting library and collection codes - updated for arrays
  const setLibraryCode = (code: string | string[]) => {
    // Save to context - store as array
    const currentDefaults = getAnalyzeDefaults();
    const safeDefaults = currentDefaults || {
      libraryCode: ["ALL_LIBRARIES"],
      collectionCode: ["ALL"],
      author: "",
      title: "",
    };

    // Ensure we always store as array
    const libraryCodeForStorage = Array.isArray(code) ? code : [code];

    saveAnalyzeDefaults({
      ...safeDefaults,
      libraryCode: libraryCodeForStorage,
    });
  };

  const setCollectionCode = (code: string | string[]) => {
    // Save to context - store as array
    const currentDefaults = getAnalyzeDefaults();
    const safeDefaults = currentDefaults || {
      libraryCode: ["ALL_LIBRARIES"],
      collectionCode: ["ALL"],
      author: "",
      title: "",
    };

    // Ensure we always store as array
    const collectionCodeForStorage = Array.isArray(code) ? code : [code];

    saveAnalyzeDefaults({
      ...safeDefaults,
      collectionCode: collectionCodeForStorage,
    });
  };

  const setBisacCode = (code: string | string[]) => {
    const currentDefaults = getAnalyzeDefaults();
    const safeDefaults = currentDefaults || {
      libraryCode: ["ALL_LIBRARIES"],
      collectionCode: ["ALL"],
      bisacCode: ["ALL_BISAC"],
      author: "",
      title: "",
    };
    const bisacCodeForStorage = Array.isArray(code) ? code : [code];
    saveAnalyzeDefaults({
      ...safeDefaults,
      bisacCode: bisacCodeForStorage,
    });
  };

  const setGeoCode = (code: string | string[]) => {
    const currentDefaults = getAnalyzeDefaults();
    const safeDefaults = currentDefaults || {
      libraryCode: ["ALL_LIBRARIES"],
      collectionCode: ["ALL"],
      bisacCode: ["ALL_BISAC"],
      geoCode: ["ALL_GEO"],
      author: "",
      title: "",
    };
    const geoCodeForStorage = Array.isArray(code) ? code : [code];
    saveAnalyzeDefaults({
      ...safeDefaults,
      geoCode: geoCodeForStorage,
    });
  };

  const setDeiCode = (code: string | string[]) => {
    const currentDefaults = getAnalyzeDefaults();
    const safeDefaults = currentDefaults || {
      libraryCode: ["ALL_LIBRARIES"],
      collectionCode: ["ALL"],
      author: "",
      title: "",
    };
    const deiCodeForStorage = Array.isArray(code) ? code : [code];
    saveAnalyzeDefaults({
      ...(safeDefaults as any),
      deiCode: deiCodeForStorage,
    } as any);
  };

  const setItemTypeCode = (code: string | string[]) => {
    const currentDefaults = getAnalyzeDefaults();
    const safeDefaults = currentDefaults || {
      libraryCode: ["ALL_LIBRARIES"],
      collectionCode: ["ALL"],
      author: "",
      title: "",
    };
    const itemTypeCodeForStorage = Array.isArray(code) ? code : [code];
    saveAnalyzeDefaults({
      ...(safeDefaults as any),
      itemTypeCode: itemTypeCodeForStorage,
    } as any);
  };

  // Handle author/title/subject parameter updates from AuthorTitleSelector
  const updateParameters = (
    newAuthor: string,
    newTitle: string,
    newSubject: string,
  ) => {
    // NEW: Add subject parameter
    // Update local state
    setAuthor(newAuthor);
    setTitle(newTitle);
    setSubject(newSubject); // NEW: Update subject state

    // Save to preferences
    const currentDefaults = getAnalyzeDefaults();
    const safeDefaults = currentDefaults || {
      libraryCode: "",
      collectionCode: "ALL",
      author: "",
      title: "",
    };
    saveAnalyzeDefaults({
      ...safeDefaults,
      author: newAuthor,
      title: newTitle,
      subject: newSubject, // NEW: Save subject
    } as any); // Use 'as any' to allow adding subject property
  };

  // NEW: Handle bypass changes
  const handleBypassChange = (
    bypassActive: boolean,
    searchAuthor: string,
    searchTitle: string,
    searchSubject: string, // NEW: Add subject parameter
  ) => {
    setIsBypassed(bypassActive);
    // When bypass state changes, we need to trigger statistics refresh in CultivateFilter
    // This will be handled by passing the bypass state and effective author/title/subject values
  };

  // NEW: Handle library/collection bypass changes
  const handleLibraryCollectionBypassChange = (
    bypassActive: boolean,
    searchLibraryCode: string | string[], // Updated to match the prop signature
    searchCollectionCode: string | string[], // Updated to support arrays for collections too
  ) => {
    setIsLibraryCollectionBypassed(bypassActive);
    // The bypass state will be used in searchParams and chart generation
  };

  const handleFilterClear = () => {
    setFilters(DEFAULT_WEEDING_FILTERS);
    setMatch("all");
    setIsFiltersBypassed(false);
    setSearchPanelAutoCollapseVersion((prev) => prev + 1);
  };

  // Applies a saved cultivation, or the route params of an older crop, to the panels.
  // Library, collection, author, title and subject keep their current values.
  const applyCultivation = (
    cultivation: Parameters<typeof fromSavedCultivation>[0],
  ) => {
    const { filters: savedFilters, match: savedMatch, statuses } =
      fromSavedCultivation(cultivation);
    setFilters(savedFilters);
    setMatch(savedMatch);
    if (statuses) setPanelStatusCodes(statuses);
  };

  // Handle route parameters
  useEffect(() => {
    const params = route.params;
    const currentNavId = params?.navId;

    if (
      params &&
      (initializedFromParams.current === false ||
        (currentNavId &&
          typeof initializedFromParams.current === "number" &&
          initializedFromParams.current !== currentNavId))
    ) {
      initializedFromParams.current = currentNavId || true;

      // Batch update with a slight delay
      setTimeout(() => {
        // Patched together: separate saves would overwrite each other
        patchAnalyzeDefaults({
          ...(params.searchLibraryCode && {
            libraryCode: [params.searchLibraryCode].flat(),
          }),
          ...(params.searchCollectionCode && {
            collectionCode: [params.searchCollectionCode].flat(),
          }),
        });

        const { initialFilterMode } = params;
        if (initialFilterMode) {
          applyCultivation({
            ...params,
            mode: initialFilterMode,
            transferStatusEnabled: Boolean(params.statusType),
          });
        }
      }, 50);
    }
  }, [route.params]);

  // Reset search criteria (local implementation)
  const handleResetSearch = () => {
    setFilters(DEFAULT_WEEDING_FILTERS);
    setMatch("all");
    patchAnalyzeDefaults({
      notAvailableAt: [],
      neverBorrowedAt: [],
      statusCodes: [],
    });
    setError(null);

    if (Platform.OS === "android") {
      ToastAndroid.show("Reset to defaults", ToastAndroid.SHORT);
    }
  };

  // Memoize the effective library and collection codes to prevent unnecessary re-renders
  const effectiveLibraryCode = useMemo(() => {
    if (isLibraryCollectionBypassed) return [];

    if (Array.isArray(libraryCode)) {
      const validCodes = libraryCode.filter(
        (code) => code !== "ALL_LIBRARIES" && code !== "",
      );
      return validCodes.length > 0 ? validCodes : [];
    }

    return libraryCode === "ALL_LIBRARIES" ? [] : [libraryCode];
  }, [libraryCode, isLibraryCollectionBypassed]);

  const effectiveCollectionCode = useMemo(() => {
    if (isLibraryCollectionBypassed) return [];

    if (Array.isArray(collectionCode)) {
      const validCodes = collectionCode.filter(
        (code) => code !== "ALL" && code !== "",
      );
      return validCodes.length > 0 ? validCodes : [];
    }

    return collectionCode === "ALL" ? [] : [collectionCode];
  }, [collectionCode, isLibraryCollectionBypassed]);

  // Memoize the effective author, title, and subject values
  const effectiveAuthor = useMemo(
    () => (isBypassed ? "" : author),
    [isBypassed, author],
  );
  const effectiveTitle = useMemo(
    () => (isBypassed ? "" : title),
    [isBypassed, title],
  );
  const effectiveSubject = useMemo(
    // NEW: Add subject memoization
    () => (isBypassed ? "" : subject),
    [isBypassed, subject],
  );

  const effectiveBisac = useMemo(() => {
    if (isLibraryCollectionBypassed) return "";
    const codes = Array.isArray(bisacCode)
      ? bisacCode.filter((c) => c !== "ALL_BISAC" && c !== "")
      : bisacCode !== "ALL_BISAC" && bisacCode !== ""
        ? [bisacCode as string]
        : [];
    return codes.join(",");
  }, [bisacCode, isLibraryCollectionBypassed]);

  const effectiveGeo = useMemo(() => {
    if (isLibraryCollectionBypassed) return "";
    const codes = Array.isArray(geoCode)
      ? geoCode.filter((c) => c !== "ALL_GEO" && c !== "")
      : geoCode !== "ALL_GEO" && geoCode !== ""
        ? [geoCode as string]
        : [];
    return codes.join(",");
  }, [geoCode, isLibraryCollectionBypassed]);

  const effectiveDei = useMemo(() => {
    if (isLibraryCollectionBypassed) return "";
    const codes = Array.isArray(deiCode)
      ? deiCode.filter((c) => c !== "ALL_DEI" && c !== "")
      : deiCode !== "ALL_DEI" && deiCode !== ""
        ? [deiCode as string]
        : [];
    return codes.join(",");
  }, [deiCode, isLibraryCollectionBypassed]);

  const effectiveItemType = useMemo(() => {
    if (isLibraryCollectionBypassed) return "";
    const codes = Array.isArray(itemTypeCode)
      ? itemTypeCode.filter((c) => c !== "ALL_ITEM_TYPES" && c !== "")
      : itemTypeCode !== "ALL_ITEM_TYPES" && itemTypeCode !== ""
        ? [itemTypeCode as string]
        : [];
    return codes.join(",");
  }, [itemTypeCode, isLibraryCollectionBypassed]);

  const effectiveNotAvailableAt = useMemo(
    () => (isLibraryCollectionBypassed ? [] : notAvailableAt),
    [isLibraryCollectionBypassed, notAvailableAt],
  );
  const effectiveNeverBorrowedAt = useMemo(
    () => (isLibraryCollectionBypassed ? [] : neverBorrowedAt),
    [isLibraryCollectionBypassed, neverBorrowedAt],
  );

  const effectiveStatuses = isLibraryCollectionBypassed
    ? NO_STATUSES
    : panelStatusCodes;

  // Saves the filters and statuses as chosen, even while bypassed. Library, collection,
  // author, title and subject are not part of a cultivation.
  const handleSaveCultivation = useCallback(
    (name: string): Promise<void> =>
      saveCultivation({ name, ...toSavedFields(filters, match, panelStatusCodes) }),
    [filters, match, panelStatusCodes, saveCultivation],
  );

  const cultivationSummary = buildSummary({
    id: "",
    name: "",
    savedAt: "",
    ...toSavedFields(filters, match, panelStatusCodes),
  });

  // Data for FlatList - updated to handle arrays
  const sections = [
    {
      key: "libraryCollectionPanel",
      render: () => {
        // libraryCode and collectionCode are now always arrays from context
        return (
          <LibraryCollectionSelector
            expanded={expandedPanels.libraryCollection}
            onExpandedChange={(expanded) =>
              handlePanelExpandedChange("libraryCollection", expanded)
            }
            libraryCode={libraryCode}
            collectionCode={collectionCode}
            onLibraryChange={setLibraryCode}
            onCollectionChange={setCollectionCode}
            bisacCode={bisacCode}
            onBisacChange={setBisacCode}
            geoCode={geoCode}
            onGeoChange={setGeoCode}
            deiCode={deiCode}
            onDeiChange={setDeiCode}
            itemTypeCode={itemTypeCode}
            onItemTypeChange={setItemTypeCode}
            notAvailableAt={notAvailableAt}
            onNotAvailableAtChange={setNotAvailableAt}
            neverBorrowedAt={neverBorrowedAt}
            onNeverBorrowedAtChange={setNeverBorrowedAt}
            statusCodes={panelStatusCodes}
            onStatusChange={setPanelStatusCodes}
            isLibraryCollectionBypassed={isLibraryCollectionBypassed}
            isEditMode={editMode}
            // NEW: Wire up the bypass change handler
            onBypassChange={handleLibraryCollectionBypassChange}
          />
        );
      },
    },
    {
      key: "searchForm",
      render: () => {
        // Convert codes for AuthorTitleSelector which expects strings
        const authorTitleLibraryCode = Array.isArray(libraryCode)
          ? libraryCode[0] || ""
          : libraryCode;
        const authorTitleCollectionCode = Array.isArray(collectionCode)
          ? collectionCode[0] || "ALL"
          : collectionCode;

        return (
          <AuthorTitleSelector
            expanded={expandedPanels.authorTitle}
            onExpandedChange={(expanded) =>
              handlePanelExpandedChange("authorTitle", expanded)
            }
            author={author}
            title={title}
            subject={subject} // NEW: Pass subject
            updateParameters={updateParameters}
            libraryCode={authorTitleLibraryCode}
            collectionCode={authorTitleCollectionCode}
            onBypassChange={handleBypassChange}
          />
        );
      },
    },
    {
      key: "cultivateFilter",
      render: () => {
        return (
          <CultivateFilter
            expanded={expandedPanels.filter}
            onExpandedChange={(expanded) =>
              handlePanelExpandedChange("filter", expanded)
            }
            filters={filters}
            match={match}
            onMatchChange={setMatch}
            // Dragging a whole range changes min and max in one go, so these build on the
            // latest value
            onAddFilter={(type: WeedType) =>
              setFilters((previous) => addFilter(previous, type, match))
            }
            onRemoveFilter={(type: WeedType) =>
              setFilters((previous) => removeFilter(previous, type))
            }
            onFilterChange={(type, patch) =>
              setFilters((previous) => updateFilter(previous, type, patch))
            }
            onClearFilters={handleFilterClear}
            isBypassed={isFiltersBypassed}
            onBypassChange={setIsFiltersBypassed}
            libraryCode={effectiveLibraryCode}
            collectionCode={effectiveCollectionCode}
            statuses={effectiveStatuses}
            author={effectiveAuthor}
            title={effectiveTitle}
            subject={effectiveSubject}
            bisac={effectiveBisac}
            geography={effectiveGeo}
            dei={effectiveDei}
            itemType={effectiveItemType}
            notAvailableAt={effectiveNotAvailableAt}
            neverBorrowedAt={effectiveNeverBorrowedAt}
            isPreferencesReady={isPreferencesReady}
            onScrollDisable={handleScrollDisable}
            onScrollEnable={handleScrollEnable}
            onSaveCultivation={handleSaveCultivation}
            cultivationSummary={cultivationSummary}
            onLoadCultivation={applyCultivation}
          />
        );
      },
    },
    {
      key: "searchPanel",
      render: () => {
        return (
          <SearchPanel
            expanded={expandedPanels.searchResults}
            onExpandedChange={(expanded) =>
              handlePanelExpandedChange("searchResults", expanded)
            }
            error={error}
            isSearching={isSearching}
            autoCollapseVersion={searchPanelAutoCollapseVersion}
            libraryCode={effectiveLibraryCode}
            collectionCode={effectiveCollectionCode}
            filters={isFiltersBypassed ? NO_FILTERS : filters}
            match={match}
            statusType={effectiveStatuses}
            author={effectiveAuthor}
            title={effectiveTitle}
            subject={effectiveSubject} // NEW: Pass subject parameter
            bisac={effectiveBisac} // BISAC filter
            geography={effectiveGeo} // Geography filter
            dei={effectiveDei}
            itemType={effectiveItemType}
            notAvailableAt={effectiveNotAvailableAt}
            neverBorrowedAt={effectiveNeverBorrowedAt}
            onResetSearch={handleResetSearch}
            fetchCheckoutHistoryOnSave={true}
          />
        );
      },
    },
  ];

  // NEW: Scroll control handlers
  const handleScrollDisable = () => {
    setIsScrollDisabled(true);
  };

  const handleScrollEnable = () => {
    setIsScrollDisabled(false);
  };

  // NEW: Use color scheme and themed colours
  const themedStyles = styles(colours);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            marginRight: 12,
          }}
        >
          <IconButton
            accessibilityLabel="Open cultivate help"
            size="sm"
            icon="help-circle-outline"
            variant="ghost"
            onPress={handleOpenCultivateHelp}
          />
          <IconButton
            accessibilityLabel="Open cultivate settings"
            size="sm"
            icon="settings-outline"
            variant="ghost"
            onPress={() => setSettingsModalVisible(true)}
          />
        </View>
      ),
    });
  }, [navigation, colours.text, handleOpenCultivateHelp]);

  const { showTooltip: showCultivateTooltip, markSeen: markCultivateSeen } =
    useOnboarding("cultivate");

  return (
    <View style={themedStyles.safeArea}>
      <FlatList
        ref={flatListRef}
        data={sections}
        keyExtractor={(item) => item.key}
        renderItem={({ item }) => item.render()}
        contentContainerStyle={themedStyles.flatListContent}
        // NEW: Control scroll behavior based on slider interaction
        scrollEnabled={!isScrollDisabled}
      />
      <OnboardingTooltip
        visible={showCultivateTooltip}
        title="Cultivate Your Collection"
        message="Set filters to find books by activity, age, or status — then save the results as a crop to work with in Harvest."
        iconName="funnel-outline"
        onDismiss={markCultivateSeen}
      />
      <CultivateSettings
        modalVisible={settingsModalVisible}
        setModalVisible={setSettingsModalVisible}
        showFloatingButton={false}
      />
    </View>
  );
};

const isWeb = Platform.OS === "web";

// Update styles to accept colours as a parameter
const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colours.background,
    },
    flatListContent: {
      paddingHorizontal: isWeb ? 12 : 8,
      paddingTop: 2,
      paddingBottom: 2,
    },
  });

export default CultivateScreen;
