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
const { moveCsvColumn, createDefaultCsvColumns, normalizeCsvColumns, CSV_COLUMN_KEYS } = require("./csvColumnKeys.ts");

const keys = (columns) => columns.map((column) => column.key);
const columns = ["a", "b", "c", "d"].map((key) => ({ key, enabled: true }));

test("moves a column forward and backward", () => {
  assert.deepEqual(keys(moveCsvColumn(columns, 0, 2)), ["b", "c", "a", "d"]);
  assert.deepEqual(keys(moveCsvColumn(columns, 3, 1)), ["a", "d", "b", "c"]);
});

test("keeps enabled state with the moved column", () => {
  const disabled = [{ key: "a", enabled: false }, { key: "b", enabled: true }];
  assert.deepEqual(moveCsvColumn(disabled, 0, 1), [
    { key: "b", enabled: true },
    { key: "a", enabled: false },
  ]);
});

test("returns the same array for no-op and out-of-range moves", () => {
  assert.equal(moveCsvColumn(columns, 1, 1), columns);
  assert.equal(moveCsvColumn(columns, -1, 0), columns);
  assert.equal(moveCsvColumn(columns, 0, 4), columns);
});

test("default columns follow the screenshot order with the screenshot's enabled set", () => {
  const defaults = createDefaultCsvColumns();
  assert.deepEqual(keys(defaults), CSV_COLUMN_KEYS);
  assert.deepEqual(
    defaults.filter((column) => column.enabled).map((column) => column.key),
    [
      "includeCollection",
      "includeCallNumber",
      "author",
      "title",
      "includeBarcode",
      "includeCreatedDate",
      "includeOnlyCopy",
      "includeLoans",
      "includeLastActivity",
    ],
  );
});

test("normalising an empty list yields the defaults", () => {
  assert.deepEqual(normalizeCsvColumns([]), createDefaultCsvColumns());
});

test("saved preferences from before notes existed get notes appended and disabled", () => {
  const saved = CSV_COLUMN_KEYS.filter((key) => key !== "notes").map((key) => ({ key, enabled: true }));
  const normalised = normalizeCsvColumns(saved);
  assert.deepEqual(normalised[normalised.length - 1], { key: "notes", enabled: false });
  assert.equal(normalised.length, CSV_COLUMN_KEYS.length);
});

