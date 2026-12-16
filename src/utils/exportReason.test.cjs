const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

require.extensions[".ts"] = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText, filename);
};

const {
  healthReasonText,
  popularReason,
  rankByValue,
  toDisplayedAverage,
  rangeText,
  cultivationReason,
} = require(path.join(__dirname, "exportReason.ts"));

test("health reasons are prefixed, ordered and labelled", () => {
  assert.equal(healthReasonText(["age", "grubby"]), "Health: Grubby; Old");
  assert.equal(healthReasonText(["doa", "bogus"]), "Health: DOA");
  assert.equal(healthReasonText([]), "");
  assert.equal(healthReasonText(undefined), "");
});

test("popularity reasons give the rank, average checkouts per copy and period", () => {
  assert.equal(
    popularReason("title", { months: 12, rank: 4, average: 14.5 }),
    "Popular title #4: 14.50 average checkouts per copy (12 months)",
  );
  assert.equal(
    popularReason("author", { months: "all", rank: 1, average: 3 }),
    "Popular author #1: 3.00 average checkouts per copy (all time)",
  );
  assert.equal(
    popularReason("title", { months: 12, rank: 2, average: 51.256, basis: "lifetime" }),
    "Popular title #2: 51.26 average checkouts per copy (lifetime)",
  );
  assert.equal(popularReason("title", { months: 1 }), "Popular title (1 month)");
  assert.equal(popularReason("author"), "Popular author");
});

test("rank by value puts the highest first and shares tied ranks", () => {
  const rows = [{ id: "a", n: 5 }, { id: "b", n: 20 }, { id: "c", n: 5 }, { id: "d", n: 1 }];
  const ranks = rankByValue(rows, (row) => row.n);
  assert.deepEqual(rows.map((row) => ranks.get(row)), [2, 1, 2, 4]);
});

test("averages that display the same rank the same", () => {
  const rows = [{ v: 14 / 3 }, { v: 4.6666 }, { v: 4.5 }];
  const ranks = rankByValue(rows, (row) => toDisplayedAverage(row.v));
  assert.deepEqual(rows.map((row) => ranks.get(row)), [1, 1, 3]);
});

test("ranges read as words", () => {
  assert.equal(rangeText("21", undefined, "checkouts"), "21 or more checkouts");
  assert.equal(rangeText("12", "24", "months inactive"), "12–24 months inactive");
  assert.equal(rangeText("0", "40", "checkouts"), "up to 40 checkouts");
  assert.equal(rangeText("0", "", "checkouts"), null);
});

test("weeding reasons give the crop type, filter and range", () => {
  assert.equal(
    cultivationReason({ cropType: "Weed", mode: "weeding", filterType: "grubby", threshold: "21" }),
    "Weed: Grubby, 21 or more checkouts",
  );
  assert.equal(
    cultivationReason({ cropType: "Weed", mode: "weeding", filterType: "dead", inactiveMonths: "12", maxWeedingInactiveMonths: "24" }),
    "Weed: Dead, 12–24 months inactive",
  );
  assert.equal(
    cultivationReason({ cropType: "Weed", mode: "weeding", filterType: "tooold", yearsOld: "60" }),
    "Weed: Too Old, 60 or more months old",
  );
  assert.equal(
    cultivationReason({ cropType: "Weed", mode: "weeding", filterType: "doa", createdYears: "18" }),
    "Weed: DOA, 18 or more months old",
  );
});

test("weeding reasons include statuses chosen in the Library & Collection panel", () => {
  const input = { cropType: "Weed", mode: "weeding", filterType: "grubby", statusType: ["available", "on-loan"] };
  assert.equal(
    cultivationReason({ ...input, threshold: "21" }),
    "Weed: Grubby, Available, On Loan, 21 or more checkouts",
  );
  assert.equal(cultivationReason({ ...input, statusType: [] }), "Weed: Grubby");
  assert.equal(
    cultivationReason({ ...input, cropType: "Display", author: "Lisa Jewell" }),
    'Display: author "Lisa Jewell"; Available, On Loan',
  );
});

test("status and transfer reasons list statuses and ranges", () => {
  assert.equal(
    cultivationReason({ cropType: "Status", mode: "find", statusType: ["missing", "intransit"], inactiveWeeks: "4" }),
    "Status: Missing, In Transit, 4 or more weeks inactive",
  );
  assert.equal(
    cultivationReason({ cropType: "Transfer", mode: "transfer", minCharges: "5", inactiveMonths: "12" }),
    "Transfer: 5 or more checkouts, 12 or more months inactive",
  );
  assert.equal(cultivationReason({ cropType: "Transfer", mode: "transfer" }), "Transfer");
});

test("display reasons describe the search, plus any weeding range that narrows it", () => {
  assert.equal(
    cultivationReason({ cropType: "Display", mode: "weeding", filterType: "grubby", threshold: "0", author: " Lisa Jewell " }),
    'Display: author "Lisa Jewell"',
  );
  assert.equal(
    cultivationReason({ cropType: "Display", mode: "weeding", filterType: "grubby", threshold: "21", subject: "cats" }),
    'Display: subject "cats"; Grubby, 21 or more checkouts',
  );
  assert.equal(
    cultivationReason({ cropType: "Display", mode: "weeding", filterType: "grubby", showTopItems: true, topItemsCount: 20 }),
    "Display: top 20 titles",
  );
});

test("weeding reasons list every filter, and display reasons only those that narrow", () => {
  const weedingFilters = [
    { type: "grubby", min: "20", max: "" },
    { type: "dead", min: "12", max: "24" },
    { type: "tooold", min: "0", max: "" },
  ];
  assert.equal(
    cultivationReason({ cropType: "Weed", mode: "weeding", weedingFilters, statusType: ["available"] }),
    "Weed: Grubby 20 or more checkouts, Dead 12–24 months inactive, Too Old, Available",
  );
  assert.equal(
    cultivationReason({ cropType: "Display", mode: "weeding", weedingFilters: [weedingFilters[0], weedingFilters[2]], author: "Lisa Jewell" }),
    'Display: author "Lisa Jewell"; Grubby, 20 or more checkouts',
  );
  // Dead on Arrival narrows the results even with no range set
  assert.equal(
    cultivationReason({ cropType: "Display", mode: "weeding", weedingFilters: [{ type: "doa", min: "0", max: "" }], author: "Lisa Jewell" }),
    'Display: author "Lisa Jewell"; DOA',
  );
});
