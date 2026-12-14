const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
for (const extension of [".ts", ".tsx"]) {
  require.extensions[extension] = (module, filename) => {
    const source = fs.readFileSync(filename, "utf8");
    const compiled = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
    }).outputText;
    module._compile(compiled, filename);
  };
}
const { buildCsvOutputColumns, formatCropForCSV, formatCropForTxt } = require("./exportFormatters.ts");
const { formatLifetimeAverage, formatRecentAverage } = require("../utils/bookExportFields.ts");

const authorOutput = (Author, flipAuthorName) =>
  buildCsvOutputColumns([{ key: "author", enabled: true }], {
    dateModes: { created: "date", lastActivity: "date", published: "date" },
    stripCallNumberLeadingText: true,
    includeLifetimeAverage: false,
    includeRecentAverage: false,
    flipAuthorName,
  })[0].getValue({ Author });

test("flip name converts Last, First to First Last", () => {
  assert.equal(authorOutput("Smith, John,", true), "John Smith");
  assert.equal(authorOutput("Smith, John", true), "John Smith");
});

test("author is unchanged when flip name is off or has no comma", () => {
  assert.equal(authorOutput("Smith, John,", false), "Smith, John,");
  assert.equal(authorOutput("Plato", true), "Plato");
  assert.equal(authorOutput(undefined, true), undefined);
});

const twoYearsAgo = new Date(Date.now() - 2 * 365.25 * 24 * 60 * 60 * 1000).toISOString();
const book = {
  checkoutHistory: [{ month: new Date().toISOString().slice(0, 7), count: 6 }],
  humeLibraryData: { item_legacy_total_charges: 10, item_created_date: twoYearsAgo },
};
const columns = [
  { key: "includeLegacyCharges", enabled: true },
  { key: "includeLoans", enabled: true },
];
const outputFor = (includeLifetimeAverage, includeRecentAverage) =>
  buildCsvOutputColumns(columns, {
    dateModes: { created: "date", lastActivity: "date", published: "date" },
    stripCallNumberLeadingText: true,
    includeLifetimeAverage,
    includeRecentAverage,
  });

test("loan columns export without averages by default", () => {
  const output = outputFor(false, false);
  assert.deepEqual(
    output.map((column) => column.label),
    ["Lifetime Loans", "Recent Loans"],
  );
});

test("each average follows only its own loan column", () => {
  assert.deepEqual(
    outputFor(true, false).map((column) => column.label),
    ["Lifetime Loans", "Lifetime Average Checkouts (per year)", "Recent Loans"],
  );
  assert.deepEqual(
    outputFor(false, true).map((column) => column.label),
    ["Lifetime Loans", "Recent Loans", "Recent Average Checkouts (per year)"],
  );
});

test("average values match the local calculations", () => {
  const output = outputFor(true, true);
  assert.equal(output[0].getValue(book), "10");
  assert.equal(output[1].getValue(book), formatLifetimeAverage(book));
  assert.equal(output[2].getValue(book), "6");
  assert.equal(output[3].getValue(book), formatRecentAverage(book));
});

const { buildCsvTable } = require("./exportFormatters.ts");
const { buildXlsxBase64 } = require("./exportXlsx.ts");
const XLSX = require("xlsx");

test("buildCsvTable types number columns and keeps text columns as text", () => {
  const table = buildCsvTable(
    { books: [{ ...book, Author: "Smith, John", Barcode: "0012345" }] },
    [
      { key: "includeLegacyCharges", enabled: true },
      { key: "author", enabled: true },
    ],
    { dateModes: { created: "date", lastActivity: "date", published: "date" }, stripCallNumberLeadingText: true, includeLifetimeAverage: false, includeRecentAverage: false, flipAuthorName: false },
  );
  assert.deepEqual(table.headers, ["Lifetime Loans", "Author"]);
  assert.deepEqual(table.rows, [[10, "Smith, John"]]);
});

test("buildCsvTable leaves blank cells undefined", () => {
  const table = buildCsvTable(
    { books: [{ ...book, Author: "" }] },
    [
      { key: "author", enabled: true },
      { key: "publishedDate", enabled: true },
    ],
    { dateModes: { created: "date", lastActivity: "date", published: "date" }, stripCallNumberLeadingText: true, includeLifetimeAverage: false, includeRecentAverage: false, flipAuthorName: false },
  );
  assert.equal(table.rows[0][0], undefined);
  assert.equal(table.rows[0][1], undefined);
});

const JSZip = require("jszip");
const xlsxTable = { headers: ["Loans", "Title"], rows: [[3, "Dune"], [undefined, "Emma"]] };

test("buildXlsxBase64 writes an Export sheet with numeric cells", async () => {
  const base64 = await buildXlsxBase64(xlsxTable, "Export");
  const workbook = XLSX.read(base64, { type: "base64" });
  assert.deepEqual(workbook.SheetNames, ["Export"]);
  const sheet = workbook.Sheets.Export;
  assert.equal(sheet.A2.v, 3);
  assert.equal(sheet.B2.v, "Dune");
  assert.equal(sheet.A3, undefined);
});

test("buildXlsxBase64 formats the data range as an Excel table", async () => {
  const base64 = await buildXlsxBase64(xlsxTable, "Export");
  const zip = await JSZip.loadAsync(base64, { base64: true });
  const table = await zip.file("xl/tables/table1.xml").async("string");
  assert.match(table, /ref="A1:B3"/);
  assert.match(table, /<tableColumn id="1" name="Loans"\/>/);
  assert.match(table, /<tableColumn id="2" name="Title"\/>/);
});

test("buildXlsxBase64 skips the table when headers are duplicated", async () => {
  const base64 = await buildXlsxBase64({ headers: ["Title", "Title"], rows: [["Dune", "Emma"]] }, "Export");
  const zip = await JSZip.loadAsync(base64, { base64: true });
  assert.equal(zip.file("xl/tables/table1.xml"), null);
});


const txtOptions = {
  dateModes: { created: "date", lastActivity: "date", published: "date" },
  stripCallNumberLeadingText: true,
  includeLifetimeAverage: false,
  includeRecentAverage: false,
  flipAuthorName: false,
};
const txtColumns = [{ key: "author", enabled: true }];
const txtCrop = {
  id: "crop-1",
  name: "Test",
  books: [{ Author: "Smith, John," }, { Author: "Ann\tLee\nX" }],
};

test("notes column exports a Notes header and quotes values containing commas and line breaks", () => {
  const notesCrop = {
    id: "crop-2",
    name: "Test",
    books: [{ Author: "Smith", notes: 'Checked, "spine" damaged\nre-shelve' }],
  };
  const csv = formatCropForCSV(notesCrop, [{ key: "notes", enabled: true }], txtOptions);
  assert.equal(csv, 'Notes\n"Checked, ""spine"" damaged\nre-shelve"\n');
});

test("txt export is tab-delimited with unquoted cells and the same columns as CSV", () => {
  const txt = formatCropForTxt(txtCrop, txtColumns, txtOptions);
  const csv = formatCropForCSV(txtCrop, txtColumns, txtOptions);
  assert.equal(txt, "Author\nSmith, John,\nAnn Lee X\n");
  assert.equal(csv.split("\n")[0], txt.split("\n")[0]);
});

const { formatCropAsPdfHtml } = require("./exportFormatters.ts");

const pdfCrop = {
  name: "Test crop",
  books: [
    { Title: "<b>Dune</b> & \"Co\"", Author: "Herbert, Frank", ISBN: "9780441013593", CoverURL: "https://example.com/dune.jpg" },
  ],
};
const pdfOptions = {
  showHeaderImage: false,
  showTitle: true,
  showSubtitle: true,
  showNumbers: true,
  showCoverImages: true,
  includeIsbn: true,
  includeLibraryFields: false,
  includeMetadata: false,
  showFoundBox: true,
  showNotFoundBox: true,
};

test("PDF worksheet escapes titles and includes found and not found boxes", () => {
  const html = formatCropAsPdfHtml(pdfCrop, pdfOptions);
  assert.ok(html.includes("&lt;b&gt;Dune&lt;/b&gt; &amp; &quot;Co&quot;"));
  assert.ok(!html.includes("<b>Dune</b>"));
  assert.ok(html.includes("Found"));
  assert.ok(html.includes("Not found"));
});

const galleryCrop = {
  name: "Test crop",
  books: Array.from({ length: 5 }, (_, i) => ({ ...pdfCrop.books[0], Title: `Book <${i + 1}>` })),
};
const galleryOptions = { ...pdfOptions, layout: "gallery", galleryColumns: 3 };

test("PDF gallery lays books out in full rows of the chosen width", () => {
  const html = formatCropAsPdfHtml(galleryCrop, galleryOptions);
  const rows = html.match(/<tr>.*<\/tr>/g);
  assert.equal(rows.length, 2);
  for (const row of rows) assert.equal(row.match(/<td>/g).length, 3);
  assert.ok(html.includes("5. Book &lt;5&gt;"));
  assert.equal(html.match(/ Not found</g).length, 5);
});

test("PDF gallery honours the include toggles", () => {
  const html = formatCropAsPdfHtml(galleryCrop, {
    ...galleryOptions,
    showCoverImages: false,
    showNumbers: false,
    showFoundBox: false,
    showNotFoundBox: false,
  });
  assert.ok(!html.includes("<img"));
  assert.ok(!html.includes("5. Book"));
  assert.ok(!html.includes("Found"));
  assert.ok(!html.includes("Not found"));
});

test("PDF worksheet omits cover images when disabled", () => {
  assert.ok(formatCropAsPdfHtml(pdfCrop, pdfOptions).includes("<img"));
  assert.ok(!formatCropAsPdfHtml(pdfCrop, { ...pdfOptions, showCoverImages: false }).includes("<img"));
});

test("PDF worksheet omits found and not found boxes when disabled", () => {
  const html = formatCropAsPdfHtml(pdfCrop, { ...pdfOptions, showFoundBox: false, showNotFoundBox: false });
  assert.ok(!html.includes("Found"));
  assert.ok(!html.includes("Not found"));
});
