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
const {
  formatThresholdDate,
  fromDisplayValue,
  groupDistributionByYear,
  toDisplayValue,
  unitForMode,
} = require("./cropThresholdUnits.ts");

test("years display rounds down and stores whole years as months", () => {
  assert.equal(toDisplayValue(14, "years"), 1);
  assert.equal(toDisplayValue(24, "years"), 2);
  assert.equal(fromDisplayValue(2, "years"), 24);
  assert.equal(fromDisplayValue(-3, "years"), 0);
});

test("months and date modes keep the stored month value", () => {
  assert.equal(toDisplayValue(14, "months"), 14);
  assert.equal(fromDisplayValue(14.4, "date"), 14);
});

test("unit label switches to years only in years mode", () => {
  assert.equal(unitForMode("months old", "years"), "years old");
  assert.equal(unitForMode("months inactive", "years"), "years inactive");
  assert.equal(unitForMode("months old", "date"), "months old");
});

test("distribution groups month buckets into year buckets", () => {
  assert.deepEqual(
    groupDistributionByYear([
      [0, 2],
      [11, 3],
      [12, 4],
      [30, 1],
    ]),
    [
      [0, 5],
      [1, 4],
      [2, 1],
    ],
  );
});

test("date label uses the month-year of the threshold", () => {
  assert.equal(formatThresholdDate(3, new Date(2024, 5, 15)), "Mar 2024");
});
