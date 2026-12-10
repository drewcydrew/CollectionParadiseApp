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
const { mapBookToGardenSyncFormat } = require("./gardendata.ts");

const rich = {
  Item_isbn: "9781234567890",
  Publisher: "Pub",
  Subjects: ["Crime", "Thriller"],
  Description: "A book",
  Page_Count: 320,
};

const baseBook = {
  Title: "Title",
  Author: "Author",
  humeLibraryData: { item_barcode: "123" },
};

test("upload sends the public data blob and keeps the isbn column", () => {
  const book = { ...baseBook, openLibraryData: rich };

  assert.deepEqual(mapBookToCropDataFormat(book, "c").public_data, rich);
  assert.equal(mapBookToCropDataFormat(book, "c").isbn, rich.Item_isbn);
  assert.deepEqual(mapBookToGardenSyncFormat(book).public_data, rich);
});

test("upload drops undefined values and sends null when there is nothing", () => {
  assert.deepEqual(
    mapBookToCropDataFormat(
      { ...baseBook, openLibraryData: { Item_isbn: "1", Publisher: undefined } },
      "c",
    ).public_data,
    { Item_isbn: "1" },
  );
  assert.equal(mapBookToCropDataFormat(baseBook, "c").public_data, null);
  assert.equal(
    mapBookToCropDataFormat({ ...baseBook, openLibraryData: {} }, "c").public_data,
    null,
  );
});

test("download maps public_data from an object or JSON string", () => {
  const crop = mapDatabaseCropToCropType({ crop_id: "c" }, [
    { item_barcode: "1", public_data: rich },
    { item_barcode: "2", public_data: JSON.stringify(rich) },
  ]);

  assert.deepEqual(crop.books[0].openLibraryData, rich);
  assert.deepEqual(crop.books[1].openLibraryData, rich);
});

test("download falls back to the isbn column when public_data is missing or invalid", () => {
  const crop = mapDatabaseCropToCropType({ crop_id: "c" }, [
    { item_barcode: "1", isbn: "111" },
    { item_barcode: "2", isbn: "222", public_data: "not json" },
    { item_barcode: "3", isbn: "333", public_data: [1, 2] },
    { item_barcode: "4" },
  ]);

  assert.deepEqual(crop.books[0].openLibraryData, { Item_isbn: "111" });
  assert.deepEqual(crop.books[1].openLibraryData, { Item_isbn: "222" });
  assert.deepEqual(crop.books[2].openLibraryData, { Item_isbn: "333" });
  assert.equal(crop.books[3].openLibraryData, undefined);
});

test("download fills a missing blob ISBN from the isbn column but keeps the blob's own", () => {
  const crop = mapDatabaseCropToCropType({ crop_id: "c" }, [
    { item_barcode: "1", isbn: "999", public_data: { Publisher: "Pub" } },
    { item_barcode: "2", isbn: "999", public_data: { Item_isbn: "111", Publisher: "Pub" } },
  ]);

  assert.deepEqual(crop.books[0].openLibraryData, { Publisher: "Pub", Item_isbn: "999" });
  assert.equal(crop.books[1].openLibraryData.Item_isbn, "111");
});

test("merge keeps local public data when the newer remote book only has an ISBN", () => {
  const local = { ...baseBook, openLibraryData: rich, lastEdited: "2024-01-01T00:00:00.000Z" };
  const remote = {
    ...baseBook,
    openLibraryData: { Item_isbn: "555" },
    lastEdited: "2024-02-01T00:00:00.000Z",
  };

  const { merged } = mergeBooksByLastEdited([local], [remote]);

  assert.deepEqual(merged[0].openLibraryData, { ...rich, Item_isbn: "555" });
});

test("merge takes remote public data when the newer local book has none", () => {
  const local = { ...baseBook, lastEdited: "2024-02-01T00:00:00.000Z" };
  const remote = { ...baseBook, openLibraryData: rich, lastEdited: "2024-01-01T00:00:00.000Z" };

  const { merged } = mergeBooksByLastEdited([local], [remote]);

  assert.deepEqual(merged[0].openLibraryData, rich);
});

test("merge keeps the winner's public data when both sides are rich", () => {
  const newer = { Item_isbn: "1", Publisher: "New" };
  const local = { ...baseBook, openLibraryData: rich, lastEdited: "2024-01-01T00:00:00.000Z" };
  const remote = { ...baseBook, openLibraryData: newer, lastEdited: "2024-02-01T00:00:00.000Z" };

  const { merged } = mergeBooksByLastEdited([local], [remote]);

  assert.deepEqual(merged[0].openLibraryData, newer);
});
