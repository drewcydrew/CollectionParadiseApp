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
const { formatRecentLoans, formatLifetimeLoans, formatLifetimeAverage, formatRecentAverage } = require("./bookExportFields.ts");

const now = new Date(2024, 5, 15);
const book = (checkoutHistory, legacy) => ({
  checkoutHistory,
  humeLibraryData: { item_legacy_total_charges: legacy },
});

test("recent loans sum the current month and the 23 before it by default", () => {
  const history = [
    { month: "2023-07", count: 2 },
    { month: "2024-06", count: 3 },
    { month: "2024-06", count: 1, location: "Other" },
  ];
  assert.equal(formatRecentLoans(book(history), now), "6");
});

test("recent loans exclude months before the chosen window", () => {
  const history = [
    { month: "2023-06", count: 9 },
    { month: "2023-07", count: 1 },
  ];
  assert.equal(formatRecentLoans(book(history), now, 12), "1");
});

test("recent loans honour a custom window length", () => {
  const history = [
    { month: "2022-07", count: 4 },
    { month: "2023-07", count: 1 },
    { month: "2024-06", count: 2 },
  ];
  assert.equal(formatRecentLoans(book(history), now), "7");
  assert.equal(formatRecentLoans(book(history), now, 12), "3");
});

test("recent loans are blank without monthly history", () => {
  assert.equal(formatRecentLoans(book(undefined), now), "");
  assert.equal(formatRecentLoans(book([]), now), "");
});

test("recent loans show zero when history exists but nothing falls in the window", () => {
  assert.equal(formatRecentLoans(book([{ month: "2020-01", count: 4 }]), now), "0");
});

test("lifetime loans use the legacy total and stay blank when missing", () => {
  assert.equal(formatLifetimeLoans(book(undefined, 42)), "42");
  assert.equal(formatLifetimeLoans(book(undefined, undefined)), "");
});

const withCreated = (checkoutHistory, legacy, created) => ({
  checkoutHistory,
  humeLibraryData: { item_legacy_total_charges: legacy, item_created_date: created },
});

test("lifetime average divides legacy loans by item age in years", () => {
  const created = new Date(2022, 5, 15).toISOString();
  assert.equal(formatLifetimeAverage(withCreated(undefined, 40, created), now), "19.99");
});

test("lifetime average is blank without a created date", () => {
  assert.equal(formatLifetimeAverage(withCreated(undefined, 40, undefined), now), "");
});

test("recent average divides by a full year for an old item", () => {
  const history = [{ month: "2024-06", count: 3 }, { month: "2023-07", count: 3 }];
  const created = new Date(2022, 0, 1).toISOString();
  assert.equal(formatRecentAverage(withCreated(history, 0, created), now), "6.00");
});

test("recent average divides by the months a young item has existed", () => {
  const history = [{ month: "2024-05", count: 2 }, { month: "2024-06", count: 2 }];
  const created = new Date(2024, 2, 10).toISOString();
  assert.equal(formatRecentAverage(withCreated(history, 0, created), now), "24.00");
});

test("recent average is capped by the earliest history month when it is later than created", () => {
  const history = [{ month: "2024-06", count: 1 }];
  const created = new Date(2022, 0, 1).toISOString();
  assert.equal(formatRecentAverage(withCreated(history, 0, created), now), "12.00");
});

test("recent average is blank without monthly history", () => {
  assert.equal(formatRecentAverage(withCreated(undefined, 0, new Date(2022, 0, 1).toISOString()), now), "");
});
