import type { CollectionGroups } from "../../utils/collectionGroupings";
import { useState, useRef, useEffect, useCallback } from "react";
import { Animated } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Crop, Book } from "../../types/types";
import {
  DEFAULT_VISIBLE_TABLE_COLUMNS,
  HARVEST_VISIBLE_TABLE_COLUMNS_STORAGE_KEY,
  normalizeVisibleTableColumns,
  TableColumnKey,
} from "../components/BookTableColumns";
import { LibraryAvailability } from "./useBookAvailabilityLookup";

export type ViewMode = "list" | "gallery" | "charts" | "scorecard";

/** Books removed by the most recent bulk delete, kept so the delete can be undone. */
export interface UndoDeleteState {
  ids: string[];
  count: number;
  /** Changes on every delete so the toast restarts its timer. */
  key: number;
}

export interface HarvestState {
  // View state
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  
  // Filter state
  selectedCollections: string[];
  setSelectedCollections: (collections: string[]) => void;
  selectedLibraries: string[];
  setSelectedLibraries: (libraries: string[]) => void;
  // NEW: Status filter state
  selectedStatuses: string[];
  setSelectedStatuses: (statuses: string[]) => void;
  // NEW: Location filter state
  selectedLocations: string[];
  setSelectedLocations: (locations: string[]) => void;
  filterText: string;
  setFilterText: (text: string) => void;
  // NEW: Only Copy filter state
  showOnlyCopyOnly: "all" | "one" | "multiple";
  setShowOnlyCopyOnly: (filter: "all" | "one" | "multiple") => void;
  
  // Sort state
  sortBy: "none" | "checkouts" | "activity" | "created" | "call_no" | "item_status" | "only_copy" | "availability" | "previously_at" | "item_type" | "author" | "title" | "library" | "collection" | "barcode" | "notes";
  setSortBy: (sortBy: "none" | "checkouts" | "activity" | "created" | "call_no" | "item_status" | "only_copy" | "availability" | "previously_at" | "item_type" | "author" | "title" | "library" | "collection" | "barcode" | "notes") => void;
  sortDirection: "asc" | "desc";
  setSortDirection: (direction: "asc" | "desc") => void;
  
  // NEW: Show selected items filter
  showSelectedItems: boolean;
  setShowSelectedItems: (show: boolean) => void;
  
  // Loading states
  isLoadingCovers: boolean;
  setIsLoadingCovers: (loading: boolean) => void;
  isLoadingMetadata: boolean;
  setIsLoadingMetadata: (loading: boolean) => void;
  isLoadingCheckoutHistory: boolean;
  setIsLoadingCheckoutHistory: (loading: boolean) => void;
  isLoadingTitleCheckoutHistory: boolean;
  setIsLoadingTitleCheckoutHistory: (loading: boolean) => void;
  isLoadingAuthorCheckoutHistory: boolean;
  setIsLoadingAuthorCheckoutHistory: (loading: boolean) => void;
  isLoadingIsbns: boolean;
  setIsLoadingIsbns: (loading: boolean) => void;
  
  // Progress states
  coverProgress: any;
  setCoverProgress: (progress: any) => void;
  metadataProgress: any;
  setMetadataProgress: (progress: any) => void;
  isbnProgress: any;
  setIsbnProgress: (progress: any) => void;
  
  // Modal states
  coverCompletionModalVisible: boolean;
  setCoverCompletionModalVisible: (visible: boolean) => void;
  coverCompletionData: any;
  setCoverCompletionData: (data: any) => void;
  metadataCompletionModalVisible: boolean;
  setMetadataCompletionModalVisible: (visible: boolean) => void;
  metadataCompletionData: any;
  setMetadataCompletionData: (data: any) => void;
  isbnCompletionModalVisible: boolean;
  setIsbnCompletionModalVisible: (visible: boolean) => void;
  isbnCompletionData: any;
  setIsbnCompletionData: (data: any) => void;
  
  // NEW: Add Books modal state
  addBooksModalVisible: boolean;
  setAddBooksModalVisible: (visible: boolean) => void;
  
  // NEW: BarcodeSearch modal state
  barcodeSearchModalVisible: boolean;
  setBarcodeSearchModalVisible: (visible: boolean) => void;
  
  // NEW: BarcodeScanner modal state
  barcodeScannerModalVisible: boolean;
  setBarcodeScannerModalVisible: (visible: boolean) => void;
  
  // Animation
  saveButtonOpacity: Animated.Value;
  
  // Cache
  chartDataCache: React.MutableRefObject<{ books: Book[] | null; collectionGroups?: CollectionGroups; chartSections: any }>;
  currentCropId: React.MutableRefObject<string | null>;

  isHeaderExpanded: boolean;
  setIsHeaderExpanded: (expanded: boolean) => void;

  // NEW: Confirmation modal state
  confirmationModalVisible: boolean;
  setConfirmationModalVisible: (visible: boolean) => void;
  confirmationModalData: {
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    confirmStyle?: "default" | "destructive";
    onConfirm: () => void;
  } | null;
  setConfirmationModalData: (data: any) => void;

  // Undo toast for the most recent bulk delete
  undoDelete: UndoDeleteState | null;
  setUndoDelete: (value: UndoDeleteState | null) => void;

  // Badge visibility and filter states
  showBadges: boolean;
  setShowBadges: (show: boolean) => void;
  // Indicates that handleCalculateOnlyCopyStatus is running
  isCalculatingOnlyCopy: boolean;
  setIsCalculatingOnlyCopy: (calculating: boolean) => void;
  /** Session-only per-library title availability keyed by book _uniqueId (feeds the Current Location chart). */
  libraryAvailabilityByBookId: Map<string, LibraryAvailability[]>;
  mergeLibraryAvailability: (
    entries: [string, LibraryAvailability[]][],
  ) => void;
  hideFoundItems: boolean;
  setHideFoundItems: (hide: boolean) => void;
  hideMissingItems: boolean;
  setHideMissingItems: (hide: boolean) => void;
  hideSelectedItems: boolean;
  setHideSelectedItems: (hide: boolean) => void;
  hideNoStatusItems: boolean;
  setHideNoStatusItems: (hide: boolean) => void;

  // Excel-style per-column table filters (Title/Author/Call No./Location/Only Copy/Item Type/Loans/Barcode).
  // Collection reuses selectedCollections above instead of duplicating state here.
  columnFilterValues: Partial<
    Record<"author" | "title" | "call_no" | "item_status" | "only_copy" | "availability" | "previously_at" | "item_type" | "checkouts" | "library" | "barcode" | "notes", string[]>
  >;
  setColumnFilterValue: (
    column: "author" | "title" | "call_no" | "item_status" | "only_copy" | "availability" | "previously_at" | "item_type" | "checkouts" | "library" | "barcode" | "notes",
    values: string[],
  ) => void;
  clearColumnFilterValues: () => void;

  visibleTableColumns: TableColumnKey[];
  setVisibleTableColumns: (columns: TableColumnKey[]) => void;
}

export const useHarvestState = (
  crop: Crop | undefined,
  clearFilters: boolean | undefined,
): HarvestState => {
  // View state
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  
  // Filter state
  const [selectedCollections, setSelectedCollections] = useState<string[]>([]);
  const [selectedLibraries, setSelectedLibraries] = useState<string[]>([]);
  // NEW: Status filter state
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  // NEW: Location filter state
  const [selectedLocations, setSelectedLocations] = useState<string[]>([]);
  const [filterText, setFilterText] = useState<string>("");
  // NEW: Only Copy filter state
  const [showOnlyCopyOnly, setShowOnlyCopyOnly] = useState<"all" | "one" | "multiple">("all");
  
  // Sort state - NEW: Default to ascending for better alphabetical sorting
  const [sortBy, setSortBy] = useState<"none" | "checkouts" | "activity" | "created" | "call_no" | "item_status" | "only_copy" | "availability" | "previously_at" | "item_type" | "author" | "title" | "library" | "collection" | "barcode" | "notes">("none");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  
  // NEW: Show selected items filter
  const [showSelectedItems, setShowSelectedItems] = useState<boolean>(true);

  // Loading states
  const [isLoadingCovers, setIsLoadingCovers] = useState(false);
  const [isLoadingMetadata, setIsLoadingMetadata] = useState(false);
  const [isLoadingCheckoutHistory, setIsLoadingCheckoutHistory] = useState(false);
  const [isLoadingTitleCheckoutHistory, setIsLoadingTitleCheckoutHistory] = useState(false);
  const [isLoadingAuthorCheckoutHistory, setIsLoadingAuthorCheckoutHistory] = useState(false);
  const [isLoadingIsbns, setIsLoadingIsbns] = useState(false);
  
  // Progress states
  const [coverProgress, setCoverProgress] = useState<any>(null);
  const [metadataProgress, setMetadataProgress] = useState<any>(null);
  const [isbnProgress, setIsbnProgress] = useState<any>(null);
  
  // Modal states
  const [coverCompletionModalVisible, setCoverCompletionModalVisible] = useState(false);
  const [coverCompletionData, setCoverCompletionData] = useState<any>(null);
  const [metadataCompletionModalVisible, setMetadataCompletionModalVisible] = useState(false);
  const [metadataCompletionData, setMetadataCompletionData] = useState<any>(null);
  const [isbnCompletionModalVisible, setIsbnCompletionModalVisible] = useState(false);
  const [isbnCompletionData, setIsbnCompletionData] = useState<any>(null);
  
  // NEW: Add Books modal state
  const [addBooksModalVisible, setAddBooksModalVisible] = useState(false);
  
  // NEW: BarcodeSearch modal state
  const [barcodeSearchModalVisible, setBarcodeSearchModalVisible] = useState(false);
  
  // NEW: BarcodeScanner modal state
  const [barcodeScannerModalVisible, setBarcodeScannerModalVisible] = useState(false);
  
  // Books state is now owned by CropContext; read via useCrop() or pass as prop.
  
  // Animation
  const saveButtonOpacity = useRef(new Animated.Value(0)).current;
  
  // Cache
  const chartDataCache = useRef<{ books: Book[] | null; collectionGroups?: CollectionGroups; chartSections: any }>({ books: null, chartSections: null });
  const currentCropId = useRef<string | null>(null);

  const [isHeaderExpanded, setIsHeaderExpanded] = useState(false);
  
  // NEW: Confirmation modal state
  const [confirmationModalVisible, setConfirmationModalVisible] = useState(false);
  const [confirmationModalData, setConfirmationModalData] = useState<any>(null);

  const [undoDelete, setUndoDelete] = useState<UndoDeleteState | null>(null);
  
  // NEW: Badge visibility state
  // Master gate for every gallery badge; individual badges are configured in HarvestSettingsModal.
  const [showBadges, setShowBadges] = useState(false);
  const [isCalculatingOnlyCopy, setIsCalculatingOnlyCopy] = useState(false);
  const [libraryAvailabilityByBookId, setLibraryAvailabilityByBookId] =
    useState<Map<string, LibraryAvailability[]>>(new Map());
  const mergeLibraryAvailability = useCallback(
    (entries: [string, LibraryAvailability[]][]) => {
      if (entries.length === 0) return;
      setLibraryAvailabilityByBookId((prev) => {
        const next = new Map(prev);
        entries.forEach(([id, libs]) => next.set(id, libs));
        return next;
      });
    },
    [],
  );
  
  // NEW: Hide found/missing filter states - enabled by default
  const [hideFoundItems, setHideFoundItems] = useState(false);
  const [hideMissingItems, setHideMissingItems] = useState(false);
  const [hideSelectedItems, setHideSelectedItems] = useState(false);
  const [hideNoStatusItems, setHideNoStatusItems] = useState(false);

  // Excel-style per-column table filters
  const [columnFilterValues, setColumnFilterValues] = useState<
    Partial<Record<"author" | "title" | "call_no" | "item_status" | "only_copy" | "availability" | "previously_at" | "item_type" | "checkouts" | "library" | "barcode" | "notes", string[]>>
  >({});
  const setColumnFilterValue = useCallback(
    (
      column: "author" | "title" | "call_no" | "item_status" | "only_copy" | "availability" | "previously_at" | "item_type" | "checkouts" | "library" | "barcode" | "notes",
      values: string[],
    ) => {
      setColumnFilterValues((prev) => ({ ...prev, [column]: values }));
    },
    [],
  );
  const clearColumnFilterValues = useCallback(() => {
    setColumnFilterValues({});
  }, []);

  const [visibleTableColumns, setVisibleTableColumnsState] = useState<
    TableColumnKey[]
  >([...DEFAULT_VISIBLE_TABLE_COLUMNS]);

  const loadVisibleTableColumns = useCallback(async () => {
    try {
      const savedColumns = await AsyncStorage.getItem(
        HARVEST_VISIBLE_TABLE_COLUMNS_STORAGE_KEY,
      );
      if (!savedColumns) {
        return [...DEFAULT_VISIBLE_TABLE_COLUMNS];
      }

      const parsed = JSON.parse(savedColumns);
      return normalizeVisibleTableColumns(parsed);
    } catch (error) {
      console.warn("Error loading saved Harvest column visibility:", error);
      return [...DEFAULT_VISIBLE_TABLE_COLUMNS];
    }
  }, []);

  const setVisibleTableColumns = useCallback((columns: TableColumnKey[]) => {
    const normalizedColumns = normalizeVisibleTableColumns(columns);
    setVisibleTableColumnsState(normalizedColumns);

    AsyncStorage.setItem(
      HARVEST_VISIBLE_TABLE_COLUMNS_STORAGE_KEY,
      JSON.stringify(normalizedColumns),
    ).catch((error) => {
      console.warn("Error saving Harvest column visibility:", error);
    });
  }, []);

  useEffect(() => {
    let isMounted = true;

    void loadVisibleTableColumns().then((savedColumns) => {
      if (isMounted) {
        setVisibleTableColumnsState(savedColumns);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [loadVisibleTableColumns]);

  // localBooks are now owned by CropContext; access via useCrop().localBooks.

  // Reset state when crop changes
  useEffect(() => {
    if (crop && crop.id !== currentCropId.current) {
      setViewMode((currentMode) =>
        currentMode === "scorecard" ? "scorecard" : "gallery",
      );
      setSelectedCollections([]);
      setSelectedLibraries([]);
      setSelectedStatuses([]);
      setSelectedLocations([]);
      setShowOnlyCopyOnly("all");
      setShowBadges(false);
      setIsCalculatingOnlyCopy(false);
      setLibraryAvailabilityByBookId(new Map());
      setHideFoundItems(false);
      setHideMissingItems(false);
      setHideSelectedItems(false);
      setHideNoStatusItems(false);
      setFilterText("");
      setSortBy("none");
      setSortDirection("asc"); // NEW: Default to ascending
      setIsHeaderExpanded(false);
      clearColumnFilterValues();
      chartDataCache.current = { books: null, chartSections: null };
      currentCropId.current = crop.id;
    }
  }, [crop?.id]);

  // NEW: Handle clearFilters flag from navigation
  useEffect(() => {
    if (clearFilters) {
      setSelectedCollections([]);
      setSelectedLibraries([]);
      setSelectedStatuses([]);
      setSelectedLocations([]);
      setShowOnlyCopyOnly("all");
      setHideFoundItems(false);
      setHideMissingItems(false);
      setHideSelectedItems(false);
      setHideNoStatusItems(false);
      setFilterText("");
      setSortBy("none");
      setSortDirection("asc");
      clearColumnFilterValues();
    }
  }, [clearFilters]);
  
  return {
    viewMode,
    setViewMode,
    selectedCollections,
    setSelectedCollections,
    selectedLibraries,
    setSelectedLibraries,
    selectedStatuses,
    setSelectedStatuses,
    selectedLocations,
    setSelectedLocations,
    filterText,
    setFilterText,
    showOnlyCopyOnly,
    setShowOnlyCopyOnly,
    sortBy,
    setSortBy,
    sortDirection,
    setSortDirection,
    
    // NEW: Show selected items filter
    showSelectedItems,
    setShowSelectedItems,

    // UI state
    isLoadingCovers,
    setIsLoadingCovers,
    isLoadingMetadata,
    setIsLoadingMetadata,
    isLoadingCheckoutHistory,
    setIsLoadingCheckoutHistory,
    isLoadingTitleCheckoutHistory,
    setIsLoadingTitleCheckoutHistory,
    isLoadingAuthorCheckoutHistory,
    setIsLoadingAuthorCheckoutHistory,
    isLoadingIsbns,
    setIsLoadingIsbns,
    coverProgress,
    setCoverProgress,
    metadataProgress,
    setMetadataProgress,
    isbnProgress,
    setIsbnProgress,
    coverCompletionModalVisible,
    setCoverCompletionModalVisible,
    coverCompletionData,
    setCoverCompletionData,
    metadataCompletionModalVisible,
    setMetadataCompletionModalVisible,
    metadataCompletionData,
    setMetadataCompletionData,
    isbnCompletionModalVisible,
    setIsbnCompletionModalVisible,
    isbnCompletionData,
    setIsbnCompletionData,
    addBooksModalVisible,
    setAddBooksModalVisible,
    barcodeSearchModalVisible,
    setBarcodeSearchModalVisible,
    barcodeScannerModalVisible,
    setBarcodeScannerModalVisible,
    saveButtonOpacity,
    chartDataCache,
    currentCropId,
    isHeaderExpanded,
    setIsHeaderExpanded,
    confirmationModalVisible,
    setConfirmationModalVisible,
    confirmationModalData,
    setConfirmationModalData,
    undoDelete,
    setUndoDelete,
    showBadges,
    setShowBadges,
    isCalculatingOnlyCopy,
    setIsCalculatingOnlyCopy,
    libraryAvailabilityByBookId,
    mergeLibraryAvailability,
    hideFoundItems,
    setHideFoundItems,
    hideMissingItems,
    setHideMissingItems,
    hideSelectedItems,
    setHideSelectedItems,
    hideNoStatusItems,
    setHideNoStatusItems,
    columnFilterValues,
    setColumnFilterValue,
    clearColumnFilterValues,
    visibleTableColumns,
    setVisibleTableColumns,
  };
};