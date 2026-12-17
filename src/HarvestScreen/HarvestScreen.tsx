import React, {
  useMemo,
  useCallback,
  useState,
  useEffect,
  useRef,
  useLayoutEffect,
} from "react";
import { Crop } from "../types/types";
import {
  StyleSheet,
  Text,
  View,
  FlatList,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Image,
  Platform,
  Linking,
  UIManager,
  useWindowDimensions,
} from "react-native";
import type { GestureResponderEvent } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useRoute, useNavigation } from "@react-navigation/native";
import { RouteProp, NavigationProp } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import OnboardingTooltip from "../components/OnboardingTooltip";
import { useOnboarding } from "../hooks/useOnboarding";
import { useSettings } from "../context/EndpointSettings"; // NEW: Add this import
import { lightColours } from "../styles/colours";
import Button, { IconButton } from "../components/Button";
import {
  fetchCropSyncData,
  writeCropSyncData,
  CropSyncGetResponse,
  CropSyncPostResponse,
  mapBookToCropDataFormat,
  mergeBooksByLastEdited,
  BookMergeStats,
  compareCropDates,
} from "../api/cropdata";
import { RootStackParamList, Book, TabParamList } from "../types/types";
import BookEditor from "./components/BookEditor";
import BookTableRow from "./components/BookTableRow";
import BookTableHeader from "./components/BookTableHeader";
import { TABLE_ROW_HEIGHT } from "./components/BookTableColumns";
import BookGalleryItem from "./components/BookGalleryItem";
import BookGalleryWebGrid from "./components/BookGalleryWebGrid";
import HarvestCharts from "./components/HarvestCharts";
import HarvestScorecard from "./components/HarvestScorecard";
import { ChartType } from "../components/Charts/ChartControls";
import HarvestHeader from "./components/HarvestHeader";
import HarvestSettingsModal from "./components/HarvestSettingsModal";
import HarvestProgressIndicators from "./components/HarvestProgressIndicators";
import RefreshToast from "../components/RefreshToast";
import { useHarvestState } from "./hooks/useHarvestState";
import { useHarvestData } from "./hooks/useHarvestData";
import { useHarvestActions } from "./hooks/useHarvestActions";
import { useCrop } from "../context/crop/CropContext";
import AddBook from "./components/AddBook";
import BarcodeSearch from "./components/BarcodeSearch";
import CropImage from "./components/CropImage";
import CropCreateModal from "./components/CropCreateModal";
import HarvestBarcodeScannerModal from "./components/HarvestBarcodeScannerModal";
import ConfirmationModal from "./components/ConfirmationModal";
import HarvestFloatingActionQueue from "./components/HarvestFloatingActionQueue";
import HarvestSelectionBar from "./components/HarvestSelectionBar";
import HarvestUndoToast from "./components/HarvestUndoToast";
import type { SelectionMenuItem } from "./components/SelectionMenu";
import { useGarden } from "../context/garden/GardenContext";
import { SavedCropsStorage } from "../context/SavedCropsStorage";
import { httpsCallable } from "firebase/functions";
import { functions } from "../api/firebase/firebaseConfig";
import { fetchUsers } from "../api/auth";
import { useUser } from "../context/UserContext";
import CropNotifyModal from "../GardenScreen/CropNotifyModal";
import { NotifyRecipientUser } from "../types/types";
import { useCropRefresh } from "../hooks/useCropRefresh";
import { useStableCallback } from "../hooks/useStableCallback";
import { guideDocUrl } from "../config/links";

const noop = () => {};

type HarvestDevScreenRouteProp = RouteProp<RootStackParamList, "HarvestDev">;
type HarvestTabRouteProp = RouteProp<TabParamList, "Harvest">;

type SyncResultDetails = {
  title: string;
  type: string;
  imageUrl?: string | null;
  imageUpdated: boolean;
  downloadTimestamp?: string; // When download phase completed
  uploadTimestamp?: string; // When upload phase completed
  download: {
    metadata: {
      name: boolean;
      type: boolean;
      image: boolean;
    };
    books: {
      added: number;
      updated: number;
      deleted: number;
    };
  };
  upload: {
    metadata: {
      name: boolean;
      type: boolean;
      image: boolean;
    };
    books: {
      added: number;
      updated: number;
      deleted: number;
      skipped: number;
    };
  };
};

/**
 * HarvestScreenDev Component
 *
 * Main screen for viewing and analyzing crop data (collections of books).
 * Now refactored into smaller, manageable pieces using custom hooks and components.
 */
const HarvestScreenDev: React.FC = () => {
  const route = useRoute<HarvestDevScreenRouteProp | HarvestTabRouteProp>();
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const routeParams = (route.params ?? {}) as Partial<
    RootStackParamList["HarvestDev"]
  > &
    Partial<RootStackParamList["Harvest"]> &
    Partial<NonNullable<TabParamList["Harvest"]>>;

  const cropId = routeParams.cropId;
  const returnedBooks = routeParams.returnedBooks;
  const returnTimestamp = routeParams.returnTimestamp;
  const clearFilters = routeParams.clearFilters;

  // Use theme context instead of useColorScheme
  const {
    colours,
    preferredCoverImageSize,
    setPreferredCoverImageSize,
    badgeSettings,
    setBadgeSetting,
  } = useTheme();
  const [settingsModalVisible, setSettingsModalVisible] = useState(false);
  const [bookEditorSelection, setBookEditorSelection] = useState<Book | null>(
    null,
  );
  const { firebaseConfig, autosaveEnabled, serverlessUrl } = useSettings(); // Get autosave setting and serverlessUrl
  const { width: windowWidth } = useWindowDimensions(); // Get window dimensions for responsive layout
  const isLandscape = windowWidth > 768; // Consider landscape if width > 768px
  const themedStyles = useMemo(() => styles(colours), [colours]);

  const { showTooltip: showHarvestTooltip, markSeen: markHarvestSeen } =
    useOnboarding("harvest");

  const cropCtx = useCrop();

  // GardenContext drives garden data, sync status, and the crop index.
  // CropContext drives the loaded crop and its books.
  const {
    upsertCropEntry,
    activeGardenId,
    activeGarden,
    gardens,
    updateGarden,
  } = useGarden();

  const { user } = useUser();

  // ── Share / Notify modal state ────────────────────────────────────────────
  const [notifyModalVisible, setNotifyModalVisible] = useState(false);
  const [isSendingNotify, setIsSendingNotify] = useState(false);
  const [notifyRecipients, setNotifyRecipients] = useState<
    NotifyRecipientUser[]
  >([]);
  const [isLoadingNotifyRecipients, setIsLoadingNotifyRecipients] =
    useState(false);
  const [notifyRecipientsError, setNotifyRecipientsError] = useState<
    string | null
  >(null);

  const cropShareUrl =
    activeGardenId && cropId
      ? `https://collectionparadise.app/share/${encodeURIComponent(activeGardenId)}/${encodeURIComponent(cropId)}`
      : "https://collectionparadise.app";

  const loadNotifyRecipients = async () => {
    if (!serverlessUrl) {
      setNotifyRecipients([]);
      setNotifyRecipientsError("No server URL configured.");
      return;
    }
    setIsLoadingNotifyRecipients(true);
    setNotifyRecipientsError(null);
    try {
      const users = await fetchUsers(serverlessUrl);
      const currentUserId = user?.userId;
      const currentUserEmail = user?.username?.toLowerCase();
      const filtered = users.filter((entry) => {
        if (currentUserId && entry.userId === currentUserId) return false;
        if (currentUserEmail && entry.email.toLowerCase() === currentUserEmail)
          return false;
        return true;
      });
      setNotifyRecipients(filtered);
    } catch (error) {
      console.error("[HarvestScreen] Failed to load notify recipients:", error);
      setNotifyRecipients([]);
      setNotifyRecipientsError(
        error instanceof Error
          ? error.message
          : "Failed to load users. Please try again.",
      );
    } finally {
      setIsLoadingNotifyRecipients(false);
    }
  };

  const handleSendNotify = async (payload: {
    email: string;
    subject: string;
    body: string;
  }) => {
    const emailAddress = payload.email.trim();
    const subject = payload.subject.trim();
    const body = payload.body.trim();

    if (!emailAddress || !emailAddress.includes("@") || !subject || !body)
      return;

    const gardenName = activeGarden?.name ?? activeGardenId ?? "Garden";
    const cropName = cropCtx.crop?.name ?? "";
    setIsSendingNotify(true);
    try {
      const sendNotifyPromise = httpsCallable(
        functions,
        "sendCropNotifyEmail",
      )({
        email: emailAddress,
        cropName,
        gardenName,
        subject,
        body,
      });
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error("Firebase function timed out")),
          60000,
        ),
      );
      await Promise.race([sendNotifyPromise, timeoutPromise]);
      Alert.alert(
        "Notification Sent",
        `A crop notification has been sent to ${emailAddress}.`,
      );
      setNotifyModalVisible(false);
    } catch (error) {
      console.error("[HarvestScreen] Failed to send crop notification:", error);
      const errorMsg =
        error instanceof Error ? error.message : "Unknown error occurred";
      Alert.alert("Notify Failed", `Failed to send notification: ${errorMsg}`);
    } finally {
      setIsSendingNotify(false);
    }
  };

  const handleNotifyOnly = async (email: string) => {
    const notifyTarget = email.trim();
    const gardenId = activeGardenId ?? "Demo";
    if (!cropId) return;
    setIsSendingNotify(true);
    try {
      const loaded = await SavedCropsStorage.loadCropById(cropId, gardenId);
      if (!loaded)
        throw new Error(`Crop ${cropId} not found for notify target update.`);
      const now = new Date().toISOString();
      const updatedCrop = {
        ...loaded,
        notifiedTarget: notifyTarget,
        isDirty: true,
        lastEdited: now,
      };
      await SavedCropsStorage.saveCrop(updatedCrop, gardenId, true);
      cropCtx.updateCropMeta({ notifiedTarget: notifyTarget });
      setNotifyModalVisible(false);
    } catch (error) {
      console.error("[HarvestScreen] Failed to save notify target:", error);
      const errorMsg =
        error instanceof Error ? error.message : "Unknown error occurred";
      Alert.alert("Mark Failed", `Failed to save recipient: ${errorMsg}`);
    } finally {
      setIsSendingNotify(false);
    }
  };
  // ─────────────────────────────────────────────────────────────────────────

  // If Harvest is opened without an explicit cropId, ensure stale in-memory crop
  // state from a previous garden/session is cleared.
  useEffect(() => {
    if (cropId || !cropCtx.crop) {
      return;
    }

    cropCtx.unloadCrop().catch((error) => {
      console.warn(
        "[HarvestScreen] Failed to unload stale crop without route cropId:",
        error,
      );
    });
  }, [cropId, cropCtx.crop, cropCtx.unloadCrop]);

  // Load crop into CropContext when screen mounts (or when crop id / garden changes).
  // On unmount, flush any pending save and clear context state.
  useEffect(() => {
    let isMounted = true;

    const load = async () => {
      if (!cropId) return;

      const targetGardenId = activeGardenId ?? null;
      if (!targetGardenId) return;

      try {
        // loadCrop reads the crop once (or skips the read when it is already
        // loaded) and reports whether it exists; previously the whole crop was
        // read here just to check it existed, then read again by loadCrop.
        const found = await cropCtx.loadCrop(cropId, targetGardenId);
        if (!found) {
          await cropCtx.unloadCrop();
          return;
        }
      } catch (error: any) {
        if (!isMounted) return;
        console.warn("[HarvestScreen] Failed to load crop:", error?.message);
      }
    };

    load();

    return () => {
      isMounted = false;
      cropCtx.unloadCrop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cropId, activeGardenId]);

  // CropContext is the authoritative source once loaded.
  // Expose a merged crop object that always has the live books list from context.
  const crop = useMemo<Crop | undefined>(() => {
    if (!cropCtx.crop) return undefined;
    return { ...cropCtx.crop, books: cropCtx.localBooks } as Crop;
  }, [cropCtx.crop, cropCtx.localBooks]);

  // ALL HOOKS MUST BE CALLED BEFORE ANY CONDITIONAL LOGIC
  // Custom hooks for state management and data processing

  const state = useHarvestState(crop, clearFilters);
  const data = useHarvestData(cropCtx.localBooks, state, crop);

  // Refs for scrolling the list/gallery, charts, and scorecard views back to the top.
  const flatListRef = useRef<FlatList<Book>>(null);
  const chartsScrollViewRef = useRef<ScrollView>(null);
  const scorecardScrollViewRef = useRef<ScrollView>(null);
  // Ref for the web gallery list (BookGalleryWebGrid) — flatListRef is null in that branch.
  const webGalleryScrollViewRef = useRef<any>(null);

  // Show the "scroll to top" button once the user passes 300px.
  const [showScrollToTop, setShowScrollToTop] = useState(false);
  // Space the floating selection bar takes from the bottom (0 when hidden).
  const [selectionBarHeight, setSelectionBarHeight] = useState(0);
  // Anchor book for shift-click range selection on web.
  const lastToggledIdRef = useRef<string | null>(null);

  // Create crop modal state
  const [createCropModalVisible, setCreateCropModalVisible] = useState(false);

  // TEST ONLY: Bulk write to database state
  const [isBulkWriting, setIsBulkWriting] = useState(false);
  const [bulkWriteProgress, setBulkWriteProgress] = useState<{
    current: number;
    total: number;
    phase?: "upload" | "download" | "merge" | "complete";
    downloadedBooks?: number;
    mergedBooks?: number;
    conflictsResolved?: number;
    dirtyBooksCount?: number; // Number of dirty books to upload
    totalBooksCount?: number; // Total books in crop
  }>({
    current: 0,
    total: 0,
  });
  const [syncResultModalVisible, setSyncResultModalVisible] = useState(false);
  const [syncResultTitle, setSyncResultTitle] = useState("Sync Complete");
  const [syncResultMessage, setSyncResultMessage] = useState("");
  const [syncResultDetails, setSyncResultDetails] =
    useState<SyncResultDetails | null>(null);

  const handleOpenHarvestHelp = useCallback(() => {
    const url =
      guideDocUrl("harvesting/harvest-screen");

    if (Platform.OS === "web") {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }

    void Linking.openURL(url).catch((error) => {
      console.warn("[HarvestScreen] Failed to open Harvest help:", error);
    });
  }, []);

  const syncOverlayMessage = useMemo(() => {
    switch (bulkWriteProgress.phase) {
      case "download":
        return "Downloading updates...";
      case "merge":
        return "Merging changes...";
      case "upload":
        return "Uploading changes...";
      case "complete":
        return "Finishing sync...";
      default:
        return "Syncing...";
    }
  }, [bulkWriteProgress.phase]);

  // NEW: Chart control state - managed at HarvestScreen level
  const [activeSectionIndex, setActiveSectionIndex] = useState(0);
  const [chartType, setChartType] = useState<ChartType>("pie");
  const [displayMode, setDisplayMode] = useState<
    | "items"
    | "checkouts"
    | "price"
    | "onLoanPercent"
    | "pricePerCheckout"
    | "relativeUse"
  >("items");
  const [valueType, setValueType] = useState<"total" | "average">("total");
  const [scatterXAxisMode, setScatterXAxisMode] = useState<
    "checkouts" | "items" | "price" | "onLoanPercent" | "pricePerCheckout"
  >("checkouts");
  const [scatterYAxisMode, setScatterYAxisMode] = useState<
    "checkouts" | "items" | "price" | "onLoanPercent" | "pricePerCheckout"
  >("items");
  const [scatterXValueType, setScatterXValueType] = useState<
    "total" | "average"
  >("total");
  const [scatterYValueType, setScatterYValueType] = useState<
    "total" | "average"
  >("total");
  const [scatterSizeMode, setScatterSizeMode] = useState<
    "onLoanPercent" | "items" | "checkouts" | "price" | "pricePerCheckout"
  >("onLoanPercent");
  const [scatterSizeValueType, setScatterSizeValueType] = useState<
    "total" | "average"
  >("total");
  const [showAvailableItemsChart, setShowAvailableItemsChart] = useState(true);
  const [showOnLoanItemsChart, setShowOnLoanItemsChart] = useState(true);
  const [showMissingItemsChart, setShowMissingItemsChart] = useState(true);
  const [showNotAvailableItemsChart, setShowNotAvailableItemsChart] =
    useState(true);

  // REMOVED: Old manual header collapse state - now handled by scroll

  // Custom hooks for actions
  const actions = useHarvestActions(
    state,
    data.filteredBooks,
    crop,
    navigation,
  );

  const editorBook = useMemo(() => {
    if (!bookEditorSelection) return null;
    if (!bookEditorSelection._uniqueId) return bookEditorSelection;
    return (
      cropCtx.localBooks.find(
        (book) => book._uniqueId === bookEditorSelection._uniqueId,
      ) ?? bookEditorSelection
    );
  }, [bookEditorSelection, cropCtx.localBooks]);
  const editorBookIndex = useMemo(() => {
    if (!editorBook) return -1;
    if (editorBook._uniqueId) {
      return cropCtx.localBooks.findIndex(
        (book) => book._uniqueId === editorBook._uniqueId,
      );
    }
    return cropCtx.localBooks.indexOf(editorBook);
  }, [cropCtx.localBooks, editorBook]);
  const handleOpenBookEditor = useCallback((book: Book) => {
    setBookEditorSelection(book);
  }, []);
  const handleCloseBookEditor = useCallback(() => {
    setBookEditorSelection(null);
  }, []);
  const handleBookEditorSave = useCallback(
    async (updatedBook: Book) => {
      actions.handleBookUpdate(
        {
          ...updatedBook,
          _uniqueId: editorBook?._uniqueId ?? updatedBook._uniqueId,
        },
        editorBookIndex,
      );
    },
    [actions.handleBookUpdate, editorBook?._uniqueId, editorBookIndex],
  );
  const handleBookEditorDelete = useCallback(
    async (_bookIndex: number) => {
      if (editorBookIndex < 0) {
        console.error(
          "[HarvestScreen] Cannot delete the open book because it is no longer in the crop.",
        );
        return;
      }
      actions.handleBookDeleteFromEditor(editorBookIndex);
      setBookEditorSelection(null);
    },
    [actions.handleBookDeleteFromEditor, editorBookIndex],
  );

  useEffect(() => {
    setBookEditorSelection(null);
  }, [cropId]);

  // Enable LayoutAnimation on Android
  useEffect(() => {
    if (
      Platform.OS === "android" &&
      UIManager.setLayoutAnimationEnabledExperimental
    ) {
      UIManager.setLayoutAnimationEnabledExperimental(true);
    }
  }, []);

  // Drives the scroll-to-top button visibility.
  const onScrollListener = useCallback((event: any) => {
    setShowScrollToTop(event.nativeEvent.contentOffset.y > 300);
  }, []);

  // Scroll the active scroller back to the top — only one of these is mounted at a time.
  const handleScrollToTop = useCallback(() => {
    flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
    chartsScrollViewRef.current?.scrollTo({ y: 0, animated: true });
    scorecardScrollViewRef.current?.scrollTo({ y: 0, animated: true });
    webGalleryScrollViewRef.current?.scrollToOffset?.({
      offset: 0,
      animated: true,
    });
  }, []);

  // Master gate for all gallery badges; per-badge visibility lives in HarvestSettingsModal.
  const handleToggleBadges = useCallback(() => {
    state.setShowBadges(!state.showBadges);
  }, [state.showBadges, state.setShowBadges]);

  // Handle returned books from barcode scanner
  useEffect(() => {
    if (returnedBooks && returnedBooks.length > 0 && returnTimestamp) {
      // Add the returned books to the current crop
      const booksToAdd = returnedBooks.map((book) => ({
        ...book,
        _uniqueId: `${Date.now()}-${Math.random()}`,
        includeProcessing: false,
      }));

      // Add the returned books to the crop
      cropCtx.addBooks(booksToAdd);

      // Clear the navigation params to prevent re-processing
      navigation.setParams({
        returnedBooks: undefined,
        returnTimestamp: undefined,
      } as any);
    }
  }, [returnedBooks, returnTimestamp, cropCtx.addBooks, navigation]);

  // Handler for crop name changes — dispatch directly to CropContext (autosave handles persistence)
  const handleCropNameChange = useCallback(
    (newName: string) => {
      cropCtx.updateCropMeta({ name: newName });
    },
    [cropCtx.updateCropMeta],
  );

  // Handler for crop type changes
  const handleCropTypeChange = useCallback(
    (newType: string) => {
      cropCtx.updateCropMeta({ type: newType });
    },
    [cropCtx.updateCropMeta],
  );

  // Handler for crop notes changes
  const handleCropNotesChange = useCallback(
    (newNotes: string) => {
      cropCtx.updateCropMeta({ notes: newNotes });
    },
    [cropCtx.updateCropMeta],
  );

  // Re-run the crop's cultivation criteria and update its books in place.
  const {
    refresh: refreshCropFromCriteria,
    isRefreshing: isCropRefreshing,
    refreshNotice,
  } = useCropRefresh();
  const handleRefreshCrop = useCallback(() => {
    if (!cropId) return;
    void refreshCropFromCriteria(cropId, cropCtx.crop?.name);
  }, [cropId, cropCtx.crop?.name, refreshCropFromCriteria]);

  // Close Harvest explicitly: clear active crop memory and leave the screen.
  const navigateToGardenTab = useCallback(() => {
    const parentNav = navigation.getParent?.();
    const parentRouteNames =
      (parentNav?.getState?.().routeNames as string[] | undefined) ?? [];

    if (
      Array.isArray(parentRouteNames) &&
      parentRouteNames.includes("Garden")
    ) {
      parentNav?.navigate("Garden" as never);
      return;
    }

    const currentRouteNames =
      (navigation.getState?.().routeNames as string[] | undefined) ?? [];
    if (
      Array.isArray(currentRouteNames) &&
      currentRouteNames.includes("Garden")
    ) {
      (navigation as any).navigate("Garden");
      return;
    }

    navigation.navigate("MainTabs", { screen: "Garden" });
  }, [navigation]);

  const handleCloseHarvest = useCallback(async () => {
    try {
      navigation.setParams({
        cropId: undefined,
        returnedBooks: undefined,
        returnTimestamp: undefined,
        clearFilters: undefined,
      } as any);
    } catch {
      // Some route variants may not accept all params; continue with unload.
    }

    if (route.name === "HarvestDev" && navigation.canGoBack()) {
      try {
        await cropCtx.unloadCrop();
      } catch (error) {
        console.warn(
          "[HarvestScreen] Failed to unload crop during close:",
          error,
        );
      }
      navigation.goBack();
      return;
    }

    // Move away from Harvest first so the user doesn't remain on an empty screen.
    navigateToGardenTab();

    // Then clear active crop memory, which also hides Harvest tab via App.tsx logic.
    try {
      await cropCtx.unloadCrop();
    } catch (error) {
      console.warn(
        "[HarvestScreen] Failed to unload crop during close:",
        error,
      );
    }
  }, [cropCtx, navigation, navigateToGardenTab, route.name]);

  // Update tab header title dynamically to show the loaded crop name as subtitle
  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: () => (
        <View style={{ alignItems: "flex-start" }}>
          <Text
            style={{
              fontSize: 17,
              fontWeight: "600",
              color: colours.text,
              lineHeight: 20,
            }}
          >
            Harvest
          </Text>
          <Text
            style={{
              fontSize: 11,
              fontWeight: "400",
              color: colours.idleText,
              lineHeight: 14,
            }}
            numberOfLines={1}
          >
            {cropCtx.crop?.name ?? "No crop loaded"}
          </Text>
        </View>
      ),
      headerRight: () => (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            marginRight: 12,
          }}
        >
          <IconButton
            accessibilityLabel="Open Harvest help"
            icon="help-circle-outline"
            size="sm"
            variant="ghost"
            onPress={handleOpenHarvestHelp}
          />
          <IconButton
            accessibilityLabel="Open Harvest settings"
            icon="settings-outline"
            size="sm"
            variant="ghost"
            onPress={() => setSettingsModalVisible(true)}
          />
          <IconButton
            accessibilityLabel="Close Harvest"
            icon="close"
            size="sm"
            variant="ghost"
            onPress={() => {
              void handleCloseHarvest();
            }}
            style={{ marginLeft: 4 }}
          />
        </View>
      ),
    });
  }, [
    cropCtx.crop?.name,
    colours.text,
    colours.idleText,
    navigation,
    handleCloseHarvest,
    handleOpenHarvestHelp,
  ]);

  // Immediate-save handler called when the user presses Done in CropEditModal.
  // Dispatches metadata changes into CropContext (no legacy dual-write).
  const handleCropMetaSave = useCallback(
    (
      newName: string,
      newType: string,
      newImage: string | null,
      newNotes: string,
    ) => {
      if (!crop) return;
      // Dispatch metadata into CropContext — autosave will persist to SQLite
      cropCtx.updateCropMeta({
        name: newName,
        type: newType,
        notes: newNotes,
      } as any);
      if (newImage !== (crop.localImageUri ?? null)) {
        cropCtx.updateCropImage(newImage);
      }
      // Keep GardenContext index in sync immediately
      upsertCropEntry({
        id: crop.id,
        name: newName,
        notes: newNotes,
        type: newType,
        bookCount: cropCtx.localBooks.filter((b) => !b.deleted).length,
        dateCreated: crop.dateCreated,
        lastEdited: new Date().toISOString(),
        lastSyncedAt: crop.lastSyncedAt,
        isDeleted: crop.isDeleted,
        isLocalOnly: crop.isLocalOnly,
        isDirty: true,
        localImageUri: newImage ?? undefined,
        remoteImageUrl: crop.remoteImageUrl,
        imageNeedsUpload: newImage != null && newImage !== crop.remoteImageUrl,
        searchParams: crop.searchParams,
      });
    },
    [crop, cropCtx, upsertCropEntry],
  );

  // Handler for crop image changes
  const handleCropImageChange = useCallback(
    async (newImageUri: string | null) => {
      if (!crop?.id) return;

      try {
        console.log(
          `[HarvestScreen] Starting image update for crop ${crop.id}`,
          {
            newImageUri: newImageUri?.substring(0, 60),
            currentImageNeedsUpload: crop.imageNeedsUpload,
          },
        );

        // Update crop image in CropContext (synchronous reducer dispatch).
        // The crop useMemo re-derives from cropCtx.crop on the next render so
        // no manual getCropById or navigation.setParams call is needed here.
        cropCtx.updateCropImage(newImageUri);

        // Keep GardenContext crop index in sync so GardenScreen shows the new image immediately.
        upsertCropEntry({
          id: crop.id,
          name: crop.name,
          notes: crop.notes,
          type: crop.type,
          bookCount: cropCtx.localBooks.filter((b) => !b.deleted).length,
          dateCreated: crop.dateCreated,
          lastEdited: new Date().toISOString(),
          lastSyncedAt: crop.lastSyncedAt,
          isDeleted: crop.isDeleted,
          isLocalOnly: crop.isLocalOnly,
          isDirty: true,
          localImageUri: newImageUri ?? undefined,
          remoteImageUrl: crop.remoteImageUrl,
          imageNeedsUpload: true,
          searchParams: crop.searchParams,
        });

        console.log(
          `[HarvestScreen] Image updated immediately: ${newImageUri?.substring(0, 60) || "null"}`,
        );
      } catch (error) {
        console.error("[HarvestScreen] Failed to update crop image:", error);
        Alert.alert(
          "Image Update Failed",
          "Failed to update the crop image. Please try again.",
        );
      }
    },
    [crop?.id, cropCtx, upsertCropEntry],
  );

  // Handler for opening create crop modal
  const handleCreateCrop = useCallback(() => {
    setCreateCropModalVisible(true);
  }, []);

  // TEST ONLY: Handler for bulk writing all books to database using sync operation
  // Cross-platform alert helper
  const showAlert = (title: string, message: string) => {
    if (Platform.OS === "web") {
      window.alert(`${title}\n\n${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  const getLocalSyncCounts = (
    beforeBooks: Book[],
    afterBooks: Book[],
  ): { added: number; updated: number; deleted: number } => {
    const isBarcoded = (book: Book) => {
      const barcode = book.humeLibraryData?.item_barcode || "";
      return barcode.trim().length > 0;
    };

    const beforeMap = new Map<string, Book>();
    const afterMap = new Map<string, Book>();

    beforeBooks.forEach((book) => {
      const barcode = book.humeLibraryData?.item_barcode || "";
      if (barcode.trim().length > 0) {
        beforeMap.set(barcode, book);
      }
    });

    afterBooks.forEach((book) => {
      const barcode = book.humeLibraryData?.item_barcode || "";
      if (barcode.trim().length > 0) {
        afterMap.set(barcode, book);
      }
    });

    let added = 0;
    let updated = 0;
    let deleted = 0;

    afterMap.forEach((afterBook, barcode) => {
      const beforeBook = beforeMap.get(barcode);
      if (!beforeBook) {
        // New book added (not deleted, as we filter those out)
        if (!afterBook.deleted) {
          added += 1;
        }
        return;
      }

      // Check if book was soft-deleted (marked as deleted when it wasn't before)
      if (afterBook.deleted && !beforeBook.deleted) {
        deleted += 1;
        return;
      }

      // Check if book was updated (lastEdited timestamp changed, and not deleted)
      if (!afterBook.deleted) {
        const beforeEdited = beforeBook.lastEdited || "";
        const afterEdited = afterBook.lastEdited || "";
        if (beforeEdited !== afterEdited) {
          updated += 1;
        }
      }
    });

    // Check for hard-deleted books (removed from array entirely, backwards compatibility)
    beforeMap.forEach((beforeBook, barcode) => {
      if (!afterMap.has(barcode) && !beforeBook.deleted) {
        deleted += 1;
      }
    });

    const beforeUnbarcoded = beforeBooks.filter(
      (book) => !isBarcoded(book) && !book.deleted,
    );
    const afterUnbarcoded = afterBooks.filter(
      (book) => !isBarcoded(book) && !book.deleted,
    );
    const afterUnbarcodedDeleted = afterBooks.filter(
      (book) => !isBarcoded(book) && book.deleted,
    );
    const beforeUnbarcodedDeleted = beforeBooks.filter(
      (book) => !isBarcoded(book) && book.deleted,
    );

    if (afterUnbarcoded.length > beforeUnbarcoded.length) {
      added += afterUnbarcoded.length - beforeUnbarcoded.length;
    } else if (beforeUnbarcoded.length > afterUnbarcoded.length) {
      // Don't count this as deleted if they were soft-deleted instead
      const hardDeleted = beforeUnbarcoded.length - afterUnbarcoded.length;
      const softDeleted =
        afterUnbarcodedDeleted.length - beforeUnbarcodedDeleted.length;
      if (hardDeleted > softDeleted) {
        deleted += hardDeleted - softDeleted;
      }
    }

    // Count newly soft-deleted unbarcoded books
    if (afterUnbarcodedDeleted.length > beforeUnbarcodedDeleted.length) {
      deleted += afterUnbarcodedDeleted.length - beforeUnbarcodedDeleted.length;
    }

    return { added, updated, deleted };
  };

  const performSyncOperation = async () => {
    if (!crop) {
      setIsBulkWriting(false);
      return;
    }

    setIsBulkWriting(true);

    // Count books that need uploading for progress messages.
    // isDirty is set on any user-initiated change and cleared only after a
    // successful server sync, so this is a reliable count of pending uploads.
    const dirtyBooksCount = cropCtx.localBooks.filter(
      (b) => b.isDirty === true,
    ).length;
    const totalBooksCount = cropCtx.localBooks.filter((b) => !b.deleted).length;

    setBulkWriteProgress({
      current: 0,
      total: 3, // Three phases: download, merge, upload
      phase: "download",
      dirtyBooksCount, // Pass dirty count for progress display
      totalBooksCount,
    });

    let successCount = 0;
    let failCount = 0;
    let cropOperation: "insert" | "update" | undefined = undefined;
    let booksInserted = 0;
    let booksUpdated = 0;
    let booksDeleted = 0;
    let booksSkipped = 0; // Track books skipped due to strategic merge (remote newer)
    let duplicatesRemoved = 0; // Track duplicate barcodes removed
    const errors: string[] = [];

    // Download and merge phase variables (outer scope for access in result message)
    let downloadedCount = 0;
    let mergeStats: BookMergeStats | null = null;
    let downloadError: string | null = null;
    const localBooksSnapshot = cropCtx.localBooks;
    let mergedBooks: Book[] = cropCtx.localBooks; // Start with current local books
    let localCounts = { added: 0, updated: 0, deleted: 0 };
    const localCropSnapshot = crop;
    let remoteCropRecord: any | null = null;
    let metadataSource: "local" | "remote" = "local";
    let resolvedName = crop.name;
    let resolvedType = crop.type;
    let resolvedRemoteImageUrl = crop.remoteImageUrl || undefined;
    let localImageUriForPersist: string | null | undefined = undefined;
    // Statistics for bidirectional sync reporting
    let downloadStats = {
      metadata: { name: false, type: false, image: false },
      books: { added: 0, updated: 0, deleted: 0 },
      totalChanges: 0,
    };
    let uploadStats = {
      metadata: { name: false, type: false, image: false },
      books: { added: 0, updated: 0, deleted: 0, skipped: 0 },
      totalChanges: 0,
    };

    try {
      // PHASE 1: DOWNLOAD - Fetch books from database first
      console.log(
        "[HarvestScreen] PHASE 1: Download - Fetching books from database...",
      );

      try {
        // Single combined GET: crop metadata + books in one round-trip.
        // fetchCropSyncData returns null when the crop doesn't exist on the
        // server yet (HTTP 404), so we treat that as an empty baseline.
        const sinceTimestamp = crop.lastSyncedAt;
        const isDeltaSync = !!sinceTimestamp;

        console.log(
          `[HarvestScreen] Fetching crop+books from database (${isDeltaSync ? `delta sync since ${sinceTimestamp}` : "full sync"})`,
        );

        let cropSyncData: CropSyncGetResponse | null = null;
        try {
          cropSyncData = await fetchCropSyncData(
            serverlessUrl,
            crop.id,
            true, // includeDeleted: true for sync operations (tombstone handling)
            sinceTimestamp,
          );
        } catch (metadataError) {
          console.warn(
            "[HarvestScreen] Failed to fetch remote crop sync data (continuing with local):",
            metadataError,
          );
        }

        remoteCropRecord = cropSyncData?.crop ?? null;
        const remoteItems = cropSyncData?.books ?? [];
        downloadedCount = remoteItems.length;

        if (remoteCropRecord) {
          const metadataComparison = compareCropDates(crop, remoteCropRecord);
          if (metadataComparison === "remote-newer") {
            metadataSource = "remote";
            resolvedName = remoteCropRecord.name || crop.name;
            resolvedType = remoteCropRecord.type || crop.type;
            resolvedRemoteImageUrl =
              remoteCropRecord.image_url || crop.remoteImageUrl || undefined;
            localImageUriForPersist = null;
          }
        }

        console.log(
          `[HarvestScreen] Downloaded ${downloadedCount} books from database${isDeltaSync ? " (delta)" : " (full)"}`,
        );

        // DEFENSIVE: Log first few items to debug web duplication issue
        if (remoteItems.length > 0) {
          console.log(
            "[HarvestScreen] First 3 database items (sample):",
            remoteItems.slice(0, 3).map((item) => ({
              barcode: item.item_barcode,
              title: item.title,
              author: item.author,
            })),
          );
        }

        // Convert database items to Book type
        // CRITICAL: Create new object for each book to avoid reference issues on web
        // Use explicit index-based iteration to prevent closure issues on web
        const remoteBooks: Book[] = [];

        // Build barcode → remoteBook lookup for use in Phase 3 upload decision.
        // We build it here (inside Phase 1) so it's available after the inner try/catch
        // via the outer-scope remoteBooksIndexedByBarcode variable.
        for (let i = 0; i < remoteItems.length; i++) {
          const item = remoteItems[i];

          // Create a completely new Book object for this item
          // NOTE: Include deleted books for merge - UI filtering happens in useHarvestData
          const newBook: Book = {
            Author: item.author || "",
            Title: item.title || "",
            CoverURL: item.cover_url || "",
            notes: item.notes || "",
            ...(item.isbn
              ? {
                  openLibraryData: {
                    Item_isbn: item.isbn,
                  },
                }
              : {}),
            status: item.user_status || item.status || "",
            lastEdited: item.last_edited || undefined,
            deleted: item.deleted ?? undefined, // Use nullish coalescing to preserve false
            includeProcessing:
              item.user_selected !== undefined && item.user_selected !== null
                ? item.user_selected
                : undefined,
            humeLibraryData: {
              item_library_code: item.item_library_code,
              item_barcode: item.item_barcode,
              item_call_number: item.item_call_number,
              item_collection: item.item_collection,
              item_type: item.item_type,
              item_status: item.item_status,
              catalog_author: item.catalog_author,
              catalog_title: item.catalog_title,
              item_category1: item.item_category1,
              item_category2: item.item_category2,
              item_category3: item.item_category3,
              item_category4: item.item_category4,
              item_category5: item.item_category5,
              item_created_date: item.item_created_date,
              item_last_activity_date: item.item_last_activity_date,
              item_legacy_total_charges: item.item_legacy_total_charges,
              item_price: item.item_price,
              time_frame: item.time_frame,
              average_annual_turnover: item.average_annual_turnover,
            },
            isSynced: true,
          };

          remoteBooks.push(newBook);
        }

        const deletedCount = remoteBooks.filter((b) => b.deleted).length;
        const nonDeletedCount = remoteBooks.length - deletedCount;
        console.log(
          `[HarvestScreen] Converted ${remoteBooks.length} books from database (${nonDeletedCount} active, ${deletedCount} deleted)`,
        );

        // DEFENSIVE: Log first few converted books to debug web duplication
        if (remoteBooks.length > 0) {
          console.log(
            "[HarvestScreen] First 3 converted books (sample):",
            remoteBooks.slice(0, 3).map((book) => ({
              barcode: book.humeLibraryData?.item_barcode,
              title: book.Title,
              author: book.Author,
              deleted: book.deleted,
            })),
          );
        }

        // PHASE 2: MERGE - Merge local and remote books
        console.log(
          "[HarvestScreen] PHASE 2: Merge - Merging local and remote books...",
        );
        setBulkWriteProgress({
          current: 1,
          total: 3,
          phase: "merge",
          downloadedBooks: downloadedCount,
        });

        const mergeResult = mergeBooksByLastEdited(
          cropCtx.localBooks,
          remoteBooks,
        );
        mergeStats = mergeResult.stats;
        mergedBooks = mergeResult.merged; // Store merged result for upload

        console.log("[HarvestScreen] Merge complete:", {
          totalMerged: mergeStats.total,
          localWins: mergeStats.localWins,
          remoteWins: mergeStats.remoteWins,
          localOnly: mergeStats.localOnly,
          remoteOnly: mergeStats.remoteOnly,
          unbarcoded: mergeStats.unbarcoded,
        });

        // DEFENSIVE: Log first few merged books to debug web duplication
        if (mergedBooks.length > 0) {
          console.log(
            "[HarvestScreen] First 3 merged books (sample):",
            mergedBooks.slice(0, 3).map((book) => ({
              barcode: book.humeLibraryData?.item_barcode,
              title: book.Title,
              author: book.Author,
            })),
          );
        }

        // Update local state immediately with merged books
        // Ensure every book has a stable unique ID for rendering and actions
        const mergedBooksWithIds = mergedBooks.map((book, index) => {
          const barcode = book.humeLibraryData?.item_barcode;
          const fallbackId = barcode
            ? `barcode-${barcode}`
            : `sync-${Date.now()}-${index}-${Math.random()}`;

          return {
            ...book,
            _uniqueId: book._uniqueId || fallbackId,
            _originalIndex:
              book._originalIndex !== undefined ? book._originalIndex : index,
          };
        });

        mergedBooks = mergedBooksWithIds;
        localCounts = getLocalSyncCounts(
          localBooksSnapshot,
          mergedBooksWithIds,
        );
        cropCtx.setBooks(mergedBooksWithIds);

        // Log initial dirty state after loading books (helpful for verifying fix)
        const initialDirtyAfterLoad = mergedBooksWithIds.filter(
          (b) => b.isDirty === true,
        ).length;
        console.log(
          `[HarvestScreen] Books loaded: ${mergedBooksWithIds.length} total, ${initialDirtyAfterLoad} marked as dirty initially`,
        );

        // Track download statistics for reporting
        const downloadMetadataChanges = {
          name:
            metadataSource === "remote" &&
            resolvedName !== localCropSnapshot.name,
          type:
            metadataSource === "remote" &&
            resolvedType !== localCropSnapshot.type,
          image:
            metadataSource === "remote" &&
            ((resolvedRemoteImageUrl || "") !==
              (localCropSnapshot.remoteImageUrl || "") ||
              (localImageUriForPersist === null &&
                !!localCropSnapshot.localImageUri)),
        };

        // Calculate books downloaded: remoteWins (updated from server) + remoteOnly (new from server)
        const downloadBooksAdded = mergeStats?.remoteOnly || 0;
        // Count deleted books that came from remote (marked deleted with newer timestamp)
        const downloadBooksDeleted = mergedBooksWithIds.filter((book) => {
          if (!book.deleted) return false;
          const localBook = localBooksSnapshot.find(
            (b) =>
              b.humeLibraryData?.item_barcode ===
              book.humeLibraryData?.item_barcode,
          );
          // If not in local or local wasn't deleted but merged is, count as downloaded deletion
          return !localBook || !localBook.deleted;
        }).length;
        // Subtract deletions from updates count to avoid double-counting (same as upload direction)
        const downloadBooksUpdated = Math.max(
          0,
          (mergeStats?.remoteWins || 0) - downloadBooksDeleted,
        );

        downloadStats = {
          metadata: downloadMetadataChanges,
          books: {
            added: downloadBooksAdded,
            updated: downloadBooksUpdated,
            deleted: downloadBooksDeleted,
          },
          totalChanges:
            downloadBooksAdded +
            downloadBooksUpdated +
            downloadBooksDeleted +
            (downloadMetadataChanges.name ? 1 : 0) +
            (downloadMetadataChanges.type ? 1 : 0) +
            (downloadMetadataChanges.image ? 1 : 0),
        };

        console.log("[HarvestScreen] Download statistics:", downloadStats);
      } catch (downloadErr: any) {
        downloadError = downloadErr.message || "Unknown download error";
        console.error(
          "[HarvestScreen] Download/merge phase failed:",
          downloadErr,
        );
        // Continue with upload using current local books
        console.warn(
          "[HarvestScreen] Continuing with upload using local books only",
        );
      }

      // PHASE 3: UPLOAD - Upload merged books to database
      console.log(
        "[HarvestScreen] PHASE 3: Upload - Uploading merged books to database...",
      );

      // Calculate the upload count for the progress overlay.
      const dirtyBooksForProgress = mergedBooks.filter(
        (b) => b.isDirty === true,
      ).length;

      setBulkWriteProgress({
        current: 2,
        total: 3,
        phase: "upload",
        downloadedBooks: downloadedCount,
        mergedBooks: mergedBooks.length,
        dirtyBooksCount: dirtyBooksForProgress, // Show how many changes being uploaded
      });

      // Handle image: upload to Firebase if needed, then use remote URL for database
      let imageUrlForDb: string | undefined = resolvedRemoteImageUrl;

      // If there's a local image that needs upload, upload it first
      if (
        metadataSource === "local" &&
        crop.imageNeedsUpload &&
        crop.localImageUri
      ) {
        console.log(
          "[HarvestScreen] Local image needs upload. Uploading to Firebase first...",
        );
        try {
          const uploadResult = await cropCtx.uploadImage();
          if (uploadResult.success && uploadResult.remoteImageUrl) {
            // Use the returned remote URL directly (don't rely on async state update)
            imageUrlForDb = uploadResult.remoteImageUrl;
            resolvedRemoteImageUrl = uploadResult.remoteImageUrl;
            console.log(
              "[HarvestScreen] Successfully uploaded image, URL:",
              imageUrlForDb,
            );

            // CRITICAL: Update navigation params with the updated crop
            // This ensures the badge clears and the component reflects the new state
            // Note: We construct the updated crop manually since state update is async
            navigation.setParams({
              crop: {
                ...crop,
                remoteImageUrl: uploadResult.remoteImageUrl,
                imageNeedsUpload: false,
              },
            } as any);
            console.log(
              "[HarvestScreen] Updated navigation params with new crop state (imageNeedsUpload: false)",
            );
          } else {
            console.warn(
              "[HarvestScreen] Image upload failed, proceeding without image",
            );
          }
        } catch (uploadError) {
          console.error("[HarvestScreen] Error uploading image:", uploadError);
          // Continue without image
        }
      } else if (imageUrlForDb) {
        console.log(
          "[HarvestScreen] Using existing remote Firebase URL:",
          imageUrlForDb,
        );
      } else {
        console.log(
          "[HarvestScreen] No image to sync (no local or remote image)",
        );
      }

      try {
        // Ensure garden exists in database before syncing crop
        const gardenId = activeGardenId ?? "";
        const gardenName =
          Object.fromEntries(gardens.map((g) => [g.id, g.name]))[gardenId] ||
          activeGarden?.name ||
          gardenId;

        // Garden sync is handled conditionally inside writeCropSyncData (only when garden is dirty).
        // Single call combining crop metadata and items - new sync operation
        console.log(
          `[HarvestScreen] Crop isDeleted value: ${crop.isDeleted} (type: ${typeof crop.isDeleted})`,
        );

        // Log initial dirty state before deduplication (helpful for debugging)
        const initialDirtyCount = mergedBooks.filter(
          (b) => b.isDirty === true,
        ).length;
        console.log(
          `[HarvestScreen] Pre-sync state: ${mergedBooks.length} total books, ${initialDirtyCount} marked as dirty`,
        );

        // Pre-process merged books to remove duplicate barcodes (database has unique constraint)
        const deduplicatedBooks: Book[] = [];
        const seenBarcodes = new Set<string>();
        const duplicateDetails: string[] = [];

        for (const book of mergedBooks) {
          const barcode = book.humeLibraryData?.item_barcode;

          // Always keep books without barcodes
          if (!barcode || barcode.trim() === "") {
            deduplicatedBooks.push(book);
            continue;
          }

          // For books with barcodes, only keep first occurrence
          if (!seenBarcodes.has(barcode)) {
            seenBarcodes.add(barcode);
            deduplicatedBooks.push(book);
          } else {
            duplicateDetails.push(
              `"${book.Title}" by ${book.Author} (barcode: ${barcode})`,
            );
          }
        }

        duplicatesRemoved = duplicateDetails.length;

        if (duplicatesRemoved > 0) {
          console.log(
            `[HarvestScreen] Removed ${duplicatesRemoved} duplicate barcode(s) before sync:`,
            duplicateDetails,
          );
        }

        // PARTIAL SYNC STRATEGY: Upload only books not yet confirmed on server.
        // isSynced is set true after a successful sync and cleared on any user edit,
        // so !isSynced reliably identifies books that need to be uploaded.
        const dirtyBooks = deduplicatedBooks.filter((b) => !b.isSynced);
        const dirtyCount = dirtyBooks.length;

        // Count soft-deleted books separately for reporting
        const deletedBooksCount = dirtyBooks.filter(
          (b) => b.deleted === true,
        ).length;
        const actuallyUpdatedCount = dirtyCount - deletedBooksCount;

        // Debug logging: Show which books are marked dirty (helpful for debugging false positives)
        if (dirtyCount > 0 && dirtyCount <= 10) {
          console.log(
            `[HarvestScreen] Dirty books to sync:`,
            dirtyBooks.map((b) => ({
              title: b.Title || b.humeLibraryData?.catalog_title || "Unknown",
              barcode: b.humeLibraryData?.item_barcode,
              lastEdited: b.lastEdited,
              status: b.status,
              includeProcessing: b.includeProcessing,
              deleted: b.deleted,
            })),
          );
        } else if (dirtyCount > 10) {
          console.log(
            `[HarvestScreen] ${dirtyCount} dirty books to sync (showing first 5):`,
            dirtyBooks.slice(0, 5).map((b) => ({
              title: b.Title || b.humeLibraryData?.catalog_title || "Unknown",
              barcode: b.humeLibraryData?.item_barcode,
              lastEdited: b.lastEdited,
            })),
          );
        }

        console.log(
          `[HarvestScreen] DELTA SYNC UPLOAD: ${dirtyCount} dirty books (${deletedBooksCount} deletions, ${actuallyUpdatedCount} updates) - ${deduplicatedBooks.length - dirtyCount} clean books preserved on server`,
        );

        // Check if there are any changes to upload.
        // crop.isDirty is set by UPDATE_CROP_META whenever name/type/metadata changes
        // locally and cleared only after a successful MARK_SYNCED. This is the correct
        // signal that local crop metadata has unsaved changes - the previous comparison
        // of crop.name !== resolvedName was always false because resolvedName is
        // initialized from crop.name, causing name/type-only edits to be skipped.
        const cropMetadataChanged =
          (crop.isDirty ?? false) ||
          (imageUrlForDb && imageUrlForDb !== crop.remoteImageUrl) ||
          crop.isDeleted !== (remoteCropRecord?.deleted || false);

        console.log(
          `[HarvestScreen] Syncing ${dirtyCount} dirty books${cropMetadataChanged ? " and metadata" : ""} (${duplicatesRemoved} duplicates removed)`,
        );

        // Safeguard: send freshest edited timestamp available so crops.edited_date
        // reflects book-only edits even if crop.lastEdited was stale.
        const latestEditedCandidates: string[] = [crop.lastEdited || ""];
        dirtyBooks.forEach((book) => {
          if (book.lastEdited) latestEditedCandidates.push(book.lastEdited);
        });

        let uploadEditedDate = crop.lastEdited || new Date().toISOString();
        let latestMs = Number.isFinite(Date.parse(uploadEditedDate))
          ? Date.parse(uploadEditedDate)
          : Number.NEGATIVE_INFINITY;

        latestEditedCandidates.forEach((candidate) => {
          const candidateMs = Date.parse(candidate);
          if (Number.isFinite(candidateMs) && candidateMs > latestMs) {
            latestMs = candidateMs;
            uploadEditedDate = candidate;
          }
        });

        // Single atomic POST: garden (when dirty) + crop + books in one transaction.
        const needsCropCreation =
          !remoteCropRecord || cropMetadataChanged || dirtyCount > 0;

        if (needsCropCreation) {
          console.log(
            `[HarvestScreen] ${!remoteCropRecord ? "Creating" : "Updating"} crop via /crop-sync${crop.isDeleted ? " [DELETED]" : ""}${dirtyCount > 0 ? ` with ${dirtyCount} dirty books` : ""}${activeGarden?.isDirty ? " (garden dirty, including in POST)" : ""}`,
          );

          if (dirtyCount > 0) {
            console.log(
              `[HarvestScreen] lastEdited values for dirty books being sent to endpoint:`,
              dirtyBooks.map((b) => ({
                title: b.Title || b.humeLibraryData?.catalog_title || "Unknown",
                barcode: b.humeLibraryData?.item_barcode ?? "(no barcode)",
                lastEdited: b.lastEdited ?? "(not set)",
                isDirty: b.isDirty,
              })),
            );
          }

          const syncPost: CropSyncPostResponse = await writeCropSyncData(
            serverlessUrl,
            crop.id,
            {
              crop_id: crop.id,
              name: resolvedName,
              type: resolvedType ?? null,
              image_url: imageUrlForDb ?? null,
              created_by: user?.userId?.trim() || undefined,
              notes: crop.notes ?? null,
              garden_id: activeGardenId ?? null,
              deleted: crop.isDeleted ?? false,
              edited_date: uploadEditedDate,
              created_date: crop.dateCreated,
              cultivation: crop.cultivation,
            },
            dirtyBooks.map((b) => mapBookToCropDataFormat(b, crop.id)),
            activeGarden?.isDirty
              ? { garden_id: gardenId, name: gardenName }
              : undefined,
            "delta",
          );

          if (activeGarden?.isDirty && syncPost.garden) {
            updateGarden(gardenId, {
              source: "both",
              needsSync: false,
              lastSyncedToDatabase: new Date().toISOString(),
            });
          }

          cropOperation = syncPost.crop.operation;
          booksDeleted = deletedBooksCount;
          booksInserted = syncPost.books.inserted || 0;
          booksUpdated = Math.max(
            0,
            (syncPost.books.updated || 0) - booksDeleted,
          );
          booksSkipped = syncPost.books.skipped || 0;
          successCount = dirtyCount - booksSkipped;
          failCount = 0;

          console.log(
            `[HarvestScreen] Sync completed: Crop ${cropOperation || "unknown"}, Items - Inserted: ${booksInserted}, Updated: ${booksUpdated}, Deleted: ${booksDeleted}, Skipped: ${booksSkipped}`,
          );
        } else {
          failCount = 0;
          successCount = 0;
        }

        console.log("[HarvestScreen] Sync operation completed successfully");

        // Track upload statistics for reporting
        const remoteName = remoteCropRecord?.name || "";
        const remoteType = remoteCropRecord?.type || "";
        const remoteImageUrl = remoteCropRecord?.image_url || "";

        const uploadMetadataChanges = {
          name: remoteCropRecord
            ? resolvedName !== remoteName
            : cropOperation === "insert",
          type: remoteCropRecord
            ? resolvedType !== remoteType
            : cropOperation === "insert",
          image: remoteCropRecord
            ? (imageUrlForDb || "") !== remoteImageUrl
            : cropOperation === "insert",
        };

        uploadStats = {
          metadata: uploadMetadataChanges,
          books: {
            added: booksInserted,
            updated: booksUpdated,
            deleted: booksDeleted,
            skipped: booksSkipped,
          },
          totalChanges:
            booksInserted +
            booksUpdated +
            booksDeleted +
            (uploadMetadataChanges.name ? 1 : 0) +
            (uploadMetadataChanges.type ? 1 : 0) +
            (uploadMetadataChanges.image ? 1 : 0),
        };

        console.log("[HarvestScreen] Upload statistics:", uploadStats);

        // Build a set of barcodes for soft-deleted books that were successfully
        // synced to the server. We'll hard-delete them locally so they don't
        // keep appearing in future sync payloads.
        const syncedDeletedBarcodes = new Set(
          dirtyBooks
            .filter(
              (b) => b.deleted === true && b.humeLibraryData?.item_barcode,
            )
            .map((b) => b.humeLibraryData!.item_barcode!),
        );

        // OPTIMIZED: Clean isDirty flags and remove synced soft-deletes
        const cleanedBooks = mergedBooks
          .filter((book) => {
            // Hard-delete locally any soft-deleted book that was just synced.
            // The server already recorded the deletion; keeping them locally
            // only causes them to re-appear in every future sync payload.
            if (book.deleted === true) {
              const barcode = book.humeLibraryData?.item_barcode;
              if (barcode && syncedDeletedBarcodes.has(barcode)) return false;
            }
            return true;
          })
          .map((book) => ({
            ...book,
            isDirty: false, // Clear dirty flag - changes have been synced
            isSynced: true,
          }));

        // Update in-memory state to match (removes soft-deleted books from UI too)
        cropCtx.setBooks(cleanedBooks);

        console.log(
          `[HarvestScreen] Cleaned isDirty flags; removed ${syncedDeletedBarcodes.size} synced soft-delete(s). ${cleanedBooks.length} books remain locally.`,
        );

        // Persist merged crop to SQLite with all dirty flags cleared and rehydrate
        // in-memory CropContext state atomically via markCropSynced.
        // This does NOT set hasChanges=true, so the autosave debounce is not re-armed.
        const syncTimestamp = new Date().toISOString();
        const persistedLastEdited = cropMetadataChanged
          ? syncTimestamp
          : uploadEditedDate;
        console.log(
          "[HarvestScreen] Persisting merged crop to local storage (preserving sync state)...",
        );

        await cropCtx.markCropSynced(
          {
            name: resolvedName,
            type: resolvedType || undefined,
            searchParams: crop.searchParams,
            createdBy:
              crop.createdBy || remoteCropRecord?.created_by || user?.userId,
            localImageUri:
              localImageUriForPersist !== undefined
                ? localImageUriForPersist || undefined
                : crop.localImageUri,
            remoteImageUrl: resolvedRemoteImageUrl ?? undefined,
            imageNeedsUpload: false,
            lastSyncedAt: syncTimestamp,
            lastEdited: persistedLastEdited,
            isDirty: false,
            isLocalOnly: false,
          },
          cleanedBooks,
        );

        try {
          // Update navigation params to reflect synced state
          const updatedCrop = {
            ...crop,
            name: resolvedName,
            type: resolvedType || "",
            books: cleanedBooks,
            remoteImageUrl: resolvedRemoteImageUrl,
            localImageUri:
              localImageUriForPersist !== undefined
                ? localImageUriForPersist
                : crop.localImageUri,
            imageNeedsUpload: false,
            lastSyncedAt: syncTimestamp,
            lastEdited: persistedLastEdited,
            isDirty: false,
          };

          navigation.setParams({ crop: updatedCrop } as any);

          console.log(
            `[HarvestScreen] Updated crop with lastSyncedAt: ${syncTimestamp}, isDirty: false`,
          );
        } catch (error) {
          console.warn(
            "[HarvestScreen] Failed to update crop lastSyncedAt (continuing):",
            error,
          );
        }

        // GardenContext index is kept in sync by cropCtx.markCropSynced above.
        console.log(
          "[HarvestScreen] Merged crop saved to local storage successfully",
        );

        setBulkWriteProgress({
          current: 3,
          total: 3,
          phase: "complete",
          downloadedBooks: downloadedCount,
          mergedBooks: mergedBooks.length,
          conflictsResolved: mergeStats
            ? mergeStats.localWins + mergeStats.remoteWins
            : 0,
        });
      } catch (error: any) {
        failCount = mergedBooks.length;
        successCount = 0; // Sync failed: treat as all-or-nothing
        const errorMsg = error.message || "Unknown error";
        errors.push(`Sync write failed: ${errorMsg}`);
        console.error("[HarvestScreen] Sync write failed:", error);
      }

      setBulkWriteProgress({
        current: 1,
        total: 1,
      });

      // Determine appropriate title based on what changed
      let syncTitle = "Sync Complete";
      if (failCount > 0) {
        syncTitle = "Sync Completed with Errors";
      }

      setSyncResultTitle(syncTitle);
      setSyncResultMessage("");
      setSyncResultDetails({
        title: resolvedName,
        type: resolvedType || "",
        imageUrl: uploadStats.metadata.image
          ? imageUrlForDb
          : downloadStats.metadata.image
            ? resolvedRemoteImageUrl || null
            : null,
        imageUpdated:
          uploadStats.metadata.image || downloadStats.metadata.image,
        downloadTimestamp: new Date().toISOString(),
        uploadTimestamp: new Date().toISOString(),
        download: {
          metadata: downloadStats.metadata,
          books: downloadStats.books,
        },
        upload: {
          metadata: uploadStats.metadata,
          books: uploadStats.books,
        },
      });
      setSyncResultModalVisible(true);

      // CropContext state is updated via cropCtx.updateCropMeta / cropCtx.setBooks above.
      // The crop useMemo re-derives from cropCtx.crop on the next render, and
      // navigation params were already refreshed inline in the sync block above.
    } catch (error) {
      console.error("[HarvestScreen] Bulk write error:", error);
      showAlert("Error", "An unexpected error occurred during bulk write.");
    } finally {
      setIsBulkWriting(false);
      setBulkWriteProgress({ current: 0, total: 0 });
    }
  };

  const handleBulkWriteToDatabase = useCallback(async () => {
    if (!crop || !cropCtx.localBooks || cropCtx.localBooks.length === 0) {
      showAlert(
        "No Books",
        "There are no books in this crop to write to the database.",
      );
      return;
    }

    if (!isBulkWriting) {
      await performSyncOperation();
    }
  }, [crop, cropCtx.localBooks, isBulkWriting, performSyncOperation]);

  // Handler for closing create crop modal
  const handleCreateCropModalClose = useCallback(() => {
    setCreateCropModalVisible(false);
  }, []);

  // Enhanced handler for saving new crop (now with notification)
  const handleCreateCropSave = useCallback(
    async (name: string, type: string, openAfterSaving: boolean = false) => {
      try {
        if (!crop) {
          console.error("No source crop available for creating new crop");
          return;
        }

        if (!activeGardenId) {
          console.error("No active garden available for creating new crop");
          return;
        }

        // Get the selected books from the current crop
        const selectedBooks = cropCtx.localBooks.filter(
          (book) => book.includeProcessing === true,
        );

        if (selectedBooks.length === 0) {
          console.warn("No books selected for new crop creation");
          return;
        }

        // Create the new crop with selected books via CropContext (SQLite-backed).
        const newCrop = await cropCtx.createAndLoadCrop(
          activeGardenId,
          name.trim(),
          undefined, // No search params for manually created crops
          type,
          selectedBooks,
        );

        // Close the modal
        setCreateCropModalVisible(false);

        // Navigate to the new crop if requested
        if (openAfterSaving) {
          navigation.navigate("Harvest", {
            cropId: newCrop.id,
            clearFilters: true,
          });
        }
      } catch (error) {
        console.error("[HarvestScreenDev] Error creating new crop:", error);
        // Handle error - could show an alert or toast
      }
    },
    [data.selectedCount, crop, cropCtx, activeGardenId, navigation],
  );

  // Stable-identity wrappers for per-item callbacks. `actions` is rebuilt on
  // every render, so passing its handlers straight to memoized rows would make
  // every visible row re-render on any change.
  const onItemBookUpdate = useStableCallback(actions.handleBookUpdate);
  const onItemCheckboxChange = useStableCallback(actions.handleCheckboxChange);
  const onItemSelectionToggle = useStableCallback(
    (book: Book, event?: GestureResponderEvent) => {
      const id = book._uniqueId;
      if (!id) return;
      // Web: shift-click selects every visible book from the last toggled one.
      const nativeEvent = (event as any)?.nativeEvent;
      const shiftKey =
        Platform.OS === "web" &&
        ((event as any)?.shiftKey || nativeEvent?.shiftKey);
      const anchorId = lastToggledIdRef.current;
      if (shiftKey && anchorId && anchorId !== id) {
        const from = data.filteredBooks.findIndex(
          (b) => b._uniqueId === anchorId,
        );
        const to = data.filteredBooks.findIndex((b) => b._uniqueId === id);
        if (from >= 0 && to >= 0) {
          actions.handleSelectRange(from, to);
          lastToggledIdRef.current = id;
          return;
        }
      }
      cropCtx.setSelectionForBooks([id], !book.includeProcessing);
      lastToggledIdRef.current = id;
    },
  );
  // Gallery corner checkbox: same toggle, so it also sets the range anchor.
  const onItemCheckboxToggle = useStableCallback((book: Book) => {
    onItemSelectionToggle(book);
  });
  // Tapping a book opens the editor, except while a selection exists:
  // then taps add to / remove from the selection (photo-app style).
  const onItemPress = useStableCallback(
    (book: Book, event?: GestureResponderEvent) => {
      if (data.selectionMode) {
        onItemSelectionToggle(book, event);
      } else {
        handleOpenBookEditor(book);
      }
    },
  );
  // Long-press starts (or extends) a selection.
  const onItemLongPress = useStableCallback((book: Book) => {
    onItemSelectionToggle(book);
  });

  // Shared by the header's Select menu and the selection bar's More menu.
  const selectionMenuItems = useMemo<SelectionMenuItem[]>(() => {
    const visibleCount = data.filteredBooks.length;
    const items: SelectionMenuItem[] = [
      data.allVisibleSelected
        ? {
            key: "deselect-visible",
            label: `Deselect visible (${visibleCount})`,
            icon: "remove-circle-outline",
            disabled: visibleCount === 0,
            onPress: actions.handleDeselectVisible,
          }
        : {
            key: "select-visible",
            label: `Select visible (${visibleCount})`,
            hint:
              visibleCount !== data.activeCount
                ? "Only the books your filters are showing"
                : undefined,
            icon: "checkbox-outline",
            disabled: visibleCount === 0,
            onPress: actions.handleSelectVisible,
          },
    ];
    if (visibleCount !== data.activeCount) {
      items.push({
        key: "select-all",
        label: `Select all in crop (${data.activeCount})`,
        icon: "albums-outline",
        disabled: data.activeCount === 0,
        onPress: actions.handleSelectAll,
      });
    }
    items.push(
      {
        key: "only-found",
        label: `Select only Found (${data.foundCount})`,
        icon: "checkmark-circle-outline",
        disabled: data.foundCount === 0,
        separatorBefore: true,
        onPress: () => actions.handleSelectOnlyStatus("Found"),
      },
      {
        key: "only-missing",
        label: `Select only Missing (${data.missingCount})`,
        icon: "close-circle-outline",
        disabled: data.missingCount === 0,
        onPress: () => actions.handleSelectOnlyStatus("Missing"),
      },
    );
    if (data.selectedCount > 0) {
      items.push(
        {
          key: "only-duplicates",
          label: `Select only duplicates (${data.duplicateCount})`,
          hint: "Keeps the first copy of each title unselected",
          icon: "copy-outline",
          disabled: data.duplicateCount === 0,
          onPress: actions.handleSelectOnlyDuplicates,
        },
        {
          key: "clear",
          label: "Clear selection",
          icon: "close",
          separatorBefore: true,
          onPress: actions.handleDeselectAll,
        },
      );
    }
    return items;
    // `actions` is rebuilt each render; the counts below are what change the menu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    data.filteredBooks.length,
    data.activeCount,
    data.allVisibleSelected,
    data.foundCount,
    data.missingCount,
    data.selectedCount,
    data.duplicateCount,
    actions,
  ]);

  // A sync uploads deletions, so they can't be undone afterwards.
  useEffect(() => {
    if (isBulkWriting) state.setUndoDelete(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBulkWriting]);
  useEffect(() => {
    state.setUndoDelete(null);
    lastToggledIdRef.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cropId]);

  const dirtyBooksCount = useMemo(
    () => cropCtx.localBooks.filter((book) => book.isDirty === true).length,
    [cropCtx.localBooks],
  );

  // Render item function for the list/gallery FlatList.
  const renderItem = useCallback(
    ({ item, index }: { item: Book; index: number }) => {
      // List view rendering — dense table row
      if (state.viewMode === "list") {
        return (
          <BookTableRow
            book={item}
            index={index}
            isFirstRow={index === 0}
            isLastRow={index === data.filteredBooks.length - 1}
            onBookPress={onItemPress}
            onBookLongPress={onItemLongPress}
            onToggleSelected={onItemSelectionToggle}
            visibleColumns={state.visibleTableColumns}
            previousLocations={
              item._uniqueId
                ? data.previousLocationsByBook.get(item._uniqueId)
                : undefined
            }
          />
        );
      }

      // Gallery view rendering
      if (state.viewMode === "gallery") {
        return (
          <BookGalleryItem
            book={item}
            index={index}
            columnCount={data.columnsPerRow}
            isChecked={item.includeProcessing ?? false}
            onCheckboxChange={onItemCheckboxToggle}
            onBookPress={onItemPress}
            onBookLongPress={onItemLongPress}
            onBookUpdate={onItemBookUpdate}
            showBadges={state.showBadges}
            badgeSettings={badgeSettings}
          />
        );
      }

      return null;
    },
    [
      state.viewMode,
      state.showBadges,
      badgeSettings,
      state.visibleTableColumns,
      data.previousLocationsByBook,
      data.columnsPerRow,
      data.filteredBooks.length,
      onItemPress,
      onItemLongPress,
      onItemBookUpdate,
      onItemCheckboxToggle,
      onItemSelectionToggle,
    ],
  );

  const keyExtractor = useCallback(
    (item: Book, index: number) => item._uniqueId || `item-${index}`,
    [],
  );
  const galleryColumnWrapperStyle = useMemo(
    () => ({ paddingHorizontal: 16, gap: 8 }),
    [],
  );
  const hasFilteredBooks = data.filteredBooks.length > 0;
  const isSelectionBarVisible =
    data.selectionMode ||
    state.isLoadingMetadata ||
    state.isLoadingCheckoutHistory ||
    state.isLoadingTitleCheckoutHistory ||
    state.isLoadingAuthorCheckoutHistory;
  const listContentContainerStyle = useMemo(
    () => [
      themedStyles.listContent,
      !hasFilteredBooks && themedStyles.emptyListContent,
      selectionBarHeight > 0 && { paddingBottom: selectionBarHeight + 8 },
    ],
    [themedStyles, hasFilteredBooks, selectionBarHeight],
  );

  // getItemLayout optimization for list mode — rows are a fixed height there.
  // Gallery items are not uniform per index, so measurement is left to the list.
  const getItemLayout = useCallback(
    (_data: any, index: number) => ({
      length: TABLE_ROW_HEIGHT,
      offset: TABLE_ROW_HEIGHT * index,
      index,
    }),
    [],
  );

  // Header block rendered as ordinary scrolling content above the books.
  // Impl callback — may recreate when deps change, but the stable wrapper
  // below never changes its reference, so FlatList won't remount the header.
  const renderFixedHeaderImpl = useCallback(() => {
    return (
      <>
        <CropImage
          crop={crop!}
          cropName={cropCtx.crop?.name ?? ""}
          cropType={cropCtx.crop?.type ?? ""}
          cropNotes={cropCtx.crop?.notes ?? ""}
          localImageUri={cropCtx.crop?.localImageUri ?? null}
          remoteImageUrl={cropCtx.crop?.remoteImageUrl}
          imageNeedsUpload={cropCtx.crop?.imageNeedsUpload}
          onImageChange={handleCropImageChange}
          onNameChange={handleCropNameChange}
          onTypeChange={handleCropTypeChange}
          onNotesChange={handleCropNotesChange}
          onMetaSave={handleCropMetaSave}
          onSync={handleBulkWriteToDatabase}
          isSyncing={isBulkWriting}
          hasUnsavedChanges={cropCtx.hasChanges}
          isSaving={cropCtx.isSaving}
          onAddBooks={actions.handleAddBooks}
          onInputIsbns={actions.handleInputIsbns}
          onScanBarcodes={actions.handleScanBarcodes}
          showBadges={state.showBadges}
          onToggleBadges={handleToggleBadges}
          showBadgeToggle={
            (state.viewMode === "gallery" || state.viewMode === "list") &&
            data.filteredBooks.length > 0
          }
          onSharePress={
            activeGardenId && cropId
              ? () => {
                  setNotifyModalVisible(true);
                  void loadNotifyRecipients();
                }
              : undefined
          }
          dirtyBooksCount={dirtyBooksCount}
          onRefresh={cropCtx.crop?.cultivation ? handleRefreshCrop : undefined}
          isRefreshing={cropId ? isCropRefreshing(cropId) : false}
        />

        <View style={themedStyles.headerContainer}>
          {/* HarvestHeader — books/crop data is read internally via useCrop() */}
          <HarvestHeader
            filteredBookCount={data.filteredBooks.length}
            selectedCollections={state.selectedCollections}
            onCollectionFilterChange={state.setSelectedCollections}
            selectedLibraries={state.selectedLibraries}
            onLibraryFilterChange={state.setSelectedLibraries}
            selectedStatuses={state.selectedStatuses}
            onStatusFilterChange={state.setSelectedStatuses}
            selectedLocations={state.selectedLocations}
            onLocationFilterChange={state.setSelectedLocations}
            filterText={state.filterText}
            onFilterTextChange={state.setFilterText}
            sortBy={state.sortBy}
            setSortBy={state.setSortBy}
            sortDirection={state.sortDirection}
            setSortDirection={state.setSortDirection}
            selectionMenuItems={selectionMenuItems}
            selectedCount={data.selectedCount}
            isExpanded={state.isHeaderExpanded}
            onExpandedChange={state.setIsHeaderExpanded}
            hideFoundItems={state.hideFoundItems}
            onHideFoundItemsChange={state.setHideFoundItems}
            hideMissingItems={state.hideMissingItems}
            onHideMissingItemsChange={state.setHideMissingItems}
            hideSelectedItems={state.hideSelectedItems}
            onHideSelectedItemsChange={state.setHideSelectedItems}
            hideNoStatusItems={state.hideNoStatusItems}
            onHideNoStatusItemsChange={state.setHideNoStatusItems}
            showOnlyCopyOnly={state.showOnlyCopyOnly}
            onShowOnlyCopyOnlyChange={state.setShowOnlyCopyOnly}
            viewMode={state.viewMode}
            onViewModeChange={state.setViewMode}
            showAvailabilityBadges={state.showBadges}
            isCalculatingOnlyCopy={state.isCalculatingOnlyCopy}
            columnFilterValues={state.columnFilterValues}
            onClearColumnFilters={state.clearColumnFilterValues}
          />
        </View>

        {data.filteredBooks.length > 0 && (
          <BookTableHeader
            sortBy={state.sortBy}
            sortDirection={state.sortDirection}
            onSortByChange={state.setSortBy}
            onSortDirectionChange={state.setSortDirection}
            books={cropCtx.localBooks}
            selectedCollections={state.selectedCollections}
            onCollectionFilterChange={state.setSelectedCollections}
            selectedLibraries={state.selectedLibraries}
            onLibraryFilterChange={state.setSelectedLibraries}
            columnFilterValues={state.columnFilterValues}
            onColumnFilterChange={state.setColumnFilterValue}
            previousLocationsByBook={data.previousLocationsByBook}
            visibleColumns={state.visibleTableColumns}
            allVisibleSelected={data.allVisibleSelected}
            onSelectVisible={actions.handleSelectVisible}
            onDeselectVisible={actions.handleDeselectVisible}
          />
        )}
      </>
    );
  }, [
    themedStyles,
    crop,
    cropCtx,
    cropId,
    activeGardenId,
    handleCropImageChange,
    handleCropNameChange,
    handleCropTypeChange,
    handleCropNotesChange,
    handleBulkWriteToDatabase,
    isBulkWriting,
    handleCropMetaSave,
    state,
    data,
    actions,
    handleCreateCrop,
    selectionMenuItems,
    handleToggleBadges,
    handleRefreshCrop,
    isCropRefreshing,
    dirtyBooksCount,
  ]);

  // Stable reference — never changes, so FlatList never remounts the header.
  const renderFixedHeaderRef = useRef(renderFixedHeaderImpl);
  renderFixedHeaderRef.current = renderFixedHeaderImpl;
  const renderFixedHeader = useCallback(
    () => renderFixedHeaderRef.current(),
    [],
  );

  const syncResultContent = useMemo(() => {
    if (!syncResultDetails) {
      return null;
    }

    // Check if there are no changes at all
    const hasLocalChanges =
      syncResultDetails.download.metadata.name ||
      syncResultDetails.download.metadata.type ||
      syncResultDetails.download.metadata.image ||
      syncResultDetails.download.books.added > 0 ||
      syncResultDetails.download.books.updated > 0 ||
      syncResultDetails.download.books.deleted > 0;

    const hasDatabaseChanges =
      syncResultDetails.upload.metadata.name ||
      syncResultDetails.upload.metadata.type ||
      syncResultDetails.upload.metadata.image ||
      syncResultDetails.upload.books.added > 0 ||
      syncResultDetails.upload.books.updated > 0 ||
      syncResultDetails.upload.books.deleted > 0;

    // If no changes at all, show simple message
    if (!hasLocalChanges && !hasDatabaseChanges) {
      return (
        <View style={themedStyles.syncResultContainer}>
          <Text style={themedStyles.syncResultNoChangesText}>
            No changes - up to date with server
          </Text>
        </View>
      );
    }

    const baseStats = [
      {
        label: "Added",
        tint: colours.primary + "26",
        border: colours.primary + "73",
        text: colours.primary,
      },
      {
        label: "Updated",
        tint: colours.secondary + "26",
        border: colours.secondary + "73",
        text: colours.secondary,
      },
      {
        label: "Deleted",
        tint: colours.warning + "26",
        border: colours.warning + "73",
        text: colours.warning,
      },
    ];

    const buildStatTiles = (
      stats: typeof baseStats,
      values: Record<string, number>,
    ) =>
      stats.map((tile) => ({
        ...tile,
        value: values[tile.label.toLowerCase()] ?? 0,
      }));

    const localTiles = buildStatTiles(baseStats, {
      added: syncResultDetails.download.books.added,
      updated: syncResultDetails.download.books.updated,
      deleted: syncResultDetails.download.books.deleted,
    });

    const databaseTiles = buildStatTiles(baseStats, {
      added: syncResultDetails.upload.books.added,
      updated: syncResultDetails.upload.books.updated,
      deleted: syncResultDetails.upload.books.deleted,
    });

    return (
      <View style={themedStyles.syncResultContainer}>
        <View style={themedStyles.syncResultPanelsRow}>
          {/* LOCAL Panel */}
          <View
            style={[
              themedStyles.syncResultSection,
              isLandscape && themedStyles.syncResultSectionLandscape,
            ]}
          >
            <Text style={themedStyles.syncResultSectionTitle}>LOCAL</Text>

            {/* Show name if changed */}
            {syncResultDetails.download.metadata.name && (
              <View style={themedStyles.syncResultMetaBlock}>
                <Text style={themedStyles.syncResultMetaLabel}>Name</Text>
                <Text
                  style={themedStyles.syncResultMetaValue}
                  numberOfLines={1}
                >
                  {syncResultDetails.title}
                </Text>
              </View>
            )}

            {/* Show type if changed */}
            {syncResultDetails.download.metadata.type && (
              <View style={themedStyles.syncResultMetaBlock}>
                <Text style={themedStyles.syncResultMetaLabel}>Type</Text>
                <Text
                  style={themedStyles.syncResultMetaValue}
                  numberOfLines={1}
                >
                  {syncResultDetails.type}
                </Text>
              </View>
            )}

            {/* Show image if changed */}
            {syncResultDetails.download.metadata.image &&
              syncResultDetails.imageUrl && (
                <View style={themedStyles.syncResultThumbnailWrap}>
                  <Image
                    source={{ uri: syncResultDetails.imageUrl }}
                    style={themedStyles.syncResultThumbnail}
                    resizeMode="cover"
                  />
                </View>
              )}

            <View style={themedStyles.syncResultStatsRow}>
              {localTiles.map((tile) => (
                <View
                  key={`local-${tile.label}`}
                  style={[
                    themedStyles.syncResultStatCard,
                    { backgroundColor: tile.tint, borderColor: tile.border },
                  ]}
                >
                  <Text
                    style={[
                      themedStyles.syncResultStatLabel,
                      { color: tile.text },
                    ]}
                  >
                    {tile.label}
                  </Text>
                  <Text style={themedStyles.syncResultStatValue}>
                    {tile.value}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {/* DATABASE Panel */}
          <View
            style={[
              themedStyles.syncResultSection,
              isLandscape && themedStyles.syncResultSectionLandscape,
            ]}
          >
            <Text style={themedStyles.syncResultSectionTitle}>DATABASE</Text>

            {/* Show name if changed */}
            {syncResultDetails.upload.metadata.name && (
              <View style={themedStyles.syncResultMetaBlock}>
                <Text style={themedStyles.syncResultMetaLabel}>Name</Text>
                <Text
                  style={themedStyles.syncResultMetaValue}
                  numberOfLines={1}
                >
                  {syncResultDetails.title}
                </Text>
              </View>
            )}

            {/* Show type if changed */}
            {syncResultDetails.upload.metadata.type && (
              <View style={themedStyles.syncResultMetaBlock}>
                <Text style={themedStyles.syncResultMetaLabel}>Type</Text>
                <Text
                  style={themedStyles.syncResultMetaValue}
                  numberOfLines={1}
                >
                  {syncResultDetails.type}
                </Text>
              </View>
            )}

            {/* Show image if changed */}
            {syncResultDetails.upload.metadata.image &&
              syncResultDetails.imageUrl && (
                <View style={themedStyles.syncResultThumbnailWrap}>
                  <Image
                    source={{ uri: syncResultDetails.imageUrl }}
                    style={themedStyles.syncResultThumbnail}
                    resizeMode="cover"
                  />
                </View>
              )}

            <View style={themedStyles.syncResultStatsRow}>
              {databaseTiles.map((tile) => (
                <View
                  key={`db-${tile.label}`}
                  style={[
                    themedStyles.syncResultStatCard,
                    { backgroundColor: tile.tint, borderColor: tile.border },
                  ]}
                >
                  <Text
                    style={[
                      themedStyles.syncResultStatLabel,
                      { color: tile.text },
                    ]}
                  >
                    {tile.label}
                  </Text>
                  <Text style={themedStyles.syncResultStatValue}>
                    {tile.value}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      </View>
    );
  }, [syncResultDetails, themedStyles, isLandscape]);

  // NOW CONDITIONAL LOGIC CAN HAPPEN AFTER ALL HOOKS
  /**
   * Error State: No crop provided
   */
  if (!crop) {
    return (
      <SafeAreaView style={themedStyles.safeContainer}>
        <View style={themedStyles.errorContainer}>
          <Ionicons name="basket-outline" size={48} color={colours.text} />
          <Text style={themedStyles.errorTitle}>No Crop Selected</Text>
          <Text style={themedStyles.errorMessage}>
            Please select a crop from the Garden screen to view its contents.
          </Text>
          <Button
            label="Go Back"
            variant="primary"
            size="md"
            style={themedStyles.backButton}
            onPress={() => navigation.goBack()}
          />
        </View>
        <StatusBar style="auto" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={themedStyles.safeContainer}>
      {/* Crop Image - LIFTED OUT of list for scroll animation */}
      <HarvestSettingsModal
        visible={settingsModalVisible}
        onClose={() => setSettingsModalVisible(false)}
        preferredCoverImageSize={preferredCoverImageSize}
        onPreferredCoverImageSizeChange={(size) => {
          void setPreferredCoverImageSize(size);
        }}
        badgeSettings={badgeSettings}
        onBadgeSettingChange={(key, patch) => {
          void setBadgeSetting(key, patch);
        }}
        visibleTableColumns={state.visibleTableColumns}
        onVisibleTableColumnsChange={state.setVisibleTableColumns}
      />

      {/* One scroller per view mode — the header block is ordinary scrolling content in each */}
      {Platform.OS === "web" && state.viewMode === "gallery" ? (
        /* Web gallery: CSS Grid via BookGalleryWebGrid, auto-fills columns */
        <BookGalleryWebGrid
          books={data.filteredBooks}
          renderHeader={renderFixedHeader}
          onBookPress={onItemPress}
          onBookLongPress={onItemLongPress}
          onBookUpdate={onItemBookUpdate}
          onCheckboxChange={onItemCheckboxToggle}
          contentBottomInset={selectionBarHeight}
          showBadges={state.showBadges}
          badgeSettings={badgeSettings}
          onScroll={onScrollListener}
          scrollViewRef={webGalleryScrollViewRef}
        />
      ) : state.viewMode === "list" || state.viewMode === "gallery" ? (
        /* FlatList with proper virtualization for list and gallery modes */
        <FlatList
          ref={flatListRef}
          style={themedStyles.listStyle}
          data={data.filteredBooks}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          // Passed as an element (not a component function) so the header
          // re-renders whenever this screen does, even when the list's own
          // props are unchanged; the element type is stable, so no remount.
          ListHeaderComponent={renderFixedHeader()}
          onScroll={onScrollListener}
          scrollEventThrottle={32}
          showsVerticalScrollIndicator={false}
          removeClippedSubviews={true}
          // Gallery-specific: use numColumns for grid layout
          numColumns={state.viewMode === "gallery" ? data.columnsPerRow : 1}
          columnWrapperStyle={
            state.viewMode === "gallery"
              ? galleryColumnWrapperStyle
              : undefined
          }
          key={
            state.viewMode === "gallery"
              ? `gallery-${data.columnsPerRow}`
              : "list"
          }
          // Performance optimizations
          maxToRenderPerBatch={state.viewMode === "gallery" ? 20 : 30}
          windowSize={5}
          initialNumToRender={state.viewMode === "gallery" ? 20 : 30}
          updateCellsBatchingPeriod={50}
          getItemLayout={state.viewMode === "list" ? getItemLayout : undefined}
          ListEmptyComponent={
            <View style={themedStyles.emptyContainer}>
              <Ionicons
                name="basket-outline"
                size={64}
                color={colours.text}
                style={{ opacity: 0.5 }}
              />
              <Text style={themedStyles.emptyTitle}>No Books in Crop</Text>
              <Text style={themedStyles.emptyMessage}>
                This crop is empty. Use the action buttons below to add books:
              </Text>
              <View style={themedStyles.emptyActionsList}>
                <View style={themedStyles.emptyActionItem}>
                  <Ionicons
                    name="search"
                    size={20}
                    color={colours.text}
                    style={{ opacity: 0.7 }}
                  />
                  <Text style={themedStyles.emptyActionText}>
                    Search Books - Find books by title, author, or subject
                  </Text>
                </View>
                <View style={themedStyles.emptyActionItem}>
                  <Ionicons
                    name="barcode-outline"
                    size={20}
                    color={colours.text}
                    style={{ opacity: 0.7 }}
                  />
                  <Text style={themedStyles.emptyActionText}>
                    Input Barcodes - Add books by entering barcodes
                  </Text>
                </View>
                <View style={themedStyles.emptyActionItem}>
                  <Ionicons
                    name="camera-outline"
                    size={20}
                    color={colours.text}
                    style={{ opacity: 0.7 }}
                  />
                  <Text style={themedStyles.emptyActionText}>
                    Scan Barcodes - Scan physical barcodes to add books
                  </Text>
                </View>
              </View>
            </View>
          }
          contentContainerStyle={listContentContainerStyle}
        />
      ) : state.viewMode === "scorecard" ? (
        <ScrollView
          ref={scorecardScrollViewRef}
          style={themedStyles.listStyle}
          onScroll={onScrollListener}
          scrollEventThrottle={32}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={themedStyles.listContent}
        >
          {renderFixedHeader()}
          <HarvestScorecard books={cropCtx.localBooks} cropName={crop?.name} />
        </ScrollView>
      ) : (
        /* Charts mode renders a single chart block — no virtualization needed */
        <ScrollView
          ref={chartsScrollViewRef}
          style={themedStyles.listStyle}
          onScroll={onScrollListener}
          scrollEventThrottle={32}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={themedStyles.listContent}
        >
          {renderFixedHeader()}

          {data.filteredBooks.length > 0 ? (
            <HarvestCharts
              crop={crop}
              books={data.filteredBooks}
              locationBooks={data.locationChartBooks}
              libraryAvailability={state.libraryAvailabilityByBookId}
              onFetchAvailability={actions.handleCalculateOnlyCopyStatus}
              isFetchingAvailability={state.isCalculatingOnlyCopy}
              barcodeFilter={state.columnFilterValues.barcode}
              onBarcodeFilterChange={(barcodes) =>
                state.setColumnFilterValue("barcode", barcodes)
              }
              activeSectionIndex={activeSectionIndex}
              chartType={chartType}
              displayMode={displayMode}
              valueType={valueType}
              scatterXAxisMode={scatterXAxisMode}
              scatterYAxisMode={scatterYAxisMode}
              scatterXValueType={scatterXValueType}
              scatterYValueType={scatterYValueType}
              scatterSizeMode={scatterSizeMode}
              scatterSizeValueType={scatterSizeValueType}
              showAvailableItems={showAvailableItemsChart}
              showOnLoanItems={showOnLoanItemsChart}
              showMissingItems={showMissingItemsChart}
              showNotAvailableItems={showNotAvailableItemsChart}
              onSectionChange={setActiveSectionIndex}
              onChartTypeChange={setChartType}
              onDisplayModeChange={setDisplayMode}
              onValueTypeChange={setValueType}
              onScatterXAxisModeChange={setScatterXAxisMode}
              onScatterYAxisModeChange={setScatterYAxisMode}
              onScatterXValueTypeChange={setScatterXValueType}
              onScatterYValueTypeChange={setScatterYValueType}
              onScatterSizeModeChange={setScatterSizeMode}
              onScatterSizeValueTypeChange={setScatterSizeValueType}
              onShowAvailableItemsChange={setShowAvailableItemsChart}
              onShowOnLoanItemsChange={setShowOnLoanItemsChart}
              onShowMissingItemsChange={setShowMissingItemsChart}
              onShowNotAvailableItemsChange={setShowNotAvailableItemsChart}
            />
          ) : (
            <View style={themedStyles.emptyContainer}>
              <Ionicons
                name="stats-chart-outline"
                size={64}
                color={colours.text}
                style={{ opacity: 0.5 }}
              />
              <Text style={themedStyles.emptyTitle}>Nothing to Chart</Text>
              <Text style={themedStyles.emptyMessage}>
                Add books to this crop, or clear your filters, to see charts.
              </Text>
            </View>
          )}
        </ScrollView>
      )}

      {editorBook ? (
        <BookEditor
          visible
          item={editorBook}
          onClose={handleCloseBookEditor}
          onSave={handleBookEditorSave}
          onDelete={handleBookEditorDelete}
          bookIndex={editorBookIndex}
          cropID={crop?.id || ""}
        />
      ) : null}

      {isBulkWriting && (
        <View style={themedStyles.syncOverlay}>
          <View style={themedStyles.syncOverlayCard}>
            <ActivityIndicator size="large" color={colours.text} />
            <Text style={themedStyles.syncOverlayTitle}>Sync in progress</Text>
            <Text style={themedStyles.syncOverlayMessage}>
              {syncOverlayMessage}
            </Text>
          </View>
        </View>
      )}

      {/* Bulk actions for the current selection; slides up from the bottom */}
      <HarvestSelectionBar
        visible={isSelectionBarVisible}
        selectedCount={data.selectedCount}
        selectionMenuItems={selectionMenuItems}
        isLoadingMetadata={state.isLoadingMetadata}
        isLoadingItemHistory={state.isLoadingCheckoutHistory}
        isLoadingTitleHistory={state.isLoadingTitleCheckoutHistory}
        isLoadingAuthorHistory={state.isLoadingAuthorCheckoutHistory}
        onClearSelection={actions.handleDeselectAll}
        onGetMetadata={actions.handleGetMetadata}
        onGetItemHistory={actions.handleGetCheckoutHistory}
        onGetTitleHistory={actions.handleGetTitleCheckoutHistory}
        onGetAuthorHistory={actions.handleGetAuthorCheckoutHistory}
        onCreateCrop={handleCreateCrop}
        onDelete={actions.handleDeleteSelected}
        onHeightChange={setSelectionBarHeight}
      />

      <HarvestUndoToast
        undo={state.undoDelete}
        onUndo={actions.handleUndoDelete}
        onDismiss={actions.handleDismissUndo}
        bottomOffset={selectionBarHeight}
      />

      {/* Scroll-to-top sits above the selection bar when it is showing */}
      <HarvestFloatingActionQueue
        foundCount={0}
        missingCount={0}
        selectedOtherCount={0}
        showScrollToTop={showScrollToTop}
        onRemoveFound={noop}
        onRemoveMissing={noop}
        onRemoveSelected={noop}
        onScrollToTop={handleScrollToTop}
        bottomOffset={selectionBarHeight}
      />

      {/* Add the missing progress indicators */}
      <HarvestProgressIndicators
        coverProgress={state.coverProgress}
        metadataProgress={state.metadataProgress}
        isbnProgress={state.isbnProgress}
        coverCompletionModalVisible={state.coverCompletionModalVisible}
        setCoverCompletionModalVisible={state.setCoverCompletionModalVisible}
        coverCompletionData={state.coverCompletionData}
        setCoverCompletionData={state.setCoverCompletionData}
        metadataCompletionModalVisible={state.metadataCompletionModalVisible}
        setMetadataCompletionModalVisible={
          state.setMetadataCompletionModalVisible
        }
        metadataCompletionData={state.metadataCompletionData}
        setMetadataCompletionData={state.setMetadataCompletionData}
        isbnCompletionModalVisible={state.isbnCompletionModalVisible}
        setIsbnCompletionModalVisible={state.setIsbnCompletionModalVisible}
        isbnCompletionData={state.isbnCompletionData}
        setIsbnCompletionData={state.setIsbnCompletionData}
      />

      {/* Add Books Modal */}
      {state.addBooksModalVisible && (
        <AddBook
          addBook={actions.handleAddBooksFromModal}
          onClose={actions.handleAddBooksModalClose}
        />
      )}

      {/* BarcodeSearch Modal */}
      {state.barcodeSearchModalVisible && (
        <BarcodeSearch
          addBook={actions.handleBarcodeSearchResults}
          onClose={actions.handleBarcodeSearchModalClose}
        />
      )}

      {/* BarcodeScanner Modal - NEW SIMPLIFIED VERSION */}
      <HarvestBarcodeScannerModal
        visible={state.barcodeScannerModalVisible}
        onClose={() => state.setBarcodeScannerModalVisible(false)}
        onBooksAdded={actions.handleAddBooksFromModal}
      />

      {/* Create Crop Modal */}
      <CropCreateModal
        visible={createCropModalVisible}
        onClose={handleCreateCropModalClose}
        onSave={handleCreateCropSave}
      />

      {/* Sync Result Modal */}
      <ConfirmationModal
        visible={syncResultModalVisible}
        title={syncResultTitle}
        message={syncResultMessage}
        content={syncResultContent}
        confirmText="OK"
        showCancel={false}
        onConfirm={() => {
          setSyncResultModalVisible(false);
          setSyncResultDetails(null);
        }}
        onCancel={() => {
          setSyncResultModalVisible(false);
          setSyncResultDetails(null);
        }}
      />

      {/* Confirmation Modal */}
      <ConfirmationModal
        visible={state.confirmationModalVisible}
        title={state.confirmationModalData?.title || ""}
        message={state.confirmationModalData?.message || ""}
        confirmText={state.confirmationModalData?.confirmText}
        cancelText={state.confirmationModalData?.cancelText}
        confirmStyle={state.confirmationModalData?.confirmStyle}
        onConfirm={state.confirmationModalData?.onConfirm || (() => {})}
        onCancel={() => state.setConfirmationModalVisible(false)}
      />

      {/* Share / Notify Modal */}
      <CropNotifyModal
        visible={notifyModalVisible}
        cropName={cropCtx.crop?.name ?? ""}
        gardenName={activeGarden?.name ?? activeGardenId ?? ""}
        cropUrl={cropShareUrl}
        onClose={() => setNotifyModalVisible(false)}
        onSubmit={handleSendNotify}
        onNotifyOnly={handleNotifyOnly}
        isLoading={isSendingNotify}
        users={notifyRecipients}
        isLoadingUsers={isLoadingNotifyRecipients}
        usersError={notifyRecipientsError}
        onRetryLoadUsers={() => void loadNotifyRecipients()}
      />

      <OnboardingTooltip
        visible={showHarvestTooltip}
        title="Harvest Your Crop"
        message="Review books, mark them as Found or Missing, add notes, and sync your crop to the garden to share it with others."
        iconName="basket-outline"
        onDismiss={markHarvestSeen}
      />
      <StatusBar style="auto" />
      <RefreshToast message={refreshNotice} />
    </SafeAreaView>
  );
};

// Update styles to accept colours as a parameter
const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    safeContainer: {
      flex: 1,
      backgroundColor: colours.background,
    },

    listStyle: {
      backgroundColor: colours.background,
    },

    headerContainer: {
      backgroundColor: colours.background,
    },
    modalBackdrop: {
      flex: 1,
      justifyContent: "center",
      backgroundColor: "rgba(0,0,0,0.45)",
      paddingHorizontal: 20,
    },
    modalCard: {
      backgroundColor: colours.panelBackground,
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
      borderColor: colours.border,
    },
    modalHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 8,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: "700",
      color: colours.text,
    },
    modalSubtitle: {
      fontSize: 13,
      color: colours.textSecondary,
      marginBottom: 16,
    },
    sizeButtonRow: {
      flexDirection: "row",
      gap: 8,
    },
    sizeOptionButton: {
      flex: 1,
      paddingVertical: 12,
      paddingHorizontal: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
      alignItems: "center",
      justifyContent: "center",
    },
    sizeOptionButtonSelected: {
      backgroundColor: colours.primary,
      borderColor: colours.primary,
    },
    sizeOptionText: {
      color: colours.text,
      fontSize: 14,
      fontWeight: "600",
    },
    sizeOptionTextSelected: {
      color: colours.panelBackground,
    },

    syncOverlay: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: "rgba(0, 0, 0, 0.35)",
      alignItems: "center",
      justifyContent: "center",
      zIndex: 30,
    },
    syncOverlayCard: {
      minWidth: 220,
      maxWidth: 300,
      paddingVertical: 20,
      paddingHorizontal: 18,
      borderRadius: 12,
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      alignItems: "center",
      gap: 8,
    },
    syncOverlayTitle: {
      fontSize: 16,
      fontWeight: "700",
      color: colours.text,
    },
    syncOverlayMessage: {
      fontSize: 13,
      color: colours.text,
      opacity: 0.8,
      textAlign: "center",
    },

    // List content styling
    listContent: {
      flexGrow: 1,
    },

    // Empty list content styling
    emptyListContent: {
      flexGrow: 1,
      paddingHorizontal: 16,
      paddingTop: 40,
    },

    row: {
      justifyContent: "space-between",
      paddingHorizontal: 16,
    },

    // Gallery row for flex-based layout (no numColumns)
    galleryRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      paddingHorizontal: 16,
    },

    // Gallery container for flex wrap layout
    galleryContainer: {
      flexDirection: "row",
      flexWrap: "wrap",
      paddingHorizontal: 16,
    },

    // Error state styles
    errorContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: 32,
      backgroundColor: colours.background,
    },
    errorTitle: {
      fontSize: 20,
      fontWeight: "600",
      color: colours.text,
      marginTop: 16,
      marginBottom: 8,
      textAlign: "center",
    },
    errorMessage: {
      fontSize: 16,
      color: colours.text,
      textAlign: "center",
      opacity: 0.7,
      lineHeight: 24,
      marginBottom: 24,
    },
    backButton: {
      minWidth: 140,
    },

    // Empty state styles
    emptyContainer: {
      alignItems: "center",
      paddingVertical: 40,
      paddingHorizontal: 32,
    },
    emptyTitle: {
      fontSize: 20,
      fontWeight: "700",
      color: colours.text,
      marginTop: 20,
      marginBottom: 12,
      textAlign: "center",
    },
    emptyMessage: {
      fontSize: 15,
      color: colours.text,
      textAlign: "center",
      opacity: 0.8,
      lineHeight: 22,
      marginBottom: 24,
    },
    emptyActionsList: {
      width: "100%",
      maxWidth: 400,
      gap: 16,
    },
    emptyActionItem: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 12,
      backgroundColor: colours.panelBackground,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colours.border,
    },
    emptyActionText: {
      flex: 1,
      fontSize: 14,
      color: colours.text,
      opacity: 0.8,
      lineHeight: 20,
    },
    syncResultContainer: {
      gap: 12,
    },
    syncResultNoChangesText: {
      fontSize: 16,
      color: colours.text,
      textAlign: "center",
      paddingVertical: 20,
      opacity: 0.8,
    },
    syncResultHeader: {
      flexDirection: "row",
      gap: 12,
      flexWrap: "wrap",
    },
    syncResultMetaBlock: {
      gap: 2,
      marginBottom: 8,
    },
    syncResultMetaLabel: {
      fontSize: 11,
      textTransform: "uppercase",
      letterSpacing: 0.5,
      color: colours.text,
      opacity: 0.6,
    },
    syncResultMetaValue: {
      fontSize: 14,
      fontWeight: "700",
      color: colours.text,
    },
    syncResultThumbnailWrap: {
      marginBottom: 8,
    },
    syncResultThumbnail: {
      width: 120,
      height: 80,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
    },
    syncResultPanelsRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
    },
    syncResultSection: {
      flexGrow: 1,
      flexBasis: "100%", // Full width on portrait
      gap: 10,
      padding: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
    },
    syncResultSectionLandscape: {
      flexBasis: "48%", // Side-by-side on landscape
      minWidth: 300,
    },
    syncResultSectionTitle: {
      fontSize: 13,
      fontWeight: "700",
      color: colours.text,
      textTransform: "uppercase",
      letterSpacing: 0.5,
      marginBottom: 8,
    },
    syncResultStatsRow: {
      flexDirection: "row",
      flexWrap: "nowrap",
      gap: 8,
    },
    syncResultStatCard: {
      flex: 1,
      borderWidth: 1,
      borderRadius: 8,
      paddingVertical: 8,
      paddingHorizontal: 10,
      gap: 2,
    },
    syncResultStatLabel: {
      fontSize: 11,
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 0.3,
    },
    syncResultStatValue: {
      fontSize: 16,
      fontWeight: "700",
      color: colours.text,
    },
  });

export default HarvestScreenDev;
