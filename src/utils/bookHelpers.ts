import { Book } from "../types/types";

export type ExportSortMode =
  | "original"
  | "title-asc"
  | "title-desc"
  | "author-asc"
  | "author-desc";

/**
 * Filter books to only include "active" books (not soft-deleted)
 * 
 * @param books - Array of books to filter
 * @returns Books where deleted !== true
 */
export function filterActiveBooks(books: Book[]): Book[] {
  return books.filter(book => !book.deleted);
}

/**
 * Count "active" books (not soft-deleted)
 * 
 * @param books - Array of books to count
 * @returns Count of books where deleted !== true
 */
export function countActiveBooks(books: Book[]): number {
  return books.filter(book => !book.deleted).length;
}

function titleSortKey(book: Book): string {
  return (
    book.Title ??
    book.humeLibraryData?.catalog_title ??
    ""
  ).trim();
}

function authorSortKey(book: Book): string {
  return (
    book.Author ??
    book.humeLibraryData?.catalog_author ??
    ""
  ).trim();
}

function compareText(a: string, b: string): number {
  return a.localeCompare(b, undefined, {
    sensitivity: "base",
    numeric: true,
  });
}

/**
 * Sort books for export without mutating source order.
 *
 * - `original` returns a shallow copy preserving incoming order.
 * - Title/Author modes are case-insensitive and deterministic.
 */
export function sortBooksForExport(
  books: Book[],
  mode: ExportSortMode,
): Book[] {
  if (mode === "original") {
    return [...books];
  }

  const decorated = books.map((book, index) => ({
    book,
    index,
    title: titleSortKey(book),
    author: authorSortKey(book),
  }));

  decorated.sort((a, b) => {
    const titleCmp = compareText(a.title, b.title);
    const authorCmp = compareText(a.author, b.author);

    switch (mode) {
      case "title-asc":
        return titleCmp || authorCmp || a.index - b.index;
      case "title-desc":
        return -titleCmp || authorCmp || a.index - b.index;
      case "author-asc":
        return authorCmp || titleCmp || a.index - b.index;
      case "author-desc":
        return -authorCmp || titleCmp || a.index - b.index;
      default:
        return a.index - b.index;
    }
  });

  return decorated.map((item) => item.book);
}

export type SortDirection = "asc" | "desc";

/**
 * Sort books by one column's value without mutating the input.
 *
 * - Empty values always sort last, in either direction.
 * - Ties keep their incoming order.
 */
export function sortBooksByColumn(
  books: Book[],
  getValue: (book: Book) => string | undefined,
  direction: SortDirection,
): Book[] {
  const decorated = books.map((book, index) => ({
    book,
    index,
    value: (getValue(book) ?? "").trim(),
  }));

  decorated.sort((a, b) => {
    if (!a.value !== !b.value) return a.value ? -1 : 1;
    const cmp = compareText(a.value, b.value);
    return (direction === "asc" ? cmp : -cmp) || a.index - b.index;
  });

  return decorated.map((item) => item.book);
}
