import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Alert,
  Animated,
  Easing,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { RouteProp, useNavigation } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";

import { Book, RootStackParamList } from "../types/types";
import { useTheme } from "../context/ThemeContext";
import { analyzeShelfImage, ShelfOcrResponse } from "../api/shelfOcr";
import {
  fetchResultsByBarcodes,
  fetchSimpleSearchResults,
} from "../api/results";
import { prepareBooksForCropSave } from "../api/cropSavePreprocessing";
import LibraryCollectionSelector from "../components/LibraryCollectionSelector";
import ShelfImageInputPanel from "./ShelfImageInputPanel";
import ShelfResultsPanelInteractive from "./ShelfResultsPanelInteractive";
import ShelfManualCorrectionModal from "./ShelfManualCorrectionModal";
import {
  MasterListSelection,
  SelectedImage,
  ShelfEntryField,
  ShelfRect as Rect,
  ShelfTitleSearchEntry,
  SimpleSearchResult,
} from "./ShelfPanelTypes";
import { useSettings } from "../context/EndpointSettings";
import { useCropActions } from "../context/crop/CropContext";
import { useGarden } from "../context/garden/GardenContext";
import { useSaveCropPreferences } from "../context/SaveCropPreferencesContext";
import SaveCropModal from "../components/SaveCropModal";

type ShelfScreenNavigationProp = StackNavigationProp<
  RootStackParamList,
  "Shelf"
>;

type ShelfScreenRouteProp = RouteProp<RootStackParamList, "Shelf">;

interface ShelfScreenProps {
  navigation: ShelfScreenNavigationProp;
  route: ShelfScreenRouteProp;
}

const MIN_CROP_SIZE = 48;
const MAX_OCR_TITLES = 100;
const DESKTOP_LAYOUT_BREAKPOINT = 1200;
const PREVIEW_MASTER_SPLIT_BREAKPOINT = 1500;
const EMPTY_EXCLUDED_LOCATIONS: string[] = [];

/** "Title — Author", or just the title when there is no author. */
const formatEntryLabel = (entry: Pick<ShelfTitleSearchEntry, "title" | "author">) =>
  [entry.title.trim(), entry.author.trim()].filter(Boolean).join(" — ");

/**
 * Picks which result to select after a search. Keeps the user's previous pick if
 * that copy is still in the results; otherwise auto-selects only a confident match
 * (title + author, or title alone when no author was given). Weak matches are left
 * unselected so the entry is flagged for review.
 */
const pickResultIndex = (
  entry: ShelfTitleSearchEntry,
  results: SimpleSearchResult[],
): number | null => {
  if (results.length === 0) return null;

  const previousBarcode =
    entry.selectedResultIndex !== null
      ? entry.results[entry.selectedResultIndex]?.book.humeLibraryData
          ?.item_barcode
      : undefined;
  if (previousBarcode) {
    const keptIndex = results.findIndex(
      (result) => result.book.humeLibraryData?.item_barcode === previousBarcode,
    );
    if (keptIndex >= 0) return keptIndex;
  }

  const top = results[0];
  if (top.matchQuality === "title_author") return 0;
  if (top.matchQuality === "title" && !entry.author.trim()) return 0;
  return null;
};

const ShelfScreen: React.FC<ShelfScreenProps> = () => {
  const { colours } = useTheme();
  const { serverlessUrl } = useSettings();
  const { createAndLoadCrop } = useCropActions();
  const { activeGardenId } = useGarden();
  const {
    openAfterSaving: openCropAfterSaving,
    setOpenAfterSaving: setOpenCropAfterSaving,
  } = useSaveCropPreferences();
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();
  const { width: screenWidth } = useWindowDimensions();
  const isDesktopLayout = screenWidth >= DESKTOP_LAYOUT_BREAKPOINT;
  const pageHorizontalPadding = isDesktopLayout ? 24 : 16;
  const shouldArrangeResultsHorizontally =
    screenWidth >= PREVIEW_MASTER_SPLIT_BREAKPOINT;
  const previewImageHeight = isDesktopLayout ? 440 : 360;
  const masterCardMinWidth = isDesktopLayout
    ? 170
    : screenWidth >= 960
      ? 162
      : screenWidth >= 700
        ? 150
        : 136;
  const stableBisacCode = useMemo<string[]>(() => ["ALL_BISAC"], []);
  const stableGeoCode = useMemo<string[]>(() => ["ALL_GEO"], []);
  const [selectedImage, setSelectedImage] = useState<SelectedImage | null>(
    null,
  );
  const [originalImage, setOriginalImage] = useState<SelectedImage | null>(
    null,
  );
  const [isPicking, setIsPicking] = useState(false);
  const [isCroppingSelection, setIsCroppingSelection] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [ocrResult, setOcrResult] = useState<ShelfOcrResponse | null>(null);
  const [selectionEnabled, setSelectionEnabled] = useState(false);
  const [previewLayout, setPreviewLayout] = useState({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  });
  const [cropRect, setCropRect] = useState<Rect | null>(null);
  const [libraryCode, setLibraryCode] = useState<string | string[]>([
    "ALL_LIBRARIES",
  ]);
  const [collectionCode, setCollectionCode] = useState<string | string[]>([
    "ALL",
  ]);
  const [isLibraryCollectionBypassed, setIsLibraryCollectionBypassed] =
    useState(false);
  const [titleSearchEntries, setTitleSearchEntries] = useState<
    ShelfTitleSearchEntry[]
  >([]);
  const [manualCorrectionEntryId, setManualCorrectionEntryId] = useState<
    string | null
  >(null);
  const [lastAnalysisScope, setLastAnalysisScope] = useState<
    "full" | "selected" | null
  >(null);
  const [saveModalVisible, setSaveModalVisible] = useState(false);
  const [cropName, setCropName] = useState("");
  const [isFetchingForSave, setIsFetchingForSave] = useState(false);
  const [isSavingCrop, setIsSavingCrop] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [ignoredTitleCount, setIgnoredTitleCount] = useState(0);
  const [pendingAutoSearchEntries, setPendingAutoSearchEntries] = useState<
    ShelfTitleSearchEntry[] | null
  >(null);
  const [manualCorrectionOrderIds, setManualCorrectionOrderIds] = useState<
    string[]
  >([]);
  const [pendingReorderCycleId, setPendingReorderCycleId] = useState<
    number | null
  >(null);
  const titleSearchEntriesRef = useRef<ShelfTitleSearchEntry[]>([]);
  const manualEntryCounterRef = useRef(0);
  const searchRunIdRef = useRef(0);
  const analyzeCycleCounterRef = useRef(0);
  const analysisPulseOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!isAnalyzing) {
      analysisPulseOpacity.stopAnimation();
      analysisPulseOpacity.setValue(0);
      return;
    }

    const pulseAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(analysisPulseOpacity, {
          toValue: 0.18,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(analysisPulseOpacity, {
          toValue: 0.06,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );

    pulseAnimation.start();

    return () => {
      pulseAnimation.stop();
      analysisPulseOpacity.setValue(0);
    };
  }, [analysisPulseOpacity, isAnalyzing]);

  const clearOcrState = () => {
    setOcrError(null);
    setOcrResult(null);
    setLastAnalysisScope(null);
  };

  const clearSelectionState = () => {
    setSelectionEnabled(false);
    setCropRect(null);
  };

  const clearTitleSearchState = useCallback(() => {
    setTitleSearchEntries((entries) =>
      entries.map((entry) => ({
        ...entry,
        results: [],
        selectedResultIndex: null,
        hasSearched: false,
        isSearching: false,
        isLimited: false,
        error: null,
      })),
    );
  }, []);

  useEffect(() => {
    titleSearchEntriesRef.current = titleSearchEntries;
  }, [titleSearchEntries]);

  const normalizeSelectionCode = (
    value: string | string[],
  ): string | undefined => {
    if (Array.isArray(value)) {
      const joined = value
        .map((entry) => entry.trim())
        .filter(Boolean)
        .join(",");
      return joined || undefined;
    }

    const trimmed = value.trim();
    return trimmed || undefined;
  };

  const handleLibraryChange = useCallback(
    (nextCode: string | string[]) => {
      setLibraryCode(nextCode);
      clearTitleSearchState();
    },
    [clearTitleSearchState],
  );

  const handleCollectionChange = useCallback(
    (nextCode: string | string[]) => {
      setCollectionCode(nextCode);
      clearTitleSearchState();
    },
    [clearTitleSearchState],
  );

  const handleBypassChange = useCallback(
    (bypassed: boolean) => {
      setIsLibraryCollectionBypassed(bypassed);
      clearTitleSearchState();
    },
    [clearTitleSearchState],
  );

  const handleEntryFieldChange = useCallback(
    (entryId: string, field: ShelfEntryField, value: string) => {
      setTitleSearchEntries((entries) =>
        entries.map((entry) =>
          entry.id === entryId
            ? {
                ...entry,
                [field]: value,
                results: [],
                selectedResultIndex: null,
                hasSearched: false,
                isSearching: false,
                isLimited: false,
                error: null,
              }
            : entry,
        ),
      );
    },
    [],
  );

  const runTitleSearchBatch = useCallback(
    async (entriesToSearch: ShelfTitleSearchEntry[]) => {
      const searchableEntries = entriesToSearch.filter((entry) =>
        Boolean(entry.title.trim()),
      );

      if (searchableEntries.length === 0) {
        return;
      }

      const runId = searchRunIdRef.current + 1;
      searchRunIdRef.current = runId;

      const searchableIds = new Set(searchableEntries.map((entry) => entry.id));
      setTitleSearchEntries((entries) =>
        entries.map((entry) =>
          searchableIds.has(entry.id)
            ? {
                ...entry,
                hasSearched: true,
                isSearching: true,
                isLimited: false,
                error: null,
              }
            : entry,
        ),
      );

      const libraryToUse = isLibraryCollectionBypassed
        ? undefined
        : normalizeSelectionCode(libraryCode);
      const collectionToUse = isLibraryCollectionBypassed
        ? undefined
        : normalizeSelectionCode(collectionCode);

      await Promise.all(
        searchableEntries.map(async (entryToSearch) => {
          try {
            const { items, isLimited } = await fetchSimpleSearchResults(
              serverlessUrl,
              {
                title: entryToSearch.title.trim(),
                author: entryToSearch.author.trim() || undefined,
                libraryCode: libraryToUse,
                collectionCode: collectionToUse,
              },
            );

            if (runId !== searchRunIdRef.current) {
              return;
            }

            setTitleSearchEntries((entries) =>
              entries.map((entry) => {
                if (entry.id !== entryToSearch.id) {
                  return entry;
                }

                return {
                  ...entry,
                  isSearching: false,
                  isLimited,
                  results: items,
                  selectedResultIndex: pickResultIndex(entry, items),
                  error: null,
                };
              }),
            );
          } catch (error: any) {
            if (runId !== searchRunIdRef.current) {
              return;
            }

            setTitleSearchEntries((entries) =>
              entries.map((entry) =>
                entry.id === entryToSearch.id
                  ? {
                      ...entry,
                      isSearching: false,
                      isLimited: false,
                      results: [],
                      selectedResultIndex: null,
                      error:
                        typeof error?.message === "string"
                          ? error.message
                          : "Failed to search title.",
                    }
                  : entry,
              ),
            );
          }
        }),
      );
    },
    [collectionCode, isLibraryCollectionBypassed, libraryCode, serverlessUrl],
  );

  const handleSearchTitle = useCallback(
    async (entryId: string) => {
      const currentEntry = titleSearchEntriesRef.current.find(
        (entry) => entry.id === entryId,
      );

      if (!currentEntry) return;

      if (!currentEntry.title.trim()) {
        setTitleSearchEntries((entries) =>
          entries.map((entry) =>
            entry.id === entryId
              ? {
                  ...entry,
                  hasSearched: false,
                  isSearching: false,
                  isLimited: false,
                  results: [],
                  selectedResultIndex: null,
                  error: "Enter a title before searching.",
                }
              : entry,
          ),
        );
        return;
      }

      await runTitleSearchBatch([currentEntry]);
    },
    [runTitleSearchBatch],
  );

  const handleSelectResultForTitle = useCallback(
    (entryId: string, resultIndex: number) => {
      setTitleSearchEntries((entries) =>
        entries.map((entry) =>
          entry.id === entryId &&
          resultIndex >= 0 &&
          resultIndex < entry.results.length
            ? {
                ...entry,
                selectedResultIndex: resultIndex,
              }
            : entry,
        ),
      );
    },
    [],
  );

  const handleAddBlankEntry = useCallback(() => {
    manualEntryCounterRef.current += 1;
    const id = `manual-${Date.now()}-${manualEntryCounterRef.current}`;
    const entry: ShelfTitleSearchEntry = {
      id,
      origin: "manual",
      title: "",
      author: "",
      results: [],
      selectedResultIndex: null,
      hasSearched: false,
      isSearching: false,
      isLimited: false,
      error: null,
    };

    setTitleSearchEntries((entries) => [...entries, entry]);
    setManualCorrectionOrderIds((ids) => [...ids, id]);
    return id;
  }, []);

  const handleDeleteShelfEntry = useCallback((entryId: string) => {
    const deleteEntry = () => {
      setTitleSearchEntries((entries) =>
        entries.filter((entry) => entry.id !== entryId),
      );
      setManualCorrectionOrderIds((ids) => ids.filter((id) => id !== entryId));
      setPendingAutoSearchEntries(
        (entries) => entries?.filter((entry) => entry.id !== entryId) ?? null,
      );
      setManualCorrectionEntryId(null);
    };

    const entry = titleSearchEntriesRef.current.find(
      (candidate) => candidate.id === entryId,
    );
    const label = entry ? formatEntryLabel(entry) : "";
    const message = label
      ? `Delete "${label}" from the master list?`
      : "Delete this blank shelf entry?";

    if (Platform.OS === "web") {
      if (window.confirm(message)) {
        deleteEntry();
      }
      return;
    }

    Alert.alert("Delete shelf entry", message, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: deleteEntry },
    ]);
  }, []);

  useEffect(() => {
    if (!ocrResult) {
      setTitleSearchEntries([]);
      setIgnoredTitleCount(0);
      setPendingAutoSearchEntries(null);
      setManualCorrectionOrderIds([]);
      setPendingReorderCycleId(null);
      return;
    }

    const cappedBooks = ocrResult.books.slice(0, MAX_OCR_TITLES);
    const nextEntries = cappedBooks.map((book, index) => ({
      id: `detected-${index}`,
      origin: "detected" as const,
      title: book.title,
      author: book.author ?? "",
      detectedConfidence: book.confidence,
      results: [],
      selectedResultIndex: null,
      hasSearched: false,
      isSearching: false,
      isLimited: false,
      error: null,
    }));

    setIgnoredTitleCount(
      Math.max(0, ocrResult.books.length - cappedBooks.length),
    );
    setTitleSearchEntries(nextEntries);
    setManualCorrectionOrderIds(nextEntries.map((entry) => entry.id));
    setPendingAutoSearchEntries(nextEntries);
  }, [ocrResult]);

  useEffect(() => {
    if (!pendingAutoSearchEntries || pendingAutoSearchEntries.length === 0) {
      return;
    }

    void runTitleSearchBatch(pendingAutoSearchEntries);
    setPendingAutoSearchEntries(null);
  }, [pendingAutoSearchEntries, runTitleSearchBatch]);

  useEffect(() => {
    if (pendingReorderCycleId === null || titleSearchEntries.length === 0) {
      return;
    }

    // Wait until the analyze-triggered auto-search has started and finished.
    const hasSearchCycleStarted = titleSearchEntries.some(
      (entry) => entry.hasSearched || entry.isSearching,
    );
    if (!hasSearchCycleStarted) {
      return;
    }

    const hasActiveSearches = titleSearchEntries.some(
      (entry) => entry.isSearching,
    );
    if (hasActiveSearches) {
      return;
    }

    // Entries needing review (no results, or only weak matches that were not
    // auto-selected) go first, followed by confident matches in shelf order.
    const unresolvedIds: string[] = [];
    const remainingIds: string[] = [];

    for (const entry of titleSearchEntries) {
      const needsReview = entry.hasSearched && entry.selectedResultIndex === null;
      if (needsReview) {
        unresolvedIds.push(entry.id);
      } else {
        remainingIds.push(entry.id);
      }
    }

    setManualCorrectionOrderIds([...unresolvedIds, ...remainingIds]);
    setPendingReorderCycleId(null);
  }, [pendingReorderCycleId, titleSearchEntries]);

  const masterListSelections = useMemo<MasterListSelection[]>(
    () =>
      titleSearchEntries.flatMap((entry) => {
        if (entry.selectedResultIndex === null) {
          return [];
        }

        const selectedResult = entry.results[entry.selectedResultIndex];
        if (!selectedResult) {
          return [];
        }

        return [
          {
            entryId: entry.id,
            sourceTitle: entry.title,
            sourceAuthor: entry.author,
            book: selectedResult.book,
            matchQuality: selectedResult.matchQuality,
            copyCount: selectedResult.copyCount,
          },
        ];
      }),
    [titleSearchEntries],
  );

  const hasSearchableTitles = useMemo(
    () => titleSearchEntries.some((entry) => Boolean(entry.title.trim())),
    [titleSearchEntries],
  );

  const isAnyTitleSearching = useMemo(
    () => titleSearchEntries.some((entry) => entry.isSearching),
    [titleSearchEntries],
  );

  const orderedTitleSearchEntries = useMemo(() => {
    if (titleSearchEntries.length === 0) {
      return [];
    }

    if (manualCorrectionOrderIds.length === 0) {
      return titleSearchEntries;
    }

    const entryById = new Map(
      titleSearchEntries.map((entry) => [entry.id, entry]),
    );
    const ordered = manualCorrectionOrderIds
      .map((id) => entryById.get(id))
      .filter((entry): entry is ShelfTitleSearchEntry => Boolean(entry));

    const knownIds = new Set(ordered.map((entry) => entry.id));
    const missing = titleSearchEntries.filter(
      (entry) => !knownIds.has(entry.id),
    );

    return [...ordered, ...missing];
  }, [manualCorrectionOrderIds, titleSearchEntries]);

  const handleSearchAllTitles = useCallback(() => {
    void runTitleSearchBatch(titleSearchEntriesRef.current);
  }, [runTitleSearchBatch]);

  const buildBarcodeThumbnailUrl = useCallback(
    (barcode: string | undefined): string | null => {
      const trimmedBarcode = barcode?.trim();
      if (!trimmedBarcode) {
        return null;
      }

      const normalizedBase = serverlessUrl.endsWith("/")
        ? serverlessUrl.slice(0, -1)
        : serverlessUrl;
      return `${normalizedBase}/coverimagebybarcode?barcode=${encodeURIComponent(trimmedBarcode)}`;
    },
    [serverlessUrl],
  );

  const handleSaveMasterListAsCrop = useCallback(() => {
    if (masterListSelections.length === 0) {
      const msg = "There are no selected master list items to save.";
      if (Platform.OS === "web") {
        window.alert(msg);
      } else {
        Alert.alert("Nothing to save", msg);
      }
      return;
    }

    const dateTime = new Date().toLocaleString("en-AU", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
    setCropName(`Shelf - ${dateTime}`);
    setSaveError(null);
    setSaveModalVisible(true);
  }, [masterListSelections.length]);

  const handleSaveConfirm = useCallback(async () => {
    if (!cropName.trim()) {
      setSaveError("Please enter a name for the crop.");
      return;
    }

    const barcodeCandidates = masterListSelections
      .map((selection) => selection.book.humeLibraryData?.item_barcode?.trim())
      .filter((barcode): barcode is string => Boolean(barcode));

    if (barcodeCandidates.length === 0) {
      setSaveError(
        "Selected master list items do not include valid barcodes to hydrate.",
      );
      return;
    }

    const uniqueBarcodes = Array.from(new Set(barcodeCandidates));
    const skippedCount = masterListSelections.length - uniqueBarcodes.length;

    setSaveError(null);
    setIsFetchingForSave(true);

    try {
      const hydratedBooks = await fetchResultsByBarcodes(
        serverlessUrl,
        uniqueBarcodes,
        true,
      );

      const hydratedByBarcode = new Map(
        hydratedBooks.map((book) => [
          book.humeLibraryData?.item_barcode?.trim(),
          book,
        ]),
      );

      const orderedHydratedBooks = uniqueBarcodes
        .map((barcode) => hydratedByBarcode.get(barcode))
        .filter((book): book is Book => Boolean(book));

      if (orderedHydratedBooks.length === 0) {
        throw new Error(
          "No hydrated books were returned for selected barcodes.",
        );
      }

      const enrichedBooks = await prepareBooksForCropSave(
        serverlessUrl,
        orderedHydratedBooks,
        { includeCheckoutHistory: true, barcodes: uniqueBarcodes },
      );

      setIsFetchingForSave(false);
      setIsSavingCrop(true);

      const newCrop = await createAndLoadCrop(
        activeGardenId ?? "Demo",
        cropName.trim(),
        undefined,
        "Display",
        enrichedBooks,
      );

      setIsSavingCrop(false);
      setSaveModalVisible(false);
      setSaveError(null);

      if (openCropAfterSaving) {
        (
          navigation as unknown as StackNavigationProp<RootStackParamList>
        ).navigate("MainTabs", {
          screen: "Harvest",
          params: {
            cropId: newCrop.id,
            clearFilters: true,
          },
        });
        return;
      }

      const successMessage =
        skippedCount > 0
          ? `Crop saved with ${enrichedBooks.length} books. ${skippedCount} item(s) were skipped due to missing barcode.`
          : `Crop saved with ${enrichedBooks.length} books.`;

      if (Platform.OS === "web") {
        window.alert(successMessage);
      } else {
        Alert.alert("Crop saved", successMessage);
      }
    } catch (error: any) {
      setIsSavingCrop(false);
      setIsFetchingForSave(false);
      setSaveError(
        typeof error?.message === "string"
          ? error.message
          : "Failed to save crop. Please try again.",
      );
    }
  }, [
    activeGardenId,
    createAndLoadCrop,
    cropName,
    masterListSelections,
    navigation,
    openCropAfterSaving,
    serverlessUrl,
  ]);

  const imageFrame = useMemo(() => {
    if (
      !selectedImage ||
      previewLayout.width <= 0 ||
      previewLayout.height <= 0
    ) {
      return null;
    }

    const scale = Math.min(
      previewLayout.width / selectedImage.width,
      previewLayout.height / selectedImage.height,
    );

    const width = selectedImage.width * scale;
    const height = selectedImage.height * scale;
    const x = previewLayout.x + (previewLayout.width - width) / 2;
    const y = previewLayout.y + (previewLayout.height - height) / 2;

    return { x, y, width, height };
  }, [
    selectedImage,
    previewLayout.height,
    previewLayout.width,
    previewLayout.x,
    previewLayout.y,
  ]);

  const resetCropRect = () => {
    if (!imageFrame) return;

    const width = Math.min(
      imageFrame.width,
      Math.max(MIN_CROP_SIZE, imageFrame.width * 0.6),
    );
    const height = Math.min(
      imageFrame.height,
      Math.max(MIN_CROP_SIZE, imageFrame.height * 0.6),
    );

    setCropRect({
      x: (imageFrame.width - width) / 2,
      y: (imageFrame.height - height) / 2,
      width,
      height,
    });
  };

  const handleChooseFromDevice = async () => {
    try {
      setErrorMessage(null);
      setIsPicking(true);

      const permissionResult =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permissionResult.granted) {
        const msg =
          "Please allow photo library access to choose an image for Shelf.";
        if (Platform.OS === "web") {
          window.alert(msg);
        } else {
          Alert.alert("Permission Required", msg);
        }
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.9,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const asset = result.assets[0];
      setSelectedImage({
        uri: asset.uri,
        width: asset.width,
        height: asset.height,
      });
      setOriginalImage(null);
      clearOcrState();
      clearSelectionState();
    } catch (error) {
      console.error("[ShelfScreen] Failed choosing image:", error);
      setErrorMessage("Could not choose an image. Please try again.");
    } finally {
      setIsPicking(false);
    }
  };

  const handleTakePhoto = async () => {
    try {
      setErrorMessage(null);
      setIsPicking(true);

      const permissionResult =
        await ImagePicker.requestCameraPermissionsAsync();

      if (permissionResult.status !== "granted") {
        const msg = "Please allow camera access to take a photo for Shelf.";
        if (Platform.OS === "web") {
          window.alert(msg);
        } else {
          Alert.alert("Permission Required", msg);
        }
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.9,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const asset = result.assets[0];
      setSelectedImage({
        uri: asset.uri,
        width: asset.width,
        height: asset.height,
      });
      setOriginalImage(null);
      clearOcrState();
      clearSelectionState();
    } catch (error) {
      console.error("[ShelfScreen] Failed taking photo:", error);
      const isWeb = Platform.OS === "web";
      setErrorMessage(
        isWeb
          ? "Camera is not available in this browser/session. You can still choose an image from your device."
          : "Could not access the camera. Please try again.",
      );
    } finally {
      setIsPicking(false);
    }
  };

  const handleStartCrop = () => {
    if (!selectedImage || !imageFrame) return;

    resetCropRect();
    setSelectionEnabled(true);
  };

  const handleCancelCrop = () => {
    clearSelectionState();
  };

  const getSelectionCrop = () => {
    if (!selectedImage || !selectionEnabled || !cropRect || !imageFrame) {
      return null;
    }

    const scaleX = selectedImage.width / imageFrame.width;
    const scaleY = selectedImage.height / imageFrame.height;
    const originX = Math.max(
      0,
      Math.min(selectedImage.width - 1, Math.floor(cropRect.x * scaleX)),
    );
    const originY = Math.max(
      0,
      Math.min(selectedImage.height - 1, Math.floor(cropRect.y * scaleY)),
    );
    const right = Math.max(
      originX + 1,
      Math.min(
        selectedImage.width,
        Math.ceil((cropRect.x + cropRect.width) * scaleX),
      ),
    );
    const bottom = Math.max(
      originY + 1,
      Math.min(
        selectedImage.height,
        Math.ceil((cropRect.y + cropRect.height) * scaleY),
      ),
    );

    return {
      originX,
      originY,
      width: right - originX,
      height: bottom - originY,
    };
  };

  const manipulateSelectionCrop = async () => {
    if (!selectedImage) {
      throw new Error("No image is available to crop.");
    }
    const crop = getSelectionCrop();
    if (!crop) {
      throw new Error("Select an area of the image before cropping.");
    }
    const manipulated = await ImageManipulator.manipulateAsync(
      selectedImage.uri,
      [{ crop }],
      {
        compress: 0.9,
        format: ImageManipulator.SaveFormat.JPEG,
      },
    );

    return manipulated;
  };

  const getCroppedUri = async (): Promise<string> => {
    if (!selectedImage) return "";
    if (!selectionEnabled || !cropRect || !imageFrame) return selectedImage.uri;

    const manipulated = await manipulateSelectionCrop();
    return manipulated.uri;
  };

  const handleCropToSelection = async () => {
    if (!selectedImage || !selectionEnabled || !getSelectionCrop()) return;

    try {
      setErrorMessage(null);
      setIsCroppingSelection(true);
      const manipulated = await manipulateSelectionCrop();
      setOriginalImage((current) => current ?? selectedImage);
      setSelectedImage({
        uri: manipulated.uri,
        width: manipulated.width,
        height: manipulated.height,
      });
      clearOcrState();
      clearTitleSearchState();
      clearSelectionState();
    } catch (error) {
      console.error(
        "[ShelfScreen] Failed cropping selected image area:",
        error,
      );
      setErrorMessage("Could not crop the selected area. Please try again.");
    } finally {
      setIsCroppingSelection(false);
    }
  };

  const handleRestoreOriginalImage = () => {
    if (!originalImage) return;

    setSelectedImage(originalImage);
    setOriginalImage(null);
    setErrorMessage(null);
    clearOcrState();
    clearTitleSearchState();
    clearSelectionState();
  };

  const handleAnalyzeShelf = async () => {
    if (!selectedImage) {
      return;
    }

    const cycleId = analyzeCycleCounterRef.current + 1;
    analyzeCycleCounterRef.current = cycleId;
    setPendingReorderCycleId(cycleId);

    try {
      setErrorMessage(null);
      setOcrError(null);
      setIsAnalyzing(true);

      const imageUriToAnalyze = await getCroppedUri();
      if (!imageUriToAnalyze) {
        throw new Error("No image available for analysis.");
      }

      const result = await analyzeShelfImage(serverlessUrl, imageUriToAnalyze);
      setOcrResult(result);
      setLastAnalysisScope(selectionEnabled && cropRect ? "selected" : "full");
    } catch (error: any) {
      setPendingReorderCycleId((current) =>
        current === cycleId ? null : current,
      );
      const message =
        typeof error?.message === "string"
          ? error.message
          : "Failed to analyze image.";
      setOcrError(message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const shelfResultsProps = {
    ignoredTitleCount,
    lastAnalysisScope,
    masterListSelections,
    titleSearchEntries,
    orderedTitleSearchEntries,
    masterCardMinWidth,
    maxOcrTitles: MAX_OCR_TITLES,
    hasSearchableTitles,
    isAnyTitleSearching,
    serverlessUrl,
    isDesktopLayout,
    colours,
    styles,
    buildBarcodeThumbnailUrl,
    onSaveMasterListAsCrop: handleSaveMasterListAsCrop,
    onSearchAllTitles: handleSearchAllTitles,
    onSearchTitle: (entryId: string) => void handleSearchTitle(entryId),
    onSelectResult: handleSelectResultForTitle,
    onAddBlankEntry: handleAddBlankEntry,
    onOpenCorrection: setManualCorrectionEntryId,
  };
  const manualCorrectionEntry =
    titleSearchEntries.find((entry) => entry.id === manualCorrectionEntryId) ??
    null;
  const shelfImageInputPanel = (
    <ShelfImageInputPanel
      selectedImage={selectedImage}
      imageFrame={imageFrame}
      cropRect={cropRect}
      selectionEnabled={selectionEnabled}
      isDesktopLayout={isDesktopLayout}
      isPicking={isPicking}
      isCroppingSelection={isCroppingSelection}
      isAnalyzing={isAnalyzing}
      previewImageHeight={previewImageHeight}
      analysisPulseOpacity={analysisPulseOpacity}
      errorMessage={errorMessage}
      ocrError={ocrError}
      colours={colours}
      styles={styles}
      onAnalyze={handleAnalyzeShelf}
      onCropToSelection={() => void handleCropToSelection()}
      onRestoreOriginal={handleRestoreOriginalImage}
      onStartCrop={handleStartCrop}
      onCancelCrop={handleCancelCrop}
      onChooseFromDevice={() => void handleChooseFromDevice()}
      onTakePhoto={() => void handleTakePhoto()}
      canRestoreOriginal={Boolean(originalImage)}
      onPreviewLayout={(size) => {
        setPreviewLayout(size);
        if (selectedImage && !cropRect && selectionEnabled) {
          resetCropRect();
        }
      }}
      onCropRectChange={setCropRect}
      minCropSize={MIN_CROP_SIZE}
    />
  );

  return (
    <>
      <ScrollView
        style={[
          styles.container,
          {
            backgroundColor: colours.background,
          },
        ]}
        contentContainerStyle={[
          styles.contentContainer,
          { paddingHorizontal: pageHorizontalPadding },
        ]}
      >
        <View
          style={[
            styles.centerColumn,
            !isDesktopLayout && styles.centerColumnConstrained,
          ]}
        >
          <LibraryCollectionSelector
            libraryCode={libraryCode}
            collectionCode={collectionCode}
            onLibraryChange={handleLibraryChange}
            onCollectionChange={handleCollectionChange}
            onBypassChange={(bypassed) => handleBypassChange(bypassed)}
            bisacCode={stableBisacCode}
            geoCode={stableGeoCode}
            notAvailableAt={EMPTY_EXCLUDED_LOCATIONS}
            neverBorrowedAt={EMPTY_EXCLUDED_LOCATIONS}
          />

          {ocrResult && shouldArrangeResultsHorizontally ? (
            <View style={styles.imageResultsRow}>
              <View style={styles.imageResultsColumn}>
                {shelfImageInputPanel}
              </View>
              <View style={styles.imageResultsColumn}>
                <ShelfResultsPanelInteractive
                  {...shelfResultsProps}
                  isHorizontalLayout={false}
                  containerStyle={styles.imageResultsPanel}
                />
              </View>
            </View>
          ) : (
            shelfImageInputPanel
          )}

          {ocrResult && !shouldArrangeResultsHorizontally && (
            <ShelfResultsPanelInteractive
              {...shelfResultsProps}
              isHorizontalLayout={false}
            />
          )}
        </View>
      </ScrollView>

      <ShelfManualCorrectionModal
        visible={Boolean(manualCorrectionEntry)}
        entry={manualCorrectionEntry}
        serverlessUrl={serverlessUrl}
        isDesktopLayout={isDesktopLayout}
        colours={colours}
        onClose={() => setManualCorrectionEntryId(null)}
        onFieldChange={handleEntryFieldChange}
        onSearch={(entryId) => void handleSearchTitle(entryId)}
        onSelectResult={handleSelectResultForTitle}
        onDeleteEntry={handleDeleteShelfEntry}
      />

      <SaveCropModal
        visible={saveModalVisible}
        cropName={cropName}
        onCropNameChange={setCropName}
        openAfterSaving={openCropAfterSaving}
        onOpenAfterSavingChange={(value) => {
          void setOpenCropAfterSaving(value);
        }}
        isFetching={isFetchingForSave}
        isSaving={isSavingCrop}
        fetchingLabel="Fetching full item data..."
        savingLabel="Creating crop..."
        errorText={saveError}
        onConfirm={() => void handleSaveConfirm()}
        onCancel={() => {
          setSaveModalVisible(false);
          setSaveError(null);
        }}
      />
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 28,
  },
  centerColumn: {
    width: "100%",
    alignSelf: "center",
  },
  centerColumnConstrained: {
    maxWidth: 860,
  },
  resultsPanelsContainer: {
    width: "100%",
    marginTop: 12,
    marginBottom: 20,
    gap: 16,
    alignItems: "stretch",
  },
  resultsPanelHorizontal: {
    flex: 1,
    minWidth: 0,
  },
  imageResultsRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 16,
    marginBottom: 12,
  },
  imageResultsColumn: {
    flex: 1,
    minWidth: 0,
  },
  imageResultsPanel: {
    marginTop: 0,
  },
  pageHeaderWrap: {
    marginBottom: 16,
    marginLeft: 4,
  },
  pageEyebrow: {
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 1,
    fontWeight: "700",
    marginBottom: 4,
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: "700",
  },
  searchScopeCard: {
    width: "100%",
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    gap: 12,
    ...(Platform.OS === "web"
      ? { boxShadow: "0 1px 3px rgba(0, 0, 0, 0.10)" }
      : {
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 1 },
          shadowOpacity: 0.06,
          shadowRadius: 3,
          elevation: 2,
        }),
  },
  previewContainer: {
    width: "100%",
    minHeight: 260,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  previewContainerDesktop: {
    minHeight: 340,
    justifyContent: "flex-start",
    alignItems: "stretch",
  },
  previewImage: {
    width: "100%",
    height: 360,
  },
  selectionLayer: {
    position: "absolute",
  },
  previewAnalysisOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
  previewSelectionAnalysisOverlay: {
    position: "absolute",
    borderRadius: 6,
  },
  previewAnalysisLabelWrap: {
    position: "absolute",
    bottom: 10,
    alignSelf: "center",
  },
  placeholderText: {
    fontSize: 14,
    fontWeight: "500",
  },
  controlButton: {
    flex: 1,
    minWidth: 0,
    marginBottom: 0,
  },
  errorText: {
    fontSize: 13,
    fontWeight: "500",
    marginBottom: 8,
    textAlign: "center",
  },
  imageControls: {
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
  },
  loadingRow: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
    fontWeight: "500",
  },
  resultsHeading: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 8,
  },
  titlesHeading: {
    marginTop: 14,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
  },
  summaryText: {
    fontSize: 14,
    lineHeight: 20,
  },
  summaryHintText: {
    marginTop: 6,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: "500",
  },
  scopeText: {
    fontSize: 12,
    fontWeight: "500",
    marginTop: 8,
  },
  titleRow: {
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 4,
  },
  emptyText: {
    fontSize: 14,
    fontWeight: "500",
  },
  masterGalleryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 8,
  },
  masterGalleryCard: {
    width: 154,
    borderWidth: 1,
    borderRadius: 10,
    padding: 0,
    gap: 0,
    overflow: "hidden",
  },
  masterThumbnailWrap: {
    width: "100%",
    height: undefined,
    aspectRatio: 2 / 3,
    overflow: "hidden",
    position: "relative",
  },
  masterThumbnailImage: {
    width: "100%",
    height: "100%",
  },
  masterThumbnailFallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  masterThumbnailFallbackText: {
    fontSize: 11,
    fontWeight: "500",
    textAlign: "center",
  },
  masterThumbnailOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 9,
    backgroundColor: "rgba(0,0,0,0.58)",
  },
  masterOverlayTitle: {
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 16,
  },
  masterOverlayAuthor: {
    marginTop: 3,
    fontSize: 11,
    lineHeight: 14,
  },
  masterCardTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  masterCardMeta: {
    fontSize: 11,
    lineHeight: 14,
  },
  masterCardOrigin: {
    fontSize: 10,
    lineHeight: 13,
  },
  saveAsCropButton: {
    marginTop: 12,
  },
  searchAllButton: {
    marginTop: 10,
    marginBottom: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  modalContent: {
    width: "100%",
    maxWidth: 460,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 12,
  },
  modalLabel: {
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 6,
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === "web" ? 10 : 12,
    fontSize: 15,
    fontWeight: "500",
  },
  modalToggleRow: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  modalToggleLabel: {
    fontSize: 14,
    fontWeight: "500",
  },
  modalErrorText: {
    marginTop: 10,
    fontSize: 13,
    fontWeight: "600",
  },
  modalSavingRow: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  modalSavingText: {
    fontSize: 13,
    fontWeight: "500",
  },
});

export default ShelfScreen;
