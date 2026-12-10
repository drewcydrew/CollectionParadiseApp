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
const { getDefaultVisibleLimit } = require("./legendDefaults.ts");

test("title charts select up to 100 legend items by default", () => {
  assert.equal(getDefaultVisibleLimit("Top Titles"), 100);
  assert.equal(getDefaultVisibleLimit(" top titles "), 100);
  assert.equal(getDefaultVisibleLimit("Top Authors"), 100);
});

test("other charts keep the 20 item default", () => {
  assert.equal(getDefaultVisibleLimit("Collection"), 20);
  assert.equal(getDefaultVisibleLimit(undefined), 20);
});
