const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  module._compile(compiled, filename);
};
const { mapDatabaseCropToCropType } = require("./cropdata.ts");

const download = (cultivation) =>
  mapDatabaseCropToCropType({ crop_id: "c", cultivation }).cultivation;

test("every kind of cultivation is kept when a crop is downloaded", () => {
  const anySearch = { version: 1, kind: "weeding-any", anyQuery: { filters: "grubby:20:,tooold:60:" } };
  assert.deepEqual(download(anySearch), anySearch);
  assert.deepEqual(download(JSON.stringify(anySearch)), anySearch);
  assert.deepEqual(download({ version: 1, query: {} }), { version: 1, query: {} });
  assert.deepEqual(download({ version: 1, kind: "target" }), { version: 1, kind: "target" });
  assert.equal(download({ version: 1, kind: "future" }), undefined);

  // App versions released before this kind kept only these, so they offer no refresh for it.
  const keptByEarlierVersions = Boolean(anySearch.query || anySearch.kind === "target");
  assert.equal(keptByEarlierVersions, false);
});
