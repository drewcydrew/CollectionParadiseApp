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
const { formatDateValue } = require("./dateFormatting.ts");

const now = new Date(2024, 0, 31);

test("date mode keeps the calendar day of an ISO timestamp", () => {
  assert.equal(formatDateValue("2019-03-05T10:20:00Z", "date", now), "2019-03-05");
});

test("date mode returns partial dates unchanged", () => {
  assert.equal(formatDateValue("2019", "date", now), "2019");
});

test("days since counts whole days to now", () => {
  assert.equal(formatDateValue("2024-01-01", "days", now), "30");
});

test("years since is days divided by 365.25, to one decimal", () => {
  assert.equal(formatDateValue("2019-01-31", "years", now), "5.0");
});

test("months since is days divided by an average month, to one decimal", () => {
  assert.equal(formatDateValue("2023-12-01", "months", now), "2.0");
});

test("a bare year is measured from 1 January", () => {
  assert.equal(formatDateValue("2023", "days", now), "395");
});

test("missing or unreadable values are blank in duration modes", () => {
  assert.equal(formatDateValue(undefined, "years", now), "");
  assert.equal(formatDateValue("not a date", "days", now), "");
});
