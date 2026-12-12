import React, {
  memo,
  useMemo,
  useCallback,
  useState,
  useEffect,
  useRef,
} from "react";
import {
  StyleSheet,
  Text,
  View,
  Image,
  useWindowDimensions,
  TouchableOpacity,
  Animated,
  Platform,
} from "react-native";
import type { GestureResponderEvent } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { lightColours, darkColours } from "../../styles/colours";
import {
  applyCoverImageSizeToUrl,
  toSecureImageUrl,
} from "../../api/coverImageUrl";
import { Book } from "../../types/types";
import { DEFAULT_BADGE_SETTINGS } from "../../types/badgeSettings";
import type { BadgeSettings } from "../../types/badgeSettings";
import { getRecentCheckoutCount } from "../../utils/bookExportFields";
import BookBadgeOverlay from "./BookBadgeOverlay";

interface BookGalleryItemProps {
  book: Book;
  index: number;
  columnCount: number;
  availableWidth?: number;
  isChecked?: boolean;
  onCheckboxChange?: (book: Book, checked: boolean) => void;
  /** Card press. The event is passed so web can read modifier keys (shift-click). */
  onBookPress?: (book: Book, event?: GestureResponderEvent) => void;
  /** Long-press, used to start selecting on touch devices. */
  onBookLongPress?: (book: Book) => void;
  onBookUpdate?: (updatedBook: Book, index: number) => void;
  showBadges?: boolean;
  badgeSettings?: BadgeSettings;
}


/**
 * Memoized BookGalleryItem Component for better performance with large lists
 *
 * Compact gallery view item for displaying book information in a grid layout.
 * Optimized for space efficiency while showing essential book details and cover images.
 *
 * Features:
 * - Responsive layout based on column count
 * - Cover image display with fallback for missing images
 * - Data source attribution
 * - Essential book information (title, author, status)
 * - Visual status indicators with color coding
 * - Text truncation for consistent card heights
 * - Checkbox for selection/processing status
 * - Memoized calculations for better performance
 * - Clickable to open BookEditor
 */
const BookGalleryItem: React.FC<BookGalleryItemProps> = memo(
  ({
    book,
    index,
    columnCount,
    isChecked = false,
    onCheckboxChange,
    onBookPress,
    onBookLongPress,
    onBookUpdate,
    showBadges = true,
    badgeSettings = DEFAULT_BADGE_SETTINGS,
  }) => {
    const { colours, preferredCoverImageSize } = useTheme();
    const titlePresenceAvailability = book.titlePresence?.availability;

    const { width: screenWidth, height: screenHeight } = useWindowDimensions();
    const [coverLoadFailed, setCoverLoadFailed] = useState(false);

    // Reset cover error when the URL changes (e.g. after enrichment provides a new image)
    useEffect(() => {
      setCoverLoadFailed(false);
    }, [book.CoverURL]);

    // Animation refs for loading indicators
    const spinValue = useRef(new Animated.Value(0)).current;

    // Memoize layout calculations
    const layoutData = useMemo(() => {
      const isLandscape = screenWidth > screenHeight;

      // FlatList columnWrapperStyle has paddingHorizontal: 16 (32px total) + gap: 8 between items
      // Items have marginHorizontal: 0 (no horizontal margins on items themselves)
      // This aligns gallery items with other page components (CropImage, HarvestHeader, etc.)
      const containerPadding = 32; // paddingHorizontal: 16 on each side (from columnWrapperStyle)
      const gapBetweenItems = 8; // gap: 8 in columnWrapperStyle
      const totalGapSpace = (columnCount - 1) * gapBetweenItems; // gaps between N columns

      // Calculate available width for items
      const availableWidth = screenWidth - containerPadding - totalGapSpace;
      const itemWidth = availableWidth / columnCount;

      // NEW: Calculate if we're on a very small screen (mobile)
      const isMobile = screenWidth < 600;
      const isVerySmall = screenWidth < 400;

      return {
        adjustedWidth: itemWidth,
        isLandscape,
        isMobile,
        isVerySmall,
        screenWidth,
      };
    }, [screenWidth, screenHeight, columnCount]);

    const themedStyles = getStyles(colours, layoutData.adjustedWidth);

    // Memoize expensive calculations and data extraction
    const bookDisplayData = useMemo(() => {
      const totalTitleCopies = (titlePresenceAvailability ?? []).reduce(
        (total, library) => total + library.available + library.onLoan,
        0,
      );
      const isOnlyItemRemaining =
        (titlePresenceAvailability?.length ?? 0) > 0 && totalTitleCopies === 1;

      return {
        title: book.Title || book.humeLibraryData?.catalog_title || "No title",
        author:
          book.Author || book.humeLibraryData?.catalog_author || "Unknown",
        callNumber: book.humeLibraryData?.item_call_number || null,
        hasCoverImage: !!book.CoverURL,
        hasISBN: !!book.openLibraryData?.Item_isbn,
        isbn: book.openLibraryData?.Item_isbn || null,
        coverURL: applyCoverImageSizeToUrl(
          toSecureImageUrl(book.CoverURL),
          preferredCoverImageSize,
        ),
        status: book.humeLibraryData?.item_status,
        isLoadingIsbn: !!book.isLoadingIsbn,
        isLoadingCover: !!book.isLoadingCover,
        isLoadingMetadata: !!book.isLoadingMetadata,
        isOnlyItemRemaining,
      };
    }, [
      book.Title,
      book.Author,
      book.CoverURL,
      book.humeLibraryData?.catalog_title,
      book.humeLibraryData?.catalog_author,
      book.humeLibraryData?.item_call_number,
      book.humeLibraryData?.item_status,
      book.openLibraryData?.Item_isbn,
      book.isLoadingIsbn,
      book.isLoadingCover,
      book.isLoadingMetadata,
      preferredCoverImageSize,
      titlePresenceAvailability,
    ]);

    // Start animations when loading
    useEffect(() => {
      if (bookDisplayData.isLoadingIsbn || bookDisplayData.isLoadingCover) {
        // Rotation animation
        const spinAnimation = Animated.loop(
          Animated.timing(spinValue, {
            toValue: 1,
            duration: 2000,
            useNativeDriver: true,
          }),
        );

        spinAnimation.start();

        return () => {
          spinAnimation.stop();
        };
      }
    }, [
      bookDisplayData.isLoadingIsbn,
      bookDisplayData.isLoadingCover,
      spinValue,
    ]);

    // FIXED: Handle status change with unique ID preservation - ensure it works regardless of includeProcessing state
    const handleStatusChange = useCallback(
      (newStatus: "Found" | "Missing") => {
        if (onBookUpdate) {
          // NEW: If clicking the same status, clear it; otherwise set the new status
          const updatedStatus =
            book.status === newStatus ? undefined : newStatus;

          const updatedBook = {
            ...book,
            status: updatedStatus,
            includeProcessing: updatedStatus ? true : book.includeProcessing, // Only auto-mark for processing if setting a status
            lastEdited: new Date().toISOString(), // Track edit timestamp for database sync
            _uniqueId: book._uniqueId, // Ensure unique ID is preserved
          };

          onBookUpdate(updatedBook, index);
        } else {
          console.warn(
            `[BookGalleryItem] onBookUpdate not available for book ${book._uniqueId}`,
          );
        }
      },
      [book, index, onBookUpdate],
    );

    // FIXED: Handle checkbox change with unique ID preservation - separate from selection checkbox
    const handleStatusCheckboxChange = useCallback(() => {
      if (onBookUpdate) {
        const updatedBook = {
          ...book,
          includeProcessing: !book.includeProcessing,
          lastEdited: new Date().toISOString(), // Track edit timestamp for database sync
          isDirty: true,
          _uniqueId: book._uniqueId, // Ensure unique ID is preserved
        };

        onBookUpdate(updatedBook, index);
      } else {
        console.warn(
          `[BookGalleryItem] onBookUpdate not available for book ${book._uniqueId}`,
        );
      }
    }, [book, index, onBookUpdate]);

    // FIXED: Handle selection checkbox change (top-right corner) - keep separate
    const handleSelectionCheckboxChange = useCallback(() => {
      if (onCheckboxChange) {
        onCheckboxChange(book, !isChecked);
      }
    }, [onCheckboxChange, book, isChecked]);

    // Handle book tap to open editor
    const handleBookPress = useCallback(
      (event: GestureResponderEvent) => {
        onBookPress?.(book, event);
      },
      [book, onBookPress],
    );

    const handleBookLongPress = useCallback(() => {
      onBookLongPress?.(book);
    }, [book, onBookLongPress]);

    // Memoize no cover message
    const noCoverMessage = useMemo(() => {
      if (bookDisplayData.isLoadingIsbn) {
        return "Fetching ISBN...";
      }
      if (bookDisplayData.isLoadingCover) {
        return "Checking cover..."; // More specific message
      }
      if (!bookDisplayData.hasISBN) {
        return "No ISBN data found";
      }
      return "No cover available"; // More accurate for when ISBN exists but no cover
    }, [
      bookDisplayData.hasISBN,
      bookDisplayData.isLoadingIsbn,
      bookDisplayData.isLoadingCover,
    ]);

    // Create animated rotation transform
    const spinTransform = useMemo(
      () => ({
        transform: [
          {
            rotate: spinValue.interpolate({
              inputRange: [0, 1],
              outputRange: ["0deg", "360deg"],
            }),
          },
        ],
      }),
      [spinValue],
    );

    return (
      <View style={[themedStyles.galleryItemContainer]}>
        <TouchableOpacity
          style={themedStyles.galleryItem}
          onPress={handleBookPress}
          onLongPress={onBookLongPress ? handleBookLongPress : undefined}
          delayLongPress={350}
          accessibilityState={{ selected: isChecked }}
          activeOpacity={0.7}
        >
          {/* Cover Image or No Cover Text */}
          <View style={themedStyles.coverImageContainer}>
            {bookDisplayData.hasCoverImage &&
            bookDisplayData.coverURL &&
            !coverLoadFailed ? (
              <>
                <Image
                  source={{ uri: bookDisplayData.coverURL }}
                  style={
                    themedStyles.coverImage as import("react-native").ImageStyle
                  }
                  resizeMode="contain"
                  onError={() => setCoverLoadFailed(true)}
                />
              </>
            ) : (
              <View style={themedStyles.noCoverContainer}>
                {bookDisplayData.isLoadingIsbn ||
                bookDisplayData.isLoadingCover ? (
                  <View style={themedStyles.loadingContainer}>
                    <Text style={themedStyles.loadingText}>
                      {noCoverMessage}
                    </Text>
                    <Animated.Text
                      style={[themedStyles.loadingSpinner, spinTransform]}
                    >
                      ⟳
                    </Animated.Text>
                  </View>
                ) : (
                  <Text style={themedStyles.noCoverText}>{noCoverMessage}</Text>
                )}
              </View>
            )}

            <BookBadgeOverlay
              showBadges={showBadges}
              badgeSettings={badgeSettings}
              status={bookDisplayData.status}
              isOnlyItemRemaining={bookDisplayData.isOnlyItemRemaining}
              availability={titlePresenceAvailability}
              healthReasons={book.healthReasons}
              checkoutCount={getRecentCheckoutCount(book)}
              hasBarcode={!!book.humeLibraryData?.item_barcode}
            />

            {/* Barcode overlay */}
            {book.humeLibraryData?.item_barcode && (
              <View style={themedStyles.barcodeOverlay}>
                <Text
                  style={themedStyles.barcodeText}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {book.humeLibraryData.item_barcode}
                </Text>
              </View>
            )}

            {/* Status-based overlay for selected items */}
            {isChecked && (
              <View style={themedStyles.selectedOverlay}>
                {book.status === "Found" ? (
                  <Text style={themedStyles.selectedOverlayText}>✓ FOUND</Text>
                ) : book.status === "Missing" ? (
                  <Text style={themedStyles.selectedOverlayText}>
                    ✗ MISSING
                  </Text>
                ) : (
                  <Text style={themedStyles.selectedOverlayText}>
                    ✓ SELECTED
                  </Text>
                )}
              </View>
            )}
          </View>

          {/* Title */}
          <Text
            style={themedStyles.title}
            numberOfLines={2}
            ellipsizeMode="tail"
          >
            {bookDisplayData.title}
          </Text>

          {/* Author */}
          <Text
            style={themedStyles.author}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {bookDisplayData.author}
          </Text>

          {/* NEW: Call Number */}
          {bookDisplayData.callNumber && (
            <Text
              style={themedStyles.callNumber}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {bookDisplayData.callNumber}
            </Text>
          )}

          {/* Status controls row */}
          <View style={themedStyles.statusControlsContainer}>
            {/* Status radio buttons - made more compact for mobile */}
            <View
              style={[
                themedStyles.statusRadioGroup,
                layoutData.isVerySmall &&
                  themedStyles.statusRadioGroupVerySmall,
                layoutData.isMobile && themedStyles.statusRadioGroupMobile,
              ]}
            >
              <TouchableOpacity
                style={[
                  themedStyles.statusRadio,
                  themedStyles.statusRadioFound,
                  book.status === "Found" && themedStyles.statusRadioActive,
                  layoutData.isVerySmall && themedStyles.statusRadioVerySmall,
                  layoutData.isMobile && themedStyles.statusRadioMobile,
                ]}
                onPress={() => {
                  handleStatusChange("Found");
                }}
              >
                <Text
                  style={[
                    themedStyles.statusRadioText,
                    book.status === "Found" &&
                      themedStyles.statusRadioTextActive,
                  ]}
                  numberOfLines={1}
                >
                  Found
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  themedStyles.statusRadio,
                  themedStyles.statusRadioLost,
                  book.status === "Missing" && themedStyles.statusRadioActive,
                  layoutData.isVerySmall && themedStyles.statusRadioVerySmall,
                  layoutData.isMobile && themedStyles.statusRadioMobile,
                ]}
                onPress={() => {
                  handleStatusChange("Missing");
                }}
              >
                <Text
                  style={[
                    themedStyles.statusRadioText,
                    book.status === "Missing" &&
                      themedStyles.statusRadioTextActive,
                  ]}
                  numberOfLines={1}
                >
                  Missing
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>

        {/* RESTORED: Selection checkbox in top-right corner */}
        {onCheckboxChange && (
          <TouchableOpacity
            style={themedStyles.selectionCheckboxTouchArea}
            onPress={handleSelectionCheckboxChange}
            activeOpacity={0.7}
          >
            <View
              style={[
                themedStyles.selectionCheckbox,
                isChecked && themedStyles.selectionCheckboxChecked,
              ]}
            >
              {isChecked && (
                <Text style={themedStyles.selectionCheckmark}>✓</Text>
              )}
            </View>
          </TouchableOpacity>
        )}
      </View>
    );
  },
  // Re-render only when this item's own inputs change. The crop reducer
  // keeps unchanged book objects identical, so comparing `book` by identity
  // catches every edit (title, notes, metadata…) while skipping the rest.
  (prevProps, nextProps) =>
    prevProps.book === nextProps.book &&
    prevProps.index === nextProps.index &&
    prevProps.isChecked === nextProps.isChecked &&
    prevProps.columnCount === nextProps.columnCount &&
    prevProps.showBadges === nextProps.showBadges &&
    prevProps.badgeSettings === nextProps.badgeSettings &&
    prevProps.onCheckboxChange === nextProps.onCheckboxChange &&
    prevProps.onBookPress === nextProps.onBookPress &&
    prevProps.onBookLongPress === nextProps.onBookLongPress &&
    prevProps.onBookUpdate === nextProps.onBookUpdate,
);

// Add display name for debugging
BookGalleryItem.displayName = "BookGalleryItem";

// StyleSheets cached per colour palette and item width, shared by every item
// of the same size instead of being rebuilt on each render.
const stylesCache = new WeakMap<object, Map<number, ReturnType<typeof styles>>>();
const getStyles = (colours: typeof lightColours, itemWidth?: number) => {
  let byWidth = stylesCache.get(colours);
  if (!byWidth) {
    byWidth = new Map();
    stylesCache.set(colours, byWidth);
  }
  const key = itemWidth ?? -1;
  let cached = byWidth.get(key);
  if (!cached) {
    cached = styles(colours, itemWidth);
    byWidth.set(key, cached);
  }
  return cached;
};

const styles = (colours: typeof lightColours, itemWidth?: number) =>
  StyleSheet.create({
    container: {
      backgroundColor: colours.panelBackground,
      margin: 8, // Adjust margin for gallery layout
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
    },
    coverImageContainer: {
      width: "95%",
      aspectRatio: 2 / 3,
      marginBottom: 6,
      position: "relative",
      justifyContent: "center",
      alignItems: "center",
      overflow: "hidden", // Ensure badges don't spill out
    },

    barcodeOverlay: {
      position: "absolute" as const,
      left: 6,
      right: 6,
      bottom: 2,
      minHeight: 16,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 4,
      backgroundColor: "rgba(255, 255, 255, 0.92)",
      justifyContent: "center",
      zIndex: 8,
    },
    barcodeText: {
      color: "#111111",
      textAlign: "center",
      fontSize: 8,
      letterSpacing: 0.5,
      fontWeight: "500",
      fontFamily: "monospace",
    },

    // NEW: Updated selected overlay styles
    selectedOverlay: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: "rgba(0, 0, 0, 0.7)",
      justifyContent: "center",
      alignItems: "center",
      zIndex: 20, // Higher than all other overlays
      borderRadius: 4,
    },

    selectedOverlayText: {
      color: "#FFFFFF", // Changed from colours.panelBackground to white
      fontSize: 16,
      fontWeight: "bold",
      textAlign: "center",
      textShadowColor: "rgba(0, 0, 0, 0.8)",
      textShadowOffset: { width: 1, height: 1 },
      textShadowRadius: 3,
      letterSpacing: 1,
    },

    loadingContainer: {
      alignItems: "center",
      justifyContent: "center",
      padding: 12,
    },
    loadingText: {
      fontSize: 11,
      textAlign: "center",
      color: colours.text,
      marginBottom: 8,
      fontWeight: "500",
    },
    loadingSpinner: {
      fontSize: 24,
      color: colours.primary || "#0071bb",
      fontWeight: "bold",
      marginBottom: 8,
    },
    loadingDots: {
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
    },
    loadingDot: {
      fontSize: 8,
      color: colours.primary || "#0071bb",
      marginHorizontal: 2,
      opacity: 0.6,
    },
    galleryItemContainer: {
      width: itemWidth || 150, // Use calculated width for consistent sizing
      marginBottom: 16,
      position: "relative",
      marginHorizontal: 0,
    },
    galleryItem: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 1,
      borderRadius: 12,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.1,
            shadowRadius: 2,
            elevation: 2,
          }
        : null),
      padding: 6,
      alignItems: "center",
    },
    coverImage: {
      width: "100%",
      height: "100%",
      borderRadius: 4,
      // No ViewStyle/TextStyle props here
    },
    noCoverContainer: {
      width: "100%",
      aspectRatio: 2 / 3,
      marginBottom: 8,
      borderRadius: 4,
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 1,
      justifyContent: "center",
      alignItems: "center",
    },
    noCoverText: {
      fontSize: 11,
      textAlign: "center",
      color: colours.text,
      padding: 8,
    },
    title: {
      fontSize: 12,
      fontWeight: "600",
      textAlign: "center",
      color: colours.text,
      marginBottom: 4,
      minHeight: 32, // NEW: Always allocate space for 2 lines (12px * 1.33 line-height * 2 lines)
      lineHeight: 16, // NEW: Explicit line height for consistent spacing
    },
    author: {
      fontSize: 11,
      color: colours.text,
      textAlign: "center",
      marginBottom: 4,
    },

    // REMOVED: Status text styles since we're using badge instead
    // statusText, onLoanStatus, availableStatus

    // NEW: Status controls container
    statusControlsContainer: {
      width: "100%",
      marginTop: 6, // Reduced from 8
      paddingTop: 6, // Reduced from 8
      borderTopWidth: 1,
      borderTopColor: colours.border,
    },

    // Status radio button styles - base styles
    statusRadioGroup: {
      flexDirection: "row",
      borderRadius: 4,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: colours.border,
      alignSelf: "stretch", // CHANGED: Use full width instead of center
      width: "100%", // CHANGED: Explicitly set to full width
    },

    // NEW: Mobile-specific radio group styles
    statusRadioGroupMobile: {
      borderRadius: 3,
      // REMOVED: maxWidth constraint
    },

    // NEW: Very small screen radio group styles
    statusRadioGroupVerySmall: {
      borderRadius: 2,
      // REMOVED: maxWidth constraint
    },

    statusRadio: {
      paddingVertical: 6, // INCREASED: More padding for better touch targets
      paddingHorizontal: 4, // REDUCED: Less horizontal padding since flex handles width
      borderRightWidth: 1,
      borderRightColor: colours.border,
      backgroundColor: colours.panelBackground,
      flex: 1, // This makes each button take equal width
      alignItems: "center",
      justifyContent: "center",
      minHeight: 32, // INCREASED: Better touch target
    },

    // NEW: Mobile-specific radio button styles
    statusRadioMobile: {
      paddingVertical: 5, // Slightly reduced padding
      paddingHorizontal: 2, // Minimal horizontal padding
      minHeight: 28, // Smaller minimum height
    },

    // NEW: Very small screen radio button styles
    statusRadioVerySmall: {
      paddingVertical: 4, // Further reduced padding
      paddingHorizontal: 1, // Minimal horizontal padding
      minHeight: 24, // Even smaller minimum height
    },

    statusRadioFound: {
      backgroundColor: colours.panelBackground,
    },

    statusRadioLost: {
      backgroundColor: colours.panelBackground,
    },

    statusRadioUnknown: {
      backgroundColor: colours.panelBackground,
      borderRightWidth: 0,
    },

    statusRadioActive: {
      backgroundColor: colours.background,
    },

    statusRadioText: {
      fontSize: 8, // INCREASED: Slightly larger for better readability
      fontWeight: "500",
      color: colours.idleText,
      textAlign: "center",
    },

    statusRadioTextActive: {
      color: colours.text,
      fontWeight: "600",
    },

    // KEPT: Selection checkbox styles for top-right corner
    selectionCheckboxTouchArea: {
      position: "absolute",
      top: -8,
      right: -8,
      width: 40,
      height: 40,
      justifyContent: "center",
      alignItems: "center",
      borderRadius: 20,
    },

    selectionCheckbox: {
      width: 20,
      height: 20,
      borderWidth: 2,
      borderColor: colours.border,
      borderRadius: 10,
      backgroundColor: colours.panelBackground,
      justifyContent: "center",
      alignItems: "center",
    },

    selectionCheckboxChecked: {
      backgroundColor: colours.text,
      borderColor: colours.text,
    },

    selectionCheckmark: {
      color: colours.panelBackground,
      fontSize: 14,
      fontWeight: "bold",
    },

    // NEW: Call number styles
    callNumber: {
      fontSize: 10,
      color: colours.text,
      textAlign: "center",
      marginBottom: 4,
      opacity: 0.7,
      fontWeight: "500",
    },
  });

export default BookGalleryItem;
