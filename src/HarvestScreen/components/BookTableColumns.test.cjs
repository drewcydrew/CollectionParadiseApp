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
const { notesContainsQuery, normalizeVisibleTableColumns } = require("./BookTableColumns.ts");

test("notesContainsQuery matches case-insensitively on substrings", () => {
  assert.equal(notesContainsQuery("Check the spine label", "SPINE"), true);
  assert.equal(notesContainsQuery("Check the spine label", "missing"), false);
});

test("notesContainsQuery treats blank queries as no filter", () => {
  assert.equal(notesContainsQuery("anything", ""), true);
  assert.equal(notesContainsQuery("anything", "   "), true);
});

test("notesContainsQuery handles empty notes without throwing", () => {
  assert.equal(notesContainsQuery(undefined, "x"), false);
  assert.equal(notesContainsQuery("", "x"), false);
});

test("normalizeVisibleTableColumns maps legacy location key to item_status without duplicates", () => {
  assert.deepEqual(
    normalizeVisibleTableColumns(["title", "location", "item_status"]),
    ["title", "item_status"],
  );
});
