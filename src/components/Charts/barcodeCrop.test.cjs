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
  selectBarcodesForCrop,
  selectCropBarcodes,
  countMissingBarcodes,
  createBarcodeCrop,
  reasonsByBarcode,
} = require("./barcodeCrop.ts");

const book = (barcode) => ({ humeLibraryData: { item_barcode: barcode } });

const titles = [
  { category: "Dune", itemBarcodes: ["31001", "31002"] },
  { category: "Emma", itemBarcodes: [] },
  { category: "Ulysses", itemBarcodes: ["41001", "41002", "41003"] },
];

test("selectCropBarcodes returns every barcode for all mode", () => {
  assert.deepEqual(selectCropBarcodes(titles, "all"), [
    "31001",
    "31002",
    "41001",
    "41002",
    "41003",
  ]);
});

test("selectCropBarcodes returns the first barcode of each title in one-per-title mode", () => {
  assert.deepEqual(selectCropBarcodes(titles, "onePerTitle"), ["31001", "41001"]);
});

test("selectBarcodesForCrop trims and removes duplicate barcodes", () => {
  assert.deepEqual(selectBarcodesForCrop(["31001", " 31001 ", "31002", ""], 10), [
    "31001",
    "31002",
  ]);
});

test("selectBarcodesForCrop rejects empty and oversized lists", () => {
  assert.throws(() => selectBarcodesForCrop(["  "], 10), /no barcodes/);
  assert.throws(() => selectBarcodesForCrop(["1", "2", "3"], 2), /more than the 2/);
});

test("countMissingBarcodes counts requested barcodes that were not returned", () => {
  assert.equal(countMissingBarcodes(["1", "2", "3"], [book("1"), book("3")]), 1);
});

test("createBarcodeCrop creates from the prepared books and reports missing barcodes", async () => {
  const created = [];
  const result = await createBarcodeCrop(["1", "2"], 10, {
    hydrate: async (barcodes) => {
      assert.deepEqual(barcodes, ["1", "2"]);
      return [book("1")];
    },
    prepare: async (books) => books.map((item) => ({ ...item, prepared: true })),
    checkContext: () => {},
    onSaving: () => {},
    create: async (books) => {
      created.push(...books);
      return { id: "crop-1" };
    },
  });
  assert.deepEqual(result, { crop: { id: "crop-1" }, missingCount: 1 });
  assert.equal(created[0].prepared, true);
});

test("createBarcodeCrop does not create a crop when nothing is found", async () => {
  let createCalls = 0;
  await assert.rejects(
    createBarcodeCrop(["1"], 10, {
      hydrate: async () => [],
      prepare: async (books) => books,
      checkContext: () => {},
      onSaving: () => {},
      create: async () => {
        createCalls += 1;
        return {};
      },
    }),
    /None of these barcodes were found/,
  );
  assert.equal(createCalls, 0);
});

test("reasonsByBarcode maps each barcode to its row's reason, first row winning", () => {
  assert.deepEqual(
    reasonsByBarcode([
      { category: "A", itemBarcodes: ["1", " 2 ", ""], reason: "Popular author #1 (12 months)" },
      { category: "B", itemBarcodes: ["2", "3"], reason: "Popular author #2 (12 months)" },
      { category: "C", itemBarcodes: ["4"] },
    ]),
    {
      1: "Popular author #1 (12 months)",
      2: "Popular author #1 (12 months)",
      3: "Popular author #2 (12 months)",
    },
  );
});
