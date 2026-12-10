import React, {
  useState,
  useCallback,
  useMemo,
  useRef,
  useEffect,
} from "react";
import { View, Text, StyleSheet, FlatList, Platform } from "react-native";
import { useRoute, RouteProp } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { RootStackParamList, Book, Crop } from "../types/types";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import { useSavedCrops } from "../context/SavedCrops";
import { useCrop } from "../context/crop/CropContext";
import { useGarden } from "../context/garden/GardenContext";
import BookListItem from "./components/BookListItem";
import CropImage from "./components/CropImage";
import HarvestFloatingActionQueue from "./components/HarvestFloatingActionQueue";
import ConfirmationModal from "./components/ConfirmationModal";

type HarvestDevScreenRouteProp = RouteProp<RootStackParamList, "HarvestDev">;

/**
 * HarvestScreen_DEV Component
 *
 * Simplified development version of HarvestScreen for incremental rebuilding.
 * Features:
 * - Clean, minimal state management
 * - Simple header with crop image and details
 * - FlatList rendering books
 * - Checkbox selection (includeProcessing)
 * - Status marking (Found/Missing)
 * - Remove Found/Missing functionality
 * - Book editing/deletion
 *
 * This serves as a clean foundation to progressively add features
 * by pulling components from the original HarvestScreen.
 */
const HarvestScreen_DEV: React.FC = () => {
  const route = useRoute<HarvestDevScreenRouteProp>();
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const { updateSavedCropLocal } = useSavedCrops();
  const cropCtx = useCrop();
  const { activeGardenId } = useGarden();

  // Extract cropId from route params and load via CropContext
  const cropId = route.params?.cropId;

  useEffect(() => {
    if (cropId && activeGardenId) {
      cropCtx.loadCrop(cropId, activeGardenId);
    }
    return () => {
      cropCtx.unloadCrop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cropId, activeGardenId]);

  // Use CropContext as source of truth
  const crop = cropCtx.crop
    ? ({ ...cropCtx.crop, books: cropCtx.localBooks } as Crop)
    : undefined;
  const localBooks = cropCtx.localBooks;
  // Supports both functional updates (prev => newBooks) and direct Book[] assignment
  const setLocalBooks = (booksOrFn: Book[] | ((prev: Book[]) => Book[])) => {
    const newBooks =
      typeof booksOrFn === "function"
        ? booksOrFn(cropCtx.localBooks)
        : booksOrFn;
    cropCtx.setBooks(newBooks);
  };

  // State for unsaved changes tracking
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Confirmation modal state
  const [confirmationModalVisible, setConfirmationModalVisible] =
    useState(false);
  const [confirmationModalData, setConfirmationModalData] = useState<{
    title: string;
    message: string;
    confirmText: string;
    cancelText?: string;
    confirmStyle?: "default" | "destructive";
    onConfirm: () => void;
  }>({
    title: "",
    message: "",
    confirmText: "OK",
    onConfirm: () => {},
  });

  // Scroll state for the floating scroll-to-top button
  const flatListRef = useRef<FlatList<Book>>(null);
  const [showScrollToTop, setShowScrollToTop] = useState(false);

  const handleScrollToTop = useCallback(() => {
    flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
  }, []);

  // Early return if no crop provided
  if (!crop) {
    return (
      <SafeAreaView
        style={themedStyles.container}
        edges={["top", "left", "right", "bottom"]}
      >
        <View style={themedStyles.errorContainer}>
          <Text style={themedStyles.errorText}>No crop data available</Text>
        </View>
      </SafeAreaView>
    );
  }

  // Mark as having unsaved changes
  const markUnsavedChanges = useCallback(() => {
    setHasUnsavedChanges(true);
  }, []);

  // Save changes to crop context
  const handleSaveChanges = useCallback(async () => {
    if (!crop) return;

    try {
      // Filter out soft-deleted books for saving
      const activeBooks = localBooks.filter((book) => !book.deleted);

      await updateSavedCropLocal(
        crop.id,
        crop.name,
        activeBooks,
        crop.searchParams,
        crop.localImageUri,
        crop.type,
        crop.remoteImageUrl,
      );
      setHasUnsavedChanges(false);
    } catch (error) {
      console.error("Error saving changes:", error);
    }
  }, [crop, localBooks, updateSavedCropLocal]);

  // Auto-save when there are unsaved changes
  // (Simplified - saves immediately on change)
  React.useEffect(() => {
    if (hasUnsavedChanges) {
      const timer = setTimeout(() => {
        handleSaveChanges();
      }, 2000); // 2 second debounce

      return () => clearTimeout(timer);
    }
  }, [hasUnsavedChanges, handleSaveChanges]);

  // Handler for checkbox changes (includeProcessing)
  const handleCheckboxChange = useCallback(
    (targetBook: Book, checked: boolean) => {
      setLocalBooks((prevBooks) =>
        prevBooks.map((book) => {
          if (book._uniqueId === targetBook._uniqueId) {
            return {
              ...book,
              includeProcessing: checked,
              lastEdited: new Date().toISOString(),
              isDirty: true,
            };
          }
          return book;
        }),
      );
      markUnsavedChanges();
    },
    [markUnsavedChanges],
  );

  // Handler for book updates (status, notes, etc.)
  const handleBookUpdate = useCallback(
    (updatedBook: Book, bookIndex: number) => {
      setLocalBooks((prevBooks) =>
        prevBooks.map((book) => {
          if (book._uniqueId === updatedBook._uniqueId) {
            return {
              ...updatedBook,
              _uniqueId: book._uniqueId,
              _originalIndex: book._originalIndex,
              lastEdited: new Date().toISOString(),
              isDirty: true,
            };
          }
          return book;
        }),
      );
      markUnsavedChanges();
    },
    [markUnsavedChanges],
  );

  // Handler for book deletion
  const handleBookDelete = useCallback(
    (bookIndex: number) => {
      setLocalBooks((prevBooks) =>
        prevBooks.map((book, index) => {
          if (index === bookIndex) {
            return {
              ...book,
              deleted: true,
              lastEdited: new Date().toISOString(),
              isDirty: true,
            };
          }
          return book;
        }),
      );
      markUnsavedChanges();
    },
    [markUnsavedChanges],
  );

  // Handler for removing found books
  const handleRemoveFound = useCallback(() => {
    const foundBooks = localBooks.filter(
      (book) => !book.deleted && book.status === "Found",
    );

    if (foundBooks.length === 0) {
      setConfirmationModalData({
        title: "No Found Books",
        message: "There are no books marked as 'Found' to remove.",
        confirmText: "OK",
        confirmStyle: "default",
        onConfirm: () => {
          setConfirmationModalVisible(false);
        },
      });
      setConfirmationModalVisible(true);
      return;
    }

    setConfirmationModalData({
      title: "Remove Found Books",
      message: `Are you sure you want to remove ${foundBooks.length} book${
        foundBooks.length !== 1 ? "s" : ""
      } marked as 'Found'?\n\nThis action cannot be undone.`,
      confirmText: "Remove",
      cancelText: "Cancel",
      confirmStyle: "destructive",
      onConfirm: () => {
        setLocalBooks((prevBooks) =>
          prevBooks.map((book) => {
            if (!book.deleted && book.status === "Found") {
              return {
                ...book,
                deleted: true,
                lastEdited: new Date().toISOString(),
                isDirty: true,
              };
            }
            return book;
          }),
        );
        markUnsavedChanges();
        setConfirmationModalVisible(false);
      },
    });
    setConfirmationModalVisible(true);
  }, [localBooks, markUnsavedChanges]);

  // Handler for removing missing books
  const handleRemoveMissing = useCallback(() => {
    const missingBooks = localBooks.filter(
      (book) => !book.deleted && book.status === "Missing",
    );

    if (missingBooks.length === 0) {
      setConfirmationModalData({
        title: "No Missing Books",
        message: "There are no books marked as 'Missing' to remove.",
        confirmText: "OK",
        confirmStyle: "default",
        onConfirm: () => {
          setConfirmationModalVisible(false);
        },
      });
      setConfirmationModalVisible(true);
      return;
    }

    setConfirmationModalData({
      title: "Remove Missing Books",
      message: `Are you sure you want to remove ${missingBooks.length} book${
        missingBooks.length !== 1 ? "s" : ""
      } marked as 'Missing'?\n\nThis action cannot be undone.`,
      confirmText: "Remove",
      cancelText: "Cancel",
      confirmStyle: "destructive",
      onConfirm: () => {
        setLocalBooks((prevBooks) =>
          prevBooks.map((book) => {
            if (!book.deleted && book.status === "Missing") {
              return {
                ...book,
                deleted: true,
                lastEdited: new Date().toISOString(),
                isDirty: true,
              };
            }
            return book;
          }),
        );
        markUnsavedChanges();
        setConfirmationModalVisible(false);
      },
    });
    setConfirmationModalVisible(true);
  }, [localBooks, markUnsavedChanges]);

  // Calculate counts for floating buttons
  const { foundCount, missingCount, selectedOtherCount } = useMemo(() => {
    const activeBooks = localBooks.filter((book) => !book.deleted);
    const found = activeBooks.filter((book) => book.status === "Found").length;
    const missing = activeBooks.filter(
      (book) => book.status === "Missing",
    ).length;
    const selectedOther = activeBooks.filter(
      (book) =>
        book.includeProcessing === true &&
        book.status !== "Found" &&
        book.status !== "Missing",
    ).length;

    return {
      foundCount: found,
      missingCount: missing,
      selectedOtherCount: selectedOther,
    };
  }, [localBooks]);

  // Filter out deleted books for display
  const activeBooks = useMemo(
    () => localBooks.filter((book) => !book.deleted),
    [localBooks],
  );

  // Get books from crop
  const bookCount = activeBooks.length;

  // Memoize stable callback props for CropImage to prevent unnecessary re-renders
  const noop = useCallback(() => {}, []);

  // Render individual book item
  const renderBookItem = useCallback(
    ({ item, index }: { item: Book; index: number }) => {
      return (
        <BookListItem
          book={item}
          index={index}
          onBookUpdate={handleBookUpdate}
          onBookDelete={handleBookDelete}
          cropID={crop.id}
          showAvailabilityBadges={true}
        />
      );
    },
    [handleBookUpdate, handleBookDelete, crop.id],
  );

  // Simplified header - crop image plus book count, scrolling with the list.
  const renderListHeader = useCallback(() => {
    return (
      <>
        <View style={themedStyles.headerContainer}>
          <CropImage
            crop={crop}
            cropName={crop.name}
            cropType={crop.type}
            localImageUri={crop.localImageUri}
            remoteImageUrl={crop.remoteImageUrl}
            imageNeedsUpload={crop.imageNeedsUpload}
            onImageChange={noop}
            onNameChange={noop}
            onTypeChange={noop}
            onSync={noop}
            isSyncing={false}
            hasUnsavedChanges={hasUnsavedChanges}
            isSaving={false}
          />
        </View>

        <View style={themedStyles.countContainer}>
          <Text style={themedStyles.countText}>
            {bookCount} {bookCount === 1 ? "book" : "books"}
          </Text>
        </View>
      </>
    );
  }, [bookCount, crop, hasUnsavedChanges, noop, themedStyles]);

  return (
    <SafeAreaView
      style={themedStyles.container}
      edges={["top", "left", "right", "bottom"]}
    >
      <FlatList
        ref={flatListRef}
        data={activeBooks}
        renderItem={renderBookItem}
        keyExtractor={(item, index) => item._uniqueId || `book-${index}`}
        ListHeaderComponent={renderListHeader}
        contentContainerStyle={themedStyles.listContent}
        initialNumToRender={20}
        maxToRenderPerBatch={20}
        windowSize={10}
        removeClippedSubviews={Platform.OS === "android"}
        onScroll={(event) => {
          setShowScrollToTop(event.nativeEvent.contentOffset.y > 300);
        }}
        scrollEventThrottle={32}
      />

      <HarvestFloatingActionQueue
        foundCount={foundCount}
        missingCount={missingCount}
        selectedOtherCount={selectedOtherCount}
        showScrollToTop={showScrollToTop}
        onRemoveFound={handleRemoveFound}
        onRemoveMissing={handleRemoveMissing}
        onRemoveSelected={() => {}}
        onScrollToTop={handleScrollToTop}
      />

      {/* Confirmation Modal */}
      <ConfirmationModal
        visible={confirmationModalVisible}
        title={confirmationModalData.title}
        message={confirmationModalData.message}
        confirmText={confirmationModalData.confirmText}
        cancelText={confirmationModalData.cancelText}
        confirmStyle={confirmationModalData.confirmStyle}
        onConfirm={confirmationModalData.onConfirm}
        onCancel={() => setConfirmationModalVisible(false)}
      />
    </SafeAreaView>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colours.background,
    },
    listContent: {
      paddingHorizontal: 8,
      paddingBottom: 20,
    },
    headerContainer: {
      marginTop: 8,
      marginBottom: 8,
      backgroundColor: colours.panelBackground,
      borderRadius: 12,
      padding: 16,
      borderWidth: 1,
      borderColor: colours.border,
      ...(Platform.OS === "android" && {
        elevation: 2,
      }),
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.1,
            shadowRadius: 2,
          }
        : null),
    },
    countContainer: {
      backgroundColor: colours.panelBackground,
      borderRadius: 8,
      padding: 12,
      marginTop: 4,
      marginBottom: 8,
      marginHorizontal: 4,
      borderWidth: 1,
      borderColor: colours.border,
    },
    countText: {
      fontSize: 16,
      fontWeight: "600",
      color: colours.text,
      textAlign: "center",
    },
    errorContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
    },
    errorText: {
      fontSize: 16,
      color: colours.warning,
      textAlign: "center",
    },
  });

export default HarvestScreen_DEV;
