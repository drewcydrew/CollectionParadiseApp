const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  // ES2017 target so Map/Set iterator spreads in cropdata.ts run as written.
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 },
  }).outputText;
  module._compile(compiled, filename);
};
const {
  mapBookToCropDataFormat,
  mapDatabaseCropToCropType,
  mergeBooksByLastEdited,
} = require("./cropdata.ts");

const titlePresence = {
  availability: [{ libraryCode: "HUME", available: 1, onLoan: 0 }],
  checkoutHistory: [{ location: "Hume Central", count: 4 }],
};

const baseBook = {
  Title: "Title",
  Author: "Author",
  humeLibraryData: { item_barcode: "123" },
};

test("upload sends titlePresence as title_presence, or null when absent", () => {
  assert.deepEqual(
    mapBookToCropDataFormat({ ...baseBook, titlePresence }, "crop-1").title_presence,
    titlePresence,
  );
  assert.equal(mapBookToCropDataFormat(baseBook, "crop-1").title_presence, null);
});

test("download maps title_presence from an object or a JSON string", () => {
  const crop = mapDatabaseCropToCropType({ crop_id: "c" }, [
    { item_barcode: "1", title_presence: titlePresence },
    { item_barcode: "2", title_presence: JSON.stringify(titlePresence) },
  ]);

  assert.deepEqual(crop.books[0].titlePresence, titlePresence);
  assert.deepEqual(crop.books[1].titlePresence, titlePresence);
});

test("download leaves titlePresence unset for null or malformed values", () => {
  const crop = mapDatabaseCropToCropType({ crop_id: "c" }, [
    { item_barcode: "1", title_presence: null },
    { item_barcode: "2", title_presence: "not json" },
  ]);

  assert.equal(crop.books[0].titlePresence, undefined);
  assert.equal(crop.books[1].titlePresence, undefined);
});

test("merge keeps local titlePresence when the newer remote book has none", () => {
  const local = { ...baseBook, titlePresence, lastEdited: "2024-01-01T00:00:00.000Z" };
  const remote = { ...baseBook, lastEdited: "2024-02-01T00:00:00.000Z" };

  const { merged } = mergeBooksByLastEdited([local], [remote]);

  assert.deepEqual(merged[0].titlePresence, titlePresence);
});
