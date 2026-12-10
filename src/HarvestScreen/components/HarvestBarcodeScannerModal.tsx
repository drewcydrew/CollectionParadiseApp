import React, { useState, useCallback, useRef, useEffect } from "react";
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  Modal,
  Alert,
  Image,
} from "react-native";
import {
  CameraView,
  CameraType,
  useCameraPermissions,
  BarcodeScanningResult,
} from "expo-camera";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { Book } from "../../types/types";
import { fetchResultsByBarcodes } from "../../api/results";
import { getBooksByBarcodes, getBooksByIsbn } from "../hooks/barcodeLookup";
import BookEditor from "./BookEditor";
import { useSettings } from "../../context/EndpointSettings";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";

interface ScannedBookWithSelection extends Book {
  selected: boolean;
  id: string;
}

interface HarvestBarcodeScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onBooksAdded: (books: Book[]) => void;
}

const HarvestBarcodeScannerModal: React.FC<HarvestBarcodeScannerModalProps> = ({
  visible,
  onClose,
  onBooksAdded,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const { serverlessUrl } = useSettings(); // ADDED: Get serverlessUrl from settings

  // Camera state
  const [facing, setFacing] = useState<CameraType>("back");
  const [permission, requestPermission] = useCameraPermissions();

  // Simple state - no complex overlay text that causes mounting issues
  const [scannedBooks, setScannedBooks] = useState<ScannedBookWithSelection[]>(
    [],
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [isAddingSelectedBooks, setIsAddingSelectedBooks] = useState(false);
  const [viewedBook, setViewedBook] = useState<ScannedBookWithSelection | null>(
    null,
  );
  const [viewLoadingBookId, setViewLoadingBookId] = useState<string | null>(
    null,
  );
  const [isRetryingViewHydration, setIsRetryingViewHydration] = useState(false);
  const [viewHydrationError, setViewHydrationError] = useState<string | null>(
    null,
  );
  const [showBooksList, setShowBooksList] = useState(false);

  // Scanning control
  const scanLock = useRef(false);
  const lastScanTime = useRef(0);
  const MIN_SCAN_INTERVAL = 2000;

  // Request camera permission when modal opens
  useEffect(() => {
    if (visible && !permission?.granted) {
      requestPermission();
    }
  }, [visible, permission?.granted, requestPermission]);

  // Reset state when modal opens/closes
  useEffect(() => {
    if (!visible) {
      setViewedBook(null);
      setViewLoadingBookId(null);
      setIsRetryingViewHydration(false);
      setViewHydrationError(null);
      return;
    }

    setScannedBooks([]);
    setIsProcessing(false);
    setIsAddingSelectedBooks(false);
    setViewedBook(null);
    setViewLoadingBookId(null);
    setIsRetryingViewHydration(false);
    setViewHydrationError(null);
    setShowBooksList(false);
    scanLock.current = false;
    lastScanTime.current = 0;
  }, [visible]);

  // Generate consistent ID for books
  const generateBookId = useCallback((book: Book, index: number): string => {
    return (
      book.humeLibraryData?.item_barcode ||
      book.openLibraryData?.Item_isbn ||
      `${book.Title}-${book.Author}` ||
      `book-${index}-${Date.now()}`
    );
  }, []);

  const hydrateBookForViewing = useCallback(
    async (book: ScannedBookWithSelection, isRetry = false) => {
      const barcode = book.humeLibraryData?.item_barcode?.trim();
      setViewHydrationError(null);

      if (!barcode) {
        setViewedBook(book);
        setViewHydrationError(
          "Full item details are unavailable because this scan has no Hume item barcode.",
        );
        return;
      }

      if (isRetry) {
        setIsRetryingViewHydration(true);
      } else {
        setViewLoadingBookId(book.id);
      }

      try {
        const hydratedBooks = await fetchResultsByBarcodes(
          serverlessUrl,
          [barcode],
          true,
        );
        const normalizedBarcode = barcode.toLowerCase();
        const hydratedBook = hydratedBooks.find(
          (candidate) =>
            candidate.humeLibraryData?.item_barcode?.trim().toLowerCase() ===
            normalizedBarcode,
        );

        if (!hydratedBook) {
          if (!isRetry) setViewedBook(book);
          setViewHydrationError(
            "Full item details could not be found. The scanned information is shown instead.",
          );
          return;
        }

        setViewedBook({
          ...book,
          ...hydratedBook,
          humeLibraryData: {
            ...book.humeLibraryData,
            ...hydratedBook.humeLibraryData,
          },
          openLibraryData: {
            ...book.openLibraryData,
            ...hydratedBook.openLibraryData,
          },
          CoverURL: book.CoverURL || hydratedBook.CoverURL,
          notes: book.notes ?? hydratedBook.notes,
          titlePresence: hydratedBook.titlePresence ?? book.titlePresence,
          selected: book.selected,
          id: book.id,
        });
        setViewHydrationError(null);
      } catch (error) {
        console.error(
          "[HarvestBarcodeScannerModal] Full item hydration failed:",
          error,
        );
        if (!isRetry) setViewedBook(book);
        setViewHydrationError(
          "Full item details could not be loaded. The scanned information is shown instead.",
        );
      } finally {
        setViewLoadingBookId(null);
        setIsRetryingViewHydration(false);
      }
    },
    [serverlessUrl],
  );

  const handleBarcodeScanned = useCallback(
    async ({ data, type }: BarcodeScanningResult) => {
      const now = Date.now();

      // Prevent rapid scanning
      if (now - lastScanTime.current < MIN_SCAN_INTERVAL || scanLock.current) {
        return;
      }

      scanLock.current = true;
      lastScanTime.current = now;
      setIsProcessing(true);

      try {
        // Clean barcode first so it can be used for de-duplication
        const cleanBarcode = data.replace(/[^a-zA-Z0-9]/g, "");

        const isIsbnScan = type === "ean13" || type === "ean8";

        // Check for duplicates: match against whichever identifier the scan type uses
        const isDuplicate = scannedBooks.some((book) =>
          isIsbnScan
            ? book.openLibraryData?.Item_isbn === cleanBarcode
            : book.humeLibraryData?.item_barcode === cleanBarcode,
        );

        if (isDuplicate) {
          setTimeout(() => {
            setIsProcessing(false);
            scanLock.current = false;
          }, 1000);
          return;
        }

        let book: Book;
        try {
          if (isIsbnScan) {
            // ISBN barcode (EAN-13 / EAN-8) → route to isbnSearch endpoint
            const books = await getBooksByIsbn(serverlessUrl, cleanBarcode);

            if (books.length > 0) {
              book = { ...books[0], notes: books[0].notes ?? "" };
            } else {
              book = {
                Title: `ISBN: ${data}`,
                Author: "Unknown",
                status: "Unknown",
                openLibraryData: { Item_isbn: cleanBarcode },
                notes: "Added by ISBN scan. Update details manually.",
                lastEdited: new Date().toISOString(),
              };
            }
          } else {
            // Hume library barcode (CODE39 / CODE128 / CODABAR) → existing flow
            const books = await getBooksByBarcodes(serverlessUrl, [
              cleanBarcode,
            ]);

            if (books.length > 0) {
              book = { ...books[0], notes: books[0].notes ?? "" };
            } else {
              book = {
                Title: `Library Item (${data})`,
                Author: "Unknown",
                status: "Unknown",
                humeLibraryData: { item_barcode: data },
                notes: "Added with barcode only. Update details manually.",
                lastEdited: new Date().toISOString(),
              };
            }
          }
        } catch (fetchError) {
          console.error(
            "[HarvestBarcodeScannerModal] Fetch error:",
            fetchError,
          );
          // Create fallback book if fetch fails
          if (isIsbnScan) {
            book = {
              Title: `ISBN: ${data}`,
              Author: "Unknown",
              status: "Unknown",
              openLibraryData: { Item_isbn: cleanBarcode },
              notes: "Added by ISBN scan. Update details manually.",
              lastEdited: new Date().toISOString(),
            };
          } else {
            book = {
              Title: `Library Item (${data})`,
              Author: "Unknown",
              status: "Unknown",
              humeLibraryData: { item_barcode: data },
              notes: "Added with barcode only. Update details manually.",
              lastEdited: new Date().toISOString(),
            };
          }
        }

        // Check for duplicates by title/author — only when both fields are populated,
        // to avoid silently discarding stub fallback books after a failed lookup
        const isDuplicateByContent =
          !!book.Title &&
          !!book.Author &&
          scannedBooks.some(
            (existingBook) =>
              existingBook.Title === book.Title &&
              existingBook.Author === book.Author,
          );

        if (isDuplicateByContent) {
          setTimeout(() => {
            setIsProcessing(false);
            scanLock.current = false;
          }, 1000);
          return;
        }

        // Add book to list
        const bookWithSelection: ScannedBookWithSelection = {
          ...book,
          selected: true,
          id: generateBookId(book, scannedBooks.length),
        };

        setScannedBooks((prev) => [...prev, bookWithSelection]);
        setShowBooksList(true);

        // Resume scanning after delay
        setTimeout(() => {
          setIsProcessing(false);
          scanLock.current = false;
        }, 1000);
      } catch (error) {
        console.error("[HarvestBarcodeScannerModal] Scan error:", error);
        setTimeout(() => {
          setIsProcessing(false);
          scanLock.current = false;
        }, 1000);
      }
    },
    [scannedBooks, generateBookId, serverlessUrl], // ADDED: serverlessUrl to dependencies
  );

  const toggleBookSelection = useCallback((bookId: string) => {
    setScannedBooks((prev) =>
      prev.map((book) =>
        book.id === bookId ? { ...book, selected: !book.selected } : book,
      ),
    );
  }, []);

  const removeBook = useCallback(
    (bookId: string) => {
      setScannedBooks((prev) => prev.filter((book) => book.id !== bookId));
      if (scannedBooks.length <= 1) {
        setShowBooksList(false);
      }
    },
    [scannedBooks.length],
  );

  const selectAllBooks = useCallback(() => {
    setScannedBooks((prev) =>
      prev.map((book) => ({ ...book, selected: true })),
    );
  }, []);

  const deselectAllBooks = useCallback(() => {
    setScannedBooks((prev) =>
      prev.map((book) => ({ ...book, selected: false })),
    );
  }, []);

  const addSelectedBooks = useCallback(async () => {
    if (isAddingSelectedBooks) return;

    const selectedBooks = scannedBooks.filter((book) => book.selected);

    if (selectedBooks.length === 0) {
      Alert.alert("No Selection", "Please select books to add first.");
      return;
    }

    // Convert to regular books (remove selection property and id)
    const booksToAdd = selectedBooks.map(({ selected, id, ...book }) => ({
      ...book,
      includeProcessing: false,
    }));

    setIsAddingSelectedBooks(true);
    try {
      const barcodes = booksToAdd
        .map((book) => book.humeLibraryData?.item_barcode?.trim())
        .filter((barcode): barcode is string => Boolean(barcode));

      let booksWithTitlePresence = booksToAdd;
      if (barcodes.length > 0) {
        try {
          const hydratedBooks = await fetchResultsByBarcodes(
            serverlessUrl,
            barcodes,
            true,
          );
          const hydratedByBarcode = new Map(
            hydratedBooks.map((book) => [
              book.humeLibraryData?.item_barcode?.trim().toLowerCase(),
              book,
            ]),
          );

          booksWithTitlePresence = booksToAdd.map((book) => {
            const barcode = book.humeLibraryData?.item_barcode
              ?.trim()
              .toLowerCase();
            const titlePresence = barcode
              ? hydratedByBarcode.get(barcode)?.titlePresence
              : undefined;
            return titlePresence ? { ...book, titlePresence } : book;
          });
        } catch (hydrationError) {
          console.warn(
            "[HarvestBarcodeScannerModal] Title-presence hydration failed; adding scanned books without title-presence data.",
            hydrationError,
          );
        }
      }

      onBooksAdded(booksWithTitlePresence);

      Alert.alert(
        "Books Added",
        `Successfully added ${booksWithTitlePresence.length} book${
          booksWithTitlePresence.length !== 1 ? "s" : ""
        } to the collection.`,
        [{ text: "OK", onPress: onClose }],
      );
    } finally {
      setIsAddingSelectedBooks(false);
    }
  }, [
    isAddingSelectedBooks,
    scannedBooks,
    onBooksAdded,
    onClose,
    serverlessUrl,
  ]);

  const toggleCameraFacing = useCallback(() => {
    setFacing((current) => (current === "back" ? "front" : "back"));
  }, []);

  // Render camera permission states
  if (!permission) {
    return (
      <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
        <View style={themedStyles.container}>
          <View style={themedStyles.centerContainer}>
            <ActivityIndicator size="large" color={colours.text} />
            <Text style={themedStyles.message}>
              Checking camera permissions...
            </Text>
          </View>
        </View>
      </Modal>
    );
  }

  if (!permission.granted) {
    return (
      <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
        <View style={themedStyles.container}>
          <View style={themedStyles.header}>
            <TouchableOpacity
              style={themedStyles.closeButton}
              onPress={onClose}
            >
              <Ionicons name="close" size={24} color={colours.text} />
            </TouchableOpacity>
            <Text style={themedStyles.headerTitle}>Barcode Scanner</Text>
          </View>
          <View style={themedStyles.centerContainer}>
            <MaterialCommunityIcons
              name="camera-off"
              size={64}
              color={colours.text}
            />
            <Text style={themedStyles.permissionTitle}>
              Camera Access Required
            </Text>
            <Text style={themedStyles.message}>
              Please allow camera access to scan book barcodes.
            </Text>
            <TouchableOpacity
              style={themedStyles.permissionButton}
              onPress={requestPermission}
            >
              <Text style={themedStyles.permissionButtonText}>
                Grant Permission
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    );
  }

  const selectedCount = scannedBooks.filter((book) => book.selected).length;
  const allSelected =
    scannedBooks.length > 0 && selectedCount === scannedBooks.length;

  return viewedBook ? (
    <BookEditor
      visible={visible}
      item={viewedBook}
      onClose={() => {
        setViewedBook(null);
        setViewHydrationError(null);
      }}
      onSave={async () => {}}
      onDelete={async () => {}}
      cropID=""
      bookIndex={-1}
      readOnly
      dataLoadError={viewHydrationError}
      isRetryingDataLoad={isRetryingViewHydration}
      onRetryDataLoad={
        viewedBook.humeLibraryData?.item_barcode
          ? () => void hydrateBookForViewing(viewedBook, true)
          : undefined
      }
    />
  ) : (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={themedStyles.container}>
        <View style={themedStyles.cameraContainer}>
          <CameraView
            style={themedStyles.camera}
            facing={facing}
            onBarcodeScanned={!isProcessing ? handleBarcodeScanned : undefined}
            barcodeScannerSettings={{
              barcodeTypes: ["code39", "code128", "codabar", "ean13", "ean8"],
            }}
          />
          <View style={themedStyles.cameraOverlay} pointerEvents="box-none">
            <View style={themedStyles.cameraHeader} pointerEvents="box-none">
              <TouchableOpacity
                style={themedStyles.closeButton}
                onPress={onClose}
              >
                <Ionicons name="close" size={24} color="white" />
              </TouchableOpacity>
              <Text style={themedStyles.cameraHeaderTitle}>Scan Barcodes</Text>
              <TouchableOpacity
                style={themedStyles.flipButton}
                onPress={toggleCameraFacing}
              >
                <MaterialCommunityIcons
                  name="camera-flip"
                  size={24}
                  color="white"
                />
              </TouchableOpacity>
            </View>

            <View style={themedStyles.scanOverlay} pointerEvents="none">
              <View style={themedStyles.scanTarget} />
            </View>

            <View style={themedStyles.scanStatus} pointerEvents="none">
              <Text style={themedStyles.scanStatusText}>
                {isProcessing ? "Processing..." : "Scan barcode"}
              </Text>
              <Text style={themedStyles.scanCount}>
                Books: {scannedBooks.length}
              </Text>
            </View>
          </View>
        </View>

        {showBooksList && scannedBooks.length > 0 && (
          <View style={themedStyles.booksContainer}>
            <View style={themedStyles.booksHeader}>
              <View>
                <Text style={themedStyles.booksTitle}>Scanned books</Text>
                <Text style={themedStyles.booksSubtitle}>
                  {scannedBooks.length} found · {selectedCount} selected
                </Text>
              </View>
              <View style={themedStyles.booksHeaderButtons}>
                <TouchableOpacity
                  style={themedStyles.selectButton}
                  onPress={allSelected ? deselectAllBooks : selectAllBooks}
                >
                  <Text style={themedStyles.selectButtonText}>
                    {allSelected ? "Deselect" : "Select all"}
                  </Text>
                </TouchableOpacity>
                {selectedCount > 0 && (
                  <TouchableOpacity
                    style={themedStyles.addSelectedButton}
                    onPress={addSelectedBooks}
                    disabled={isAddingSelectedBooks}
                  >
                    <Text style={themedStyles.addSelectedButtonText}>
                      {isAddingSelectedBooks
                        ? "Adding..."
                        : `Add ${selectedCount}`}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            <ScrollView
              style={themedStyles.booksList}
              contentContainerStyle={themedStyles.booksListContent}
            >
              {scannedBooks.map((book) => (
                <View key={book.id} style={themedStyles.bookItem}>
                  <TouchableOpacity
                    style={themedStyles.bookCheckbox}
                    onPress={() => toggleBookSelection(book.id)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: book.selected }}
                    accessibilityLabel={`Select ${book.Title}`}
                  >
                    <Ionicons
                      name={book.selected ? "checkbox" : "square-outline"}
                      size={23}
                      color={book.selected ? colours.primary : colours.idleText}
                    />
                  </TouchableOpacity>
                  <ScannedBookCover uri={book.CoverURL} />
                  <View style={themedStyles.bookDetails}>
                    <Text style={themedStyles.bookItemTitle} numberOfLines={2}>
                      {book.Title}
                    </Text>
                    <Text style={themedStyles.bookItemAuthor} numberOfLines={1}>
                      {book.Author}
                    </Text>
                    {(book.humeLibraryData?.item_barcode ||
                      book.openLibraryData?.Item_isbn) && (
                      <Text
                        style={themedStyles.bookItemBarcode}
                        numberOfLines={1}
                      >
                        {book.humeLibraryData?.item_barcode ??
                          `ISBN: ${book.openLibraryData?.Item_isbn}`}
                      </Text>
                    )}
                  </View>
                  <View style={themedStyles.bookActions}>
                    <TouchableOpacity
                      style={themedStyles.viewTitleButton}
                      onPress={() => void hydrateBookForViewing(book)}
                      disabled={viewLoadingBookId !== null}
                      accessibilityRole="button"
                      accessibilityLabel={`View details for ${book.Title}`}
                    >
                      {viewLoadingBookId === book.id ? (
                        <ActivityIndicator
                          size="small"
                          color={colours.primary}
                        />
                      ) : (
                        <Ionicons
                          name="eye-outline"
                          size={16}
                          color={colours.primary}
                        />
                      )}
                      <Text style={themedStyles.viewTitleButtonText}>
                        {viewLoadingBookId === book.id
                          ? "Loading..."
                          : "View title"}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={themedStyles.removeButton}
                      onPress={() => removeBook(book.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${book.Title}`}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={19}
                        color={colours.idleText}
                      />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
        )}
      </View>
    </Modal>
  );
};

const ScannedBookCover: React.FC<{ uri?: string }> = ({ uri }) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    setLoadFailed(false);
  }, [uri]);

  if (!uri || loadFailed) {
    return (
      <View style={[themedStyles.bookCover, themedStyles.bookCoverPlaceholder]}>
        <Ionicons name="book-outline" size={20} color={colours.idleText} />
      </View>
    );
  }

  return (
    <Image
      source={{ uri }}
      style={themedStyles.bookCover}
      resizeMode="cover"
      onError={() => setLoadFailed(true)}
      accessibilityLabel="Book cover"
    />
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colours.background,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingTop: 50,
      paddingHorizontal: 16,
      paddingBottom: 16,
      backgroundColor: colours.panelBackground,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    headerTitle: {
      fontSize: 18,
      fontWeight: "bold",
      color: colours.text,
    },
    closeButton: {
      padding: 8,
      borderRadius: 20,
      backgroundColor: "rgba(0,0,0,0.3)",
    },
    centerContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: 32,
    },
    permissionTitle: {
      fontSize: 20,
      fontWeight: "bold",
      marginTop: 16,
      marginBottom: 8,
      color: colours.text,
      textAlign: "center",
    },
    message: {
      fontSize: 16,
      color: colours.text,
      textAlign: "center",
      marginBottom: 24,
    },
    permissionButton: {
      backgroundColor: colours.primary,
      paddingHorizontal: 24,
      paddingVertical: 12,
      borderRadius: 8,
    },
    permissionButtonText: {
      color: "white",
      fontSize: 16,
      fontWeight: "bold",
    },
    cameraContainer: {
      flex: 1,
      position: "relative",
    },
    camera: {
      ...StyleSheet.absoluteFillObject,
    },
    cameraOverlay: {
      ...StyleSheet.absoluteFillObject,
      zIndex: 1,
      justifyContent: "space-between",
    },
    cameraHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingTop: 50,
      paddingHorizontal: 16,
      paddingBottom: 16,
      backgroundColor: "rgba(0,0,0,0.5)",
    },
    cameraHeaderTitle: {
      fontSize: 18,
      fontWeight: "bold",
      color: "white",
    },
    flipButton: {
      padding: 8,
      borderRadius: 20,
      backgroundColor: "rgba(0,0,0,0.3)",
    },
    scanOverlay: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
    },
    scanTarget: {
      width: 250,
      height: 120,
      borderWidth: 2,
      borderColor: "white",
      borderRadius: 10,
      backgroundColor: "transparent",
    },
    scanStatus: {
      backgroundColor: "rgba(0,0,0,0.5)",
      padding: 16,
      alignItems: "center",
    },
    scanStatusText: {
      color: "white",
      fontSize: 16,
      marginBottom: 4,
    },
    scanCount: {
      color: "white",
      fontSize: 14,
      opacity: 0.8,
    },
    booksContainer: {
      maxHeight: 360,
      backgroundColor: colours.panelBackground,
      borderTopWidth: 1,
      borderTopColor: colours.border,
    },
    booksHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      padding: 16,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      gap: 12,
    },
    booksTitle: {
      fontSize: 17,
      fontWeight: "700",
      color: colours.text,
    },
    booksSubtitle: {
      fontSize: 12,
      color: colours.idleText,
      marginTop: 2,
    },
    booksHeaderButtons: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    selectButton: {
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 10,
    },
    selectButtonText: {
      color: colours.text,
      fontSize: 12,
      fontWeight: "600",
    },
    addSelectedButton: {
      backgroundColor: colours.primary,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 10,
    },
    addSelectedButtonText: {
      color: "white",
      fontSize: 12,
      fontWeight: "bold",
    },
    booksList: {
      maxHeight: 150,
    },
    booksListContent: {
      paddingHorizontal: 12,
      paddingVertical: 10,
      gap: 8,
    },
    bookItem: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      padding: 10,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
    },
    bookCheckbox: {
      padding: 2,
    },
    bookCover: {
      width: 44,
      height: 64,
      borderRadius: 6,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    bookCoverPlaceholder: {
      alignItems: "center",
      justifyContent: "center",
    },
    bookDetails: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    bookItemTitle: {
      fontSize: 14,
      fontWeight: "700",
      color: colours.text,
    },
    bookItemAuthor: {
      fontSize: 12,
      color: colours.idleText,
    },
    bookItemBarcode: {
      fontSize: 10,
      color: colours.idleText,
      marginTop: 2,
    },
    bookActions: {
      alignItems: "center",
      gap: 4,
    },
    viewTitleButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: colours.panelBackground,
    },
    viewTitleButtonText: {
      color: colours.primary,
      fontSize: 12,
      fontWeight: "700",
    },
    removeButton: {
      padding: 6,
    },
  });

export default HarvestBarcodeScannerModal;
