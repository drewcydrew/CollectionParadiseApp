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
const { buildNotesGrouping } = require("./notesChartGrouping.ts");

test("buildNotesGrouping merges case and whitespace variants", () => {
  const notes = ["Check  Spine", "check spine ", "CHECK SPINE"];
  const groupFor = buildNotesGrouping(notes);
  assert.equal(groupFor("check spine"), "Check Spine");
  assert.equal(groupFor("  CHECK   spine"), "Check Spine");
});

test("buildNotesGrouping labels blank notes without counting them", () => {
  const groupFor = buildNotesGrouping(["", "   ", undefined, "damaged"], 1);
  assert.equal(groupFor(undefined), "No notes");
  assert.equal(groupFor("   "), "No notes");
  assert.equal(groupFor("damaged"), "damaged");
});

test("buildNotesGrouping keeps the most common groups and buckets the rest into Other", () => {
  const notes = ["rare", "common", "common", "common", "second", "second"];
  const groupFor = buildNotesGrouping(notes, 2);
  assert.equal(groupFor("common"), "common");
  assert.equal(groupFor("second"), "second");
  assert.equal(groupFor("rare"), "Other");
  assert.equal(groupFor("never seen"), "Other");
});

test("buildNotesGrouping produces no Other bucket when groups fit the limit", () => {
  const groupFor = buildNotesGrouping(["a", "b"], 50);
  assert.equal(groupFor("a"), "a");
  assert.equal(groupFor("b"), "b");
});
