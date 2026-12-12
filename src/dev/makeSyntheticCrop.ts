import { Book } from "../types/types";

/**
 * DEV ONLY — builds `count` realistic-looking books for performance testing of
 * large crops (cover URL, checkout history, metadata, title presence).
 *
 * In a development build on web, CropProvider exposes
 *   window.__createSyntheticCrop(count)
 * which creates and opens a crop of that size in the active garden, e.g.
 *   await window.__createSyntheticCrop(10000)
 * then navigate to Harvest to profile it.
 */
export function makeSyntheticBooks(count: number): Book[] {
  const statuses = ["AVAILABLE", "ON-LOAN", "MISSING", "IN-TRANSIT"];
  const libraries = ["CEN", "NTH", "STH", "EST", "WST"];
  const collections = ["AF", "ANF", "JF", "JNF", "YA"];
  const now = new Date().toISOString();
  // Covers are served by the local dev server (one distinct URL per book), so
  // profiling exercises per-card image loading without calling any external
  // cover service.
  const coverOrigin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "http://localhost:8081";

  return Array.from({ length: count }, (_, i) => {
    const isbn = String(9780000000000 + ((i * 7919) % 1000000));
    const library = libraries[i % libraries.length];
    return {
      Title: `Synthetic Title ${i + 1}`,
      Author: `Author ${(i % 997) + 1}`,
      CoverURL: `${coverOrigin}/favicon.ico?syntheticCover=${i}`,
      dataSource: "synthetic",
      lastEdited: now,
      openLibraryData: {
        Item_isbn: isbn,
        Publisher: "Synthetic Press",
        Published_Date: String(1990 + (i % 35)),
        Description: "Generated for performance testing.",
      },
      humeLibraryData: {
        item_barcode: `SYN${String(i).padStart(8, "0")}`,
        item_library_code: library,
        item_collection: collections[i % collections.length],
        item_call_number: `${(i % 900) + 100}.${i % 10} SYN`,
        item_status: statuses[i % statuses.length],
        item_type: "BOOK",
        catalog_title: `Synthetic Title ${i + 1}`,
        catalog_author: `Author ${(i % 997) + 1}`,
        item_created_date: "2020-01-01",
        item_last_activity_date: "2024-06-01",
        item_legacy_total_charges: i % 40,
      },
      checkoutHistory: Array.from({ length: 12 }, (_, m) => ({
        month: `2024-${String(m + 1).padStart(2, "0")}`,
        count: (i + m) % 5,
      })),
      titlePresence: {
        availability: [
          { libraryCode: library, available: 1, onLoan: i % 2 },
        ],
        checkoutHistory: [
          { location: library, count: (i % 3) + 1 },
          { location: libraries[(i + 1) % libraries.length], count: i % 2 },
        ],
      },
    } as unknown as Book;
  });
}
