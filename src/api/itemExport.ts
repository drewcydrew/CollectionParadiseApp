import { handleApiError } from "./utils";

/** The most barcodes the dataportal exports in one request. Exports skip crop storage, so this is far above the crop limit. */
export const MAX_ITEM_EXPORT = 20000;

export type ItemExportResult = {
  csv: string;
  requested: number;
  found: number | null;
};

/**
 * Asks the dataportal for a CSV of item details for these barcodes (up to 20,000).
 * healthReasons maps a barcode to the health attributes it matched, for the "Health reasons" column.
 */
export const exportItemsCsv = async (
  serverlessUrl: string,
  barcodes: string[],
  healthReasons?: Record<string, string[]>,
  fileName?: string,
): Promise<ItemExportResult> => {
  const response = await fetch(`${serverlessUrl}/export-items-by-barcodes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ barcodes, healthReasons, fileName }),
  });
  await handleApiError(response);

  // response.text() drops the server's byte-order mark; put it back so Excel reads UTF-8.
  const text = await response.text();
  const csv = text.charCodeAt(0) === 0xfeff ? text : `﻿${text}`;
  const foundHeader = Number.parseInt(response.headers.get("X-Export-Found") ?? "", 10);
  return {
    csv,
    requested: barcodes.length,
    found: Number.isFinite(foundHeader) ? foundHeader : null,
  };
};
