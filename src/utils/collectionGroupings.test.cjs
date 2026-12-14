const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  module._compile(compiled, filename);
};
const {
  createCollectionGroupLookup,
  expandCollectionCodes,
  loadCollectionGroups,
} = require("./collectionGroupings");
const { fetchResultsLite, fetchResultsAggregated } = require("../api/results");
const { fetchStatistics } = require("../api/statistics");
const { fetchItemsCount } = require("../api/libraryCollectionStats");

const originalFetch = global.fetch;
const originalNow = Date.now;
const originalLog = console.log;
let server;
let requests;
let serverIsDown;
let counter = 0;

beforeEach(() => {
  server = `http://server-${++counter}/api`; // a fresh server, so nothing is cached
  requests = [];
  serverIsDown = false;
  console.log = () => {};
  global.fetch = async (url) => {
    requests.push(new URL(url));
    if (serverIsDown) throw new Error("offline");
    const json = (body) => ({ ok: true, status: 200, json: async () => body });
    if (url.endsWith("/collection-groupings")) {
      return json({
        groups: ["All Adult Fiction Collections", "All Junior Collections"],
        rows: [
          { collection_group: "All Adult Fiction Collections", collection_name: "Horror" },
          { collection_group: "All Adult Fiction Collections", collection_name: "A-FICTION" },
          { collection_group: "All Adult Fiction Collections", collection_name: "Not In Use" },
        ],
      });
    }
    if (url.endsWith("/collection-codes")) return json(["A-FICTION", "HORROR", "HISTORY", null]);
    throw new Error("stubbed");
  };
});
afterEach(() => {
  global.fetch = originalFetch;
  Date.now = originalNow;
  console.log = originalLog;
});

const FICTION = "GROUP_All_Adult_Fiction_Collections";
const JUNIOR = "GROUP_All_Junior_Collections";

test("expands a group using the server's definition and the codes items have", async () => {
  assert.equal(await expandCollectionCodes(server, [FICTION]), "HORROR,A-FICTION,Not In Use");
  assert.equal(await expandCollectionCodes(server, `HISTORY,HORROR,${FICTION}`), "HISTORY,HORROR,A-FICTION,Not In Use");
});

test("a group with no collections never widens the search to everything", async () => {
  assert.equal(await expandCollectionCodes(server, [JUNIOR]), JUNIOR);
  assert.equal(await expandCollectionCodes(server, ["GROUP_Unknown"]), "GROUP_Unknown");
});

test("only asks for the groups when one is selected", async () => {
  for (const nothing of [undefined, "", "ALL", ["ALL"], []]) {
    assert.equal(await expandCollectionCodes(server, nothing), undefined);
  }
  assert.equal(await expandCollectionCodes(server, ["HISTORY", "HORROR"]), "HISTORY,HORROR");
  assert.equal(requests.length, 0);
});

test("shares one load, refreshes after five minutes and keeps the last copy if that fails", async () => {
  const [first] = await Promise.all([loadCollectionGroups(server), loadCollectionGroups(server)]);
  await loadCollectionGroups(server);
  assert.equal(requests.length, 2);

  const later = originalNow() + 6 * 60 * 1000;
  Date.now = () => later;
  serverIsDown = true;
  assert.equal(await loadCollectionGroups(server), first);
  assert.equal(requests.length, 4);
});

test("fails rather than searching everything when the groups can't be loaded", async () => {
  serverIsDown = true;
  await assert.rejects(expandCollectionCodes(server, [FICTION]));
  await assert.rejects(fetchResultsLite(server, { mode: "weeding", collectionCode: FICTION }));
  assert.ok(requests.every((url) => /collection-(groupings|codes)$/.test(url.pathname)));
});

test("looks up a collection's group ignoring case, or returns the collection", async () => {
  const groupOf = createCollectionGroupLookup(await loadCollectionGroups(server));
  assert.equal(groupOf("HORROR"), "All Adult Fiction Collections");
  assert.equal(groupOf("horror"), "All Adult Fiction Collections");
  assert.equal(groupOf("HISTORY"), "HISTORY");
});

for (const fetcher of [fetchResultsLite, fetchResultsAggregated, fetchStatistics]) {
  test(`${fetcher.name} sends the group's collections`, async () => {
    await fetcher(server, { mode: "weeding", filterType: "grubby", top: 20, collectionCode: FICTION }).catch(() => {});
    assert.equal(requests.at(-1).searchParams.get("collectionCode"), "HORROR,A-FICTION,Not In Use");
  });
}

test("fetchItemsCount sends groups by name for the server to resolve", async () => {
  await fetchItemsCount(server, { collectionCodes: ["HISTORY", FICTION] }).catch(() => {});
  await fetchItemsCount(server, { collectionCode: `HISTORY,${FICTION}` }).catch(() => {});
  for (const { searchParams } of requests) {
    assert.equal(searchParams.get("collectionCode"), "HISTORY");
    assert.equal(searchParams.get("collectionGroup"), "All Adult Fiction Collections");
  }
  assert.equal(requests.length, 2);
});
