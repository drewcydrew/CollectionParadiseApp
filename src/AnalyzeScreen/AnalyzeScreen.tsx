import React, {
  useState,
  useEffect,
  useRef,
  useLayoutEffect,
  useCallback,
} from "react";
import {
  StyleSheet,
  FlatList,
  View,
  Keyboard,
  TouchableOpacity,
  Linking,
  Platform,
} from "react-native";
import type { StackNavigationProp } from "@react-navigation/stack";
import { RouteProp } from "@react-navigation/native";
import { CompositeNavigationProp } from "@react-navigation/native";
import { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { RootStackParamList, TabParamList } from "../types/types";

import AuthorTitleSelector from "../components/AuthorTitleSelector";
import LibraryCollectionSelector from "../components/LibraryCollectionSelector";
import { SearchParams } from "../context/SavedCrops";
import { Item } from "../types/types";
import { useTheme } from "../context/ThemeContext";
import { lightColours, darkColours } from "../styles/colours";
import AnalyzeChartContainer from "./AnalyzeChartContainer";
import {
  fetchDetailedChartData,
  fetchTopTitlesChartData,
  fetchTopAuthorsChartData,
} from "../api/chartData";
import {
  DEFAULT_TOP_TITLES_MONTHS,
  TopTitlesMonths,
} from "../components/Charts/ChartControlsShared";
import type { LibraryChartDataResponse } from "../api/analysis";
import {
  getAllCollectionGroups,
  getCollectionsInGroup,
} from "../utils/collectionGroupings";
import { getLibrariesInGroup } from "../utils/libraryGroupings";
import { usePreferences } from "../context/CultivatePreferences";
import { useSettings } from "../context/EndpointSettings";
import OnboardingTooltip from "../components/OnboardingTooltip";
import { useOnboarding } from "../hooks/useOnboarding";
import AnalyzeSettings from "./AnalyzeSettings";
import { Ionicons } from "@expo/vector-icons";

export type AnalyzeScreenParams = {
  editMode?: boolean;
  listId?: string;
  searchParams?: SearchParams;
  listName?: string;
  items?: Item[];
  navId?: number;
  searchLibraryCode?: string;
  searchCollectionCode?: string;
};

// Update the navigation type
type AnalyzeScreenNavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<TabParamList, "Analysis">,
  StackNavigationProp<RootStackParamList>
>;

interface AnalyzeScreenProps {
  navigation: AnalyzeScreenNavigationProp;
  route: RouteProp<TabParamList, "Analysis">;
}

const DEFAULT_LIBRARY_CODE: string[] = ["ALL_LIBRARIES"];
const DEFAULT_COLLECTION_CODE: string[] = ["ALL"];
const DEFAULT_BISAC_CODE: string[] = ["ALL_BISAC"];
const DEFAULT_GEO_CODE: string[] = ["ALL_GEO"];
const DEFAULT_DEI_CODE: string[] = ["ALL_DEI"];
const DEFAULT_ITEM_TYPE_CODE: string[] = ["ALL_ITEM_TYPES"];
const DEFAULT_EXCLUDED_LIBRARIES: string[] = ["NONE"];

const normalizeLocationExclusions = (codes: string[]): string[] =>
  [...new Set(
    codes
      .flatMap((value) => String(value ?? "").split(","))
      .map((value) => value.trim())
      .filter((value) => value && value !== "NONE"),
  )].sort();

const AnalyzeScreen: React.FC<AnalyzeScreenProps> = ({ navigation, route }) => {
  const { editMode = false } = route.params || {};

  const [settingsModalVisible, setSettingsModalVisible] =
    useState<boolean>(false);

  const handleOpenAnalyzeHelp = useCallback(() => {
    const url =
      "https://collectionparadisewiki.onrender.com/docs/analysis/analysis-screen";

    if (Platform.OS === "web") {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }

    void Linking.openURL(url).catch((error) => {
      console.warn("[AnalyzeScreen] Failed to open Analysis help:", error);
    });
  }, []);

  // FlatList ref for keyboard handling
  const flatListRef = useRef<FlatList>(null);

  // Use context for library and collection codes
  const { getAnalyzeDefaults, saveAnalyzeDefaults } = usePreferences();

  // Get settings context for serverless URL
  const { serverlessUrl } = useSettings();

  // Get current values from context
  const analyzeDefaults = getAnalyzeDefaults();
  const libraryCode = analyzeDefaults?.libraryCode || DEFAULT_LIBRARY_CODE;
  const collectionCode =
    analyzeDefaults?.collectionCode || DEFAULT_COLLECTION_CODE;
  const bisacCode = analyzeDefaults?.bisacCode || DEFAULT_BISAC_CODE;
  const geoCode = analyzeDefaults?.geoCode || DEFAULT_GEO_CODE;
  const deiCode = (analyzeDefaults as any)?.deiCode || DEFAULT_DEI_CODE;
  const itemTypeCode =
    (analyzeDefaults as any)?.itemTypeCode || DEFAULT_ITEM_TYPE_CODE;

  // Initialize author, title, and subject state from preferences
  const [author, setAuthor] = useState(analyzeDefaults?.author || "");
  const [title, setTitle] = useState(analyzeDefaults?.title || "");
  const [subject, setSubject] = useState(analyzeDefaults?.subject || "");
  const [notAvailableAt, setNotAvailableAt] = useState<string[]>([]);
  const [neverBorrowedAt, setNeverBorrowedAt] = useState<string[]>([]);

  // NEW: Add bypass state
  const [isBypassed, setIsBypassed] = useState(false);

  // NEW: Add library/collection bypass state
  const [isLibraryCollectionBypassed, setIsLibraryCollectionBypassed] =
    useState(false);

  // NEW: Add missing chart data state
  const [chartData, setChartData] = useState<LibraryChartDataResponse | null>(
    null,
  );
  const [chartLoading, setChartLoading] = useState<boolean>(false);
  const [chartError, setChartError] = useState<string | null>(null);
  const [loadingChartType, setLoadingChartType] = useState<string | null>(null);
  const chartDataCacheRef = useRef<Record<string, any>>({});
  const lastChartRequestRef = useRef<string>("");
  const chartRequestInFlightRef = useRef<Record<string, boolean>>({});

  // Handle keyboard dismiss to fix layout issues
  useEffect(() => {
    const keyboardDidHideListener = Keyboard.addListener(
      "keyboardDidHide",
      () => {
        // Force FlatList to recalculate layout when keyboard dismisses
        // This prevents the broken layout state with empty vertical space
        if (flatListRef.current) {
          flatListRef.current.scrollToOffset({ offset: 0, animated: false });
        }
      },
    );

    return () => {
      keyboardDidHideListener.remove();
    };
  }, []);

  const normalizeSelection = (value: string | string[]): string[] => {
    const values = Array.isArray(value) ? value : [value];
    return values
      .map((entry) => (entry ?? "").trim())
      .filter((entry) => entry.length > 0);
  };

  const areSelectionValuesEqual = (
    left: string | string[],
    right: string | string[],
  ): boolean => {
    const normalizedLeft = [...normalizeSelection(left)].sort();
    const normalizedRight = [...normalizeSelection(right)].sort();
    if (normalizedLeft.length !== normalizedRight.length) {
      return false;
    }
    return normalizedLeft.every(
      (value, index) => value === normalizedRight[index],
    );
  };

  const areTextValuesEqual = (left: string, right: string): boolean => {
    return left.trim() === right.trim();
  };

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
      if (currentDefaults.subject !== subject) {
        setSubject(currentDefaults.subject || "");
      }
    }
  }, [
    analyzeDefaults?.author,
    analyzeDefaults?.title,
    analyzeDefaults?.subject,
  ]);

  // Handle author/title/subject parameter updates from AuthorTitleSelector
  const updateParameters = (
    newAuthor: string,
    newTitle: string,
    newSubject: string, // Add subject parameter
  ) => {
    const normalizedAuthor = newAuthor.trim();
    const normalizedTitle = newTitle.trim();
    const normalizedSubject = newSubject.trim();

    if (
      areTextValuesEqual(normalizedAuthor, author) &&
      areTextValuesEqual(normalizedTitle, title) &&
      areTextValuesEqual(normalizedSubject, subject)
    ) {
      return;
    }

    // Update local state
    setAuthor(normalizedAuthor);
    setTitle(normalizedTitle);
    setSubject(normalizedSubject); // Update subject state

    // Save to preferences with extended type
    const currentDefaults = getAnalyzeDefaults();
    const safeDefaults = currentDefaults || {
      libraryCode: "",
      collectionCode: "ALL",
      author: "",
      title: "",
    };

    // Create extended defaults object with subject
    const extendedDefaults = {
      ...safeDefaults,
      author: normalizedAuthor,
      title: normalizedTitle,
      subject: normalizedSubject, // Add subject
    };

    // Save with type assertion to allow the subject property
    saveAnalyzeDefaults(extendedDefaults as any);
  };

  // Handle library/collection bypass changes - now handle array types
  const handleLibraryCollectionBypassChange = (
    bypassActive: boolean,
    searchLibraryCode: string | string[],
    searchCollectionCode: string | string[],
  ) => {
    setIsLibraryCollectionBypassed(bypassActive);

    // Immediately execute chart search with the provided parameters
    // If bypassed, searchLibraryCode and searchCollectionCode will be empty values
    executeChartSearchWithLibraryCollection(
      searchLibraryCode,
      searchCollectionCode,
      bypassActive,
    );
  };

  // Helper function to convert array to single string for chart API
  const getFirstValue = (value: string | string[]): string => {
    if (Array.isArray(value)) {
      return value.length > 0 ? value[0] : "";
    }
    return value || "";
  };

  // UPDATED: Helper function to handle collection groups for chart API - now properly handles arrays
  const processCollectionForChart = (
    collectionValue: string | string[],
  ): string | string[] | undefined => {
    // Handle arrays of collection codes
    if (Array.isArray(collectionValue)) {
      const validCodes = collectionValue.filter(
        (code) => code !== "ALL" && code !== "",
      );

      if (validCodes.length === 0 || collectionValue.includes("ALL")) {
        return undefined; // All collections
      }

      // Process each collection code (including groups)
      const processedCollections: string[] = [];

      validCodes.forEach((code) => {
        if (code.startsWith("GROUP_")) {
          const groupName = code.replace("GROUP_", "").replace(/_/g, " ");
          const collectionsInGroup = getCollectionsInGroup(groupName);
          processedCollections.push(...collectionsInGroup);
        } else {
          processedCollections.push(code);
        }
      });

      return processedCollections.length > 0 ? processedCollections : undefined;
    } else {
      // Single collection code (existing logic)
      const singleValue = collectionValue;

      if (!singleValue || singleValue === "ALL") {
        return undefined;
      } else if (singleValue.startsWith("GROUP_")) {
        const groupName = singleValue.replace("GROUP_", "").replace(/_/g, " ");
        const collectionsInGroup = getCollectionsInGroup(groupName);
        return collectionsInGroup.length > 0 ? collectionsInGroup : undefined;
      } else {
        return singleValue;
      }
    }
  };

  // UPDATED: Process library codes for chart API - now handles multiple libraries and groups
  const processLibraryForChart = (
    libraryValue: string | string[],
  ): string | string[] | undefined => {
    if (Array.isArray(libraryValue)) {
      // Filter out empty values and "ALL_LIBRARIES"
      const filtered = libraryValue.filter(
        (lib) => lib && lib.trim() !== "" && lib !== "ALL_LIBRARIES",
      );

      // If we filtered out everything or only had "ALL_LIBRARIES", return undefined for all libraries
      if (filtered.length === 0 || libraryValue.includes("ALL_LIBRARIES")) {
        return undefined; // This tells the API to include all libraries
      }

      // Expand any GROUP_* values into their constituent library codes
      const expanded: string[] = [];
      filtered.forEach((lib) => {
        if (lib.startsWith("GROUP_")) {
          const groupName = lib.replace("GROUP_", "").replace(/_/g, " ");
          expanded.push(...getLibrariesInGroup(groupName));
        } else {
          expanded.push(lib);
        }
      });

      return expanded.length === 1 ? expanded[0] : expanded;
    } else {
      // Handle single library code
      if (
        !libraryValue ||
        libraryValue.trim() === "" ||
        libraryValue === "ALL_LIBRARIES"
      ) {
        return undefined; // This tells the API to include all libraries
      }
      if (libraryValue.startsWith("GROUP_")) {
        const groupName = libraryValue.replace("GROUP_", "").replace(/_/g, " ");
        const libs = getLibrariesInGroup(groupName);
        return libs.length === 1 ? libs[0] : libs.length > 1 ? libs : undefined;
      }
      return libraryValue;
    }
  };

  // Modified: Simplified chart search function
  const executeChartSearchWithLibraryCollection = async (
    searchLibraryCode?: string | string[],
    searchCollectionCode?: string | string[],
    libraryCollectionBypassedOverride?: boolean,
  ) => {
    const libraryToUse =
      searchLibraryCode !== undefined
        ? searchLibraryCode
        : isLibraryCollectionBypassed
          ? ""
          : libraryCode;
    const collectionToUse =
      searchCollectionCode !== undefined
        ? searchCollectionCode
        : isLibraryCollectionBypassed
          ? "ALL"
          : collectionCode;
    const authorToUse = isBypassed ? "" : author;
    const titleToUse = isBypassed ? "" : title;
    const subjectToUse = isBypassed ? "" : subject;

    await executeChartSearchWithEffectiveParams(
      authorToUse,
      titleToUse,
      subjectToUse,
      libraryToUse,
      collectionToUse,
      libraryCollectionBypassedOverride,
    );
  };

  // Update existing executeChartSearch to use the new function with subject
  const executeChartSearch = async (
    searchAuthor?: string,
    searchTitle?: string,
    searchSubject?: string, // Add subject parameter
    bypassActive?: boolean,
  ) => {
    // Use current state values if not provided, respecting bypass state
    const authorToUse =
      searchAuthor !== undefined ? searchAuthor : isBypassed ? "" : author;
    const titleToUse =
      searchTitle !== undefined ? searchTitle : isBypassed ? "" : title;
    const subjectToUse =
      searchSubject !== undefined ? searchSubject : isBypassed ? "" : subject; // Add subject logic

    executeChartSearchWithEffectiveParams(
      authorToUse,
      titleToUse,
      subjectToUse,
    ); // Pass subject
  };

  // NEW: Handle bypass changes
  const handleBypassChange = (
    bypassActive: boolean,
    searchAuthor: string,
    searchTitle: string,
    searchSubject: string, // Add subject parameter
  ) => {
    setIsBypassed(bypassActive);

    // When bypassed, searchAuthor, searchTitle, and searchSubject will be empty strings
    // When not bypassed, they will contain the actual values
    const authorToUse = searchAuthor;
    const titleToUse = searchTitle;
    const subjectToUse = searchSubject; // Use provided subject

    // Update the actual stored values only when not bypassed
    if (!bypassActive) {
      setAuthor(searchAuthor);
      setTitle(searchTitle);
      setSubject(searchSubject); // Update subject

      // Save to preferences with extended type
      const currentDefaults = getAnalyzeDefaults();
      const safeDefaults = currentDefaults || {
        libraryCode: "",
        collectionCode: "ALL",
        author: "",
        title: "",
      };

      // Create extended defaults with subject
      const extendedDefaults = {
        ...safeDefaults,
        author: searchAuthor,
        title: searchTitle,
        subject: searchSubject, // Save subject
      };

      saveAnalyzeDefaults(extendedDefaults as any);
    }

    // Execute chart search with the effective values
    executeChartSearchWithEffectiveParams(
      authorToUse,
      titleToUse,
      subjectToUse,
    ); // Pass subject
  };

  // NEW: Helper function to execute chart search with specific author/title/subject values
  const executeChartSearchWithEffectiveParams = async (
    effectiveAuthor: string,
    effectiveTitle: string,
    effectiveSubject: string, // Add subject parameter
    libraryOverride?: string | string[],
    collectionOverride?: string | string[],
    libraryCollectionBypassedOverride?: boolean,
  ) => {
    const libraryCollectionBypassed =
      libraryCollectionBypassedOverride ?? isLibraryCollectionBypassed;
    const libraryToUse =
      libraryOverride !== undefined
        ? libraryOverride
        : libraryCollectionBypassed
          ? ""
          : libraryCode;
    const collectionToUse =
      collectionOverride !== undefined
        ? collectionOverride
        : libraryCollectionBypassed
          ? "ALL"
          : collectionCode;
    const excludedAvailabilityLibraries = libraryCollectionBypassed
      ? []
      : normalizeLocationExclusions(notAvailableAt);
    const excludedPreviousLibraries = libraryCollectionBypassed
      ? []
      : normalizeLocationExclusions(neverBorrowedAt);

    // Determine effective BISAC
    const effectiveBisac = isBypassed ? DEFAULT_BISAC_CODE : bisacCode;
    const validBisac = Array.isArray(effectiveBisac)
      ? effectiveBisac.filter((c) => c !== "ALL_BISAC" && c !== "")
      : effectiveBisac !== "ALL_BISAC" && effectiveBisac !== ""
        ? [effectiveBisac]
        : [];

    // Determine effective geography
    const effectiveGeo = isBypassed ? DEFAULT_GEO_CODE : geoCode;
    const validGeo = Array.isArray(effectiveGeo)
      ? effectiveGeo.filter((c) => c !== "ALL_GEO" && c !== "")
      : effectiveGeo !== "ALL_GEO" && effectiveGeo !== ""
        ? [effectiveGeo]
        : [];

    // Determine effective DEI
    const effectiveDei = isBypassed ? DEFAULT_DEI_CODE : deiCode;
    const validDei = Array.isArray(effectiveDei)
      ? effectiveDei.filter((c) => c !== "ALL_DEI" && c !== "")
      : effectiveDei !== "ALL_DEI" && effectiveDei !== ""
        ? [effectiveDei]
        : [];

    const effectiveItemType = isBypassed
      ? DEFAULT_ITEM_TYPE_CODE
      : itemTypeCode;
    const validItemType = Array.isArray(effectiveItemType)
      ? effectiveItemType.filter((c) => c !== "ALL_ITEM_TYPES" && c !== "")
      : effectiveItemType !== "ALL_ITEM_TYPES" && effectiveItemType !== ""
        ? [effectiveItemType]
        : [];

    try {
      if (!serverlessUrl) {
        return;
      }

      const libraryParam = processLibraryForChart(libraryToUse);
      const collectionParam = processCollectionForChart(collectionToUse);
      const requestSignature = JSON.stringify({
        author: effectiveAuthor.trim(),
        title: effectiveTitle.trim(),
        subject: effectiveSubject.trim(),
        library: Array.isArray(libraryParam)
          ? [...libraryParam].sort()
          : libraryParam || "",
        collection: Array.isArray(collectionParam)
          ? [...collectionParam].sort()
          : collectionParam || "",
        bisac: [...validBisac].sort(),
        geo: [...validGeo].sort(),
        dei: [...validDei].sort(),
        itemType: [...validItemType].sort(),
        excludedLibraries: excludedAvailabilityLibraries,
        excludedPreviousLibraries,
        charts: "library",
      });

      if (requestSignature === lastChartRequestRef.current) {
        console.log("[ChartData] Skipping duplicate chart fetch");
        return;
      }
      lastChartRequestRef.current = requestSignature;

      setChartLoading(true);
      setChartError(null);

      // Fetch only the library chart type on initial load; others load on demand
      chartDataCacheRef.current = {};
      setLoadingChartType(null);
      const data = await fetchDetailedChartData(serverlessUrl, {
        libraryCode: libraryParam,
        collectionCode: collectionParam,
        author: effectiveAuthor.trim() || undefined,
        title: effectiveTitle.trim() || undefined,
        subject: effectiveSubject.trim() || undefined,
        bisacCode: validBisac.length > 0 ? validBisac : undefined,
        geographyCode: validGeo && validGeo.length > 0 ? validGeo : undefined,
        deiCode: validDei.length > 0 ? validDei : undefined,
        itemTypeCode: validItemType.length > 0 ? validItemType : undefined,
        excludedLibraries:
          excludedAvailabilityLibraries.length > 0
            ? excludedAvailabilityLibraries
            : undefined,
        excludedPreviousLibraries:
          excludedPreviousLibraries.length > 0
            ? excludedPreviousLibraries
            : undefined,
        charts: "library",
      });
      setChartData(data);
      if (data.charts?.library) {
        chartDataCacheRef.current[`library:${requestSignature}`] =
          data.charts.library;
      }
    } catch (err) {
      console.error("Error fetching chart data:", err);
      setChartError(err instanceof Error ? err.message : String(err));
    } finally {
      setChartLoading(false);
    }
  };

  // On-demand chart type loader — fetches a single chart type and merges it into chartData.
  // Top Titles and Top Authors are timeframe-specific, so their months value is part of the request key.
  const handleChartTypeRequest = async (
    apiKey: string,
    options?: { months: TopTitlesMonths },
  ) => {
    if (!serverlessUrl) return;
    const topTitlesMonths = options?.months ?? DEFAULT_TOP_TITLES_MONTHS;
    const isTimeframeKey = apiKey === "top_titles" || apiKey === "top_authors";

    const libraryToUse = isLibraryCollectionBypassed ? "" : libraryCode;
    const collectionToUse = isLibraryCollectionBypassed
      ? "ALL"
      : collectionCode;
    const authorToUse = isBypassed ? "" : author;
    const titleToUse = isBypassed ? "" : title;
    const subjectToUse = isBypassed ? "" : subject;
    const processedLibrary = processLibraryForChart(libraryToUse);
    const processedCollection = processCollectionForChart(collectionToUse);
    const bisacToUse = isBypassed ? DEFAULT_BISAC_CODE : bisacCode;
    const validBisac = Array.isArray(bisacToUse)
      ? bisacToUse.filter((c) => c !== "ALL_BISAC" && c !== "")
      : bisacToUse !== "ALL_BISAC" && bisacToUse !== ""
        ? [bisacToUse]
        : [];
    const geoToUse = isBypassed ? DEFAULT_GEO_CODE : geoCode;
    const validGeo = Array.isArray(geoToUse)
      ? geoToUse.filter((c) => c !== "ALL_GEO" && c !== "")
      : geoToUse !== "ALL_GEO" && geoToUse !== ""
        ? [geoToUse]
        : [];
    const deiToUse = isBypassed ? DEFAULT_DEI_CODE : deiCode;
    const validDei = Array.isArray(deiToUse)
      ? deiToUse.filter((c) => c !== "ALL_DEI" && c !== "")
      : deiToUse !== "ALL_DEI" && deiToUse !== ""
        ? [deiToUse]
        : [];
    const itemTypeToUse = isBypassed ? DEFAULT_ITEM_TYPE_CODE : itemTypeCode;
    const validItemType = Array.isArray(itemTypeToUse)
      ? itemTypeToUse.filter((c) => c !== "ALL_ITEM_TYPES" && c !== "")
      : itemTypeToUse !== "ALL_ITEM_TYPES" && itemTypeToUse !== ""
        ? [itemTypeToUse]
        : [];
    const excludedAvailabilityLibraries = isLibraryCollectionBypassed
      ? []
      : normalizeLocationExclusions(notAvailableAt);
    const excludedPreviousLibraries = isLibraryCollectionBypassed
      ? []
      : normalizeLocationExclusions(neverBorrowedAt);

    const requestSignature = JSON.stringify({
      author: authorToUse.trim(),
      title: titleToUse.trim(),
      subject: subjectToUse.trim(),
      library: Array.isArray(processedLibrary)
        ? [...processedLibrary].sort()
        : processedLibrary || "",
      collection: Array.isArray(processedCollection)
        ? [...processedCollection].sort()
        : processedCollection || "",
      bisac: [...validBisac].sort(),
      geo: [...validGeo].sort(),
      dei: [...validDei].sort(),
      itemType: [...validItemType].sort(),
      excludedLibraries: excludedAvailabilityLibraries,
      excludedPreviousLibraries,
      charts: apiKey,
      months: isTimeframeKey ? topTitlesMonths : undefined,
    });
    const requestKey = `${apiKey}:${requestSignature}`;

    // Cache data per complete request so a response for old filters cannot be reused.
    if (chartDataCacheRef.current[requestKey]) {
      setChartData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          charts: {
            ...prev.charts,
            [apiKey]: chartDataCacheRef.current[requestKey],
          },
        };
      });
      return;
    }

    if (chartRequestInFlightRef.current[requestKey]) {
      return;
    }

    chartRequestInFlightRef.current[requestKey] = true;
    setLoadingChartType(apiKey);
    try {
      const chartParams = {
        libraryCode: processedLibrary,
        collectionCode: processedCollection,
        author: authorToUse.trim() || undefined,
        title: titleToUse.trim() || undefined,
        subject: subjectToUse.trim() || undefined,
        bisacCode: validBisac.length > 0 ? validBisac : undefined,
        geographyCode: validGeo.length > 0 ? validGeo : undefined,
        deiCode: validDei.length > 0 ? validDei : undefined,
        itemTypeCode: validItemType.length > 0 ? validItemType : undefined,
        excludedLibraries:
          excludedAvailabilityLibraries.length > 0
            ? excludedAvailabilityLibraries
            : undefined,
        excludedPreviousLibraries:
          excludedPreviousLibraries.length > 0
            ? excludedPreviousLibraries
            : undefined,
      };
      const data = isTimeframeKey
        ? await (apiKey === "top_titles"
            ? fetchTopTitlesChartData
            : fetchTopAuthorsChartData)(serverlessUrl, {
            ...chartParams,
            months: topTitlesMonths,
          })
        : await fetchDetailedChartData(serverlessUrl, {
            ...chartParams,
            charts: apiKey,
          });
      const fetchedChart = data.charts?.[apiKey] || {
        itemsByCategory: [],
      };
      chartDataCacheRef.current[requestKey] = fetchedChart;
      setChartData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          charts: { ...prev.charts, [apiKey]: fetchedChart },
        };
      });
    } catch (err) {
      console.error(`[ChartData] Error fetching ${apiKey} chart:`, err);
    } finally {
      delete chartRequestInFlightRef.current[requestKey];
      setLoadingChartType((current) => (current === apiKey ? null : current));
    }
  };

  // Clear chart results when library or collection changes
  useEffect(() => {
    if (serverlessUrl) {
      console.log("[ChartData] Filters changed, executing chart search");
      executeChartSearch(author, title, subject);
    }
  }, [
    libraryCode,
    collectionCode,
    bisacCode,
    geoCode,
    deiCode,
    itemTypeCode,
    notAvailableAt,
    neverBorrowedAt,
    isLibraryCollectionBypassed,
    author,
    title,
    subject,
    serverlessUrl,
  ]);

  // Functions to update context - now handle both string and string[] types
  const setLibraryCode = (code: string | string[]) => {
    if (areSelectionValuesEqual(code, libraryCode)) {
      return;
    }

    const currentDefaults = getAnalyzeDefaults();
    const safeDefaults = currentDefaults || {
      libraryCode: DEFAULT_LIBRARY_CODE,
      collectionCode: DEFAULT_COLLECTION_CODE,
      author: "",
      title: "",
    };
    saveAnalyzeDefaults({
      ...safeDefaults,
      subject: safeDefaults.subject || "",
      bisacCode: safeDefaults.bisacCode || DEFAULT_BISAC_CODE,
      libraryCode: code,
    });
  };

  const setCollectionCode = (code: string | string[]) => {
    if (areSelectionValuesEqual(code, collectionCode)) {
      return;
    }

    const currentDefaults = getAnalyzeDefaults();
    const safeDefaults = currentDefaults || {
      libraryCode: DEFAULT_LIBRARY_CODE,
      collectionCode: DEFAULT_COLLECTION_CODE,
      author: "",
      title: "",
    };
    saveAnalyzeDefaults({
      ...safeDefaults,
      subject: safeDefaults.subject || "",
      bisacCode: safeDefaults.bisacCode || DEFAULT_BISAC_CODE,
      collectionCode: code,
    });
  };

  // Handler for BISAC change from LibraryCollectionSelector
  const setBisacCode = (code: string | string[]) => {
    if (areSelectionValuesEqual(code, bisacCode)) {
      return;
    }

    const currentDefaults = getAnalyzeDefaults();
    const safeDefaults = currentDefaults || {
      libraryCode: DEFAULT_LIBRARY_CODE,
      collectionCode: DEFAULT_COLLECTION_CODE,
      author: "",
      title: "",
    };
    saveAnalyzeDefaults({
      ...safeDefaults,
      bisacCode: code,
    });
    // Chart refresh is triggered via the useEffect watching bisacCode
  };

  // Handler for geography change from LibraryCollectionSelector
  const setGeoCode = (code: string | string[]) => {
    if (areSelectionValuesEqual(code, geoCode)) {
      return;
    }

    const currentDefaults = getAnalyzeDefaults();
    const safeDefaults = currentDefaults || {
      libraryCode: DEFAULT_LIBRARY_CODE,
      collectionCode: DEFAULT_COLLECTION_CODE,
      author: "",
      title: "",
    };
    saveAnalyzeDefaults({
      ...safeDefaults,
      geoCode: code,
    });
    // Chart refresh is triggered via the useEffect watching geoCode
  };

  // Handler for DEI change from LibraryCollectionSelector
  const setDeiCode = (code: string | string[]) => {
    if (areSelectionValuesEqual(code, deiCode)) {
      return;
    }

    const currentDefaults = getAnalyzeDefaults();
    const safeDefaults = currentDefaults || {
      libraryCode: DEFAULT_LIBRARY_CODE,
      collectionCode: DEFAULT_COLLECTION_CODE,
      author: "",
      title: "",
    };
    saveAnalyzeDefaults({
      ...(safeDefaults as any),
      deiCode: code,
    } as any);
    // Chart refresh is triggered via the useEffect watching deiCode
  };

  // Handler for item type change from LibraryCollectionSelector
  const setItemTypeCode = (code: string | string[]) => {
    if (areSelectionValuesEqual(code, itemTypeCode)) {
      return;
    }

    const currentDefaults = getAnalyzeDefaults();
    const safeDefaults = currentDefaults || {
      libraryCode: DEFAULT_LIBRARY_CODE,
      collectionCode: DEFAULT_COLLECTION_CODE,
      author: "",
      title: "",
    };
    saveAnalyzeDefaults({
      ...(safeDefaults as any),
      itemTypeCode: code,
    } as any);
    // Chart refresh is triggered via the useEffect watching itemTypeCode
  };

  const handleNotAvailableAtChange = (codes: string[]) => {
    const normalizedCodes = [...new Set(
      codes.map((code) => code.trim()).filter((code) => code && code !== "NONE"),
    )];
    if (areSelectionValuesEqual(normalizedCodes, notAvailableAt)) {
      return;
    }
    setNotAvailableAt(normalizedCodes);
  };

  const handleNeverBorrowedAtChange = (codes: string[]) => {
    const normalizedCodes = [...new Set(
      codes.map((code) => code.trim()).filter((code) => code && code !== "NONE"),
    )];
    if (areSelectionValuesEqual(normalizedCodes, neverBorrowedAt)) {
      return;
    }
    setNeverBorrowedAt(normalizedCodes);
  };

  // Use theme context instead of useColorScheme
  const { colours } = useTheme();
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
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Open analysis help"
            onPress={handleOpenAnalyzeHelp}
            style={{ padding: 6 }}
          >
            <Ionicons
              name="help-circle-outline"
              size={22}
              color={colours.text}
            />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Open analysis settings"
            onPress={() => setSettingsModalVisible(true)}
            style={{ padding: 6 }}
          >
            <Ionicons name="settings-outline" size={22} color={colours.text} />
          </TouchableOpacity>
        </View>
      ),
    });
  }, [navigation, colours.text, handleOpenAnalyzeHelp]);

  const { showTooltip: showAnalysisTooltip, markSeen: markAnalysisSeen } =
    useOnboarding("analysis");

  // Simplified data for FlatList
  const sections = [
    {
      key: "libraryCollectionPanel",
      render: () => (
        <LibraryCollectionSelector
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          onLibraryChange={setLibraryCode}
          onCollectionChange={setCollectionCode}
          isEditMode={editMode}
          onBypassChange={handleLibraryCollectionBypassChange}
          bisacCode={bisacCode}
          onBisacChange={setBisacCode}
          geoCode={geoCode}
          onGeoChange={setGeoCode}
          deiCode={deiCode}
          onDeiChange={setDeiCode}
          itemTypeCode={itemTypeCode}
          onItemTypeChange={setItemTypeCode}
          notAvailableAt={notAvailableAt}
          onNotAvailableAtChange={handleNotAvailableAtChange}
          neverBorrowedAt={neverBorrowedAt}
          onNeverBorrowedAtChange={handleNeverBorrowedAtChange}
          isLibraryCollectionBypassed={isLibraryCollectionBypassed}
        />
      ),
    },
    {
      key: "searchForm",
      render: () => (
        <AuthorTitleSelector
          author={author}
          title={title}
          subject={subject} // Pass subject
          updateParameters={updateParameters}
          libraryCode={getFirstValue(libraryCode)}
          collectionCode={getFirstValue(collectionCode)}
          onBypassChange={handleBypassChange}
        />
      ),
    },
    {
      key: "visualizePanelNewer",
      render: () => (
        <AnalyzeChartContainer
          chartData={chartData}
          loading={chartLoading}
          error={chartError}
          initiallyExpanded={false}
          title="Charts"
          onChartTypeRequest={handleChartTypeRequest}
          loadingChartType={loadingChartType}
        />
      ),
    },
  ];

  return (
    <View style={themedStyles.safeArea}>
      <FlatList
        ref={flatListRef}
        data={sections}
        keyExtractor={(item) => item.key}
        renderItem={({ item }) => item.render()}
        contentContainerStyle={themedStyles.flatListContent}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
      />
      <OnboardingTooltip
        visible={showAnalysisTooltip}
        title="Library Analysis"
        message="Visualise collection statistics — breakdowns by category, activity, price, and more. Filter by library, collection, subject, or author."
        iconName="stats-chart-outline"
        onDismiss={markAnalysisSeen}
      />
      <AnalyzeSettings
        modalVisible={settingsModalVisible}
        setModalVisible={setSettingsModalVisible}
        showFloatingButton={false}
      />
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colours.background,
    },
    flatListContent: {
      paddingHorizontal: 8,
      paddingTop: 2,
      paddingBottom: 100,
    },
  });

export default AnalyzeScreen;
