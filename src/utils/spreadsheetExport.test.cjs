const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const ts = require("typescript");
const XLSX = require("xlsx");

const compile = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText, filename);
};
require.extensions[".ts"] = compile;

const downloads = [];
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "react-native") return { Platform: { OS: "web" } };
  if (request === "expo-file-system/legacy" || request === "expo-sharing") return {};
  if (request === "./downloadFile") return {
    downloadTextFile: (content, fileName, mimeType) => downloads.push({ kind: "text", content, fileName, mimeType }),
    downloadBase64File: (base64, fileName, mimeType) => downloads.push({ kind: "base64", base64, fileName, mimeType }),
    downloadBytesFile: (bytes, fileName, mimeType) => downloads.push({ kind: "bytes", bytes, fileName, mimeType }),
    toSafeFileName: originalLoad.call(this, "./downloadFile.ts", parent, isMain).toSafeFileName,
  };
  return originalLoad.call(this, request, parent, isMain);
};
const { parseCsvRows, csvToTable, saveSpreadsheet, tableToCsv } = require("./spreadsheetExport.ts");
Module._load = originalLoad;

const SERVER_CSV = '﻿Title,Barcode,Reason\r\n"Smith, J: ""Notes""",0012345,"Health: DOA; Dead"\r\n"Line\nbreak",0099,\r\n';

test("CSV rows handle a BOM, quoted commas, doubled quotes, line breaks in quotes and CRLF", () => {
  assert.deepEqual(parseCsvRows(SERVER_CSV), [
    ["Title", "Barcode", "Reason"],
    ['Smith, J: "Notes"', "0012345", "Health: DOA; Dead"],
    ["Line\nbreak", "0099", ""],
  ]);
});

test("a CSV table keeps every cell as text, blanks empty cells and drops empty rows", () => {
  const table = csvToTable(`${SERVER_CSV},,\r\n`);
  assert.deepEqual(table.headers, ["Title", "Barcode", "Reason"]);
  assert.deepEqual(table.rows, [
    ['Smith, J: "Notes"', "0012345", "Health: DOA; Dead"],
    ["Line\nbreak", "0099", undefined],
  ]);
});

const NUMERIC_CSV = '"Barcode","Total checkouts","Price","Note"\r\n"0012345","25","23.10","7"\r\n"0099","","n/a","8"\r\n';

test("columns marked as numbers become number cells; everything else stays text", () => {
  const table = csvToTable(NUMERIC_CSV, { "Total checkouts": "number", Price: "number" });
  assert.deepEqual(table.rows, [
    ["0012345", 25, 23.1, "7"],
    ["0099", undefined, "n/a", "8"],
  ]);
});

test("an Excel file writes number columns as numbers and keeps barcodes as text", async () => {
  downloads.length = 0;
  await saveSpreadsheet({
    csv: NUMERIC_CSV,
    name: "Numbers",
    format: "xlsx",
    columnTypes: { "Total checkouts": "number", Price: "number" },
  });
  const workbook = XLSX.read(downloads[0].bytes, { type: "array" });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  assert.equal(sheet.A2.t, "s");
  assert.equal(sheet.A2.v, "0012345");
  assert.equal(sheet.B2.t, "n");
  assert.equal(sheet.B2.v, 25);
  assert.equal(sheet.C2.t, "n");
  assert.equal(sheet.C2.v, 23.1);
  assert.equal(sheet.C3.t, "s");
  assert.equal(sheet.D2.t, "s");
});

test("saving as CSV downloads the text with one BOM and a safe .csv name", async () => {
  downloads.length = 0;
  const fileName = await saveSpreadsheet({ csv: "A,B\r\n1,2\r\n", name: "Weed: Grubby/Jasmine 12/11/2026", format: "csv" });
  assert.equal(fileName, "Weed- Grubby-Jasmine 12-11-2026.csv");
  assert.equal(downloads.length, 1);
  assert.equal(downloads[0].kind, "text");
  assert.equal(downloads[0].content, "﻿A,B\r\n1,2\r\n");
  assert.match(downloads[0].mimeType, /^text\/csv/);

  await saveSpreadsheet({ csv: SERVER_CSV, name: "x", format: "csv" });
  assert.equal(downloads[1].content.indexOf("﻿﻿"), -1);
});

test("saving as Excel writes a workbook whose barcodes stay text with leading zeros", async () => {
  downloads.length = 0;
  const fileName = await saveSpreadsheet({ csv: SERVER_CSV, name: "DOA [A-FICTION] at Jasmine Library 12/11/2026", format: "xlsx" });
  assert.equal(fileName, "DOA -A-FICTION- at Jasmine Library 12-11-2026.xlsx");
  // On web the workbook is downloaded as raw bytes, with no base64 round trip.
  assert.equal(downloads[0].kind, "bytes");
  assert.ok(downloads[0].bytes instanceof Uint8Array);
  assert.equal(downloads[0].mimeType, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

  const workbook = XLSX.read(downloads[0].bytes, { type: "array" });
  assert.equal(workbook.SheetNames.length, 1);
  // Sheet names are capped at 31 characters and cannot contain [ ] / and similar.
  assert.ok(workbook.SheetNames[0].length <= 31);
  assert.doesNotMatch(workbook.SheetNames[0], /[[\]/]/);
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  assert.equal(sheet.B2.t, "s");
  assert.equal(sheet.B2.v, "0012345");
  assert.equal(sheet.A2.v, 'Smith, J: "Notes"');
  assert.equal(sheet.C3, undefined);
});

test("an empty export is refused rather than saved as an empty workbook", async () => {
  await assert.rejects(saveSpreadsheet({ csv: "", name: "x", format: "xlsx" }), /no data/);
});

test("a parsed table saves to Excel without the CSV, keeping the Excel table part", async () => {
  downloads.length = 0;
  const JSZip = require("jszip");
  await saveSpreadsheet({ table: csvToTable(SERVER_CSV), name: "Table", format: "xlsx" });
  const bytes = downloads[0].bytes;
  const workbook = XLSX.read(bytes, { type: "array" });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  assert.equal(sheet.B2.v, "0012345");
  assert.equal(sheet.A3.v, "Line\nbreak");
  const zip = await JSZip.loadAsync(bytes);
  const table = await zip.file("xl/tables/table1.xml").async("string");
  assert.match(table, /ref="A1:C3"/);
});

test("a parsed table saves to CSV quoted the way the dataportal writes it", async () => {
  downloads.length = 0;
  const table = csvToTable(SERVER_CSV);
  assert.equal(
    tableToCsv(table),
    '"Title","Barcode","Reason"\r\n"Smith, J: ""Notes""","0012345","Health: DOA; Dead"\r\n"Line\nbreak","0099",""\r\n',
  );
  await saveSpreadsheet({ table, name: "x", format: "csv" });
  assert.equal(downloads[0].content, `\uFEFF${tableToCsv(table)}`);
});
