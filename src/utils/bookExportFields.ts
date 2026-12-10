import type { Book, TitlePresenceAvailability } from "../types/types";

/** Returns undefined when title-presence availability has not been loaded. */
export function getTitlePresenceIsOnlyCopy(
  availability: TitlePresenceAvailability[] | undefined,
): boolean | undefined {
  if (!availability) return undefined;
  const totalCopies = availability.reduce(
    (total, library) => total + library.available + library.onLoan,
    0,
  );
  return totalCopies === 1;
}

// Prefers title-presence availability (as Harvest does) and falls back to the
// locally stored flag, which is not populated for books downloaded by sync.
export const formatOnlyCopy = (book: Book): string => {
  const fromPresence = getTitlePresenceIsOnlyCopy(book.titlePresence?.availability);
  const isOnlyCopy = fromPresence ?? book.isOnlyCopy;
  return isOnlyCopy === undefined ? "Unknown" : isOnlyCopy ? "Yes" : "No";
};

// Mirrors the Available At / Previously At columns in HarvestScreen. Both are
// empty until a title availability lookup has run for the book.
export const formatAvailableAt = (book: Book): string =>
  (book.titlePresence?.availability ?? [])
    .filter((library) => library.available + library.onLoan > 0)
    .map((library) => library.libraryCode)
    .join("; ");

export const formatPreviouslyAt = (book: Book): string => {
  const locations = new Set(
    (book.titlePresence?.checkoutHistory ?? [])
      .filter((entry) => entry.count > 0)
      .map((entry) =>
        typeof entry.location === "string" && entry.location.trim()
          ? entry.location.trim()
          : "Unknown",
      ),
  );
  return Array.from(locations)
    .sort((a, b) => a.localeCompare(b))
    .join("; ");
};

export const formatLoans = (book: Book): string => {
  const loans = book.humeLibraryData?.total_charges ?? book.humeLibraryData?.item_legacy_total_charges;
  return loans === undefined ? "" : String(loans);
};

export const formatLifetimeLoans = (book: Book): string => {
  const loans = book.humeLibraryData?.item_legacy_total_charges;
  return loans === undefined ? "" : String(loans);
};

export const DEFAULT_RECENT_LOAN_MONTHS = 24;
export const RECENT_LOAN_MONTH_OPTIONS = [12, 24, 36, 60] as const;
const MS_PER_YEAR = 365.25 * 24 * 60 * 60 * 1000;

// Month index = year * 12 + zero-based month, so consecutive months differ by 1.
const currentMonthIndex = (now: Date): number => now.getFullYear() * 12 + now.getMonth();

const parseMonthIndex = (month: string): number => {
  const [year, monthOfYear] = month.split("-").map(Number);
  return year * 12 + (monthOfYear - 1);
};

const parseCreatedDate = (book: Book): Date | undefined => {
  const raw = book.humeLibraryData?.item_created_date;
  if (!raw) return undefined;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? undefined : date;
};

// Sums checkouts over the current calendar month and the windowMonths - 1 before it. Blank when no monthly history is stored.
export const formatRecentLoans = (
  book: Book,
  now: Date = new Date(),
  windowMonths: number = DEFAULT_RECENT_LOAN_MONTHS,
): string => {
  const history = book.checkoutHistory ?? [];
  if (history.length === 0) return "";
  const endIndex = currentMonthIndex(now);
  const startIndex = endIndex - (windowMonths - 1);
  const total = history.reduce((sum, { month, count }) => {
    const index = parseMonthIndex(month);
    return index >= startIndex && index <= endIndex ? sum + count : sum;
  }, 0);
  return String(total);
};

// Numeric form of formatRecentLoans for the checkouts badge. Undefined when no monthly history is stored.
export const getRecentCheckoutCount = (
  book: Book,
  now: Date = new Date(),
): number | undefined => {
  const loans = formatRecentLoans(book, now);
  return loans === "" ? undefined : Number(loans);
};

// Months the item has been in the window: from the later of the window start, its created month and its earliest history month, up to now.
const recentWindowMonths = (book: Book, now: Date, windowMonths: number): number => {
  const endIndex = currentMonthIndex(now);
  const startIndex = endIndex - (windowMonths - 1);
  const created = parseCreatedDate(book);
  const createdIndex = created ? created.getFullYear() * 12 + created.getMonth() : startIndex;
  const earliestHistoryIndex = Math.min(
    ...(book.checkoutHistory ?? []).map(({ month }) => parseMonthIndex(month)),
  );
  return endIndex - Math.max(startIndex, createdIndex, earliestHistoryIndex) + 1;
};

// Recent Loans per year over the months the item has been available within the window.
export const formatRecentAverage = (
  book: Book,
  now: Date = new Date(),
  windowMonths: number = DEFAULT_RECENT_LOAN_MONTHS,
): string => {
  const loans = formatRecentLoans(book, now, windowMonths);
  if (loans === "") return "";
  const months = recentWindowMonths(book, now, windowMonths);
  if (months <= 0) return "";
  return (Number(loans) / (months / 12)).toFixed(2);
};

// Legacy total checkouts per year since the item was created. Blank when the created date is missing or the item is not yet a day old.
export const formatLifetimeAverage = (book: Book, now: Date = new Date()): string => {
  const legacy = book.humeLibraryData?.item_legacy_total_charges;
  const created = parseCreatedDate(book);
  if (legacy === undefined || created === undefined) return "";
  const ageYears = (now.getTime() - created.getTime()) / MS_PER_YEAR;
  if (ageYears <= 0) return "";
  return (legacy / ageYears).toFixed(2);
};

export const formatIsOnLoan = (book: Book): string =>
  book.isOnLoan === undefined ? "Unknown" : book.isOnLoan ? "Yes" : "No";
