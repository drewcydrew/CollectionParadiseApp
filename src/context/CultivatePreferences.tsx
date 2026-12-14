import React, {
  createContext,
  useState,
  useContext,
  ReactNode,
  useEffect,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

// Type for filter modes
export type FilterMode = "weeding" | "find" | "transfer";

// Types for filter defaults
interface WeedingDefaults {
  libraryCode: string | string[]; // Updated to support arrays
  collectionCode: string | string[]; // Updated to support arrays
  filterType: string;
  threshold: string;
  inactiveMonths: string;
  yearsOld: string;
  createdYears: string;
}

interface FindDefaults {
  statusType: string | string[];
  inactiveWeeks: string;
}

interface TransferDefaults {
  libraryCode: string | string[]; // Updated to support arrays
  collectionCode: string | string[]; // Updated to support arrays
  minCharges: string;
  inactiveMonths: string;
  createdYears: string;
}

// Add analyze defaults interface
interface AnalyzeDefaults {
  libraryCode: string | string[];
  collectionCode: string | string[];
  author: string;
  title: string;
  subject?: string;
  bisacCode?: string | string[];
  geoCode?: string | string[];
  deiCode?: string | string[];
  itemTypeCode?: string | string[];
  excludedLibraries?: string | string[];
  /** Library codes: leave out titles with any copy available at these libraries. */
  notAvailableAt?: string[];
  /** Transaction locations: leave out titles ever borrowed at these locations. */
  neverBorrowedAt?: string[];
  /** Item statuses for Cultivate's optional Status filter; empty means all. */
  statusCodes?: string[];
}

// NEW: Add analysis panel preferences interface
export interface AnalysisPanelPreferences {
  age: {
    minValue: string;
    maxValue: string;
  };
  activity: {
    minValue: string;
    maxValue: string;
  };
  checkouts: {
    minValue: string;
    maxValue: string;
  };
}

interface FilterDefaults {
  weeding: WeedingDefaults;
  find: FindDefaults;
  transfer: TransferDefaults;
  analyze: AnalyzeDefaults;
}

// Minimal context with only filter settings
interface SearchPreferencesContextType {
  // Current mode (needed for display purposes)
  currentMode: FilterMode;
  setCurrentMode: (mode: FilterMode) => void;
  isPreferencesReady: boolean;

  // Filter settings functions
  getDefaultFilterSettings: (
    mode: FilterMode | "analyze",
  ) => WeedingDefaults | FindDefaults | TransferDefaults | AnalyzeDefaults;
  saveDefaultFilterSettings: (
    mode: FilterMode | "analyze",
    settings:
      WeedingDefaults | FindDefaults | TransferDefaults | AnalyzeDefaults,
  ) => void;

  // Analyze-specific functions
  getAnalyzeDefaults: () => AnalyzeDefaults;
  saveAnalyzeDefaults: (defaults: AnalyzeDefaults) => void;
  /** Merges fields into the analyze defaults; safe to call several times in a row. */
  patchAnalyzeDefaults: (patch: Partial<AnalyzeDefaults>) => void;

  // NEW: Add analysis panel preference method types
  getAnalysisPanelPreferences: () => AnalysisPanelPreferences;
  saveAnalysisPanelPreferences: (
    prefs: AnalysisPanelPreferences,
  ) => Promise<void>;
  updateAnalysisPanelPreference: (
    type: keyof AnalysisPanelPreferences,
    minValue: string,
    maxValue: string,
  ) => Promise<void>;
}

const SearchPreferenceContext = createContext<
  SearchPreferencesContextType | undefined
>(undefined);

export const SearchPreferencesProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  // Current filter mode
  const [currentMode, setCurrentMode] = useState<FilterMode>("weeding");
  const [isPreferencesReady, setIsPreferencesReady] = useState(false);

  // Default filter settings - updated to use arrays for collection codes too
  const [defaultFilterSettings, setDefaultFilterSettings] =
    useState<FilterDefaults>({
      weeding: {
        libraryCode: ["Alexandria (Library of)"], // Changed to array
        collectionCode: ["All Collections"], // Changed to array
        filterType: "grubby",
        threshold: "8",
        inactiveMonths: "8",
        yearsOld: "3",
        createdYears: "10",
      },
      find: {
        statusType: ["missing", "claimed", "intransit"],
        inactiveWeeks: "5",
      },
      transfer: {
        libraryCode: ["Mazarin Library"], // Changed to array
        collectionCode: ["Science Fiction"], // Changed to array
        minCharges: "0",
        inactiveMonths: "0",
        createdYears: "0",
      },
      analyze: {
        libraryCode: ["ALL_LIBRARIES"], // Changed to array with default
        collectionCode: ["ALL"], // Changed to array with default
        author: "",
        title: "",
        subject: "",
        bisacCode: ["ALL_BISAC"],
        geoCode: ["ALL_GEO"],
        deiCode: ["ALL_DEI"],
        itemTypeCode: ["ALL_ITEM_TYPES"],
        excludedLibraries: ["NONE"],
        notAvailableAt: [],
        neverBorrowedAt: [],
      },
    });

  // NEW: Add analysis panel preferences state
  const [analysisPanelPreferences, setAnalysisPanelPreferences] =
    useState<AnalysisPanelPreferences>({
      age: { minValue: "0", maxValue: "" },
      activity: { minValue: "0", maxValue: "" },
      checkouts: { minValue: "0", maxValue: "" },
    });

  // Load preferences on initialization
  useEffect(() => {
    const loadPreferences = async () => {
      try {
        // Load default filter settings
        const storedDefaults = await AsyncStorage.getItem("filterDefaultsDev");
        if (storedDefaults) {
          const parsed = JSON.parse(storedDefaults);

          // Migration: Convert old string values to arrays
          const migratedDefaults = { ...parsed };

          // Migrate library codes
          if (
            migratedDefaults.weeding?.libraryCode &&
            typeof migratedDefaults.weeding.libraryCode === "string"
          ) {
            migratedDefaults.weeding.libraryCode = [
              migratedDefaults.weeding.libraryCode,
            ];
          }

          if (
            migratedDefaults.transfer?.libraryCode &&
            typeof migratedDefaults.transfer.libraryCode === "string"
          ) {
            migratedDefaults.transfer.libraryCode = [
              migratedDefaults.transfer.libraryCode,
            ];
          }

          if (
            migratedDefaults.analyze?.libraryCode &&
            typeof migratedDefaults.analyze.libraryCode === "string"
          ) {
            migratedDefaults.analyze.libraryCode = [
              migratedDefaults.analyze.libraryCode,
            ];
          }

          // NEW: Migrate collection codes
          if (
            migratedDefaults.weeding?.collectionCode &&
            typeof migratedDefaults.weeding.collectionCode === "string"
          ) {
            migratedDefaults.weeding.collectionCode = [
              migratedDefaults.weeding.collectionCode,
            ];
          }

          if (
            migratedDefaults.transfer?.collectionCode &&
            typeof migratedDefaults.transfer.collectionCode === "string"
          ) {
            migratedDefaults.transfer.collectionCode = [
              migratedDefaults.transfer.collectionCode,
            ];
          }

          if (
            migratedDefaults.analyze?.collectionCode &&
            typeof migratedDefaults.analyze.collectionCode === "string"
          ) {
            migratedDefaults.analyze.collectionCode = [
              migratedDefaults.analyze.collectionCode,
            ];
          }

          setDefaultFilterSettings(migratedDefaults);
        }

        // Load current mode
        const storedMode = await AsyncStorage.getItem("currentFilterMode");
        if (storedMode) {
          setCurrentMode(storedMode as FilterMode);
        }

        // NEW: Load analysis panel preferences
        const analysisPrefsString = await AsyncStorage.getItem(
          "analysisPanelPreferences",
        );
        if (analysisPrefsString) {
          const analysisPrefs = JSON.parse(analysisPrefsString);
          setAnalysisPanelPreferences(analysisPrefs);
        }
      } catch (error) {
        console.error("Error loading preferences:", error);
      } finally {
        setIsPreferencesReady(true);
      }
    };

    loadPreferences();
  }, []);

  // Function to get default filter settings for a specific mode
  const getDefaultFilterSettings = (mode: FilterMode | "analyze") => {
    return defaultFilterSettings[mode];
  };

  // Function to save default filter settings
  const saveDefaultFilterSettings = (
    mode: FilterMode | "analyze",
    settings:
      WeedingDefaults | FindDefaults | TransferDefaults | AnalyzeDefaults,
  ) => {
    const updatedSettings = { ...defaultFilterSettings, [mode]: settings };
    setDefaultFilterSettings(updatedSettings);

    AsyncStorage.setItem(
      "filterDefaultsDev",
      JSON.stringify(updatedSettings),
    ).catch((err) => console.error("Error saving filter defaults:", err));
  };

  // Analyze-specific helper functions
  const getAnalyzeDefaults = (): AnalyzeDefaults => {
    return defaultFilterSettings.analyze;
  };

  const saveAnalyzeDefaults = (defaults: AnalyzeDefaults) => {
    saveDefaultFilterSettings("analyze", defaults);
  };

  const patchAnalyzeDefaults = (patch: Partial<AnalyzeDefaults>) => {
    setDefaultFilterSettings((previous) => {
      const updated = { ...previous, analyze: { ...previous.analyze, ...patch } };
      AsyncStorage.setItem("filterDefaultsDev", JSON.stringify(updated)).catch(
        (err) => console.error("Error saving filter defaults:", err),
      );
      return updated;
    });
  };

  // NEW: Save analysis panel preferences function
  const saveAnalysisPanelPreferences = async (
    prefs: AnalysisPanelPreferences,
  ) => {
    try {
      await AsyncStorage.setItem(
        "analysisPanelPreferences",
        JSON.stringify(prefs),
      );
      setAnalysisPanelPreferences(prefs);
    } catch (error) {
      console.error("Error saving analysis panel preferences:", error);
    }
  };

  // NEW: Get analysis panel preferences function
  const getAnalysisPanelPreferences = (): AnalysisPanelPreferences => {
    return analysisPanelPreferences;
  };

  // NEW: Update specific analysis panel preference
  const updateAnalysisPanelPreference = async (
    type: keyof AnalysisPanelPreferences,
    minValue: string,
    maxValue: string,
  ) => {
    const newPrefs = {
      ...analysisPanelPreferences,
      [type]: { minValue, maxValue },
    };
    await saveAnalysisPanelPreferences(newPrefs);
  };

  // Update the mode and save to AsyncStorage
  const handleSetCurrentMode = (mode: FilterMode) => {
    setCurrentMode(mode);
    AsyncStorage.setItem("currentFilterMode", mode).catch((err) =>
      console.error("Error saving filter mode:", err),
    );
  };

  const value: SearchPreferencesContextType = {
    currentMode,
    setCurrentMode: handleSetCurrentMode,
    isPreferencesReady,
    getDefaultFilterSettings,
    saveDefaultFilterSettings,
    getAnalyzeDefaults,
    saveAnalyzeDefaults,
    patchAnalyzeDefaults,
    // NEW: Add analysis panel preference methods
    getAnalysisPanelPreferences,
    saveAnalysisPanelPreferences,
    updateAnalysisPanelPreference,
  };

  return (
    <SearchPreferenceContext.Provider value={value}>
      {children}
    </SearchPreferenceContext.Provider>
  );
};

export const usePreferences = () => {
  const context = useContext(SearchPreferenceContext);
  if (context === undefined) {
    throw new Error(
      "usePreferences must be used within a SearchPreferencesProvider",
    );
  }
  return context;
};
