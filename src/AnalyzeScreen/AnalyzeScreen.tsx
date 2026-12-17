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
import { RouteProp, useIsFocused } from "@react-navigation/native";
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
import type { ChartDataParams } from "../api/chartData";
import { getLibrariesInGroup } from "../utils/libraryGroupings";
import { usePreferences } from "../context/CultivatePreferences";
import { useSettings } from "../context/EndpointSettings";
import OnboardingTooltip from "../components/OnboardingTooltip";
import { useOnboarding } from "../hooks/useOnboarding";
import AnalyzeSettings from "./AnalyzeSettings";
import { Ionicons } from "@expo/vector-icons";
import { guideDocUrl } from "../config/links";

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

const normalizeLocationExclusions = (codes: string[]): string[] =>
  [...new Set(
    codes
      .flatMap((value) => String(value ?? "").split(","))
      .map((value) => value.trim())
      .filter((value) => value && value !== "NONE"),
  )].sort();

/** The selected codes, or undefined when the selection is empty or means "all". */
const getSelectedCodes = (
  value: string | string[],
  allValue: string,
): string[] | undefined => {
  const codes = (Array.isArray(value) ? value : [value]).filter(
    (code) => code && code !== allValue,
  );
  return codes.length > 0 ? codes : undefined;
};

/**
 * Tabs stay mounted after the user leaves them, and other screens change the same filters.
 * While the screen is hidden its contents keep their last props, so they don't reload for
 * every change made elsewhere. They catch up once when the screen is shown again.
 */
const PauseWhileHidden = React.memo(
  ({ children }: { isVisible: boolean; children: React.ReactNode }) => (
    <>{children}</>
  ),
  (_previous, next) => !next.isVisible,
);

const AnalyzeScreen: React.FC<AnalyzeScreenProps> = ({ navigation, route }) => {
  const { editMode = false } = route.params || {};

  const [settingsModalVisible, setSettingsModalVisible] =
    useState<boolean>(false);

  const handleOpenAnalyzeHelp = useCallback(() => {
    const url =
      guideDocUrl("analysis/analysis-screen");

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
  const { getAnalyzeDefaults, patchAnalyzeDefaults, isPreferencesReady } =
    usePreferences();
  const isFocused = useIsFocused();

  // Get settings context for serverless URL
  const { serverlessUrl } = useSettings();

  // Get current values from context
  const analyzeDefaults = getAnalyzeDefaults();
  const libraryCode = analyzeDefaults?.libraryCode || DEFAULT_LIBRARY_CODE;
  const collectionCode =
    analyzeDefaults?.collectionCode || DEFAULT_COLLECTION_CODE;
  const bisacCode = analyzeDefaults?.bisacCode || DEFAULT_BISAC_CODE;
  const geoCode = analyzeDefaults?.geoCode || DEFAULT_GEO_CODE;
  const deiCode = analyzeDefaults?.deiCode || DEFAULT_DEI_CODE;
  const itemTypeCode =
    analyzeDefaults?.itemTypeCode || DEFAULT_ITEM_TYPE_CODE;

  const author = analyzeDefaults?.author || "";
  const title = analyzeDefaults?.title || "";
  const subject = analyzeDefaults?.subject || "";
  const [notAvailableAt, setNotAvailableAt] = useState<string[]>([]);
  const [neverBorrowedAt, setNeverBorrowedAt] = useState<string[]>([]);

  // NEW: Add bypass state
  const [isBypassed, setIsBypassed] = useState(false);

  // NEW: Add library/collection bypass state
  const [isLibraryCollectionBypassed, setIsLibraryCollectionBypassed] =
    useState(false);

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

  // Handle author/title/subject parameter updates from AuthorTitleSelector
  const updateParameters = (
    newAuthor: string,
    newTitle: string,
    newSubject: string,
  ) => {
    // The selector's Clear button also ends its bypass
    setIsBypassed(false);

    if (
      areTextValuesEqual(newAuthor, author) &&
      areTextValuesEqual(newTitle, title) &&
      areTextValuesEqual(newSubject, subject)
    ) {
      return;
    }
    patchAnalyzeDefaults({
      author: newAuthor.trim(),
      title: newTitle.trim(),
      subject: newSubject.trim(),
    });
  };

  const handleBypassChange = (
    bypassActive: boolean,
    searchAuthor: string,
    searchTitle: string,
    searchSubject: string,
  ) => {
    if (bypassActive) {
      setIsBypassed(true);
    } else {
      updateParameters(searchAuthor, searchTitle, searchSubject);
    }
  };

  // Helper function to convert array to single string for chart API
  const getFirstValue = (value: string | string[]): string => {
    if (Array.isArray(value)) {
      return value.length > 0 ? value[0] : "";
    }
    return value || "";
  };

  // Groups stay as GROUP_ values here; the API functions expand them.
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

      return validCodes;
    } else {
      // Single collection code (existing logic)
      const singleValue = collectionValue;

      if (!singleValue || singleValue === "ALL") {
        return undefined;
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

  // What the charts are loaded for. Changing any of these loads the chart being viewed.
  const chartFilters: ChartDataParams = {
    libraryCode: isLibraryCollectionBypassed
      ? undefined
      : processLibraryForChart(libraryCode),
    collectionCode: isLibraryCollectionBypassed
      ? undefined
      : processCollectionForChart(collectionCode),
    excludedLibraries: isLibraryCollectionBypassed
      ? undefined
      : normalizeLocationExclusions(notAvailableAt),
    excludedPreviousLibraries: isLibraryCollectionBypassed
      ? undefined
      : normalizeLocationExclusions(neverBorrowedAt),
    ...(isBypassed
      ? {}
      : {
          author: author.trim(),
          title: title.trim(),
          subject: subject.trim(),
          bisacCode: getSelectedCodes(bisacCode, "ALL_BISAC"),
          geographyCode: getSelectedCodes(geoCode, "ALL_GEO"),
          deiCode: getSelectedCodes(deiCode, "ALL_DEI"),
          itemTypeCode: getSelectedCodes(itemTypeCode, "ALL_ITEM_TYPES"),
        }),
  };

  // Filters are patched rather than saved whole, because Clear resets several at once
  const setLibraryCode = (code: string | string[]) => {
    if (!areSelectionValuesEqual(code, libraryCode)) patchAnalyzeDefaults({ libraryCode: code });
  };

  const setCollectionCode = (code: string | string[]) => {
    if (!areSelectionValuesEqual(code, collectionCode)) patchAnalyzeDefaults({ collectionCode: code });
  };

  const setBisacCode = (code: string | string[]) => {
    if (!areSelectionValuesEqual(code, bisacCode)) patchAnalyzeDefaults({ bisacCode: code });
  };

  const setGeoCode = (code: string | string[]) => {
    if (!areSelectionValuesEqual(code, geoCode)) patchAnalyzeDefaults({ geoCode: code });
  };

  const setDeiCode = (code: string | string[]) => {
    if (!areSelectionValuesEqual(code, deiCode)) patchAnalyzeDefaults({ deiCode: code });
  };

  const setItemTypeCode = (code: string | string[]) => {
    if (!areSelectionValuesEqual(code, itemTypeCode)) patchAnalyzeDefaults({ itemTypeCode: code });
  };

  const handleNotAvailableAtChange = (codes: string[]) => {
    // The picker is disabled during a bypass, so this is the selector's Clear button,
    // which also ends the bypass
    if (isLibraryCollectionBypassed) setIsLibraryCollectionBypassed(false);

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
          onBypassChange={setIsLibraryCollectionBypassed}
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
          serverlessUrl={serverlessUrl}
          filters={chartFilters}
        />
      ),
    },
  ];

  return (
    <View style={themedStyles.safeArea}>
      <PauseWhileHidden isVisible={isFocused}>
        {/* Wait for the saved filters, so nothing loads for the defaults first */}
        {isPreferencesReady && (
          <FlatList
            ref={flatListRef}
            data={sections}
            keyExtractor={(item) => item.key}
            renderItem={({ item }) => item.render()}
            contentContainerStyle={themedStyles.flatListContent}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
          />
        )}
      </PauseWhileHidden>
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
