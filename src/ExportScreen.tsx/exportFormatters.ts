import {
  applyCoverImageSizeToUrl,
  DEFAULT_COVER_IMAGE_SIZE,
  toSecureImageUrl,
  type CoverImageSize,
} from "../api/coverImageUrl";
import { Book, Crop, getCropDisplayImage } from "../types/types";
import { countActiveBooks, filterActiveBooks } from "../utils/bookHelpers";
import { stripLeadingCallNumberText } from "../utils/callNumber";
import {
  DEFAULT_RECENT_LOAN_MONTHS,
  formatAvailableAt,
  formatIsOnLoan,
  formatLifetimeAverage,
  formatLifetimeLoans,
  formatLoans,
  formatOnlyCopy,
  formatPreviouslyAt,
  formatRecentAverage,
  formatRecentLoans,
} from "../utils/bookExportFields";
import type { LibraryFieldToggles } from "../context/ExportPreferencesContext";
import type { CsvColumnPreference } from "../utils/csvColumnKeys";
import {
  DEFAULT_DATE_MODES,
  dateModeSuffix,
  formatDateValue,
  type DateModes,
} from "../utils/dateFormatting";

// Helper function to clean book titles by removing trailing " /"
const cleanTitle = (title: string): string => {
  return title.replace(/\s+\/\s*$/, "").trim();
};

const toExportImageUrl = (url?: string | null): string | undefined => {
  if (!url) return undefined;

  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith("data:") || trimmed.startsWith("blob:")) {
    return undefined;
  }
  if (/^(file|content|ph|assets-library):/i.test(trimmed)) {
    return undefined;
  }

  return toSecureImageUrl(trimmed);
};

/**
 * Reformats an author string from "Last, First," to "First Last".
 * If the string has no comma, it is returned unchanged.
 */
export function reformatAuthorName(author: string): string {
  const parts = author.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[1]} ${parts[0]}`;
  }
  return author;
}

export {
  formatAvailableAt,
  formatIsOnLoan,
  formatLoans,
  formatPreviouslyAt,
} from "../utils/bookExportFields";

// Helper to escape CSV fields properly
const escapeCSV = (field: string | undefined): string => {
  if (!field) return "";
  // If field contains commas, quotes, or newlines, wrap in quotes and escape internal quotes
  if (field.includes(",") || field.includes('"') || field.includes("\n")) {
    return `"${field.replace(/"/g, '""')}"`;
  }
  return field;
};

const loanHeaders = (loanHeader: string, averageHeader: string, includeAverage: boolean): string[] =>
  includeAverage ? [loanHeader, averageHeader] : [loanHeader];

const loanValues = (loan: string | undefined, average: string | undefined, includeAverage: boolean): string[] =>
  includeAverage ? [loan ?? "", average ?? ""] : [loan ?? ""];

/** Library-sourced columns. Their default order matches the CSV output. */
export const LIBRARY_COLUMNS: CsvColumnDef[] = [
  { key: "includeBarcode", label: "Barcode", headers: () => ["Barcode"], values: (b) => [b.humeLibraryData?.item_barcode] },
  {
    key: "includeCallNumber",
    label: "Call Number",
    headers: () => ["Call Number"],
    values: (b, o) => {
      const callNumber = b.humeLibraryData?.item_call_number;
      return [o.stripCallNumberLeadingText ? stripLeadingCallNumberText(callNumber) : callNumber];
    },
  },
  { key: "includeCollection", label: "Collection", headers: () => ["Collection"], values: (b) => [b.humeLibraryData?.item_collection] },
  { key: "includeLibraryCode", label: "Library Code", headers: () => ["Library Code"], values: (b) => [b.humeLibraryData?.item_library_code] },
  { key: "includeItemType", label: "Item Type", headers: () => ["Item Type"], values: (b) => [b.humeLibraryData?.item_type] },
  { key: "includeItemStatus", label: "Item Status", headers: () => ["Item Status"], values: (b) => [b.humeLibraryData?.item_status] },
  { key: "includeCreatedDate", label: "Created Date", headers: (o) => [`Item Created Date${dateModeSuffix(o.dateModes.created)}`],   values: (b, o) => [formatDateValue(b.humeLibraryData?.item_created_date, o.dateModes.created)],
  cellTypes: ["date"] },
  { key: "includeLegacyCharges", label: "Lifetime Loans", headers: (o) => loanHeaders("Lifetime Loans", "Lifetime Average Checkouts (per year)", o.includeLifetimeAverage), values: (b, o) => loanValues(formatLifetimeLoans(b), formatLifetimeAverage(b), o.includeLifetimeAverage), cellTypes: ["number", "number"] },
  { key: "includeLastActivity", label: "Last Activity Date", headers: (o) => [`Last Activity Date${dateModeSuffix(o.dateModes.lastActivity)}`], values: (b, o) => [formatDateValue(b.humeLibraryData?.item_last_activity_date, o.dateModes.lastActivity)], cellTypes: ["date"] },
  {
    key: "includeCategories",
    label: "Categories (1-5)",
    headers: () => ["Category1", "Category2", "Category3", "Category4", "Category5"],
    values: (b) => [
      b.humeLibraryData?.item_category1,
      b.humeLibraryData?.item_category2,
      b.humeLibraryData?.item_category3,
      b.humeLibraryData?.item_category4,
      b.humeLibraryData?.item_category5,
    ],
  },
  { key: "includeStatus", label: "Status", headers: () => ["Status"], values: (b) => [b.status] },
  { key: "includeOnlyCopy", label: "Only Copy", headers: () => ["Only Copy"], values: (b) => [formatOnlyCopy(b)] },
  { key: "includeAvailableAt", label: "Available At", headers: () => ["Available At"], values: (b) => [formatAvailableAt(b)] },
  { key: "includePreviouslyAt", label: "Previously At", headers: () => ["Previously At"], values: (b) => [formatPreviouslyAt(b)] },
  { key: "includeLoans", label: "Recent Loans", headers: (o) => loanHeaders("Recent Loans", "Recent Average Checkouts (per year)", o.includeRecentAverage), values: (b, o) => loanValues(formatRecentLoans(b, new Date(), o.recentLoanMonths), formatRecentAverage(b, new Date(), o.recentLoanMonths), o.includeRecentAverage), cellTypes: ["number", "number"] },
  { key: "includeItemPrice", label: "Item Price", headers: () => ["Item Price"], values: (b) => [b.humeLibraryData?.item_price?.toString()], cellTypes: ["number"] },
  { key: "includeIsOnLoan", label: "Is On Loan", headers: () => ["Is On Loan"], values: (b) => [formatIsOnLoan(b)] },
];

/** Options that shape CSV output. Date columns read their mode from `dateModes`. */
export interface CsvFormatOptions {
  dateModes: DateModes;
  stripCallNumberLeadingText: boolean;
  /** Adds an annual average column after the Lifetime Loans column. */
  includeLifetimeAverage: boolean;
  /** Adds an annual average column after the Recent Loans column. */
  includeRecentAverage: boolean;
  /** Months of checkout history counted in Recent Loans, including the current month. */
  recentLoanMonths: number;
  /** Exports "Last, First" author names as "First Last". */
  flipAuthorName: boolean;
}

const DEFAULT_CSV_FORMAT_OPTIONS: CsvFormatOptions = {
  dateModes: DEFAULT_DATE_MODES,
  stripCallNumberLeadingText: true,
  includeLifetimeAverage: false,
  includeRecentAverage: false,
  recentLoanMonths: DEFAULT_RECENT_LOAN_MONTHS,
  flipAuthorName: false,
};

/**
 * How a cell is written to a spreadsheet. Only affects XLSX; CSV and TXT are always text.
 * `date` cells hold an ISO date, or a number when the date column shows days, months or years since.
 */
export type CsvCellType = "text" | "number" | "date";

/** A spreadsheet-ready cell. Blank values are `undefined`. */
export type CsvTableCell = string | number | Date | undefined;

export interface CsvTable {
  headers: string[];
  rows: CsvTableCell[][];
}

export interface CsvColumnDef {
  key: string;
  /** Label shown in the export options panel */
  label: string;
  /** CSV headers for this column; a column may expand to several headers */
  headers: (options: CsvFormatOptions) => string[];
  /** Raw cell values, one per header, in the same order as headers */
  values: (book: Book, options: CsvFormatOptions) => Array<string | undefined>;
  /** Spreadsheet type per header, in the same order as headers. Defaults to `text`. */
  cellTypes?: CsvCellType[];
}

const BASE_CSV_COLUMNS: CsvColumnDef[] = [
  { key: "title", label: "Title", headers: () => ["Title"], values: (b) => [cleanTitle(b.Title || "")] },
  {
    key: "author",
    label: "Author",
    headers: () => ["Author"],
    values: (b, o) => [o.flipAuthorName && b.Author ? reformatAuthorName(b.Author) : b.Author],
  },
  { key: "isbn", label: "ISBN", headers: () => ["ISBN"], values: (b) => [b.openLibraryData?.Item_isbn] },
  { key: "publisher", label: "Publisher", headers: () => ["Publisher"], values: (b) => [b.openLibraryData?.Publisher] },
  {
    key: "publishedDate",
    label: "Published Date",
    headers: (o) => [`Published Date${dateModeSuffix(o.dateModes.published)}`],
    values: (b, o) => [formatDateValue(b.openLibraryData?.Published_Date, o.dateModes.published)],
    cellTypes: ["date"],
  },
  { key: "pageCount", label: "Page Count", headers: () => ["Page Count"], values: (b) => [b.openLibraryData?.Page_Count?.toString()], cellTypes: ["number"] },
  { key: "subjects", label: "Subjects", headers: () => ["Subjects"], values: (b) => [b.openLibraryData?.Subjects?.join("; ")] },
  { key: "description", label: "Description", headers: () => ["Description"], values: (b) => [b.openLibraryData?.Description] },
  { key: "notes", label: "Notes", headers: () => ["Notes"], values: (b) => [b.notes] },
];

const CSV_COLUMN_DEF_BY_KEY = new Map(
  [...BASE_CSV_COLUMNS, ...LIBRARY_COLUMNS].map((def) => [def.key, def] as const),
);

export const getCsvColumnLabel = (key: string): string =>
  CSV_COLUMN_DEF_BY_KEY.get(key)?.label ?? key;

export interface CsvOutputColumn {
  /** Stable id `${key}:${headerIndex}`, used for sorting */
  id: string;
  label: string;
  cellType: CsvCellType;
  getValue: (book: Book) => string | undefined;
}

/**
 * Expands the enabled columns, in their configured order, into one entry per CSV header.
 */
export const buildCsvOutputColumns = (
  columns: readonly CsvColumnPreference[],
  options: CsvFormatOptions = DEFAULT_CSV_FORMAT_OPTIONS,
): CsvOutputColumn[] => {
  const output: CsvOutputColumn[] = [];
  for (const { key, enabled } of columns) {
    const def = CSV_COLUMN_DEF_BY_KEY.get(key);
    if (!enabled || !def) continue;
    def.headers(options).forEach((label, index) => {
      output.push({
        id: `${key}:${index}`,
        label,
        cellType: def.cellTypes?.[index] ?? "text",
        getValue: (book) => def.values(book, options)[index],
      });
    });
  }
  return output;
};

/**
 * Format a crop as CSV. Columns and their order come from `columns`.
 * Rows follow the order of `crop.books`, so callers apply any sort before calling.
 */
export const formatCropForCSV = (
  crop: Crop,
  columns: readonly CsvColumnPreference[],
  options: CsvFormatOptions = DEFAULT_CSV_FORMAT_OPTIONS,
): string => formatCropRows(crop, columns, options, ",", escapeCSV);

/**
 * Format a crop as a tab-delimited text file with the same rows and columns as the CSV.
 * Cells are not quoted; tabs and line breaks inside a value become spaces so each row stays on one line.
 */
export const formatCropForTxt = (
  crop: Crop,
  columns: readonly CsvColumnPreference[],
  options: CsvFormatOptions = DEFAULT_CSV_FORMAT_OPTIONS,
): string => formatCropRows(crop, columns, options, "\t", sanitiseTxtCell);

const sanitiseTxtCell = (field: string | undefined): string =>
  (field ?? "").replace(/[\t\r\n]+/g, " ");

const formatCropRows = (
  crop: Crop,
  columns: readonly CsvColumnPreference[],
  options: CsvFormatOptions,
  delimiter: string,
  formatCell: (field: string | undefined) => string,
): string => {
  const outputColumns = buildCsvOutputColumns(columns, options);
  let content = outputColumns.map((column) => formatCell(column.label)).join(delimiter) + "\n";

  filterActiveBooks(crop.books).forEach((book) => {
    content += outputColumns.map((column) => formatCell(column.getValue(book))).join(delimiter) + "\n";
  });

  return content;
};

const NUMBER_PATTERN = /^-?\d+(\.\d+)?$/;
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const toTableCell = (value: string | undefined, cellType: CsvCellType): CsvTableCell => {
  if (value === undefined || value === "") return undefined;
  if (cellType === "text") return value;
  if (cellType === "date") {
    const iso = ISO_DATE_PATTERN.exec(value);
    if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  }
  return NUMBER_PATTERN.test(value) ? Number(value) : value;
};

/**
 * Builds the same rows and columns as the CSV, with numbers and dates typed for XLSX.
 * Text columns (barcodes, ISBNs, names) always stay text so leading zeros are kept.
 */
export const buildCsvTable = (
  crop: Crop,
  columns: readonly CsvColumnPreference[],
  options: CsvFormatOptions = DEFAULT_CSV_FORMAT_OPTIONS,
): CsvTable => {
  const outputColumns = buildCsvOutputColumns(columns, options);
  return {
    headers: outputColumns.map((column) => column.label),
    rows: filterActiveBooks(crop.books).map((book) =>
      outputColumns.map((column) => toTableCell(column.getValue(book), column.cellType)),
    ),
  };
};

const createStableWidgetId = (prefix: string, crop: Crop): string => {
  const source = `${prefix}:${crop.id ?? "unknown"}:${crop.name ?? "untitled"}`;
  let hash = 0;

  for (let index = 0; index < source.length; index += 1) {
    hash = (hash * 31 + source.charCodeAt(index)) >>> 0;
  }

  return `${prefix}-${hash.toString(36)}`;
};

const withCoverImageSize = (
  url: string | null | undefined,
  size: CoverImageSize = DEFAULT_COVER_IMAGE_SIZE,
): string | undefined => {
  const exportUrl = toExportImageUrl(url);
  if (!exportUrl) return undefined;

  return applyCoverImageSizeToUrl(exportUrl, size) ?? exportUrl;
};

const buildBorrowUrl = (
  borrowUrl: string | undefined,
  title: string,
  author?: string | null,
): string | undefined => {
  const normalizedBorrowUrl = borrowUrl?.trim();
  const cleanedTitle = cleanTitle(title);
  if (!normalizedBorrowUrl || !cleanedTitle) {
    return undefined;
  }

  const searchQuery =
    author && author !== "Unknown"
      ? `${cleanedTitle} / ${author}`
      : cleanedTitle;
  return `${normalizedBorrowUrl}${encodeURIComponent(searchQuery)}`;
};

export function formatCropAsHTML(
  crop: Crop,
  includeIsbn: boolean,
  includeLibraryFields: boolean,
  showHeaderImage: boolean = true,
  showTitle: boolean = true,
  showSubtitle: boolean = true,
  showNumbers: boolean = true,
  reformatAuthor: boolean = false,
  headerImageBase64?: string,
  backgroundColor: string = "#ffffff",
  layout: "cover-left" | "cover-right" | "cover-center" = "cover-left",
  textColour: string = "#0071bb",
  showBranding: boolean = true,
  titleText?: string,
  subtitleText?: string,
  coverWidth: number = 120,
  itemSpacing: number = 36,
  includeMetadata: boolean = false,
  coverImageSize: CoverImageSize = DEFAULT_COVER_IMAGE_SIZE,
  borrowUrl?: string,
): string {
  const activeBooks = filterActiveBooks(crop.books);
  const cropHeaderImage = toExportImageUrl(getCropDisplayImage(crop));
  // Stable ID scopes all CSS rules to this widget instance without causing
  // remount churn or duplicate IDs across renders for the same crop.
  const htmlId = createStableWidgetId("hw", crop);
  const resolvedTitle = titleText || crop.name;
  const resolvedSubtitleHtml = subtitleText !== undefined
    ? `<p class="html-meta">${subtitleText || `${activeBooks.length} books`}</p>`
    : `<p class="html-meta">Created ${new Date(crop.dateCreated).toLocaleDateString()}</p>\n            <p class="html-meta">${activeBooks.length} books</p>`;

  let html = `<!-- Book List Widget for ${crop.name} -->
<style>
@import url('https://fonts.googleapis.com/css2?family=Roboto:ital,wght@0,400;0,500;0,700;1,400&display=swap');
#${htmlId}.list-widget {
  --accent-color: ${textColour};
  background-color: ${backgroundColor};
  font-family: 'Roboto', 'Helvetica Neue', Helvetica, Arial, sans-serif;
  color: ${textColour};
  line-height: 1.6;
  font-weight: 400;
}
#${htmlId}.list-widget * {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}
#${htmlId} .hume-header {
  background-color: #0071bb;
  padding: 16px 60px;
}
#${htmlId} .hume-header-content {
  max-width: 900px;
  margin: 0 auto;
  display: flex;
  align-items: baseline;
  gap: 12px;
}
#${htmlId} .hume-wordmark {
  font-size: 22px;
  font-weight: 800;
  letter-spacing: 0.5px;
}
#${htmlId} .hume-wordmark-hume {
  color: #ffffff;
}
#${htmlId} .hume-wordmark-libraries {
  color: #8cc63e;
}
#${htmlId} .hume-header-url {
  color: rgba(255,255,255,0.75);
  font-size: 13px;
  font-weight: 400;
}
#${htmlId} .hume-footer {
  background-color: #0071bb;
  border-top: 3px solid #8cc63e;
  padding: 16px 60px;
  margin-top: 40px;
}
#${htmlId} .hume-footer-content {
  max-width: 900px;
  margin: 0 auto;
  text-align: center;
  color: rgba(255,255,255,0.85);
  font-size: 13px;
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
}
#${htmlId} .hume-footer-link {
  color: #8cc63e;
  text-decoration: none;
}
#${htmlId} .container {
  max-width: 900px;
  margin: 0 auto;
  background-color: ${backgroundColor};
  padding: 40px 60px;
}
#${htmlId} .crop-header {
  display: flex;
  flex-direction: row;
  margin-bottom: 40px;
  align-items: flex-start;
  padding: 0;
  background-color: transparent;
  border: none;
}
#${htmlId} .crop-image-container {
  margin-right: 20px;
  flex-shrink: 0;
}
#${htmlId} .crop-image {
  width: 120px;
  height: 120px;
  border-radius: 8px;
  object-fit: cover;
  box-shadow: 0 4px 12px rgba(0,0,0,0.1);
}
#${htmlId} .crop-info {
  flex: 1;
  padding-top: 10px;
}
#${htmlId} .html-title {
  font-size: 42px;
  font-weight: 700;
  color: var(--accent-color);
  margin-bottom: 20px;
  letter-spacing: -0.5px;
  line-height: 1.1;
}
#${htmlId} .html-meta {
  color: ${textColour};
  font-size: 16px;
  margin-bottom: 8px;
  font-weight: 400;
}
#${htmlId} .html-section {
  margin: 30px 0;
  background-color: transparent;
  padding: 0;
  border: none;
}
#${htmlId} .html-heading {
  font-size: 24px;
  font-weight: 700;
  margin-bottom: 20px;
  color: var(--accent-color);
}
#${htmlId} .html-detail {
  margin-bottom: 8px;
  color: ${textColour};
  font-weight: 400;
  font-size: 16px;
}
#${htmlId} .book-item {
  display: flex;
  flex-direction: row;
  margin-bottom: ${itemSpacing}px;
  align-items: flex-start;
  gap: 20px;
}
#${htmlId} .book-item-cover-center {
  flex-direction: column;
  align-items: flex-start;
}
#${htmlId} .book-top-row {
  display: flex;
  flex-direction: row;
  align-items: flex-start;
  gap: 20px;
  width: 100%;
}
#${htmlId} .book-center-section {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  margin-top: 14px;
  margin-bottom: 10px;
  gap: 10px;
}
#${htmlId} .book-details-row {
  width: 100%;
  padding-top: 4px;
}
#${htmlId} .book-number {
  font-size: 24px;
  font-weight: 700;
  color: var(--accent-color);
  min-width: 40px;
  margin-top: 20px;
  flex-shrink: 0;
}
#${htmlId} .book-cover {
  width: ${coverWidth}px;
  flex-shrink: 0;
}
#${htmlId} .cover-image {
  width: ${coverWidth}px;
  height: auto;
  border-radius: 2px;
  object-fit: contain;
  box-shadow: 0 3px 10px rgba(0,0,0,0.15);
}
#${htmlId} .no-cover {
  width: ${coverWidth}px;
  height: ${Math.round(coverWidth * 1.53)}px;
  background-color: #e8f4f8;
  border-radius: 2px;
  display: flex;
  justify-content: center;
  align-items: center;
  box-shadow: 0 3px 10px rgba(0,0,0,0.15);
}
#${htmlId} .no-cover-text {
  color: #999;
  font-size: 12px;
  font-weight: 400;
  text-align: center;
}
#${htmlId} .book-content {
  flex: 1;
  padding-top: 10px;
}
#${htmlId} .book-title {
  font-weight: 700;
  font-size: 20px;
  margin-bottom: 8px;
  color: var(--accent-color);
  line-height: 1.3;
}
#${htmlId} .book-author {
  font-style: italic;
  color: ${textColour};
  margin-bottom: 12px;
  font-size: 16px;
  font-weight: 400;
}
#${htmlId} .book-detail {
  margin-bottom: 6px;
  font-size: 14px;
  color: ${textColour};
  font-weight: 400;
}
#${htmlId} .book-meta-info {
  font-size: 12px;
  opacity: 0.65;
  font-style: normal;
}
#${htmlId} .book-description {
  font-style: italic;
  opacity: 0.75;
}
#${htmlId} .borrow-button {
  background-color: ${textColour};
  color: ${backgroundColor};
  padding: 5px 14px;
  border-radius: 4px;
  margin-top: 10px;
  margin-bottom: 4px;
  display: inline-block;
  text-decoration: none;
  font-weight: 700;
  font-size: 11px;
  border: none;
  transition: background-color 0.2s ease;
  box-shadow: 0 2px 6px rgba(0, 113, 187, 0.3);
  letter-spacing: 0.4px;
  text-transform: uppercase;
}
@media (max-width: 768px) {
  #${htmlId} .container {
    padding: 20px 30px;
  }
  #${htmlId} .hume-header,
  #${htmlId} .hume-footer {
    padding: 12px 30px;
  }
  #${htmlId} .html-title {
    font-size: 32px;
  }
  #${htmlId} .crop-header {
    flex-direction: column;
    text-align: center;
  }
  #${htmlId} .crop-image-container {
    margin-right: 0;
    margin-bottom: 20px;
    align-self: center;
  }
  #${htmlId} .book-item {
    flex-direction: column;
    align-items: flex-start;
  }
  #${htmlId} .book-number {
    margin-top: 0;
    margin-bottom: 10px;
  }
  #${htmlId} .book-cover {
    align-self: flex-start;
    margin-bottom: 15px;
  }
}
@media print {
  #${htmlId}.list-widget {
    background-color: white;
  }
  #${htmlId} .hume-header,
  #${htmlId} .hume-footer {
    display: none;
  }
  #${htmlId} .borrow-button {
    display: none;
  }
}
</style>
<div class="list-widget" id="${htmlId}" style="font-family: 'Roboto', 'Helvetica Neue', Helvetica, Arial, sans-serif; background-color: ${backgroundColor}; color: ${textColour}; line-height: 1.6;">
      ${showBranding ? `<header class="hume-header">
        <div class="hume-header-content">
          <span class="hume-wordmark"><span class="hume-wordmark-hume">HUME</span> <span class="hume-wordmark-libraries">Libraries</span></span>
          <span class="hume-header-url">humelibraries.vic.gov.au</span>
        </div>
      </header>` : '<header class="hume-header" style="display:none;"></header>'}
      <div class="container">
        ${
          (showHeaderImage || showTitle || showSubtitle)
            ? `<div class="crop-header">
          ${showHeaderImage && cropHeaderImage ? `
          <div class="crop-image-container">
            <img src="${cropHeaderImage}" class="crop-image" alt="Crop image">
          </div>
          ` : ''}
          ${(showTitle || showSubtitle) ? `
          <div class="crop-info">
            ${showTitle ? `<h1 class="html-title">${resolvedTitle}</h1>` : ''}
            ${showSubtitle ? resolvedSubtitleHtml : ''}
          </div>
          ` : ''}
        </div>`
            : showTitle ? `<h1 class="html-title">${resolvedTitle}</h1>` : ''
        }
    `;

  // Add search criteria if available
  if (crop.searchParams) {
    html += `
        <div class="html-section">
          <h2 class="html-heading">Search criteria</h2>
          ${crop.searchParams.source ? `<p class="html-detail">Source: ${crop.searchParams.source}</p>` : ''}
          ${crop.searchParams.libraryCode ? `<p class="html-detail">Library: ${crop.searchParams.libraryCode}</p>` : ''}
          ${crop.searchParams.collectionCode ? `<p class="html-detail">Collection: ${crop.searchParams.collectionCode}</p>` : ''}
        </div>
      `;
  }

  // Add books with new structure
  activeBooks.forEach((book, index) => {
    const title = book.Title || book.humeLibraryData?.catalog_title;
    const author = book.Author || book.humeLibraryData?.catalog_author;
    
    // Clean the title before using it
    const cleanedTitle = title ? cleanTitle(title) : '';
    
    const borrowLink = buildBorrowUrl(borrowUrl, cleanedTitle, author);

    const coverUrl = withCoverImageSize(book.CoverURL, coverImageSize);
    const coverHtml = coverUrl
      ? `<img src="${coverUrl}" class="cover-image" alt="Book cover">`
      : `<div class="no-cover"><span class="no-cover-text">No Cover</span></div>`;

    const bookTopHtml = `
            <h3 class="book-title">${cleanedTitle || "Untitled"}</h3>
            ${book.Author ? `<p class="book-author">${reformatAuthor ? reformatAuthorName(book.Author) : book.Author}</p>` : ''}`;

    const bookDetailsHtml = [
      includeIsbn && book.openLibraryData?.Item_isbn ? `<p class="book-detail">ISBN: ${book.openLibraryData.Item_isbn}</p>` : '',
      ...(includeMetadata ? [
        ([book.openLibraryData?.Publisher, book.openLibraryData?.Published_Date].filter(Boolean).length
          ? `<p class="book-detail book-meta-info">${[book.openLibraryData?.Publisher, book.openLibraryData?.Published_Date].filter(Boolean).join(' · ')}</p>`
          : ''),
        ((book.openLibraryData?.Description || (book.openLibraryData?.Subjects?.length ? book.openLibraryData.Subjects.join(', ') : undefined))
          ? `<p class="book-detail book-description">${book.openLibraryData?.Description || book.openLibraryData!.Subjects!.join(', ')}</p>`
          : ''),
      ] : ['']),
      includeLibraryFields && book.status ? `<p class="book-detail">Status: ${book.status}</p>` : '',
      includeLibraryFields && book.humeLibraryData?.item_barcode ? `<p class="book-detail">Barcode: ${book.humeLibraryData.item_barcode}</p>` : '',
      includeLibraryFields && book.humeLibraryData?.item_call_number ? `<p class="book-detail">Call Number: ${book.humeLibraryData.item_call_number}</p>` : '',
      includeLibraryFields && book.humeLibraryData?.item_collection ? `<p class="book-detail">Collection: ${book.humeLibraryData.item_collection}</p>` : '',
      includeLibraryFields && book.humeLibraryData?.item_library_code ? `<p class="book-detail">Library: ${book.humeLibraryData.item_library_code}</p>` : '',
      includeLibraryFields ? `<p class="book-detail">Only Copy: ${formatOnlyCopy(book)}</p>` : '',
    ].filter(Boolean).join('\n            ');

    const borrowButtonHtml = borrowLink
      ? `<a href="${borrowLink}" class="borrow-button" target="_blank">Borrow Now</a>`
      : '';

    if (layout === "cover-center") {
      html += `
        <div class="book-item book-item-cover-center">
          <div class="book-top-row">
            ${showNumbers ? `<div class="book-number">${index + 1}</div>` : ''}
            <div class="book-content">${bookTopHtml}
            </div>
          </div>
          <div class="book-center-section">
            <div class="book-cover">${coverHtml}</div>
            ${borrowButtonHtml}
          </div>
          ${bookDetailsHtml ? `<div class="book-details-row">${bookDetailsHtml}</div>` : ''}
        </div>
      `;
    } else if (layout === "cover-right") {
      html += `
        <div class="book-item">
          ${showNumbers ? `<div class="book-number">${index + 1}</div>` : ''}
          <div class="book-content">${bookTopHtml}
            ${bookDetailsHtml}
            ${borrowButtonHtml}
          </div>
          <div class="book-cover">${coverHtml}</div>
        </div>
      `;
    } else {
      /* cover-left (default) */
      html += `
        <div class="book-item">
          ${showNumbers ? `<div class="book-number">${index + 1}</div>` : ''}
          <div class="book-cover">${coverHtml}</div>
          <div class="book-content">${bookTopHtml}
            ${bookDetailsHtml}
            ${borrowButtonHtml}
          </div>
        </div>
      `;
    }
  });

  html += `
      </div>
      ${showBranding ? `<footer class="hume-footer">
        <div class="hume-footer-content">
          <span>© Hume Libraries</span>
          <span>|</span>
          <a href="https://humelibraries.vic.gov.au" class="hume-footer-link">humelibraries.vic.gov.au</a>
        </div>
      </footer>` : '<footer class="hume-footer" style="display:none;"></footer>'}
      </div>
</div>
<!-- End Book List Widget -->`;
  return html;
}

export interface PdfExportOptions {
  /** Defaults to "list". */
  layout?: "list" | "gallery";
  /** Books across each page in the gallery layout. Defaults to 4. */
  galleryColumns?: number;
  showHeaderImage: boolean;
  showTitle: boolean;
  showSubtitle: boolean;
  titleText?: string;
  subtitleText?: string;
  showNumbers: boolean;
  showCoverImages: boolean;
  includeIsbn: boolean;
  includeLibraryFields: boolean;
  includeMetadata: boolean;
  showFoundBox: boolean;
  showNotFoundBox: boolean;
  headerImageBase64?: string;
  coverImageSize?: CoverImageSize;
}

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/**
 * Builds a printable A4 worksheet of each active book in the crop, as a list or
 * a cover gallery, with blank Found / Not found boxes for checking items off. Rendered to PDF by
 * expo-print on native, or via the browser print dialog on web.
 */
export function formatCropAsPdfHtml(crop: Crop, options: PdfExportOptions): string {
  const activeBooks = filterActiveBooks(crop.books);
  const coverSize = options.coverImageSize ?? DEFAULT_COVER_IMAGE_SIZE;
  const headerImage = options.showHeaderImage
    ? options.headerImageBase64 ?? toExportImageUrl(getCropDisplayImage(crop))
    : undefined;
  const title = options.titleText || crop.name;
  const subtitle = options.subtitleText || `${activeBooks.length} books`;

  const headerHtml = [
    headerImage ? `<img class="header-image" src="${escapeHtml(headerImage)}" />` : "",
    options.showTitle ? `<h1>${escapeHtml(title)}</h1>` : "",
    options.showSubtitle ? `<p class="subtitle">${escapeHtml(subtitle)}</p>` : "",
  ].join("\n");

  const headerCells = [
    options.showNumbers ? `<th class="col-num">#</th>` : "",
    options.showCoverImages ? `<th class="col-cover">Cover</th>` : "",
    `<th>Title and author</th>`,
    options.includeIsbn ? `<th class="col-isbn">ISBN</th>` : "",
    options.showFoundBox ? `<th class="col-check">Found</th>` : "",
    options.showNotFoundBox ? `<th class="col-check">Not found</th>` : "",
  ].join("");

  const items = activeBooks.map((book, index) => {
    const bookTitle = cleanTitle(book.Title || book.humeLibraryData?.catalog_title || "Untitled");
    const author = book.Author || book.humeLibraryData?.catalog_author;
    const coverUrl = options.showCoverImages ? withCoverImageSize(book.CoverURL, coverSize) : undefined;
    const isbn = book.openLibraryData?.Item_isbn;

    const details: string[] = [];
    if (author) details.push(`<p class="author">${escapeHtml(author)}</p>`);
    if (options.includeMetadata) {
      const publishing = [book.openLibraryData?.Publisher, book.openLibraryData?.Published_Date]
        .filter(Boolean)
        .join(" · ");
      if (publishing) details.push(`<p class="meta">${escapeHtml(publishing)}</p>`);
      const description =
        book.openLibraryData?.Description ||
        (book.openLibraryData?.Subjects?.length ? book.openLibraryData.Subjects.join(", ") : undefined);
      if (description) details.push(`<p class="meta">${escapeHtml(description)}</p>`);
    }
    if (options.includeLibraryFields) {
      if (book.status) details.push(`<p class="meta">Status: ${escapeHtml(String(book.status))}</p>`);
      details.push(`<p class="meta">Only copy: ${escapeHtml(String(formatOnlyCopy(book)))}</p>`);
    }

    return { number: index + 1, bookTitle, coverUrl, isbn, detailsHtml: details.join("") };
  });

  const buildListTable = (): string => {
    const bodyRows = items.map(({ number, bookTitle, coverUrl, isbn, detailsHtml }) => {
      const cells = [
        options.showNumbers ? `<td class="col-num">${number}</td>` : "",
        options.showCoverImages
          ? `<td class="col-cover">${coverUrl ? `<img src="${escapeHtml(coverUrl)}" />` : ""}</td>`
          : "",
        `<td><p class="book-title">${escapeHtml(bookTitle)}</p>${detailsHtml}</td>`,
        options.includeIsbn
          ? `<td class="col-isbn">${isbn ? escapeHtml(isbn) : ""}</td>`
          : "",
        options.showFoundBox ? `<td class="col-check"><span class="box"></span></td>` : "",
        options.showNotFoundBox ? `<td class="col-check"><span class="box"></span></td>` : "",
      ];
      return `<tr>${cells.join("")}</tr>`;
    });

    return `<table>
<thead><tr>${headerCells}</tr></thead>
<tbody>
${bodyRows.join("\n")}
</tbody>
</table>`;
  };

  // A table rather than CSS grid: print engines only reliably avoid splitting
  // a book across pages when each gallery row is a table row.
  const galleryColumns = options.galleryColumns ?? 4;
  // Roughly a 2:3 cover for the column width on A4, capped so that three
  // columns still fit three rows per page.
  const galleryCoverHeightMm = Math.min(60, Math.round((182 / galleryColumns - 6) * 1.5));

  const buildGalleryTable = (): string => {
    const cards = items.map(({ number, bookTitle, coverUrl, isbn, detailsHtml }) => {
      const checks = [
        options.showFoundBox ? `<span class="check"><span class="box"></span> Found</span>` : "",
        options.showNotFoundBox ? `<span class="check"><span class="box"></span> Not found</span>` : "",
      ].filter(Boolean).join(" ");
      const coverHtml = coverUrl
        ? `<img src="${escapeHtml(coverUrl)}" />`
        : `<span class="no-cover">No cover</span>`;
      return [
        `<td>`,
        options.showCoverImages ? `<div class="card-cover">${coverHtml}</div>` : "",
        `<p class="book-title">${options.showNumbers ? `${number}. ` : ""}${escapeHtml(bookTitle)}</p>`,
        detailsHtml,
        options.includeIsbn && isbn ? `<p class="meta">ISBN: ${escapeHtml(isbn)}</p>` : "",
        checks ? `<div class="checks">${checks}</div>` : "",
        `</td>`,
      ].join("");
    });

    const rows: string[] = [];
    for (let start = 0; start < cards.length; start += galleryColumns) {
      const rowCards = cards.slice(start, start + galleryColumns);
      const padding = "<td></td>".repeat(galleryColumns - rowCards.length);
      rows.push(`<tr>${rowCards.join("")}${padding}</tr>`);
    }
    return `<table class="gallery">
<tbody>
${rows.join("\n")}
</tbody>
</table>`;
  };

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
@page { size: A4; margin: 14mm; }
body { font-family: Helvetica, Arial, sans-serif; color: #222; font-size: 11px; margin: 0; }
.header-image { max-height: 90px; display: block; margin-bottom: 10px; }
h1 { font-size: 20px; color: #0071bb; margin: 0 0 4px; }
.subtitle { margin: 0 0 12px; color: #555; font-size: 12px; }
table { width: 100%; border-collapse: collapse; }
thead { display: table-header-group; }
th { text-align: left; border-bottom: 1.5px solid #0071bb; padding: 4px; font-size: 10px; color: #0071bb; }
td { border-bottom: 1px solid #ccc; padding: 4px; vertical-align: middle; }
tbody tr { height: 36px; page-break-inside: avoid; }
.col-num { width: 28px; color: #666; }
.col-cover { width: 48px; }
.col-cover img { width: 40px; height: auto; }
.col-isbn { width: 96px; font-family: monospace; font-size: 10px; }
.col-check { width: 56px; text-align: center; }
.book-title { font-weight: 700; margin: 0; }
.author { margin: 1px 0 0; color: #333; }
.meta { margin: 2px 0 0; color: #666; font-size: 9.5px; }
.box { display: inline-block; width: 13px; height: 13px; border: 1.5px solid #333; }
.gallery { table-layout: fixed; }
.gallery td { border-bottom: 0; padding: 0 3mm 6mm; vertical-align: top; text-align: center; overflow-wrap: break-word; }
.gallery .card-cover { height: ${galleryCoverHeightMm}mm; line-height: ${galleryCoverHeightMm}mm; margin-bottom: 2mm; }
.gallery .card-cover img { max-width: 100%; max-height: 100%; vertical-align: bottom; }
.gallery .no-cover { color: #999; font-size: 10px; }
.gallery .meta { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }
.gallery .checks { margin-top: 2mm; font-size: 9px; }
.gallery .check { display: inline-block; white-space: nowrap; margin: 0 3px 2px; }
.gallery .check .box { vertical-align: middle; }
</style>
</head>
<body>
${headerHtml}
${options.layout === "gallery" ? buildGalleryTable() : buildListTable()}
</body>
</html>`;
}

export const formatCropAsGallery = (
  crop: Crop,
  includeIsbn: boolean = false,
  includeLibraryFields: boolean = false,
  includeOpenLibraryData: boolean = false,
  showFullHeader: boolean = true,
  config?: {
    itemWidth?: number;
    itemHeight?: number;
    showTitles?: boolean;
    showTooltips?: boolean;
    booksPerRow?: number;
    gap?: number;
    showHeaderImage?: boolean;
    showHeaderText?: boolean;
    showTitle?: boolean;
    showSubtitle?: boolean;
    backgroundColor?: string;
    textColour?: string;
    headerImageBase64?: string;
    titleText?: string;
    subtitleText?: string;
    coverImageSize?: CoverImageSize;
    borrowUrl?: string;
    /** Server-measured cover dimensions keyed by cover URL. */
    coverDimensions?: Map<string, { width: number; height: number }>;
  }
): string => {
  const activeBooks = filterActiveBooks(crop.books);
  const cleanTitle = (title: string): string => {
    return title.replace(/\s+\/\s*$/, "").trim();
  };

  // Use configuration or defaults
  const itemWidth = config?.itemWidth || 120;
  const itemHeight = config?.itemHeight || 180;
  const showTitles = config?.showTitles || false;
  const showTooltips = config?.showTooltips !== false; // Default true
  const booksPerRow = config?.booksPerRow || 4;
  const gap = config?.gap ?? 8;
  const showHeaderImage = config?.showHeaderImage ?? showFullHeader;
  // showTitle/showSubtitle take precedence; fall back to legacy showHeaderText, then showFullHeader
  const showTitle = config?.showTitle ?? config?.showHeaderText ?? showFullHeader;
  const showSubtitle = config?.showSubtitle ?? config?.showHeaderText ?? showFullHeader;
  const backgroundColor = config?.backgroundColor || "#ffffff";
  const textColour = config?.textColour || "#0071bb";
  const cropImageSrc = toExportImageUrl(getCropDisplayImage(crop));
  const titleText = config?.titleText;
  const subtitleText = config?.subtitleText;
  const coverDimensions = config?.coverDimensions;
  const coverImageSize = config?.coverImageSize ?? DEFAULT_COVER_IMAGE_SIZE;
  const borrowUrl = config?.borrowUrl;
  // itemHeight now acts as a cap; covers otherwise render at their true ratio.
  const maxCoverHeight = itemHeight;
  const fallbackCoverHeight = Math.round(itemWidth * 1.5);

  const resolveCoverHeight = (coverUrl?: string): number => {
    const dims = coverUrl ? coverDimensions?.get(coverUrl) : undefined;
    if (!dims || dims.width <= 0 || dims.height <= 0) return fallbackCoverHeight;
    return Math.round(itemWidth * (dims.height / dims.width));
  };

  // Stable ID scopes all CSS rules to this instance without introducing
  // random collisions on rerender or reinitialisation.
  const galleryId = createStableWidgetId("gw", crop);

  let html = `<!-- Book Gallery Widget for ${crop.name} -->
<style>
@import url('https://fonts.googleapis.com/css2?family=Roboto:ital,wght@0,400;0,500;0,700;1,400&display=swap');
#${galleryId}.gallery-widget {
  font-family: 'Roboto', 'Helvetica Neue', Arial, sans-serif;
  background-color: ${backgroundColor};
  padding: 40px;
  border-radius: 8px;
  max-width: 1200px;
  margin: 0 auto;
}

#${galleryId} .gallery-header {
  display: flex;
  align-items: flex-start;
  gap: 20px;
  margin-bottom: 30px;
}

#${galleryId} .gallery-header-image {
  width: 80px;
  height: 80px;
  border-radius: 8px;
  object-fit: cover;
  box-shadow: 0 2px 8px rgba(0,0,0,0.12);
  flex-shrink: 0;
}

#${galleryId} .gallery-header-text {
  flex: 1;
}

#${galleryId} .gallery-title {
  font-size: 42px;
  font-weight: 700;
  color: ${textColour};
  margin-bottom: 10px;
  letter-spacing: -0.5px;
  line-height: 1.1;
}

#${galleryId} .gallery-meta {
  color: ${textColour};
  font-size: 16px;
  font-weight: 400;
}

#${galleryId} .gallery-grid {
  display: grid;
  grid-template-columns: repeat(${booksPerRow}, ${itemWidth}px);
  gap: ${gap}px;
  justify-content: flex-start;
  align-items: end;
}

#${galleryId} .gallery-item-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  margin-bottom: ${showTitles ? '30px' : '20px'};
  overflow: visible;
}

#${galleryId} .gallery-item {
  width: ${itemWidth}px;
  position: relative;
  border-radius: 0;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  transition: all 0.25s ease;
  cursor: pointer;
  text-decoration: none;
  overflow: hidden;
}

#${galleryId} .gallery-item:hover {
  transform: translateY(-5px) scale(1.05);
  box-shadow: 0 8px 25px rgba(0, 0, 0, 0.22);
  z-index: 10;
}

#${galleryId} .gallery-cover {
  width: ${itemWidth}px;
  height: auto;
  max-height: ${maxCoverHeight}px;
  border-radius: 0;
  object-fit: contain;
  background-color: #fff;
  display: block;
}

#${galleryId} .gallery-no-cover {
  width: ${itemWidth}px;
  height: ${fallbackCoverHeight}px;
  max-height: ${maxCoverHeight}px;
  background-color: #e8f4f8;
  border-radius: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #999;
  font-size: 12px;
  text-align: center;
  font-weight: 400;
}

#${galleryId} .gallery-item-title {
  margin-top: 8px;
  width: ${itemWidth}px;
  font-size: 11px;
  color: ${textColour};
  text-align: center;
  line-height: 14px;
  font-weight: 500;
  ${showTitles ? 'display: block;' : 'display: none;'}
}

#${galleryId} .gallery-overlay {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.55);
  opacity: 0;
  transition: opacity 0.25s ease;
  display: ${showTooltips ? 'flex' : 'none'};
  align-items: center;
  justify-content: center;
  padding: 10px;
  box-sizing: border-box;
}

#${galleryId} .gallery-item:hover .gallery-overlay {
  opacity: 1;
}

#${galleryId} .gallery-overlay-text {
  color: #ffffff;
  font-size: 12px;
  font-weight: 500;
  text-align: center;
  line-height: 1.45;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 6;
  -webkit-box-orient: vertical;
}
#${galleryId} .gallery-overlay-meta-info {
  font-weight: 400;
  font-size: 11px;
  opacity: 0.75;
  font-style: normal;
}
#${galleryId} .gallery-overlay-description {
  font-weight: 400;
  font-size: 11px;
  opacity: 0.85;
}

@media (max-width: 768px) {
  #${galleryId} .gallery-grid {
    grid-template-columns: repeat(auto-fill, minmax(${Math.min(itemWidth, 100)}px, 1fr));
  }
  #${galleryId}.gallery-widget {
    padding: 20px;
  }
}
</style>

<div class="gallery-widget" id="${galleryId}" style="font-family: 'Roboto', 'Helvetica Neue', Arial, sans-serif; background-color: ${backgroundColor}; padding: 40px; border-radius: 8px; max-width: 1200px; margin: 0 auto;">
<header class="hume-header" style="display:none;"></header>`;

  if (showHeaderImage || showTitle || showSubtitle) {
    html += `
  <div class="gallery-header">
    ${showHeaderImage && cropImageSrc ? `<img src="${cropImageSrc}" class="gallery-header-image" alt="Collection image" />` : ''}
    ${(showTitle || showSubtitle) ? `<div class="gallery-header-text">
      ${showTitle ? `<h2 class="gallery-title">${titleText || crop.name}</h2>` : ''}
      ${showSubtitle ? `<p class="gallery-meta">${subtitleText || `${activeBooks.length} books`}</p>` : ''}
    </div>` : ''}
  </div>`;
  }

  html += `
  <div class="gallery-grid">`;

  activeBooks.forEach((book, index) => {
    const title = book.Title || book.humeLibraryData?.catalog_title || "Untitled";
    const author = book.Author || book.humeLibraryData?.catalog_author || null;
    const cleanedTitle = cleanTitle(title);
    const borrowLink = buildBorrowUrl(borrowUrl, title, author);
    const itemTag = borrowLink ? "a" : "div";
    const itemAttributes = borrowLink
      ? ` href="${borrowLink}" target="_blank" rel="noopener noreferrer"`
      : "";

    html += `
    <div class="gallery-item-container">
      <${itemTag}${itemAttributes} class="gallery-item">`;

    const coverUrl = withCoverImageSize(
      toExportImageUrl(book.CoverURL),
      coverImageSize,
    );
    if (coverUrl) {
      const coverHeight = Math.min(
        resolveCoverHeight(coverUrl),
        maxCoverHeight,
      );
      html += `
        <img src="${coverUrl}" alt="Cover of ${cleanedTitle}" class="gallery-cover" width="${itemWidth}" height="${coverHeight}" style="height:${coverHeight}px;" />`;
    } else {
      html += `
        <div class="gallery-no-cover">No Cover</div>`;
    }

    if (showTooltips) {
      const metaInfo = [book.openLibraryData?.Publisher, book.openLibraryData?.Published_Date].filter(Boolean).join(' · ');
      const descOrSubjects = book.openLibraryData?.Description ||
        (book.openLibraryData?.Subjects?.length ? book.openLibraryData.Subjects.join(', ') : undefined);
      const overlayTitle = `${cleanedTitle}${author && author !== "Unknown" ? ` \u2014 ${author}` : ""}`;
      const overlayContent = [overlayTitle,
        metaInfo ? `<span class="gallery-overlay-meta-info">${metaInfo}</span>` : '',
        descOrSubjects ? `<span class="gallery-overlay-description">${descOrSubjects}</span>` : '',
      ].filter(Boolean).join('<br>');
      html += `
        <div class="gallery-overlay"><span class="gallery-overlay-text">${overlayContent}</span></div>`;
    }

    html += `
      </${itemTag}>
      ${showTitles ? `<div class="gallery-item-title">${cleanedTitle}</div>` : ''}
    </div>`;
  });

  html += `
  </div>
<footer class="hume-footer" style="display:none;"></footer>
</div>
<!-- End Book Gallery Widget -->`;

  return html;
};

/**
 * Format a crop as tab-separated values for pasting into Excel/Google Sheets.
 * Uses \t between columns and \r\n between rows so each cell lands in its own cell.
 */
export const formatCropForClipboard = (
  crop: Crop,
  columns: readonly CsvColumnPreference[],
  options: CsvFormatOptions = DEFAULT_CSV_FORMAT_OPTIONS,
): string => {
  const csv = formatCropForCSV(crop, columns, options);

  // Parse each CSV row accounting for quoted fields, then re-join with tabs
  return csv
    .split("\n")
    .filter((row) => row.trim() !== "")
    .map((row) => {
      const fields: string[] = [];
      let current = "";
      let inQuotes = false;
      for (let i = 0; i < row.length; i++) {
        const ch = row[i];
        if (ch === '"') {
          if (inQuotes && row[i + 1] === '"') {
            current += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === "," && !inQuotes) {
          fields.push(current);
          current = "";
        } else {
          current += ch;
        }
      }
      fields.push(current);
      return fields.join("\t");
    })
    .join("\r\n");
};

/**
 * One column's values, one per line with no header, for pasting into a list or search.
 * Rows follow the order of `books`, so callers apply any filter and sort first.
 */
export const formatColumnForClipboard = (
  books: readonly Book[],
  column: CsvOutputColumn,
): string =>
  books
    .map((book) => (column.getValue(book) ?? "").replace(/[\t\r\n]+/g, " "))
    .join("\r\n");

export const formatCropAsCarousel = (
  crop: Crop,
  config?: {
    cardsPerView?: number;
    itemWidth?: number;
    itemHeight?: number;
    gap?: number;
    showTitles?: boolean;
    showArrows?: boolean;
    overlayArrows?: boolean;
    showIndicators?: boolean;
    showTooltips?: boolean;
    showTitle?: boolean;
    showSubtitle?: boolean;
    textColour?: string;
    backgroundColor?: string;
    headerImageBase64?: string;
    titleText?: string;
    subtitleText?: string;
    coverImageSize?: CoverImageSize;
    borrowUrl?: string;
    /** Server-measured cover dimensions keyed by cover URL. */
    coverDimensions?: Map<string, { width: number; height: number }>;
  }
): string => {
  const activeBooks = filterActiveBooks(crop.books);
  const cleanTitle = (title: string): string => {
    return title.replace(/\s+\/\s*$/, "").trim();
  };

  // Use configuration or defaults
  const cardsPerView = Math.max(2, config?.cardsPerView ?? 4);
  const itemWidth = config?.itemWidth ?? 130;
  const itemHeight = config?.itemHeight ?? 195;
  const gap = config?.gap ?? 8;
  const showTitles = config?.showTitles ?? false;
  const showArrows = config?.showArrows !== false;
  const overlayArrows = config?.overlayArrows !== false; // default: overlay style
  const showIndicators = config?.showIndicators !== false;
  const showTooltips = config?.showTooltips !== false;
  const showTitle = config?.showTitle !== false;
  const showSubtitle = config?.showSubtitle !== false;
  const textColour = config?.textColour ?? "#0071bb";
  const backgroundColor = config?.backgroundColor ?? "#ffffff";
  const carouselTitleText = config?.titleText;
  const carouselSubtitleText = config?.subtitleText;
  const coverDimensions = config?.coverDimensions;
  const coverImageSize = config?.coverImageSize ?? DEFAULT_COVER_IMAGE_SIZE;
  const borrowUrl = config?.borrowUrl;
  const cropHeaderImage = toExportImageUrl(getCropDisplayImage(crop));
  // itemHeight now acts as a cap; covers otherwise render at their true ratio.
  const maxCoverHeight = itemHeight;
  const fallbackCoverHeight = Math.round(itemWidth * 1.5);

  const resolveCoverHeight = (coverUrl?: string): number => {
    const dims = coverUrl ? coverDimensions?.get(coverUrl) : undefined;
    if (!dims || dims.width <= 0 || dims.height <= 0) return fallbackCoverHeight;
    return Math.round(itemWidth * (dims.height / dims.width));
  };

  // Viewport shows exactly cardsPerView cards
  const viewportWidth = cardsPerView * itemWidth + Math.max(0, cardsPerView - 1) * gap;
  // Each page-scroll moves cardsPerView card widths
  const scrollAmount = cardsPerView * (itemWidth + gap);

  const totalPages = Math.ceil(countActiveBooks(crop.books) / cardsPerView);
  const sideClass = overlayArrows ? "" : " side-arrows";

  // Stable ID scopes all querySelector calls across rerenders without
  // introducing random IDs that can shift between reinitialisations.
  const carouselId = createStableWidgetId("cw", crop);

  let html = `<!-- Book Carousel Widget for ${crop.name} -->
<style>
@import url('https://fonts.googleapis.com/css2?family=Roboto:ital,wght@0,400;0,500;0,700;1,400&display=swap');
#${carouselId}.carousel-widget {
  font-family: 'Roboto', 'Helvetica Neue', Arial, sans-serif;
  background-color: ${backgroundColor};
  padding: 40px;
  border-radius: 8px;
  max-width: 1200px;
  margin: 0 auto;
}

#${carouselId} .carousel-header {
  text-align: center;
  margin-bottom: 30px;
}

#${carouselId} .carousel-title {
  font-size: 42px;
  font-weight: 700;
  color: ${textColour};
  margin-bottom: 10px;
  letter-spacing: -0.5px;
  line-height: 1.1;
}

#${carouselId} .carousel-meta {
  color: ${textColour};
  font-size: 16px;
  font-weight: 400;
}

/* ── Navigation container ─────────────────────────────── */
#${carouselId} .carousel-container {
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 20px;
}

/* ── Viewport: anchors overlay arrows (no overflow clip here) ── */
#${carouselId} .carousel-viewport {
  position: relative;
  width: ${viewportWidth}px;
  flex: none;
}

/* ── Track wrapper: the actual overflow clip ──────────── */
#${carouselId} .carousel-track-wrapper {
  overflow: hidden;
  width: 100%;
}

/* ── Track: single flex row of all cards ─────────────── */
#${carouselId} .carousel-track {
  display: flex;
  align-items: flex-end;
  gap: ${gap}px;
  transition: transform 0.45s cubic-bezier(0.25, 0.46, 0.45, 0.94);
  will-change: transform;
}

/* ── Individual card container ────────────────────────── */
#${carouselId} .carousel-item-container {
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
}

#${carouselId} .carousel-item {
  width: ${itemWidth}px;
  flex: none;
  position: relative;
  border-radius: 0;
  box-shadow: 0 2px 8px rgba(0,0,0,0.10);
  transition: transform 0.25s ease, box-shadow 0.25s ease;
  cursor: pointer;
  text-decoration: none;
  display: block;
  overflow: hidden;
}

#${carouselId} .carousel-item:hover {
  transform: translateY(-5px) scale(1.04);
  box-shadow: 0 8px 25px rgba(0,0,0,0.22);
  z-index: 10;
}

#${carouselId} .carousel-cover {
  width: ${itemWidth}px;
  height: auto;
  max-height: ${maxCoverHeight}px;
  object-fit: contain;
  background-color: #f0f4f8;
  display: block;
}

#${carouselId} .carousel-no-cover {
  width: ${itemWidth}px;
  height: ${fallbackCoverHeight}px;
  max-height: ${maxCoverHeight}px;
  background-color: #e8f4f8;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #999;
  font-size: 11px;
  text-align: center;
  font-weight: 400;
}

#${carouselId} .carousel-item-title {
  margin-top: 6px;
  width: ${itemWidth}px;
  font-size: 11px;
  color: ${textColour};
  text-align: center;
  line-height: 1.4;
  font-weight: 500;
  display: ${showTitles ? 'block' : 'none'};
}

#${carouselId} .carousel-overlay {
  position: absolute;
  inset: 0;
  background-color: rgba(0,0,0,0.62);
  display: ${showTooltips ? 'flex' : 'none'};
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: opacity 0.25s ease;
  padding: 8px;
  box-sizing: border-box;
}

#${carouselId} .carousel-item:hover .carousel-overlay {
  opacity: 1;
}

#${carouselId} .carousel-overlay-text {
  color: #fff;
  font-size: 11px;
  font-weight: 600;
  text-align: center;
  line-height: 1.4;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 6;
  -webkit-box-orient: vertical;
}
#${carouselId} .carousel-overlay-meta-info {
  font-weight: 400;
  font-size: 10px;
  opacity: 0.75;
  font-style: normal;
}
#${carouselId} .carousel-overlay-description {
  font-weight: 400;
  font-size: 10px;
  opacity: 0.85;
}

/* ── Nav buttons — overlay mode (default) ───────────────── */
#${carouselId} .carousel-nav-btn {
  ${showArrows ? `
  position: absolute;
  top: 0;
  bottom: 0;
  width: 52px;
  border: none;
  cursor: pointer;
  z-index: 5;
  opacity: 0.22;
  transition: opacity 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  ` : 'display: none;'}
}

#${carouselId} .carousel-nav-btn:hover {
  opacity: 0.82;
}

#${carouselId} .carousel-nav-btn:disabled {
  opacity: 0 !important;
  pointer-events: none;
}

#${carouselId} .carousel-prev-btn {
  left: 0;
  background: linear-gradient(to right, rgba(0,0,0,0.55) 0%, transparent 100%);
}

#${carouselId} .carousel-next-btn {
  right: 0;
  background: linear-gradient(to left, rgba(0,0,0,0.55) 0%, transparent 100%);
}

#${carouselId} .carousel-nav-btn svg {
  width: 26px;
  height: 26px;
  filter: drop-shadow(0 1px 3px rgba(0,0,0,0.4));
}

/* ── Nav buttons — side mode ─────────────────────────────── */
#${carouselId}.side-arrows .carousel-container {
  gap: 16px;
}

#${carouselId}.side-arrows .carousel-nav-btn {
  ${showArrows ? `
  position: static;
  width: 44px;
  height: 44px;
  min-width: 44px;
  border-radius: 22px;
  background: ${textColour};
  opacity: 1;
  flex: none;
  box-shadow: 0 2px 8px rgba(0,0,0,0.2);
  transition: box-shadow 0.25s ease, opacity 0.2s ease;
  ` : 'display: none;'}
}

#${carouselId}.side-arrows .carousel-nav-btn:hover {
  opacity: 1;
  box-shadow: 0 4px 14px rgba(0,0,0,0.28);
}

#${carouselId}.side-arrows .carousel-nav-btn:disabled {
  opacity: 0.25 !important;
  pointer-events: none;
  box-shadow: none;
}

#${carouselId}.side-arrows .carousel-prev-btn,
#${carouselId}.side-arrows .carousel-next-btn {
  background: ${textColour};
}

/* ── Indicators ─────────────────────────────────────────── */
#${carouselId} .carousel-indicators {
  ${showIndicators ? `
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-top: 20px;
  ` : 'display: none;'}
}

#${carouselId} .indicator {
  width: 8px;
  height: 8px;
  border-radius: 4px;
  background-color: #ccc;
  cursor: pointer;
  transition: background-color 0.25s ease, transform 0.25s ease;
}

#${carouselId} .indicator.active {
  background-color: ${textColour};
  transform: scale(1.35);
}

#${carouselId} .indicator:hover {
  background-color: ${textColour};
}

@media (max-width: 768px) {
  #${carouselId}.carousel-widget {
    padding: 20px;
  }

  #${carouselId} .carousel-viewport {
    width: 100% !important;
  }

  #${carouselId} .carousel-track-wrapper {
    width: 100%;
  }

  #${carouselId} .carousel-container {
    width: 100%;
  }
}
</style>

<div class="carousel-widget${sideClass}" id="${carouselId}" data-page="0" style="font-family:'Roboto','Helvetica Neue',Arial,sans-serif;background-color:${backgroundColor};padding:40px;border-radius:8px;max-width:1200px;margin:0 auto;">`;

  if (showTitle || showSubtitle) {
    html += `\n  <div class="carousel-header">`;
    if (showTitle) {
      html += `\n    <h2 class="carousel-title">${carouselTitleText || crop.name}</h2>`;
    }
    if (showSubtitle) {
      html += `\n    <p class="carousel-meta">${carouselSubtitleText || `${activeBooks.length} books`}</p>`;
    }
    html += `\n  </div>`;
  }

  // Shared onclick JS for prev/next buttons
  const prevOnclick = `(function(b){var w=b.closest('#${carouselId}');var p=Math.max(0,parseInt(w.getAttribute('data-page')||'0')-1);var t=${totalPages};w.setAttribute('data-page',p);var tr=w.querySelector('.carousel-track');if(tr)tr.style.transform='translateX(-'+(p*${scrollAmount})+'px)';w.querySelectorAll('.indicator').forEach(function(el,i){el.classList.toggle('active',i===p);});b.disabled=p<=0;var nb=w.querySelector('.carousel-next-btn');if(nb)nb.disabled=p>=t-1;})(this)`;
  const nextOnclick = `(function(b){var w=b.closest('#${carouselId}');var t=${totalPages};var p=Math.min(t-1,parseInt(w.getAttribute('data-page')||'0')+1);w.setAttribute('data-page',p);var tr=w.querySelector('.carousel-track');if(tr)tr.style.transform='translateX(-'+(p*${scrollAmount})+'px)';w.querySelectorAll('.indicator').forEach(function(el,i){el.classList.toggle('active',i===p);});b.disabled=p>=t-1;var pb=w.querySelector('.carousel-prev-btn');if(pb)pb.disabled=p<=0;})(this)`;

  const prevBtn = showArrows ? `<button type="button" class="carousel-nav-btn carousel-prev-btn" disabled onclick="${prevOnclick.replace(/"/g, '&quot;')}">
      <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z" fill="#ffffff"/></svg>
    </button>` : '';
  const nextBtn = showArrows ? `<button type="button" class="carousel-nav-btn carousel-next-btn" ${totalPages <= 1 ? 'disabled' : ''} onclick="${nextOnclick.replace(/"/g, '&quot;')}">
      <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z" fill="#ffffff"/></svg>
    </button>` : '';

  html += `
  <div class="carousel-container">
    ${overlayArrows ? '' : prevBtn}
    <div class="carousel-viewport">
      ${overlayArrows ? prevBtn : ''}
      <div class="carousel-track-wrapper">
        <div class="carousel-track">`;

  // Render ALL items in a single flat row (no per-page display toggling)
  activeBooks.forEach((book) => {
    const title = book.Title || book.humeLibraryData?.catalog_title || "Untitled";
    const author = book.Author || book.humeLibraryData?.catalog_author || null;
    const cleanedTitle = cleanTitle(title);
    const borrowLink = buildBorrowUrl(borrowUrl, title, author);
    const itemTag = borrowLink ? "a" : "div";
    const itemAttributes = borrowLink
      ? ` href="${borrowLink}" target="_blank" rel="noopener noreferrer"`
      : "";

    html += `
        <div class="carousel-item-container">
          <${itemTag}${itemAttributes} class="carousel-item">`;

    const coverUrl = withCoverImageSize(book.CoverURL, coverImageSize);
    if (coverUrl) {
      const coverHeight = Math.min(
        resolveCoverHeight(coverUrl),
        maxCoverHeight,
      );
      html += `
            <img src="${coverUrl}" alt="Cover of ${cleanedTitle}" class="carousel-cover" width="${itemWidth}" height="${coverHeight}" style="height:${coverHeight}px;" />`;
    } else {
      html += `
            <div class="carousel-no-cover">No Cover<br>Available</div>`;
    }

    html += `
            <div class="carousel-overlay">
              <div class="carousel-overlay-text">${cleanedTitle}${
        author && author !== "Unknown" ? ` / ${author}` : ""
      }${
        [book.openLibraryData?.Publisher, book.openLibraryData?.Published_Date].filter(Boolean).length
          ? `<br><span class="carousel-overlay-meta-info">${[book.openLibraryData?.Publisher, book.openLibraryData?.Published_Date].filter(Boolean).join(' · ')}</span>`
          : ''
      }${
        (book.openLibraryData?.Description || (book.openLibraryData?.Subjects?.length ? book.openLibraryData.Subjects.join(', ') : undefined))
          ? `<br><span class="carousel-overlay-description">${book.openLibraryData?.Description || book.openLibraryData?.Subjects?.join(', ')}</span>`
          : ''
      }</div>
            </div>`;
    html += `
          </${itemTag}>
          ${showTitles ? `<div class="carousel-item-title">${cleanedTitle}</div>` : ''}
        </div>`;
  });

  html += `
        </div>
      </div>
      ${overlayArrows ? nextBtn : ''}
    </div>
    ${overlayArrows ? '' : nextBtn}
  </div>`;

  if (showIndicators && totalPages > 1) {
    html += `
  <div class="carousel-indicators">`;
    for (let i = 0; i < totalPages; i++) {
      const indicatorOnclick = `(function(d){var w=d.closest('#${carouselId}');var p=${i};var t=${totalPages};w.setAttribute('data-page',p);var tr=w.querySelector('.carousel-track');if(tr)tr.style.transform='translateX(-'+(p*${scrollAmount})+'px)';w.querySelectorAll('.indicator').forEach(function(el,idx){el.classList.toggle('active',idx===p);});var pb=w.querySelector('.carousel-prev-btn');var nb=w.querySelector('.carousel-next-btn');if(pb)pb.disabled=p<=0;if(nb)nb.disabled=p>=t-1;})(this)`;
      html += `
    <div class="indicator${i === 0 ? ' active' : ''}" onclick="${indicatorOnclick.replace(/"/g, '&quot;')}"></div>`;
    }
    html += `
  </div>`;
  }

  html += `
</div>
<!-- End Book Carousel Widget -->`;

  return html;
};