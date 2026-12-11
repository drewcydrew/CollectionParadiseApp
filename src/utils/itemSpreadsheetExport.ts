import {
  EXPORT_CHUNK_SIZE,
  exportItemsCsv,
  type ItemExportReasons,
  isRetryableExportError,
  MAX_ITEM_EXPORT,
} from "../api/itemExport";
import type { CsvTable } from "../ExportScreen.tsx/exportFormatters";
import {
  csvToTable,
  saveSpreadsheet,
  type SpreadsheetColumnTypes,
  type SpreadsheetFormat,
} from "./spreadsheetExport";
import { toSafeFileName } from "./downloadFile";

/** Dataportal export columns written as numbers in Excel, so they sort and sum. */
export const ITEM_EXPORT_COLUMN_TYPES: SpreadsheetColumnTypes = {
  "Total checkouts": "number",
  Price: "number",
};

/** Export requests in flight at once. */
const EXPORT_CONCURRENCY = 2;
/** Wait before retrying a chunk after a network or server failure. */
const RETRY_DELAY_MS = 1000;

export type ItemSpreadsheetRequest = {
  serverlessUrl: string;
  barcodes: string[];
  /** Free text for the file name, e.g. the crop name. */
  name: string;
  format: SpreadsheetFormat;
  /** Barcode to its own text for the "Reason" column, e.g. "Popular title #3 (12 months)". */
  reasons?: Record<string, string>;
  /** "Reason" text for every item without its own, e.g. "Weed: Grubby, 21 or more checkouts". */
  reason?: string;
  /** Health attribute codes, read only by dataportals that predate `reasons` (Targets). */
  healthReasons?: Record<string, string[]>;
  /** Called after each chunk arrives, with items fetched so far and the total. */
  onProgress?: (done: number, total: number) => void;
  /** Aborting stops the export; the promise then rejects with an AbortError. */
  signal?: AbortSignal;
};

export type ItemSpreadsheetResult = {
  fileName: string;
  /** Unique barcodes asked for. */
  requested: number;
  /** Barcodes the dataportal found, or null if it did not say. Missing ones are rows marked "Not found". */
  found: number | null;
};

/** True when an export stopped because it was cancelled, not because it failed. */
export const isExportCancelled = (error: unknown): boolean =>
  error instanceof Error && error.name === "AbortError";

const abortError = (): Error => {
  const error = new Error("The export was cancelled.");
  error.name = "AbortError";
  return error;
};

const wait = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal.aborted) return reject(abortError());
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });

/** Splits CSV text from the dataportal into its header line and the data lines after it. */
const splitCsv = (csv: string): { header: string; body: string } => {
  const text = csv.charCodeAt(0) === 0xfeff ? csv.slice(1) : csv;
  // The header names never contain line breaks, so the first CRLF ends the header row.
  const end = text.indexOf("\r\n");
  if (end < 0) return { header: text, body: "" };
  return { header: text.slice(0, end), body: text.slice(end + 2) };
};

type ChunkResult = { header: string; body?: string; rows?: CsvTable["rows"]; found: number | null };

/**
 * Fetches item details for these barcodes from the dataportal and saves them as a CSV or
 * Excel file. All save dialogs use this, so every screen exports the same columns.
 *
 * Barcodes go out in chunks of EXPORT_CHUNK_SIZE, two at a time, so no single request runs long.
 * A chunk that fails on the network or with a server error is retried once. Rows keep the
 * order of `barcodes`.
 */
export const exportItemsAsSpreadsheet = async ({
  serverlessUrl,
  barcodes,
  name,
  format,
  reasons,
  reason,
  healthReasons,
  onProgress,
  signal,
}: ItemSpreadsheetRequest): Promise<ItemSpreadsheetResult> => {
  const unique = Array.from(new Set(barcodes.map((barcode) => barcode.trim()).filter(Boolean)));
  if (unique.length === 0) throw new Error("No items were found to export.");
  if (unique.length > MAX_ITEM_EXPORT) {
    throw new Error(
      `Too many items to export (${unique.length.toLocaleString("en-US")}). Exports are limited to ${MAX_ITEM_EXPORT.toLocaleString("en-US")}. Narrow the selection.`,
    );
  }
  if (signal?.aborted) throw abortError();

  const chunks: string[][] = [];
  for (let start = 0; start < unique.length; start += EXPORT_CHUNK_SIZE) {
    chunks.push(unique.slice(start, start + EXPORT_CHUNK_SIZE));
  }

  // One failed chunk stops the others; so does the caller's signal.
  const controller = new AbortController();
  const forwardAbort = () => controller.abort();
  signal?.addEventListener("abort", forwardAbort, { once: true });

  const fileName = toSafeFileName(name, "csv", "items-export");
  const reasonOptions: ItemExportReasons = { reasons, reason, healthReasons };
  const results: ChunkResult[] = new Array(chunks.length);
  let done = 0;
  let next = 0;
  onProgress?.(0, unique.length);

  const fetchChunk = async (chunk: string[]): Promise<ChunkResult> => {
    for (let attempt = 1; ; attempt++) {
      try {
        const { csv, found } = await exportItemsCsv(serverlessUrl, chunk, reasonOptions, fileName, controller.signal);
        // Excel needs parsed rows; parsing as each chunk arrives overlaps the wait for the next.
        if (format === "xlsx") {
          const table = csvToTable(csv, ITEM_EXPORT_COLUMN_TYPES);
          return { header: table.headers.join("\u0000"), rows: table.rows, found };
        }
        return { ...splitCsv(csv), found };
      } catch (error) {
        if (controller.signal.aborted) throw abortError();
        if (!isRetryableExportError(error) || attempt >= 2) throw error;
        await wait(RETRY_DELAY_MS, controller.signal);
      }
    }
  };

  const worker = async (): Promise<void> => {
    while (next < chunks.length) {
      const index = next++;
      results[index] = await fetchChunk(chunks[index]);
      done += chunks[index].length;
      onProgress?.(done, unique.length);
    }
  };

  try {
    await Promise.all(
      Array.from({ length: Math.min(EXPORT_CONCURRENCY, chunks.length) }, () =>
        worker().catch((error) => {
          controller.abort();
          throw error;
        }),
      ),
    );
  } catch (error) {
    if (signal?.aborted) throw abortError();
    throw error;
  } finally {
    signal?.removeEventListener("abort", forwardAbort);
  }
  if (signal?.aborted) throw abortError();

  const header = results[0].header;
  if (results.some((result) => result.header !== header)) {
    throw new Error("The server returned different columns for parts of the export. Please try again.");
  }
  const found = results.every((result) => result.found !== null)
    ? results.reduce((sum, result) => sum + (result.found as number), 0)
    : null;

  let savedName: string;
  if (format === "xlsx") {
    const rows: CsvTable["rows"] = [];
    for (const result of results) {
      for (const row of result.rows ?? []) rows.push(row);
    }
    savedName = await saveSpreadsheet({ table: { headers: header.split("\u0000"), rows }, name, format });
  } else {
    const csv = `${header}\r\n${results.map((result) => result.body ?? "").join("")}`;
    savedName = await saveSpreadsheet({ csv, name, format });
  }
  return { fileName: savedName, requested: unique.length, found };
};

/** One-line summary of an export that left barcodes out, or null when every barcode was found. */
export const describeMissingItems = ({ requested, found }: ItemSpreadsheetResult): string | null => {
  if (found === null || found >= requested) return null;
  const missing = requested - found;
  return `Exported ${requested.toLocaleString("en-US")} rows. ${missing.toLocaleString("en-US")} ${missing === 1 ? "barcode was" : "barcodes were"} not found and ${missing === 1 ? "is" : "are"} marked "Not found".`;
};

/** Spinner text for an export in progress. */
export const formatExportProgress = (done: number, total: number): string =>
  total > EXPORT_CHUNK_SIZE
    ? `Exporting ${done.toLocaleString("en-US")} of ${total.toLocaleString("en-US")} items…`
    : "Preparing spreadsheet…";
