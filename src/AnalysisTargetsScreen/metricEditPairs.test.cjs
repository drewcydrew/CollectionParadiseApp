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
  diffPairEdits,
  getBatchPairs,
  getCollectionOptions,
  getLibraryOptions,
  getShownPairs,
  getTargetedBatch,
  combineStatistics,
  pairKey,
} = require("./metricEditPairs.ts");

const data = {
  chartType: "healthyitems",
  byLibrary: [
    { libraryCode: "A", collections: [{ collectionCode: "X" }, { collectionCode: "Y" }] },
    { libraryCode: "B", collections: [{ collectionCode: "X" }] },
    { libraryCode: "C", collections: [{ collectionCode: "Z" }] },
  ],
};

test("shown pairs follow display order and only include pairs that exist", () => {
  const pairs = getShownPairs(data, ["B", "A"], ["Y", "X"]);
  assert.deepEqual(pairs.map((pair) => `${pair.libraryCode}/${pair.collectionCode}`), ["B/X", "A/Y", "A/X"]);
});

test("hidden libraries and collections are not offered, but the opening pair always is", () => {
  const pairs = getShownPairs(data, ["A"], ["X"]);
  assert.deepEqual(pairs.map((pair) => pair.collectionCode), ["X"]);
  const withOpening = getShownPairs(data, ["A"], ["X"], { libraryCode: "C", collectionCode: "Z" });
  assert.deepEqual(withOpening.map((pair) => `${pair.libraryCode}/${pair.collectionCode}`), ["A/X", "C/Z"]);
  assert.deepEqual(getShownPairs(null, ["A"], ["X"]), []);
});

test("dropdown options narrow to pairs that exist", () => {
  const pairs = getShownPairs(data, ["A", "B", "C"], ["X", "Y", "Z"]);
  assert.deepEqual(getLibraryOptions(pairs, "X", "A"), ["A", "B"]);
  assert.deepEqual(getLibraryOptions(pairs, "Y", "A"), ["A"]);
  assert.deepEqual(getCollectionOptions(pairs, "A", "X"), ["X", "Y"]);
  assert.deepEqual(getCollectionOptions(pairs, "C", "Z"), ["Z"]);
  assert.deepEqual(getLibraryOptions([], "X", "A"), ["A"]);
});

const baseline = (value, targetPercent) => ({ value, targetPercent });
const baselines = {
  [pairKey("A", "X")]: { doa: baseline(3, 5), dead: baseline(12, 10), grubby: baseline(null, null), age: baseline(36, 20) },
  [pairKey("B", "X")]: { doa: baseline(6, 5), dead: baseline(24, 10), grubby: baseline(30, 10), age: baseline(60, 20) },
};
const edit = (value, targetText) => ({ value, targetText });

test("a batch is every existing pair in the selected libraries and collections, plus the pair being edited", () => {
  const pairs = getShownPairs(data, ["A", "B", "C"], ["X", "Y", "Z"]);
  const batch = getBatchPairs(pairs, ["A", "B"], ["X"], { libraryCode: "A", collectionCode: "X" });
  assert.deepEqual(batch.map((pair) => `${pair.libraryCode}/${pair.collectionCode}`), ["A/X", "B/X"]);
  const withEnsure = getBatchPairs(pairs, ["C"], ["Y"], { libraryCode: "A", collectionCode: "X" });
  assert.deepEqual(withEnsure.map((pair) => `${pair.libraryCode}/${pair.collectionCode}`), ["A/X"]);
});

test("changes list only what differs from each pair's saved values, grouped by pair", () => {
  const { changes, invalid } = diffPairEdits({
    [pairKey("B", "X")]: { pair: { libraryCode: "B", collectionCode: "X" }, metrics: { dead: edit(24, "10"), doa: edit(6, "50") } },
    [pairKey("A", "X")]: { pair: { libraryCode: "A", collectionCode: "X" }, metrics: { age: edit(40, ""), grubby: edit(10, "") } },
  }, baselines);
  assert.equal(invalid, false);
  assert.deepEqual(changes, [
    { libraryCode: "B", collectionCode: "X", metric: "doa", value: 6, thresholdValue: 50 },
    { libraryCode: "A", collectionCode: "X", metric: "grubby", value: 10 },
    { libraryCode: "A", collectionCode: "X", metric: "age", value: 40 },
  ]);
});

test("an unchanged edit is not saved and an invalid target blocks the whole set", () => {
  const unchanged = diffPairEdits({
    [pairKey("A", "X")]: { pair: { libraryCode: "A", collectionCode: "X" }, metrics: { doa: edit(3, "5") } },
  }, baselines);
  assert.deepEqual(unchanged, { changes: [], invalid: false });
  const invalid = diffPairEdits({
    [pairKey("A", "X")]: { pair: { libraryCode: "A", collectionCode: "X" }, metrics: { doa: edit(4, "0"), dead: edit(13, "") } },
  }, baselines);
  assert.equal(invalid.invalid, true);
  assert.deepEqual(invalid.changes.map((change) => change.metric), ["dead"]);
});

test("the targeted batch uses the targeted sides, and a side with nothing targeted covers every shown item", () => {
  const targeted = getTargetedBatch(data, ["A", "B", "C"], ["X", "Y", "Z"], ["A", "B"], ["X"]);
  assert.deepEqual(targeted.batch, { libraries: ["A", "B"], collections: ["X"] });
  assert.deepEqual(targeted.pairs.map((pair) => `${pair.libraryCode}/${pair.collectionCode}`), ["A/X", "B/X"]);
  const libraryOnly = getTargetedBatch(data, ["A", "B", "C"], ["X", "Y", "Z"], ["C"], []);
  assert.deepEqual(libraryOnly.batch, { libraries: ["C"], collections: ["Z"] });
  assert.equal(getTargetedBatch(data, ["A"], ["X"], ["C"], ["X"]), null);
});

test("combined statistics sum counts and distributions per value and widen the ranges", () => {
  const combined = combineStatistics([
    { count: 3, min_age: 1, max_age: 9, min_age_months: null, max_age_months: null, min_charges: 0, max_charges: 4, min_inactive_months: 2, max_inactive_months: 8, age_distribution: [], doa_distribution: [], charges_distribution: [[1, 2], [3, 1]], inactivity_distribution: [[2, 3]] },
    { count: 2, min_age: 4, max_age: 20, min_age_months: null, max_age_months: null, min_charges: 1, max_charges: 6, min_inactive_months: 5, max_inactive_months: 30, age_distribution: [], doa_distribution: [], charges_distribution: [[3, 2]], inactivity_distribution: [[2, 1], [9, 1]] },
  ]);
  assert.equal(combined.count, 5);
  assert.deepEqual(combined.charges_distribution, [[1, 2], [3, 3]]);
  assert.deepEqual(combined.inactivity_distribution, [[2, 4], [9, 1]]);
  assert.equal(combined.min_age, 1);
  assert.equal(combined.max_age, 20);
  assert.equal(combined.max_inactive_months, 30);
  assert.equal(combined.doa_months_distribution, undefined);
});
