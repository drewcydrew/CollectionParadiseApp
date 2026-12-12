import { Book } from "../types/types";

// Locations derived from a checkout-history array, cached by the array's
// identity. Unchanged books keep the same history array, so rebuilding the map
// after an edit reuses earlier results — and returns the same location arrays,
// letting memoized rows skip re-rendering.
const locationsCache = new WeakMap<object, string[]>();

function locationsFromHistory(history: any[]): string[] {
  const cached = locationsCache.get(history);
  if (cached) return cached;
  const locations = Array.from(
    new Set(
      history
        .filter((entry) => entry.count > 0)
        .map((entry) =>
          typeof entry.location === "string" && entry.location.trim()
            ? entry.location.trim()
            : "Unknown",
        ),
    ),
  ).sort((a, b) => a.localeCompare(b));
  locationsCache.set(history, locations);
  return locations;
}

/**
 * Maps each book's _uniqueId to distinct locations where its title has checkout
 * activity. Books without saved title-presence checkout history are absent.
 */
export function buildPreviousLocationsByBook(
  books: Book[],
): Map<string, string[]> {
  const result = new Map<string, string[]>();
  books.forEach((book) => {
    if (book.deleted || !book._uniqueId) return;
    const history = book.titlePresence?.checkoutHistory;
    if (!Array.isArray(history)) return;

    const locations = locationsFromHistory(history);
    if (locations.length > 0) result.set(book._uniqueId, locations);
  });
  return result;
}
