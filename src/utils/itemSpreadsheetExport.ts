import { exportItemsCsv, MAX_ITEM_EXPORT } from "../api/itemExport";
import { saveSpreadsheet, type SpreadsheetFormat } from "./spreadsheetExport";
import { toSafeFileName } from "./downloadFile";

export type ItemSpreadsheetRequest = {
  serverlessUrl: string;
  barcodes: string[];
  /** Free text for the file name, e.g. the crop name. */
  name: string;
  format: SpreadsheetFormat;
  /** Barcode to the health attributes it matched, for the "Health reasons" column. */
  healthReasons?: Record<string, string[]>;
};

/**
 * Fetches item details for these barcodes from the dataportal and saves them as a CSV or
 * Excel file. All save dialogs use this, so every screen exports the same columns.
 */
export const exportItemsAsSpreadsheet = async ({
  serverlessUrl,
  barcodes,
  name,
  format,
  healthReasons,
}: ItemSpreadsheetRequest): Promise<string> => {
  const unique = Array.from(new Set(barcodes.map((barcode) => barcode.trim()).filter(Boolean)));
  if (unique.length === 0) throw new Error("No items were found to export.");
  if (unique.length > MAX_ITEM_EXPORT) {
    throw new Error(
      `Too many items to export (${unique.length.toLocaleString("en-US")}). Exports are limited to ${MAX_ITEM_EXPORT.toLocaleString("en-US")}. Narrow the selection.`,
    );
  }
  const { csv } = await exportItemsCsv(serverlessUrl, unique, healthReasons, toSafeFileName(name, "csv", "items-export"));
  return saveSpreadsheet({ csv, name, format });
};
