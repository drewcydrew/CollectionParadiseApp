import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

interface SaveCropPreferencesContextType {
  openAfterSaving: boolean;
  isLoading: boolean;
  setOpenAfterSaving: (value: boolean) => Promise<void>;
}

const STORAGE_KEY = "saveCropOpenAfterSaving";

const SaveCropPreferencesContext = createContext<
  SaveCropPreferencesContextType | undefined
>(undefined);

export const SaveCropPreferencesProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const [openAfterSaving, setOpenAfterSavingState] = useState(true);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadPreference = async () => {
      try {
        const storedValue = await AsyncStorage.getItem(STORAGE_KEY);
        if (storedValue !== null) {
          setOpenAfterSavingState(storedValue === "true");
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

  return (
    <SaveCropPreferencesContext.Provider
      value={{ openAfterSaving, isLoading, setOpenAfterSaving }}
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
