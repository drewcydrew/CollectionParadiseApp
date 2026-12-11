import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { SpreadsheetFormat } from "../utils/spreadsheetExport";

interface SaveCropPreferencesContextType {
  openAfterSaving: boolean;
  isLoading: boolean;
  setOpenAfterSaving: (value: boolean) => Promise<void>;
  /** Format last chosen when saving items as a spreadsheet instead of a crop. */
  spreadsheetFormat: SpreadsheetFormat;
  setSpreadsheetFormat: (value: SpreadsheetFormat) => Promise<void>;
}

const STORAGE_KEY = "saveCropOpenAfterSaving";
const FORMAT_STORAGE_KEY = "saveItemsSpreadsheetFormat";

const SaveCropPreferencesContext = createContext<
  SaveCropPreferencesContextType | undefined
>(undefined);

export const SaveCropPreferencesProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const [openAfterSaving, setOpenAfterSavingState] = useState(true);
  const [spreadsheetFormat, setSpreadsheetFormatState] =
    useState<SpreadsheetFormat>("xlsx");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadPreference = async () => {
      try {
        const [storedValue, storedFormat] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEY),
          AsyncStorage.getItem(FORMAT_STORAGE_KEY),
        ]);
        if (storedValue !== null) {
          setOpenAfterSavingState(storedValue === "true");
        }
        if (storedFormat === "csv" || storedFormat === "xlsx") {
          setSpreadsheetFormatState(storedFormat);
        }
      } catch (error) {
        console.error("Error loading save-crop preference:", error);
      } finally {
        setIsLoading(false);
      }
    };

    loadPreference();
  }, []);

  const setOpenAfterSaving = useCallback(async (value: boolean) => {
    setOpenAfterSavingState(value);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, String(value));
    } catch (error) {
      console.error("Error saving save-crop preference:", error);
    }
  }, []);

  const setSpreadsheetFormat = useCallback(async (value: SpreadsheetFormat) => {
    setSpreadsheetFormatState(value);
    try {
      await AsyncStorage.setItem(FORMAT_STORAGE_KEY, value);
    } catch (error) {
      console.error("Error saving spreadsheet format preference:", error);
    }
  }, []);

  return (
    <SaveCropPreferencesContext.Provider
      value={{
        openAfterSaving,
        isLoading,
        setOpenAfterSaving,
        spreadsheetFormat,
        setSpreadsheetFormat,
      }}
    >
      {children}
    </SaveCropPreferencesContext.Provider>
  );
};

export const useSaveCropPreferences = () => {
  const context = useContext(SaveCropPreferencesContext);
  if (!context) {
    throw new Error(
      "useSaveCropPreferences must be used within SaveCropPreferencesProvider",
    );
  }
  return context;
};
