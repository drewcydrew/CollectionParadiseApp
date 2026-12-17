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
  mergeRefreshedBooks,
  runCultivationRefresh,
  EmptyRefreshError,
  getBookKey,
  describeRefreshChange,
} = require("./cultivationRefresh.ts");
const {
  isHiddenByStatus,
  passesCopyFilter,
} = require("../CultivateScreen/cultivateUtils.ts");

const NOW = "2026-01-01T00:00:00.000Z";
const book = (barcode, extra = {}) => ({
  Title: `Title ${barcode}`,
  Author: "Author",
  humeLibraryData: { item_barcode: barcode, item_status: "IN" },
  ...extra,
});

test("keeps user data on matching books and only dirties books whose library data changed", () => {
  const unchanged = book("A", { status: "Found", notes: "n", includeProcessing: true, CoverURL: "c" });
  const changed = book("B", { notes: "keep me" });
  const fresh = [
    book("A"),
    { ...book("B"), humeLibraryData: { item_barcode: "B", item_status: "ON-LOAN" } },
  ];

  const { books, result } = mergeRefreshedBooks([unchanged, changed], fresh, NOW);

  assert.deepEqual(result, { added: 0, removed: 0, kept: 2, total: 2 });
  assert.equal(books[0].status, "Found");
  assert.equal(books[0].CoverURL, "c");
  assert.equal(books[0].includeProcessing, true);
  assert.equal(books[0].isDirty, undefined);
  assert.equal(books[1].notes, "keep me");
  assert.equal(books[1].humeLibraryData.item_status, "ON-LOAN");
  assert.equal(books[1].isDirty, true);
});

test("refresh copies health stamps from the fresh book and dirties the book when they change", () => {
  const stamped = book("A", { healthReasons: ["dead"] });
  const cleared = book("B", { healthReasons: ["age"] });
  const fresh = [
    book("A", { healthReasons: ["dead", "grubby"] }),
    book("B"),
  ];

  const { books } = mergeRefreshedBooks([stamped, cleared], fresh, NOW);

  assert.deepEqual(books[0].healthReasons, ["dead", "grubby"]);
  assert.equal(books[0].isDirty, true);
  assert.equal("healthReasons" in books[1], false);
  assert.equal(books[1].isDirty, true);
});

test("adds new matches and soft-deletes books that no longer match", () => {
  const { books, result } = mergeRefreshedBooks(
    [book("A"), book("GONE")],
    [book("A"), book("NEW")],
    NOW,
  );

  assert.deepEqual(result, { added: 1, removed: 1, kept: 1, total: 2 });
  const gone = books.find((b) => b.humeLibraryData.item_barcode === "GONE");
  assert.equal(gone.deleted, true);
  assert.equal(gone.isDirty, true);
  assert.equal(gone.lastEdited, NOW);
  const added = books.find((b) => b.humeLibraryData.item_barcode === "NEW");
  assert.equal(added.isDirty, true);
  assert.equal(added.deleted, false);
});

test("does not resurrect books the user deleted, and matches barcodes case-insensitively", () => {
  const { books, result } = mergeRefreshedBooks(
    [book("A", { deleted: true }), book("b")],
    [book("A"), book("B")],
    NOW,
  );

  assert.deepEqual(result, { added: 0, removed: 0, kept: 1, total: 1 });
  assert.equal(books.length, 2);
  assert.equal(books[0].deleted, true);
});

test("leaves unidentifiable books untouched and matches merged title rows by title and author", () => {
  const anonymous = { Title: "", Author: "", humeLibraryData: {} };
  const merged = mergeRefreshedBooks(
    [anonymous, { Title: "Dune", Author: "Herbert", humeLibraryData: { item_barcode: "X1" } }],
    [{ Title: "dune", Author: "herbert", humeLibraryData: { item_barcode: "X2" } }],
    NOW,
    { keyByTitle: true },
  );

  assert.deepEqual(merged.result, { added: 0, removed: 0, kept: 1, total: 2 });
  assert.equal(merged.books[0], anonymous);
  assert.equal(getBookKey({ Title: "T", Author: "A", humeLibraryData: { item_barcode: "UUID-1" } }), "t:t|a");
});

test("refuses to empty a crop unless explicitly allowed", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ totalItems: 0, isLimited: false, items: [] }),
  });
  const cultivation = {
    version: 1,
    mode: "weeding",
    query: { mode: "weeding", filterType: "grubby", minCharges: 30 },
    fetchMode: "lite",
    clientFilters: { hiddenStatuses: [], copyFilters: [] },
    fetchCheckoutHistory: false,
    summary: "",
    createdAt: NOW,
    lastRefreshedAt: NOW,
  };

  try {
    await assert.rejects(
      runCultivationRefresh("http://x", cultivation, () => [book("A")]),
      EmptyRefreshError,
    );
    const allowed = await runCultivationRefresh("http://x", cultivation, async () => [book("A")], {
      allowEmpty: true,
    });
    assert.deepEqual(allowed.result, { added: 0, removed: 1, kept: 0, total: 0 });
    assert.deepEqual(allowed.cultivation.lastRefreshResult, allowed.result);
    assert.notEqual(allowed.cultivation.lastRefreshedAt, NOW);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("reset mode restores deleted books and resets status, notes and selection while keeping enrichment", () => {
  const edited = book("A", {
    status: "Found",
    notes: "my note",
    includeProcessing: true,
    CoverURL: "cover",
    openLibraryData: { Item_isbn: "123" },
    _uniqueId: "u1",
  });
  const deleted = book("D", { deleted: true, status: "Missing", notes: "x" });
  const untouched = book("U");
  const fresh = [book("A"), book("D"), book("U")];

  const { books, result } = mergeRefreshedBooks(
    [edited, deleted, untouched],
    fresh,
    NOW,
    { preserveUserEdits: false },
  );

  assert.deepEqual(result, { added: 0, removed: 0, kept: 2, total: 3, restored: 1, reset: 1 });
  const a = books[0];
  assert.equal(a.status, fresh[0].status);
  assert.equal(a.notes, undefined);
  assert.equal(a.includeProcessing, undefined);
  assert.equal(a.CoverURL, "cover");
  assert.equal(a.openLibraryData.Item_isbn, "123");
  assert.equal(a._uniqueId, "u1");
  assert.equal(a.isDirty, true);
  const d = books[1];
  assert.equal(d.deleted, false);
  assert.equal(d.notes, undefined);
  assert.equal(d.isDirty, true);
  assert.equal(d.lastEdited, NOW);
  assert.equal(books[2].isDirty, undefined);
});

test("reset mode still removes non-matching live books, leaves non-matching deleted ones, and does not duplicate keys", () => {
  const { books, result } = mergeRefreshedBooks(
    [
      book("LIVE-GONE"),
      book("DEL-GONE", { deleted: true }),
      book("DUP", { deleted: true }),
      book("DUP"),
    ],
    [book("DUP"), book("NEW")],
    NOW,
    { preserveUserEdits: false },
  );

  assert.deepEqual(result, { added: 1, removed: 1, kept: 1, total: 2 });
  assert.equal(books.find((b) => b.humeLibraryData.item_barcode === "LIVE-GONE").deleted, true);
  assert.equal(books.find((b) => b.humeLibraryData.item_barcode === "DEL-GONE").isDirty, undefined);
  assert.equal(books.filter((b) => b.humeLibraryData.item_barcode === "DUP" && !b.deleted).length, 1);
});

test("preserve mode is the default and keeps deleted books deleted", () => {
  const input = [book("A", { deleted: true }), book("B", { status: "Found" })];
  const fresh = [book("A"), book("B")];
  const byDefault = mergeRefreshedBooks(input, fresh, NOW);
  const explicit = mergeRefreshedBooks(input, fresh, NOW, { preserveUserEdits: true });

  assert.deepEqual(byDefault, explicit);
  assert.equal(byDefault.books[0].deleted, true);
  assert.equal(byDefault.books[1].status, "Found");
});

test("runCultivationRefresh honours preserveUserEdits", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => ({
    ok: true,
    status: 200,
    json: async () =>
      String(url).includes("results-by-barcodes")
        ? { items: [{ item_barcode: "A", catalog_title: "Title A", item_status: "IN" }] }
        : { totalItems: 1, isLimited: false, items: [{ item_barcode: "A", catalog_title: "Title A", item_status: "IN" }] },
  });
  const cultivation = {
    version: 1,
    mode: "weeding",
    query: { mode: "weeding", filterType: "grubby", minCharges: 30 },
    fetchMode: "lite",
    clientFilters: { hiddenStatuses: [], copyFilters: [] },
    fetchCheckoutHistory: false,
    summary: "",
    createdAt: NOW,
    lastRefreshedAt: NOW,
  };
  const existing = () => [book("A", { deleted: true, notes: "n" })];

  try {
    const kept = await runCultivationRefresh("http://x", cultivation, existing);
    assert.equal(kept.books[0].deleted, true);
    const reset = await runCultivationRefresh("http://x", cultivation, existing, {
      preserveUserEdits: false,
    });
    assert.equal(reset.books[0].deleted, false);
    assert.equal(reset.result.restored, 1);
    assert.equal(reset.cultivation.lastRefreshResult.restored, 1);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("crops from a match-any search refresh with that search", async () => {
  const requests = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    requests.push(new URL(url));
    const items = [{ item_barcode: "A", catalog_title: "Title A", item_status: "IN", matched: ["grubby"] }];
    return {
      ok: true,
      status: 200,
      json: async () =>
        String(url).includes("top-items")
          ? { availableItems: { items } }
          : { totalItems: 1, isLimited: false, items },
    };
  };
  const cultivation = {
    version: 1,
    mode: "weeding",
    kind: "weeding-any",
    anyQuery: { filters: "grubby:20:,tooold:60:", status: ["available"] },
    fetchMode: "lite",
    clientFilters: { hiddenStatuses: [], copyFilters: [] },
    fetchCheckoutHistory: false,
    summary: "",
    createdAt: NOW,
    lastRefreshedAt: NOW,
  };

  try {
    const { result } = await runCultivationRefresh("http://x", cultivation, () => [book("A"), book("B")]);
    assert.deepEqual(result, { added: 0, removed: 1, kept: 1, total: 1 });
    assert.equal(requests[0].pathname, "/weeding-search/results");
    assert.equal(requests[0].searchParams.get("match"), "any");
    assert.equal(requests[0].searchParams.get("filters"), "grubby:20:,tooold:60:");
    assert.equal(requests[0].searchParams.get("status"), "available");

    requests.length = 0;
    await runCultivationRefresh(
      "http://x",
      { ...cultivation, fetchMode: "aggregated", anyQuery: { ...cultivation.anyQuery, top: 10, verbose: false } },
      () => [],
    );
    assert.equal(requests[0].pathname, "/weeding-search/top-items");
    assert.equal(requests[0].searchParams.get("top"), "10");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("target crops refresh with the BISAC and DEI filters they were saved with", async () => {
  const requests = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    requests.push(new URL(url));
    return {
      ok: true,
      status: 200,
      json: async () => String(url).includes("results-by-target")
        ? { barcodes: ["A"], items: [{ barcode: "A", metrics: ["dead"] }], isLimited: false }
        : [{ item_barcode: "A", catalog_title: "Title A", item_status: "IN" }],
    };
  };
  const cultivation = {
    version: 1,
    kind: "target",
    fetchCheckoutHistory: false,
    summary: "",
    targetQuery: { metricType: ["dead"], libraryCode: "L", bisac: "FICTION,HISTORY", dei: "Disability" },
    createdAt: NOW,
    lastRefreshedAt: NOW,
  };

  try {
    await runCultivationRefresh("http://x", cultivation, () => [book("A")]).catch(() => {});
    const target = requests.find((request) => request.pathname === "/results-by-target");
    assert.ok(target, "results-by-target was requested");
    assert.equal(target.searchParams.get("libraryCode"), "L");
    assert.equal(target.searchParams.get("bisac"), "FICTION,HISTORY");
    assert.equal(target.searchParams.get("dei"), "Disability");

    // Crops saved before category filters existed refresh without them.
    requests.length = 0;
    const { bisac: _bisac, dei: _dei, ...olderQuery } = cultivation.targetQuery;
    await runCultivationRefresh("http://x", { ...cultivation, targetQuery: olderQuery }, () => [book("A")]).catch(() => {});
    const olderTarget = requests.find((request) => request.pathname === "/results-by-target");
    assert.equal(olderTarget.searchParams.has("bisac"), false);
    assert.equal(olderTarget.searchParams.has("dei"), false);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("describeRefreshChange returns null when the book count is unchanged", () => {
  assert.equal(
    describeRefreshChange({ added: 0, removed: 0, kept: 5, total: 5 }),
    null,
  );
});

test("describeRefreshChange summarises added, restored and removed books", () => {
  assert.equal(
    describeRefreshChange({ added: 2, removed: 0, kept: 5, total: 7 }),
    "2 books added",
  );
  assert.equal(
    describeRefreshChange({ added: 1, restored: 1, removed: 1, kept: 4, total: 5 }),
    "2 books added, 1 book removed",
  );
  assert.equal(
    describeRefreshChange({ added: 0, removed: 1, kept: 4, total: 4 }),
    "1 book removed",
  );
});

test("describeRefreshChange ignores edit resets that do not change the count", () => {
  assert.equal(
    describeRefreshChange({ added: 0, removed: 0, kept: 5, total: 5, reset: 3 }),
    null,
  );
});

test("client filters reproduce the preview's status and copy-count filtering", () => {
  const onLoan = book("L", { isOnLoan: true });
  const multi = book("M", { humeLibraryData: { item_barcode: "M", item_status: "IN", copy_count: 3 } });

  assert.equal(isHiddenByStatus(onLoan, ["on-loan"]), true);
  assert.equal(isHiddenByStatus(onLoan, ["holds"]), false);
  assert.equal(isHiddenByStatus(book("A"), []), false);
  assert.equal(passesCopyFilter(multi, []), true);
  assert.equal(passesCopyFilter(multi, [1]), false);
  assert.equal(passesCopyFilter(multi, [2]), true);
  assert.equal(passesCopyFilter(book("A"), [2]), false);
});
