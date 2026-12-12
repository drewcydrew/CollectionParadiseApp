import React, { useState, useEffect, useRef } from "react";
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Image,
  ActivityIndicator,
  Linking,
  TextInput,
  Platform,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Book, PublicData } from "../../types/types";
import {
  applyCoverImageSizeToUrl,
  toSecureImageUrl,
} from "../../api/coverImageUrl";
import LibraryDataSection from "./LibraryDataSection";
import PublicDataSection from "./PublicDataSection";
import BookCheckoutLocationChart from "./BookCheckoutLocationChart";
import BookInfoRow from "./BookInfoRow";
import {
  fetchCheckoutHistoryByBarcodes,
  fetchCheckoutHistoryByTitle,
  fetchCheckoutHistoryByAuthor,
  fetchResultsByBarcodes,
} from "../../api/results";
import { prepareBooksForCropSave } from "../../api/cropSavePreprocessing";
import { useCropActions } from "../../context/crop/CropContext";
import { useGarden } from "../../context/garden/GardenContext";
import { useNavigation } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { RootStackParamList } from "../../types/types";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { useSettings } from "../../context/EndpointSettings";
import Button, { IconButton } from "../../components/Button";
import ButtonGroup from "../../components/ButtonGroup";
import Chip from "../../components/Chip";
import { getTitlePresenceIsOnlyCopy } from "../hooks/useBookAvailabilityLookup";
import {
  addToExclusionList,
  type ExclusionDuration,
} from "../../api/exclusionList";
import RefreshToast from "../../components/RefreshToast";

interface BookEditorProps {
  visible: boolean;
  item: Book;
  onClose: () => void;
  onSave: (updatedItem: Book) => Promise<void>;
  onDelete: (bookIndex: number) => Promise<void>;
  cropID: string;
  bookIndex: number;
  readOnly?: boolean;
  presentation?: "modal" | "screen";
  dataLoadError?: string | null;
  isRetryingDataLoad?: boolean;
  onRetryDataLoad?: () => void;
}

const BookEditor: React.FC<BookEditorProps> = ({
  visible,
  item,
  onClose,
  onSave,
  onDelete,
  bookIndex,
  cropID,
  readOnly = false,
  presentation = "modal",
  dataLoadError = null,
  isRetryingDataLoad = false,
  onRetryDataLoad,
}) => {
  const { colours, preferredCoverImageSize } = useTheme();
  const themedStyles = styles(colours);
  const { serverlessUrl, selectedConfig } = useSettings();
  const { createAndLoadCrop } = useCropActions();
  const { activeGardenId } = useGarden();
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();

  const [editedItem, setEditedItem] = useState<Book | null>(null);
  const [coverLoadFailed, setCoverLoadFailed] = useState(false);
  const savedNotesRef = useRef<string>(item?.notes ?? "");
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isLoadingTitleHistory, setIsLoadingTitleHistory] = useState(false);
  const [isLoadingAuthorHistory, setIsLoadingAuthorHistory] = useState(false);
  const [isCreatingTitleCrop, setIsCreatingTitleCrop] = useState(false);
  const [isCreatingAuthorCrop, setIsCreatingAuthorCrop] = useState(false);
  const [titleBarcodes, setTitleBarcodes] = useState<string[]>([]);
  const [authorBarcodes, setAuthorBarcodes] = useState<string[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [isAddingToExclusionList, setIsAddingToExclusionList] = useState(false);
  const [showExclusionDurationPicker, setShowExclusionDurationPicker] =
    useState(false);
  const [exclusionListBarcode, setExclusionListBarcode] = useState<string | null>(null);
  const [exclusionListNotice, setExclusionListNotice] = useState<string | null>(null);
  const [showHumeLibraryData, setShowHumeLibraryData] = useState(true);
  const [showOpenLibraryData, setShowOpenLibraryData] = useState(false);
  const [showRenewals, setShowRenewals] = useState(true);
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isWide = windowWidth >= WIDE_BREAKPOINT;
  const modalPadding = {
    left: Math.max(16, insets.left + 16),
    right: Math.max(16, insets.right + 16),
    top: Math.max(16, insets.top + 16),
    bottom: Math.max(16, insets.bottom + 16),
  };
  const modalAvailableWidth = Math.max(
    0,
    windowWidth - modalPadding.left - modalPadding.right,
  );
  const modalAvailableHeight = Math.max(
    0,
    windowHeight - modalPadding.top - modalPadding.bottom,
  );

  useEffect(() => {
    if (isWide) setShowOpenLibraryData(true);
  }, [isWide]);

  useEffect(() => {
    setExclusionListBarcode(null);
    setExclusionListNotice(null);
  }, [item?.humeLibraryData?.item_barcode]);

  useEffect(() => {
    if (!exclusionListNotice) return;
    const timer = setTimeout(() => setExclusionListNotice(null), 2500);
    return () => clearTimeout(timer);
  }, [exclusionListNotice]);

  const handleFetchHistory = async () => {
    const barcode = editedItem?.humeLibraryData?.item_barcode;
    if (!barcode || !serverlessUrl) return;

    try {
      setIsLoadingHistory(true);
      const historyMap = await fetchCheckoutHistoryByBarcodes(serverlessUrl, [
        barcode,
      ]);
      const history = historyMap.get(barcode.trim());
      if (history && editedItem) {
        const updatedBook: Book = {
          ...editedItem,
          checkoutHistory: history,
        };
        setEditedItem(updatedBook);
        if (!readOnly) {
          try {
            await onSave(updatedBook);
          } catch (saveError) {
            console.warn(
              "[BookEditor] Failed to auto-save item checkout history:",
              saveError,
            );
          }
        }
      }
    } catch (error) {
      console.error("[BookEditor] Failed to fetch checkout history:", error);
      Alert.alert(
        "Fetch Failed",
        "Could not load checkout history for this item.",
      );
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const handleFetchTitleHistory = async () => {
    const rawTitle =
      editedItem?.Title || editedItem?.humeLibraryData?.catalog_title;
    if (!rawTitle?.trim() || !serverlessUrl) {
      Alert.alert(
        "No Title",
        "This item does not have a title to fetch history for.",
      );
      return;
    }

    const rawAuthor =
      editedItem?.Author || editedItem?.humeLibraryData?.catalog_author;

    try {
      setIsLoadingTitleHistory(true);
      const result = await fetchCheckoutHistoryByTitle(serverlessUrl, {
        title: rawTitle.trim(),
        author: rawAuthor?.trim() || undefined,
        detailed: true,
      });

      const barcodes = (result.items || [])
        .map((b) => b.humeLibraryData?.item_barcode?.trim())
        .filter((b): b is string => Boolean(b));
      if (barcodes.length > 0) {
      setTitleBarcodes(Array.from(new Set(barcodes)));
      }

      if (editedItem) {
        const updatedBook: Book = {
          ...editedItem,
          titleCheckoutHistory: result.checkoutHistory || [],
          titleCheckoutTotalItems: result.totalItems || undefined,
        };
        setEditedItem(updatedBook);
        if (!readOnly) {
          try {
            await onSave(updatedBook);
          } catch (saveError) {
            console.warn(
              "[BookEditor] Failed to auto-save title checkout history:",
              saveError,
            );
          }
        }
      }
    } catch (error) {
      console.error(
        "[BookEditor] Failed to fetch title checkout history:",
        error,
      );
      Alert.alert(
        "Fetch Failed",
        error instanceof Error
          ? error.message
          : "Could not load title checkout history.",
      );
    } finally {
      setIsLoadingTitleHistory(false);
    }
  };

  const handleFetchAuthorHistory = async () => {
    const rawAuthor =
      editedItem?.Author || editedItem?.humeLibraryData?.catalog_author;
    if (!rawAuthor?.trim() || !serverlessUrl) {
      Alert.alert(
        "No Author",
        "This item does not have an author to fetch history for.",
      );
      return;
    }

    try {
      setIsLoadingAuthorHistory(true);
      const result = await fetchCheckoutHistoryByAuthor(serverlessUrl, {
        author: rawAuthor.trim(),
        detailed: true,
      });

      const barcodes = (result.items || [])
        .map((b) => b.humeLibraryData?.item_barcode?.trim())
        .filter((b): b is string => Boolean(b));
      if (barcodes.length > 0) {
        setAuthorBarcodes(Array.from(new Set(barcodes)));
      }

      if (editedItem) {
        const updatedBook: Book = {
          ...editedItem,
          authorCheckoutHistory: result.checkoutHistory || [],
          authorCheckoutTotalItems: result.totalItems || undefined,
        };
        setEditedItem(updatedBook);
        if (!readOnly) {
          try {
            await onSave(updatedBook);
          } catch (saveError) {
            console.warn(
              "[BookEditor] Failed to auto-save author checkout history:",
              saveError,
            );
          }
        }
      }
    } catch (error) {
      console.error(
        "[BookEditor] Failed to fetch author checkout history:",
        error,
      );
      Alert.alert(
        "Fetch Failed",
        error instanceof Error
          ? error.message
          : "Could not load author checkout history.",
      );
    } finally {
      setIsLoadingAuthorHistory(false);
    }
  };

  const handleCreateTitleCrop = async () => {
    const rawTitle =
      editedItem?.Title || editedItem?.humeLibraryData?.catalog_title;
    if (!rawTitle?.trim() || !serverlessUrl) {
      Alert.alert("No Title", "Cannot create crop without a title.");
      return;
    }

    const rawAuthor =
      editedItem?.Author || editedItem?.humeLibraryData?.catalog_author;

    try {
      setIsCreatingTitleCrop(true);

      let barcodesToHydrate = titleBarcodes;
      if (barcodesToHydrate.length === 0) {
        const result = await fetchCheckoutHistoryByTitle(serverlessUrl, {
          title: rawTitle.trim(),
          author: rawAuthor?.trim() || undefined,
          detailed: true,
        });

        barcodesToHydrate = Array.from(
          new Set(
            (result.items || [])
              .map((b) => b.humeLibraryData?.item_barcode?.trim())
              .filter((b): b is string => Boolean(b)),
          ),
        );
        setTitleBarcodes(barcodesToHydrate);
      }

      // If no barcodes returned from API, fallback to current book barcode
      if (barcodesToHydrate.length === 0) {
        const itemBarcode = editedItem?.humeLibraryData?.item_barcode?.trim();
        if (itemBarcode) {
          barcodesToHydrate = [itemBarcode];
        }
      }

      if (barcodesToHydrate.length === 0) {
        Alert.alert(
          "No Items Found",
          "No item barcodes found to create a crop for this title.",
        );
        return;
      }

      const hydratedBooks = await fetchResultsByBarcodes(
        serverlessUrl,
        barcodesToHydrate,
      );

      const convertedBooks = await prepareBooksForCropSave(
        serverlessUrl,
        hydratedBooks.length > 0 ? hydratedBooks : [item],
      );

      const today = new Date().toISOString().split("T")[0];
      const gardenId = activeGardenId ?? "Demo";
      const cropName = `Title - ${rawTitle.trim()} - ${today}`;

      const newCrop = await createAndLoadCrop(
        gardenId,
        cropName,
        undefined,
        "Display",
        convertedBooks,
      );

      onClose();

      navigation.navigate("Harvest", {
        cropId: newCrop.id,
        clearFilters: true,
      });
    } catch (error) {
      console.error("[BookEditor] Failed to create title crop:", error);
      Alert.alert(
        "Crop Creation Failed",
        error instanceof Error ? error.message : "Could not create crop.",
      );
    } finally {
      setIsCreatingTitleCrop(false);
    }
  };

  const handleCreateAuthorCrop = async () => {
    const rawAuthor =
      editedItem?.Author || editedItem?.humeLibraryData?.catalog_author;
    if (!rawAuthor?.trim() || !serverlessUrl) {
      Alert.alert("No Author", "Cannot create crop without an author.");
      return;
    }

    try {
      setIsCreatingAuthorCrop(true);

      let barcodesToHydrate = authorBarcodes;
      if (barcodesToHydrate.length === 0) {
        const result = await fetchCheckoutHistoryByAuthor(serverlessUrl, {
          author: rawAuthor.trim(),
          detailed: true,
        });

        barcodesToHydrate = Array.from(
          new Set(
            (result.items || [])
              .map((b) => b.humeLibraryData?.item_barcode?.trim())
              .filter((b): b is string => Boolean(b)),
          ),
        );
        setAuthorBarcodes(barcodesToHydrate);
      }

      if (barcodesToHydrate.length === 0) {
        const itemBarcode = editedItem?.humeLibraryData?.item_barcode?.trim();
        if (itemBarcode) {
          barcodesToHydrate = [itemBarcode];
        }
      }

      if (barcodesToHydrate.length === 0) {
        Alert.alert(
          "No Items Found",
          "No item barcodes found to create a crop for this author.",
        );
        return;
      }

      const hydratedBooks = await fetchResultsByBarcodes(
        serverlessUrl,
        barcodesToHydrate,
      );

      const convertedBooks = await prepareBooksForCropSave(
        serverlessUrl,
        hydratedBooks.length > 0 ? hydratedBooks : [item],
      );

      const today = new Date().toISOString().split("T")[0];
      const gardenId = activeGardenId ?? "Demo";
      const cropName = `Author - ${rawAuthor.trim()} - ${today}`;

      const newCrop = await createAndLoadCrop(
        gardenId,
        cropName,
        undefined,
        "Display",
        convertedBooks,
      );

      onClose();

      navigation.navigate("Harvest", {
        cropId: newCrop.id,
        clearFilters: true,
      });
    } catch (error) {
      console.error("[BookEditor] Failed to create author crop:", error);
      Alert.alert(
        "Crop Creation Failed",
        error instanceof Error ? error.message : "Could not create crop.",
      );
    } finally {
      setIsCreatingAuthorCrop(false);
    }
  };

  useEffect(() => {
    if (item) {
      setEditedItem({
        ...item,
        openLibraryData: item.openLibraryData
          ? { ...item.openLibraryData }
          : {},
        humeLibraryData: item.humeLibraryData
          ? { ...item.humeLibraryData }
          : {},
      });
      savedNotesRef.current = item.notes ?? "";
    }
  }, [item]);

  useEffect(() => {
    setCoverLoadFailed(false);
  }, [editedItem?.CoverURL]);

  const persist = async (updated: Book) => {
    setEditedItem(updated);
    savedNotesRef.current = updated.notes ?? "";
    if (readOnly) return;
    try {
      await onSave(updated);
    } catch (error) {
      console.warn("[BookEditor] Failed to auto-save book:", error);
    }
  };

  const handleStatusChange = (newStatus: "Found" | "Missing") => {
    if (!editedItem) return;
    persist({
      ...editedItem,
      status: editedItem.status === newStatus ? undefined : newStatus,
      includeProcessing: true,
    });
  };

  const handleToggleProcessing = () => {
    if (!editedItem) return;
    persist({
      ...editedItem,
      includeProcessing: !editedItem.includeProcessing,
    });
  };

  const handleNotesChange = (text: string) => {
    if (!editedItem) return;
    setEditedItem({ ...editedItem, notes: text });
  };

  const flushNotes = async () => {
    if (!editedItem) return;
    if ((editedItem.notes ?? "") !== savedNotesRef.current) {
      await persist(editedItem);
    }
  };

  const handleClose = async () => {
    if (readOnly) {
      onClose();
      return;
    }
    await flushNotes();
    onClose();
  };

  const handleIsbnSelected = (isbn: string) => {
    if (!editedItem) return;
    persist({
      ...editedItem,
      openLibraryData: {
        ...(editedItem.openLibraryData || {}),
        Item_isbn: isbn,
      },
    });
  };

  const handleMetadataFetched = (
    bookUpdates: Partial<Book>,
    publicDataUpdates: Partial<PublicData>,
  ) => {
    if (!editedItem) return;
    persist({
      ...editedItem,
      ...bookUpdates,
      openLibraryData: {
        ...(editedItem.openLibraryData || {}),
        ...publicDataUpdates,
      },
    });
  };

  const handleOpenOnline = () => {
    const barcode = editedItem?.humeLibraryData?.item_barcode;
    if (!barcode) {
      Alert.alert("No barcode", "This item does not have a barcode.");
      return;
    }

    const portalBaseUrl = (selectedConfig?.dataPortalUrl || "").trim();
    const normalizedBaseUrl = portalBaseUrl.replace(/\/+$/, "");
    const url = normalizedBaseUrl
      ? `${normalizedBaseUrl}/?barcode=${encodeURIComponent(barcode)}`
      : `https://collection-paradise-dev-server.onrender.com/?barcode=${encodeURIComponent(barcode)}`;

    Linking.openURL(url).catch(() =>
      Alert.alert("Error", "Could not open the link."),
    );
  };

  const handleSearch = () => {
    const author =
      editedItem?.Author || editedItem?.humeLibraryData?.catalog_author || "";
    const title =
      editedItem?.Title || editedItem?.humeLibraryData?.catalog_title || "";
    if (!author && !title) {
      Alert.alert("No data", "This item has no author or title to search for.");
      return;
    }
    const query = [author, title].filter(Boolean).join(" ");
    const url = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
    Linking.openURL(url).catch(() =>
      Alert.alert("Error", "Could not open the search."),
    );
  };

  const handleCatalogue = () => {
    const barcode = editedItem?.humeLibraryData?.item_barcode;
    if (!barcode) {
      Alert.alert("No barcode", "This item does not have a barcode.");
      return;
    }

    const borrowBaseUrl = (selectedConfig?.borrowUrl || "").trim();
    if (!borrowBaseUrl) {
      Alert.alert(
        "No catalogue URL",
        "This tenant does not have a configured borrow/catalogue URL.",
      );
      return;
    }

    const normalizedBaseUrl = borrowBaseUrl.replace(/\/+$/, "");
    const url = `${normalizedBaseUrl}${encodeURIComponent(barcode)}`;

    Linking.openURL(url).catch(() =>
      Alert.alert("Error", "Could not open the catalogue."),
    );
  };

  if (!editedItem) return null;

  const hume = editedItem.humeLibraryData || {};
  const displayTitle = editedItem.Title || hume.catalog_title || "Untitled";
  const displayAuthor =
    editedItem.Author || hume.catalog_author || "Unknown author";
  const barcode = hume.item_barcode?.trim();
  const hasSearchTerms = Boolean(
    (
      editedItem.Author ||
      hume.catalog_author ||
      editedItem.Title ||
      hume.catalog_title
    )?.trim(),
  );
  const canOpenCatalogue = Boolean(
    barcode && (selectedConfig?.borrowUrl || "").trim(),
  );
  const coverUri = applyCoverImageSizeToUrl(
    toSecureImageUrl(editedItem.CoverURL),
    preferredCoverImageSize,
  );

  const titlePresenceAvailability = editedItem.titlePresence?.availability;
  const availabilityEntries = titlePresenceAvailability ?? [];
  const titlePresenceIsOnlyCopy = getTitlePresenceIsOnlyCopy(
    titlePresenceAvailability,
  );
  const onlyCopyValue =
    titlePresenceIsOnlyCopy === undefined
      ? "Unknown"
      : titlePresenceIsOnlyCopy
        ? "Yes"
        : "No";

  const presenceAvailabilityNode = (
    <View style={themedStyles.titlePresenceContent}>
      {editedItem.titlePresence ? (
        <>
          <Text style={themedStyles.presenceGroupTitle}>
            Availability by library
          </Text>
          {availabilityEntries.length > 0 ? (
            availabilityEntries.map((entry, index) => (
              <BookInfoRow
                key={`${entry.libraryCode}-${index}`}
                label={entry.libraryCode}
                value={`${entry.available} available · ${entry.onLoan} on loan`}
              />
            ))
          ) : (
            <Text style={themedStyles.presenceEmptyText}>
              No availability information available.
            </Text>
          )}
        </>
      ) : (
        <Text style={themedStyles.presenceEmptyText}>
          No title presence information available.
        </Text>
      )}
      <BookInfoRow label="Only Copy" value={onlyCopyValue} />
    </View>
  );

  const libraryNode = (
    <CollapsibleSection
      title="Library Data"
      expanded={showHumeLibraryData}
      onToggle={() => setShowHumeLibraryData(!showHumeLibraryData)}
      action={{
        label: "Barcode",
        icon: "open-outline",
        onPress: handleOpenOnline,
        disabled: !barcode,
      }}
      colours={colours}
      themedStyles={themedStyles}
    >
      {presenceAvailabilityNode}
      <LibraryDataSection item={editedItem} />
    </CollapsibleSection>
  );

  const presenceCheckoutTotalsNode = (
    <View style={themedStyles.titlePresenceContent}>
      <Text style={themedStyles.presenceGroupTitle}>
        Checkout totals by location
      </Text>
      <View style={themedStyles.renewalCheckboxRow}>
        <TouchableOpacity
          style={themedStyles.renewalCheckbox}
          onPress={() => setShowRenewals(!showRenewals)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: showRenewals }}
          accessibilityLabel="Show renewals"
        >
          <Text style={themedStyles.renewalCheckboxGlyph}>
            {showRenewals ? "☑" : "☐"}
          </Text>
          <Text style={themedStyles.renewalCheckboxText}>Show renewals</Text>
        </TouchableOpacity>
      </View>
      {editedItem.titlePresence ? (
        editedItem.titlePresence.checkoutHistory.length > 0 ? (
          <View>
            <View style={themedStyles.totalsRow}>
              <Text
                style={[themedStyles.totalsLocationCell, themedStyles.totalsHeaderText]}
              >
                Location
              </Text>
              <Text
                style={[themedStyles.totalsValueCell, themedStyles.totalsHeaderText]}
              >
                Checkouts
              </Text>
              <Text
                style={[
                  themedStyles.totalsValueCell,
                  themedStyles.totalsHeaderText,
                  !showRenewals && themedStyles.totalsMuted,
                ]}
              >
                Renewals
              </Text>
            </View>
            {editedItem.titlePresence.checkoutHistory.map((entry, index) => {
              const renewals = entry.renewals ?? 0;
              const checkouts = entry.charges ?? entry.count - renewals;
              return (
                <View
                  key={`${entry.location}-${index}`}
                  style={themedStyles.totalsRow}
                >
                  <Text
                    style={[themedStyles.totalsLocationCell, themedStyles.totalsText]}
                  >
                    {entry.location}
                  </Text>
                  <Text
                    style={[themedStyles.totalsValueCell, themedStyles.totalsText]}
                  >
                    {checkouts}
                  </Text>
                  <Text
                    style={[
                      themedStyles.totalsValueCell,
                      themedStyles.totalsText,
                      !showRenewals && themedStyles.totalsMuted,
                    ]}
                  >
                    {renewals}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : (
          <Text style={themedStyles.presenceEmptyText}>
            No checkout totals available.
          </Text>
        )
      ) : (
        <Text style={themedStyles.presenceEmptyText}>
          No title presence information available.
        </Text>
      )}
    </View>
  );

  const chartsNode = (
    <View style={isWide ? undefined : themedStyles.historyBody}>
      {presenceCheckoutTotalsNode}
      <BookCheckoutLocationChart
        title="Item Checkout History"
        showRenewals={showRenewals}
        checkoutHistory={editedItem.checkoutHistory}
        barcode={barcode}
        isLoadingHistory={isLoadingHistory}
        loadingText="Loading item checkout history…"
        fetchButtonLabel="Load item history"
        emptyMessage={
          barcode
            ? "No checkout history recorded for this barcode."
            : "No barcode available to fetch item checkout history."
        }
        onFetchHistory={handleFetchHistory}
      />
      <BookCheckoutLocationChart
        title="Title Checkout History"
        showRenewals={showRenewals}
        checkoutHistory={editedItem.titleCheckoutHistory}
        totalItems={editedItem.titleCheckoutTotalItems}
        canFetch={Boolean((editedItem.Title || hume.catalog_title)?.trim())}
        isLoadingHistory={isLoadingTitleHistory}
        loadingText="Loading title checkout history…"
        fetchButtonLabel="Load title history"
        emptyMessage={
          (editedItem.Title || hume.catalog_title)?.trim()
            ? "No checkout history recorded for this title across copies."
            : "No title available to fetch checkout history."
        }
        onFetchHistory={handleFetchTitleHistory}
        onCreateCrop={readOnly ? undefined : handleCreateTitleCrop}
        isCreatingCrop={!readOnly && isCreatingTitleCrop}
        createCropButtonLabel="Create as crop"
      />
      <BookCheckoutLocationChart
        title="Author Checkout History"
        showRenewals={showRenewals}
        checkoutHistory={editedItem.authorCheckoutHistory}
        totalItems={editedItem.authorCheckoutTotalItems}
        canFetch={Boolean((editedItem.Author || hume.catalog_author)?.trim())}
        isLoadingHistory={isLoadingAuthorHistory}
        loadingText="Loading author checkout history…"
        fetchButtonLabel="Load author history"
        emptyMessage={
          (editedItem.Author || hume.catalog_author)?.trim()
            ? "No checkout history recorded for this author across titles."
            : "No author available to fetch checkout history."
        }
        onFetchHistory={handleFetchAuthorHistory}
        onCreateCrop={readOnly ? undefined : handleCreateAuthorCrop}
        isCreatingCrop={!readOnly && isCreatingAuthorCrop}
        createCropButtonLabel="Create as crop"
      />
    </View>
  );

  const historyNode = (
    <CollapsibleSection
      title="Checkout History"
      subtitle="Item, title, author & title presence"
      expanded={showHistory}
      onToggle={() => setShowHistory(!showHistory)}
      colours={colours}
      themedStyles={themedStyles}
    >
      {chartsNode}
    </CollapsibleSection>
  );

  const publicNode = (
    <CollapsibleSection
      title="Public Data"
      expanded={showOpenLibraryData}
      onToggle={() => setShowOpenLibraryData(!showOpenLibraryData)}
      colours={colours}
      themedStyles={themedStyles}
    >
      <PublicDataSection
        item={editedItem}
        onIsbnSelected={handleIsbnSelected}
        onMetadataFetched={handleMetadataFetched}
      />
    </CollapsibleSection>
  );

  const reviewNode = (
    <View style={themedStyles.reviewCard}>
      <View style={themedStyles.reviewRow}>
        <ButtonGroup style={themedStyles.segmented}>
          {(["Found", "Missing"] as const).map((status) => {
            const active = editedItem.status === status;
            return (
              <Chip
                key={status}
                label={status}
                icon={
                  status === "Found"
                    ? "checkmark-circle-outline"
                    : "alert-circle-outline"
                }
                selected={active}
                tone={status === "Found" ? "tertiary" : "warning"}
                size="sm"
                onPress={() => handleStatusChange(status)}
                style={{ flex: 1 }}
              />
            );
          })}
        </ButtonGroup>
        <TouchableOpacity
          style={themedStyles.processingToggle}
          onPress={handleToggleProcessing}
          activeOpacity={0.7}
        >
          <View
            style={[
              themedStyles.checkbox,
              editedItem.includeProcessing && themedStyles.checkboxChecked,
            ]}
          >
            {editedItem.includeProcessing && (
              <Ionicons
                name="checkmark"
                size={12}
                color={colours.panelBackground}
              />
            )}
          </View>
          <Text style={themedStyles.processingText}>Selected</Text>
        </TouchableOpacity>
      </View>
      <TextInput
        style={themedStyles.notesInput}
        value={editedItem.notes || ""}
        onChangeText={handleNotesChange}
        onBlur={flushNotes}
        placeholder="Add notes…"
        placeholderTextColor={colours.idleText}
        multiline
      />
    </View>
  );

  const handleAddToExclusionList = async (duration: ExclusionDuration) => {
    setShowExclusionDurationPicker(false);
    if (!barcode || !serverlessUrl) return;
    try {
      setIsAddingToExclusionList(true);
      const result = await addToExclusionList(serverlessUrl, barcode, duration);
      setExclusionListBarcode(result.row.barcode);
      setExclusionListNotice(
        result.status === "exists"
          ? "Already on ignore list"
          : `Added to ignore list ${EXCLUSION_DURATION_NOTICE[duration]}`,
      );
    } catch (error) {
      Alert.alert(
        "Could not add to ignore list",
        error instanceof Error ? error.message : "Unknown error",
      );
    } finally {
      setIsAddingToExclusionList(false);
    }
  };

  const actionsNode = (
    <View
      style={
        isWide ? themedStyles.headerActionRow : themedStyles.quickActionRow
      }
    >
      <Button
        label="Search web"
        icon="search-outline"
        variant="neutral"
        size="sm"
        style={
          isWide ? themedStyles.quickActionCompact : themedStyles.quickAction
        }
        onPress={handleSearch}
        disabled={!hasSearchTerms}
      />
      <Button
        label="Catalogue"
        icon="library-outline"
        variant="neutral"
        size="sm"
        style={
          isWide ? themedStyles.quickActionCompact : themedStyles.quickAction
        }
        onPress={handleCatalogue}
        disabled={!canOpenCatalogue}
      />
      <Button
        label={
          exclusionListBarcode !== null
            ? "Added to ignore list"
            : "Add to ignore list"
        }
        icon="ban-outline"
        variant="neutral"
        size="sm"
        style={
          isWide ? themedStyles.quickActionCompact : themedStyles.quickAction
        }
        onPress={() => setShowExclusionDurationPicker(true)}
        loading={isAddingToExclusionList}
        disabled={
          !barcode ||
          !serverlessUrl ||
          exclusionListBarcode !== null
        }
      />
    </View>
  );

  const durationPickerNode = showExclusionDurationPicker ? (
    <View style={themedStyles.durationPickerBackdrop}>
      <View style={themedStyles.durationPickerCard}>
        <Text style={themedStyles.durationPickerTitle}>
          Ignore this title for how long?
        </Text>
        {EXCLUSION_DURATION_OPTIONS.map((option) => (
          <Button
            key={option.value}
            label={option.label}
            variant="neutral"
            size="sm"
            onPress={() => handleAddToExclusionList(option.value)}
          />
        ))}
        <Button
          label="Cancel"
          variant="ghost"
          size="sm"
          onPress={() => setShowExclusionDurationPicker(false)}
        />
      </View>
    </View>
  ) : null;

  const footerNode = (
    <View style={themedStyles.footer}>
      <Button
        label="Delete item"
        icon="trash-outline"
        variant="destructive"
        size="sm"
        onPress={async () => {
          await onDelete(bookIndex);
          onClose();
        }}
      />
    </View>
  );

  const readOnlyPublicDataNode = (
    <CollapsibleSection
      title="Public Data"
      expanded={showOpenLibraryData}
      onToggle={() => setShowOpenLibraryData(!showOpenLibraryData)}
      colours={colours}
      themedStyles={themedStyles}
    >
      <View style={themedStyles.titlePresenceContent}>
        <BookInfoRow
          label="ISBN"
          value={editedItem.openLibraryData?.Item_isbn}
          monospace
        />
        <BookInfoRow
          label="Publisher"
          value={editedItem.openLibraryData?.Publisher}
        />
        <BookInfoRow
          label="Published"
          value={editedItem.openLibraryData?.Published_Date}
        />
        <BookInfoRow
          label="Pages"
          value={editedItem.openLibraryData?.Page_Count}
        />
        {editedItem.openLibraryData?.Description ? (
          <Text style={themedStyles.presenceEmptyText}>
            {editedItem.openLibraryData.Description}
          </Text>
        ) : null}
      </View>
    </CollapsibleSection>
  );

  const dataLoadNoticeNode = isRetryingDataLoad ? (
    <View style={themedStyles.dataLoadNotice}>
      <ActivityIndicator size="small" color={colours.primary} />
      <Text style={themedStyles.dataLoadNoticeText}>
        Loading full item details...
      </Text>
    </View>
  ) : dataLoadError ? (
    <View style={themedStyles.dataLoadNotice}>
      <Text style={themedStyles.dataLoadNoticeText}>{dataLoadError}</Text>
      {onRetryDataLoad ? (
        <Button
          label="Retry loading details"
          icon="refresh-outline"
          variant="neutral"
          size="sm"
          onPress={onRetryDataLoad}
        />
      ) : null}
    </View>
  ) : null;

  const editorContent = (
    <>
      <View style={themedStyles.modalHeader}>
        <View style={themedStyles.headerMain}>
          {coverUri && !coverLoadFailed ? (
            <Image
              source={{ uri: coverUri }}
              style={[
                themedStyles.headerCover,
                isWide && themedStyles.headerCoverWide,
              ]}
              resizeMode="cover"
              onError={() => setCoverLoadFailed(true)}
            />
          ) : (
            <View
              style={[
                themedStyles.headerCover,
                isWide && themedStyles.headerCoverWide,
                themedStyles.headerNoCover,
              ]}
            >
              <Ionicons name="book-outline" size={22} color={colours.icon} />
            </View>
          )}
          <View style={themedStyles.headerText}>
            <Text style={themedStyles.modalTitle} numberOfLines={2}>
              {displayTitle}
            </Text>
            <Text style={themedStyles.modalAuthor} numberOfLines={1}>
              {displayAuthor}
            </Text>
            <View style={themedStyles.chipRow}>
              {hume.item_call_number ? (
                <View style={themedStyles.chip}>
                  <Text style={themedStyles.chipText} numberOfLines={1}>
                    {hume.item_call_number}
                  </Text>
                </View>
              ) : null}
              {barcode ? (
                <View style={themedStyles.chip}>
                  <Ionicons
                    name="barcode-outline"
                    size={12}
                    color={colours.idleText}
                  />
                  <Text style={themedStyles.chipText} numberOfLines={1}>
                    {barcode}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>
        {isWide && !readOnly ? (
          <View style={themedStyles.headerActions}>{actionsNode}</View>
        ) : null}
        <View style={themedStyles.headerCloseButton}>
          <IconButton
            icon="close"
            size="sm"
            variant="ghost"
            onPress={handleClose}
            accessibilityLabel="Close"
          />
        </View>
      </View>

      {readOnly && isWide ? (
        <View style={themedStyles.bodyRow}>
          <ScrollView
            style={themedStyles.leftColumn}
            contentContainerStyle={themedStyles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {dataLoadNoticeNode}
            {libraryNode}
            {readOnlyPublicDataNode}
            {actionsNode}
          </ScrollView>
          <ScrollView
            style={themedStyles.rightColumn}
            contentContainerStyle={themedStyles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            <View>
              <Text style={themedStyles.sectionTitleText}>
                Checkout History
              </Text>
              <Text style={themedStyles.sectionSubtitleText}>
                Item, title, author & title presence
              </Text>
            </View>
            {chartsNode}
          </ScrollView>
        </View>
      ) : readOnly ? (
        <ScrollView
          style={themedStyles.readOnlyScrollView}
          contentContainerStyle={themedStyles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {dataLoadNoticeNode}
          {libraryNode}
          {readOnlyPublicDataNode}
          <View>
            <Text style={themedStyles.sectionTitleText}>Checkout History</Text>
            <Text style={themedStyles.sectionSubtitleText}>
              Item, title, author & title presence
            </Text>
          </View>
          {chartsNode}
          {actionsNode}
        </ScrollView>
      ) : isWide ? (
        <View style={themedStyles.bodyRow}>
          <ScrollView
            style={themedStyles.leftColumn}
            contentContainerStyle={themedStyles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {libraryNode}
            {publicNode}
            {reviewNode}
            {footerNode}
          </ScrollView>
          <ScrollView
            style={themedStyles.rightColumn}
            contentContainerStyle={themedStyles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            <View>
              <Text style={themedStyles.sectionTitleText}>
                Checkout History
              </Text>
              <Text style={themedStyles.sectionSubtitleText}>
                Item, title, author & title presence
              </Text>
            </View>
            {chartsNode}
          </ScrollView>
        </View>
      ) : (
        <ScrollView
          style={themedStyles.scrollView}
          contentContainerStyle={themedStyles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {libraryNode}
          {historyNode}
          {publicNode}
          {reviewNode}
          {actionsNode}
          {footerNode}
        </ScrollView>
      )}
    </>
  );

  if (!visible) return null;

  if (presentation === "screen") {
    return (
      <SafeAreaView style={themedStyles.screenContainer}>
        <View
          style={[
            themedStyles.modalContent,
            isWide && themedStyles.modalContentWide,
            themedStyles.screenContent,
          ]}
        >
          {editorContent}
          {durationPickerNode}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <View
        style={[
          themedStyles.modalContainer,
          {
            paddingLeft: modalPadding.left,
            paddingRight: modalPadding.right,
            paddingTop: modalPadding.top,
            paddingBottom: modalPadding.bottom,
          },
        ]}
      >
        <View
          style={[
            themedStyles.modalContent,
            isWide && themedStyles.modalContentWide,
            {
              width: Math.min(modalAvailableWidth, isWide ? 1120 : 560),
              maxHeight: modalAvailableHeight,
            },
            (isWide || readOnly) && {
              height: isWide
                ? modalAvailableHeight
                : modalAvailableHeight * 0.9,
            },
          ]}
        >
          {editorContent}
        </View>
        {durationPickerNode}
        <RefreshToast message={exclusionListNotice} />
      </View>
    </Modal>
  );
};

const WIDE_BREAKPOINT = 900;

const EXCLUSION_DURATION_OPTIONS: {
  value: ExclusionDuration;
  label: string;
}[] = [
  { value: "week", label: "1 week" },
  { value: "month", label: "1 month" },
  { value: "year", label: "1 year" },
  { value: "permanent", label: "Permanently" },
];

const EXCLUSION_DURATION_NOTICE: Record<ExclusionDuration, string> = {
  week: "for 1 week",
  month: "for 1 month",
  year: "for 1 year",
  permanent: "permanently",
};

type SectionAction = {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  disabled?: boolean;
};

const CollapsibleSection = ({
  title,
  subtitle,
  expanded,
  onToggle,
  action,
  colours,
  themedStyles,
  children,
}: {
  title: string;
  subtitle?: string;
  expanded: boolean;
  onToggle: () => void;
  action?: SectionAction;
  colours: typeof lightColours;
  themedStyles: ReturnType<typeof styles>;
  children: React.ReactNode;
}) => (
  <View style={themedStyles.sectionCard}>
    <TouchableOpacity
      style={[
        themedStyles.sectionHeader,
        expanded && themedStyles.sectionHeaderExpanded,
      ]}
      onPress={onToggle}
      activeOpacity={0.7}
    >
      <View style={themedStyles.sectionTitle}>
        <Text style={themedStyles.sectionTitleText}>{title}</Text>
        {subtitle ? (
          <Text style={themedStyles.sectionSubtitleText}>{subtitle}</Text>
        ) : null}
      </View>
      {action && (
        <TouchableOpacity
          style={[
            themedStyles.sectionAction,
            action.disabled && themedStyles.disabled,
          ]}
          onPress={action.onPress}
          disabled={action.disabled}
        >
          <Text style={themedStyles.sectionActionText}>{action.label}</Text>
          <Ionicons name={action.icon} size={13} color={colours.text} />
        </TouchableOpacity>
      )}
      <Ionicons
        name={expanded ? "chevron-up" : "chevron-down"}
        size={20}
        color={colours.idleText}
      />
    </TouchableOpacity>
    {expanded && children}
  </View>
);

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    modalContainer: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "center",
      alignItems: "center",
      padding: 16,
    },
    durationPickerBackdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "center",
      alignItems: "center",
      padding: 16,
      zIndex: 10,
    },
    durationPickerCard: {
      width: "100%",
      maxWidth: 320,
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 1,
      borderRadius: 16,
      padding: 16,
      gap: 8,
    },
    durationPickerTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 4,
    },
    modalContent: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 1,
      borderRadius: 16,
      width: "100%",
      maxWidth: 560,
      maxHeight: "90%",
      overflow: "hidden",
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.2,
            shadowRadius: 8,
            elevation: 8,
          }
        : null),
    },
    screenContainer: {
      flex: 1,
      backgroundColor: colours.panelBackground,
    },
    screenContent: {
      flex: 1,
      width: "100%",
      maxWidth: undefined,
      maxHeight: undefined,
      height: "100%",
      borderRadius: 0,
      borderWidth: 0,
    },
    renewalCheckboxRow: {
      flexDirection: "row",
      marginBottom: 6,
    },
    renewalCheckbox: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    renewalCheckboxGlyph: {
      fontSize: 16,
      color: colours.text,
    },
    renewalCheckboxText: {
      fontSize: 12,
      color: colours.text,
    },
    totalsRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 6,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    totalsLocationCell: {
      flex: 2,
      minWidth: 0,
    },
    totalsValueCell: {
      flex: 1,
      textAlign: "right",
    },
    totalsHeaderText: {
      fontSize: 11,
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 0.6,
      color: colours.idleText,
    },
    totalsText: {
      fontSize: 13,
      color: colours.text,
    },
    totalsMuted: {
      opacity: 0.4,
    },
    modalHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      padding: 14,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    headerMain: {
      flex: 1,
      minWidth: 0,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    headerActions: {
      flexShrink: 0,
      width: 252,
    },
    headerCloseButton: {
      flexShrink: 0,
    },
    modalContentWide: {
      maxWidth: 1120,
    },
    headerCoverWide: {
      width: 64,
      height: 96,
    },
    headerActionRow: {
      flexDirection: "row",
      flexWrap: "nowrap",
      alignItems: "center",
      gap: 8,
    },
    quickActionCompact: {
      flex: 1,
      minWidth: 0,
    },
    bodyRow: {
      flex: 1,
      flexDirection: "row",
      alignItems: "stretch",
    },
    leftColumn: {
      flex: 0.38,
      minWidth: 260,
      maxWidth: 420,
      borderRightWidth: 1,
      borderRightColor: colours.border,
    },
    rightColumn: {
      flex: 0.62,
      minWidth: 0,
    },
    headerCover: {
      width: 56,
      height: 84,
      borderRadius: 4,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colours.border,
    },
    headerNoCover: {
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colours.background,
    },
    headerText: {
      flex: 1,
      minWidth: 0,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: "700",
      lineHeight: 23,
      color: colours.text,
    },
    modalAuthor: {
      fontSize: 14,
      color: colours.idleText,
      marginTop: 2,
    },
    chipRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6,
      marginTop: 8,
    },
    chip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 10,
      backgroundColor: colours.background,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colours.border,
      maxWidth: "100%",
    },
    chipText: {
      fontSize: 11,
      fontWeight: "500",
      color: colours.text,
    },
    scrollView: {
      flexGrow: 0,
    },
    readOnlyScrollView: {
      flex: 1,
    },
    dataLoadNotice: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 10,
      padding: 12,
      gap: 8,
      backgroundColor: colours.background,
    },
    dataLoadNoticeText: {
      fontSize: 13,
      lineHeight: 18,
      color: colours.text,
    },
    scrollContent: {
      padding: 14,
      gap: 10,
    },
    quickActionRow: {
      flexDirection: "row",
      gap: 8,
    },
    quickAction: {
      flex: 1,
    },
    disabled: {
      opacity: 0.4,
    },
    reviewCard: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 10,
      padding: 10,
      gap: 10,
    },
    reviewRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    segmented: {
      flex: 1,
      flexDirection: "row",
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      overflow: "hidden",
    },
    processingToggle: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingVertical: 6,
    },
    checkbox: {
      width: 18,
      height: 18,
      borderRadius: 9,
      borderWidth: 2,
      borderColor: colours.border,
      alignItems: "center",
      justifyContent: "center",
    },
    checkboxChecked: {
      backgroundColor: colours.text,
      borderColor: colours.text,
    },
    processingText: {
      fontSize: 13,
      color: colours.text,
    },
    notesInput: {
      minHeight: 44,
      maxHeight: 120,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 8,
      fontSize: 14,
      color: colours.text,
      backgroundColor: colours.background,
      textAlignVertical: "top",
    },
    sectionCard: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 10,
      overflow: "hidden",
    },
    sectionHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingVertical: 10,
      paddingHorizontal: 12,
    },
    sectionHeaderExpanded: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colours.border,
    },
    sectionTitle: {
      flex: 1,
    },
    sectionTitleText: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.text,
    },
    sectionSubtitleText: {
      fontSize: 11,
      color: colours.idleText,
      marginTop: 1,
    },
    sectionAction: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colours.border,
    },
    sectionActionText: {
      fontSize: 12,
      fontWeight: "600",
      color: colours.text,
    },
    historyBody: {
      padding: 10,
    },
    titlePresenceContent: {
      paddingHorizontal: 12,
      paddingBottom: 8,
    },
    presenceGroupTitle: {
      fontSize: 11,
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 0.6,
      color: colours.idleText,
      marginTop: 10,
      marginBottom: 2,
    },
    presenceEmptyText: {
      fontSize: 12,
      color: colours.idleText,
      paddingVertical: 6,
    },
    footer: {
      flexDirection: "row",
      paddingTop: 4,
    },
  });

export default BookEditor;
