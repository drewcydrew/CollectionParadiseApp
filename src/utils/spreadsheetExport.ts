import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import type { CsvTable } from "../ExportScreen.tsx/exportFormatters";
import { buildXlsxBase64 } from "../ExportScreen.tsx/exportXlsx";
import { downloadBase64File, downloadTextFile, toSafeFileName } from "./downloadFile";

export type SpreadsheetFormat = "csv" | "xlsx";

export const SPREADSHEET_FORMAT_OPTIONS: { value: SpreadsheetFormat; label: string }[] = [
  { value: "xlsx", label: "Excel (.xlsx)" },
  { value: "csv", label: "CSV" },
];

/** Short name for buttons, e.g. "Export Excel". */
export const SPREADSHEET_FORMAT_SHORT_LABEL: Record<SpreadsheetFormat, string> = {
  xlsx: "Excel",
  csv: "CSV",
};

const MIME_TYPES: Record<SpreadsheetFormat, string> = {
  csv: "text/csv;charset=utf-8",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

const UTI: Record<SpreadsheetFormat, string> = {
  csv: "public.comma-separated-values-text",
  xlsx: "org.openxmlformats.spreadsheetml.sheet",
};

const BOM = "﻿";

/**
 * Splits CSV text into rows of cells (RFC 4180: quoted fields, doubled quotes, CR/LF line breaks).
 * A leading byte-order mark is dropped.
 */
export const parseCsvRows = (csv: string): string[][] => {
  const text = csv.charCodeAt(0) === 0xfeff ? csv.slice(1) : csv;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
};

/**
 * Turns CSV text into a table for XLSX. Every cell stays text, so barcodes and ISBNs keep
 * their leading zeros. Empty cells become blanks.
 */
export const csvToTable = (csv: string): CsvTable => {
  const [headers = [], ...rows] = parseCsvRows(csv);
  return {
    headers,
    rows: rows
      .filter((row) => row.some((cell) => cell !== ""))
      .map((row) => headers.map((_, index) => (row[index] ? row[index] : undefined))),
  };
};

/** Excel sheet names: at most 31 characters, none of : \ / ? * [ ]. */
const toSheetName = (name: string): string =>
  name.replace(/[:\\/?*[\]]+/g, " ").trim().slice(0, 31) || "Items";

const shareNativeFile = async (
  fileName: string,
  content: string,
  encoding: "utf8" | "base64",
  format: SpreadsheetFormat,
): Promise<void> => {
  const filePath = (FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? "") + fileName;
  try {
    await FileSystem.writeAsStringAsync(filePath, content, {
      encoding: encoding === "base64" ? FileSystem.EncodingType.Base64 : FileSystem.EncodingType.UTF8,
    });
    if (!(await Sharing.isAvailableAsync())) {
      throw new Error("Sharing is not supported on this device.");
    }
    await Sharing.shareAsync(filePath, {
      mimeType: MIME_TYPES[format].split(";")[0],
      dialogTitle: `Share ${fileName}`,
      UTI: UTI[format],
    });
  } finally {
    FileSystem.deleteAsync(filePath, { idempotent: true }).catch(() => {});
  }
};

export type SaveSpreadsheetRequest = {
  /** CSV text to save; converted to a workbook when the format is xlsx. */
  csv: string;
  /** Free text used for the file and sheet name, e.g. the crop name. */
  name: string;
  format: SpreadsheetFormat;
  /** File name used when `name` has no usable characters. */
  fallbackName?: string;
};

/**
 * Saves CSV data as a .csv or .xlsx file: a download in the browser, the share sheet on a device.
 * Returns the file name used.
 */
export const saveSpreadsheet = async ({
  csv,
  name,
  format,
  fallbackName = "items-export",
}: SaveSpreadsheetRequest): Promise<string> => {
  const fileName = toSafeFileName(name, format, fallbackName);

  if (format === "csv") {
    // The BOM makes Excel read the file as UTF-8.
    const content = csv.charCodeAt(0) === 0xfeff ? csv : `${BOM}${csv}`;
    if (Platform.OS === "web") downloadTextFile(content, fileName, MIME_TYPES.csv);
    else await shareNativeFile(fileName, content, "utf8", format);
    return fileName;
  }

  const table = csvToTable(csv);
  if (table.headers.length === 0) throw new Error("There is no data to export.");
  const base64 = await buildXlsxBase64(table, toSheetName(name));
  if (Platform.OS === "web") downloadBase64File(base64, fileName, MIME_TYPES.xlsx);
  else await shareNativeFile(fileName, base64, "base64", format);
  return fileName;
};
