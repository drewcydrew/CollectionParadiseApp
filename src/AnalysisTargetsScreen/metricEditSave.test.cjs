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
const { getPairMetricValues, saveMetricChanges } = require("./metricEditSave.ts");

const data = {
  chartType: "healthyitems",
  byLibrary: [{
    libraryCode: "A",
    collections: [{
      collectionCode: "X",
      doa: { matchingItems: 1, totalItems: 10, createdMonths: 6, thresholdValue: 5 },
      dead: { matchingItems: 1, totalItems: 10, inactiveMonths: 12, thresholdValue: 10 },
      grubby: { matchingItems: 1, totalItems: 10, minCharges: 30, thresholdValue: 20 },
      age: { matchingItems: 1, totalItems: 10, createdMonths: 120 },
    }],
  }],
};

test("pair values read the value and target of every attribute", () => {
  assert.deepEqual(getPairMetricValues(data, "A", "X"), {
    doa: { value: 6, targetPercent: 5 },
    dead: { value: 12, targetPercent: 10 },
    grubby: { value: 30, targetPercent: 20 },
    age: { value: 120, targetPercent: null },
  });
});

test("pair values are empty for an unknown pair or missing data", () => {
  const empty = { value: null, targetPercent: null };
  assert.deepEqual(getPairMetricValues(data, "A", "Z").doa, empty);
  assert.deepEqual(getPairMetricValues(null, "A", "X").grubby, empty);
});

test("changes are saved in order and failures are reported without stopping the rest", async () => {
  const calls = [];
  const result = await saveMetricChanges(async (change) => {
    calls.push(change.metric);
    if (change.metric === "dead") throw new Error("HTTP 500");
  }, [
    { metric: "doa", value: 3 },
    { metric: "dead", value: 4, thresholdValue: 10 },
    { metric: "age", value: 5 },
  ]);
  assert.deepEqual(calls, ["doa", "dead", "age"]);
  assert.deepEqual(result.saved.map((change) => change.metric), ["doa", "age"]);
  assert.deepEqual(result.failed.map(({ change, message }) => [change.metric, change.thresholdValue, message]), [
    ["dead", 10, "HTTP 500"],
  ]);
});

test("no changes saves nothing", async () => {
  const result = await saveMetricChanges(async () => { throw new Error("unexpected"); }, []);
  assert.deepEqual(result, { saved: [], failed: [] });
});
