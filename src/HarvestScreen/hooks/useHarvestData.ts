import { useMemo, useCallback, useEffect } from "react";
import { useWindowDimensions, Platform } from "react-native";
import { Book } from "../../types/types";
import { HarvestState } from "./useHarvestState";
import { generateChartData } from "../generateChartData";
import { useCollectionGroups } from "../../hooks/useCollectionGroups";
import {
  getTitlePresenceIsOnlyCopy,
  getTitlePresenceLibraryCodes,
} from "./useBookAvailabilityLookup";
import { buildPreviousLocationsByBook } from "../titleLocationHistory";
import { notesContainsQuery } from "../components/BookTableColumns";

export interface HarvestData {
  filteredBooks: Book[];
  columnsPerRow: number;
  sectionListData: any[]; // NEW: Unified data for SectionList
  listData: Book[]; // DEPRECATED: Keep for backward compatibility
  galleryData: Book[]; // DEPRECATED: Keep for backward compatibility
  chartData: any; // DEPRECATED: Keep for backward compatibility
  selectedCount: number;
  allVisibleSelected: boolean;
  allBooksSelected: boolean;
  previousLocationsByBook: Map<string, string[]>;
  /** Filtered books ignoring the barcode column filter; source for location charts. */
  locationChartBooks: Book[];
  getChartSections: () => any;
  foundCount: number; // NEW: Count of books marked as "Found"
  missingCount: number; // NEW: Count of books marked as "Missing"
  selectedOtherCount: number; // NEW: Count of selected books that are not Found or Missing
  noStatusCount: number; // NEW: Count of books with no selection status
  /** Selected books that repeat an earlier selected book's author + title. */
  duplicateCount: number;
  /** Number of non-deleted books in the crop. */
  activeCount: number;
  /** True while at least one book is selected: taps toggle selection instead of opening the editor. */
  selectionMode: boolean;
}

/** Author + title key used to detect duplicate books. */
export const getDuplicateKey = (book: Book): string => {
  const author = (book.Author || book.humeLibraryData?.catalog_author || "")
    .trim()
    .toLowerCase();
  const title = (book.Title || book.humeLibraryData?.catalog_title || "")
    .trim()
    .toLowerCase();
  return `${author}|||${title}`;
};

export const useHarvestData = (localBooks: Book[], state: HarvestState, crop?: any): HarvestData => {
  const { width, height } = useWindowDimensions();

  // Calculate number of columns based on screen dimensions and platform
  const columnsPerRow = useMemo(() => {
    if (Platform.OS === "web") {
      // Web: wider breakpoints for desktop screens
      if (width < 600) return 3;
      if (width < 900) return 4;
      if (width < 1200) return 5;
      if (width < 1600) return 6;
      return 7;
    }

    const isLandscape = width > height;
    const isMobile = width < 768;

    if (isLandscape && isMobile) {
      // Mobile landscape - be more conservative to avoid overlapping
      return 3;
    } else if (isLandscape) {
      if (width < 900) return 5;
      if (width < 1200) return 6;
      return 7;
    } else {
      // Portrait mode
      if (width < 500) return 3;
      if (width < 900) return 4;
      if (width < 1200) return 5;
      return 6;
    }
  }, [width, height]);

  // Text search filter function - memoized to prevent recreation
  // Enhanced to support word-based matching for more permissive searches
  const filterBooksByText = useMemo(() => {
    return (books: Book[], searchText: string) => {
      if (!searchText.trim()) return books;
      
      // Split search text into individual words (tokens) for flexible matching
      // This allows "James Patterson" to match "Patterson, James"
      const searchWords = searchText
        .toLowerCase()
        .trim()
        .split(/\s+/) // Split by whitespace
        .filter(word => word.length > 0); // Remove empty strings
      
      if (searchWords.length === 0) return books;

      return books.filter((book) => {
        // Helper function: Check if all search words appear in a field
        const fieldContainsAllWords = (fieldValue: string) => {
          const fieldLower = fieldValue.toLowerCase();
          return searchWords.every(word => fieldLower.includes(word));
        };

        // Check Title field
        const title = book.Title || book.humeLibraryData?.catalog_title || "";
        if (fieldContainsAllWords(title)) return true;

        // Check Author field
        const author = book.Author || book.humeLibraryData?.catalog_author || "";
        if (fieldContainsAllWords(author)) return true;

        // Check Call Number field
        const callNumber = book.humeLibraryData?.item_call_number || "";
        if (fieldContainsAllWords(callNumber)) return true;

        // Check Barcode field
        const barcode = book.humeLibraryData?.item_barcode || "";
        if (fieldContainsAllWords(barcode)) return true;

        // Check ISBN field
        const isbn = book.openLibraryData?.Item_isbn || "";
        if (fieldContainsAllWords(isbn)) return true;

        return false;
      });
    };
  }, []);

  // Apply sorting to books - memoized to prevent recreation
  const previousLocationsByBook = useMemo(
    () => buildPreviousLocationsByBook(localBooks),
    [localBooks],
  );

  const sortBooks = useMemo(() => {
    return (books: Book[]) => {
      if (state.sortBy === "none") return books;

      const sorted = [...books].sort((a, b) => {
      let aValue: any;
      let bValue: any;

      switch (state.sortBy) {
        case "checkouts":
          aValue = Number(
            a.humeLibraryData?.total_charges ??
              a.humeLibraryData?.item_legacy_total_charges ??
              0,
          );
          bValue = Number(
            b.humeLibraryData?.total_charges ??
              b.humeLibraryData?.item_legacy_total_charges ??
              0,
          );
          break;
        case "activity":
          aValue = a.humeLibraryData?.item_last_activity_date
            ? new Date(a.humeLibraryData.item_last_activity_date).getTime()
            : 0;
          bValue = b.humeLibraryData?.item_last_activity_date
            ? new Date(b.humeLibraryData.item_last_activity_date).getTime()
            : 0;
          break;
        case "created":
          aValue = a.humeLibraryData?.item_created_date
            ? new Date(a.humeLibraryData.item_created_date).getTime()
            : 0;
          bValue = b.humeLibraryData?.item_created_date
            ? new Date(b.humeLibraryData.item_created_date).getTime()
            : 0;
          break;
        case "call_no":
          aValue = a.humeLibraryData?.item_call_number || "";
          bValue = b.humeLibraryData?.item_call_number || "";
          break;
        case "item_status":
          aValue = (a.humeLibraryData?.item_status || "").toLowerCase();
          bValue = (b.humeLibraryData?.item_status || "").toLowerCase();
          break;
        case "only_copy": {
          const onlyCopySortValue = (book: Book) => {
            const isOnlyCopy = getTitlePresenceIsOnlyCopy(
              book.titlePresence?.availability,
            );
            return isOnlyCopy === undefined ? -1 : isOnlyCopy ? 1 : 0;
          };
          aValue = onlyCopySortValue(a);
          bValue = onlyCopySortValue(b);
          break;
        }
        case "availability": {
          const countFor = (book: Book) => {
            const availability = book.titlePresence?.availability;
            return availability
              ? getTitlePresenceLibraryCodes(availability).length
              : -1;
          };
          aValue = countFor(a);
          bValue = countFor(b);
          break;
        }
        case "previously_at": {
          const countFor = (book: Book) =>
            book._uniqueId && previousLocationsByBook.has(book._uniqueId)
              ? previousLocationsByBook.get(book._uniqueId)!.length
              : -1;
          aValue = countFor(a);
          bValue = countFor(b);
          break;
        }
        case "item_type":
          aValue = (a.humeLibraryData?.item_type || "").toLowerCase();
          bValue = (b.humeLibraryData?.item_type || "").toLowerCase();
          break;
        case "author":
          aValue = (a.Author || a.humeLibraryData?.catalog_author || "").toLowerCase();
          bValue = (b.Author || b.humeLibraryData?.catalog_author || "").toLowerCase();
          break;
        case "title":
          aValue = (a.Title || a.humeLibraryData?.catalog_title || "").toLowerCase();
          bValue = (b.Title || b.humeLibraryData?.catalog_title || "").toLowerCase();
          break;
        case "library":
          aValue = (a.humeLibraryData?.item_library_code || "").toLowerCase();
          bValue = (b.humeLibraryData?.item_library_code || "").toLowerCase();
          break;
        case "collection":
          aValue = (a.humeLibraryData?.item_collection || "").toLowerCase();
          bValue = (b.humeLibraryData?.item_collection || "").toLowerCase();
          break;
        case "barcode":
          aValue = (a.humeLibraryData?.item_barcode || "").toLowerCase();
          bValue = (b.humeLibraryData?.item_barcode || "").toLowerCase();
          break;
        case "notes": {
          // Blank notes always sort to the end, regardless of direction.
          if (!a.notes && !b.notes) return 0;
          if (!a.notes) return 1;
          if (!b.notes) return -1;
          aValue = a.notes.toLowerCase();
          bValue = b.notes.toLowerCase();
          break;
        }
        default:
          return 0;
      }

      if (typeof aValue === "string" && typeof bValue === "string") {
        return state.sortDirection === "asc"
          ? aValue.localeCompare(bValue)
          : bValue.localeCompare(aValue);
      }

      if (state.sortDirection === "asc") {
        return aValue - bValue;
      } else {
        return bValue - aValue;
      }
    });

    return sorted;
    };
  }, [
    state.sortBy,
    state.sortDirection,
    previousLocationsByBook,
  ]);

  // Memoized filtered and sorted books - optimized for large datasets
  const filterResult = useMemo(() => {
    // Start with non-deleted books only (tombstone deletion pattern)
    let filtered = localBooks.filter((book) => !book.deleted);

    // Apply text search filter
    if (state.filterText.trim()) {
      filtered = filterBooksByText(filtered, state.filterText);
    }

    // Apply collection filter
    if (state.selectedCollections.length > 0) {
      filtered = filtered.filter(
        (book) =>
          book.humeLibraryData?.item_collection &&
          state.selectedCollections.includes(book.humeLibraryData.item_collection)
      );
    }

    const libraryFilter = state.columnFilterValues.library;
    if (libraryFilter && libraryFilter.length > 0) {
      filtered = filtered.filter((book) =>
        libraryFilter.includes(book.humeLibraryData?.item_library_code || ""),
      );
    }

    // Apply library filter
    if (state.selectedLibraries.length > 0) {
      filtered = filtered.filter(
        (book) =>
          book.humeLibraryData?.item_library_code &&
          state.selectedLibraries.includes(book.humeLibraryData.item_library_code)
      );
    }

    // Apply status filter (selectedStatuses holds item_status values e.g. "ON-LOAN")
    if (state.selectedStatuses.length > 0) {
      filtered = filtered.filter(
        (book) =>
          book.humeLibraryData?.item_status &&
          state.selectedStatuses.includes(book.humeLibraryData.item_status)
      );
    }

    // Apply Excel-style per-column table filters (Author/Title/Call No./Location/Barcode)
    const authorFilter = state.columnFilterValues.author;
    if (authorFilter && authorFilter.length > 0) {
      filtered = filtered.filter((book) =>
        authorFilter.includes(book.Author || book.humeLibraryData?.catalog_author || ""),
      );
    }
    const titleFilter = state.columnFilterValues.title;
    if (titleFilter && titleFilter.length > 0) {
      filtered = filtered.filter((book) =>
        titleFilter.includes(book.Title || book.humeLibraryData?.catalog_title || ""),
      );
    }
    const callNoFilter = state.columnFilterValues.call_no;
    if (callNoFilter && callNoFilter.length > 0) {
      filtered = filtered.filter((book) =>
        callNoFilter.includes(book.humeLibraryData?.item_call_number || ""),
      );
    }
    const itemStatusFilter = state.columnFilterValues.item_status;
    if (itemStatusFilter && itemStatusFilter.length > 0) {
      filtered = filtered.filter((book) =>
        itemStatusFilter.includes(book.humeLibraryData?.item_status || ""),
      );
    }
    const onlyCopyFilter = state.columnFilterValues.only_copy;
    if (onlyCopyFilter && onlyCopyFilter.length > 0) {
      const includeOnlyCopy = onlyCopyFilter.includes("Only Copy");
      const includeMultipleCopies = onlyCopyFilter.includes("Multiple Copies");
      const includeUnknownCopy = onlyCopyFilter.includes("Unknown");

      filtered = filtered.filter((book) => {
        const presenceIsOnlyCopy = getTitlePresenceIsOnlyCopy(
          book.titlePresence?.availability,
        );
        const isOnly = presenceIsOnlyCopy === true;
        const isMultiple = presenceIsOnlyCopy === false;
        const isUnknown = presenceIsOnlyCopy === undefined;

        return (
          (includeOnlyCopy && isOnly) ||
          (includeMultipleCopies && isMultiple) ||
          (includeUnknownCopy && isUnknown)
        );
      });
    }
    const itemTypeFilter = state.columnFilterValues.item_type;
    if (itemTypeFilter && itemTypeFilter.length > 0) {
      filtered = filtered.filter((book) =>
        itemTypeFilter.includes(book.humeLibraryData?.item_type || ""),
      );
    }
    const checkoutsFilter = state.columnFilterValues.checkouts;
    if (checkoutsFilter && checkoutsFilter.length > 0) {
      filtered = filtered.filter((book) => {
        const rawValue = Number(
          book.humeLibraryData?.total_charges ??
            book.humeLibraryData?.item_legacy_total_charges ??
            0,
        );
        const numericValue = Number.isFinite(rawValue) ? rawValue : 0;
        return checkoutsFilter.some((value) => Number(value) === numericValue);
      });
    }
    const barcodeFilter = state.columnFilterValues.barcode;
    // Text "contains" filter for Notes; the query is stored as the sole value.
    const notesFilter = state.columnFilterValues.notes?.[0];
    if (notesFilter) {
      filtered = filtered.filter((book) =>
        notesContainsQuery(book.notes, notesFilter),
      );
    }
    // Negative-only: checked locations are kept, unchecked ones exclude any title ever checked out there.
    const previouslyAtFilter = state.columnFilterValues.previously_at;
    if (previouslyAtFilter && previouslyAtFilter.length > 0) {
      const checked = new Set(previouslyAtFilter);
      const allLocations = new Set<string>();
      previousLocationsByBook.forEach((locs) =>
        locs.forEach((loc) => allLocations.add(loc)),
      );
      filtered = filtered.filter((book) => {
        if (!book._uniqueId) return true;
        return (previousLocationsByBook.get(book._uniqueId) ?? []).every(
          (loc) => checked.has(loc) || !allLocations.has(loc),
        );
      });
    }
    // Negative-only: checked libraries are kept, unchecked ones exclude any title held there.
    const availabilityFilter = state.columnFilterValues.availability;
    if (availabilityFilter && availabilityFilter.length > 0) {
      const checked = new Set(availabilityFilter);
      const allCodes = new Set<string>();
      localBooks
        .filter((book) => !book.deleted)
        .forEach((book) => {
          getTitlePresenceLibraryCodes(
            book.titlePresence?.availability,
          ).forEach((code) => allCodes.add(code));
        });
      filtered = filtered.filter((book) => {
        return getTitlePresenceLibraryCodes(
          book.titlePresence?.availability,
        ).every((code) => checked.has(code) || !allCodes.has(code));
      });
    }

    // Apply only copy filter
    if (state.showOnlyCopyOnly === "one") {
      filtered = filtered.filter(
        (book) =>
          getTitlePresenceIsOnlyCopy(book.titlePresence?.availability) ===
          true,
      );
    } else if (state.showOnlyCopyOnly === "multiple") {
      filtered = filtered.filter(
        (book) =>
          getTitlePresenceIsOnlyCopy(book.titlePresence?.availability) ===
          false,
      );
    }
    // If "all", don't filter

    // Apply location filter with group handling for "On Loan", "Unknown", "On Shelf"
    if (state.selectedLocations.length > 0) {
      const ON_LOAN_STATUSES = new Set(["ON-LOAN", "IN-TRANSIT", "INTRANSIT", "HOLDS"]);
      const UNKNOWN_STATUSES = new Set(["MISSING", "LOST-ASSUM", "LOST-CLAIM", "AVAIL_SOON"]);

      filtered = filtered.filter((book) => {
        const status = book.humeLibraryData?.item_status;
        return state.selectedLocations.some((selectedLocation) => {
          if (selectedLocation === "On Loan") {
            return status !== undefined && ON_LOAN_STATUSES.has(status);
          } else if (selectedLocation === "Unknown") {
            return status !== undefined && UNKNOWN_STATUSES.has(status);
          } else {
            // On Shelf: no status, or not in either special group
            return !status || (!ON_LOAN_STATUSES.has(status) && !UNKNOWN_STATUSES.has(status));
          }
        });
      });
    }

    // Apply show selected items filter
    if (!state.showSelectedItems) {
      filtered = filtered.filter(
        (book) => !book.includeProcessing
      );
    }

    // NEW: Apply hide found items filter
    if (state.hideFoundItems) {
      filtered = filtered.filter(
        (book) => book.status !== "Found"
      );
    }

    // NEW: Apply hide missing items filter
    if (state.hideMissingItems) {
      filtered = filtered.filter(
        (book) => book.status !== "Missing"
      );
    }

    // NEW: Apply hide selected items filter (only non-Found/Missing selected items)
    if (state.hideSelectedItems) {
      filtered = filtered.filter(
        (book) => !(book.includeProcessing === true && book.status !== "Found" && book.status !== "Missing")
      );
    }

    // NEW: Apply hide no status items filter
    if (state.hideNoStatusItems) {
      filtered = filtered.filter(
        (book) => book.status === "Found" || book.status === "Missing" || book.includeProcessing === true
      );
    }

    // Everything except the barcode filter (which the location charts drive themselves),
    // so those charts reflect all other filters without collapsing as they filter.
    const withoutBarcodeFilter = filtered;
    if (barcodeFilter && barcodeFilter.length > 0) {
      filtered = filtered.filter((book) =>
        barcodeFilter.includes(book.humeLibraryData?.item_barcode || ""),
      );
    }

    const finalResult = sortBooks(filtered);

    return { filtered: finalResult, withoutBarcodeFilter };
  }, [
    localBooks,
    state.filterText,
    state.selectedCollections,
    state.selectedLibraries,
    state.selectedStatuses,
    state.selectedLocations,
    state.showOnlyCopyOnly,
    state.showSelectedItems,
    state.hideFoundItems, // NEW: Add to dependencies
    state.hideMissingItems, // NEW: Add to dependencies
    state.hideSelectedItems, // NEW: Add to dependencies
    state.hideNoStatusItems, // NEW: Add to dependencies
    state.columnFilterValues,
    previousLocationsByBook,
    sortBooks,
    filterBooksByText,
  ]);
  const filteredBooks = filterResult.filtered;
  const locationChartBooks = filterResult.withoutBarcodeFilter;

  const collectionGroups = useCollectionGroups();

  // Memoized chart data generation with caching
  const getChartSections = useCallback(() => {
    if (
      state.chartDataCache.current.books === filteredBooks &&
      state.chartDataCache.current.collectionGroups === collectionGroups &&
      state.chartDataCache.current.chartSections
    ) {
      return state.chartDataCache.current.chartSections;
    }

    const newChartSections = generateChartData(filteredBooks, collectionGroups);
    state.chartDataCache.current = {
      books: filteredBooks,
      collectionGroups,
      chartSections: newChartSections,
    };

    return newChartSections;
  }, [filteredBooks, collectionGroups, state.chartDataCache]);

  // NEW: Separate data arrays for each view mode (kept for backward compatibility)
  const listData = useMemo(() => {
    return filteredBooks;
  }, [filteredBooks]);

  const galleryData = useMemo(() => {
    return filteredBooks;
  }, [filteredBooks]);

  const chartData = useMemo(() => {
    return { getChartSections, title: crop?.name, books: filteredBooks };
  }, [filteredBooks, getChartSections, crop?.name]);

  // NEW: Generate SectionList-compatible data structure
  // This creates a single unified data array with sections for content
  const sectionListData = useMemo(() => {
    return [
      {
        title: "content",
        data: filteredBooks,
      },
    ];
  }, [filteredBooks]);

  // Selection / status counts — one pass over the books instead of one
  // filter per count.
  const counts = useMemo(() => {
    let selected = 0;
    let active = 0;
    let found = 0;
    let missing = 0;
    let selectedOther = 0;
    let noStatus = 0;
    let duplicates = 0;
    const seenSelectedKeys = new Set<string>();
    for (const book of localBooks) {
      if (book.deleted) continue;
      active++;
      const isSelected = book.includeProcessing === true;
      const isFound = book.status === "Found";
      const isMissing = book.status === "Missing";
      if (isSelected) {
        selected++;
        const key = getDuplicateKey(book);
        if (seenSelectedKeys.has(key)) duplicates++;
        else seenSelectedKeys.add(key);
      }
      if (isFound) found++;
      if (isMissing) missing++;
      if (isSelected && !isFound && !isMissing) selectedOther++;
      if (!isFound && !isMissing && !isSelected) noStatus++;
    }
    return {
      selected,
      active,
      found,
      missing,
      selectedOther,
      noStatus,
      duplicates,
    };
  }, [localBooks]);

  const selectedCount = counts.selected;
  const allBooksSelected = counts.active > 0 && counts.selected === counts.active;
  const foundCount = counts.found;
  const missingCount = counts.missing;
  const selectedOtherCount = counts.selectedOther;
  const noStatusCount = counts.noStatus;

  const allVisibleSelected = useMemo(() => {
    if (filteredBooks.length === 0) return false;
    return filteredBooks.every((book) => book.includeProcessing === true);
  }, [filteredBooks]);

  return {
    filteredBooks,
    columnsPerRow,
    sectionListData, // NEW: Primary data source for SectionList
    listData, // DEPRECATED: Kept for backward compatibility
    galleryData, // DEPRECATED: Kept for backward compatibility
    chartData, // DEPRECATED: Kept for backward compatibility
    selectedCount,
    allVisibleSelected,
    allBooksSelected,
    previousLocationsByBook,
    locationChartBooks,
    getChartSections,
    foundCount,
    missingCount,
    selectedOtherCount,
    noStatusCount,
    duplicateCount: counts.duplicates,
    activeCount: counts.active,
    selectionMode: selectedCount > 0,
  };
};