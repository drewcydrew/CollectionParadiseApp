import React, { useState } from "react";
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
import { getBooksByBarcodes } from "../hooks/barcodeLookup";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { useSettings } from "../../context/EndpointSettings";

interface BarcodeSearchProps {
  addBook: (book?: Book | Book[]) => void;
  onClose?: () => void;
}

const BarcodeSearch: React.FC<BarcodeSearchProps> = ({ addBook, onClose }) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const { serverlessUrl } = useSettings();

  const [modalVisible, setModalVisible] = useState(true);
  const [barcodeInput, setBarcodeInput] = useState("");
  const [searchResults, setSearchResults] = useState<Book[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [selectedBooks, setSelectedBooks] = useState<Book[]>([]);

  const parseBarcodes = (input: string): string[] => {
    // Split by common delimiters and filter out empty strings
    return input
      .split(/[\n\r,;\s]+/)
      .map((barcode) => barcode.trim())
      .filter((barcode) => barcode.length > 0);
  };

  const handleSearch = async () => {
    const barcodes = parseBarcodes(barcodeInput);

    if (barcodes.length === 0) {
      Alert.alert("No Barcodes", "Please enter at least one barcode.");
      return;
    }

    setIsSearching(true);
    setShowResults(false);

    try {
      console.log("Trying");
      const books = await getBooksByBarcodes(serverlessUrl, barcodes);
      setSearchResults(books);
      setShowResults(true);

      // Show summary of results
      const foundCount = books.length;
      const searchedCount = barcodes.length;

      if (foundCount === 0) {
        Alert.alert(
          "No Books Found",
          `No books were found for the ${searchedCount} barcode(s) entered.`,
        );
      } else if (foundCount < searchedCount) {
        Alert.alert(
          "Partial Results",
          `Found ${foundCount} out of ${searchedCount} books. Some barcodes may not exist in the system.`,
        );
      }
    } catch (error: any) {
      Alert.alert(
        "Search Error",
        error.message || "Failed to search for books by barcode",
      );
      console.error("Barcode search error:", error);
    } finally {
      setIsSearching(false);
    }
  };

  const toggleBookSelection = (book: Book) => {
    // Generate consistent ID for tracking
    const bookId =
      book.humeLibraryData?.item_barcode || `${book.Title}-${book.Author}`;

    const isAlreadySelected = selectedBooks.some((selectedBook) => {
      const selectedId =
        selectedBook.humeLibraryData?.item_barcode ||
        `${selectedBook.Title}-${selectedBook.Author}`;
      return selectedId === bookId;
    });

    if (isAlreadySelected) {
      setSelectedBooks(
        selectedBooks.filter((selectedBook) => {
          const selectedId =
            selectedBook.humeLibraryData?.item_barcode ||
            `${selectedBook.Title}-${selectedBook.Author}`;
          return selectedId !== bookId;
        }),
      );
    } else {
      setSelectedBooks([...selectedBooks, book]);
    }
  };

  const isBookSelected = (book: Book) => {
    const bookId =
      book.humeLibraryData?.item_barcode || `${book.Title}-${book.Author}`;
    return selectedBooks.some((selectedBook) => {
      const selectedId =
        selectedBook.humeLibraryData?.item_barcode ||
        `${selectedBook.Title}-${selectedBook.Author}`;
      return selectedId === bookId;
    });
  };

  const handleSelectAll = () => {
    setSelectedBooks([...searchResults]);
  };

  const handleDeselectAll = () => {
    setSelectedBooks([]);
  };

  const areAllSelected = () => {
    if (searchResults.length === 0) return false;
    return searchResults.every((book) => isBookSelected(book));
  };

  const handleAddBooks = () => {
    if (selectedBooks.length === 0) {
      Alert.alert(
        "No Books Selected",
        "Please select at least one book to add.",
      );
      return;
    }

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
  };

  const resetAndClose = () => {
    setSelectedBooks([]);
    setBarcodeInput("");
    setShowResults(false);
    setSearchResults([]);
    setModalVisible(false);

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

  return (
    <Modal
      animationType="slide"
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
            <Text style={themedStyles.modalTitle}>Add Books by Barcode</Text>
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
                  {/* Search form */}
                  <View style={themedStyles.searchSection}>
                    <Text style={themedStyles.sectionTitle}>
                      Enter Barcodes
                    </Text>
                    <TextInput
                      style={themedStyles.barcodeInput}
                      value={barcodeInput}
                      onChangeText={setBarcodeInput}
                      placeholder="Enter one or more barcodes (separated by commas, spaces, or new lines)"
                      placeholderTextColor={colours.border}
                      multiline
                      numberOfLines={4}
                      textAlignVertical="top"
                    />

                    <TouchableOpacity
                      style={[
                        themedStyles.searchButton,
                        isSearching && themedStyles.searchButtonDisabled,
                      ]}
                      onPress={handleSearch}
                      disabled={isSearching}
                    >
                      {isSearching ? (
                        <ActivityIndicator size="small" color={colours.text} />
                      ) : (
                        <AntDesign
                          name="search"
                          size={16}
                          color={colours.text}
                        />
                      )}
                      <Text style={themedStyles.searchButtonText}>
                        {isSearching ? "Searching..." : "Search by Barcodes"}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={themedStyles.resultsTitle}>
                    {searchResults.length === 0
                      ? "No books found"
                      : `Found ${searchResults.length} books - tap to select`}
                  </Text>

                  {/* Select all/deselect all controls */}
                  {searchResults.length > 0 && (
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
                  )}
                </>
              }
              data={searchResults}
              keyExtractor={(item, index) =>
                item.humeLibraryData?.item_barcode || `result-${index}`
              }
              renderItem={({ item }) => {
                const selected = isBookSelected(item);
                const checkoutCount =
                  item.humeLibraryData?.item_legacy_total_charges || 0;
                const lastActivity = item.humeLibraryData
                  ?.item_last_activity_date
                  ? new Date(
                      item.humeLibraryData.item_last_activity_date,
                    ).toLocaleDateString()
                  : "No activity";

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
                          <Text style={themedStyles.resultAuthor}>
                            by {item.Author}
                          </Text>
                        )}
                        {item.humeLibraryData?.item_barcode && (
                          <Text style={themedStyles.resultBarcode}>
                            Barcode: {item.humeLibraryData.item_barcode}
                          </Text>
                        )}
                        {item.humeLibraryData?.item_call_number && (
                          <Text style={themedStyles.resultCallNumber}>
                            {item.humeLibraryData.item_call_number}
                          </Text>
                        )}
                        <View style={themedStyles.resultMetadata}>
                          <Text style={themedStyles.resultCheckouts}>
                            {checkoutCount} checkout
                            {checkoutCount !== 1 ? "s" : ""}
                          </Text>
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
              }}
              contentContainerStyle={themedStyles.scrollContainer}
            />
          ) : (
            <ScrollView contentContainerStyle={themedStyles.scrollContainer}>
              {/* Search form */}
              <View style={themedStyles.searchSection}>
                <Text style={themedStyles.sectionTitle}>Enter Barcodes</Text>
                <Text style={themedStyles.helpText}>
                  Enter one or more barcodes separated by commas, spaces, or new
                  lines
                </Text>
                <TextInput
                  style={themedStyles.barcodeInput}
                  value={barcodeInput}
                  onChangeText={setBarcodeInput}
                  placeholder="Example:&#10;123456789&#10;987654321&#10;555666777"
                  placeholderTextColor={colours.border}
                  multiline
                  numberOfLines={6}
                  textAlignVertical="top"
                />

                <TouchableOpacity
                  style={[
                    themedStyles.searchButton,
                    isSearching && themedStyles.searchButtonDisabled,
                  ]}
                  onPress={handleSearch}
                  disabled={isSearching}
                >
                  {isSearching ? (
                    <ActivityIndicator size="small" color={colours.text} />
                  ) : (
                    <AntDesign name="search" size={16} color={colours.text} />
                  )}
                  <Text style={themedStyles.searchButtonText}>
                    {isSearching ? "Searching..." : "Search by Barcodes"}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Show selected books if any */}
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
                        {book.humeLibraryData?.item_barcode && (
                          <Text style={themedStyles.selectedBookBarcode}>
                            Barcode: {book.humeLibraryData.item_barcode}
                          </Text>
                        )}
                      </View>
                      <TouchableOpacity
                        onPress={() => toggleBookSelection(book)}
                        style={themedStyles.removeButton}
                      >
                        <Ionicons
                          name="close-circle"
                          size={20}
                          color={colours.text}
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
              >
                <Text style={themedStyles.buttonTextAdd}>
                  Add {selectedBooks.length} Book
                  {selectedBooks.length !== 1 ? "s" : ""}
                </Text>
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
      padding: 16, // Add padding around the modal
    },
    modalView: {
      flex: 1,
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 2, // Increase border width for more prominent border
      borderRadius: 16, // Increase border radius for smoother corners
      paddingBottom: 20, // Reduce padding since header now has its own
      margin: 0, // Remove margin since we're using centeredView padding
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
      paddingBottom: 20,
      paddingHorizontal: 20, // Add horizontal padding to content
    },
    searchSection: {
      marginBottom: 20,
      padding: 16, // Add padding
      backgroundColor: colours.background, // Add background
      borderRadius: 12, // Add border radius
      borderWidth: 1, // Add border
      borderColor: colours.border,
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: "bold",
      color: colours.text,
      marginBottom: 12, // Increase margin
    },
    helpText: {
      fontSize: 14,
      color: colours.text,
      marginBottom: 12, // Increase margin
      fontStyle: "italic",
    },
    barcodeInput: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8, // Increase border radius
      padding: 12,
      fontSize: 16,
      color: colours.text,
      backgroundColor: colours.panelBackground, // Use panelBackground
      minHeight: 120,
      marginBottom: 16, // Increase margin
    },
    searchButton: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 2, // Increase border width
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      padding: 12,
      borderRadius: 8, // Increase border radius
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
    searchButtonDisabled: {
      opacity: 0.6,
    },
    searchButtonText: {
      color: colours.text,
      marginLeft: 8,
      fontWeight: "500",
      fontSize: 16,
    },
    resultsTitle: {
      padding: 12, // Increase padding
      fontSize: 14,
      color: colours.text,
      fontWeight: "500",
      backgroundColor: colours.background, // Use background color for contrast
      borderTopLeftRadius: 8, // Increase border radius
      borderTopRightRadius: 8,
      marginTop: 10,
      borderWidth: 1, // Add border
      borderColor: colours.border,
      borderBottomWidth: 0, // Remove bottom border
    },
    selectAllSection: {
      alignItems: "flex-end",
      paddingVertical: 12, // Increase padding
      paddingHorizontal: 16,
      backgroundColor: colours.background, // Use background color
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      borderLeftWidth: 1, // Add side borders
      borderRightWidth: 1,
      borderLeftColor: colours.border,
      borderRightColor: colours.border,
    },
    selectAllButton: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 12, // Increase padding
      paddingVertical: 6,
      borderRadius: 6, // Increase border radius
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    selectAllText: {
      fontSize: 12,
      color: colours.text,
      marginLeft: 4,
      fontWeight: "500",
    },
    resultItem: {
      padding: 16, // Increase padding
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      borderLeftWidth: 1, // Add side borders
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
    resultBarcode: {
      fontSize: 12,
      color: colours.text,
      marginTop: 4,
      fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
      fontWeight: "bold",
    },
    resultCallNumber: {
      fontSize: 12,
      color: colours.text,
      marginTop: 2,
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
    selectionIndicator: {
      width: 30,
      alignItems: "center",
    },
    selectedBookContainer: {
      marginTop: 16, // Increase margin
      padding: 16, // Increase padding
      backgroundColor: colours.background, // Use background color for contrast
      borderRadius: 12, // Increase border radius
      borderWidth: 2, // Increase border width
      borderColor: colours.border,
    },
    selectedBookItem: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingVertical: 12, // Increase padding
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      backgroundColor: colours.panelBackground,
      marginBottom: 4, // Add margin between items
      paddingHorizontal: 12,
      borderRadius: 8, // Add border radius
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
    selectedBookBarcode: {
      fontSize: 13,
      color: colours.text,
      marginTop: 4,
      fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
      fontWeight: "500",
    },
    removeButton: {
      padding: 8, // Increase padding for better touch target
      borderRadius: 16, // Make it circular
      backgroundColor: colours.background, // Add background
    },
    sessionInfo: {
      backgroundColor: colours.background, // Use themed background
      padding: 12, // Increase padding
      borderRadius: 8, // Increase border radius
      marginBottom: 12, // Increase margin
      borderWidth: 1, // Add border
      borderColor: colours.border,
    },
    sessionText: {
      fontWeight: "bold",
      color: colours.text,
      textAlign: "center",
      fontSize: 16, // Increase font size
    },
    buttonRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginTop: 16, // Increase margin
      gap: 12, // Add gap between buttons
    },
    button: {
      flex: 1,
      borderRadius: 10, // Increase border radius
      padding: 14, // Increase padding
      marginHorizontal: 0, // Remove margin since we're using gap
      borderWidth: 2, // Increase border width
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
  });

export default BarcodeSearch;
