const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 },
  }).outputText;
  module._compile(compiled, filename);
};
const { formatOnlyCopy } = require("./bookExportFields.ts");

const presence = (copies) => ({
  availability: [{ libraryCode: "HUME", available: copies, onLoan: 0 }],
  checkoutHistory: [],
});

test("Only Copy is derived from title presence when a single copy is held", () => {
  assert.equal(formatOnlyCopy({ titlePresence: presence(1) }), "Yes");
  assert.equal(formatOnlyCopy({ titlePresence: presence(3) }), "No");
});

test("Only Copy ignores a stale local flag when title presence is loaded", () => {
  assert.equal(formatOnlyCopy({ titlePresence: presence(3), isOnlyCopy: true }), "No");
});

test("Only Copy falls back to the local flag, then Unknown", () => {
  assert.equal(formatOnlyCopy({ isOnlyCopy: false }), "No");
  assert.equal(formatOnlyCopy({}), "Unknown");
});
