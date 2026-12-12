import React, {
  useState,
  useMemo,
  useEffect,
  useRef,
  useCallback,
  useLayoutEffect,
} from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  ActivityIndicator,
  Alert,
  Platform,
  Linking,
  useWindowDimensions,
} from "react-native";
import type { StackNavigationProp } from "@react-navigation/stack";
import { RouteProp, useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

import { RootStackParamList, Book } from "../types/types";
import { useTheme } from "../context/ThemeContext";
import { usePreferences } from "../context/CultivatePreferences";
import { useSettings } from "../context/EndpointSettings";
import { useCropActions } from "../context/crop/CropContext";
import { useGarden } from "../context/garden/GardenContext";
import { useSaveCropPreferences } from "../context/SaveCropPreferencesContext";
import { useSavedCrops } from "../context/SavedCrops";
import { fetchResultsByBarcodes } from "../api/results";
import { prepareBooksForCropSave } from "../api/cropSavePreprocessing";
import { lightColours } from "../styles/colours";
import LibraryCollectionSelector from "../components/LibraryCollectionSelector";
import {
  fetchAcquisitionsSearch,
  AcquisitionSearchEntry,
  AcquisitionSearchResponse,
  AcquisitionResultBook,
  AcquisitionMissingEntry,
} from "../api/acquisitionsSearch";
import { PresetList } from "../utils/presetLists";
import { parseEntryLines } from "../utils/acquisitionEntries";
import { getCollectionsInGroup } from "../utils/collectionGroupings";
import {
  BookMetadataEntry,
  BookMetadataResponse,
  fetchBookMetadata,
  fetchBookMetadataBulk,
} from "../api/bookMetadata";
import {
  fetchIsbnPriceEstimates,
  isValidIsbn,
  type IsbnPriceLookupItem,
} from "../api/isbnPriceEstimate";
import type { IsbnPriceEstimate } from "../api/isbnPriceEstimate";
import {
  fetchHarryHartogPriceEstimates,
  normalizeHarryHartogTitle,
} from "../api/harryHartogPriceEstimate";
import type {
  HarryHartogPriceEstimate,
  HarryHartogPriceProgress,
} from "../api/harryHartogPriceEstimate";
import {
  fetchShoppingListsSummary,
  fetchShoppingListEntriesByName,
  ShoppingListSummaryRow,
} from "../api/shoppingLists";
import { ACQUISITIONS_CROP_TYPE, TO_ACTION_CROP_TYPE } from "../utils/cropType";
import PresetPickerModal from "./PresetPickerModal";
import HoldingsPanel from "./HoldingsPanel";
import AcquisitionSettingsModal from "./AcquisitionSettingsModal";
import {
  GroupedHoldingEntry,
  HoldingStatusCategory,
  LibraryOption,
} from "./holdingsTypes";
import {
  groupHoldingItems,
  filterGroupedHoldings,
  extractLibraryOptions,
  getHoldingsCreatedYear,
  extractCreatedYear,
} from "./holdingsUtils";
import {
  createInitialHoldingSelections,
  deriveAcquisitionRequirements,
  getAcquisitionEntryKey,
  HoldingSelections,
  normalizeAcquisitionEntries,
  parseAcquisitionQuantity,
  removeAcquisitionRequest,
  setAcquisitionRequestQuantity,
  toggleAllVisibleHoldingSelections,
  toggleHoldingSelection,
} from "./quotaUtils";
import {
  buildSupplierEmailDraft,
  buildSupplierEmailUrl,
  buildPurchaseListCsv,
  convertShoppingListToBooks,
  resolvePurchaseEntries,
  sortPurchaseEntries,
  validateSelectedHoldingsHydration,
} from "./acquisitionExportUtils";
import ShoppingListPanel, {
  type ShoppingMetadataLookupStatus,
} from "./ShoppingListPanel";
import SaveCropModal from "../components/SaveCropModal";
import EntryInputPanel, { EntryRow } from "./EntryInputPanel";
import { GRID_COLUMNS } from "./gridSelectionTypes";

// Stable references — must not be created inline to avoid re-triggering
// LibraryCollectionSelector's count useEffect on every render.
const DEFAULT_BISAC_CODE: string[] = ["ALL_BISAC"];
const DEFAULT_GEO_CODE: string[] = ["ALL_GEO"];
const EMPTY_EXCLUDED_LOCATIONS: string[] = [];

const DESKTOP_LAYOUT_BREAKPOINT = 1200;
const WIDE_SPLIT_BREAKPOINT = 1024;

const getShoppingMetadataKey = (entry: AcquisitionMissingEntry): string =>
  entry._key;

const getShoppingMetadataRequest = (
  entry: AcquisitionMissingEntry,
): BookMetadataEntry | null => {
  const isbn = entry.isbn?.trim();
  if (isbn) return { isbn };

  const title = entry.title?.trim();
  return title ? { title } : null;
};

const normalizeServerlessBaseUrl = (baseUrl: string): string =>
  baseUrl.replace(/\/+$/, "");

/** Builds a proxy cover image URL for a given ISBN (matches CultivateScreen pattern). */
const buildIsbnCoverUrl = (
  isbn: string | null | undefined,
  baseUrl: string,
): string | undefined => {
  if (!isbn) return undefined;
  return `${normalizeServerlessBaseUrl(baseUrl)}/coverimages?isbn=${encodeURIComponent(isbn)}`;
};

const buildBarcodeCoverUrl = (
  barcode: string | null | undefined,
  baseUrl: string,
): string | undefined => {
  const trimmedBarcode = barcode?.trim();
  if (!trimmedBarcode) return undefined;
  return `${normalizeServerlessBaseUrl(baseUrl)}/coverimagebybarcode?barcode=${encodeURIComponent(trimmedBarcode)}`;
};

/** Returns the best ISBN for cover lookup and matching. */
const getBestIsbn = (book: AcquisitionResultBook): string | null => {
  if (book.matchedIsbns && book.matchedIsbns.length > 0)
    return book.matchedIsbns[0];
  if (book.openLibraryData?.Item_isbn) return book.openLibraryData.Item_isbn;
  return null;
};

const getBestBarcode = (book: AcquisitionResultBook): string | null =>
  book.humeLibraryData?.item_barcode?.trim() || null;

const buildBestCoverUrl = (
  book: AcquisitionResultBook,
  baseUrl: string,
): string | undefined => {
  const isbn = getBestIsbn(book);
  return (
    buildIsbnCoverUrl(isbn, baseUrl) ??
    buildBarcodeCoverUrl(getBestBarcode(book), baseUrl)
  );
};

const enrichBookWithCoverUrl = (
  book: AcquisitionResultBook,
  baseUrl: string,
): AcquisitionResultBook => {
  const coverUrl = buildBestCoverUrl(book, baseUrl);
  if (!coverUrl || book.CoverURL) return book;
  return {
    ...book,
    CoverURL: coverUrl,
    dataSource: "syndetics" as const,
  };
};

type AcquisitionScreenNavigationProp = StackNavigationProp<
  RootStackParamList,
  "Acquisition"
>;

interface AcquisitionScreenProps {
  navigation: AcquisitionScreenNavigationProp;
  route: RouteProp<RootStackParamList, "Acquisition">;
}

type ShoppingYearRange = {
  min: string;
  max: string;
};

type MetadataRunOptions = {
  entries?: AcquisitionMissingEntry[];
  generation?: number;
  metadataSnapshot?: Record<string, BookMetadataResponse | null>;
};

let entryRowIdCounter = 0;
const makeRowId = (): string => `row-${Date.now()}-${entryRowIdCounter++}`;
const blankEntryRow = (): EntryRow => ({
  _rowId: makeRowId(),
  isbn: "",
  author: "",
  title: "",
  qty: 1,
});

const AcquisitionScreen: React.FC<AcquisitionScreenProps> = ({
  navigation,
  route,
}) => {
  const { colours } = useTheme();
  const { width: screenWidth } = useWindowDimensions();
  const { getAnalyzeDefaults } = usePreferences();

  const { serverlessUrl, selectedConfig } = useSettings();
  const { createAndLoadCrop } = useCropActions();
  const { activeGardenId } = useGarden();
  const {
    openAfterSaving: openCropAfterSaving,
    setOpenAfterSaving: setOpenCropAfterSaving,
  } = useSaveCropPreferences();
  // Legacy context — kept only for enhanceCropBooksWithMetadata (not yet migrated)
  const { enhanceCropBooksWithMetadata } = useSavedCrops();
  const isDesktopLayout = screenWidth >= DESKTOP_LAYOUT_BREAKPOINT;
  const shouldSplitPanels = screenWidth >= WIDE_SPLIT_BREAKPOINT;
  const pageHorizontalPadding = isDesktopLayout ? 24 : 12;
  const themedStyles = styles(colours);
  const analyzeDefaults = getAnalyzeDefaults();
  const [libraryCode, setLibraryCodeState] = useState<string | string[]>(
    analyzeDefaults?.libraryCode || ["ALL_LIBRARIES"],
  );
  const [collectionCode, setCollectionCodeState] = useState<string | string[]>(
    analyzeDefaults?.collectionCode || ["ALL"],
  );

  const [entries, setEntries] = useState<EntryRow[]>(() => [blankEntryRow()]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchResults, setSearchResults] =
    useState<AcquisitionSearchResponse | null>(null);
  const [submittedEntries, setSubmittedEntries] = useState<
    AcquisitionSearchEntry[]
  >([]);
  const [selectedCopies, setSelectedCopies] = useState<HoldingSelections>({});
  const [
    allowExceedingRequestedQuantity,
    setAllowExceedingRequestedQuantity,
  ] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [entryInputExpanded, setEntryInputExpanded] = useState(true);
  const [holdingsExpanded, setHoldingsExpanded] = useState(true);
  const [shoppingExpanded, setShoppingExpanded] = useState(true);
  const [settingsModalVisible, setSettingsModalVisible] = useState(false);
  const [showAdvancedFilterOptions, setShowAdvancedFilterOptions] =
    useState(false);

  useFocusEffect(
    useCallback(() => {
      setSettingsModalVisible(false);
      setShowAdvancedFilterOptions(false);
    }, []),
  );

  // Missing/lost controls only exist under advanced options, so don't leave them enabled without it.
  useEffect(() => {
    if (!showAdvancedFilterOptions) {
      setShowMissing(false);
      setShowLost(false);
    }
  }, [showAdvancedFilterOptions]);

  useEffect(() => {
    if (!route.params?.openSettings) return;
    setSettingsModalVisible(true);
    navigation.setParams({ openSettings: undefined });
  }, [navigation, route.params?.openSettings]);

  // Status filter toggles
  const [showAvailable, setShowAvailable] = useState(true);
  const [showOnLoan, setShowOnLoan] = useState(true);
  const [showMissing, setShowMissing] = useState(false);
  const [showLost, setShowLost] = useState(false);
  const [selectedHoldingLibraries, setSelectedHoldingLibraries] = useState<
    string[]
  >(["ALL"]);

  // Preset picker
  const [activePreset, setActivePreset] = useState<PresetList | null>(null);
  const [presetPickerVisible, setPresetPickerVisible] = useState(false);

  // Remote shopping lists (fetched lazily when preset picker is opened)
  const [remoteListSummary, setRemoteListSummary] = useState<
    ShoppingListSummaryRow[] | null
  >(null);
  const [isLoadingRemoteLists, setIsLoadingRemoteLists] = useState(false);
  const [remoteListsError, setRemoteListsError] = useState<string | null>(null);
  const [loadingRemoteListName, setLoadingRemoteListName] = useState<
    string | null
  >(null);

  // Shopping list metadata enrichment state
  const [shoppingListMetadata, setShoppingListMetadata] = useState<
    Record<string, BookMetadataResponse | null>
  >({});
  const [metadataLookupStatuses, setMetadataLookupStatuses] = useState<
    Record<string, ShoppingMetadataLookupStatus>
  >({});
  const [isEnrichingShoppingList, setIsEnrichingShoppingList] = useState(false);
  const [shoppingEnrichProgress, setShoppingEnrichProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);

  // Shopping list controls
  const [entryOverrides, setEntryOverrides] = useState<
    Record<string, { author?: string; title?: string }>
  >({});
  const [shoppingListSort, setShoppingListSort] = useState<{
    field: "none" | "title" | "author" | "date";
    dir: "asc" | "desc";
  }>({ field: "none", dir: "asc" });
  const [shoppingYearRange, setShoppingYearRange] = useState<ShoppingYearRange>(
    { min: "", max: "" },
  );
  const [holdingsYearRange, setHoldingsYearRange] = useState<ShoppingYearRange>(
    { min: "", max: "" },
  );
  const [shoppingViewMode, setShoppingViewMode] = useState<"list" | "gallery">(
    "list",
  );
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [purchasePriceEstimates, setPurchasePriceEstimates] = useState<
    Record<string, IsbnPriceEstimate>
  >({});
  const [isFetchingPurchaseLinks, setIsFetchingPurchaseLinks] = useState(false);
  const [purchaseLinkProgress, setPurchaseLinkProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [purchaseLinksError, setPurchaseLinksError] = useState<string | null>(
    null,
  );
  const [purchaseLinksFetchedCount, setPurchaseLinksFetchedCount] = useState(0);
  const [hartogPriceEstimates, setHartogPriceEstimates] = useState<
    Record<string, HarryHartogPriceEstimate>
  >({});
  const [isFetchingHartogPrices, setIsFetchingHartogPrices] = useState(false);
  const [hartogPriceProgress, setHartogPriceProgress] =
    useState<HarryHartogPriceProgress | null>(null);
  const [hartogPricesError, setHartogPricesError] = useState<string | null>(
    null,
  );
  const [hartogPricesFetchedCount, setHartogPricesFetchedCount] = useState(0);
  const [isFetchingBooktopiaPrices, setIsFetchingBooktopiaPrices] =
    useState(false);
  const [booktopiaPriceProgress, setBooktopiaPriceProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [booktopiaPricesError, setBooktopiaPricesError] = useState<
    string | null
  >(null);
  const [booktopiaPricesFetchedCount, setBooktopiaPricesFetchedCount] =
    useState(0);

  const activeSearchGenerationRef = useRef(0);
  const shoppingMetadataRunIdRef = useRef(0);
  const shoppingMetadataAbortRef = useRef<AbortController | null>(null);
  const isShoppingMetadataRunningRef = useRef(false);
  const metadataLookupRunIdsRef = useRef<Record<string, number>>({});
  const purchaseLinkRunIdRef = useRef(0);
  const purchaseLinkAbortRef = useRef<AbortController | null>(null);
  const hartogPriceRunIdRef = useRef(0);
  const hartogPriceAbortRef = useRef<AbortController | null>(null);
  const booktopiaPriceRunIdRef = useRef(0);
  const booktopiaPriceAbortRef = useRef<AbortController | null>(null);
  useEffect(() => {
    setSearchResults(null);
    setSubmittedEntries([]);
    setSelectedCopies({});
    setShoppingListMetadata({});
    setMetadataLookupStatuses({});
    metadataLookupRunIdsRef.current = {};
    setIsLoading(false);
    setIsEnrichingShoppingList(false);
    setShoppingEnrichProgress(null);
    setSearchError(null);
    setExportError(null);
    setPurchasePriceEstimates({});
    setIsFetchingPurchaseLinks(false);
    setPurchaseLinkProgress(null);
    setPurchaseLinksError(null);
    setPurchaseLinksFetchedCount(0);
    setHartogPriceEstimates({});
    setIsFetchingHartogPrices(false);
    setHartogPriceProgress(null);
    setHartogPricesError(null);
    setHartogPricesFetchedCount(0);
    setIsFetchingBooktopiaPrices(false);
    setBooktopiaPriceProgress(null);
    setBooktopiaPricesError(null);
    setBooktopiaPricesFetchedCount(0);
    setEntryOverrides({});
    setSaveModalVisible(false);
    setSaveWishlistModalVisible(false);
    return () => {
      activeSearchGenerationRef.current += 1;
      shoppingMetadataRunIdRef.current += 1;
      shoppingMetadataAbortRef.current?.abort();
      isShoppingMetadataRunningRef.current = false;
      purchaseLinkRunIdRef.current += 1;
      purchaseLinkAbortRef.current?.abort();
      hartogPriceRunIdRef.current += 1;
      hartogPriceAbortRef.current?.abort();
      booktopiaPriceRunIdRef.current += 1;
      booktopiaPriceAbortRef.current?.abort();
    };
  }, [serverlessUrl]);

  // Save-as-crop state
  const [saveModalVisible, setSaveModalVisible] = useState(false);
  const [cropName, setCropName] = useState("");
  const [isFetchingForSave, setIsFetchingForSave] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const holdingsSaveSnapshotRef = useRef<{
    barcodes: string[];
    generation: number;
    gardenId: string;
  } | null>(null);

  // Save shopping list (wishlist) as Crop state
  const [saveWishlistModalVisible, setSaveWishlistModalVisible] =
    useState(false);
  const [wishlistCropName, setWishlistCropName] = useState("");
  const [wishlistSaving, setWishlistSaving] = useState(false);
  const [wishlistSaveError, setWishlistSaveError] = useState<string | null>(
    null,
  );
  const [wishlistBooksSnapshot, setWishlistBooksSnapshot] = useState<Book[]>(
    [],
  );
  const [wishlistTitleCount, setWishlistTitleCount] = useState(0);
  const wishlistGenerationRef = useRef(0);
  const wishlistGardenIdRef = useRef("Demo");

  // LibraryCollectionSelector persists selections to context internally;
  // AcquisitionScreen only needs to keep local state in sync.
  const handleLibraryChange = (code: string | string[]) => {
    setLibraryCodeState(code);
  };

  const handleCollectionChange = (code: string | string[]) => {
    setCollectionCodeState(code);
  };

  const processCollectionForAcquisitionSearch = (
    collectionValue: string | string[],
  ): string | string[] | undefined => {
    const values = Array.isArray(collectionValue)
      ? collectionValue
      : [collectionValue];
    const validValues = values.filter((code) => code !== "ALL" && code !== "");

    if (validValues.length === 0 || values.includes("ALL")) {
      return undefined;
    }

    const expandedCollections = validValues.flatMap((code) => {
      if (!code.startsWith("GROUP_")) {
        return [code];
      }

      const groupName = code.replace("GROUP_", "").replace(/_/g, " ");
      return getCollectionsInGroup(groupName);
    });
    const uniqueCollections = [...new Set(expandedCollections)].filter(
      (code) => code.length > 0,
    );

    if (uniqueCollections.length === 0) return undefined;
    return uniqueCollections.length === 1
      ? uniqueCollections[0]
      : uniqueCollections;
  };

  // ---------------------------------------------------------------------------
  // Derived shopping list (removed, filtered by year, sorted)
  // ---------------------------------------------------------------------------

  const requirements = useMemo(
    () => deriveAcquisitionRequirements(submittedEntries, selectedCopies),
    [submittedEntries, selectedCopies],
  );
  const purchaseRequirements = requirements.filter(
    (entry) => entry.missingQty > 0,
  );
  const allocationResults = searchResults
    ? {
        ...searchResults,
        missingEntries: purchaseRequirements,
        totalMissing: purchaseRequirements.length,
      }
    : null;
  const candidateMissingEntries = useMemo(
    () =>
      resolvePurchaseEntries(
        requirements,
        entryOverrides,
        shoppingListMetadata,
        searchResults?.allItems ?? [],
      ),
    [
      requirements,
      entryOverrides,
      shoppingListMetadata,
      searchResults,
    ],
  );
  const outputShoppingEntries = useMemo(
    () =>
      sortPurchaseEntries(
        candidateMissingEntries,
        shoppingListSort,
        shoppingListMetadata,
      ),
    [candidateMissingEntries, shoppingListSort, shoppingListMetadata],
  );
  const selectedCopyCount = Object.keys(selectedCopies).length;
  const purchaseCopyCount = outputShoppingEntries.reduce(
    (sum, entry) => sum + (entry.missingQty ?? 0),
    0,
  );

  const shoppingYearBounds = useMemo<{
    min: number;
    max: number;
  } | null>(() => {
    if (candidateMissingEntries.length === 0) return null;
    const years: number[] = [];
    for (const entry of candidateMissingEntries) {
      const year = extractCreatedYear(
        shoppingListMetadata[getShoppingMetadataKey(entry)]?.publishedDate,
      );
      if (year !== null) years.push(year);
    }
    if (years.length === 0) return null;
    return {
      min: Math.min(...years),
      max: Math.max(...years),
    };
  }, [candidateMissingEntries, shoppingListMetadata]);

  const shoppingYearDistribution = useMemo<[number, number][]>(() => {
    if (candidateMissingEntries.length === 0) return [];
    const frequency = new Map<number, number>();
    for (const entry of candidateMissingEntries) {
      const year = extractCreatedYear(
        shoppingListMetadata[getShoppingMetadataKey(entry)]?.publishedDate,
      );
      if (year === null) continue;
      frequency.set(year, (frequency.get(year) ?? 0) + 1);
    }
    return Array.from(frequency.entries()).sort(([a], [b]) => a - b);
  }, [candidateMissingEntries, shoppingListMetadata]);

  useEffect(() => {
    setShoppingYearRange((prev) => {
      if (!shoppingYearBounds) {
        if (prev.min === "" && prev.max === "") return prev;
        return { min: "", max: "" };
      }

      const { min: boundMin, max: boundMax } = shoppingYearBounds;
      const parsedMin = parseInt(prev.min, 10);
      const parsedMax = parseInt(prev.max, 10);

      let nextMin = Number.isNaN(parsedMin)
        ? boundMin
        : Math.min(Math.max(parsedMin, boundMin), boundMax);
      let nextMax = Number.isNaN(parsedMax)
        ? boundMax
        : Math.min(Math.max(parsedMax, boundMin), boundMax);

      if (nextMin > nextMax) {
        nextMax = nextMin;
      }

      const next = { min: String(nextMin), max: String(nextMax) };
      if (next.min === prev.min && next.max === prev.max) return prev;
      return next;
    });
  }, [shoppingYearBounds]);

  const displayedShoppingEntries = useMemo<AcquisitionMissingEntry[]>(() => {
    let items = outputShoppingEntries;

    const minYear = parseInt(shoppingYearRange.min, 10);
    const maxYear = parseInt(shoppingYearRange.max, 10);
    const hasYearRange =
      shoppingYearBounds !== null &&
      !Number.isNaN(minYear) &&
      !Number.isNaN(maxYear) &&
      minYear <= maxYear;

    if (hasYearRange) {
      items = items.filter((entry) => {
        const year = extractCreatedYear(
          shoppingListMetadata[getShoppingMetadataKey(entry)]?.publishedDate,
        );
        if (year === null) return true; // unknown year stays visible
        return year >= minYear && year <= maxYear;
      });
    }

    return items;
  }, [
    outputShoppingEntries,
    shoppingListMetadata,
    shoppingYearRange,
    shoppingYearBounds,
    shoppingListSort,
  ]);

  // ---------------------------------------------------------------------------
  // Remote shopping lists — lazy fetch + preset synthesis
  // ---------------------------------------------------------------------------

  /**
   * Opens the preset picker modal. On the first call, fetches the summary list
   * from the server. Pass `force = true` to re-fetch even if already loaded.
   */
  const handleOpenPresetPicker = async (force = false) => {
    setPresetPickerVisible(true);
    if (!force && remoteListSummary !== null) return;
    setIsLoadingRemoteLists(true);
    setRemoteListsError(null);
    try {
      const rows = await fetchShoppingListsSummary(serverlessUrl);
      setRemoteListSummary(rows);
    } catch (err: any) {
      setRemoteListsError(err?.message ?? "Failed to load server lists.");
    } finally {
      setIsLoadingRemoteLists(false);
    }
  };

  /**
   * Selects a remote list: fetches its entries (isbn/author/title), synthesises
   * a PresetList, and populates the entry table for review — the user still has
   * to press Search.
   */
  const handleSelectRemoteList = async (row: ShoppingListSummaryRow) => {
    setLoadingRemoteListName(row.name);
    try {
      const listEntries = await fetchShoppingListEntriesByName(
        serverlessUrl,
        row.name,
      );
      if (listEntries.length === 0) {
        const msg = `"${row.name}" has no entries on the server.`;
        Platform.OS === "web"
          ? window.alert(msg)
          : Alert.alert("Empty list", msg);
        return;
      }
      const syntheticPreset: PresetList = {
        id: `remote:${row.name}`,
        label: row.name,
        description: `${listEntries.length.toLocaleString()} entries · From server`,
        isbns: listEntries.map((e) => e.isbn ?? ""),
        entries: listEntries,
      };
      setActivePreset(syntheticPreset);
      setEntries(
        listEntries.map((e) => ({
          _rowId: makeRowId(),
          isbn: e.isbn ?? "",
          author: e.author ?? "",
          title: e.title ?? "",
          qty: e.qty ?? 1,
        })),
      );
      setPresetPickerVisible(false);
    } catch (err: any) {
      const msg = err?.message ?? "Failed to load list entries.";
      Platform.OS === "web" ? window.alert(msg) : Alert.alert("Error", msg);
    } finally {
      setLoadingRemoteListName(null);
    }
  };

  /** Clears the active preset indicator and resets the entry table to a single blank row. */
  const handleClearPreset = () => {
    setActivePreset(null);
    setEntries([blankEntryRow()]);
  };

  const handleAddEntryRow = () => {
    setEntries((prev) => [...prev, blankEntryRow()]);
  };

  const handleUpdateEntryRow = (
    rowId: string,
    field: "isbn" | "author" | "title" | "qty",
    value: string,
  ) => {
    setEntries((prev) =>
      prev.map((row) => {
        if (row._rowId !== rowId) return row;
        if (field === "qty") {
          return {
            ...row,
            qty: parseAcquisitionQuantity(value) ?? Number.NaN,
            _qtyText: value,
          };
        }
        return { ...row, [field]: value };
      }),
    );
  };

  const handleBatchUpdateCells = (
    updates: {
      rowId: string;
      field: "isbn" | "author" | "title" | "qty";
      value: string;
    }[],
  ) => {
    if (updates.length === 0) return;
    setEntries((prev) => {
      const updateMap = new Map<
        string,
        {
          isbn?: string;
          author?: string;
          title?: string;
          qty?: number;
          _qtyText?: string;
        }
      >();
      for (const update of updates) {
        const existing = updateMap.get(update.rowId) ?? {};
        if (update.field === "qty") {
          existing.qty = parseAcquisitionQuantity(update.value) ?? Number.NaN;
          existing._qtyText = update.value;
        } else {
          existing[update.field] = update.value;
        }
        updateMap.set(update.rowId, existing);
      }

      return prev.map((row) => {
        const fieldUpdates = updateMap.get(row._rowId);
        if (!fieldUpdates) return row;
        return {
          ...row,
          ...fieldUpdates,
        };
      });
    });
  };

  const handlePasteEntryCells = (
    startRow: number,
    startField: (typeof GRID_COLUMNS)[number],
    values: string[][],
  ) => {
    if (values.length === 0) return;
    const startColumn = GRID_COLUMNS.indexOf(startField);
    const firstRow = Math.max(0, Math.floor(startRow));

    setEntries((prev) => {
      const next = [...prev];
      while (next.length < firstRow + values.length) {
        next.push(blankEntryRow());
      }

      return next.map((row, rowIndex) => {
        if (rowIndex < firstRow || rowIndex >= firstRow + values.length) {
          return row;
        }

        let updatedRow = row;
        const pastedRow = values[rowIndex - firstRow];
        for (let columnOffset = 0; columnOffset < pastedRow.length; columnOffset++) {
          const field = GRID_COLUMNS[startColumn + columnOffset];
          if (!field) continue;
          const value = pastedRow[columnOffset];

          if (field === "qty") {
            updatedRow = {
              ...updatedRow,
              qty: parseAcquisitionQuantity(value) ?? Number.NaN,
              _qtyText: value,
            };
          } else {
            updatedRow = { ...updatedRow, [field]: value };
          }
        }
        return updatedRow;
      });
    });
  };

  const handleClearColumn = (field: "isbn" | "author" | "title" | "qty") => {
    setEntries((prev) =>
      prev.map((row) => ({
        ...row,
        [field]: field === "qty" ? 1 : "",
        ...(field === "qty" ? { _qtyText: undefined } : {}),
      })),
    );
  };

  const handleBatchRemoveRows = (rowIds: string[]) => {
    if (rowIds.length === 0) return;
    const removeSet = new Set(rowIds);
    setEntries((prev) => {
      const next = prev.filter((row) => !removeSet.has(row._rowId));
      return next.length > 0 ? next : [blankEntryRow()];
    });
  };

  const handleRemoveEntryRow = (rowId: string) => {
    setEntries((prev) => {
      const next = prev.filter((row) => row._rowId !== rowId);
      return next.length > 0 ? next : [blankEntryRow()];
    });
  };

  // Mirrors a working-request quantity change into the entry table so a re-search keeps it.
  const syncEntryRowsForKey = (key: string, qty: number | null) => {
    setEntries((prev) => {
      let kept = false;
      const next: EntryRow[] = [];
      for (const row of prev) {
        const hasContent = !!(row.isbn?.trim() || row.title?.trim());
        if (!hasContent || getAcquisitionEntryKey(row) !== key) {
          next.push(row);
          continue;
        }
        if (qty !== null && !kept) {
          kept = true;
          next.push({ ...row, qty, _qtyText: undefined });
        }
      }
      return next.length > 0 ? next : [blankEntryRow()];
    });
  };

  const handleDeleteRequest = (key: string) => {
    const next = removeAcquisitionRequest(submittedEntries, selectedCopies, key);
    setSubmittedEntries(next.entries);
    setSelectedCopies(next.selected);
    setEntryOverrides((prev) => {
      if (!(key in prev)) return prev;
      const { [key]: _removed, ...rest } = prev;
      return rest;
    });
    setMetadataLookupStatuses((prev) => {
      if (!(key in prev)) return prev;
      const { [key]: _removed, ...rest } = prev;
      return rest;
    });
    syncEntryRowsForKey(key, null);
  };

  const handleChangePurchaseQty = (key: string, delta: number) => {
    const requirement = requirements.find((entry) => entry._key === key);
    if (!requirement || delta === 0) return;
    const nextDesired = requirement.desiredQty + delta;
    if (nextDesired < 1) {
      handleDeleteRequest(key);
      return;
    }
    if (nextDesired < requirement.foundQty) return;
    setSubmittedEntries((prev) =>
      setAcquisitionRequestQuantity(prev, key, nextDesired, selectedCopies),
    );
    syncEntryRowsForKey(key, nextDesired);
  };

  const handleBulkPasteEntries = (text: string) => {
    const parsed = parseEntryLines(text);
    if (parsed.length === 0) return;
    setEntries((prev) => {
      const nonBlank = prev.filter(
        (row) => row.isbn || row.author || row.title,
      );
      return [
        ...nonBlank,
        ...parsed.map((e) => ({
          _rowId: makeRowId(),
          isbn: e.isbn ?? "",
          author: e.author ?? "",
          title: e.title ?? "",
          qty: e.qty ?? 1,
        })),
      ];
    });
  };

  const handleSearch = async () => {
    let cleanEntries: AcquisitionSearchEntry[];
    try {
      cleanEntries = normalizeAcquisitionEntries(entries);
    } catch (error) {
      setSearchError(
        error instanceof Error ? error.message : "Invalid quantities.",
      );
      return;
    }
    if (cleanEntries.length === 0) return;

    setIsLoading(true);
    activeSearchGenerationRef.current += 1;
    const currentGeneration = activeSearchGenerationRef.current;
    purchaseLinkRunIdRef.current += 1;
    purchaseLinkAbortRef.current?.abort();
    purchaseLinkAbortRef.current = null;
    hartogPriceRunIdRef.current += 1;
    hartogPriceAbortRef.current?.abort();
    hartogPriceAbortRef.current = null;
    booktopiaPriceRunIdRef.current += 1;
    booktopiaPriceAbortRef.current?.abort();
    booktopiaPriceAbortRef.current = null;
    setIsFetchingBooktopiaPrices(false);
    setBooktopiaPriceProgress(null);
    setBooktopiaPricesError(null);
    setBooktopiaPricesFetchedCount(0);
    setPurchasePriceEstimates({});
    setIsFetchingPurchaseLinks(false);
    setPurchaseLinkProgress(null);
    setPurchaseLinksError(null);
    setPurchaseLinksFetchedCount(0);
    setHartogPriceEstimates({});
    setIsFetchingHartogPrices(false);
    setHartogPriceProgress(null);
    setHartogPricesError(null);
    setHartogPricesFetchedCount(0);
    shoppingMetadataAbortRef.current?.abort();
    shoppingMetadataRunIdRef.current += 1;
    shoppingMetadataAbortRef.current = null;
    isShoppingMetadataRunningRef.current = false;
    setIsEnrichingShoppingList(false);
    setShoppingEnrichProgress(null);
    setSearchError(null);
    setExportError(null);
    setSearchResults(null);
    setSubmittedEntries([]);
    setSelectedCopies({});
    setShoppingListMetadata({});
    setMetadataLookupStatuses({});
    metadataLookupRunIdsRef.current = {};
    setEntryOverrides({});
    setShoppingListSort({ field: "none", dir: "asc" });
    setShoppingYearRange({ min: "", max: "" });
    setHoldingsYearRange({ min: "", max: "" });
    setSelectedHoldingLibraries(["ALL"]);
    setShowAvailable(true);
    setShowOnLoan(true);
    setShowMissing(false);
    setShowLost(false);
    setShoppingViewMode("list");

    try {
      const collectionCodeForSearch =
        processCollectionForAcquisitionSearch(collectionCode);
      const results = await fetchAcquisitionsSearch(
        serverlessUrl,
        cleanEntries,
        libraryCode,
        collectionCodeForSearch,
      );

      if (currentGeneration !== activeSearchGenerationRef.current) return;
      const initialSelections = createInitialHoldingSelections(
        cleanEntries,
        results.allItems,
      );
      setSubmittedEntries(cleanEntries);
      setSelectedCopies(initialSelections);
      setSearchResults(results);
      setHoldingsExpanded(true);
      setShoppingExpanded(true);
    } catch (err: any) {
      if (currentGeneration === activeSearchGenerationRef.current) {
        setSearchError(err?.message ?? "An unexpected error occurred.");
      }
    } finally {
      if (currentGeneration === activeSearchGenerationRef.current)
        setIsLoading(false);
    }
  };

  const handleCopyShoppingList = async () => {
    if (!outputShoppingEntries.length || isLoading) return;
    try {
      await Clipboard.setStringAsync(
        buildPurchaseListCsv(outputShoppingEntries, false, false),
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Could not copy the purchase list.";
      Platform.OS === "web"
        ? window.alert(message)
        : Alert.alert("Copy failed", message);
    }
  };
  const handleSendToSupplier = async () => {
    if (!outputShoppingEntries.length || isLoading) return;

    const emailUrl = buildSupplierEmailUrl(
      buildSupplierEmailDraft(
        outputShoppingEntries,
        purchasePriceEstimates,
        hartogPriceEstimates,
        shoppingListMetadata,
      ),
    );

    try {
      await Linking.openURL(emailUrl);
    } catch (error) {
      console.error("[AcquisitionScreen] Could not open supplier email:", error);
      const message =
        error instanceof Error
          ? `Could not open an email draft: ${error.message}`
          : "Could not open an email draft.";
      Platform.OS === "web"
        ? window.alert(message)
        : Alert.alert("Email unavailable", message);
    }
  };
  const handleGetPurchaseLinks = async () => {
    if (
      isFetchingPurchaseLinks ||
      isFetchingHartogPrices ||
      isFetchingBooktopiaPrices ||
      isLoading ||
      !outputShoppingEntries.length
    ) {
      return;
    }

    const requestIsbns = [
      ...new Set(
        outputShoppingEntries
          .map((entry) => entry.isbn?.trim() ?? "")
          .filter(isValidIsbn)
          .map((isbn) => isbn.replace(/[\s-]/g, "").toUpperCase()),
      ),
    ];
    if (requestIsbns.length === 0) {
      setPurchaseLinksError("No valid ISBNs are available for price lookup.");
      return;
    }

    purchaseLinkAbortRef.current?.abort();
    const controller = new AbortController();
    purchaseLinkAbortRef.current = controller;
    purchaseLinkRunIdRef.current += 1;
    const runId = purchaseLinkRunIdRef.current;
    const generation = activeSearchGenerationRef.current;
    setIsFetchingPurchaseLinks(true);
    setPurchaseLinkProgress({ done: 0, total: requestIsbns.length });
    setPurchaseLinksError(null);

    try {
      const estimates = await fetchIsbnPriceEstimates(
        serverlessUrl,
        requestIsbns,
        controller.signal,
        (progress) => {
          if (
            runId === purchaseLinkRunIdRef.current &&
            generation === activeSearchGenerationRef.current
          ) {
            setPurchaseLinkProgress(progress);
          }
        },
      );
      if (
        controller.signal.aborted ||
        runId !== purchaseLinkRunIdRef.current ||
        generation !== activeSearchGenerationRef.current
      ) {
        return;
      }

      const estimatesByIsbn = new Map(
        estimates.map((estimate) => [estimate.isbn, estimate]),
      );
      const estimatesByEntry: Record<string, IsbnPriceEstimate> = {};
      for (const entry of outputShoppingEntries) {
        const isbn = entry.isbn?.replace(/[\s-]/g, "").toUpperCase();
        const estimate = isbn ? estimatesByIsbn.get(isbn) : undefined;
        if (estimate) estimatesByEntry[entry._key] = estimate;
      }
      setPurchasePriceEstimates((previous) => ({
        ...previous,
        ...estimatesByEntry,
      }));
      setPurchaseLinksFetchedCount(Object.keys(estimatesByEntry).length);
    } catch (error) {
      if (
        controller.signal.aborted ||
        runId !== purchaseLinkRunIdRef.current ||
        generation !== activeSearchGenerationRef.current
      ) {
        return;
      }
      setPurchaseLinksError(
        error instanceof Error
          ? error.message
          : "Could not fetch purchase links.",
      );
    } finally {
      if (
        runId === purchaseLinkRunIdRef.current &&
        generation === activeSearchGenerationRef.current
      ) {
        if (purchaseLinkAbortRef.current === controller) {
          purchaseLinkAbortRef.current = null;
        }
        setIsFetchingPurchaseLinks(false);
        setPurchaseLinkProgress(null);
      }
    }
  };
  const getBooktopiaLookups = () => {
    const lookups = new Map<string, IsbnPriceLookupItem>();
    for (const entry of outputShoppingEntries) {
      const meta = shoppingListMetadata[entry._key];
      const isbn = (entry.isbn?.trim() || meta?.isbn || "")
        .replace(/[\s-]/g, "")
        .toUpperCase();
      const title = entry.title?.trim() || meta?.title?.trim() || "";
      const author = entry.author?.trim() || meta?.authors?.[0]?.trim() || "";
      if (!isValidIsbn(isbn) || !title || !author) continue;
      lookups.set(entry._key, { isbn, title, author });
    }
    return lookups;
  };
  const booktopiaLookupCount = new Set(
    [...getBooktopiaLookups().values()].map((item) => item.isbn),
  ).size;
  const handleGetBooktopiaPrices = async () => {
    if (
      isFetchingBooktopiaPrices ||
      isFetchingPurchaseLinks ||
      isFetchingHartogPrices ||
      isLoading ||
      !outputShoppingEntries.length
    ) {
      return;
    }

    const lookupsByEntry = getBooktopiaLookups();
    const requestItems = [...lookupsByEntry.values()];
    if (requestItems.length === 0) {
      setBooktopiaPricesError(
        "No entries have a valid ISBN, title and author for Booktopia lookup.",
      );
      return;
    }

    booktopiaPriceAbortRef.current?.abort();
    const controller = new AbortController();
    booktopiaPriceAbortRef.current = controller;
    booktopiaPriceRunIdRef.current += 1;
    const runId = booktopiaPriceRunIdRef.current;
    const generation = activeSearchGenerationRef.current;
    const isCurrent = () =>
      !controller.signal.aborted &&
      runId === booktopiaPriceRunIdRef.current &&
      generation === activeSearchGenerationRef.current;
    setIsFetchingBooktopiaPrices(true);
    setBooktopiaPriceProgress({
      done: 0,
      total: new Set(requestItems.map((item) => item.isbn)).size,
    });
    setBooktopiaPricesError(null);
    setBooktopiaPricesFetchedCount(0);

    try {
      const estimates = await fetchIsbnPriceEstimates(
        serverlessUrl,
        requestItems,
        controller.signal,
        (progress) => {
          if (isCurrent()) setBooktopiaPriceProgress(progress);
        },
      );
      if (!isCurrent()) return;

      const estimatesByIsbn = new Map(
        estimates
          .filter((estimate) => estimate.estimatedPriceAUD > 0)
          .map((estimate) => [estimate.isbn, estimate]),
      );
      const updatedKeys: string[] = [];
      const updates: Record<string, IsbnPriceEstimate> = {};
      for (const [key, lookup] of lookupsByEntry) {
        const estimate = estimatesByIsbn.get(lookup.isbn);
        if (!estimate) continue;
        updatedKeys.push(key);
        updates[key] = estimate;
      }
      setPurchasePriceEstimates((previous) => {
        const next = { ...previous };
        for (const key of updatedKeys) {
          const existingLinks = previous[key]?.purchaseLinks ?? [];
          next[key] = {
            ...updates[key],
            purchaseLinks: existingLinks.length
              ? existingLinks
              : updates[key].purchaseLinks,
          };
        }
        return next;
      });
      // Hartog prices take precedence in the display, so drop them to let the Booktopia price show.
      setHartogPriceEstimates((previous) => {
        const next = { ...previous };
        for (const key of updatedKeys) delete next[key];
        return next;
      });
      setBooktopiaPricesFetchedCount(updatedKeys.length);
    } catch (error) {
      if (!isCurrent()) return;
      setBooktopiaPricesError(
        error instanceof Error
          ? error.message
          : "Could not fetch Booktopia prices.",
      );
    } finally {
      if (
        runId === booktopiaPriceRunIdRef.current &&
        generation === activeSearchGenerationRef.current
      ) {
        if (booktopiaPriceAbortRef.current === controller) {
          booktopiaPriceAbortRef.current = null;
        }
        setIsFetchingBooktopiaPrices(false);
        setBooktopiaPriceProgress(null);
      }
    }
  };
  const handleGetHartogPrices = async () => {
    if (
      isFetchingHartogPrices ||
      isFetchingPurchaseLinks ||
      isFetchingBooktopiaPrices ||
      isLoading ||
      !outputShoppingEntries.length
    ) {
      return;
    }

    const titles = [
      ...new Set(
        outputShoppingEntries
          .map((entry) => entry.title?.trim() ?? "")
          .filter(Boolean)
          .map(normalizeHarryHartogTitle),
      ),
    ];
    if (titles.length === 0) {
      setHartogPricesError(
        "No book titles are available for Harry Hartog lookup.",
      );
      return;
    }

    const controller = new AbortController();
    hartogPriceAbortRef.current?.abort();
    hartogPriceAbortRef.current = controller;
    hartogPriceRunIdRef.current += 1;
    const runId = hartogPriceRunIdRef.current;
    const generation = activeSearchGenerationRef.current;
    setIsFetchingHartogPrices(true);
    setHartogPriceProgress({ done: 0, total: titles.length });
    setHartogPricesError(null);

    try {
      const estimatesByTitle = await fetchHarryHartogPriceEstimates(
        serverlessUrl,
        outputShoppingEntries.map((entry) => entry.title?.trim() ?? ""),
        {
          signal: controller.signal,
          onProgress: (progress: HarryHartogPriceProgress) => {
            if (
              runId === hartogPriceRunIdRef.current &&
              generation === activeSearchGenerationRef.current
            ) {
              setHartogPriceProgress(progress);
            }
          },
        },
      );
      if (
        controller.signal.aborted ||
        runId !== hartogPriceRunIdRef.current ||
        generation !== activeSearchGenerationRef.current
      ) {
        return;
      }

      const estimatesByEntry: Record<string, HarryHartogPriceEstimate> = {};
      const currentEntryKeys = new Set(
        outputShoppingEntries.map((entry) => entry._key),
      );
      for (const entry of outputShoppingEntries) {
        const title = entry.title?.trim() ?? "";
        const estimate = estimatesByTitle[normalizeHarryHartogTitle(title)];
        if (estimate) {
          estimatesByEntry[entry._key] = {
            ...estimate,
            queryTitle: title,
          };
        }
      }
      setHartogPriceEstimates((previous) => ({
        ...Object.fromEntries(
          Object.entries(previous).filter(
            ([key]) => !currentEntryKeys.has(key),
          ),
        ),
        ...estimatesByEntry,
      }));
      setHartogPricesFetchedCount(Object.keys(estimatesByEntry).length);
    } catch (error) {
      if (
        controller.signal.aborted ||
        runId !== hartogPriceRunIdRef.current ||
        generation !== activeSearchGenerationRef.current
      ) {
        return;
      }
      setHartogPricesError(
        error instanceof Error
          ? error.message
          : "Could not fetch Harry Hartog prices.",
      );
    } finally {
      if (
        runId === hartogPriceRunIdRef.current &&
        generation === activeSearchGenerationRef.current
      ) {
        if (hartogPriceAbortRef.current === controller) {
          hartogPriceAbortRef.current = null;
        }
        setIsFetchingHartogPrices(false);
        setHartogPriceProgress(null);
      }
    }
  };
  const handleExportPurchaseList = async () => {
    if (
      isExporting ||
      isFetchingPurchaseLinks ||
      isFetchingHartogPrices ||
      isFetchingBooktopiaPrices ||
      isLoading ||
      !outputShoppingEntries.length
    ) {
      return;
    }
    const content = buildPurchaseListCsv(
      outputShoppingEntries,
      true,
      true,
      purchasePriceEstimates,
      hartogPriceEstimates,
      shoppingListMetadata,
    );
    const filename = `acquisition-purchase-list-${new Date().toISOString().slice(0, 10)}.csv`;
    setIsExporting(true);
    setExportError(null);
    try {
      if (Platform.OS === "web") {
        const objectUrl = URL.createObjectURL(
          new Blob([content], { type: "text/csv;charset=utf-8" }),
        );
        const link = document.createElement("a");
        try {
          link.download = filename;
          link.href = objectUrl;
          document.body.appendChild(link);
          link.click();
        } finally {
          link.remove();
          setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
        }
      } else {
        if (!(await Sharing.isAvailableAsync()))
          throw new Error("Sharing is not available on this device.");
        const directory =
          FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
        if (!directory) throw new Error("No export directory is available.");
        const filePath = `${directory}${filename}`;
        try {
          await FileSystem.writeAsStringAsync(filePath, content, {
            encoding: FileSystem.EncodingType.UTF8,
          });
          await Sharing.shareAsync(filePath, {
            mimeType: "text/csv",
            UTI: "public.comma-separated-values-text",
            dialogTitle: "Share purchase list",
          });
        } finally {
          await FileSystem.deleteAsync(filePath, { idempotent: true }).catch(
            () => {},
          );
        }
      }
    } catch (error) {
      setExportError(
        error instanceof Error
          ? error.message
          : "Could not export the purchase list.",
      );
    } finally {
      setIsExporting(false);
    }
  };
  const handleOpenPurchaseLink = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch (error) {
      console.error("[AcquisitionScreen] Could not open purchase link:", error);
      setPurchaseLinksError(
        error instanceof Error
          ? `Could not open purchase link: ${error.message}`
          : "Could not open purchase link.",
      );
    }
  };

  const validEntryCount = entries.filter(
    (row) => row.isbn?.trim() || row.title?.trim(),
  ).length;
  const entryInputCopyCount = entries.reduce((total, row) => {
    if (!row.isbn?.trim() && !row.title?.trim()) return total;
    return total + (parseAcquisitionQuantity(row.qty) ?? 0);
  }, 0);
  const canSearch =
    validEntryCount > 0 &&
    !isLoading &&
    !isSaving &&
    !wishlistSaving &&
    !isFetchingForSave &&
    !entries.some(
      (row) =>
        (row.isbn?.trim() || row.title?.trim()) &&
        parseAcquisitionQuantity(row.qty) === null,
    );

  // ---------------------------------------------------------------------------
  // Derived Holdings data (grouped & filtered)
  // ---------------------------------------------------------------------------

  const allHoldingItems = useMemo<AcquisitionResultBook[]>(() => {
    if (!searchResults) return [];
    return searchResults.allItems.map((book) =>
      enrichBookWithCoverUrl(book, serverlessUrl),
    );
  }, [searchResults, serverlessUrl]);

  const allGroupedEntries = useMemo<GroupedHoldingEntry[]>(() => {
    if (allHoldingItems.length === 0) return [];
    const keys = new Set(requirements.map((entry) => entry._key));
    return groupHoldingItems(allHoldingItems).filter((entry) =>
      keys.has(entry.entryKey),
    );
  }, [allHoldingItems, requirements]);

  const libraryOptions = useMemo<LibraryOption[]>(() => {
    if (allGroupedEntries.length === 0) return [];
    return extractLibraryOptions(allGroupedEntries);
  }, [allGroupedEntries]);

  const uniqueHoldingCopies = useMemo(
    () => [
      ...new Map(
        allGroupedEntries
          .flatMap((entry) => entry.allCopies)
          .map((copy) => [copy.id, copy]),
      ).values(),
    ],
    [allGroupedEntries],
  );
  const totalCopyCount = uniqueHoldingCopies.length;

  const statusCounts = useMemo<Record<HoldingStatusCategory, number>>(() => {
    const counts: Record<HoldingStatusCategory, number> = {
      available: 0,
      onLoan: 0,
      missing: 0,
      lost: 0,
    };
    for (const copy of uniqueHoldingCopies) {
      counts[copy.statusCategory] += 1;
    }
    return counts;
  }, [uniqueHoldingCopies]);

  const holdingsYearBounds = useMemo<{
    min: number;
    max: number;
  } | null>(() => {
    if (allHoldingItems.length === 0) return null;
    const years: number[] = [];
    for (const book of allHoldingItems) {
      const year = getHoldingsCreatedYear(book);
      if (year !== null) years.push(year);
    }
    if (years.length === 0) return null;
    return {
      min: Math.min(...years),
      max: Math.max(...years),
    };
  }, [allHoldingItems]);

  const holdingsYearDistribution = useMemo<[number, number][]>(() => {
    const frequency = new Map<number, number>();
    for (const copy of uniqueHoldingCopies) {
      const year = copy.createdYear;
      if (year == null) continue;
      frequency.set(year, (frequency.get(year) ?? 0) + 1);
    }
    return Array.from(frequency.entries()).sort(([a], [b]) => a - b);
  }, [uniqueHoldingCopies]);

  useEffect(() => {
    setHoldingsYearRange((prev) => {
      if (!holdingsYearBounds) {
        if (prev.min === "" && prev.max === "") return prev;
        return { min: "", max: "" };
      }

      const { min: boundMin, max: boundMax } = holdingsYearBounds;
      const parsedMin = parseInt(prev.min, 10);
      const parsedMax = parseInt(prev.max, 10);

      let nextMin = Number.isNaN(parsedMin)
        ? boundMin
        : Math.min(Math.max(parsedMin, boundMin), boundMax);
      let nextMax = Number.isNaN(parsedMax)
        ? boundMax
        : Math.min(Math.max(parsedMax, boundMin), boundMax);

      if (nextMin > nextMax) {
        nextMax = nextMin;
      }

      const next = { min: String(nextMin), max: String(nextMax) };
      if (next.min === prev.min && next.max === prev.max) return prev;
      return next;
    });
  }, [holdingsYearBounds]);

  const filteredGroupedEntries = useMemo<GroupedHoldingEntry[]>(() => {
    if (allGroupedEntries.length === 0) return [];
    const minYear = parseInt(holdingsYearRange.min, 10);
    const maxYear = parseInt(holdingsYearRange.max, 10);

    return filterGroupedHoldings(allGroupedEntries, {
      showAvailable,
      showOnLoan,
      showMissing,
      showLost,
      selectedLibraries: selectedHoldingLibraries,
      minYear: Number.isNaN(minYear) ? null : minYear,
      maxYear: Number.isNaN(maxYear) ? null : maxYear,
    });
  }, [
    allGroupedEntries,
    showAvailable,
    showOnLoan,
    showMissing,
    showLost,
    selectedHoldingLibraries,
    holdingsYearRange,
  ]);

  const visibleSelectedIds = new Set(
    filteredGroupedEntries.flatMap((entry) =>
      entry.filteredCopies
        .filter((copy) => selectedCopies[copy.id] === entry.entryKey)
        .map((copy) => copy.id),
    ),
  );
  const hiddenSelectedCopyCount = selectedCopyCount - visibleSelectedIds.size;
  const handleToggleCopy = (entryKey: string, copyId: string) => {
    const request = submittedEntries.find(
      (entry) => getAcquisitionEntryKey(entry) === entryKey,
    );
    const copy = allGroupedEntries
      .find((entry) => entry.entryKey === entryKey)
      ?.allCopies.find((candidate) => candidate.id === copyId);
    if (request && copy) {
      setSelectedCopies((selected) =>
        toggleHoldingSelection(
          selected,
          request,
          copy.rawBook,
          allowExceedingRequestedQuantity,
        ),
      );
    }
  };

  const handleToggleAllCopies = () => {
    const selectionScope = allowExceedingRequestedQuantity
      ? allGroupedEntries
      : filteredGroupedEntries;
    const entries = selectionScope
      .map((entry) =>
        submittedEntries.find(
          (request) => getAcquisitionEntryKey(request) === entry.entryKey,
        ),
      )
      .filter((entry): entry is (typeof submittedEntries)[number] => !!entry);
    const books = selectionScope.flatMap((entry) =>
      entry.filteredCopies.map((copy) => copy.rawBook),
    );
    setSelectedCopies((selected) =>
      toggleAllVisibleHoldingSelections(
        selected,
        entries,
        books,
        allowExceedingRequestedQuantity,
      ),
    );
  };

  const handleToggleHoldingLibrary = (libraryCode: string) => {
    setSelectedHoldingLibraries((prev) => {
      const isCurrentlyAll = prev.length === 0 || prev.includes("ALL");
      if (isCurrentlyAll) {
        return [libraryCode];
      }
      if (prev.includes(libraryCode)) {
        const next = prev.filter((code) => code !== libraryCode);
        return next.length > 0 ? next : ["ALL"];
      }
      return [...prev, libraryCode];
    });
  };

  const handleSelectAllLibraries = () => {
    setSelectedHoldingLibraries(["ALL"]);
  };

  // ---------------------------------------------------------------------------
  // Save as Crop
  // ---------------------------------------------------------------------------

  /** Opens the save modal, pre-filling the crop name with today's date. */
  const handleSaveCrop = () => {
    if (selectedCopyCount === 0) {
      const msg = "No holdings selected to save.";
      Platform.OS === "web" ? window.alert(msg) : Alert.alert("Error", msg);
      return;
    }
    const date = new Date().toLocaleDateString("en-AU", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    setCropName(`To action - ${date}`);
    holdingsSaveSnapshotRef.current = {
      barcodes: Object.keys(selectedCopies),
      generation: activeSearchGenerationRef.current,
      gardenId: activeGardenId ?? "Demo",
    };
    setSaveError(null);
    setSaveModalVisible(true);
  };

  /** Called when the user confirms the crop name in the modal. */
  const handleSaveConfirm = async () => {
    if (!cropName.trim()) {
      const msg = "Please enter a name for the crop.";
      Platform.OS === "web" ? window.alert(msg) : Alert.alert("Error", msg);
      return;
    }

    if (isFetchingForSave || isSaving) return;
    const snapshot = holdingsSaveSnapshotRef.current;
    const barcodes = snapshot?.barcodes ?? [];

    if (barcodes.length === 0) {
      const msg = "No selected barcodes found.";
      Platform.OS === "web" ? window.alert(msg) : Alert.alert("Error", msg);
      return;
    }

    try {
      setIsFetchingForSave(true);
      setSaveError(null);

      const hydratedBooks = await fetchResultsByBarcodes(
        serverlessUrl,
        barcodes,
        true,
      );
      validateSelectedHoldingsHydration(barcodes, hydratedBooks);
      if (snapshot?.generation !== activeSearchGenerationRef.current) {
        throw new Error(
          "The acquisition workspace changed. Please select copies again.",
        );
      }
      setIsFetchingForSave(false);

      // Acquisition resolves covers by ISBN, then barcode fallback
      const coverReadyBooks = hydratedBooks.map((book) => {
        const coverUrl = buildBestCoverUrl(
          book as AcquisitionResultBook,
          serverlessUrl,
        );
        return {
          ...book,
          ...(coverUrl && !book.CoverURL
            ? { CoverURL: coverUrl, dataSource: "syndetics" as const }
            : {}),
          _uniqueId: book._uniqueId || `${Date.now()}-${Math.random()}`,
        };
      });
      // Same preprocessing step CultivateScreen runs before saving a crop.
      // Checkout history is already present from hydration, so no refetch.
      const convertedBooks = await prepareBooksForCropSave(
        serverlessUrl,
        coverReadyBooks,
        { includeCheckoutHistory: false },
      );

      setIsSaving(true);
      const crop = await createAndLoadCrop(
        snapshot.gardenId,
        cropName.trim(),
        undefined,
        TO_ACTION_CROP_TYPE,
        convertedBooks,
      );
      setIsSaving(false);
      setSaveModalVisible(false);

      if (openCropAfterSaving) {
        (
          navigation as unknown as StackNavigationProp<RootStackParamList>
        ).navigate("MainTabs", {
          screen: "Harvest",
          params: { cropId: crop.id, clearFilters: true },
        });
      } else {
        setTimeout(() => {
          enhanceCropBooksWithMetadata(crop.id, crop);
        }, 100);
      }
    } catch (err: any) {
      setIsFetchingForSave(false);
      setIsSaving(false);
      setSaveError(err?.message ?? "Failed to create crop.");
    }
  };

  // ---------------------------------------------------------------------------
  // Save acquisitions list as Crop
  // ---------------------------------------------------------------------------

  /** Opens the acquisitions save modal, pre-filling the crop name with today's date. */
  const handleSaveShoppingListAsCrop = () => {
    if (outputShoppingEntries.length === 0) {
      const msg = "No items in the acquisitions list to save.";
      Platform.OS === "web" ? window.alert(msg) : Alert.alert("Error", msg);
      return;
    }
    const date = new Date().toLocaleDateString("en-AU", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    setWishlistCropName(`Acquisitions \u2013 ${date}`);
    setWishlistBooksSnapshot(
      convertShoppingListToBooks(
        outputShoppingEntries,
        shoppingListMetadata,
        selectedConfig.apiUrl,
      ),
    );
    setWishlistTitleCount(outputShoppingEntries.length);
    wishlistGenerationRef.current = activeSearchGenerationRef.current;
    wishlistGardenIdRef.current = activeGardenId ?? "Demo";
    setWishlistSaveError(null);
    setSaveWishlistModalVisible(true);
  };

  /** Called when the user confirms the acquisitions crop name in the modal. */
  const handleSaveWishlistConfirm = async () => {
    if (!wishlistCropName.trim()) {
      const msg = "Please enter a name for the crop.";
      Platform.OS === "web" ? window.alert(msg) : Alert.alert("Error", msg);
      return;
    }
    try {
      if (wishlistSaving) return;
      if (wishlistGenerationRef.current !== activeSearchGenerationRef.current) {
        throw new Error(
          "The acquisition workspace changed. Please reopen the save dialog.",
        );
      }
      setWishlistSaving(true);
      setWishlistSaveError(null);
      const crop = await createAndLoadCrop(
        wishlistGardenIdRef.current,
        wishlistCropName.trim(),
        undefined,
        ACQUISITIONS_CROP_TYPE,
        wishlistBooksSnapshot,
      );
      setWishlistSaving(false);
      setSaveWishlistModalVisible(false);
      if (openCropAfterSaving) {
        (
          navigation as unknown as StackNavigationProp<RootStackParamList>
        ).navigate("MainTabs", {
          screen: "Harvest",
          params: { cropId: crop.id, clearFilters: true },
        });
      }
    } catch (err: any) {
      setWishlistSaving(false);
      setWishlistSaveError(err?.message ?? "Failed to create crop.");
    }
  };

  // ---------------------------------------------------------------------------
  // Get Metadata — shopping list (items with no catalogue match)
  // ---------------------------------------------------------------------------

  const handleLookupShoppingEntryMetadata = async (
    entryKey: string,
    lookupType: "title" | "isbn",
  ) => {
    const entry = requirements.find((candidate) => candidate._key === entryKey);
    if (!entry || (entry.missingQty ?? 0) <= 0) return;

    const title = entry.title?.trim();
    const isbn = entry.isbn?.trim();
    const request: BookMetadataEntry | null =
      lookupType === "title"
        ? title
          ? { title }
          : null
        : isbn && isValidIsbn(isbn)
          ? { isbn }
          : null;
    if (!request) {
      setMetadataLookupStatuses((prev) => ({
        ...prev,
        [entryKey]: {
          state: "error",
          message:
            lookupType === "title"
              ? "Cannot look up metadata without a title."
              : "Cannot look up metadata without a valid ISBN.",
        },
      }));
      return;
    }

    const generation = activeSearchGenerationRef.current;
    const runId = (metadataLookupRunIdsRef.current[entryKey] ?? 0) + 1;
    metadataLookupRunIdsRef.current[entryKey] = runId;
    setMetadataLookupStatuses((prev) => ({
      ...prev,
      [entryKey]: {
        state: "loading",
        message: `Requesting metadata by ${lookupType}…`,
        lookupType,
      },
    }));
    setShoppingListMetadata((prev) => ({ ...prev, [entryKey]: null }));

    const isCurrentLookup = () =>
      generation === activeSearchGenerationRef.current &&
      metadataLookupRunIdsRef.current[entryKey] === runId;

    try {
      const metadata = await fetchBookMetadata(
        serverlessUrl,
        request,
        undefined,
        { includePrice: true },
      );
      if (!isCurrentLookup()) return;

      if (metadata) {
        setShoppingListMetadata((prev) => ({
          ...prev,
          [entryKey]: metadata,
        }));
        setMetadataLookupStatuses((prev) => ({
          ...prev,
          [entryKey]: {
            state: "found",
            message: `Metadata found · ISBN ${metadata.isbn ?? "not returned"} · source ${metadata._source}`,
          },
        }));
      } else {
        setShoppingListMetadata((prev) => ({ ...prev, [entryKey]: null }));
        setMetadataLookupStatuses((prev) => ({
          ...prev,
          [entryKey]: {
            state: "notFound",
            message: "No metadata match was returned.",
          },
        }));
      }
    } catch (error) {
      if (!isCurrentLookup()) return;
      const message =
        error instanceof Error ? error.message : "Metadata lookup failed.";
      console.error("[AcquisitionScreen] Individual metadata lookup failed:", {
        entryKey,
        request,
        error,
      });
      setShoppingListMetadata((prev) => ({ ...prev, [entryKey]: null }));
      setMetadataLookupStatuses((prev) => ({
        ...prev,
        [entryKey]: { state: "error", message },
      }));
    }
  };

  const handleGetShoppingListMetadata = useCallback(async (
    options?: MetadataRunOptions,
  ) => {
    const sourceEntries = (options?.entries ?? requirements).filter(
      (entry) => (entry.missingQty ?? 0) > 0,
    );
    if (!sourceEntries.length) return;
    if (isShoppingMetadataRunningRef.current) return;

    const generation = options?.generation ?? activeSearchGenerationRef.current;
    if (generation !== activeSearchGenerationRef.current) return;

    const metadataSource = options?.metadataSnapshot ?? shoppingListMetadata;
    const CHUNK_SIZE = 50;

    const metadataRequests = sourceEntries
      .map((entry) => {
        const request = getShoppingMetadataRequest(entry);
        return request ? { key: getShoppingMetadataKey(entry), request } : null;
      })
      .filter(
        (request): request is { key: string; request: BookMetadataEntry } =>
          request !== null && metadataSource[request.key] === undefined,
      );
    if (metadataRequests.length === 0) return;

    shoppingMetadataRunIdRef.current += 1;
    const runId = shoppingMetadataRunIdRef.current;
    shoppingMetadataAbortRef.current?.abort();
    const controller = new AbortController();
    shoppingMetadataAbortRef.current = controller;
    isShoppingMetadataRunningRef.current = true;

    setIsEnrichingShoppingList(true);
    setShoppingEnrichProgress({ done: 0, total: metadataRequests.length });

    const newMeta: Record<string, BookMetadataResponse | null> = {};
    let done = 0;

    try {
      for (let i = 0; i < metadataRequests.length; i += CHUNK_SIZE) {
        if (
          controller.signal.aborted ||
          runId !== shoppingMetadataRunIdRef.current ||
          generation !== activeSearchGenerationRef.current
        ) {
          return;
        }

        const chunk = metadataRequests.slice(i, i + CHUNK_SIZE);
        try {
          const resp = await fetchBookMetadataBulk(
            serverlessUrl,
            chunk.map((entry) => entry.request),
            controller.signal,
            { includePrice: true },
          );
          for (
            let resultIndex = 0;
            resultIndex < chunk.length;
            resultIndex += 1
          ) {
            const result = resp.results[resultIndex];
            const key = chunk[resultIndex].key;
            newMeta[key] = result?.found ? result.data : null;
          }
        } catch (error: any) {
          if (
            error?.name === "AbortError" ||
            controller.signal.aborted ||
            runId !== shoppingMetadataRunIdRef.current ||
            generation !== activeSearchGenerationRef.current
          ) {
            return;
          }

          // Mark all in chunk as null so we don't retry on next run.
          for (const request of chunk) {
            newMeta[request.key] = null;
          }
        }

        if (
          controller.signal.aborted ||
          runId !== shoppingMetadataRunIdRef.current ||
          generation !== activeSearchGenerationRef.current
        )
          return;
        setShoppingListMetadata((prev) => ({ ...prev, ...newMeta }));
        done += chunk.length;
        setShoppingEnrichProgress({ done, total: metadataRequests.length });
      }

      if (
        controller.signal.aborted ||
        runId !== shoppingMetadataRunIdRef.current ||
        generation !== activeSearchGenerationRef.current
      ) {
        return;
      }

      setShoppingListMetadata((prev) => ({ ...prev, ...newMeta }));
    } finally {
      if (
        runId === shoppingMetadataRunIdRef.current &&
        generation === activeSearchGenerationRef.current
      ) {
        isShoppingMetadataRunningRef.current = false;
        if (shoppingMetadataAbortRef.current === controller) {
          shoppingMetadataAbortRef.current = null;
        }
        setIsEnrichingShoppingList(false);
        setShoppingEnrichProgress(null);
      }
    }
  }, [requirements, shoppingListMetadata, serverlessUrl]);

  useEffect(() => {
    if (!searchResults || requirements.length === 0) return;

    void handleGetShoppingListMetadata({
      entries: requirements,
      generation: activeSearchGenerationRef.current,
    });
  }, [
    requirements,
    shoppingListMetadata,
    isEnrichingShoppingList,
    searchResults,
    handleGetShoppingListMetadata,
  ]);

  const holdingsPanel =
    allocationResults !== null && !isLoading ? (
      <HoldingsPanel
        advancedOptionsEnabled={showAdvancedFilterOptions}
        searchResults={allocationResults}
        groupedEntries={filteredGroupedEntries}
        requirements={requirements}
        selectedCopies={selectedCopies}
        selectedCopyCount={selectedCopyCount}
        hiddenSelectedCopyCount={hiddenSelectedCopyCount}
        allowExceedingRequestedQuantity={allowExceedingRequestedQuantity}
        onToggleAllowExceedingRequestedQuantity={() =>
          setAllowExceedingRequestedQuantity((value) => !value)
        }
        onToggleCopy={handleToggleCopy}
        onToggleAllCopies={handleToggleAllCopies}
        onClearFilters={() => {
          setShowAvailable(true);
          setShowOnLoan(true);
          setShowMissing(false);
          setShowLost(false);
          setSelectedHoldingLibraries(["ALL"]);
          setHoldingsYearRange(
            holdingsYearBounds
              ? {
                  min: String(holdingsYearBounds.min),
                  max: String(holdingsYearBounds.max),
                }
              : { min: "", max: "" },
          );
        }}
        allGroupedEntries={allGroupedEntries}
        libraryOptions={libraryOptions}
        selectedHoldingLibraries={selectedHoldingLibraries}
        onToggleHoldingLibrary={handleToggleHoldingLibrary}
        onSelectAllLibraries={handleSelectAllLibraries}
        totalCopyCount={totalCopyCount}
        holdingsExpanded={holdingsExpanded}
        onToggleExpanded={() => setHoldingsExpanded((v) => !v)}
        showAvailable={showAvailable}
        onToggleAvailable={() => setShowAvailable((v) => !v)}
        showOnLoan={showOnLoan}
        onToggleOnLoan={() => setShowOnLoan((v) => !v)}
        showMissing={showMissing}
        onToggleMissing={() => setShowMissing((v) => !v)}
        showLost={showLost}
        onToggleLost={() => setShowLost((v) => !v)}
        statusCounts={statusCounts}
        isSaving={isSaving || isFetchingForSave}
        saveError={saveError}
        onSaveCrop={handleSaveCrop}
        holdingsYearRange={holdingsYearRange}
        holdingsYearBounds={holdingsYearBounds}
        holdingsYearDistribution={holdingsYearDistribution}
        onSetHoldingsYearRange={setHoldingsYearRange}
        onResetHoldingsYearRange={() => {
          if (!holdingsYearBounds) {
            setHoldingsYearRange({ min: "", max: "" });
            return;
          }
          setHoldingsYearRange({
            min: String(holdingsYearBounds.min),
            max: String(holdingsYearBounds.max),
          });
        }}
      />
    ) : null;

  const shoppingListPanel =
    allocationResults !== null && !isLoading ? (
      <ShoppingListPanel
        advancedOptionsEnabled={showAdvancedFilterOptions}
        serverlessUrl={serverlessUrl}
        searchResults={allocationResults}
        purchaseEntries={outputShoppingEntries}
        outputTitleCount={outputShoppingEntries.length}
        purchaseCopyCount={purchaseCopyCount}
        isExporting={isExporting}
        exportError={exportError}
        onExportList={handleExportPurchaseList}
        purchaseLookupIsbnCount={
          new Set(
            outputShoppingEntries
              .map((entry) => entry.isbn?.trim() ?? "")
              .filter(isValidIsbn)
              .map((isbn) => isbn.replace(/[\s-]/g, "").toUpperCase()),
          ).size
        }
        isFetchingPurchaseLinks={isFetchingPurchaseLinks}
        purchaseLinkProgress={purchaseLinkProgress}
        purchaseLinksError={purchaseLinksError}
        purchaseLinksFetchedCount={purchaseLinksFetchedCount}
        onGetPurchaseLinks={handleGetPurchaseLinks}
        isFetchingHartogPrices={isFetchingHartogPrices}
        hartogPriceProgress={hartogPriceProgress}
        hartogPricesError={hartogPricesError}
        hartogPricesFetchedCount={hartogPricesFetchedCount}
        hartogLookupTitleCount={
          new Set(
            outputShoppingEntries
              .map((entry) => normalizeHarryHartogTitle(entry.title ?? ""))
              .filter(Boolean),
          ).size
        }
        onGetHartogPrices={handleGetHartogPrices}
        booktopiaLookupCount={booktopiaLookupCount}
        isFetchingBooktopiaPrices={isFetchingBooktopiaPrices}
        booktopiaPriceProgress={booktopiaPriceProgress}
        booktopiaPricesError={booktopiaPricesError}
        booktopiaPricesFetchedCount={booktopiaPricesFetchedCount}
        onGetBooktopiaPrices={handleGetBooktopiaPrices}
        onOpenPurchaseLink={handleOpenPurchaseLink}
        displayedShoppingEntries={displayedShoppingEntries}
        shoppingListMetadata={shoppingListMetadata}
        metadataLookupStatuses={metadataLookupStatuses}
        purchasePriceEstimates={purchasePriceEstimates}
        hartogPriceEstimates={hartogPriceEstimates}
        onChangeQty={handleChangePurchaseQty}
        onDeleteEntry={handleDeleteRequest}
        onEditEntry={(key, field, value) =>
          setEntryOverrides((prev) => ({
            ...prev,
            [key]: { ...prev[key], [field]: value },
          }))
        }
        shoppingListSort={shoppingListSort}
        onSetSort={setShoppingListSort}
        shoppingYearRange={shoppingYearRange}
        shoppingYearBounds={shoppingYearBounds}
        shoppingYearDistribution={shoppingYearDistribution}
        onSetShoppingYearRange={setShoppingYearRange}
        onResetShoppingYearRange={() => {
          if (!shoppingYearBounds) {
            setShoppingYearRange({ min: "", max: "" });
            return;
          }
          setShoppingYearRange({
            min: String(shoppingYearBounds.min),
            max: String(shoppingYearBounds.max),
          });
        }}
        shoppingViewMode={shoppingViewMode}
        onSetViewMode={setShoppingViewMode}
        shoppingExpanded={shoppingExpanded}
        onToggleExpanded={() => setShoppingExpanded((v) => !v)}
        isEnrichingShoppingList={isEnrichingShoppingList}
        shoppingEnrichProgress={shoppingEnrichProgress}
        wishlistSaving={wishlistSaving}
        onGetMetadata={handleGetShoppingListMetadata}
        onLookupMetadata={handleLookupShoppingEntryMetadata}
        onCopyShoppingList={handleCopyShoppingList}
        onSendToSupplier={handleSendToSupplier}
        onSaveCrop={handleSaveShoppingListAsCrop}
      />
    ) : null;

  return (
    <>
      <AcquisitionSettingsModal
        visible={settingsModalVisible}
        showAdvancedFilterOptions={showAdvancedFilterOptions}
        onShowAdvancedFilterOptionsChange={setShowAdvancedFilterOptions}
        onClose={() => setSettingsModalVisible(false)}
      />
      <ScrollView
        style={themedStyles.container}
        contentContainerStyle={[
          themedStyles.contentContainer,
          { paddingHorizontal: pageHorizontalPadding },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View
          style={[
            themedStyles.centerColumn,
            !isDesktopLayout &&
              screenWidth < WIDE_SPLIT_BREAKPOINT &&
              themedStyles.centerColumnConstrained,
          ]}
        >
          {/* Library & Collection selector */}
          <LibraryCollectionSelector
            libraryCode={libraryCode}
            collectionCode={collectionCode}
            onLibraryChange={handleLibraryChange}
            onCollectionChange={handleCollectionChange}
            bisacCode={DEFAULT_BISAC_CODE}
            geoCode={DEFAULT_GEO_CODE}
            notAvailableAt={EMPTY_EXCLUDED_LOCATIONS}
            neverBorrowedAt={EMPTY_EXCLUDED_LOCATIONS}
          />

          {/* ISBN / Author / Title Input */}
          <EntryInputPanel
            entries={entries}
            onAddRow={handleAddEntryRow}
            onUpdateRow={handleUpdateEntryRow}
            onPasteCells={handlePasteEntryCells}
            onBatchUpdateCells={handleBatchUpdateCells}
            onClearColumn={handleClearColumn}
            onBatchRemoveRows={handleBatchRemoveRows}
            onRemoveRow={handleRemoveEntryRow}
            onBulkPaste={handleBulkPasteEntries}
            activePreset={activePreset}
            onOpenPresets={() => handleOpenPresetPicker()}
            onClearPreset={handleClearPreset}
            canSearch={canSearch}
            isLoading={isLoading}
            onSearch={handleSearch}
            requestedCopyCount={entryInputCopyCount}
            entryInputExpanded={entryInputExpanded}
            onToggleExpanded={() => setEntryInputExpanded((value) => !value)}
          />

          {/* Error */}
          {searchError !== null && (
            <View style={[themedStyles.panel, themedStyles.errorPanel]}>
              <View style={themedStyles.panelHeader}>
                <Ionicons
                  name="alert-circle-outline"
                  size={18}
                  color={colours.warning}
                  style={themedStyles.panelHeaderIcon}
                />
                <Text
                  style={[themedStyles.panelTitle, { color: colours.warning }]}
                >
                  Error
                </Text>
              </View>
              <Text style={themedStyles.errorText}>{searchError}</Text>
            </View>
          )}
          {holdingsPanel !== null && shoppingListPanel !== null ? (
            shouldSplitPanels ? (
              <View style={themedStyles.panelSplitRow}>
                <View style={themedStyles.holdingsSplitCol}>
                  {holdingsPanel}
                </View>
                <View style={themedStyles.shoppingSplitCol}>
                  {shoppingListPanel}
                </View>
              </View>
            ) : (
              <>
                {holdingsPanel}
                {shoppingListPanel}
              </>
            )
          ) : null}
        </View>
      </ScrollView>

      {/* Preset picker modal */}
      <PresetPickerModal
        visible={presetPickerVisible}
        onClose={() => setPresetPickerVisible(false)}
        activePreset={activePreset}
        isLoadingRemoteLists={isLoadingRemoteLists}
        remoteListsError={remoteListsError}
        remoteListSummary={remoteListSummary}
        loadingRemoteListName={loadingRemoteListName}
        onRefreshRemoteLists={() => handleOpenPresetPicker(true)}
        onSelectRemoteList={handleSelectRemoteList}
      />

      {/* Save as Crop modal */}
      <SaveCropModal
        visible={saveModalVisible}
        summaryText={`${holdingsSaveSnapshotRef.current?.barcodes.length ?? 0} selected copies will be saved`}
        cropName={cropName}
        onCropNameChange={setCropName}
        openAfterSaving={openCropAfterSaving}
        onOpenAfterSavingChange={(value) => {
          void setOpenCropAfterSaving(value);
        }}
        isFetching={isFetchingForSave}
        isSaving={isSaving}
        errorText={saveError}
        onConfirm={handleSaveConfirm}
        onCancel={() => {
          setSaveModalVisible(false);
          setSaveError(null);
        }}
      />

      {/* Save Acquisitions List as Crop modal */}
      <SaveCropModal
        visible={saveWishlistModalVisible}
        title="Save Acquisitions as Crop"
        summaryText={`${wishlistTitleCount} titles (${wishlistBooksSnapshot.length} copies) will be saved`}
        cropName={wishlistCropName}
        onCropNameChange={setWishlistCropName}
        openAfterSaving={openCropAfterSaving}
        onOpenAfterSavingChange={(value) => {
          void setOpenCropAfterSaving(value);
        }}
        isSaving={wishlistSaving}
        errorText={wishlistSaveError}
        onConfirm={handleSaveWishlistConfirm}
        onCancel={() => setSaveWishlistModalVisible(false)}
      />
    </>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colours.background,
    },
    contentContainer: {
      paddingHorizontal: 12,
      paddingTop: 12,
      paddingBottom: 28,
    },
    centerColumn: {
      width: "100%" as any,
      alignSelf: "center" as const,
    },
    centerColumnConstrained: {
      maxWidth: 860,
    },
    panelSplitRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 16,
    },
    holdingsSplitCol: {
      flex: 1.2,
      minWidth: 0,
    },
    shoppingSplitCol: {
      flex: 1,
      minWidth: 0,
    },
    pageHeaderWrap: {
      marginBottom: 14,
      marginLeft: 4,
    },
    pageEyebrow: {
      fontSize: 12,
      textTransform: "uppercase" as const,
      letterSpacing: 1,
      fontWeight: "700" as const,
      marginBottom: 4,
      color: colours.textSecondary,
    },
    pageTitle: {
      fontSize: 28,
      fontWeight: "700" as const,
      color: colours.text,
    },
    panel: {
      backgroundColor: colours.panelBackground,
      padding: 16,
      marginVertical: 8,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colours.border,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.06,
      shadowRadius: 3,
      elevation: 2,
    },
    panelHeader: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 12,
    },
    panelHeaderIcon: {
      marginRight: 8,
    },
    panelTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colours.text,
    },
    // Error panel
    errorPanel: {
      borderColor: colours.warning,
    },
    errorText: {
      fontSize: 14,
      color: colours.warning,
      lineHeight: 20,
    },
    summaryText: {
      fontSize: 13,
      color: colours.textSecondary,
      marginBottom: 8,
    },
    saveErrorText: {
      fontSize: 13,
      color: colours.warning,
      marginTop: 8,
      textAlign: "center",
    },
    // Save modal
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "center",
      alignItems: "center",
    },
    modalContent: {
      backgroundColor: colours.background,
      borderColor: colours.border,
      borderWidth: 1,
      borderRadius: 14,
      padding: 24,
      width: "80%",
      maxWidth: 400,
      alignItems: "center",
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: "bold",
      marginBottom: 12,
      color: colours.text,
    },
    modalInput: {
      width: "100%",
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 6,
      padding: 12,
      fontSize: 16,
      color: colours.text,
      backgroundColor: colours.background,
      marginBottom: 16,
      minHeight: 80,
      maxHeight: 120,
    },
    checkboxContainer: {
      width: "100%",
      marginBottom: 16,
    },
    checkboxRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    checkbox: {
      width: 20,
      height: 20,
      borderWidth: 2,
      borderColor: colours.border,
      borderRadius: 4,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: colours.background,
    },
    checkboxChecked: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.text,
    },
    checkboxLabel: {
      fontSize: 14,
      color: colours.text,
      flex: 1,
    },
    savingIndicator: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 8,
      gap: 8,
    },
    savingText: {
      fontSize: 14,
      color: colours.text,
      fontStyle: "italic",
    },
  });

export default AcquisitionScreen;
