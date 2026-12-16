const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  module._compile(compiled, filename);
};
const { buildSearchResultsCsv, buildSummary } = require("./cultivateUtils");

test("escapes commas, quotes and newlines in CSV fields", () => {
  const csv = buildSearchResultsCsv([
    {
      Title: 'Say "hi", friend\nagain /',
      Author: "Smith, John",
      humeLibraryData: { item_barcode: "33065000000001", item_status: "hold" },
    },
  ]);

  assert.equal(
    csv,
    'Title,Author,Status,Last Activity,Barcode\r\n"Say ""hi"", friend\nagain",John Smith,Hold,,33065000000001\r\n',
  );
});

test("orders rows by last activity newest first with undated rows last", () => {
  const csv = buildSearchResultsCsv([
    { Title: "Undated", Author: "A", humeLibraryData: {} },
    {
      Title: "Older",
      Author: "A",
      humeLibraryData: { item_last_activity_date: "2026-01-02T10:00:00" },
    },
    {
      Title: "Newer",
      Author: "A",
      humeLibraryData: { item_last_activity_date: "2026-11-26T10:00:00" },
    },
    { Title: "Also undated", Author: "A", humeLibraryData: {} },
  ]);

  const titles = csv
    .trimEnd()
    .split("\r\n")
    .slice(1)
    .map((line) => line.split(",")[0]);
  assert.deepEqual(titles, ["Newer", "Older", "Undated", "Also undated"]);
});

test("maps on-loan items and formats activity as an ISO date", () => {
  const csv = buildSearchResultsCsv([
    {
      Title: "Loaned Book /",
      Author: "Child, Julia",
      isOnLoan: true,
      humeLibraryData: {
        item_status: "on loan",
        item_last_activity_date: "2026-11-26T10:00:00",
      },
    },
  ]);

  assert.equal(
    csv.split("\r\n")[1],
    "Loaned Book,Julia Child,On Loan,2026-11-26,",
  );
});

test("appends detail columns when requested, leaving the default output unchanged", () => {
  const book = {
    Title: "Detailed /",
    Author: "Smith, John",
    isOnLoan: false,
    openLibraryData: {
      Item_isbn: "9781234567890",
    },
    humeLibraryData: {
      item_barcode: "1",
      item_call_number: "F 641.5941 BLUM",
      total_charges: 7,
      item_status: "available",
    },
    titlePresence: {
      availability: [
        { libraryCode: "HUME", available: 1, onLoan: 0 },
        { libraryCode: "EMPTY", available: 0, onLoan: 0 },
      ],
      checkoutHistory: [{ count: 1, location: "Main" }],
    },
  };

  assert.equal(
    buildSearchResultsCsv([book], { includeDetails: true }),
    'Title,Author,Status,Last Activity,Barcode,Call Number,ISBN,Loans,Is On Loan,Available At,Previously At\r\n' +
      'Detailed,John Smith,Available,,1,641.5941 BLUM,9781234567890,7,No,HUME,Main\r\n',
  );
  assert.equal(
    buildSearchResultsCsv([book]).split("\r\n")[0],
    "Title,Author,Status,Last Activity,Barcode",
  );
});

test("adds a Reason column when a reason is given", () => {
  const csv = buildSearchResultsCsv(
    [{ Title: "Book", Author: "A", humeLibraryData: { item_barcode: "1" } }],
    { reason: (item) => `Weed: Grubby, 21 or more checkouts (${item.Title})` },
  );
  assert.equal(
    csv,
    'Title,Author,Status,Last Activity,Barcode,Reason\r\nBook,A,Available,,1,"Weed: Grubby, 21 or more checkouts (Book)"\r\n',
  );
});

test("cultivation summaries name the chosen statuses in every mode", () => {
  assert.equal(
    buildSummary({ mode: "weeding", filterType: "grubby", threshold: "20", statusType: ["available"] }),
    "Grubby — Available — ≥20 checkouts",
  );
  assert.equal(buildSummary({ mode: "weeding", filterType: "grubby", statusType: [] }), "Grubby");
  assert.equal(
    buildSummary({ mode: "transfer", minCharges: "5", statusType: ["on-loan", "holds"] }),
    "On Loan, On Hold — ≥5 charges",
  );
  assert.equal(buildSummary({ mode: "find" }), "Missing");
  assert.equal(buildSummary({ mode: "find", statusType: "lost" }), "Lost");
});

test("summaries list every weeding filter with a range", () => {
  const weedingFilters = [
    { type: "grubby", min: "20", max: "" },
    { type: "tooold", min: "60", max: "120" },
    { type: "dead", min: "0", max: "" },
  ];
  assert.equal(
    buildSummary({ mode: "weeding", weedingFilters, statusType: ["available"] }),
    "Grubby ≥20 checkouts + Too Old 60–120 mo — Available",
  );
  assert.equal(
    buildSummary({ mode: "weeding", weedingFilters, weedingMatch: "any", statusType: ["available"] }),
    "Grubby ≥20 checkouts or Too Old 60–120 mo — Available",
  );
  // One filter reads the same in the current and the single-filter format
  assert.equal(
    buildSummary({ mode: "weeding", weedingFilters: [weedingFilters[0]] }),
    buildSummary({ mode: "weeding", filterType: "grubby", threshold: "20" }),
  );
  assert.equal(buildSummary({ mode: "weeding", weedingFilters: [], statusType: ["lost"] }), "Lost");
});
