const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  module._compile(compiled, filename);
};
const { fetchWeedingAnyCount, fetchWeedingAnyResults } = require("./weedingSearch");

/** Runs a request against a stubbed server; returns the URL it asked for and the outcome. */
const run = async (fetcher, query, { status = 200, body = { total: 3, items: [] } } = {}) => {
  const originalFetch = global.fetch;
  let url;
  global.fetch = async (requested) => {
    url = new URL(requested);
    return { ok: status === 200, status, json: async () => body };
  };
  try {
    const outcome = await fetcher("http://server/api", query).catch((error) => error);
    return { url, outcome };
  } finally {
    global.fetch = originalFetch;
  }
};

test("the scope is sent with empty and 'all' values left out", async () => {
  const { url, outcome } = await run(fetchWeedingAnyCount, {
    filters: "grubby:20:,doa::",
    libraryCode: ["ALL_LIBRARIES"],
    collectionCode: "JFIC, AFIC",
    excludedLibraries: [],
    excludedPreviousLibraries: ["Rose Library", "Tulip & Co"],
    author: "  O'Brien ",
    subject: " ",
    itemType: "",
    status: ["available", "on-loan"],
  });
  assert.equal(outcome, 3);
  assert.equal(url.pathname, "/api/weeding-search/count");
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    match: "any",
    filters: "grubby:20:,doa::",
    collectionCode: "JFIC,AFIC",
    excludedPreviousLibraries: "Rose Library,Tulip & Co",
    author: "O'Brien",
    status: "available,on-loan",
  });
});

test("results keep the matched filters apart from the books", async () => {
  const { outcome } = await run(
    fetchWeedingAnyResults,
    { filters: "grubby:20:,tooold:60:" },
    {
      body: {
        isLimited: true,
        items: [{ item_barcode: "A1 ", catalog_title: "T", item_status: "ON-LOAN", matched: ["tooold"] }],
      },
    },
  );
  assert.equal(outcome.isLimited, true);
  assert.deepEqual(outcome.matched, { A1: ["tooold"] });
  assert.equal(outcome.items[0].isOnLoan, true);
  assert.equal("matched" in outcome.items[0], false);
});

test("top items are read from either response shape and are not reported as limited", async () => {
  const row = (barcode) => ({ item_barcode: barcode, catalog_title: "T", matched: ["grubby"] });
  const query = { filters: "grubby:20:,doa::", top: 20 };
  const merged = await run(fetchWeedingAnyResults, query, {
    body: { isLimited: true, onLoanItems: { items: [row("A")] }, availableItems: { items: [row("B")] } },
  });
  assert.equal(merged.url.pathname, "/api/weeding-search/top-items");
  assert.equal(merged.outcome.isLimited, false);
  assert.deepEqual(Object.keys(merged.outcome.matched), ["A", "B"]);

  const copies = await run(fetchWeedingAnyResults, { ...query, verbose: true }, {
    body: { titles: [{ items: [row("A"), row("C")] }] },
  });
  assert.equal(copies.url.searchParams.get("verbose"), "true");
  assert.equal(copies.outcome.items.length, 2);
});

test("a server without the endpoint gives a plain explanation", async () => {
  for (const status of [401, 404]) {
    const { outcome } = await run(fetchWeedingAnyCount, { filters: "grubby:20:,doa::" }, { status, body: {} });
    assert.equal(outcome.message, "Match Any isn't available for this library yet. Use Match All.");
  }
  const { outcome } = await run(fetchWeedingAnyCount, { filters: "x" }, { status: 400, body: { error: "Invalid filter" } });
  assert.equal(outcome.message, "Invalid filter");
});
