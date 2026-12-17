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
  Platform,
  Linking,
} from "react-native";
import type { StackNavigationProp } from "@react-navigation/stack";
import { RouteProp, useIsFocused } from "@react-navigation/native";
import { CompositeNavigationProp } from "@react-navigation/native";
import { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { RootStackParamList, TabParamList } from "../types/types";

import LibraryCollectionSelector from "../components/LibraryCollectionSelector";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
// import TargetChartsContainer from "./TargetsChartContainer";
import TargetsSummaryChart from "./TargetsSummaryChart";
import { useSummaryTargetsData } from "./useSummaryTargetsData";
import { useSettings } from "../context/EndpointSettings";
import {
  processBisacCode,
  processCollectionCode,
  processDeiCode,
  processLibraryCode,
} from "./targetsSharedData";
import { usePreferences } from "../context/CultivatePreferences";
import { IconButton } from "../components/Button";
import { guideDocUrl } from "../config/links";

// Update the navigation type
type AnalysisTargetsScreenNavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<TabParamList, "Targets">,
  StackNavigationProp<RootStackParamList>
>;

interface AnalysisTargetsScreenProps {
  navigation: AnalysisTargetsScreenNavigationProp;
  route: RouteProp<TabParamList, "Targets">;
}

const DEFAULT_BISAC_CODE: string[] = ["ALL_BISAC"];
const DEFAULT_GEO_CODE: string[] = ["ALL_GEO"];
const DEFAULT_DEI_CODE: string[] = ["ALL_DEI"];
const DEFAULT_ITEM_TYPE_CODE: string[] = ["ALL_ITEM_TYPES"];
const EMPTY_EXCLUDED_LOCATIONS: string[] = [];

const AnalysisTargetsScreen: React.FC<AnalysisTargetsScreenProps> = ({
  navigation,
  route,
}) => {
  const { editMode = false } = route.params || {};

  const handleOpenAnalysisTargetsHelp = useCallback(() => {
    const url =
      guideDocUrl("analysis/targets-screen");

    if (Platform.OS === "web") {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }

    void Linking.openURL(url).catch((error) => {
      console.warn(
        "[AnalysisTargetsScreen] Failed to open Analysis targets help:",
        error,
      );
    });
  }, []);

  // FlatList ref for keyboard handling
  const flatListRef = useRef<FlatList>(null);

  // Use context for library and collection codes
  const { getAnalyzeDefaults, saveAnalyzeDefaults } = usePreferences();

  // Get current values from context
  const analyzeDefaults = getAnalyzeDefaults();
  const libraryCode = analyzeDefaults?.libraryCode || "";
  const collectionCode = analyzeDefaults?.collectionCode || "ALL";
  const bisacCode = analyzeDefaults?.bisacCode || DEFAULT_BISAC_CODE;
  const geoCode = analyzeDefaults?.geoCode || DEFAULT_GEO_CODE;
  const deiCode = analyzeDefaults?.deiCode || DEFAULT_DEI_CODE;
  const itemTypeCode = analyzeDefaults?.itemTypeCode || DEFAULT_ITEM_TYPE_CODE;

  // Library/collection bypass state
  const [isLibraryCollectionBypassed, setIsLibraryCollectionBypassed] =
    useState(false);
  const isFocused = useIsFocused();
  const summaryTargetsData = useSummaryTargetsData(
    libraryCode,
    collectionCode,
    isLibraryCollectionBypassed,
    isFocused,
    bisacCode,
    deiCode,
  );
  const { serverlessUrl } = useSettings();
  // BISAC and DEI narrow every targets query; the bypass drops them, as in Cultivate.
  const effectiveBisac = isLibraryCollectionBypassed
    ? undefined
    : processBisacCode(bisacCode);
  const effectiveDei = isLibraryCollectionBypassed
    ? undefined
    : processDeiCode(deiCode);
  const summaryScope = JSON.stringify([
    serverlessUrl,
    isLibraryCollectionBypassed ? undefined : processLibraryCode(libraryCode),
    isLibraryCollectionBypassed
      ? undefined
      : processCollectionCode(collectionCode),
    effectiveBisac,
    effectiveDei,
  ]);

  // Handle keyboard dismiss to fix layout issues
  useEffect(() => {
    const keyboardDidHideListener = Keyboard.addListener(
      "keyboardDidHide",
      () => {
        if (flatListRef.current) {
          flatListRef.current.scrollToOffset({ offset: 0, animated: false });
        }
      },
    );
    return () => {
      keyboardDidHideListener.remove();
    };
  }, []);

  // Handle library/collection bypass changes
  const handleLibraryCollectionBypassChange = (
    bypassActive: boolean,
    searchLibraryCode: string | string[],
    searchCollectionCode: string | string[],
  ) => {
    setIsLibraryCollectionBypassed(bypassActive);
  };

  // Functions to update context
  const setLibraryCode = (code: string | string[]) => {
    const currentDefaults = getAnalyzeDefaults();
    const safeDefaults = currentDefaults || {
      libraryCode: "",
      collectionCode: "ALL",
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
    const currentDefaults = getAnalyzeDefaults();
    const safeDefaults = currentDefaults || {
      libraryCode: "",
      collectionCode: "ALL",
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

  const setBisacCode = (code: string | string[]) => {
    const currentDefaults = getAnalyzeDefaults();
    const safeDefaults = currentDefaults || {
      libraryCode: "",
      collectionCode: "ALL",
      author: "",
      title: "",
    };
    saveAnalyzeDefaults({ ...safeDefaults, bisacCode: code });
  };

  const setGeoCode = (code: string | string[]) => {
    const currentDefaults = getAnalyzeDefaults();
    const safeDefaults = currentDefaults || {
      libraryCode: "",
      collectionCode: "ALL",
      author: "",
      title: "",
    };
    saveAnalyzeDefaults({ ...safeDefaults, geoCode: code });
  };

  const setDeiCode = (code: string | string[]) => {
    const currentDefaults = getAnalyzeDefaults();
    const safeDefaults = currentDefaults || {
      libraryCode: "",
      collectionCode: "ALL",
      author: "",
      title: "",
    };
    saveAnalyzeDefaults({ ...safeDefaults, deiCode: code });
  };

  const setItemTypeCode = (code: string | string[]) => {
    const currentDefaults = getAnalyzeDefaults();
    const safeDefaults = currentDefaults || {
      libraryCode: "",
      collectionCode: "ALL",
      author: "",
      title: "",
    };
    saveAnalyzeDefaults({ ...safeDefaults, itemTypeCode: code });
  };

  const allExpanded = true;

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
            gap: 8,
          }}
        >
          <IconButton
            icon="help-circle-outline"
            variant="ghost"
            size="sm"
            accessibilityLabel="Open analysis targets help"
            onPress={handleOpenAnalysisTargetsHelp}
          />
        </View>
      ),
    });
  }, [navigation, handleOpenAnalysisTargetsHelp]);

  // Preset chart sections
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
          notAvailableAt={EMPTY_EXCLUDED_LOCATIONS}
          neverBorrowedAt={EMPTY_EXCLUDED_LOCATIONS}
        />
      ),
    },
    {
      key: "targetScoreSummary",
      render: () => (
        <TargetsSummaryChart
          healthyItems={summaryTargetsData.healthyItems}
          expandedOverride={allExpanded}
          scopeKey={summaryScope}
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          isLibraryCollectionBypassed={isLibraryCollectionBypassed}
          bisac={effectiveBisac}
          dei={effectiveDei}
          detailRefreshers={{
            grubby: summaryTargetsData.charts.grubby.refresh,
            age: summaryTargetsData.charts.age.refresh,
            dead: summaryTargetsData.charts.dead.refresh,
            doa: summaryTargetsData.charts.doa.refresh,
          }}
        />
      ),
    },
    /*{
      key: "grubbyNewChart",
      render: () => (
        <TargetChartsContainer
          chartType="grubby"
          title="Grubby"
          subtitle="Items meeting each collection's configured grubby target"
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          isLibraryCollectionBypassed={isLibraryCollectionBypassed}
          expandedOverride={allExpanded}
          sharedData={summaryTargetsData.charts.grubby}
        />
      ),
    },
    /*{
      key: "ageNewChart",
      render: () => (
        <TargetChartsContainer
          chartType="age"
          title="Age"
          subtitle="Items meeting each collection's configured age target"
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          isLibraryCollectionBypassed={isLibraryCollectionBypassed}
          expandedOverride={allExpanded}
          sharedData={summaryTargetsData.charts.age}
        />
      ),
    },
    {
      key: "deadNewChart",
      render: () => (
        <TargetChartsContainer
          chartType="dead"
          title="Dead"
          subtitle="Items meeting each collection's configured dead target"
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          isLibraryCollectionBypassed={isLibraryCollectionBypassed}
          expandedOverride={allExpanded}
          sharedData={summaryTargetsData.charts.dead}
        />
      ),
    },
    {
      key: "doaNewChart",
      render: () => (
        <TargetChartsContainer
          chartType="doa"
          title="DOA"
          subtitle="Items meeting each collection's configured dead-on-arrival target"
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          isLibraryCollectionBypassed={isLibraryCollectionBypassed}
          expandedOverride={allExpanded}
          sharedData={summaryTargetsData.charts.doa}
        />
      ),
    },*/
    /*{
      key: "percentOnLoanNewChart",
      render: () => (
        <TargetChartsContainer
          chartType="percentonloan"
          title="Percent On Loan"
          subtitle="Share of items currently on loan, compared to each collection's configured target"
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          isLibraryCollectionBypassed={isLibraryCollectionBypassed}
          expandedOverride={allExpanded}
        />
      ),
    },
    {
      key: "annualTurnoverNewChart",
      render: () => (
        <TargetChartsContainer
          chartType="annualturnover"
          title="Annual Turnover"
          subtitle="Average yearly checkouts per item, compared to each collection's configured target"
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          isLibraryCollectionBypassed={isLibraryCollectionBypassed}
          expandedOverride={allExpanded}
        />
      ),
    },
    {
      key: "relativeUseNewChart",
      render: () => (
        <TargetChartsContainer
          chartType="relativeuse"
          title="Relative Use"
          subtitle="How each collection compares to the library average checkout rate"
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          isLibraryCollectionBypassed={isLibraryCollectionBypassed}
          expandedOverride={allExpanded}
        />
      ),
    },
    {
      key: "lifetimeTurnoverNewChart",
      render: () => (
        <TargetChartsContainer
          chartType="lifetimeturnover"
          title="Lifetime Turnover"
          subtitle="Total checkouts per item, compared to each collection's configured target"
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          isLibraryCollectionBypassed={isLibraryCollectionBypassed}
          expandedOverride={allExpanded}
        />
      ),
    },
    {
      key: "shelfFillNewChart",
      render: () => (
        <TargetChartsContainer
          chartType="shelffill"
          title="Shelf Fill"
          subtitle="Share of shelf capacity filled, compared to each collection's configured target"
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          isLibraryCollectionBypassed={isLibraryCollectionBypassed}
          expandedOverride={allExpanded}
        />
      ),
    },*/
    /*{
      key: "grubbyChart",
      render: () => (
        <AnalysisTargetsChartContainer
          title="Grubby"
          subtitle="Items with 30 or more lifetime checkouts"
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          bisac={bisacCode}
          geography={geoCode}
          isLibraryCollectionBypassed={isLibraryCollectionBypassed}
          filterType="checkouts"
          minValue="30"
          maxValue=""
          greenThreshold={10}
          orangeThreshold={20}
          expandedOverride={allExpanded}
        />
      ),
    },
    {
      key: "deadChart",
      render: () => (
        <AnalysisTargetsChartContainer
          title="Dead"
          subtitle="Items with no checkouts in the past 12 months"
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          bisac={bisacCode}
          geography={geoCode}
          isLibraryCollectionBypassed={isLibraryCollectionBypassed}
          filterType="activity"
          minValue="12"
          maxValue=""
          greenThreshold={10}
          orangeThreshold={20}
          expandedOverride={allExpanded}
        />
      ),
    },
    {
      key: "doaChart",
      render: () => (
        <AnalysisTargetsChartContainer
          title="Dead on Arrival"
          subtitle="Items older than 12 months with fewer than 2 lifetime checkouts"
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          bisac={bisacCode}
          geography={geoCode}
          isLibraryCollectionBypassed={isLibraryCollectionBypassed}
          filterType="doa"
          minValue="12"
          maxValue=""
          greenThreshold={5}
          orangeThreshold={10}
          expandedOverride={allExpanded}
        />
      ),
    },
    {
      key: "tooOldChart",
      render: () => (
        <AnalysisTargetsChartContainer
          title="Too Old"
          subtitle="Items older than 60 months"
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          bisac={bisacCode}
          geography={geoCode}
          isLibraryCollectionBypassed={isLibraryCollectionBypassed}
          filterType="age"
          minValue="60"
          maxValue=""
          greenThreshold={10}
          orangeThreshold={20}
          expandedOverride={allExpanded}
        />
      ),
    },
    {
      key: "acquiredLastYearChart",
      render: () => (
        <AnalysisTargetsChartContainer
          title="Acquired Last Year"
          subtitle="Percentage of items acquired in the past 12 months"
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          bisac={bisacCode}
          geography={geoCode}
          isLibraryCollectionBypassed={isLibraryCollectionBypassed}
          filterType="checkouts"
          minValue=""
          maxValue=""
          metricMode="acquiredLastYear"
          higherIsBetter={true}
          greenThreshold={10}
          orangeThreshold={5}
          maxBarScale={100}
          expandedOverride={allExpanded}
        />
      ),
    },
    {
      key: "acquiredLast5YearsChart",
      render: () => (
        <AnalysisTargetsChartContainer
          title="Acquired in Past 5 Years"
          subtitle="Percentage of items acquired in the past 5 years"
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          bisac={bisacCode}
          geography={geoCode}
          isLibraryCollectionBypassed={isLibraryCollectionBypassed}
          filterType="checkouts"
          minValue=""
          maxValue=""
          metricMode="acquiredLast5Years"
          higherIsBetter={true}
          greenThreshold={40}
          orangeThreshold={20}
          maxBarScale={100}
          expandedOverride={allExpanded}
        />
      ),
    },
    {
      key: "lifetimeTurnoverChart",
      render: () => (
        <AnalysisTargetsChartContainer
          title="Lifetime Turnover"
          subtitle="Total lifetime checkouts divided by total items"
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          bisac={bisacCode}
          geography={geoCode}
          isLibraryCollectionBypassed={isLibraryCollectionBypassed}
          filterType="checkouts"
          minValue=""
          maxValue=""
          metricMode="turnover"
          higherIsBetter={true}
          greenThreshold={10}
          orangeThreshold={5}
          maxBarScale={40}
          expandedOverride={allExpanded}
        />
      ),
    },
    {
      key: "annualTurnoverChart",
      render: () => (
        <AnalysisTargetsChartContainer
          title="Annual Turnover"
          subtitle="Average annual checkouts per item"
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          bisac={bisacCode}
          geography={geoCode}
          isLibraryCollectionBypassed={isLibraryCollectionBypassed}
          filterType="checkouts"
          minValue=""
          maxValue=""
          metricMode="annualTurnover"
          higherIsBetter={true}
          greenThreshold={5}
          orangeThreshold={2}
          maxBarScale={15}
          expandedOverride={allExpanded}
        />
      ),
    },
    {
      key: "percentOnLoanChart",
      render: () => (
        <AnalysisTargetsChartContainer
          title="Percent On Loan"
          subtitle="Percentage of items currently on loan"
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          bisac={bisacCode}
          geography={geoCode}
          isLibraryCollectionBypassed={isLibraryCollectionBypassed}
          filterType="checkouts"
          minValue=""
          maxValue=""
          metricMode="onLoan"
          higherIsBetter={true}
          greenThreshold={30}
          orangeThreshold={20}
          expandedOverride={allExpanded}
        />
      ),
    },
    {
      key: "shelfFullnessChart",
      render: () => (
        <AnalysisTargetsChartContainer
          title="Shelf Fullness"
          subtitle="Estimated percentage of shelf space occupied"
          libraryCode={libraryCode}
          collectionCode={collectionCode}
          bisac={bisacCode}
          geography={geoCode}
          isLibraryCollectionBypassed={isLibraryCollectionBypassed}
          filterType="checkouts"
          minValue=""
          maxValue=""
          metricMode="shelfFullness"
          higherIsBetter={false}
          greenThreshold={90}
          orangeThreshold={100}
          maxBarScale={150}
          expandedOverride={allExpanded}
        />
      ),
    },*/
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

export default AnalysisTargetsScreen;
