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
  SavedCultivation,
} from "../types/types";

import LibraryCollectionSelector from "../components/LibraryCollectionSelector";
import AuthorTitleSelector from "../components/AuthorTitleSelector";
import CultivateFilter from "./CultivateFilter";
import SearchPanel from "./SearchPanel";
import { buildSummary } from "./cultivateUtils";
import { FindStatusType } from "../api/find";
import { SearchParams } from "../context/SavedCrops";
import { Item } from "../types/types";

import { usePreferences } from "../context/CultivatePreferences";
import { useGarden } from "../context/garden/GardenContext";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import CultivateSettings from "./CultivateSettings";

import OnboardingTooltip from "../components/OnboardingTooltip";
import { IconButton } from "../components/Button";
import { normalizeStatuses } from "../constants/itemStatuses";
import { useOnboarding } from "../hooks/useOnboarding";

type WeedType = "grubby" | "dead" | "tooold" | "doa";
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

export type CultivateScreenParams = {
  editMode?: boolean;
  listId?: string;
  searchParams?: SearchParams;
  listName?: string;
  items?: Item[];
  initialFilterMode?: "weeding" | "find" | "transfer";
  navId?: number;
  searchLibraryCode?: string | string[]; // Updated to support arrays
  searchCollectionCode?: string | string[];
  filterType?: "grubby" | "dead" | "tooold" | "doa";
  threshold?: string;
  maxThreshold?: string; // NEW: Add maxThreshold to route params
  inactiveMonths?: string;
  yearsOld?: string;
  createdYears?: string;
  statusType?: FindStatusType | FindStatusType[];
  inactiveWeeks?: string;
  minCharges?: string;
};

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

const CultivateScreen: React.FC<CultivateScreenProps> = ({
  navigation,
  route,
}) => {
  // Track if we've already processed the route params
  const initializedFromParams = useRef<number | boolean>(false);
  const { editMode = false } = route.params || {};

  const [settingsModalVisible, setSettingsModalVisible] =
    useState<boolean>(false);
  const { colours, allowSimultaneousPanelExpansion, showStatusFilter } =
    useTheme();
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
    currentMode,
    setCurrentMode,
    getAnalyzeDefaults,
    saveAnalyzeDefaults,
    patchAnalyzeDefaults,
    isPreferencesReady,
  } = usePreferences();

  const { saveCultivation } = useGarden();

  const handleOpenCultivateHelp = useCallback(() => {
    const url =
      "https://collectionparadisewiki.onrender.com/docs/cultivation/cultivate-screen";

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

  // Filter mode accessor and setter
  const filterMode = currentMode;
  const setFilterMode = (mode: "weeding" | "transfer" | "find") => {
    if (mode === currentMode) {
      return;
    }

    setCurrentMode(mode);
    setSearchPanelAutoCollapseVersion((prev) => prev + 1);
  };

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

  // Weeding filter states
  const [filterType, setFilterType] = useState<WeedType>("grubby");
  const [threshold, setThreshold] = useState<string>("0");
  const [maxThreshold, setMaxThreshold] = useState<string>("");
  const [inactiveMonths, setInactiveMonths] = useState<string>("0");
  // NEW: Add max inactive months for weeding dead filter
  const [maxWeedingInactiveMonths, setMaxWeedingInactiveMonths] =
    useState<string>("");
  const [yearsOld, setYearsOld] = useState<string>("0");
  // NEW: Add max years old for weeding tooold filter
  const [maxYearsOld, setMaxYearsOld] = useState<string>("");
  const [createdYears, setCreatedYears] = useState<string>("0");
  // NEW: Add max created years for weeding doa filter
  const [maxWeedingCreatedYears, setMaxWeedingCreatedYears] =
    useState<string>("");

  // Find filter states
  const [statusType, setStatusType] = useState<
    FindStatusType | FindStatusType[]
  >("missing");
  const [inactiveWeeks, setInactiveWeeks] = useState<string>("0");
  // NEW: Add max inactive weeks state for find filter
  const [maxInactiveWeeks, setMaxInactiveWeeks] = useState<string>("");

  // Transfer filter states
  const [minCharges, setMinCharges] = useState<string>("0");
  const [maxCharges, setMaxCharges] = useState<string>("");
  // Transfer age filter in months
  const [createdMonths, setCreatedMonths] = useState<string>("0");
  const [maxCreatedMonths, setMaxCreatedMonths] = useState<string>("");
  const [maxInactiveMonths, setMaxInactiveMonths] = useState<string>("");
  // Transfer status filter enabled flag (lifted from CultivateFilter)
  const [isTransferStatusFilterEnabled, setIsTransferStatusFilterEnabled] =
    useState<boolean>(false);
  // Independent status type for Transfer mode — does not share state with Find mode
  const [transferStatusType, setTransferStatusType] = useState<
    FindStatusType | FindStatusType[]
  >([]);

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

  // Optional Status filter in the Library & Collection panel. Status mode picks
  // statuses itself, so the panel's filter is neither shown nor applied there.
  const isPanelStatusActive = showStatusFilter && filterMode !== "find";
  const panelStatusCodes = useMemo(
    () =>
      normalizeStatuses(analyzeDefaults?.statusCodes) as FindStatusType[],
    [analyzeDefaults?.statusCodes],
  );
  const setPanelStatusCodes = (codes: string[]) =>
    patchAnalyzeDefaults({ statusCodes: codes });

  // Clear the choice when the filter is switched off in Settings
  const wasStatusFilterShown = useRef(showStatusFilter);
  useEffect(() => {
    if (wasStatusFilterShown.current && !showStatusFilter) {
      patchAnalyzeDefaults({ statusCodes: [] });
    }
    wasStatusFilterShown.current = showStatusFilter;
  }, [showStatusFilter]);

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

  // Reset all slider min/max values when the user changes library, collection, or author/title/subject.
  // The distribution data behind the sliders changes with the query parameters, so any previously
  // selected values would be invalid or misleading.
  const resetSliderValues = () => {
    // Weeding
    setThreshold("0");
    setMaxThreshold("");
    setInactiveMonths("0");
    setMaxWeedingInactiveMonths("");
    setYearsOld("0");
    setMaxYearsOld("");
    setCreatedYears("0");
    setMaxWeedingCreatedYears("");
    // Find
    setInactiveWeeks("0");
    setMaxInactiveWeeks("");
    // Transfer
    setMinCharges("0");
    setMaxCharges("");
    setCreatedMonths("0");
    setMaxCreatedMonths("");
    setMaxInactiveMonths("");
  };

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

  // NEW: Handle filter bypass changes
  const handleFilterBypassChange = (isBypassed: boolean) => {
    setIsFiltersBypassed(isBypassed);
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

  // NEW: Handle filter clear
  const handleFilterClear = () => {
    setIsFiltersBypassed(false);
    setSearchPanelAutoCollapseVersion((prev) => prev + 1);
    // Clear all filter values - this will trigger re-renders
  };

  // Handler for status type changes
  const handleStatusTypeChange = (type: FindStatusType | FindStatusType[]) => {
    setStatusType(type);
  };

  // Reset to default settings
  const handleResetToDefaults = () => {
    if (filterMode === "weeding") {
      setFilterType("grubby");
    } else if (filterMode === "find") {
      setStatusType("missing");
    }
    resetSliderValues();

    if (Platform.OS === "android") {
      ToastAndroid.show("Reset to defaults", ToastAndroid.SHORT);
    }
  };

  // Handle route parameters
  useEffect(() => {
    const currentNavId = route.params?.navId;

    if (
      route.params &&
      (initializedFromParams.current === false ||
        (currentNavId &&
          typeof initializedFromParams.current === "number" &&
          initializedFromParams.current !== currentNavId))
    ) {
      initializedFromParams.current = currentNavId || true;

      // First set the mode since it affects which library/collection gets used
      let targetMode = currentMode;
      if (route.params.initialFilterMode) {
        targetMode = route.params.initialFilterMode;
        setCurrentMode(targetMode);
      }

      // Batch update other parameters with a slight delay
      setTimeout(() => {
        if (!route.params) return;

        if (route.params.searchLibraryCode) {
          // Handle both string and array library codes
          setLibraryCode(route.params.searchLibraryCode);
        }

        if (route.params.searchCollectionCode) {
          setCollectionCode(route.params.searchCollectionCode);
        }

        // Set filter-specific parameters based on mode
        if (targetMode === "weeding") {
          if (route.params.filterType) setFilterType(route.params.filterType);
          if (route.params.threshold) setThreshold(route.params.threshold);
          if (route.params.maxThreshold)
            // NEW: Handle maxThreshold from route params
            setMaxThreshold(route.params.maxThreshold);
          if (route.params.inactiveMonths)
            setInactiveMonths(route.params.inactiveMonths);
          if (route.params.yearsOld) setYearsOld(route.params.yearsOld);
          if (route.params.createdYears)
            setCreatedYears(route.params.createdYears);
        } else if (targetMode === "find") {
          if (route.params.statusType) setStatusType(route.params.statusType);
          if (route.params.inactiveWeeks)
            setInactiveWeeks(route.params.inactiveWeeks);
        } else if (targetMode === "transfer") {
          if (route.params.minCharges) setMinCharges(route.params.minCharges);
          // NEW: Handle maxCharges from route params for transfer mode
          if (route.params.maxCharges) setMaxCharges(route.params.maxCharges);
          if (route.params.inactiveMonths)
            setInactiveMonths(route.params.inactiveMonths);
          if (route.params.createdYears)
            setCreatedYears(route.params.createdYears);
        }
      }, 50);
    }
  }, [route.params]);

  // Reset search criteria (local implementation)
  const handleResetSearch = () => {
    // Reset to default settings
    handleResetToDefaults();
    patchAnalyzeDefaults({
      notAvailableAt: [],
      neverBorrowedAt: [],
      statusCodes: [],
    });

    // Clear error state
    setError(null);

    // Reset specific filter values
    if (filterMode === "weeding") {
      setFilterType("grubby");
      setThreshold("0");
      setMaxThreshold("");
      setInactiveMonths("0");
      setYearsOld("0");
      setCreatedYears("0");
    } else if (filterMode === "find") {
      setStatusType("missing");
      setInactiveWeeks("0");
    } else {
      setMinCharges("0");
      setMaxCharges("");
      // NEW: Reset max range values for transfer mode
      setMaxCreatedMonths("");
      setMaxInactiveMonths("");
      setInactiveMonths("0");
      setCreatedMonths("0");
    }
  };

  // Construct searchParams based on filter mode - modified to handle arrays
  const getEffectiveLibraryCode = () => {
    if (isLibraryCollectionBypassed) return [];

    // libraryCode is now always an array from context
    if (Array.isArray(libraryCode)) {
      const validCodes = libraryCode.filter(
        (code) => code !== "ALL_LIBRARIES" && code !== "",
      );
      return validCodes.length > 0 ? validCodes : [];
    }

    return libraryCode === "ALL_LIBRARIES" ? [] : [libraryCode];
  };

  const getEffectiveCollectionCode = () => {
    if (isLibraryCollectionBypassed) return [];

    // collectionCode is now always an array from context
    if (Array.isArray(collectionCode)) {
      const validCodes = collectionCode.filter(
        (code) => code !== "ALL" && code !== "",
      );
      return validCodes.length > 0 ? validCodes : [];
    }

    return collectionCode === "ALL" ? [] : [collectionCode];
  };

  const searchParams =
    filterMode === "weeding"
      ? {
          // Use bypassed values for library/collection if bypassed
          libraryCode: getEffectiveLibraryCode(),
          collectionCode: getEffectiveCollectionCode(),
          filterType, // Always defined for weeding mode
          // Only include filter parameters if not bypassed
          ...(isFiltersBypassed
            ? {}
            : {
                threshold,
                maxThreshold,
                inactiveMonths,
                maxWeedingInactiveMonths,
                yearsOld,
                maxYearsOld,
                // NEW: For DOA, use createdYears as months directly
                ...(filterType === "doa" && {
                  createdMonths: createdYears,
                  maxCreatedMonths: maxWeedingCreatedYears,
                }),
                // For non-DOA filters, keep existing behavior
                ...(filterType !== "doa" && {
                  createdYears,
                  maxWeedingCreatedYears,
                }),
              }),
          author: isBypassed ? "" : author,
          title: isBypassed ? "" : title,
        }
      : filterMode === "find"
        ? {
            // Use bypassed values for library/collection if bypassed
            libraryCode: getEffectiveLibraryCode(),
            collectionCode: getEffectiveCollectionCode(),
            filterType: Array.isArray(statusType)
              ? statusType.length > 0
                ? statusType[0]
                : "missing"
              : statusType || "missing", // Ensure we always have a string filterType
            // Only include filter parameters if not bypassed
            ...(isFiltersBypassed
              ? {}
              : {
                  statusType,
                  inactiveWeeks,
                  maxInactiveWeeks,
                }),
            author: isBypassed ? "" : author,
            title: isBypassed ? "" : title,
          }
        : {
            // transfer mode
            // Use bypassed values for library/collection if bypassed
            libraryCode: getEffectiveLibraryCode(),
            collectionCode: getEffectiveCollectionCode(),
            filterType: "transfer", // Always defined for transfer mode
            // Only include filter parameters if not bypassed
            ...(isFiltersBypassed
              ? {}
              : {
                  minCharges,
                  maxCharges,
                  createdMonths,
                  maxCreatedMonths,
                  maxInactiveMonths,
                  inactiveMonths,
                }),
            author: isBypassed ? "" : author,
            title: isBypassed ? "" : title,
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

  const effectivePanelStatuses =
    isPanelStatusActive && !isLibraryCollectionBypassed
      ? panelStatusCodes
      : NO_STATUSES;
  // Transfers has one status filter: the panel's when shown, otherwise its own.
  const effectiveTransferStatuses = isPanelStatusActive
    ? effectivePanelStatuses
    : transferStatusType;

  // Save handler passed to SearchPanel — uses raw state values (not bypass-adjusted)
  const handleSaveFromSearchPanel = useCallback(
    async (name: string): Promise<void> => {
      // Scope fields (libraryCode, collectionCode, bisacCode, author, title, subject)
      // are intentionally excluded — cultivations only capture filter params.
      const commonFields = {
        name,
        mode: filterMode,
      } as const;

      let modeParams: Partial<
        Omit<SavedCultivation, "id" | "savedAt" | "name" | "mode">
      > = {};

      if (filterMode === "weeding") {
        switch (filterType) {
          case "grubby":
            modeParams = { filterType, threshold, maxThreshold };
            break;
          case "dead":
            modeParams = {
              filterType,
              inactiveMonths,
              maxWeedingInactiveMonths,
            };
            break;
          case "tooold":
            modeParams = {
              filterType,
              weedingCreatedMonths: yearsOld,
              maxWeedingCreatedMonths: maxYearsOld,
            };
            break;
          case "doa":
            modeParams = {
              filterType,
              weedingCreatedMonths: createdYears,
              maxWeedingCreatedMonths: maxWeedingCreatedYears,
            };
            break;
          default:
            modeParams = { filterType };
        }
      } else if (filterMode === "find") {
        modeParams = { statusType, inactiveWeeks, maxInactiveWeeks };
      } else if (filterMode === "transfer") {
        modeParams = {
          minCharges,
          maxCharges,
          createdMonths,
          maxCreatedMonths,
          inactiveMonths,
          maxInactiveMonths,
          ...(showStatusFilter
            ? panelStatusCodes.length > 0 && {
                transferStatusEnabled: true,
                statusType: panelStatusCodes,
              }
            : isTransferStatusFilterEnabled && {
                transferStatusEnabled: true,
                statusType: transferStatusType,
              }),
        };
      }

      await saveCultivation({ ...commonFields, ...modeParams });
    },
    [
      filterMode,
      filterType,
      threshold,
      maxThreshold,
      inactiveMonths,
      maxWeedingInactiveMonths,
      yearsOld,
      maxYearsOld,
      createdYears,
      maxWeedingCreatedYears,
      statusType,
      inactiveWeeks,
      maxInactiveWeeks,
      minCharges,
      maxCharges,
      createdMonths,
      maxCreatedMonths,
      maxInactiveMonths,
      isTransferStatusFilterEnabled,
      transferStatusType,
      showStatusFilter,
      panelStatusCodes,
      saveCultivation,
    ],
  );

  const cultivationSummary = buildSummary({
    id: "",
    name: "",
    savedAt: "",
    mode: filterMode,
    libraryCode,
    collectionCode,
    bisacCode,
    author,
    title,
    subject,
    filterType,
    threshold,
    maxThreshold,
    inactiveMonths,
    maxWeedingInactiveMonths,
    yearsOld,
    maxYearsOld,
    createdYears,
    maxWeedingCreatedYears,
    statusType:
      filterMode === "find"
        ? statusType
        : filterMode === "transfer"
          ? effectiveTransferStatuses
          : undefined, // like library and collection, not saved for weeding
    inactiveWeeks,
    maxInactiveWeeks,
    minCharges,
    maxCharges,
    createdMonths,
    maxCreatedMonths,
    maxInactiveMonths,
  } as SavedCultivation);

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
            statusCodes={isPanelStatusActive ? panelStatusCodes : undefined}
            onStatusChange={isPanelStatusActive ? setPanelStatusCodes : undefined}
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
            filterMode={filterMode}
            onFilterModeChange={setFilterMode}
            // Weeding props
            filterType={filterType}
            onFilterTypeChange={setFilterType}
            threshold={threshold}
            onThresholdChange={setThreshold}
            maxThreshold={maxThreshold}
            onMaxThresholdChange={setMaxThreshold}
            inactiveMonths={inactiveMonths}
            onInactiveMonthsChange={setInactiveMonths}
            // Weeding-specific max range parameters
            maxWeedingInactiveMonths={maxWeedingInactiveMonths}
            onMaxWeedingInactiveMonthsChange={setMaxWeedingInactiveMonths}
            yearsOld={yearsOld}
            onYearsOldChange={setYearsOld}
            maxYearsOld={maxYearsOld}
            onMaxYearsOldChange={setMaxYearsOld}
            createdYears={createdYears}
            onCreatedYearsChange={setCreatedYears}
            maxWeedingCreatedYears={maxWeedingCreatedYears}
            onMaxWeedingCreatedYearsChange={setMaxWeedingCreatedYears}
            // Find props
            statusType={statusType}
            onStatusTypeChange={handleStatusTypeChange}
            inactiveWeeks={inactiveWeeks}
            onInactiveWeeksChange={setInactiveWeeks}
            // NEW: Add max inactive weeks props for find filter
            maxInactiveWeeks={maxInactiveWeeks}
            onMaxInactiveWeeksChange={setMaxInactiveWeeks}
            // Transfer props
            minCharges={minCharges}
            onMinChargesChange={setMinCharges}
            maxCharges={maxCharges}
            onMaxChargesChange={setMaxCharges}
            // Transfer-specific max range parameters
            createdMonths={createdMonths}
            onCreatedMonthsChange={setCreatedMonths}
            maxCreatedMonths={maxCreatedMonths}
            onMaxCreatedMonthsChange={setMaxCreatedMonths}
            maxInactiveMonths={maxInactiveMonths}
            onMaxInactiveMonthsChange={setMaxInactiveMonths}
            // Transfer-specific status type (independent from Find's statusType)
            transferStatusType={effectiveTransferStatuses}
            onTransferStatusTypeChange={setTransferStatusType}
            // Status chosen in the Library & Collection panel
            panelStatuses={effectivePanelStatuses}
            isPanelStatusShown={isPanelStatusActive}
            // Common props - now pass full arrays for both library and collection codes
            libraryCode={libraryCode} // Keep as array
            collectionCode={collectionCode} // Keep as array
            // Pass effective author, title, and subject values (empty if bypassed)
            author={isBypassed ? "" : author}
            title={isBypassed ? "" : title}
            subject={isBypassed ? "" : subject} // NEW: Pass subject parameter
            bisac={effectiveBisac} // BISAC filter
            geography={effectiveGeo} // Geography filter
            dei={effectiveDei}
            itemType={effectiveItemType}
            notAvailableAt={effectiveNotAvailableAt}
            neverBorrowedAt={effectiveNeverBorrowedAt}
            // Pass bypass state to CultivateFilter
            isBypassed={isBypassed}
            isLibraryCollectionBypassed={isLibraryCollectionBypassed}
            // Add bypass and clear handlers
            onBypassChange={handleFilterBypassChange}
            onClearFilters={handleFilterClear}
            // NEW: Add scroll control handlers
            onScrollDisable={handleScrollDisable}
            onScrollEnable={handleScrollEnable}
            onSaveCultivation={handleSaveFromSearchPanel}
            cultivationSummary={cultivationSummary}
            onLoadCultivation={handleLoadCultivation}
            transferStatusFilterEnabled={isTransferStatusFilterEnabled}
            onTransferStatusFilterEnabledChange={
              setIsTransferStatusFilterEnabled
            }
            isPreferencesReady={isPreferencesReady}
          />
        );
      },
    },
    /*{
      key: "chartDisplay",
      render: () => {
        // Debug: Log the effective values being passed to chart wrapper
        const effectiveLibraryCode = isLibraryCollectionBypassed
          ? []
          : libraryCode;
        const effectiveCollectionCode = isLibraryCollectionBypassed
          ? ["ALL"]
          : collectionCode;
        const effectiveAuthor = isBypassed ? "" : author;
        const effectiveTitle = isBypassed ? "" : title;

        return (
          <CultivateChartWrapper
            libraryCode={effectiveLibraryCode} // Pass full array
            collectionCode={effectiveCollectionCode} // Pass full array
            filterMode={filterMode}
            // Pass empty/default values if filters are bypassed
            filterType={isFiltersBypassed ? "grubby" : filterType}
            threshold={isFiltersBypassed ? "0" : threshold}
            maxThreshold={isFiltersBypassed ? "" : maxThreshold}
            inactiveMonths={isFiltersBypassed ? "0" : inactiveMonths}
            yearsOld={isFiltersBypassed ? "0" : yearsOld}
            createdYears={isFiltersBypassed ? "0" : createdYears}
            statusType={isFiltersBypassed ? "missing" : statusType}
            inactiveWeeks={isFiltersBypassed ? "0" : inactiveWeeks}
            maxInactiveWeeks={isFiltersBypassed ? "" : maxInactiveWeeks}
            minCharges={isFiltersBypassed ? "0" : minCharges}
            maxCharges={isFiltersBypassed ? "" : maxCharges}
            maxWeedingInactiveMonths={
              isFiltersBypassed ? "" : maxWeedingInactiveMonths
            }
            maxYearsOld={isFiltersBypassed ? "" : maxYearsOld}
            maxWeedingCreatedYears={
              isFiltersBypassed ? "" : maxWeedingCreatedYears
            }
            maxCreatedYears={isFiltersBypassed ? "" : maxCreatedYears}
            maxInactiveMonths={isFiltersBypassed ? "" : maxInactiveMonths}
            author={effectiveAuthor}
            title={effectiveTitle}
            // NEW: Pass bypass states to CultivateChartWrapper
            isFiltersBypassed={isFiltersBypassed}
            isLibraryCollectionBypassed={isLibraryCollectionBypassed}
            isAuthorTitleBypassed={isBypassed}
          />
        );
      },
    },*/
    /*{
      key: "searchPanel2",
      render: () => (
        <PieChartPanel
          error={error}
          isSearching={isSearching}
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          filterType={filterType}
          searchParams={searchParams}
          onResetSearch={handleResetSearch}
          mode={filterMode}
        />
      ),
    },*/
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
            filterType={filterType}
            threshold={isFiltersBypassed ? "" : threshold}
            maxThreshold={isFiltersBypassed ? "" : maxThreshold}
            inactiveMonths={isFiltersBypassed ? "" : inactiveMonths}
            yearsOld={isFiltersBypassed ? "" : yearsOld}
            createdYears={isFiltersBypassed ? "" : createdYears}
            statusType={
              filterMode === "weeding"
                ? effectivePanelStatuses
                : filterMode === "transfer"
                  ? isFiltersBypassed && !isPanelStatusActive
                    ? NO_STATUSES
                    : effectiveTransferStatuses
                  : isFiltersBypassed
                    ? "missing"
                    : statusType
            }
            inactiveWeeks={isFiltersBypassed ? "" : inactiveWeeks}
            maxInactiveWeeks={isFiltersBypassed ? "" : maxInactiveWeeks}
            minCharges={isFiltersBypassed ? "" : minCharges}
            maxCharges={isFiltersBypassed ? "" : maxCharges}
            maxInactiveMonths={isFiltersBypassed ? "" : maxInactiveMonths}
            maxWeedingInactiveMonths={
              isFiltersBypassed ? "" : maxWeedingInactiveMonths
            }
            maxYearsOld={isFiltersBypassed ? "" : maxYearsOld}
            maxWeedingCreatedYears={
              isFiltersBypassed ? "" : maxWeedingCreatedYears
            }
            createdMonths={isFiltersBypassed ? "" : createdMonths}
            maxCreatedMonths={isFiltersBypassed ? "" : maxCreatedMonths}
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
            mode={filterMode}
            isFiltersBypassed={isFiltersBypassed}
            isLibraryCollectionBypassed={isLibraryCollectionBypassed}
            isAuthorTitleBypassed={isBypassed}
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

  // Handle loading a saved cultivation — applies all settings back to state
  const handleLoadCultivation = (c: SavedCultivation) => {
    // Mode — always restored
    setCurrentMode(c.mode);

    // Scope fields (libraryCode, collectionCode, bisacCode, author, title, subject)
    // are intentionally NOT restored. LibraryCollectionSelector and AuthorTitleSelector
    // retain their current values when a cultivation is loaded.

    // Mode-specific params
    if (c.mode === "weeding") {
      if (c.filterType) setFilterType(c.filterType as WeedType);
      switch (c.filterType) {
        case "grubby":
          if (c.threshold !== undefined) setThreshold(c.threshold);
          if (c.maxThreshold !== undefined) setMaxThreshold(c.maxThreshold);
          break;
        case "dead":
          if (c.inactiveMonths !== undefined)
            setInactiveMonths(c.inactiveMonths);
          if (c.maxWeedingInactiveMonths !== undefined)
            setMaxWeedingInactiveMonths(c.maxWeedingInactiveMonths);
          break;
        case "tooold": {
          // Prefer the canonical months field; fall back to legacy yearsOld for old saves
          const tooOldMin = c.weedingCreatedMonths ?? c.yearsOld;
          const tooOldMax = c.maxWeedingCreatedMonths ?? c.maxYearsOld;
          if (tooOldMin !== undefined) setYearsOld(tooOldMin);
          if (tooOldMax !== undefined) setMaxYearsOld(tooOldMax);
          break;
        }
        case "doa": {
          // Prefer the canonical months field; fall back to legacy createdYears for old saves
          const doaMin = c.weedingCreatedMonths ?? c.createdYears;
          const doaMax = c.maxWeedingCreatedMonths ?? c.maxWeedingCreatedYears;
          if (doaMin !== undefined) setCreatedYears(doaMin);
          if (doaMax !== undefined) setMaxWeedingCreatedYears(doaMax);
          break;
        }
        default:
          break;
      }
    } else if (c.mode === "find") {
      if (c.statusType !== undefined) setStatusType(c.statusType);
      if (c.inactiveWeeks !== undefined) setInactiveWeeks(c.inactiveWeeks);
      if (c.maxInactiveWeeks !== undefined)
        setMaxInactiveWeeks(c.maxInactiveWeeks);
    } else if (c.mode === "transfer") {
      // Update status filter state first so stats re-fetch with the correct status
      if (showStatusFilter) {
        // Status belongs to the Library & Collection panel: set it when the
        // cultivation has one, otherwise keep the panel's current choice.
        const savedStatuses = c.transferStatusEnabled
          ? normalizeStatuses(c.statusType)
          : [];
        if (savedStatuses.length > 0) setPanelStatusCodes(savedStatuses);
      } else {
        setIsTransferStatusFilterEnabled(c.transferStatusEnabled ?? false);
        if (c.transferStatusEnabled && c.statusType !== undefined) {
          setTransferStatusType(c.statusType);
        } else {
          // Clear any previously-loaded status so stats don't carry it over
          setTransferStatusType([]);
        }
      }
      // Then restore slider values
      if (c.minCharges !== undefined) setMinCharges(c.minCharges);
      if (c.maxCharges !== undefined) setMaxCharges(c.maxCharges);
      if (c.createdMonths !== undefined) setCreatedMonths(c.createdMonths);
      if (c.maxCreatedMonths !== undefined)
        setMaxCreatedMonths(c.maxCreatedMonths);
      if (c.maxInactiveMonths !== undefined)
        setMaxInactiveMonths(c.maxInactiveMonths);
      if (c.inactiveMonths !== undefined) setInactiveMonths(c.inactiveMonths);
    }
  };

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
