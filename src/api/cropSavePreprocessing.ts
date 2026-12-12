import { Book, MonthlyCount } from "../types/types";

import { fetchCheckoutHistoryByBarcodes } from "./results";

export type CheckoutHistoryByBarcode = Map<string, MonthlyCount[]>;

export type CropSavePreprocessOptions = {
  includeCheckoutHistory?: boolean;
  barcodes?: string[];
  checkoutHistoryMap?: CheckoutHistoryByBarcode | null;
};

export const buildProxyCoverUrl = (
  isbn: string | null | undefined,
  baseUrl: string,
): string | undefined => {
  if (!isbn) return undefined;
  return `${baseUrl}/coverimages?isbn=${encodeURIComponent(isbn)}`;
};

const normalizeBarcode = (barcode: string | null | undefined): string | null => {
  const trimmed = barcode?.trim();
  return trimmed ? trimmed.toLowerCase() : null;
};

const getBookBarcode = (book: Book): string | null =>
  normalizeBarcode(book.humeLibraryData?.item_barcode);

const normalizeHistoryMap = (
  historyMap: CheckoutHistoryByBarcode,
): CheckoutHistoryByBarcode => {
  const normalized = new Map<string, MonthlyCount[]>();

  historyMap.forEach((value, key) => {
    const normalizedKey = normalizeBarcode(key);
    if (normalizedKey) {
      normalized.set(normalizedKey, value);
    }
  });

  return normalized;
};

export const fetchCheckoutHistoryForBarcodes = async (
  serverlessUrl: string,
  barcodes: string[],
): Promise<CheckoutHistoryByBarcode> => {
  const historyMap = await fetchCheckoutHistoryByBarcodes(serverlessUrl, barcodes);
  return normalizeHistoryMap(historyMap);
};

export const prepareBooksForCropSave = async (
  serverlessUrl: string,
  books: Book[],
  options: CropSavePreprocessOptions = {},
): Promise<Book[]> => {
  const barcodes = Array.from(
    new Set(
      (options.barcodes ?? books.map(getBookBarcode).filter((b): b is string => Boolean(b))).map(
        (barcode) => barcode.trim(),
      ),
    ),
  ).filter((barcode) => barcode.length > 0);

  // Books hydrated from /results-by-barcodes?detailed=true already carry
  // checkoutHistory from that same endpoint, so only fetch it for the books
  // that lack it (previously every barcode was requested a second time).
  // An explicit `options.barcodes` list is respected as given.
  const barcodesToFetch = options.barcodes
    ? barcodes
    : Array.from(
        new Set(
          books
            .filter((book) => !Array.isArray(book.checkoutHistory))
            .map(getBookBarcode)
            .filter((b): b is string => Boolean(b)),
        ),
      );

  const checkoutHistoryMap = options.checkoutHistoryMap
    ? normalizeHistoryMap(options.checkoutHistoryMap)
    : options.includeCheckoutHistory && barcodesToFetch.length > 0
      ? await fetchCheckoutHistoryForBarcodes(serverlessUrl, barcodesToFetch)
      : null;

  return books.map((book) => {
    const isbn = book.openLibraryData?.Item_isbn;
    const barcode = getBookBarcode(book);
    const coverUrl = buildProxyCoverUrl(isbn, serverlessUrl);
    const normalizedBarcode = barcode ?? null;

    return {
      ...book,
      ...(coverUrl && !book.CoverURL
        ? {
            CoverURL: coverUrl,
            dataSource: "syndetics" as const,
          }
        : {}),
      ...(checkoutHistoryMap && normalizedBarcode
        ? {
            checkoutHistory:
              checkoutHistoryMap.get(normalizedBarcode) ?? book.checkoutHistory,
          }
        : {}),
      _uniqueId: book._uniqueId || `${Date.now()}-${Math.random()}`,
    };
  });
};