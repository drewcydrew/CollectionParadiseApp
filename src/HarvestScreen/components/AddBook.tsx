import { useState, useEffect, useCallback, useMemo } from "react";
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Alert,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  FlatList,
  ScrollView,
} from "react-native";
import { AntDesign, Ionicons } from "@expo/vector-icons";
import { Book } from "../../types/types";
import { fetchResultsLite, fetchResultsByBarcodes } from "../../api/results";
import { applyCoverImageSizeToUrl } from "../../api/coverImageUrl";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import LibraryCollectionSelector from "../../components/LibraryCollectionSelector";
import SearchForm from "./SearchForm";
import { useSettings } from "../../context/EndpointSettings";
import { usePreferences } from "../../context/CultivatePreferences";

interface AddBookProps {
  addBook: (books: Book | Book[]) => void; // Remove the optional parameter and undefined
  onClose?: () => void; // Add onClose prop
}

const AddBook: React.FC<AddBookProps> = ({ addBook, onClose }) => {
  const { colours, preferredCoverImageSize } = useTheme();
  const themedStyles = styles(colours);
  const { serverlessUrl } = useSettings();
  const { getAnalyzeDefaults } = usePreferences();
  const analyzeDefaults = getAnalyzeDefaults();

  // Modal is visible by default since component is only rendered when needed
  const [modalVisible, setModalVisible] = useState(true);
  const [searchQuery, setSearchQuery] = useState({
    author: "",
    title: "",
    subject: "",
  });
  const [searchResults, setSearchResults] = useState<Book[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isAddingBooks, setIsAddingBooks] = useState(false);
  const [isLimited, setIsLimited] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [ignoreDuplicates, setIgnoreDuplicates] = useState(false);
  const [combineDuplicates, setCombineDuplicates] = useState(false);

  // Add state for library/collection selection - initialized from shared analyze defaults
  const [libraryCode, setLibraryCodeState] = useState<string | string[]>(
    analyzeDefaults?.libraryCode || ["ALL_LIBRARIES"],
  );
  const [collectionCode, setCollectionCodeState] = useState<string | string[]>(
    analyzeDefaults?.collectionCode || ["ALL"],
  );
  const stableBisacCode = useMemo<string[]>(() => ["ALL_BISAC"], []);
  const stableGeoCode = useMemo<string[]>(() => ["ALL_GEO"], []);
  // NEW: Add bypass state tracking
  const [isLibraryCollectionBypassed, setIsLibraryCollectionBypassed] =
    useState(false);

  // Replace single book with a collection of selected books
  const [selectedBooks, setSelectedBooks] = useState<Book[]>([]);
  const [sortBy, setSortBy] = useState<"title" | "author" | "barcode">("title");
  const [sortOrder, setSortOrder] = useState<"ASC" | "DESC">("ASC");

  const dedupeByExactAuthorAndTitle = (results: Book[]): Book[] => {
    const seen = new Set<string>();
    const unique: Book[] = [];
    for (const result of results) {
      const key = `${result.Author || ""}||${result.Title || ""}`;
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(result);
      }
    }
    return unique;
  };

  const getDuplicateKey = (result: Book): string =>
    `${result.Author || ""}||${result.Title || ""}`;

  const toDate = (value?: string): Date | null => {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  };

  const combineByExactAuthorAndTitle = (results: Book[]): Book[] => {
    const grouped = new Map<string, Book[]>();
    for (const result of results) {
      const key = getDuplicateKey(result);
      const existing = grouped.get(key);
      if (existing) {
        existing.push(result);
      } else {
        grouped.set(key, [result]);
      }
    }

    const combined: Book[] = [];
    grouped.forEach((group) => {
      const first = group[0];
      const selectedBarcode =
        group.find((b) => !!b.humeLibraryData?.item_barcode)?.humeLibraryData
          ?.item_barcode || first.humeLibraryData?.item_barcode;

      let latestActivityDate: Date | null = null;
      for (const item of group) {
        const activity = toDate(item.humeLibraryData?.item_last_activity_date);
        if (
          activity &&
          (!latestActivityDate || activity > latestActivityDate)
        ) {
          latestActivityDate = activity;
        }
      }

      combined.push({
        ...first,
        humeLibraryData: first.humeLibraryData
          ? {
              ...first.humeLibraryData,
              item_barcode: selectedBarcode,
              item_last_activity_date:
                latestActivityDate?.toISOString().split("T")[0] ||
                first.humeLibraryData.item_last_activity_date,
            }
          : first.humeLibraryData,
      });
    });
    return combined;
  };

  const visibleSearchResults = useMemo(() => {
    let results: Book[] = searchResults;
    if (combineDuplicates) {
      results = combineByExactAuthorAndTitle(searchResults);
    } else if (ignoreDuplicates) {
      results = dedupeByExactAuthorAndTitle(searchResults);
    }
    return [...results].sort((a, b) => {
      let aVal = "";
      let bVal = "";
      if (sortBy === "author") {
        aVal = (a.Author || "").toLowerCase();
        bVal = (b.Author || "").toLowerCase();
      } else if (sortBy === "barcode") {
        aVal = (a.humeLibraryData?.item_barcode || "").toLowerCase();
        bVal = (b.humeLibraryData?.item_barcode || "").toLowerCase();
      } else {
        aVal = (a.Title || "").toLowerCase();
        bVal = (b.Title || "").toLowerCase();
      }
      const cmp = aVal.localeCompare(bVal);
      return sortOrder === "ASC" ? cmp : -cmp;
    });
  }, [ignoreDuplicates, combineDuplicates, searchResults, sortBy, sortOrder]);

  const hiddenDuplicateCount = useMemo(
    () => Math.max(0, searchResults.length - visibleSearchResults.length),
    [searchResults.length, visibleSearchResults.length],
  );

  const getSelectionIdFromBook = (book: Book): string =>
    book.humeLibraryData?.item_barcode || `${book.Title}-${book.Author}`;

  const selectedBookIdSet = useMemo(
    () => new Set(selectedBooks.map(getSelectionIdFromBook)),
    [selectedBooks],
  );

  const setLibraryCode = (code: string | string[]) => {
    setLibraryCodeState(code);
  };

  const setCollectionCode = (code: string | string[]) => {
    setCollectionCodeState(code);
  };

  const handleLibraryCollectionBypassChange = (
    bypassActive: boolean,
    _searchLibraryCode: string | string[],
    _searchCollectionCode: string | string[],
  ) => {
    setIsLibraryCollectionBypassed(bypassActive);
  };

  // Client-side sort — no re-fetch needed
  const handleSortChange = (newSortBy: "title" | "author" | "barcode") => {
    if (newSortBy === sortBy) {
      setSortOrder((prev) => (prev === "ASC" ? "DESC" : "ASC"));
    } else {
      setSortBy(newSortBy);
      setSortOrder("ASC");
    }
  };

  const handleAddBooks = async () => {
    if (selectedBooks.length === 0) {
      Alert.alert(
        "No Books Selected",
        "Please select at least one book to add.",
      );
      return;
    }

    const barcodes = selectedBooks
      .map((b) => b.humeLibraryData?.item_barcode?.trim())
      .filter((b): b is string => Boolean(b));

    if (barcodes.length === 0) {
      // No barcodes available — add as-is (shouldn't normally happen)
      addBook(selectedBooks);
      if (Platform.OS === "web") {
        alert(`${selectedBooks.length} book(s) have been added successfully.`);
        resetAndClose();
      } else {
        Alert.alert(
          "Books Added",
          `${selectedBooks.length} book(s) have been added successfully.`,
          [{ text: "OK", onPress: resetAndClose }],
        );
      }
      return;
    }

    setIsAddingBooks(true);
    try {
      const fullBooks = await fetchResultsByBarcodes(serverlessUrl, barcodes);
      const booksWithCovers = fullBooks.map((book) => {
        const isbn = book.openLibraryData?.Item_isbn;
        const coverUrl = isbn
          ? applyCoverImageSizeToUrl(
              `${serverlessUrl}/coverimages?isbn=${encodeURIComponent(isbn)}`,
              preferredCoverImageSize,
            )
          : undefined;
        return coverUrl && !book.CoverURL
          ? { ...book, CoverURL: coverUrl, dataSource: "syndetics" as const }
          : book;
      });
      addBook(booksWithCovers);
      if (Platform.OS === "web") {
        alert(
          `${booksWithCovers.length} book(s) have been added successfully.`,
        );
        resetAndClose();
      } else {
        Alert.alert(
          "Books Added",
          `${booksWithCovers.length} book(s) have been added successfully.`,
          [{ text: "OK", onPress: resetAndClose }],
        );
      }
    } catch (error: any) {
      Alert.alert("Error", error.message || "Failed to fetch full book data.");
      console.error("handleAddBooks error:", error);
    } finally {
      setIsAddingBooks(false);
    }
  };

  const resetAndClose = () => {
    // Clear all state first
    setSelectedBooks([]);
    setSearchQuery({ author: "", title: "", subject: "" });
    setShowResults(false);
    setSearchResults([]);
    setSortBy("title");
    setSortOrder("ASC");
    setIgnoreDuplicates(false);
    setCombineDuplicates(false);
    setIsLimited(false);
    setIsAddingBooks(false);

    // Close modal and notify parent
    setModalVisible(false);

    // Use setTimeout to ensure state changes are processed before calling onClose
    setTimeout(() => {
      if (onClose) {
        onClose();
      }
    }, 100);
  };

  const handleCancel = () => {
    if (selectedBooks.length > 0) {
      if (Platform.OS === "web") {
        if (
          confirm(
            `You have ${selectedBooks.length} book(s) selected but not yet added. Are you sure you want to close?`,
          )
        ) {
          resetAndClose();
        }
      } else {
        Alert.alert(
          "Discard Selection?",
          `You have ${selectedBooks.length} book(s) selected but not yet added. Are you sure you want to close?`,
          [
            { text: "Cancel", style: "cancel" },
            { text: "Discard", onPress: resetAndClose },
          ],
        );
      }
    } else {
      resetAndClose();
    }
  };

  const handleSearch = async () => {
    if (isSearching) return;

    setIsSearching(true);
    setShowResults(false);
    setIsLimited(false);

    try {
      const libCode = isLibraryCollectionBypassed
        ? undefined
        : Array.isArray(libraryCode)
          ? libraryCode.join(",") || undefined
          : libraryCode || undefined;

      const colCode = isLibraryCollectionBypassed
        ? undefined
        : Array.isArray(collectionCode)
          ? collectionCode.join(",") || undefined
          : collectionCode || undefined;

      const { items, isLimited: limited } = await fetchResultsLite(
        serverlessUrl,
        {
          mode: "weeding",
          libraryCode: libCode,
          collectionCode: colCode,
          author: searchQuery.author || undefined,
          title: searchQuery.title || undefined,
          subject: searchQuery.subject || undefined,
        },
      );

      setSearchResults(items);
      setIsLimited(limited);
      setShowResults(true);
    } catch (error: any) {
      Alert.alert(
        "Search Error",
        error.message || "Failed to search for books",
      );
      console.error("Search error:", error);
    } finally {
      setIsSearching(false);
    }
  };

  const toggleBookSelection = (book: Book) => {
    const bookId = getSelectionIdFromBook(book);
    setSelectedBooks((prevSelectedBooks) => {
      const isAlreadySelected = prevSelectedBooks.some(
        (selectedBook) => getSelectionIdFromBook(selectedBook) === bookId,
      );
      if (isAlreadySelected) {
        return prevSelectedBooks.filter(
          (selectedBook) => getSelectionIdFromBook(selectedBook) !== bookId,
        );
      }
      return [...prevSelectedBooks, book];
    });
  };

  const isBookSelected = useCallback(
    (book: Book) => selectedBookIdSet.has(getSelectionIdFromBook(book)),
    [selectedBookIdSet],
  );

  const removeSelectedBook = (bookToRemove: Book) => {
    const targetId = getSelectionIdFromBook(bookToRemove);

    setSelectedBooks((prev) =>
      prev.filter((selectedBook) => {
        const selectedId = getSelectionIdFromBook(selectedBook);
        return selectedId !== targetId;
      }),
    );
  };

  // Select all visible results
  const handleSelectAll = () => {
    setSelectedBooks([...visibleSearchResults]);
  };

  // Deselect all results
  const handleDeselectAll = () => {
    setSelectedBooks([]);
  };

  // Check if all visible results are selected
  const areAllSelected = () => {
    if (visibleSearchResults.length === 0) return false;
    return visibleSearchResults.every((book) =>
      selectedBookIdSet.has(getSelectionIdFromBook(book)),
    );
  };

  const renderSearchResultItem = useCallback(
    ({ item }: { item: Book }) => {
      const selected = isBookSelected(item);
      const status = item.humeLibraryData?.item_status;
      const lastActivity = item.humeLibraryData?.item_last_activity_date
        ? new Date(
            item.humeLibraryData.item_last_activity_date,
          ).toLocaleDateString()
        : "No activity data";

      return (
        <TouchableOpacity
          style={[
            themedStyles.resultItem,
            selected && themedStyles.resultItemSelected,
          ]}
          onPress={() => toggleBookSelection(item)}
        >
          <View style={themedStyles.resultContent}>
            <View style={themedStyles.resultTextContainer}>
              <Text style={themedStyles.resultTitle}>
                {item.Title || "Untitled"}
              </Text>
              {item.Author && (
                <Text style={themedStyles.resultAuthor}>by {item.Author}</Text>
              )}
              {item.humeLibraryData?.item_barcode && (
                <Text style={themedStyles.resultCallNumber}>
                  Barcode: {item.humeLibraryData.item_barcode}
                </Text>
              )}
              <View style={themedStyles.resultMetadata}>
                {status && (
                  <Text style={themedStyles.resultCheckouts}>{status}</Text>
                )}
                <Text style={themedStyles.resultLastActivity}>
                  Last activity: {lastActivity}
                </Text>
              </View>
            </View>
            <View style={themedStyles.selectionIndicator}>
              {selected ? (
                <Ionicons
                  name="checkmark-circle"
                  size={24}
                  color={colours.text}
                />
              ) : (
                <Ionicons
                  name="ellipse-outline"
                  size={24}
                  color={colours.text}
                />
              )}
            </View>
          </View>
        </TouchableOpacity>
      );
    },
    [colours.text, isBookSelected, themedStyles],
  );

  const keyExtractor = useCallback(
    (item: Book, index: number) =>
      item.humeLibraryData?.item_barcode || `result-${index}`,
    [],
  );

  return (
    <Modal
      animationType={Platform.OS === "web" ? "fade" : "slide"}
      transparent={true}
      visible={modalVisible}
      onRequestClose={handleCancel}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={themedStyles.centeredView}
      >
        <View style={themedStyles.modalView}>
          {/* Modal Header with X button */}
          <View style={themedStyles.modalHeader}>
            <Text style={themedStyles.modalTitle}>Add Books</Text>
            <TouchableOpacity
              onPress={handleCancel}
              style={themedStyles.closeButton}
            >
              <Ionicons name="close" size={24} color={colours.text} />
            </TouchableOpacity>
          </View>

          {/* Selection stats header */}
          {selectedBooks.length > 0 && (
            <View style={themedStyles.sessionInfo}>
              <Text style={themedStyles.sessionText}>
                {selectedBooks.length} book(s) selected
              </Text>
            </View>
          )}

          {showResults ? (
            <FlatList
              ListHeaderComponent={
                <>
                  <SearchForm
                    searchQuery={searchQuery}
                    setSearchQuery={setSearchQuery}
                    handleSearch={handleSearch}
                    isSearching={isSearching}
                    LibrarySelector={
                      <LibraryCollectionSelector
                        libraryCode={libraryCode}
                        collectionCode={collectionCode}
                        onLibraryChange={setLibraryCode}
                        onCollectionChange={setCollectionCode}
                        onBypassChange={handleLibraryCollectionBypassChange}
                        bisacCode={stableBisacCode}
                        geoCode={stableGeoCode}
                      />
                    }
                  />
                  <Text style={themedStyles.resultsTitle}>
                    {visibleSearchResults.length === 0
                      ? "No books found"
                      : combineDuplicates
                        ? `Showing ${visibleSearchResults.length} combined results (${hiddenDuplicateCount} duplicates merged) - tap to select`
                        : ignoreDuplicates
                          ? `Showing ${visibleSearchResults.length} results (${hiddenDuplicateCount} duplicates hidden) - tap to select`
                          : `Showing ${visibleSearchResults.length} results - tap to select`}
                  </Text>

                  {isLimited && (
                    <View style={themedStyles.limitedBanner}>
                      <Ionicons
                        name="warning-outline"
                        size={16}
                        color={colours.text}
                      />
                      <Text style={themedStyles.limitedBannerText}>
                        Results are limited. Refine your search to see more.
                      </Text>
                    </View>
                  )}

                  {/* Sort controls with select all/deselect all - updated for subject search */}
                  {visibleSearchResults.length > 0 && (
                    <View style={themedStyles.sortControls}>
                      <TouchableOpacity
                        style={themedStyles.duplicateToggleButton}
                        onPress={() => {
                          setIgnoreDuplicates((prev) => {
                            const nextValue = !prev;
                            if (nextValue) {
                              setCombineDuplicates(false);
                            }
                            return nextValue;
                          });
                        }}
                        disabled={isSearching}
                      >
                        <Ionicons
                          name={
                            ignoreDuplicates
                              ? "checkbox-outline"
                              : "square-outline"
                          }
                          size={16}
                          color={colours.text}
                        />
                        <Text style={themedStyles.duplicateToggleText}>
                          Ignore duplicates
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={themedStyles.duplicateToggleButton}
                        onPress={() => {
                          setCombineDuplicates((prev) => {
                            const nextValue = !prev;
                            if (nextValue) {
                              setIgnoreDuplicates(false);
                            }
                            return nextValue;
                          });
                        }}
                        disabled={isSearching}
                      >
                        <Ionicons
                          name={
                            combineDuplicates
                              ? "checkbox-outline"
                              : "square-outline"
                          }
                          size={16}
                          color={colours.text}
                        />
                        <Text style={themedStyles.duplicateToggleText}>
                          Combine duplicates
                        </Text>
                      </TouchableOpacity>

                      <View style={themedStyles.sortSection}>
                        <Text style={themedStyles.sortLabel}>Sort by:</Text>
                        <TouchableOpacity
                          style={[
                            themedStyles.sortButton,
                            sortBy === "title" && themedStyles.sortButtonActive,
                          ]}
                          onPress={() => handleSortChange("title")}
                        >
                          <Text
                            style={[
                              themedStyles.sortButtonText,
                              sortBy === "title" &&
                                themedStyles.sortButtonTextActive,
                            ]}
                          >
                            Title
                            {sortBy === "title" && (
                              <Text style={themedStyles.sortArrow}>
                                {sortOrder === "DESC" ? " ↓" : " ↑"}
                              </Text>
                            )}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[
                            themedStyles.sortButton,
                            sortBy === "author" &&
                              themedStyles.sortButtonActive,
                          ]}
                          onPress={() => handleSortChange("author")}
                        >
                          <Text
                            style={[
                              themedStyles.sortButtonText,
                              sortBy === "author" &&
                                themedStyles.sortButtonTextActive,
                            ]}
                          >
                            Author
                            {sortBy === "author" && (
                              <Text style={themedStyles.sortArrow}>
                                {sortOrder === "DESC" ? " ↓" : " ↑"}
                              </Text>
                            )}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[
                            themedStyles.sortButton,
                            sortBy === "barcode" &&
                              themedStyles.sortButtonActive,
                          ]}
                          onPress={() => handleSortChange("barcode")}
                        >
                          <Text
                            style={[
                              themedStyles.sortButtonText,
                              sortBy === "barcode" &&
                                themedStyles.sortButtonTextActive,
                            ]}
                          >
                            Barcode
                            {sortBy === "barcode" && (
                              <Text style={themedStyles.sortArrow}>
                                {sortOrder === "DESC" ? " ↓" : " ↑"}
                              </Text>
                            )}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      <View style={themedStyles.selectAllSection}>
                        {areAllSelected() ? (
                          <TouchableOpacity
                            style={themedStyles.selectAllButton}
                            onPress={handleDeselectAll}
                          >
                            <Ionicons
                              name="close-circle-outline"
                              size={16}
                              color={colours.text}
                            />
                            <Text style={themedStyles.selectAllText}>
                              Deselect All
                            </Text>
                          </TouchableOpacity>
                        ) : (
                          <TouchableOpacity
                            style={themedStyles.selectAllButton}
                            onPress={handleSelectAll}
                          >
                            <Ionicons
                              name="checkmark-circle-outline"
                              size={16}
                              color={colours.text}
                            />
                            <Text style={themedStyles.selectAllText}>
                              Select All
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  )}
                </>
              }
              data={visibleSearchResults}
              keyExtractor={keyExtractor}
              renderItem={renderSearchResultItem}
              removeClippedSubviews={Platform.OS !== "web"}
              maxToRenderPerBatch={Platform.OS === "web" ? 15 : 10}
              windowSize={Platform.OS === "web" ? 7 : 5}
              initialNumToRender={Platform.OS === "web" ? 20 : 10}
              updateCellsBatchingPeriod={50}
              contentContainerStyle={themedStyles.scrollContainer}
            />
          ) : (
            <ScrollView contentContainerStyle={themedStyles.scrollContainer}>
              <SearchForm
                searchQuery={searchQuery}
                setSearchQuery={setSearchQuery}
                handleSearch={handleSearch}
                isSearching={isSearching}
                LibrarySelector={
                  <LibraryCollectionSelector
                    libraryCode={libraryCode}
                    collectionCode={collectionCode}
                    onLibraryChange={setLibraryCode}
                    onCollectionChange={setCollectionCode}
                    onBypassChange={handleLibraryCollectionBypassChange}
                    bisacCode={stableBisacCode}
                    geoCode={stableGeoCode}
                  />
                }
              />

              {selectedBooks.length > 0 && (
                <View style={themedStyles.selectedBookContainer}>
                  <Text style={themedStyles.sectionTitle}>
                    Selected Books ({selectedBooks.length})
                  </Text>
                  {selectedBooks.map((book, index) => (
                    <View
                      key={`selected-${index}`}
                      style={themedStyles.selectedBookItem}
                    >
                      <View style={themedStyles.selectedBookContent}>
                        <Text style={themedStyles.selectedBookTitle}>
                          {book.Title}
                        </Text>
                        {book.Author && (
                          <Text style={themedStyles.selectedBookAuthor}>
                            by {book.Author}
                          </Text>
                        )}
                        {book.humeLibraryData?.item_call_number && (
                          <Text style={themedStyles.selectedBookCallNumber}>
                            {book.humeLibraryData.item_call_number}
                          </Text>
                        )}
                      </View>
                      <TouchableOpacity
                        onPress={() => removeSelectedBook(book)}
                        style={themedStyles.removeButton}
                      >
                        <Ionicons
                          name="close-circle"
                          size={20}
                          color={colours.text}
                          selectionColor={colours.text}
                        />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>
          )}

          <View style={themedStyles.buttonRow}>
            <TouchableOpacity
              style={[themedStyles.button, themedStyles.buttonCancel]}
              onPress={handleCancel}
            >
              <Text style={themedStyles.buttonTextCancel}>Cancel</Text>
            </TouchableOpacity>

            {selectedBooks.length > 0 && (
              <TouchableOpacity
                style={[themedStyles.button, themedStyles.buttonAdd]}
                onPress={handleAddBooks}
                disabled={isAddingBooks}
              >
                {isAddingBooks ? (
                  <ActivityIndicator size="small" color={colours.text} />
                ) : (
                  <Text style={themedStyles.buttonTextAdd}>
                    Add {selectedBooks.length} Book
                    {selectedBooks.length !== 1 ? "s" : ""}
                  </Text>
                )}
              </TouchableOpacity>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    centeredView: {
      flex: 1,
      justifyContent: "center",
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      padding: 20,
    },
    modalView: {
      flex: 1,
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 2,
      borderRadius: 16,
      margin: 0,
      justifyContent: "space-between",
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 8,
            elevation: 8,
          }
        : null),
      overflow: "hidden",
    },
    modalHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      padding: 20,
      borderBottomWidth: 2,
      borderBottomColor: colours.border,
      backgroundColor: colours.panelBackground,
      borderTopLeftRadius: 14,
      borderTopRightRadius: 14,
    },
    modalTitle: {
      fontSize: 20,
      fontWeight: "bold",
      color: colours.text,
      flex: 1,
    },
    closeButton: {
      padding: 8,
      backgroundColor: colours.panelBackground,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colours.border,
    },
    scrollContainer: {
      paddingVertical: 20,
      paddingHorizontal: 20,
    },
    inputContainer: {
      marginBottom: 16,
    },
    inputLabel: {
      fontSize: 16,
      marginBottom: 8,
      color: colours.text,
      fontWeight: "600",
    },
    input: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 10,
      paddingVertical: 12,
      paddingHorizontal: 16,
      fontSize: 16,
      color: colours.text,
      backgroundColor: colours.background,
    },
    buttonRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      paddingHorizontal: 20,
      paddingTop: 16,
      paddingBottom: 20,
      gap: 12,
      borderTopWidth: 2,
      borderTopColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    button: {
      flex: 1,
      borderRadius: 12,
      paddingVertical: 16,
      paddingHorizontal: 20,
      borderWidth: 2,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.1,
            shadowRadius: 4,
            elevation: 2,
          }
        : null),
      alignItems: "center",
      justifyContent: "center",
    },
    buttonAdd: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      flex: 1.5,
    },
    buttonCancel: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
    },
    buttonTextAdd: {
      color: colours.text,
      fontWeight: "bold",
      textAlign: "center",
      fontSize: 16, // Increase font size
    },
    buttonTextCancel: {
      color: colours.text,
      textAlign: "center",
      fontSize: 16, // Increase font size
    },
    searchSection: {
      marginBottom: 20,
      padding: 20,
      backgroundColor: colours.background,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colours.border,
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: "bold",
      color: colours.text,
      marginBottom: 12, // Increase margin
    },
    searchButton: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 2,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 14,
      paddingHorizontal: 16,
      borderRadius: 10,
      marginTop: 12,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.1,
            shadowRadius: 4,
            elevation: 2,
          }
        : null),
    },
    searchButtonText: {
      color: colours.text,
      marginLeft: 8,
      fontWeight: "500",
      fontSize: 16, // Increase font size
    },
    resultsTitle: {
      paddingVertical: 14,
      paddingHorizontal: 20,
      fontSize: 14,
      color: colours.text,
      fontWeight: "600",
      backgroundColor: colours.background,
      borderTopLeftRadius: 8,
      borderTopRightRadius: 8,
      marginTop: 10,
      borderWidth: 1,
      borderColor: colours.border,
      borderBottomWidth: 0,
    },
    limitedBanner: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingVertical: 8,
      paddingHorizontal: 20,
      backgroundColor: colours.panelBackground,
      borderLeftWidth: 1,
      borderRightWidth: 1,
      borderColor: colours.border,
    },
    limitedBannerText: {
      fontSize: 13,
      color: colours.text,
      flexShrink: 1,
    },
    resultItem: {
      paddingVertical: 16,
      paddingHorizontal: 20,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      borderLeftWidth: 1,
      borderRightWidth: 1,
      borderLeftColor: colours.border,
      borderRightColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    resultItemSelected: {
      backgroundColor: colours.background, // Use background for better contrast
      borderLeftWidth: 3, // Thicker left border for selected items
      borderLeftColor: colours.text,
    },
    resultContent: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    resultTextContainer: {
      flex: 1,
    },
    resultTitle: {
      fontSize: 15,
      fontWeight: "600",
      color: colours.text,
    },
    resultAuthor: {
      fontSize: 13,
      color: colours.text,
      marginTop: 2,
    },
    resultCallNumber: {
      fontSize: 12,
      color: colours.text,
      marginTop: 4,
    },
    resultSubject: {
      fontSize: 12,
      color: colours.text,
      marginTop: 2,
      fontStyle: "italic",
    },
    resultLibraryInfo: {
      fontSize: 12,
      color: colours.text,
      marginTop: 2,
      fontWeight: "500",
    },
    resultMetadata: {
      marginTop: 6,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    resultCheckouts: {
      fontSize: 12,
      color: colours.text,
      fontWeight: "500",
    },
    resultLastActivity: {
      fontSize: 12,
      color: colours.text,
      fontStyle: "italic",
    },
    sortControls: {
      paddingVertical: 14,
      paddingHorizontal: 20,
      backgroundColor: colours.background,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      borderLeftWidth: 1,
      borderRightWidth: 1,
      borderLeftColor: colours.border,
      borderRightColor: colours.border,
    },
    duplicateToggleButton: {
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "flex-start",
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 6,
      marginBottom: 10,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    duplicateToggleText: {
      fontSize: 12,
      color: colours.text,
      fontWeight: "500",
    },
    sortSection: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      marginBottom: 8,
    },
    sortLabel: {
      fontSize: 12,
      color: colours.text,
      marginRight: 10,
      marginBottom: 8,
      fontWeight: "500",
    },
    sortButton: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      marginRight: 8,
      marginBottom: 8,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    sortButtonActive: {
      backgroundColor: colours.text,
      borderColor: colours.text,
    },
    sortButtonText: {
      fontSize: 12,
      color: colours.text,
    },
    sortButtonTextActive: {
      color: colours.panelBackground,
    },
    sortArrow: {
      fontSize: 10,
    },
    selectAllSection: {
      alignItems: "flex-end",
    },
    selectAllButton: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.1,
            shadowRadius: 2,
            elevation: 1,
          }
        : null),
    },
    selectAllText: {
      fontSize: 12,
      color: colours.text,
      marginLeft: 4,
      fontWeight: "500",
    },
    selectionIndicator: {
      width: 30,
      alignItems: "center",
    },
    selectedBookContainer: {
      marginTop: 20,
      padding: 20,
      backgroundColor: colours.background,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: colours.border,
    },
    selectedBookItem: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingVertical: 14,
      paddingHorizontal: 16,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      backgroundColor: colours.panelBackground,
      marginBottom: 6,
      borderRadius: 10,
    },
    selectedBookContent: {
      flex: 1,
      paddingRight: 10,
    },
    selectedBookTitle: {
      fontSize: 16,
      fontWeight: "bold",
      color: colours.text,
    },
    selectedBookAuthor: {
      fontSize: 14,
      color: colours.text,
      marginTop: 4,
    },
    selectedBookCallNumber: {
      fontSize: 13,
      color: colours.text,
      marginTop: 6,
    },
    removeButton: {
      padding: 8,
      borderRadius: 20,
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
    },
    sessionInfo: {
      backgroundColor: colours.background,
      paddingVertical: 12,
      paddingHorizontal: 20,
      borderBottomWidth: 2,
      borderBottomColor: colours.border,
    },
    sessionText: {
      fontWeight: "bold",
      color: colours.text,
      textAlign: "center",
      fontSize: 16, // Increase font size
    },
    librarySelector: {
      marginBottom: 16, // Increase margin
    },
  });

export default AddBook;
