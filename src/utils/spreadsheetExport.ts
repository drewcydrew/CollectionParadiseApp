import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import type { CsvTable } from "../ExportScreen.tsx/exportFormatters";
import { buildXlsx } from "../ExportScreen.tsx/exportXlsx";
import { downloadBytesFile, downloadTextFile, toSafeFileName } from "./downloadFile";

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

/** Column header to the cell type it should have in Excel; columns not listed stay text. */
export type SpreadsheetColumnTypes = Readonly<Record<string, "number">>;

const NUMBER_PATTERN = /^-?\d+(\.\d+)?$/;

/**
 * Turns CSV text into a table for XLSX. Cells stay text, so barcodes and ISBNs keep their
 * leading zeros, except in columns `columnTypes` marks as numbers: those plain numbers become
 * number cells, so Excel sorts and sums them. Empty cells become blanks.
 */
export const csvToTable = (csv: string, columnTypes: SpreadsheetColumnTypes = {}): CsvTable => {
  const [headers = [], ...rows] = parseCsvRows(csv);
  const numeric = headers.map((header) => columnTypes[header] === "number");
  return {
    headers,
    rows: rows
      .filter((row) => row.some((cell) => cell !== ""))
      .map((row) =>
        headers.map((_, index) => {
          const cell = row[index];
          if (!cell) return undefined;
          return numeric[index] && NUMBER_PATTERN.test(cell.trim()) ? Number(cell) : cell;
        }),
      ),
  };
};

const csvCell = (value: CsvTable["rows"][number][number]): string => {
  if (value === undefined) return '""';
  const text = value instanceof Date ? value.toISOString().slice(0, 10) : String(value);
  return `"${text.replace(/"/g, '""')}"`;
};

/** CSV text for a table, every field quoted and CRLF line ends, as the dataportal writes it. */
export const tableToCsv = (table: CsvTable): string => {
  const lines = new Array<string>(table.rows.length + 1);
  lines[0] = table.headers.map(csvCell).join(",");
  for (let i = 0; i < table.rows.length; i++) lines[i + 1] = table.rows[i].map(csvCell).join(",");
  return `${lines.join("\r\n")}\r\n`;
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
  /** CSV text to save; converted to a workbook when the format is xlsx. Give this or `table`. */
  csv?: string;
  /** Rows already parsed (e.g. by csvToTable); skips parsing CSV again for xlsx. */
  table?: CsvTable;
  /** Free text used for the file and sheet name, e.g. the crop name. */
  name: string;
  format: SpreadsheetFormat;
  /** File name used when `name` has no usable characters. */
  fallbackName?: string;
  /** For xlsx from `csv`: columns to write as numbers rather than text. */
  columnTypes?: SpreadsheetColumnTypes;
};

/**
 * Saves CSV data as a .csv or .xlsx file: a download in the browser, the share sheet on a device.
 * Returns the file name used.
 */
export const saveSpreadsheet = async ({
  csv,
  table: givenTable,
  name,
  format,
  fallbackName = "items-export",
  columnTypes,
}: SaveSpreadsheetRequest): Promise<string> => {
  const fileName = toSafeFileName(name, format, fallbackName);

  if (csv === undefined && !givenTable) throw new Error("There is no data to export.");

  if (format === "csv") {
    const text = csv ?? tableToCsv(givenTable as CsvTable);
    // The BOM makes Excel read the file as UTF-8.
    const content = text.charCodeAt(0) === 0xfeff ? text : `${BOM}${text}`;
    if (Platform.OS === "web") downloadTextFile(content, fileName, MIME_TYPES.csv);
    else await shareNativeFile(fileName, content, "utf8", format);
    return fileName;
  }

  const table = givenTable ?? csvToTable(csv as string, columnTypes);
  if (table.headers.length === 0) throw new Error("There is no data to export.");
  if (Platform.OS === "web") {
    downloadBytesFile(await buildXlsx(table, toSheetName(name), "uint8array"), fileName, MIME_TYPES.xlsx);
  } else {
    await shareNativeFile(fileName, await buildXlsx(table, toSheetName(name), "base64"), "base64", format);
  }
  return fileName;
};
