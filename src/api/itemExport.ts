/**
 * The most items one spreadsheet export may contain. Exports skip crop storage, so this is far
 * above the crop limit. The app sends them to the dataportal in chunks of EXPORT_CHUNK_SIZE.
 */
export const MAX_ITEM_EXPORT = 50000;

/**
 * Barcodes per export request. Small enough that each request finishes in seconds; the
 * dataportal itself accepts up to 20,000 per request (older app builds send one request).
 */
export const EXPORT_CHUNK_SIZE = 5000;

export type ItemExportResult = {
  csv: string;
  requested: number;
  found: number | null;
};

/** A failed export request. `retryable` is true for network and server (5xx) failures. */
export type ItemExportError = Error & { retryable: boolean };

const exportError = (message: string, retryable: boolean): ItemExportError =>
  Object.assign(new Error(message), { name: "ItemExportError", retryable });

/**
 * True for a network or server failure worth retrying. A property check rather than
 * instanceof, which is unreliable for Error subclasses in some transpiled builds.
 */
export const isRetryableExportError = (error: unknown): boolean =>
  error instanceof Error && (error as Partial<ItemExportError>).retryable === true;

const isAbortError = (error: unknown): boolean =>
  error instanceof Error && error.name === "AbortError";

const readErrorMessage = async (response: Response): Promise<string | null> => {
  try {
    const data = await response.json();
    return typeof data?.error === "string" ? data.error : null;
  } catch {
    return null;
  }
};

/** What fills the export's "Reason" column. */
export type ItemExportReasons = {
  /** Barcode to its own reason text. */
  reasons?: Record<string, string>;
  /** Reason text for every row without an entry in `reasons`. */
  reason?: string;
  /**
   * Barcode to health attribute codes. Only read by dataportals that predate `reasons`, so
   * Targets exports keep their health reasons until the server is updated.
   */
  healthReasons?: Record<string, string[]>;
};

/** The entries of a barcode-keyed map that belong to these barcodes, or undefined. */
function pick<T>(map: Record<string, T> | undefined, barcodes: string[]): Record<string, T> | undefined {
  if (!map) return undefined;
  const picked: Record<string, T> = {};
  for (const barcode of barcodes) {
    if (map[barcode] !== undefined) picked[barcode] = map[barcode];
  }
  return picked;
}

/**
 * Asks the dataportal for a CSV of item details for these barcodes (one request; callers keep
 * it to EXPORT_CHUNK_SIZE). The last column, "Reason", says why each item was exported; only
 * the reasons for these barcodes are sent.
 */
export const exportItemsCsv = async (
  serverlessUrl: string,
  barcodes: string[],
  reasons: ItemExportReasons = {},
  fileName?: string,
  signal?: AbortSignal,
): Promise<ItemExportResult> => {
  const body = {
    barcodes,
    reasons: pick(reasons.reasons, barcodes),
    reason: reasons.reason?.trim() || undefined,
    healthReasons: pick(reasons.healthReasons, barcodes),
    fileName,
  };

  let response: Response;
  try {
    response = await fetch(`${serverlessUrl}/export-items-by-barcodes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (isAbortError(error)) throw error;
    throw exportError("Could not reach the server to export the items.", true);
  }

  if (!response.ok) {
    const message = await readErrorMessage(response);
    if (response.status >= 500) {
      throw exportError(message ?? `The server could not export the items (status ${response.status}).`, true);
    }
    throw exportError(message ?? `The export request was refused (status ${response.status}).`, false);
  }

  // response.text() drops the server's byte-order mark; put it back so Excel reads UTF-8.
  let text: string;
  try {
    text = await response.text();
  } catch (error) {
    if (isAbortError(error)) throw error;
    throw exportError("The export was interrupted while downloading.", true);
  }
  const csv = text.charCodeAt(0) === 0xfeff ? text : `\uFEFF${text}`;
  const foundHeader = Number.parseInt(response.headers.get("X-Export-Found") ?? "", 10);
  return {
    csv,
    requested: barcodes.length,
    found: Number.isFinite(foundHeader) ? foundHeader : null,
  };
};
