import JSZip from "jszip";
import * as XLSX from "xlsx";
import type { CsvTable, CsvTableCell } from "./exportFormatters";

const EXCEL_EPOCH_UTC = Date.UTC(1899, 11, 30);
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DATE_FORMAT = "yyyy-mm-dd";

const TABLE_NAME = "ExportTable";

const SHEET_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships";
const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

const CONTENT_TYPES = {
  table: "application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml",
};
const REL_TYPES = {
  table: `${REL_NS}/table`,
};

const toSheetCell = (value: CsvTableCell): XLSX.CellObject | null => {
  if (value === undefined) return null;
  if (value instanceof Date) {
    const utcDay = Date.UTC(value.getFullYear(), value.getMonth(), value.getDate());
    return { t: "n", v: (utcDay - EXCEL_EPOCH_UTC) / MS_PER_DAY, z: DATE_FORMAT };
  }
  if (typeof value === "number") return { t: "n", v: value };
  return { t: "s", v: value };
};

const escapeXml = (value: string): string =>
  value.replace(/[&<>"']/g, (char) => {
    switch (char) {
      case "&": return "&amp;";
      case "<": return "&lt;";
      case ">": return "&gt;";
      case '"': return "&quot;";
      default: return "&apos;";
    }
  });

/** Zero-based column index to Excel column letters (0 = A, 26 = AA). */
const columnLetter = (index: number): string => {
  let n = index + 1;
  let letters = "";
  while (n > 0) {
    letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
};

type XlsxOutput = { base64: string; uint8array: Uint8Array };

/**
 * Builds a .xlsx workbook from the table, formatted as an Excel table.
 * SheetJS writes an uncompressed package as raw bytes; JSZip adds the table part and
 * compresses once, so large exports skip a base64 round trip and a second compression.
 */
export async function buildXlsx<T extends keyof XlsxOutput>(
  table: CsvTable,
  sheetName: string,
  output: T,
): Promise<XlsxOutput[T]> {
  const aoa: (string | XLSX.CellObject | null)[][] = new Array(table.rows.length + 1);
  aoa[0] = table.headers;
  for (let i = 0; i < table.rows.length; i++) aoa[i + 1] = table.rows[i].map(toSheetCell);
  const sheet = XLSX.utils.aoa_to_sheet(aoa);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, sheetName);

  // Table columns are named from the headers, so they must be unique.
  const headersUnique = new Set(table.headers).size === table.headers.length;
  if (!headersUnique) {
    const type = output === "base64" ? "base64" : "array";
    const written = XLSX.write(workbook, { bookType: "xlsx", type, bookSST: true, compression: true });
    return (output === "base64" ? written : new Uint8Array(written)) as XlsxOutput[T];
  }

  const raw: ArrayBuffer = XLSX.write(workbook, { bookType: "xlsx", type: "array", bookSST: true, compression: false });
  const zip = await JSZip.loadAsync(raw);
  await addTablePart(zip, table);
  return zip.generateAsync({ type: output, compression: "DEFLATE" }) as Promise<XlsxOutput[T]>;
}

/** Builds a .xlsx workbook from the table, formatted as an Excel table, and returns it as base64. */
export const buildXlsxBase64 = (table: CsvTable, sheetName: string): Promise<string> =>
  buildXlsx(table, sheetName, "base64");

const readPart = (zip: JSZip, path: string): Promise<string> => {
  const file = zip.file(path);
  if (!file) throw new Error(`Missing xlsx part: ${path}`);
  return file.async("string");
};

const relationshipsXml = (relationships: Array<{ id: string; type: string; target: string }>): string =>
  `${XML_HEAD}<Relationships xmlns="${PACKAGE_REL_NS}">${relationships
    .map((rel) => `<Relationship Id="${rel.id}" Type="${rel.type}" Target="${rel.target}"/>`)
    .join("")}</Relationships>`;

const addContentTypeOverrides = async (zip: JSZip, overrides: Array<[string, string]>): Promise<void> => {
  const path = "[Content_Types].xml";
  const xml = await readPart(zip, path);
  const added = overrides.map(([partName, type]) => `<Override PartName="${partName}" ContentType="${type}"/>`);
  zip.file(path, xml.replace("</Types>", `${added.join("")}</Types>`));
};

const addTablePart = async (zip: JSZip, table: CsvTable): Promise<void> => {
  const lastRow = table.rows.length + 1;
  const ref = `A1:${columnLetter(table.headers.length - 1)}${lastRow}`;
  const columns = table.headers
    .map((header, i) => `<tableColumn id="${i + 1}" name="${escapeXml(header)}"/>`)
    .join("");
  zip.file(
    "xl/tables/table1.xml",
    `${XML_HEAD}<table xmlns="${SHEET_NS}" id="1" name="${TABLE_NAME}" displayName="${TABLE_NAME}" ref="${ref}" totalsRowShown="0">` +
      `<autoFilter ref="${ref}"/><tableColumns count="${table.headers.length}">${columns}</tableColumns>` +
      `<tableStyleInfo name="TableStyleMedium2" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/>` +
      `</table>`,
  );
  zip.file(
    "xl/worksheets/_rels/sheet1.xml.rels",
    relationshipsXml([{ id: "rId1", type: REL_TYPES.table, target: "../tables/table1.xml" }]),
  );
  const sheetXml = await readPart(zip, "xl/worksheets/sheet1.xml");
  zip.file(
    "xl/worksheets/sheet1.xml",
    sheetXml.replace("</worksheet>", '<tableParts count="1"><tablePart r:id="rId1"/></tableParts></worksheet>'),
  );
  await addContentTypeOverrides(zip, [["/xl/tables/table1.xml", CONTENT_TYPES.table]]);
};

