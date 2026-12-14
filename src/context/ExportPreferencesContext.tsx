import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  ReactNode,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ExportSortMode } from "../utils/bookHelpers";
import {
  DEFAULT_RECENT_LOAN_MONTHS,
  RECENT_LOAN_MONTH_OPTIONS,
} from "../utils/bookExportFields";
import {
  createDefaultCsvColumns,
  CsvColumnPreference,
  normalizeCsvColumns,
} from "../utils/csvColumnKeys";
import {
  DEFAULT_DATE_MODES,
  DateModes,
  normalizeDateModes,
} from "../utils/dateFormatting";

const EXPORT_PREFERENCES_KEY = "exportPreferences:v1";

export type ExportFormat = "csv" | "html" | "gallery" | "carousel" | "pdf";

export interface LibraryFieldToggles {
  includeBarcode: boolean;
  includeCallNumber: boolean;
  includeCollection: boolean;
  includeLibraryCode: boolean;
  includeItemType: boolean;
  includeItemStatus: boolean;
  includeCreatedDate: boolean;
  includeLegacyCharges: boolean;
  includeLastActivity: boolean;
  includeCategories: boolean;
  includeStatus: boolean;
  includeOnlyCopy: boolean;
  includeAvailableAt: boolean;
  includePreviouslyAt: boolean;
  includeLoans: boolean;
  includeItemPrice: boolean;
  includeAverageAnnualTurnover: boolean;
  includeIsOnLoan: boolean;
}

export type CsvSortDirection = "asc" | "desc";

export interface CsvExportPreferences {
  /** Schema version of these defaults. Saved CSV preferences with another version are replaced with the current defaults. */
  version: number;
  /** Every CSV column in output order, with its inclusion state. */
  columns: CsvColumnPreference[];
  /** Id of the output column the export is sorted by (`${key}:${headerIndex}`), or null for original order. */
  sortKey: string | null;
  sortDirection: CsvSortDirection;
  /** How each date field is exported: as a date, or as days or years since that date. */
  dateModes: DateModes;
  /** Removes text before the first digit in the Call Number column. */
  stripCallNumberLeadingText: boolean;
  /** Adds an annual average column after the Lifetime Loans column. */
  includeLifetimeAverage: boolean;
  /** Adds an annual average column after the Recent Loans column. */
  includeRecentAverage: boolean;
  /** Months of checkout history counted in Recent Loans, including the current month. */
  recentLoanMonths: number;
  /** Exports "Last, First" author names as "First Last". */
  flipAuthorName: boolean;
  /** Saves the same rows and columns as a tab-delimited .txt file instead of a .csv file. */
  exportAsTxt: boolean;
  /** Saves the same rows and columns as a .xlsx file instead of a .csv file. Mutually exclusive with exportAsTxt. */
  exportAsXlsx: boolean;
}

export interface HtmlExportPreferences {
  showHeaderImage: boolean;
  showTitle: boolean;
  showSubtitle: boolean;
  showNumbers: boolean;
  includeIsbn: boolean;
  includeLibraryFields: boolean;
  includeOpenLibraryData: boolean;
  includeMetadata: boolean;
  reformatAuthor: boolean;
  backgroundColor: string;
  textColour: string;
  layout: "cover-left" | "cover-right" | "cover-center";
  showBranding: boolean;
  titleText: string;
  subtitleText: string;
  coverWidth: number;
  itemSpacing: number;
  sortMode: ExportSortMode;
}

export interface GalleryExportPreferences {
  includeIsbn: boolean;
  includeLibraryFields: boolean;
  includeOpenLibraryData: boolean;
  itemWidth: number;
  itemHeight: number;
  gap: number;
  booksPerRow: number;
  showTitles: boolean;
  showTooltips: boolean;
  showHeaderImage: boolean;
  showTitle: boolean;
  showSubtitle: boolean;
  backgroundColor: string;
  textColour: string;
  titleText: string;
  subtitleText: string;
  sortMode: ExportSortMode;
}

export interface CarouselExportPreferences {
  includeIsbn: boolean;
  includeLibraryFields: boolean;
  includeOpenLibraryData: boolean;
  cardsPerView: number;
  itemWidth: number;
  itemHeight: number;
  gap: number;
  showTitles: boolean;
  showArrows: boolean;
  overlayArrows: boolean;
  showIndicators: boolean;
  showTooltips: boolean;
  showTitle: boolean;
  showSubtitle: boolean;
  textColour: string;
  backgroundColor: string;
  titleText: string;
  subtitleText: string;
  sortMode: ExportSortMode;
}

export type PdfLayout = "list" | "gallery";

export interface PdfExportPreferences {
  /** One row per book, or a grid of covers with the details underneath. */
  layout: PdfLayout;
  /** Books across each page in the gallery layout. */
  galleryColumns: number;
  showHeaderImage: boolean;
  showTitle: boolean;
  showSubtitle: boolean;
  titleText: string;
  subtitleText: string;
  showNumbers: boolean;
  showCoverImages: boolean;
  includeIsbn: boolean;
  includeLibraryFields: boolean;
  includeMetadata: boolean;
  showFoundBox: boolean;
  showNotFoundBox: boolean;
  sortMode: ExportSortMode;
}

export interface ExportPreferencesState {
  csv: CsvExportPreferences;
  html: HtmlExportPreferences;
  gallery: GalleryExportPreferences;
  carousel: CarouselExportPreferences;
  pdf: PdfExportPreferences;
}

interface ExportPreferencesContextType {
  isLoading: boolean;
  getFormatPreferences: <T extends ExportFormat>(
    format: T,
  ) => ExportPreferencesState[T];
  setFormatPreferences: <T extends ExportFormat>(
    format: T,
    preferences: ExportPreferencesState[T],
  ) => Promise<void>;
  updateFormatPreferences: <T extends ExportFormat>(
    format: T,
    updates: Partial<ExportPreferencesState[T]>,
  ) => Promise<void>;
  resetFormatPreferences: (format: ExportFormat) => Promise<void>;
  resetAllExportPreferences: () => Promise<void>;
}

const CSV_PREFERENCES_VERSION = 3;

export const PDF_GALLERY_MIN_COLUMNS = 3;
export const PDF_GALLERY_MAX_COLUMNS = 6;

const createDefaultCsvPreferences = (): CsvExportPreferences => ({
  version: CSV_PREFERENCES_VERSION,
  columns: createDefaultCsvColumns(),
  sortKey: null,
  sortDirection: "asc",
  dateModes: { ...DEFAULT_DATE_MODES },
  stripCallNumberLeadingText: true,
  includeLifetimeAverage: false,
  includeRecentAverage: false,
  recentLoanMonths: DEFAULT_RECENT_LOAN_MONTHS,
  flipAuthorName: false,
  exportAsTxt: false,
  exportAsXlsx: false,
});

const defaultState: ExportPreferencesState = {
  csv: createDefaultCsvPreferences(),
  html: {
    showHeaderImage: true,
    showTitle: true,
    showSubtitle: true,
    showNumbers: true,
    includeIsbn: true,
    includeLibraryFields: false,
    includeOpenLibraryData: false,
    includeMetadata: false,
    reformatAuthor: false,
    backgroundColor: "#ffffff",
    textColour: "#0071bb",
    layout: "cover-left",
    showBranding: false,
    titleText: "",
    subtitleText: "",
    coverWidth: 120,
    itemSpacing: 36,
    sortMode: "original",
  },
  gallery: {
    includeIsbn: true,
    includeLibraryFields: false,
    includeOpenLibraryData: false,
    itemWidth: 120,
    itemHeight: 185,
    gap: 8,
    booksPerRow: 4,
    showTitles: false,
    showTooltips: true,
    showHeaderImage: true,
    showTitle: true,
    showSubtitle: true,
    backgroundColor: "#ffffff",
    textColour: "#0071bb",
    titleText: "",
    subtitleText: "",
    sortMode: "original",
  },
  carousel: {
    includeIsbn: true,
    includeLibraryFields: false,
    includeOpenLibraryData: false,
    cardsPerView: 4,
    itemWidth: 130,
    itemHeight: 200,
    gap: 8,
    showTitles: false,
    showArrows: true,
    overlayArrows: true,
    showIndicators: true,
    showTooltips: true,
    showTitle: true,
    showSubtitle: true,
    textColour: "#0071bb",
    backgroundColor: "#ffffff",
    titleText: "",
    subtitleText: "",
    sortMode: "original",
  },
  pdf: {
    layout: "list",
    galleryColumns: 4,
    showHeaderImage: true,
    showTitle: true,
    showSubtitle: true,
    titleText: "",
    subtitleText: "",
    showNumbers: true,
    showCoverImages: true,
    includeIsbn: true,
    includeLibraryFields: false,
    includeMetadata: false,
    showFoundBox: true,
    showNotFoundBox: true,
    sortMode: "original",
  },
};

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

/**
 * Saved CSV preferences from an older defaults version (or from before column
 * ordering existed) are replaced with the current defaults.
 */
function mergeCsvPrefs(incoming: any): CsvExportPreferences {
  if (!incoming || typeof incoming !== "object") return createDefaultCsvPreferences();
  if (incoming.version !== CSV_PREFERENCES_VERSION || !Array.isArray(incoming.columns)) {
    return createDefaultCsvPreferences();
  }
  return {
    version: CSV_PREFERENCES_VERSION,
    columns: normalizeCsvColumns(incoming.columns),
    sortKey: typeof incoming.sortKey === "string" ? incoming.sortKey : null,
    sortDirection: incoming.sortDirection === "desc" ? "desc" : "asc",
    dateModes: normalizeDateModes(incoming.dateModes),
    stripCallNumberLeadingText: incoming.stripCallNumberLeadingText !== false,
    includeLifetimeAverage: incoming.includeLifetimeAverage === true,
    includeRecentAverage: incoming.includeRecentAverage === true,
    recentLoanMonths: RECENT_LOAN_MONTH_OPTIONS.includes(incoming.recentLoanMonths)
      ? incoming.recentLoanMonths
      : DEFAULT_RECENT_LOAN_MONTHS,
    flipAuthorName: incoming.flipAuthorName === true,
    exportAsTxt: incoming.exportAsTxt === true,
    exportAsXlsx: incoming.exportAsXlsx === true,
  };
}

function mergeStateWithDefaults(incoming: any): ExportPreferencesState {
  const merged: ExportPreferencesState = {
    csv: mergeCsvPrefs(incoming?.csv),
    html: {
      ...defaultState.html,
      ...(incoming?.html ?? {}),
    },
    gallery: {
      ...defaultState.gallery,
      ...(incoming?.gallery ?? {}),
    },
    carousel: {
      ...defaultState.carousel,
      ...(incoming?.carousel ?? {}),
    },
    pdf: {
      ...defaultState.pdf,
      ...(incoming?.pdf ?? {}),
    },
  };

  merged.html.coverWidth = clamp(merged.html.coverWidth, 60, 200);
  merged.html.itemSpacing = clamp(merged.html.itemSpacing, 0, 80);

  merged.gallery.itemWidth = clamp(merged.gallery.itemWidth, 50, 250);
  merged.gallery.itemHeight = clamp(merged.gallery.itemHeight, 75, 380);
  merged.gallery.gap = clamp(merged.gallery.gap, 0, 40);
  merged.gallery.booksPerRow = clamp(merged.gallery.booksPerRow, 1, 8);

  merged.carousel.cardsPerView = clamp(merged.carousel.cardsPerView, 2, 8);
  merged.carousel.itemWidth = clamp(merged.carousel.itemWidth, 50, 250);
  merged.carousel.itemHeight = clamp(merged.carousel.itemHeight, 75, 380);
  merged.carousel.gap = clamp(merged.carousel.gap, 0, 40);

  merged.pdf.layout = merged.pdf.layout === "gallery" ? "gallery" : "list";
  merged.pdf.galleryColumns = clamp(
    Math.round(Number(merged.pdf.galleryColumns)) || defaultState.pdf.galleryColumns,
    PDF_GALLERY_MIN_COLUMNS,
    PDF_GALLERY_MAX_COLUMNS,
  );

  return merged;
}

/** Two levels deep — enough for nested option groups like libraryFieldToggles. */
function areFormatPreferencesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (
    typeof a !== "object" ||
    typeof b !== "object" ||
    a === null ||
    b === null
  ) {
    return false;
  }

  const aRecord = a as Record<string, unknown>;
  const bRecord = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(aRecord), ...Object.keys(bRecord)]);

  for (const key of keys) {
    const aValue = aRecord[key];
    const bValue = bRecord[key];
    if (aValue === bValue) continue;

    if (Array.isArray(aValue) || Array.isArray(bValue)) {
      if (JSON.stringify(aValue) === JSON.stringify(bValue)) continue;
      return false;
    }

    if (
      typeof aValue === "object" &&
      typeof bValue === "object" &&
      aValue !== null &&
      bValue !== null
    ) {
      const aNested = aValue as Record<string, unknown>;
      const bNested = bValue as Record<string, unknown>;
      const nestedKeys = new Set([
        ...Object.keys(aNested),
        ...Object.keys(bNested),
      ]);
      if ([...nestedKeys].every((k) => aNested[k] === bNested[k])) continue;
    }

    return false;
  }

  return true;
}

const ExportPreferencesContext = createContext<
  ExportPreferencesContextType | undefined
>(undefined);

export const ExportPreferencesProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const [isLoading, setIsLoading] = useState(true);
  const [state, setState] = useState<ExportPreferencesState>(defaultState);
  // Mutators read from the ref so their identities stay stable across updates;
  // an unstable updateFormatPreferences causes render loops in consumers.
  const stateRef = useRef(state);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const loadPreferences = async () => {
      try {
        const stored = await AsyncStorage.getItem(EXPORT_PREFERENCES_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          setState(mergeStateWithDefaults(parsed));
        }
      } catch (error) {
        console.error("Error loading export preferences:", error);
        setState(defaultState);
      } finally {
        setIsLoading(false);
      }
    };

    loadPreferences();
  }, []);

  const persistState = useCallback(async (next: ExportPreferencesState) => {
    try {
      await AsyncStorage.setItem(EXPORT_PREFERENCES_KEY, JSON.stringify(next));
    } catch (error) {
      console.error("Error saving export preferences:", error);
    }
  }, []);

  const getFormatPreferences = useCallback(
    <T extends ExportFormat>(format: T): ExportPreferencesState[T] => {
      return state[format];
    },
    [state],
  );

  const setFormatPreferences = useCallback(
    async <T extends ExportFormat>(
      format: T,
      preferences: ExportPreferencesState[T],
    ) => {
      const current = stateRef.current;
      const nextState = mergeStateWithDefaults({
        ...current,
        [format]: preferences,
      });
      if (areFormatPreferencesEqual(current[format], nextState[format])) return;

      stateRef.current = nextState;
      setState(nextState);
      await persistState(nextState);
    },
    [persistState],
  );

  const updateFormatPreferences = useCallback(
    async <T extends ExportFormat>(
      format: T,
      updates: Partial<ExportPreferencesState[T]>,
    ) => {
      const current = stateRef.current;
      const nextState = mergeStateWithDefaults({
        ...current,
        [format]: {
          ...current[format],
          ...updates,
        },
      });
      if (areFormatPreferencesEqual(current[format], nextState[format])) return;

      stateRef.current = nextState;
      setState(nextState);
      await persistState(nextState);
    },
    [persistState],
  );

  const resetFormatPreferences = useCallback(
    async (format: ExportFormat) => {
      const nextState = {
        ...stateRef.current,
        [format]: defaultState[format],
      };
      stateRef.current = nextState;
      setState(nextState);
      await persistState(nextState);
    },
    [persistState],
  );

  const resetAllExportPreferences = useCallback(async () => {
    stateRef.current = defaultState;
    setState(defaultState);
    await persistState(defaultState);
  }, [persistState]);

  return (
    <ExportPreferencesContext.Provider
      value={{
        isLoading,
        getFormatPreferences,
        setFormatPreferences,
        updateFormatPreferences,
        resetFormatPreferences,
        resetAllExportPreferences,
      }}
    >
      {children}
    </ExportPreferencesContext.Provider>
  );
};

export const useExportPreferences = () => {
  const context = useContext(ExportPreferencesContext);
  if (!context) {
    throw new Error(
      "useExportPreferences must be used within an ExportPreferencesProvider",
    );
  }
  return context;
};
