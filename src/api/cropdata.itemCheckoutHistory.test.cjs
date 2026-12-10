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

const months = [
  { month: "2024-01", count: 5, charges: 4, renewals: 1, location: "Hume Central" },
  { month: "2024-02", count: 3 },
];

const baseBook = {
  Title: "Title",
  Author: "Author",
  humeLibraryData: { item_barcode: "123" },
};

test("upload sends item history as a tagged title_checkout_history blob", () => {
  const book = { ...baseBook, checkoutHistory: months };

  assert.deepEqual(mapBookToCropDataFormat(book, "crop-1").title_checkout_history, {
    kind: "item",
    months,
  });
  assert.deepEqual(mapBookToGardenSyncFormat(book).title_checkout_history, {
    kind: "item",
    months,
  });
});

test("upload keeps an empty item history and sends null when never loaded", () => {
  assert.deepEqual(
    mapBookToCropDataFormat({ ...baseBook, checkoutHistory: [] }, "crop-1").title_checkout_history,
    { kind: "item", months: [] },
  );
  assert.equal(mapBookToCropDataFormat(baseBook, "crop-1").title_checkout_history, null);
});

test("upload does not send title or author history", () => {
  const book = {
    ...baseBook,
    titleCheckoutHistory: months,
    titleCheckoutTotalItems: 3,
    authorCheckoutHistory: months,
  };

  assert.equal(mapBookToCropDataFormat(book, "crop-1").title_checkout_history, null);
});

test("download maps a tagged blob from an object or a JSON string", () => {
  const stored = { kind: "item", months };
  const crop = mapDatabaseCropToCropType({ crop_id: "c" }, [
    { item_barcode: "1", title_checkout_history: stored },
    { item_barcode: "2", title_checkout_history: JSON.stringify(stored) },
  ]);

  assert.deepEqual(crop.books[0].checkoutHistory, months);
  assert.deepEqual(crop.books[1].checkoutHistory, months);
  assert.equal(crop.books[0].titleCheckoutHistory, undefined);
});

test("download ignores untagged, title-style, null and malformed blobs", () => {
  const crop = mapDatabaseCropToCropType({ crop_id: "c" }, [
    { item_barcode: "1", title_checkout_history: null },
    { item_barcode: "2", title_checkout_history: "not json" },
    { item_barcode: "3", title_checkout_history: { months, totalItems: 4 } },
    { item_barcode: "4", title_checkout_history: months },
    { item_barcode: "5", title_checkout_history: { kind: "item" } },
  ]);

  for (const book of crop.books) {
    assert.equal(book.checkoutHistory, undefined);
    assert.equal(book.titleCheckoutHistory, undefined);
  }
});

test("merge keeps local item history when the newer remote book has none", () => {
  const local = { ...baseBook, checkoutHistory: months, lastEdited: "2024-01-01T00:00:00.000Z" };
  const remote = { ...baseBook, lastEdited: "2024-02-01T00:00:00.000Z" };

  const { merged } = mergeBooksByLastEdited([local], [remote]);

  assert.deepEqual(merged[0].checkoutHistory, months);
});

test("merge takes remote item history when the newer local book has none", () => {
  const local = { ...baseBook, lastEdited: "2024-02-01T00:00:00.000Z" };
  const remote = { ...baseBook, checkoutHistory: months, lastEdited: "2024-01-01T00:00:00.000Z" };

  const { merged } = mergeBooksByLastEdited([local], [remote]);

  assert.deepEqual(merged[0].checkoutHistory, months);
});

test("merge keeps the winner's item history when both sides have it", () => {
  const newer = [{ month: "2024-03", count: 9 }];
  const local = { ...baseBook, checkoutHistory: months, lastEdited: "2024-01-01T00:00:00.000Z" };
  const remote = { ...baseBook, checkoutHistory: newer, lastEdited: "2024-02-01T00:00:00.000Z" };

  const { merged } = mergeBooksByLastEdited([local], [remote]);

  assert.deepEqual(merged[0].checkoutHistory, newer);
});
