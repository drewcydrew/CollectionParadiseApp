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
const { unpackBarcodes } = require("./barcodeList.ts");

test("unpackBarcodes returns the barcodes as trimmed strings", () => {
  assert.deepEqual(unpackBarcodes(["31001", " 31002 ", 31003]), [
    "31001",
    "31002",
    "31003",
  ]);
});

test("unpackBarcodes drops empty entries", () => {
  assert.deepEqual(unpackBarcodes(["31001", "", "  ", null]), ["31001"]);
});

test("unpackBarcodes returns an empty list when barcodes are missing", () => {
  assert.deepEqual(unpackBarcodes(undefined), []);
  assert.deepEqual(unpackBarcodes("31001"), []);
});
