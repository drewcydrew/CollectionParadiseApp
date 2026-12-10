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
const { stripLeadingCallNumberText } = require("./callNumber.ts");

test("removes text before the first digit", () => {
  assert.equal(stripLeadingCallNumberText("F 641.5941 BLUM"), "641.5941 BLUM");
  assert.equal(stripLeadingCallNumberText("REF 920 SMI"), "920 SMI");
});

test("leaves values without leading text unchanged", () => {
  assert.equal(stripLeadingCallNumberText("641.5941 BLUM"), "641.5941 BLUM");
  assert.equal(stripLeadingCallNumberText("FICTION"), "FICTION");
  assert.equal(stripLeadingCallNumberText(""), "");
  assert.equal(stripLeadingCallNumberText(undefined), undefined);
});
