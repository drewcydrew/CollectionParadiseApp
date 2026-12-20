// context/ThemeContext.tsx
import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from "react";
import { useColorScheme } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { lightColours, darkColours, modernColours } from "../styles/colours";
import type { CoverImageSize } from "../api/coverImageUrl";
import {
  BADGE_SETTINGS_STORAGE_KEY,
  DEFAULT_BADGE_SETTINGS,
  LEGACY_SHOW_HEALTH_REASONS_STORAGE_KEY,
  normaliseBadgeSettings,
} from "../types/badgeSettings";
import type { BadgeConfig, BadgeKey, BadgeSettings } from "../types/badgeSettings";
import {
  DEFAULT_GARDEN_CROP_DISPLAY,
  isGardenGroupBy,
  isGardenSortKey,
} from "../GardenScreen/cropDisplay";
import type { GardenCropDisplay } from "../GardenScreen/cropDisplay";

type ThemeMode = "light" | "dark" | "modern" | "custom" | "system";

export type CustomBaseTheme = "light" | "dark" | "modern";

export type CustomColourKey = keyof Pick<
  typeof lightColours,
  | "background"
  | "panelBackground"
  | "border"
  | "text"
  | "textSecondary"
  | "warning"
  | "warningBackground"
  | "primary"
  | "secondary"
  | "icon"
  | "idleText"
  | "idleIcon"
  | "trackTrue"
  | "trackFalse"
  | "thumbTrue"
  | "thumbFalse"
  | "graphAvailable"
  | "graphExcluded"
  | "graphOnLoan"
  | "graphMissing"
  | "graphLostAssumed"
>;

export type AnalyzeDataVisibilityKey =
  | "library"
  | "collection"
  | "collectionGroups"
  | "status"
  | "age"
  | "inactivity"
  | "circulation"
  | "bisac"
  | "geography"
  | "dei"
  | "type"
  | "topAuthors"
  | "topTitles"
  | "transactionHistory";

export type AnalyzeDisplayVisibilityKey =
  | "onLoanPercent"
  | "relativeUse"
  | "items"
  | "checkouts"
  | "price"
  | "pricePerCheckout";

export type AnalyzeChartVisibilityKey =
  "pie" | "bar" | "stacked" | "timeline" | "history" | "plot" | "table";

export type AnalyzeDataVisibility = Record<AnalyzeDataVisibilityKey, boolean>;
export type AnalyzeDisplayVisibility = Record<
  AnalyzeDisplayVisibilityKey,
  boolean
>;
export type AnalyzeChartVisibility = Record<AnalyzeChartVisibilityKey, boolean>;

const DEFAULT_ANALYZE_DATA_VISIBILITY: AnalyzeDataVisibility = {
  library: true,
  collection: true,
  collectionGroups: true,
  status: true,
  age: true,
  inactivity: true,
  circulation: true,
  bisac: true,
  geography: true,
  dei: true,
  type: true,
  topAuthors: true,
  topTitles: true,
  transactionHistory: true,
};

const DEFAULT_ANALYZE_DISPLAY_VISIBILITY: AnalyzeDisplayVisibility = {
  onLoanPercent: true,
  relativeUse: true,
  items: true,
  checkouts: true,
  price: true,
  pricePerCheckout: true,
};

const DEFAULT_ANALYZE_CHART_VISIBILITY: AnalyzeChartVisibility = {
  pie: true,
  bar: true,
  stacked: true,
  timeline: true,
  history: true,
  plot: true,
  table: true,
};

const DEFAULT_COVER_IMAGE_SIZE: CoverImageSize = "large";

export type GardenViewMode = "list" | "gallery";

interface ThemeContextType {
  theme: "light" | "dark" | "modern" | "custom";
  themeMode: ThemeMode;
  colours: typeof lightColours;
  setThemeMode: (mode: ThemeMode) => void;
  isLoading: boolean;
  displayCreatedBy: boolean;
  setDisplayCreatedBy: (val: boolean) => Promise<void>;
  /** How crops are shown inside the Garden screen's folders. */
  gardenViewMode: GardenViewMode;
  setGardenViewMode: (mode: GardenViewMode) => Promise<void>;
  /** Grouping and sort order of crops on the Garden screen. */
  gardenCropDisplay: GardenCropDisplay;
  setGardenCropDisplay: (patch: Partial<GardenCropDisplay>) => Promise<void>;
  resetChangesOnRefresh: boolean;
  setResetChangesOnRefresh: (val: boolean) => Promise<void>;
  badgeSettings: BadgeSettings;
  setBadgeSetting: (key: BadgeKey, patch: Partial<BadgeConfig>) => Promise<void>;
  showBisacFilter: boolean;
  setShowBisacFilter: (val: boolean) => Promise<void>;
  showGeographicFilter: boolean;
  setShowGeographicFilter: (val: boolean) => Promise<void>;
  showDeiFilter: boolean;
  setShowDeiFilter: (val: boolean) => Promise<void>;
  showItemTypeFilter: boolean;
  setShowItemTypeFilter: (val: boolean) => Promise<void>;
  showExcludedLibrariesFilter: boolean;
  setShowExcludedLibrariesFilter: (val: boolean) => Promise<void>;
  showSyncModal: boolean;
  setShowSyncModal: (val: boolean) => Promise<void>;
  showPercentageIndicators: boolean;
  setShowPercentageIndicators: (val: boolean) => Promise<void>;
  showTransferPlanner: boolean;
  setShowTransferPlanner: (val: boolean) => Promise<void>;
  allowSimultaneousPanelExpansion: boolean;
  setAllowSimultaneousPanelExpansion: (val: boolean) => Promise<void>;
  preferredCoverImageSize: CoverImageSize;
  setPreferredCoverImageSize: (size: CoverImageSize) => Promise<void>;
  analyzeDataVisibility: AnalyzeDataVisibility;
  setAnalyzeDataVisibility: (
    key: AnalyzeDataVisibilityKey,
    val: boolean,
  ) => Promise<void>;
  analyzeDisplayVisibility: AnalyzeDisplayVisibility;
  setAnalyzeDisplayVisibility: (
    key: AnalyzeDisplayVisibilityKey,
    val: boolean,
  ) => Promise<void>;
  analyzeChartVisibility: AnalyzeChartVisibility;
  setAnalyzeChartVisibility: (
    key: AnalyzeChartVisibilityKey,
    val: boolean,
  ) => Promise<void>;
  customColours: Partial<Record<CustomColourKey, string>>;
  customBaseTheme: CustomBaseTheme;
  setCustomColour: (key: CustomColourKey, value: string) => Promise<void>;
  resetCustomColours: () => Promise<void>;
  setCustomBaseTheme: (base: CustomBaseTheme) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
};

interface ThemeProviderProps {
  children: ReactNode;
}

export const ThemeProvider: React.FC<ThemeProviderProps> = ({ children }) => {
  const systemColorScheme = useColorScheme();
  const [themeMode, setThemeModeState] = useState<ThemeMode>("system");
  const [isLoading, setIsLoading] = useState(true);
  const [displayCreatedBy, setDisplayCreatedByState] = useState<boolean>(false);
  const [gardenViewMode, setGardenViewModeState] =
    useState<GardenViewMode>("gallery");
  const [gardenCropDisplay, setGardenCropDisplayState] =
    useState<GardenCropDisplay>(DEFAULT_GARDEN_CROP_DISPLAY);
  const [resetChangesOnRefresh, setResetChangesOnRefreshState] =
    useState<boolean>(true);
  const [badgeSettings, setBadgeSettingsState] = useState<BadgeSettings>(
    DEFAULT_BADGE_SETTINGS,
  );
  const [showBisacFilter, setShowBisacFilterState] = useState<boolean>(false);
  const [showGeographicFilter, setShowGeographicFilterState] =
    useState<boolean>(false);
  const [showDeiFilter, setShowDeiFilterState] = useState<boolean>(false);
  const [showItemTypeFilter, setShowItemTypeFilterState] =
    useState<boolean>(false);
  const [showExcludedLibrariesFilter, setShowExcludedLibrariesFilterState] =
    useState<boolean>(false);
  const [showSyncModal, setShowSyncModalState] = useState<boolean>(false);
  const [showPercentageIndicators, setShowPercentageIndicatorsState] =
    useState<boolean>(false);
  const [showTransferPlanner, setShowTransferPlannerState] =
    useState<boolean>(false);
  const [
    allowSimultaneousPanelExpansion,
    setAllowSimultaneousPanelExpansionState,
  ] = useState<boolean>(true);
  const [preferredCoverImageSize, setPreferredCoverImageSizeState] =
    useState<CoverImageSize>(DEFAULT_COVER_IMAGE_SIZE);
  const [analyzeDataVisibility, setAnalyzeDataVisibilityState] =
    useState<AnalyzeDataVisibility>(DEFAULT_ANALYZE_DATA_VISIBILITY);
  const [analyzeDisplayVisibility, setAnalyzeDisplayVisibilityState] =
    useState<AnalyzeDisplayVisibility>(DEFAULT_ANALYZE_DISPLAY_VISIBILITY);
  const [analyzeChartVisibility, setAnalyzeChartVisibilityState] =
    useState<AnalyzeChartVisibility>(DEFAULT_ANALYZE_CHART_VISIBILITY);
  const [customColours, setCustomColoursState] = useState<
    Partial<Record<CustomColourKey, string>>
  >({});
  const [customBaseTheme, setCustomBaseThemeState] =
    useState<CustomBaseTheme>("modern");

  // Determine the actual theme based on mode and system preference
  const getActualTheme = (
    mode: ThemeMode,
  ): "light" | "dark" | "modern" | "custom" => {
    if (mode === "system") {
      return systemColorScheme === "dark" ? "dark" : "light";
    }
    return mode;
  };

  const getBaseColours = (base: CustomBaseTheme): typeof lightColours => {
    switch (base) {
      case "dark":
        return darkColours;
      case "modern":
        return modernColours;
      default:
        return lightColours;
    }
  };

  const actualTheme = getActualTheme(themeMode);
  const colours: typeof lightColours =
    actualTheme === "custom"
      ? ({
          ...getBaseColours(customBaseTheme),
          ...customColours,
        } as typeof lightColours)
      : actualTheme === "dark"
        ? darkColours
        : actualTheme === "modern"
          ? modernColours
          : lightColours;

  // Load saved theme preference on mount
  useEffect(() => {
    loadThemePreference();
  }, []);

  const loadThemePreference = async () => {
    try {
      const savedTheme = await AsyncStorage.getItem("userThemePreference");
      if (savedTheme) {
        if (["light", "dark", "system"].includes(savedTheme)) {
          setThemeModeState(savedTheme as ThemeMode);
        } else if (["modern", "custom"].includes(savedTheme)) {
          setThemeModeState("system");
          await AsyncStorage.setItem("userThemePreference", "system");
        }
      }

      const savedShowBisac = await AsyncStorage.getItem("userShowBisacFilter");
      if (savedShowBisac !== null) {
        setShowBisacFilterState(savedShowBisac === "true");
      }

      const savedDisplayCreatedBy = await AsyncStorage.getItem(
        "userDisplayCreatedBy",
      );
      if (savedDisplayCreatedBy !== null) {
        setDisplayCreatedByState(savedDisplayCreatedBy === "true");
      }

      const savedGardenViewMode = await AsyncStorage.getItem(
        "userGardenViewMode",
      );
      if (savedGardenViewMode === "list" || savedGardenViewMode === "gallery") {
        setGardenViewModeState(savedGardenViewMode);
      }

      const savedGardenCropDisplay = await AsyncStorage.getItem(
        "userGardenCropDisplay",
      );
      if (savedGardenCropDisplay) {
        try {
          const parsed = JSON.parse(savedGardenCropDisplay);
          setGardenCropDisplayState({
            groupBy: isGardenGroupBy(parsed?.groupBy)
              ? parsed.groupBy
              : DEFAULT_GARDEN_CROP_DISPLAY.groupBy,
            sortBy: isGardenSortKey(parsed?.sortBy)
              ? parsed.sortBy
              : DEFAULT_GARDEN_CROP_DISPLAY.sortBy,
            sortDirection:
              parsed?.sortDirection === "asc" ||
              parsed?.sortDirection === "desc"
                ? parsed.sortDirection
                : DEFAULT_GARDEN_CROP_DISPLAY.sortDirection,
          });
        } catch {
          setGardenCropDisplayState(DEFAULT_GARDEN_CROP_DISPLAY);
        }
      }

      const savedResetChangesOnRefresh = await AsyncStorage.getItem(
        "userResetChangesOnRefresh",
      );
      if (savedResetChangesOnRefresh !== null) {
        setResetChangesOnRefreshState(savedResetChangesOnRefresh === "true");
      }

      const savedBadgeSettings = await AsyncStorage.getItem(
        BADGE_SETTINGS_STORAGE_KEY,
      );
      if (savedBadgeSettings !== null) {
        try {
          setBadgeSettingsState(
            normaliseBadgeSettings(JSON.parse(savedBadgeSettings)),
          );
        } catch {
          setBadgeSettingsState(DEFAULT_BADGE_SETTINGS);
        }
      } else {
        // Carry over the pre-badge-settings health reason preference.
        const legacyShowHealthReasons = await AsyncStorage.getItem(
          LEGACY_SHOW_HEALTH_REASONS_STORAGE_KEY,
        );
        if (legacyShowHealthReasons !== null) {
          setBadgeSettingsState({
            ...DEFAULT_BADGE_SETTINGS,
            healthReasons: {
              ...DEFAULT_BADGE_SETTINGS.healthReasons,
              enabled: legacyShowHealthReasons === "true",
            },
          });
        }
      }

      const savedShowGeo = await AsyncStorage.getItem("userShowGeoFilter");
      if (savedShowGeo !== null) {
        setShowGeographicFilterState(savedShowGeo === "true");
      }

      const savedShowDei = await AsyncStorage.getItem("userShowDeiFilter");
      if (savedShowDei !== null) {
        setShowDeiFilterState(savedShowDei === "true");
      }

      const savedShowItemType = await AsyncStorage.getItem(
        "userShowItemTypeFilter",
      );
      if (savedShowItemType !== null) {
        setShowItemTypeFilterState(savedShowItemType === "true");
      }

      const savedShowExcludedLibraries = await AsyncStorage.getItem(
        "userShowExcludedLibrariesFilter",
      );
      if (savedShowExcludedLibraries !== null) {
        setShowExcludedLibrariesFilterState(
          savedShowExcludedLibraries === "true",
        );
      }

      const savedShowSyncModal =
        await AsyncStorage.getItem("userShowSyncModal");
      if (savedShowSyncModal !== null) {
        setShowSyncModalState(savedShowSyncModal === "true");
      }

      await AsyncStorage.multiRemove(["userShowShopTab", "userShowShelfTab"]);

      const savedShowPercentageIndicators = await AsyncStorage.getItem(
        "userShowPercentageIndicators",
      );
      if (savedShowPercentageIndicators !== null) {
        setShowPercentageIndicatorsState(
          savedShowPercentageIndicators === "true",
        );
      }

      const savedShowTransferPlanner = await AsyncStorage.getItem(
        "userShowTransferPlanner",
      );
      if (savedShowTransferPlanner !== null) {
        setShowTransferPlannerState(savedShowTransferPlanner === "true");
      }

      const savedAllowSimultaneousPanelExpansion = await AsyncStorage.getItem(
        "userAllowSimultaneousPanelExpansion",
      );
      if (savedAllowSimultaneousPanelExpansion !== null) {
        setAllowSimultaneousPanelExpansionState(
          savedAllowSimultaneousPanelExpansion === "true",
        );
      }

      const savedCoverImageSize = await AsyncStorage.getItem(
        "userPreferredCoverImageSize",
      );
      if (
        savedCoverImageSize &&
        ["small", "medium", "large"].includes(savedCoverImageSize)
      ) {
        setPreferredCoverImageSizeState(savedCoverImageSize as CoverImageSize);
      }

      const savedAnalyzeDataVisibility = await AsyncStorage.getItem(
        "userAnalyzeDataVisibility",
      );
      if (savedAnalyzeDataVisibility) {
        try {
          const parsed = JSON.parse(savedAnalyzeDataVisibility);
          setAnalyzeDataVisibilityState({
            ...DEFAULT_ANALYZE_DATA_VISIBILITY,
            ...parsed,
          });
        } catch {
          setAnalyzeDataVisibilityState(DEFAULT_ANALYZE_DATA_VISIBILITY);
        }
      }

      const savedAnalyzeDisplayVisibility = await AsyncStorage.getItem(
        "userAnalyzeDisplayVisibility",
      );
      if (savedAnalyzeDisplayVisibility) {
        try {
          const parsed = JSON.parse(savedAnalyzeDisplayVisibility);
          setAnalyzeDisplayVisibilityState({
            ...DEFAULT_ANALYZE_DISPLAY_VISIBILITY,
            ...parsed,
          });
        } catch {
          setAnalyzeDisplayVisibilityState(DEFAULT_ANALYZE_DISPLAY_VISIBILITY);
        }
      }

      const savedAnalyzeChartVisibility = await AsyncStorage.getItem(
        "userAnalyzeChartVisibility",
      );
      if (savedAnalyzeChartVisibility) {
        try {
          const parsed = JSON.parse(savedAnalyzeChartVisibility);
          setAnalyzeChartVisibilityState({
            ...DEFAULT_ANALYZE_CHART_VISIBILITY,
            ...parsed,
          });
        } catch {
          setAnalyzeChartVisibilityState(DEFAULT_ANALYZE_CHART_VISIBILITY);
        }
      }

      const savedCustomColours =
        await AsyncStorage.getItem("userCustomColours");
      if (savedCustomColours) {
        try {
          setCustomColoursState(JSON.parse(savedCustomColours));
        } catch {
          // ignore malformed JSON
        }
      }

      const savedCustomBase = await AsyncStorage.getItem("userCustomBaseTheme");
      if (
        savedCustomBase &&
        ["light", "dark", "modern"].includes(savedCustomBase)
      ) {
        setCustomBaseThemeState(savedCustomBase as CustomBaseTheme);
      }
    } catch (error) {
      console.error("Error loading theme preference:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const setThemeMode = async (mode: ThemeMode) => {
    const nextMode: ThemeMode =
      mode === "light" || mode === "dark" || mode === "system"
        ? mode
        : "system";

    try {
      await AsyncStorage.setItem("userThemePreference", nextMode);
      setThemeModeState(nextMode);
    } catch (error) {
      console.error("Error saving theme preference:", error);
    }
  };

  const setShowBisacFilter = async (val: boolean) => {
    setShowBisacFilterState(val);
    try {
      await AsyncStorage.setItem("userShowBisacFilter", String(val));
    } catch (error) {
      console.error("Error saving BISAC filter preference:", error);
    }
  };

  const setDisplayCreatedBy = async (val: boolean) => {
    setDisplayCreatedByState(val);
    try {
      await AsyncStorage.setItem("userDisplayCreatedBy", String(val));
    } catch (error) {
      console.error("Error saving display created by preference:", error);
    }
  };

  const setGardenViewMode = async (mode: GardenViewMode) => {
    setGardenViewModeState(mode);
    try {
      await AsyncStorage.setItem("userGardenViewMode", mode);
    } catch (error) {
      console.error("Error saving garden view mode preference:", error);
    }
  };

  const setGardenCropDisplay = async (patch: Partial<GardenCropDisplay>) => {
    const next = { ...gardenCropDisplay, ...patch };
    setGardenCropDisplayState(next);
    try {
      await AsyncStorage.setItem("userGardenCropDisplay", JSON.stringify(next));
    } catch (error) {
      console.error("Error saving garden crop display preference:", error);
    }
  };

  const setResetChangesOnRefresh = async (val: boolean) => {
    setResetChangesOnRefreshState(val);
    try {
      await AsyncStorage.setItem("userResetChangesOnRefresh", String(val));
    } catch (error) {
      console.error("Error saving reset changes on refresh preference:", error);
    }
  };

  const setBadgeSetting = async (key: BadgeKey, patch: Partial<BadgeConfig>) => {
    const next = {
      ...badgeSettings,
      [key]: { ...badgeSettings[key], ...patch },
    };
    setBadgeSettingsState(next);
    try {
      await AsyncStorage.setItem(BADGE_SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch (error) {
      console.error("Error saving badge settings preference:", error);
    }
  };

  const setShowGeographicFilter = async (val: boolean) => {
    setShowGeographicFilterState(val);
    try {
      await AsyncStorage.setItem("userShowGeoFilter", String(val));
    } catch (error) {
      console.error("Error saving geographic filter preference:", error);
    }
  };

  const setShowDeiFilter = async (val: boolean) => {
    setShowDeiFilterState(val);
    try {
      await AsyncStorage.setItem("userShowDeiFilter", String(val));
    } catch (error) {
      console.error("Error saving DEI filter preference:", error);
    }
  };

  const setShowItemTypeFilter = async (val: boolean) => {
    setShowItemTypeFilterState(val);
    try {
      await AsyncStorage.setItem("userShowItemTypeFilter", String(val));
    } catch (error) {
      console.error("Error saving item type filter preference:", error);
    }
  };

  const setShowExcludedLibrariesFilter = async (val: boolean) => {
    setShowExcludedLibrariesFilterState(val);
    try {
      await AsyncStorage.setItem("userShowExcludedLibrariesFilter", String(val));
    } catch (error) {
      console.error(
        "Error saving excluded libraries filter preference:",
        error,
      );
    }
  };

  const setShowSyncModal = async (val: boolean) => {
    setShowSyncModalState(val);
    try {
      await AsyncStorage.setItem("userShowSyncModal", String(val));
    } catch (error) {
      console.error("Error saving sync modal preference:", error);
    }
  };

  const setShowPercentageIndicators = async (val: boolean) => {
    setShowPercentageIndicatorsState(val);
    try {
      await AsyncStorage.setItem("userShowPercentageIndicators", String(val));
    } catch (error) {
      console.error("Error saving percentage indicators preference:", error);
    }
  };

  const setShowTransferPlanner = async (val: boolean) => {
    setShowTransferPlannerState(val);
    try {
      await AsyncStorage.setItem("userShowTransferPlanner", String(val));
    } catch (error) {
      console.error(
        "Error saving Transfer Planner visibility preference:",
        error,
      );
    }
  };

  const setAllowSimultaneousPanelExpansion = async (val: boolean) => {
    setAllowSimultaneousPanelExpansionState(val);
    try {
      await AsyncStorage.setItem(
        "userAllowSimultaneousPanelExpansion",
        String(val),
      );
    } catch (error) {
      console.error(
        "Error saving simultaneous panel expansion preference:",
        error,
      );
    }
  };

  const setPreferredCoverImageSize = async (size: CoverImageSize) => {
    setPreferredCoverImageSizeState(size);
    try {
      await AsyncStorage.setItem("userPreferredCoverImageSize", size);
    } catch (error) {
      console.error("Error saving preferred cover image size:", error);
    }
  };

  const setAnalyzeDataVisibility = async (
    key: AnalyzeDataVisibilityKey,
    val: boolean,
  ) => {
    const updated = { ...analyzeDataVisibility, [key]: val };
    setAnalyzeDataVisibilityState(updated);
    try {
      await AsyncStorage.setItem(
        "userAnalyzeDataVisibility",
        JSON.stringify(updated),
      );
    } catch (error) {
      console.error("Error saving analyze DATA visibility preference:", error);
    }
  };

  const setAnalyzeDisplayVisibility = async (
    key: AnalyzeDisplayVisibilityKey,
    val: boolean,
  ) => {
    const updated = { ...analyzeDisplayVisibility, [key]: val };
    setAnalyzeDisplayVisibilityState(updated);
    try {
      await AsyncStorage.setItem(
        "userAnalyzeDisplayVisibility",
        JSON.stringify(updated),
      );
    } catch (error) {
      console.error(
        "Error saving analyze DISPLAY visibility preference:",
        error,
      );
    }
  };

  const setAnalyzeChartVisibility = async (
    key: AnalyzeChartVisibilityKey,
    val: boolean,
  ) => {
    const updated = { ...analyzeChartVisibility, [key]: val };
    setAnalyzeChartVisibilityState(updated);
    try {
      await AsyncStorage.setItem(
        "userAnalyzeChartVisibility",
        JSON.stringify(updated),
      );
    } catch (error) {
      console.error("Error saving analyze CHART visibility preference:", error);
    }
  };

  const setCustomColour = async (key: CustomColourKey, value: string) => {
    const updated = { ...customColours, [key]: value };
    setCustomColoursState(updated);
    try {
      await AsyncStorage.setItem("userCustomColours", JSON.stringify(updated));
    } catch (error) {
      console.error("Error saving custom colour:", error);
    }
  };

  const resetCustomColours = async () => {
    setCustomColoursState({});
    try {
      await AsyncStorage.removeItem("userCustomColours");
    } catch (error) {
      console.error("Error resetting custom colours:", error);
    }
  };

  const setCustomBaseTheme = async (base: CustomBaseTheme) => {
    setCustomBaseThemeState(base);
    try {
      await AsyncStorage.setItem("userCustomBaseTheme", base);
    } catch (error) {
      console.error("Error saving custom base theme:", error);
    }
  };

  const contextValue: ThemeContextType = {
    theme: actualTheme,
    themeMode,
    colours,
    setThemeMode,
    isLoading,
    displayCreatedBy,
    setDisplayCreatedBy,
    gardenViewMode,
    setGardenViewMode,
    gardenCropDisplay,
    setGardenCropDisplay,
    resetChangesOnRefresh,
    setResetChangesOnRefresh,
    badgeSettings,
    setBadgeSetting,
    showBisacFilter,
    setShowBisacFilter,
    showGeographicFilter,
    setShowGeographicFilter,
    showDeiFilter,
    setShowDeiFilter,
    showItemTypeFilter,
    setShowItemTypeFilter,
    showExcludedLibrariesFilter,
    setShowExcludedLibrariesFilter,
    showSyncModal,
    setShowSyncModal,
    showPercentageIndicators,
    setShowPercentageIndicators,
    showTransferPlanner,
    setShowTransferPlanner,
    allowSimultaneousPanelExpansion,
    setAllowSimultaneousPanelExpansion,
    preferredCoverImageSize,
    setPreferredCoverImageSize,
    analyzeDataVisibility,
    setAnalyzeDataVisibility,
    analyzeDisplayVisibility,
    setAnalyzeDisplayVisibility,
    analyzeChartVisibility,
    setAnalyzeChartVisibility,
    customColours,
    customBaseTheme,
    setCustomColour,
    resetCustomColours,
    setCustomBaseTheme,
  };

  return (
    <ThemeContext.Provider value={contextValue}>
      {children}
    </ThemeContext.Provider>
  );
};
