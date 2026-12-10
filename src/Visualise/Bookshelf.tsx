import React, { useMemo } from "react";
import Svg, { G, Rect, Line, Text as SvgText } from "react-native-svg";
import { Book } from "../types/types";
import { lightColours } from "../styles/colours";
import BookSpine from "./BookSpine";

interface BookshelfProps {
  books: Book[];
  colours: typeof lightColours;
  containerWidth: number;
  containerHeight: number;
}

const Bookshelf: React.FC<BookshelfProps> = ({
  books,
  colours,
  containerWidth,
  containerHeight,
}) => {
  const SHELF_HEIGHT = 220;
  const SHELF_THICKNESS = 8;
  const SHELF_PADDING = 20;
  const CENTER_GAP = 20; // Gap between two columns
  const MIN_SPINE_WIDTH = 25;
  const MAX_SPINE_WIDTH = 60;

  // Calculate column width for two-column layout
  const columnWidth = (containerWidth - CENTER_GAP - 2 * SHELF_PADDING) / 2;

  // Color palette for book spines (using theme graph colors)
  const spineColors = [
    colours.graph1,
    colours.graph2,
    colours.graph3,
    colours.graph4,
    colours.graph5,
    colours.graph6,
    colours.graph7,
    colours.graph8,
    colours.graph9,
    colours.graph10,
    colours.graph11,
    colours.graph12,
    colours.graph13,
    colours.graph14,
    colours.graph15,
    colours.graph16,
    colours.graph17,
    colours.graph18,
    colours.graph19,
    colours.graph20,
  ];

  // Calculate spine width based on page count with some randomness
  const getSpineWidth = (book: Book, index: number): number => {
    const pageCount = book.openLibraryData?.Page_Count || 200;
    // Base width on page count, with some variation
    const baseWidth = Math.min(
      MAX_SPINE_WIDTH,
      Math.max(MIN_SPINE_WIDTH, pageCount / 8),
    );
    // Add slight randomness for visual variety (±10%)
    const randomFactor = 0.9 + ((index * 37) % 20) / 100; // Deterministic "random"
    return baseWidth * randomFactor;
  };

  // Layout books into shelves grouped by collection
  const shelves = useMemo(() => {
    // First, group books by collection
    const booksByCollection = new Map<string, Book[]>();

    books.forEach((book) => {
      const collection =
        book.humeLibraryData?.item_collection || "Unknown Collection";
      if (!booksByCollection.has(collection)) {
        booksByCollection.set(collection, []);
      }
      booksByCollection.get(collection)!.push(book);
    });

    // Create 20-slot collections with books scattered among blanks
    const SLOTS_PER_COLLECTION = 20;
    const expandedBooksByCollection = new Map<string, (Book | null)[]>();

    booksByCollection.forEach((collectionBooks, collectionName) => {
      const slots: (Book | null)[] = new Array(SLOTS_PER_COLLECTION).fill(null);

      // Randomly distribute actual books among the slots
      const availableSlots = Array.from(
        { length: SLOTS_PER_COLLECTION },
        (_, i) => i,
      );

      collectionBooks.forEach((book) => {
        if (availableSlots.length > 0) {
          // Pick a random slot
          const randomIndex = Math.floor(Math.random() * availableSlots.length);
          const slotIndex = availableSlots[randomIndex];
          slots[slotIndex] = book;
          // Remove this slot from available slots
          availableSlots.splice(randomIndex, 1);
        }
      });

      expandedBooksByCollection.set(collectionName, slots);
    });

    // Now create shelves for each collection
    const shelfArray: Array<{
      collectionName: string;
      books: Array<{ book: Book | null; width: number; x: number }>;
      y: number;
      column: number; // Column index instead of left/right
      shelfHeight: number;
      shelfThickness: number;
      columnWidth: number; // Store column width for rendering
    }> = [];

    const totalCollections = expandedBooksByCollection.size;

    // Calculate optimal layout to fit all shelves on screen
    // Determine how many columns can fit based on screen width
    const MIN_COLUMN_WIDTH = 300; // Minimum width per column
    const maxPossibleColumns = Math.floor(containerWidth / MIN_COLUMN_WIDTH);
    const optimalColumns = Math.max(
      1,
      Math.min(maxPossibleColumns, totalCollections),
    );

    // Calculate actual column dimensions
    const totalGaps = (optimalColumns - 1) * CENTER_GAP;
    const actualColumnWidth = (containerWidth - totalGaps) / optimalColumns;

    const rowsNeeded = Math.ceil(totalCollections / optimalColumns);

    // Calculate shelf height to fit all rows in containerHeight
    const verticalSpacing = 50; // Space between shelves
    const labelHeight = 30; // Space for collection label
    const availableHeight = containerHeight - 100; // Leave some padding
    const scaledShelfHeight = Math.max(
      100, // Minimum shelf height
      Math.min(
        220, // Maximum shelf height (original)
        Math.floor(
          (availableHeight - rowsNeeded * (verticalSpacing + labelHeight)) /
            rowsNeeded,
        ),
      ),
    );
    const scaledShelfThickness = Math.max(
      4,
      Math.floor(scaledShelfHeight / 27.5),
    ); // Proportional to height

    // Track Y position for each column
    const columnYPositions: number[] = new Array(optimalColumns).fill(0);

    // Process each collection
    let collectionIndex = 0;
    expandedBooksByCollection.forEach((collectionSlots, collectionName) => {
      // Distribute collections across columns in a grid pattern
      const columnIdx = collectionIndex % optimalColumns;
      const columnX = columnIdx * (actualColumnWidth + CENTER_GAP);
      const currentY = columnYPositions[columnIdx];

      // Calculate fixed width per book to fit all 20 on one shelf
      const availableWidth = actualColumnWidth - 2 * SHELF_PADDING;
      const totalGaps = collectionSlots.length - 1;
      const gapWidth = 2; // 2px gap between books
      const bookWidth =
        (availableWidth - totalGaps * gapWidth) / collectionSlots.length;

      // Create single shelf with all books
      const currentShelf: Array<{
        book: Book | null;
        width: number;
        x: number;
      }> = [];
      let currentX = SHELF_PADDING;

      collectionSlots.forEach((bookOrNull, index) => {
        // Use fixed width for all books to fit on one shelf
        currentShelf.push({
          book: bookOrNull,
          width: bookWidth,
          x: currentX,
        });

        currentX += bookWidth + gapWidth;
      });

      // Add the shelf for this collection
      shelfArray.push({
        collectionName,
        books: currentShelf,
        y: currentY,
        column: columnIdx, // Store column index
        shelfHeight: scaledShelfHeight,
        shelfThickness: scaledShelfThickness,
        columnWidth: actualColumnWidth,
      });

      // Update this column's Y position
      columnYPositions[columnIdx] =
        currentY + scaledShelfHeight + scaledShelfThickness + verticalSpacing;
      collectionIndex++;
    });

    return shelfArray;
  }, [books, containerWidth, columnWidth, containerHeight]);

  // Calculate total height needed (max of both columns)
  const totalHeight = Math.max(
    containerHeight,
    shelves.length > 0
      ? Math.max(
          ...shelves.map(
            (shelf) => shelf.y + shelf.shelfHeight + shelf.shelfThickness + 100,
          ),
        )
      : 100,
  );

  return (
    <Svg width={containerWidth} height={totalHeight}>
      {shelves.map((shelf, shelfIndex) => {
        const columnX = shelf.column * (shelf.columnWidth + CENTER_GAP);

        return (
          <G
            key={`shelf-${shelfIndex}-${shelf.collectionName}-${shelf.column}`}
          >
            {/* Collection label */}
            <SvgText
              x={columnX + SHELF_PADDING}
              y={shelf.y + 20}
              fill={colours.text}
              fontSize={16}
              fontWeight="700"
            >
              {shelf.collectionName}
            </SvgText>

            {/* Render books on this shelf */}
            {shelf.books.map((item, bookIndex) => (
              <BookSpine
                key={
                  item.book?._uniqueId ||
                  `slot-${shelfIndex}-${bookIndex}-${Math.random()}`
                }
                book={item.book}
                isBlank={item.book === null}
                x={columnX + item.x}
                y={shelf.y + 30}
                width={item.width}
                height={shelf.shelfHeight}
                color={
                  spineColors[
                    (shelfIndex * shelf.books.length + bookIndex) %
                      spineColors.length
                  ]
                }
                colours={colours}
                index={shelfIndex * 100 + bookIndex}
              />
            ))}

            {/* Shelf plank (column-width only) */}
            <Rect
              x={columnX}
              y={shelf.y + shelf.shelfHeight + 30}
              width={shelf.columnWidth}
              height={shelf.shelfThickness}
              fill={colours.border}
            />

            {/* Shelf shadow */}
            <Line
              x1={columnX}
              y1={shelf.y + shelf.shelfHeight + 30 + shelf.shelfThickness}
              x2={columnX + shelf.columnWidth}
              y2={shelf.y + shelf.shelfHeight + 30 + shelf.shelfThickness}
              stroke={colours.text}
              strokeWidth={1}
              opacity={0.1}
            />
          </G>
        );
      })}
    </Svg>
  );
};

export default Bookshelf;
