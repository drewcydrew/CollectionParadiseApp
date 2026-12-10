import type { Book } from "../types/types";
import type { AcquisitionMissingEntry, AcquisitionResultBook } from "../api/acquisitionsSearch";
import type { BookMetadataResponse } from "../api/bookMetadata";
import { isValidIsbn, type IsbnPriceEstimate } from "../api/isbnPriceEstimate";
import {
  normalizeHarryHartogTitle,
  type HarryHartogPriceEstimate,
} from "../api/harryHartogPriceEstimate";
import { buildProxyCoverUrl } from "../api/coverImageUrl";
import { getAcquisitionEntryKey } from "./quotaUtils";

export type AcquisitionSort = {
  field: "none" | "title" | "author" | "date";
  dir: "asc" | "desc";
};

export interface PurchasePriceEstimate {
  estimatedPriceAUD?: number;
  purchaseLinks: string[];
}

export interface PurchasePriceSummary {
  totalEstimatedPriceAUD: number;
  pricedTitleCount: number;
  totalTitleCount: number;
  pricedCopyCount: number;
  totalCopyCount: number;
}

export interface SupplierEmailDraft {
  subject: string;
  body: string;
}

export const buildSupplierEmailUrl = ({
  subject,
  body,
}: SupplierEmailDraft): string =>
  `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

const SUPPLIER_EMAIL_CURRENCY_FORMATTER = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
});

export const getPreferredPurchasePriceEstimate = (
  entry: Pick<AcquisitionMissingEntry, "_key" | "title">,
  priceEstimates?: Record<string, IsbnPriceEstimate>,
  hartogPriceEstimates?: Record<string, HarryHartogPriceEstimate>,
  metadata?: Record<string, BookMetadataResponse | null>,
): PurchasePriceEstimate | undefined => {
  const hartogEstimate = hartogPriceEstimates?.[entry._key];
  if (
    hartogEstimate &&
    normalizeHarryHartogTitle(hartogEstimate.queryTitle) ===
      normalizeHarryHartogTitle(entry.title ?? "")
  ) {
    return hartogEstimate;
  }
  const priceEstimate = priceEstimates?.[entry._key];
  if (priceEstimate) return priceEstimate;

  const supplier = metadata?.[entry._key]?.supplier;
  if (
    supplier?.currency === "AUD" &&
    (supplier.priceAUD !== null || supplier.purchaseLink)
  ) {
    return {
      estimatedPriceAUD: supplier.priceAUD ?? undefined,
      purchaseLinks: supplier.purchaseLink ? [supplier.purchaseLink] : [],
    };
  }
  return undefined;
};

export const buildSupplierEmailDraft = (
  entries: AcquisitionMissingEntry[],
  priceEstimates?: Record<string, IsbnPriceEstimate>,
  hartogPriceEstimates?: Record<string, HarryHartogPriceEstimate>,
  metadata?: Record<string, BookMetadataResponse | null>,
): SupplierEmailDraft => {
  const purchaseEntries = entries.filter((entry) => (entry.missingQty ?? 0) > 0);
  const totalCopies = purchaseEntries.reduce(
    (total, entry) => total + (entry.missingQty ?? 0),
    0,
  );
  const subject = `Purchase request - ${purchaseEntries.length} ${
    purchaseEntries.length === 1 ? "title" : "titles"
  }, ${totalCopies} ${totalCopies === 1 ? "copy" : "copies"}`;
  const itemDetails = purchaseEntries.map((entry, index) => {
    const estimate = getPreferredPurchasePriceEstimate(
      entry,
      priceEstimates,
      hartogPriceEstimates,
      metadata,
    );
    const quantity = entry.missingQty ?? 0;
    const lines = [
      `${index + 1}. ${entry.title?.trim() || "Untitled"}`,
      `   Quantity: ${quantity}`,
    ];
    const author = entry.author?.trim();
    const isbn = entry.isbn?.trim();
    if (author) lines.push(`   Author: ${author}`);
    if (isbn) lines.push(`   ISBN: ${isbn}`);
    if (estimate?.estimatedPriceAUD !== undefined) {
      lines.push(
        `   Estimated unit price: ${SUPPLIER_EMAIL_CURRENCY_FORMATTER.format(
          estimate.estimatedPriceAUD,
        )}`,
        `   Estimated line total: ${SUPPLIER_EMAIL_CURRENCY_FORMATTER.format(
          estimate.estimatedPriceAUD * quantity,
        )}`,
      );
    }
    if (estimate?.purchaseLinks.length) {
      lines.push(
        "   Purchase links:",
        ...estimate.purchaseLinks.map((link) => `   - ${link}`),
      );
    }
    return lines.join("\n");
  });

  const body = [
    "Hello,",
    "",
    "Could you please provide a quote and availability for the following items?",
    "",
    ...itemDetails.flatMap((details, index) =>
      index === 0 ? [details] : ["", details],
    ),
    "",
    "Thank you.",
  ].join("\n");

  return { subject, body };
};

export const getPurchasePriceSummary = (
  entries: AcquisitionMissingEntry[],
  priceEstimates?: Record<string, IsbnPriceEstimate>,
  hartogPriceEstimates?: Record<string, HarryHartogPriceEstimate>,
  metadata?: Record<string, BookMetadataResponse | null>,
): PurchasePriceSummary | null => {
  const summary: PurchasePriceSummary = {
    totalEstimatedPriceAUD: 0,
    pricedTitleCount: 0,
    totalTitleCount: 0,
    pricedCopyCount: 0,
    totalCopyCount: 0,
  };
  let totalEstimatedPriceCents = 0;

  for (const entry of entries) {
    const quantity = entry.missingQty ?? 0;
    if (quantity <= 0) continue;

    summary.totalTitleCount += 1;
    summary.totalCopyCount += quantity;
    const estimate = getPreferredPurchasePriceEstimate(
      entry,
      priceEstimates,
      hartogPriceEstimates,
      metadata,
    );
    if (estimate?.estimatedPriceAUD === undefined) continue;

    summary.pricedTitleCount += 1;
    summary.pricedCopyCount += quantity;
    totalEstimatedPriceCents +=
      Math.round(estimate.estimatedPriceAUD * 100) * quantity;
  }

  summary.totalEstimatedPriceAUD = totalEstimatedPriceCents / 100;
  return summary.pricedTitleCount > 0 ? summary : null;
};

export const resolvePurchaseEntries = (
  requirements: AcquisitionMissingEntry[],
  overrides: Record<string, { title?: string; author?: string }>,
  metadata: Record<string, BookMetadataResponse | null>,
  books: AcquisitionResultBook[],
): AcquisitionMissingEntry[] => requirements
  .filter((entry) => (entry.missingQty ?? 0) > 0)
  .map((entry) => {
    const meta = metadata[entry._key];
    const catalogue = books.find((book) => getAcquisitionEntryKey(book.input) === entry._key);
    const isbn = [entry.isbn, meta?.isbn, catalogue?.openLibraryData?.Item_isbn]
      .find((candidate) => isValidIsbn(candidate)) ?? undefined;
    return {
      ...entry,
      isbn,
      title: overrides[entry._key]?.title ?? (entry.title || catalogue?.Title || meta?.title || ""),
      author: overrides[entry._key]?.author ?? (entry.author || catalogue?.Author || meta?.authors?.join(", ") || ""),
    };
  });

export const sortPurchaseEntries = (
  entries: AcquisitionMissingEntry[],
  sort: AcquisitionSort,
  metadata: Record<string, BookMetadataResponse | null>,
): AcquisitionMissingEntry[] => {
  const field = sort.field;
  if (field === "none") return entries;
  return [...entries].sort((first, second) => {
    const firstValue = field === "date" ? metadata[first._key]?.publishedDate : first[field];
    const secondValue = field === "date" ? metadata[second._key]?.publishedDate : second[field];
    return (firstValue ?? "").localeCompare(secondValue ?? "") * (sort.dir === "asc" ? 1 : -1);
  });
};

const escapeCsvText = (value: string): string => {
  const safe = /^[\s]*[=+@-]/.test(value) || /^[\t\r\n]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export const buildPurchaseListCsv = (
  entries: AcquisitionMissingEntry[],
  includeHeader = true,
  includeBom = true,
  priceEstimates?: Record<string, IsbnPriceEstimate>,
  hartogPriceEstimates?: Record<string, HarryHartogPriceEstimate>,
  metadata?: Record<string, BookMetadataResponse | null>,
): string => {
  const includePriceColumns = Boolean(
    priceEstimates || hartogPriceEstimates || metadata,
  );
  const rows = entries
    .filter((entry) => (entry.missingQty ?? 0) > 0)
    .map((entry) => {
      const estimate = getPreferredPurchasePriceEstimate(
        entry,
        priceEstimates,
        hartogPriceEstimates,
        metadata,
      );
      return [
        escapeCsvText(entry.isbn ?? ""),
        escapeCsvText(entry.author ?? ""),
        escapeCsvText(entry.title ?? ""),
        String(entry.missingQty),
        ...(includePriceColumns
          ? [
              escapeCsvText(estimate?.estimatedPriceAUD?.toFixed(2) ?? ""),
              escapeCsvText(estimate?.purchaseLinks.join(" | ") ?? ""),
            ]
          : []),
      ].join(",");
    });
  if (includeHeader) {
    rows.unshift(
      includePriceColumns
        ? "ISBN,Author,Title,Quantity,Estimated Price (AUD),Purchase Links"
        : "ISBN,Author,Title,Quantity",
    );
  }
  return `${includeBom ? "\uFEFF" : ""}${rows.join("\r\n")}\r\n`;
};

export const convertShoppingListToBooks = (
  entries: AcquisitionMissingEntry[],
  metadata: Record<string, BookMetadataResponse | null>,
  apiUrl: string,
): Book[] => {
  const now = new Date().toISOString();
  return entries.flatMap((entry) => {
    const meta = metadata[entry._key];
    const isbn = entry.isbn || meta?.isbn || undefined;
    const coverUrl = apiUrl.trim()
      ? buildProxyCoverUrl(isbn, apiUrl)
      : undefined;
    return Array.from(
      { length: entry.missingQty ?? 0 },
      (_, copyIndex): Book => ({
        Title: entry.title || meta?.title || entry.isbn || "Untitled",
        Author: entry.author || meta?.authors?.join(", ") || "Unknown Author",
        CoverURL: coverUrl,
        openLibraryData: {
          Item_isbn: isbn,
          Published_Date: meta?.publishedDate ?? undefined,
          Publisher: meta?.publisher ?? undefined,
          Author: meta?.authors?.[0],
          Subjects: meta?.categories ?? undefined,
          Description: meta?.description ?? undefined,
          Page_Count: meta?.pageCount ?? undefined,
        },
        dataSource: meta
          ? meta._source === "google_books"
            ? "googleBooks"
            : "openLibrary"
          : null,
        isDirty: true,
        lastEdited: now,
        _uniqueId: `${Date.now()}-${Math.random().toString(36).slice(2)}-${entry._key}-${copyIndex}`,
      }),
    );
  });
};

export const validateSelectedHoldingsHydration = (barcodes: string[], books: Book[]): void => {
  const expected = new Set(barcodes);
  const returned = books.map((book) => book.humeLibraryData?.item_barcode?.trim() ?? "");
  if (returned.length !== expected.size || new Set(returned).size !== expected.size ||
    returned.some((barcode) => !expected.has(barcode))) {
    throw new Error("Some selected copies could not be loaded. No crop was saved; please retry.");
  }
};