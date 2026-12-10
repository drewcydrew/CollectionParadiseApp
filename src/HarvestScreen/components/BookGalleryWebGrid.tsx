import React from "react";
import { View, ScrollView } from "react-native";
import { Book } from "../../types/types";
import type { BadgeSettings } from "../../types/badgeSettings";
import BookGalleryItem from "./BookGalleryItem";

interface BookGalleryWebGridProps {
  books: Book[];
  header?: React.ReactNode;
  onBookPress?: (book: Book) => void;
  onBookUpdate?: (updatedBook: Book, index: number) => void;
  onCheckboxChange?: (book: Book, checked: boolean) => void;
  showBadges?: boolean;
  badgeSettings?: BadgeSettings;
  onScroll?: (event: any) => void;
  /** Ref forwarded to the internal ScrollView so the parent can call scrollTo({ y: 0 }). */
  scrollViewRef?: React.RefObject<any>;
}

/**
 * Web-only gallery container for BookGalleryItem.
 *
 * Uses CSS Grid with `repeat(auto-fill, minmax(180px, 1fr))` so items
 * automatically reflow based on available width, always filling the full row.
 * This guarantees right-edge alignment with the header panels (HarvestHeader,
 * CropImage) which all use marginHorizontal: 16.
 *
 * Imported explicitly in HarvestScreen under a Platform.OS === 'web' guard.
 * Metro resolves BookGalleryItem imports inside here to BookGalleryItem.web.tsx automatically.
 */
const BookGalleryWebGrid: React.FC<BookGalleryWebGridProps> = ({
  books,
  header,
  onBookPress,
  onBookUpdate,
  onCheckboxChange,
  showBadges = true,
  badgeSettings,
  onScroll,
  scrollViewRef,
}) => {
  return (
    <ScrollView
      ref={scrollViewRef}
      style={{ flex: 1 }}
      showsVerticalScrollIndicator={false}
      onScroll={onScroll}
      scrollEventThrottle={32}
    >
      {header}
      <View
        // @ts-ignore — CSS Grid properties are web-only
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))",
          gap: 12,
          paddingHorizontal: 16,
          paddingBottom: 32,
          width: "100%",
        }}
      >
        {books.map((book, i) => (
          <BookGalleryItem
            key={book._uniqueId || `gallery-item-${i}`}
            book={book}
            index={i}
            columnCount={0}
            isChecked={book.includeProcessing ?? false}
            onCheckboxChange={onCheckboxChange}
            onBookPress={onBookPress}
            onBookUpdate={onBookUpdate}
            showBadges={showBadges}
            badgeSettings={badgeSettings}
          />
        ))}
      </View>
    </ScrollView>
  );
};

export default BookGalleryWebGrid;
