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
const { getDistributionTotal, getTargetOutcome } = require("./metricTargetOutcome.ts");

test("the distribution total sums the bar counts and ignores invalid ones", () => {
  assert.equal(getDistributionTotal([[0, 50], [10, 30], [20, 15], [30, 5]]), 100);
  assert.equal(getDistributionTotal([]), 0);
  assert.equal(getDistributionTotal([[1, 4], [2, Number.NaN], [3, -2], [4, 1]]), 5);
});

const distribution = [[0, 50], [10, 30], [20, 15], [30, 5]];

test("counts items at or above the metric value", () => {
  const outcome = getTargetOutcome({ distribution, totalCount: 100, metricValue: 20, targetPercent: 30 });
  assert.equal(outcome.unhealthyCount, 20);
  assert.equal(outcome.unhealthyPercent, 20);
  assert.equal(outcome.allowedCount, 30);
  assert.equal(outcome.met, true);
  assert.equal(outcome.overBy, 0);
});

test("reports how far over the allowance a metric value is", () => {
  const outcome = getTargetOutcome({ distribution, totalCount: 100, metricValue: 10, targetPercent: 10 });
  assert.equal(outcome.unhealthyCount, 50);
  assert.equal(outcome.met, false);
  assert.equal(outcome.overBy, 40);
  assert.equal(outcome.minValueToMeet, 30);
});

test("target is met exactly at the allowance and not met just over it", () => {
  assert.equal(getTargetOutcome({ distribution, totalCount: 100, metricValue: 30, targetPercent: 5 }).met, true);
  assert.equal(getTargetOutcome({ distribution, totalCount: 100, metricValue: 30, targetPercent: 4 }).met, false);
});

test("an unset target has no verdict", () => {
  const outcome = getTargetOutcome({ distribution, totalCount: 100, metricValue: 20, targetPercent: null });
  assert.equal(outcome.met, null);
  assert.equal(outcome.allowedCount, null);
  assert.equal(outcome.unhealthyCount, 20);
});
