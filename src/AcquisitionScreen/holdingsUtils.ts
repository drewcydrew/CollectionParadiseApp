import { AcquisitionResultBook } from "../api/acquisitionsSearch";
import {
  getAcquisitionEntryKey,
  getCanonicalHoldingBooks,
  getHoldingCopyId,
} from "./quotaUtils";
import {
  BranchHoldingSummary,
  GroupedHoldingEntry,
  HoldingCopy,
  HoldingStatusCategory,
  LibraryOption,
  getStatusCategory,
} from "./holdingsTypes";

const isValidMetadataIsbn = (isbn: string | null | undefined): boolean => {
  const cleaned = (isbn ?? "").replace(/[^0-9Xx]/g, "").toUpperCase();
  return /^(?:\d{9}[\dX]|\d{13})$/.test(cleaned);
};

const normalizeDuplicatePart = (value: string | null | undefined): string =>
  (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");

export const getHoldingDuplicateKey = (book: AcquisitionResultBook): string => {
  const isbn =
    book.matchedIsbns?.[0] || book.openLibraryData?.Item_isbn || null;
  if (isbn && isValidMetadataIsbn(isbn)) {
    return `isbn:${normalizeDuplicatePart(isbn)}`;
  }

  const inputTitle = normalizeDuplicatePart(book.input?.title);
  const inputAuthor = normalizeDuplicatePart(book.input?.author);
  if (inputTitle || inputAuthor) {
    return `input:${inputTitle}|${inputAuthor}`;
  }

  const catalogTitle = normalizeDuplicatePart(
    book.humeLibraryData?.catalog_title ?? book.Title,
  );
  const catalogAuthor = normalizeDuplicatePart(
    book.humeLibraryData?.catalog_author ?? book.Author,
  );
  const collection = normalizeDuplicatePart(
    book.humeLibraryData?.item_collection,
  );
  if (catalogTitle || catalogAuthor) {
    return `catalog:${catalogTitle}|${catalogAuthor}|${collection}`;
  }

  return `barcode:${normalizeDuplicatePart(book.humeLibraryData?.item_barcode)}`;
};

const MIN_REASONABLE_CREATED_YEAR = 1800;
const MAX_REASONABLE_CREATED_YEAR = 2099;

export const extractCreatedYear = (createdDate?: string | null): number | null => {
  if (!createdDate) return null;
  const match = createdDate.match(/(\d{4})/);
  if (!match) return null;
  const year = Number(match[1]);
  return Number.isFinite(year) ? year : null;
};

export const getHoldingsCreatedYear = (
  book: AcquisitionResultBook,
): number | null => {
  const year = extractCreatedYear(book.humeLibraryData?.item_created_date);
  if (year === null) return null;
  if (
    year < MIN_REASONABLE_CREATED_YEAR ||
    year > MAX_REASONABLE_CREATED_YEAR
  ) {
    return null;
  }
  return year;
};

const computeBranchBreakdown = (
  copies: HoldingCopy[],
): BranchHoldingSummary[] => {
  const branchMap = new Map<string, BranchHoldingSummary>();

  for (const copy of copies) {
    const branch = copy.libraryCode || "Unknown Library";
    let summary = branchMap.get(branch);
    if (!summary) {
      summary = {
        libraryCode: branch,
        totalCount: 0,
        availableCount: 0,
        onLoanCount: 0,
        missingCount: 0,
        lostCount: 0,
      };
      branchMap.set(branch, summary);
    }

    summary.totalCount += 1;
    if (copy.statusCategory === "available") summary.availableCount += 1;
    else if (copy.statusCategory === "onLoan") summary.onLoanCount += 1;
    else if (copy.statusCategory === "missing") summary.missingCount += 1;
    else if (copy.statusCategory === "lost") summary.lostCount += 1;
  }

  return Array.from(branchMap.values()).sort((a, b) =>
    a.libraryCode.localeCompare(b.libraryCode),
  );
};

const computeStatusBreakdown = (
  copies: HoldingCopy[],
): Record<HoldingStatusCategory, number> => {
  const breakdown: Record<HoldingStatusCategory, number> = {
    available: 0,
    onLoan: 0,
    missing: 0,
    lost: 0,
  };

  for (const copy of copies) {
    breakdown[copy.statusCategory] += 1;
  }

  return breakdown;
};

export const groupHoldingItems = (
  items: AcquisitionResultBook[],
): GroupedHoldingEntry[] => {
  const groups = new Map<string, AcquisitionResultBook[]>();
  const canonical = getCanonicalHoldingBooks(items);
  const seen = new Set<string>();

  for (const item of items) {
    const key = item.input?.isbn || item.input?.title
      ? getAcquisitionEntryKey(item.input)
      : getHoldingDuplicateKey(item);
    const copyId = getHoldingCopyId(item);
    const association = `${key}::${copyId}`;
    if (copyId && seen.has(association)) continue;
    if (copyId) seen.add(association);
    const book = copyId
      ? { ...canonical.get(copyId)!, input: item.input, matchType: item.matchType }
      : item;
    const existing = groups.get(key);
    if (existing) {
      existing.push(book);
    } else {
      groups.set(key, [book]);
    }
  }

  const entries: GroupedHoldingEntry[] = [];

  for (const [entryKey, groupBooks] of groups.entries()) {
    const primaryBook = groupBooks[0];
    const title =
      primaryBook.humeLibraryData?.catalog_title ||
      primaryBook.Title ||
      primaryBook.input?.title ||
      "Untitled";
    const author =
      primaryBook.humeLibraryData?.catalog_author ||
      primaryBook.Author ||
      primaryBook.input?.author ||
      "";
    const coverUrl =
      groupBooks.find((b) => b.CoverURL)?.CoverURL || undefined;
    const isbn =
      groupBooks.find((b) => b.matchedIsbns?.[0])?.matchedIsbns?.[0] ||
      groupBooks.find((b) => b.openLibraryData?.Item_isbn)?.openLibraryData
        ?.Item_isbn ||
      undefined;
    const matchType = groupBooks.some((b) => b.matchType === "isbn")
      ? "isbn"
      : "author_title";
    const publisher =
      groupBooks.find((b) => b.openLibraryData?.Publisher)?.openLibraryData
        ?.Publisher || undefined;

    const createdDates = groupBooks
      .map((b) => b.humeLibraryData?.item_created_date)
      .filter((d): d is string => !!d);
    const latestCreatedDate =
      createdDates.length > 0
        ? createdDates.sort().reverse()[0]
        : undefined;

    const allCopies: HoldingCopy[] = groupBooks.map((book, idx) => ({
      id:
        getHoldingCopyId(book) || book._uniqueId ||
        `${entryKey}-${book.humeLibraryData?.item_barcode || idx}`,
      barcode: getHoldingCopyId(book),
      libraryCode:
        book.humeLibraryData?.item_library_code || "Unknown Library",
      collection: book.humeLibraryData?.item_collection,
      callNumber: book.humeLibraryData?.item_call_number,
      rawStatus: book.humeLibraryData?.item_status || "Unknown",
      statusCategory: getStatusCategory(book.humeLibraryData?.item_status),
      createdDate: book.humeLibraryData?.item_created_date,
      createdYear: getHoldingsCreatedYear(book),
      matchType: book.matchType,
      rawBook: book,
    }));

    entries.push({
      entryKey,
      title,
      author,
      coverUrl,
      isbn,
      matchType,
      publisher,
      latestCreatedDate,
      allCopies,
      filteredCopies: allCopies,
      branchBreakdown: computeBranchBreakdown(allCopies),
      filteredBranchBreakdown: computeBranchBreakdown(allCopies),
      statusBreakdown: computeStatusBreakdown(allCopies),
      filteredStatusBreakdown: computeStatusBreakdown(allCopies),
    });
  }

  return entries;
};

export const withFilteredHoldingCopies = (
  entry: GroupedHoldingEntry,
  copies: HoldingCopy[],
): GroupedHoldingEntry => ({
  ...entry,
  filteredCopies: copies,
  filteredBranchBreakdown: computeBranchBreakdown(copies),
  filteredStatusBreakdown: computeStatusBreakdown(copies),
});

export const filterGroupedHoldings = (
  entries: GroupedHoldingEntry[],
  filters: {
    showAvailable: boolean;
    showOnLoan: boolean;
    showMissing: boolean;
    showLost: boolean;
    selectedLibraries: string[];
    minYear?: number | null;
    maxYear?: number | null;
  },
): GroupedHoldingEntry[] => {
  const isAllLibraries =
    filters.selectedLibraries.length === 0 ||
    filters.selectedLibraries.includes("ALL");
  const selectedLibrarySet = new Set(filters.selectedLibraries);

  const hasYearFilter =
    filters.minYear != null &&
    filters.maxYear != null &&
    !Number.isNaN(filters.minYear) &&
    !Number.isNaN(filters.maxYear) &&
    filters.minYear <= filters.maxYear;

  const result: GroupedHoldingEntry[] = [];

  for (const entry of entries) {
    const filteredCopies = entry.allCopies.filter((copy) => {
      // 1. Status Filter
      if (copy.statusCategory === "available" && !filters.showAvailable) {
        return false;
      }
      if (copy.statusCategory === "onLoan" && !filters.showOnLoan) {
        return false;
      }
      if (copy.statusCategory === "missing" && !filters.showMissing) {
        return false;
      }
      if (copy.statusCategory === "lost" && !filters.showLost) {
        return false;
      }

      // 2. Library Filter
      if (!isAllLibraries && !selectedLibrarySet.has(copy.libraryCode)) {
        return false;
      }

      // 3. Year Filter
      if (hasYearFilter && copy.createdYear != null) {
        if (
          copy.createdYear < filters.minYear! ||
          copy.createdYear > filters.maxYear!
        ) {
          return false;
        }
      }

      return true;
    });

    if (filteredCopies.length > 0) {
      result.push({
        ...entry,
        filteredCopies,
        filteredBranchBreakdown: computeBranchBreakdown(filteredCopies),
        filteredStatusBreakdown: computeStatusBreakdown(filteredCopies),
      });
    }
  }

  return result;
};

export const extractLibraryOptions = (
  entries: GroupedHoldingEntry[],
): LibraryOption[] => {
  const branchMap = new Map<string, { copies: Set<string>; titles: Set<string> }>();

  for (const entry of entries) {
    for (const copy of entry.allCopies) {
      const branch = copy.libraryCode || "Unknown Library";
      let existing = branchMap.get(branch);
      if (!existing) {
        existing = { copies: new Set(), titles: new Set() };
        branchMap.set(branch, existing);
      }
      existing.copies.add(copy.id);
      existing.titles.add(entry.entryKey);
    }
  }

  return Array.from(branchMap.entries())
    .map(([libraryCode, data]) => ({
      libraryCode,
      copyCount: data.copies.size,
      titleCount: data.titles.size,
    }))
    .sort((a, b) => a.libraryCode.localeCompare(b.libraryCode));
};
