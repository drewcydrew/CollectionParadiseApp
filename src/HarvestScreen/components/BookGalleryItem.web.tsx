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
} from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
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
  onBookPress?: (book: Book) => void;
  onBookUpdate?: (updatedBook: Book, index: number) => void;
  showBadges?: boolean;
  badgeSettings?: BadgeSettings;
}

/**
 * Web-optimised BookGalleryItem component.
 *
 * Differences from the native version (BookGalleryItem.tsx):
 * - Larger fonts and padding for desktop readability
 * - cursor: pointer + hover highlight with smooth box-shadow transition
 * - No Found/Missing radio buttons — editing is done via click-to-open BookEditor
 * - Column layout managed externally by BookGalleryWebGrid (flexbox, not FlatList numColumns)
 *
 * Metro/webpack automatically picks this file over BookGalleryItem.tsx on web.
 */
const BookGalleryItem: React.FC<BookGalleryItemProps> = memo(
  ({
    book,
    index,
    columnCount,
    availableWidth,
    isChecked = false,
    onCheckboxChange,
    onBookPress,
    onBookUpdate,
    showBadges = true,
    badgeSettings = DEFAULT_BADGE_SETTINGS,
  }) => {
    const { colours, preferredCoverImageSize } = useTheme();
    const titlePresenceAvailability = book.titlePresence?.availability;

    const { width: screenWidth, height: screenHeight } = useWindowDimensions();
    const [coverLoadFailed, setCoverLoadFailed] = useState(false);
    const [isHovered, setIsHovered] = useState(false);

    useEffect(() => {
      setCoverLoadFailed(false);
    }, [book.CoverURL]);

    const spinValue = useRef(new Animated.Value(0)).current;

    const themedStyles = styles(colours);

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

    useEffect(() => {
      if (bookDisplayData.isLoadingIsbn || bookDisplayData.isLoadingCover) {
        const spinAnimation = Animated.loop(
          Animated.timing(spinValue, {
            toValue: 1,
            duration: 2000,
            useNativeDriver: false,
          }),
        );
        spinAnimation.start();
        return () => spinAnimation.stop();
      }
    }, [
      bookDisplayData.isLoadingIsbn,
      bookDisplayData.isLoadingCover,
      spinValue,
    ]);

    const handleBookPress = useCallback(() => {
      onBookPress?.(book);
    }, [book, onBookPress]);

    const handleSelectionCheckboxChange = useCallback(() => {
      if (onCheckboxChange) {
        onCheckboxChange(book, !isChecked);
      }
    }, [onCheckboxChange, book, isChecked]);

    const noCoverMessage = useMemo(() => {
      if (bookDisplayData.isLoadingIsbn) return "Fetching ISBN...";
      if (bookDisplayData.isLoadingCover) return "Checking cover...";
      if (!bookDisplayData.hasISBN) return "No ISBN data found";
      return "No cover available";
    }, [
      bookDisplayData.hasISBN,
      bookDisplayData.isLoadingIsbn,
      bookDisplayData.isLoadingCover,
    ]);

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
          style={[
            themedStyles.galleryItem,
            isHovered && themedStyles.galleryItemHovered,
          ]}
          onPress={handleBookPress}
          activeOpacity={0.85}
          // @ts-ignore — web-only props
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          {/* Cover Image or No Cover placeholder */}
          <View style={themedStyles.coverImageContainer}>
            {bookDisplayData.hasCoverImage &&
            bookDisplayData.coverURL &&
            !coverLoadFailed ? (
              <Image
                source={{ uri: bookDisplayData.coverURL }}
                style={
                  themedStyles.coverImage as import("react-native").ImageStyle
                }
                resizeMode="contain"
                onError={() => setCoverLoadFailed(true)}
              />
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

            {/* Selection overlay */}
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

            {/* Metadata hover overlay */}
            {isHovered &&
              !isChecked &&
              (book.openLibraryData?.Publisher ||
                book.openLibraryData?.Published_Date ||
                book.openLibraryData?.Description ||
                book.openLibraryData?.Subjects?.length) && (
                <View style={themedStyles.metadataOverlay}>
                  <Text style={themedStyles.metadataTitle} numberOfLines={2}>
                    {bookDisplayData.title}
                  </Text>
                  {[
                    book.openLibraryData?.Publisher,
                    book.openLibraryData?.Published_Date,
                  ].filter(Boolean).length > 0 && (
                    <Text
                      style={themedStyles.metadataMetaInfo}
                      numberOfLines={1}
                    >
                      {[
                        book.openLibraryData?.Publisher,
                        book.openLibraryData?.Published_Date,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                  )}
                  {(book.openLibraryData?.Description ||
                    book.openLibraryData?.Subjects?.length) && (
                    <Text
                      style={themedStyles.metadataDescription}
                      numberOfLines={6}
                    >
                      {book.openLibraryData?.Description ||
                        book.openLibraryData!.Subjects!.join(", ")}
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

          {/* Call Number */}
          {bookDisplayData.callNumber && (
            <Text
              style={themedStyles.callNumber}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {bookDisplayData.callNumber}
            </Text>
          )}

          {/* Web: tap hint instead of radio buttons */}
          <Text style={themedStyles.tapHint}>Tap to edit</Text>
        </TouchableOpacity>

        {/* Selection checkbox — top-right corner */}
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
  (prevProps, nextProps) => {
    return (
      prevProps.book._uniqueId === nextProps.book._uniqueId &&
      prevProps.isChecked === nextProps.isChecked &&
      prevProps.columnCount === nextProps.columnCount &&
      prevProps.showBadges === nextProps.showBadges &&
      prevProps.badgeSettings === nextProps.badgeSettings &&
      prevProps.book.includeProcessing === nextProps.book.includeProcessing &&
      prevProps.book.status === nextProps.book.status &&
      prevProps.book.CoverURL === nextProps.book.CoverURL &&
      prevProps.book.dataSource === nextProps.book.dataSource &&
      prevProps.book.openLibraryData?.Item_isbn ===
        nextProps.book.openLibraryData?.Item_isbn &&
      prevProps.book.humeLibraryData?.item_barcode ===
        nextProps.book.humeLibraryData?.item_barcode &&
      prevProps.book.humeLibraryData?.item_status ===
        nextProps.book.humeLibraryData?.item_status &&
      prevProps.book.healthReasons?.join(",") === nextProps.book.healthReasons?.join(",") &&
      getRecentCheckoutCount(prevProps.book) === getRecentCheckoutCount(nextProps.book) &&
      prevProps.book.titlePresence?.availability ===
        nextProps.book.titlePresence?.availability &&
      prevProps.book.isLoadingIsbn === nextProps.book.isLoadingIsbn &&
      prevProps.book.isLoadingCover === nextProps.book.isLoadingCover &&
      prevProps.book.isLoadingMetadata === nextProps.book.isLoadingMetadata &&
      prevProps.book.isbnLookupAttempted ===
        nextProps.book.isbnLookupAttempted &&
      prevProps.book.coverLookupAttempted ===
        nextProps.book.coverLookupAttempted &&
      prevProps.book.metadataLookupAttempted ===
        nextProps.book.metadataLookupAttempted
    );
  },
);

BookGalleryItem.displayName = "BookGalleryItem.web";

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    galleryItemContainer: {
      width: "100%" as any,
      position: "relative",
      // @ts-ignore — web-only
      cursor: "pointer",
    },
    galleryItem: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 1,
      borderRadius: 12,
      // @ts-ignore — web-only
      boxShadow: "0 1px 4px rgba(0,0,0,0.10)",
      // @ts-ignore — web-only
      transitionDuration: "160ms",
      // @ts-ignore — web-only
      transitionProperty: "box-shadow, transform",
      padding: 10,
      alignItems: "center",
    },
    galleryItemHovered: {
      // @ts-ignore — web-only
      boxShadow: "0 6px 20px rgba(0,0,0,0.18)",
      transform: [{ scale: 1.025 }],
    },
    coverImageContainer: {
      width: "95%",
      aspectRatio: 2 / 3,
      marginBottom: 8,
      position: "relative",
      justifyContent: "center",
      alignItems: "center",
      overflow: "hidden",
    },
    coverImage: {
      width: "100%",
      height: "100%",
      borderRadius: 4,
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
      fontSize: 12,
      textAlign: "center",
      color: colours.text,
      padding: 8,
    },

    barcodeOverlay: {
      position: "absolute" as const,
      left: 6,
      right: 6,
      bottom: 2,
      minHeight: 18,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 4,
      backgroundColor: "rgba(255, 255, 255, 0.92)",
      justifyContent: "center",
      zIndex: 8,
      // @ts-ignore — web-only
      boxShadow: "0 1px 2px rgba(0,0,0,0.15)",
    },
    barcodeText: {
      color: "#111111",
      textAlign: "center",
      fontSize: 9,
      letterSpacing: 0.6,
      fontWeight: "500" as const,
      fontFamily: '"Courier New", monospace',
    },

    selectedOverlay: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: "rgba(0, 0, 0, 0.7)",
      justifyContent: "center",
      alignItems: "center",
      zIndex: 20,
      borderRadius: 4,
    },
    metadataOverlay: {
      position: "absolute" as const,
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: "rgba(0, 0, 0, 0.82)",
      zIndex: 15,
      borderRadius: 4,
      padding: 8,
      justifyContent: "flex-start" as const,
      // @ts-ignore — web-only
      overflowY: "auto",
    },
    metadataTitle: {
      color: "#ffffff",
      fontSize: 15,
      fontWeight: "700" as const,
      marginBottom: 5,
      lineHeight: 20,
    },
    metadataMetaInfo: {
      color: "rgba(255, 255, 255, 0.72)",
      fontSize: 12,
      marginBottom: 7,
      lineHeight: 16,
    },
    metadataDescription: {
      color: "rgba(255, 255, 255, 0.9)",
      fontSize: 13,
      fontStyle: "italic" as const,
      lineHeight: 19,
    },
    selectedOverlayText: {
      color: "#FFFFFF",
      fontSize: 16,
      fontWeight: "bold",
      textAlign: "center",
      // @ts-ignore — web-only text-shadow shorthand
      textShadow: "1px 1px 3px rgba(0, 0, 0, 0.8)",
      letterSpacing: 1,
    },

    loadingContainer: {
      alignItems: "center",
      justifyContent: "center",
      padding: 12,
    },
    loadingText: {
      fontSize: 12,
      textAlign: "center",
      color: colours.text,
      marginBottom: 8,
      fontWeight: "500",
    },
    loadingSpinner: {
      fontSize: 26,
      color: colours.primary || "#0071bb",
      fontWeight: "bold",
      marginBottom: 8,
    },

    title: {
      fontSize: 14,
      fontWeight: "600",
      textAlign: "center",
      color: colours.text,
      marginBottom: 4,
      minHeight: 38,
      lineHeight: 19,
    },
    author: {
      fontSize: 12,
      color: colours.text,
      textAlign: "center",
      marginBottom: 4,
    },
    callNumber: {
      fontSize: 11,
      color: colours.text,
      textAlign: "center",
      marginBottom: 4,
      opacity: 0.7,
      fontWeight: "500",
    },
    tapHint: {
      fontSize: 10,
      color: colours.idleText,
      textAlign: "center",
      marginTop: 6,
      paddingTop: 6,
      borderTopWidth: 1,
      borderTopColor: colours.border,
      width: "100%",
    },

    selectionCheckboxTouchArea: {
      position: "absolute",
      top: -8,
      right: -8,
      width: 40,
      height: 40,
      justifyContent: "center",
      alignItems: "center",
      borderRadius: 20,
      // @ts-ignore — web-only
      cursor: "pointer",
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
  });

export default BookGalleryItem;
