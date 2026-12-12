import React, { useCallback, useMemo, useState } from "react";
import {
  FlatList,
  LayoutChangeEvent,
  ListRenderItemInfo,
  View,
  useWindowDimensions,
} from "react-native";
import type { GestureResponderEvent } from "react-native";
import { Book } from "../../types/types";
import type { BadgeSettings } from "../../types/badgeSettings";
import BookGalleryItem from "./BookGalleryItem";

interface BookGalleryWebGridProps {
  books: Book[];
  /** Renders the header block shown above the grid (scrolls with it). */
  renderHeader?: () => React.ReactElement | null;
  onBookPress?: (book: Book, event?: GestureResponderEvent) => void;
  onBookLongPress?: (book: Book) => void;
  onBookUpdate?: (updatedBook: Book, index: number) => void;
  onCheckboxChange?: (book: Book, checked: boolean) => void;
  showBadges?: boolean;
  badgeSettings?: BadgeSettings;
  onScroll?: (event: any) => void;
  /** Ref to the internal list so the parent can scroll back to the top. */
  scrollViewRef?: React.RefObject<any>;
  /** Extra space below the last row, e.g. for a floating action bar. */
  contentBottomInset?: number;
}

// Layout constants — these reproduce the previous CSS grid exactly:
// `repeat(auto-fill, minmax(190px, 1fr))`, gap 12, horizontal padding 16.
const MIN_ITEM_WIDTH = 190;
const GAP = 12;
const HORIZONTAL_PADDING = 16;
const BOTTOM_PADDING = 32;

interface GalleryRow {
  key: string;
  /** Index of the first book of this row within `books`. */
  start: number;
  books: Book[];
}

/**
 * Web-only gallery container for BookGalleryItem.
 *
 * Virtualized: books are grouped into rows and rendered by a FlatList, so only
 * the rows near the viewport are mounted and only their cover images load.
 * (Previously every book in the crop was mounted at once, so a crop of a few
 * thousand books mounted thousands of cards and requested every cover.)
 *
 * Column count and widths are derived from the measured width using the same
 * rule as the old CSS grid, so the layout looks the same and items stay
 * aligned with the header panels (which use marginHorizontal: 16).
 *
 * Imported explicitly in HarvestScreen under a Platform.OS === 'web' guard.
 * Metro resolves BookGalleryItem imports inside here to BookGalleryItem.web.tsx automatically.
 */
const BookGalleryWebGrid: React.FC<BookGalleryWebGridProps> = ({
  books,
  renderHeader,
  onBookPress,
  onBookLongPress,
  onBookUpdate,
  onCheckboxChange,
  showBadges = true,
  badgeSettings,
  onScroll,
  scrollViewRef,
  contentBottomInset = 0,
}) => {
  // Start from the window width so the first paint has sensible columns,
  // then use the list's measured width.
  const { width: windowWidth } = useWindowDimensions();
  const [measuredWidth, setMeasuredWidth] = useState<number | null>(null);
  const containerWidth = measuredWidth ?? windowWidth;

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const width = Math.round(event.nativeEvent.layout.width);
    setMeasuredWidth((prev) => (prev === width ? prev : width));
  }, []);

  const { columns, itemWidth } = useMemo(() => {
    const contentWidth = Math.max(0, containerWidth - HORIZONTAL_PADDING * 2);
    const cols = Math.max(
      1,
      Math.floor((contentWidth + GAP) / (MIN_ITEM_WIDTH + GAP)),
    );
    return {
      columns: cols,
      itemWidth: (contentWidth - GAP * (cols - 1)) / cols,
    };
  }, [containerWidth]);

  const rows = useMemo<GalleryRow[]>(() => {
    const result: GalleryRow[] = [];
    for (let start = 0; start < books.length; start += columns) {
      const rowBooks = books.slice(start, start + columns);
      result.push({
        // Key rows by their first book so a row keeps its identity while
        // books are edited in place.
        key: `${rowBooks[0]?._uniqueId ?? "row"}-${start}`,
        start,
        books: rowBooks,
      });
    }
    return result;
  }, [books, columns]);

  const cellStyle = useMemo(() => ({ width: itemWidth }), [itemWidth]);

  const renderRow = useCallback(
    ({ item, index }: ListRenderItemInfo<GalleryRow>) => (
      <View
        style={{
          flexDirection: "row",
          gap: GAP,
          paddingHorizontal: HORIZONTAL_PADDING,
          marginBottom: index === rows.length - 1 ? 0 : GAP,
        }}
      >
        {item.books.map((book, i) => (
          <View key={book._uniqueId || `gallery-item-${item.start + i}`} style={cellStyle}>
            <BookGalleryItem
              book={book}
              index={item.start + i}
              columnCount={0}
              isChecked={book.includeProcessing ?? false}
              onCheckboxChange={onCheckboxChange}
              onBookPress={onBookPress}
              onBookLongPress={onBookLongPress}
              onBookUpdate={onBookUpdate}
              showBadges={showBadges}
              badgeSettings={badgeSettings}
            />
          </View>
        ))}
      </View>
    ),
    [
      rows.length,
      cellStyle,
      onCheckboxChange,
      onBookPress,
      onBookLongPress,
      onBookUpdate,
      showBadges,
      badgeSettings,
    ],
  );

  const keyExtractor = useCallback((row: GalleryRow) => row.key, []);

  return (
    <FlatList
      ref={scrollViewRef}
      style={{ flex: 1 }}
      data={rows}
      renderItem={renderRow}
      keyExtractor={keyExtractor}
      ListHeaderComponent={renderHeader ? renderHeader() : null}
      contentContainerStyle={{
        paddingBottom: BOTTOM_PADDING + contentBottomInset,
      }}
      onLayout={handleLayout}
      onScroll={onScroll}
      scrollEventThrottle={32}
      showsVerticalScrollIndicator={false}
      // Rows are a few hundred px tall; this keeps roughly 2 screens mounted
      // above and below the viewport.
      initialNumToRender={4}
      maxToRenderPerBatch={4}
      windowSize={5}
      updateCellsBatchingPeriod={50}
    />
  );
};

export default BookGalleryWebGrid;
