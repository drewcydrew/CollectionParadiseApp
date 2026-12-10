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
  buildAgeDateLabel,
  formatMonthsDuration,
  formatMonthYear,
  monthsAgoToDate,
} = require("./ageDateUtils.ts");

const now = new Date(2026, 4, 15);

test("formatMonthsDuration reports stored months as years and months", () => {
  assert.equal(formatMonthsDuration(60), "5 years");
  assert.equal(formatMonthsDuration(1), "1 month");
  assert.equal(formatMonthsDuration(14), "1 year 2 months");
  assert.equal(formatMonthsDuration(0), "0 months");
});

test("monthsAgoToDate and formatMonthYear map months ago to a calendar month", () => {
  assert.equal(formatMonthYear(monthsAgoToDate(60, now)), "May 2021");
  assert.equal(formatMonthYear(monthsAgoToDate(28, now)), "Jan 2024");
});

test("buildAgeDateLabel uses Older than for a min bound and Newer than for a max bound", () => {
  assert.equal(buildAgeDateLabel("Age: ", "Age: Any age", 28, 0, now), "Age: Older than Jan 2024");
  assert.equal(buildAgeDateLabel("Age: ", "Age: Any age", 0, 28, now), "Age: Newer than Jan 2024");
  assert.equal(buildAgeDateLabel("Age: ", "Age: Any age", 0, 0, now), "Age: Any age");
});

test("buildAgeDateLabel orders a range from the newer date to the older date", () => {
  assert.equal(
    buildAgeDateLabel("Age: ", "Age: Any age", 60, 12, now),
    "Age: Between May 2025 and May 2021",
  );
});
