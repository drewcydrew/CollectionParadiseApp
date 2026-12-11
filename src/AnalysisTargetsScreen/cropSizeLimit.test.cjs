const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

require.extensions[".ts"] = (module, filename) => {
  const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  module._compile(compiled, filename);
};
const {
  MAX_SUMMARY_CROP_ITEMS,
  estimateCropSize,
  getCropLimitReason,
} = require("./cropSizeLimit.ts");

const metric = (matchingItems) => ({ matchingItems, totalItems: 5000 });
const row = (collectionCode, combinations, perMetric = {}) => ({
  collectionCode,
  metricCombinations: combinations,
  ...Object.fromEntries(Object.entries(perMetric).map(([key, count]) => [key, metric(count)])),
});
const data = {
  chartType: "healthyitems",
  byLibrary: [
    {
      libraryCode: "A",
      collections: [
        row("X", [{ count: 300, metrics: ["doa"] }, { count: 200, metrics: ["doa", "dead"] }, { count: 100, metrics: ["age"] }]),
        row("Y", [{ count: 50, metrics: ["grubby"] }]),
      ],
    },
    { libraryCode: "B", collections: [row("X", [{ count: 1000, metrics: ["dead"] }])] },
  ],
};

test("items matching several selected attributes are counted once", () => {
  assert.equal(estimateCropSize(data, ["doa", "dead"], { libraries: ["A"], collections: ["X"] }), 500);
  assert.equal(estimateCropSize(data, ["doa"], { libraries: ["A"], collections: ["X"] }), 500);
  assert.equal(estimateCropSize(data, ["age"], { libraries: ["A"], collections: ["X"] }), 100);
});

test("libraries and collections narrow the estimate and undefined means all", () => {
  assert.equal(estimateCropSize(data, ["doa", "dead", "age", "grubby"]), 1650);
  assert.equal(estimateCropSize(data, ["dead"], { collections: ["X"] }), 1200);
  assert.equal(estimateCropSize(data, ["dead"], { libraries: ["B"] }), 1000);
  assert.equal(estimateCropSize(data, ["dead"], { libraries: ["Z"] }), 0);
});

test("rows without combination data fall back to the largest selected attribute", () => {
  const fallback = {
    chartType: "healthyitems",
    byLibrary: [{ libraryCode: "A", collections: [{ collectionCode: "X", doa: metric(40), dead: metric(70) }] }],
  };
  assert.equal(estimateCropSize(fallback, ["doa", "dead"]), 70);
  assert.equal(estimateCropSize(fallback, ["age"]), 0);
});

test("missing data or attributes give no estimate", () => {
  assert.equal(estimateCropSize(null, ["doa"]), null);
  assert.equal(estimateCropSize(data, []), null);
});

test("a crop is blocked only above the limit", () => {
  assert.equal(MAX_SUMMARY_CROP_ITEMS, 2000);
  assert.equal(getCropLimitReason(null), null);
  assert.equal(getCropLimitReason(2000), null);
  assert.match(getCropLimitReason(2001), /Too many items to crop \(2,001\)\. Crops are limited to 2,000/);
});

test("export limits allow up to 50,000 items and explain crop-only limits", () => {
  const { MAX_EXPORT_ITEMS, getExportLimitReason, getCropOnlyLimitNote } = require("./cropSizeLimit.ts");
  assert.equal(MAX_EXPORT_ITEMS, 50000);
  assert.equal(getExportLimitReason(50000), null);
  assert.equal(getExportLimitReason(null), null);
  assert.match(getExportLimitReason(50001), /Too many items to export \(50,001\)\. Exports are limited to 50,000/);
  assert.equal(getCropOnlyLimitNote(MAX_SUMMARY_CROP_ITEMS), null);
  assert.match(getCropOnlyLimitNote(7400), /Crops are limited to 2,000 items \(this selection has about 7,400\)\. Save it as a spreadsheet instead\./);
});
