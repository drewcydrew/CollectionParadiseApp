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
  mapBookToCropDataFormat,
  mapDatabaseCropToCropType,
} = require("./cropdata.ts");

const baseBook = {
  Title: "Title",
  Author: "Author",
  humeLibraryData: { item_barcode: "123" },
};

test("upload sends normalised health reasons in canonical order", () => {
  const payload = mapBookToCropDataFormat({
    ...baseBook,
    healthReasons: ["grubby", "doa", "grubby", "bogus"],
  }, "crop-1");

  assert.deepEqual(payload.health_reasons, ["doa", "grubby"]);
});

test("upload sends an empty array when a book has no health reasons", () => {
  const payload = mapBookToCropDataFormat(baseBook, "crop-1");

  assert.deepEqual(payload.health_reasons, []);
});

test("download maps health reasons from an array or a JSON string", () => {
  const fromArray = mapDatabaseCropToCropType(
    { crop_id: "c" },
    [{ item_barcode: "1", health_reasons: ["age", "dead", "nope"] }],
  );
  const fromString = mapDatabaseCropToCropType(
    { crop_id: "c" },
    [{ item_barcode: "2", health_reasons: '["doa"]' }],
  );

  assert.deepEqual(fromArray.books[0].healthReasons, ["dead", "age"]);
  assert.deepEqual(fromString.books[0].healthReasons, ["doa"]);
});

test("download leaves healthReasons unset for missing or malformed values", () => {
  const crop = mapDatabaseCropToCropType(
    { crop_id: "c" },
    [
      { item_barcode: "1", health_reasons: null },
      { item_barcode: "2", health_reasons: "not json" },
    ],
  );

  assert.equal(crop.books[0].healthReasons, undefined);
  assert.equal(crop.books[1].healthReasons, undefined);
});
