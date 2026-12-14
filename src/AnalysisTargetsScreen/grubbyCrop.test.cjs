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
  buildTargetCropName,
  getBarCropSelection,
  getGrubbyCropPairs,
  getMetricCropPairs,
  getMetricCropTargetParams,
  resolveTargetCropScope,
  fetchGrubbyCropBooks,
  fetchMetricCropBooks,
  fetchMetricCropBooksByTarget,
  createGrubbyCrop,
  createMetricCropByTarget,
} = require("./grubbyCrop.ts");
const { fetchResultsLite, fetchResultsByBarcodes, fetchResultsByTarget } = require("../api/results.ts");

test("buildTargetCropName names crops by selected metrics, collections, and libraries", () => {
  assert.equal(buildTargetCropName({ metrics: ["dead"], libraries: ["B"], collections: ["FICTION"] }), "Dead FICTION at B");
  assert.equal(buildTargetCropName({ metrics: ["grubby", "age"], libraries: [], collections: ["FICTION"] }), "unhealthy FICTION");
  assert.equal(buildTargetCropName({ metrics: ["doa", "dead", "age", "grubby"], libraries: [], collections: [] }), "unhealthy");
  assert.equal(buildTargetCropName({ metrics: ["doa"], libraries: [], collections: [] }), "DOA");
  assert.equal(
    buildTargetCropName({ metrics: ["dead"], libraries: ["A", "B", "C"], collections: ["X", "Y", "Z", "W"] }),
    "Dead X, Y +2 more at A, B +1 more",
  );
});

const chart = {
  chartType: "grubby",
  byLibrary: [
    { libraryCode: "A", collections: [
      { collectionCode: "X", minCharges: 10 },
      { collectionCode: "Y", minCharges: 0 },
    ] },
    { libraryCode: "B", collections: [
      { collectionCode: "X", minCharges: 20 },
      { collectionCode: "Z", minCharges: 30 },
    ] },
  ],
};
const book = (barcode) => ({ humeLibraryData: { item_barcode: barcode } });
const pair = { libraryCode: "A", collectionCode: "X", minCharges: 10 };

test("right-clicking saves all selected bars, falling back to the clicked bar", () => {
  const libraries = ["A", "B"];
  const collections = ["X", "Z"];
  const selected = getBarCropSelection("collection", "Y", libraries, collections);
  assert.deepEqual(selected, { libraries, collections });
  assert.notEqual(selected.libraries, libraries);
  assert.notEqual(selected.collections, collections);
  assert.deepEqual(getGrubbyCropPairs(chart, selected.libraries, selected.collections), [
    pair,
    { libraryCode: "B", collectionCode: "X", minCharges: 20 },
    { libraryCode: "B", collectionCode: "Z", minCharges: 30 },
  ]);
  assert.deepEqual(getBarCropSelection("library", "B", ["A"], []), { libraries: ["A"], collections: [] });
  assert.deepEqual(getBarCropSelection("collection", "Y", [], ["X", "Z"]), { libraries: [], collections: ["X", "Z"] });
  assert.deepEqual(getBarCropSelection("library", "A", [], []), { libraries: ["A"], collections: [] });
  assert.deepEqual(getBarCropSelection("collection", "X", [], []), { libraries: [], collections: ["X"] });
});

test("resolves selected rows using the actual chart intersection", () => {
  assert.deepEqual(getGrubbyCropPairs(chart, ["A"], ["X", "Z"]), [pair]);
  assert.deepEqual(getGrubbyCropPairs(chart, [], ["X"]), [
    pair, { libraryCode: "B", collectionCode: "X", minCharges: 20 },
  ]);
  assert.deepEqual(getGrubbyCropPairs(chart, ["A"], []), [
    pair, { libraryCode: "A", collectionCode: "Y", minCharges: 0 },
  ]);
  assert.throws(() => getGrubbyCropPairs(chart, [], []), /Select at least one/);
  assert.throws(() => getGrubbyCropPairs(chart, ["B"], ["Y"]), /No library/);
  assert.throws(() => getGrubbyCropPairs({ ...chart, chartType: "dead" }, ["A"], []), /Grubby/);
});

test("resolves the matching threshold for every metric across selected library and collection pairs", () => {
  const cases = [
    { metric: "grubby", field: "minCharges", thresholds: [10, 20] },
    { metric: "dead", field: "inactiveMonths", thresholds: [12, 24] },
    { metric: "age", field: "createdMonths", thresholds: [36, 60] },
    { metric: "doa", field: "createdMonths", thresholds: [3, 9] },
  ];
  for (const { metric, field, thresholds } of cases) {
    const data = {
      chartType: metric,
      byLibrary: [
        { libraryCode: "A", collections: [{ collectionCode: "X", [field]: thresholds[0] }] },
        { libraryCode: "B", collections: [{ collectionCode: "X", [field]: thresholds[1] }] },
      ],
    };
    assert.deepEqual(
      getMetricCropPairs(metric, data, ["A", "B"], ["X"]),
      [
        { metric, libraryCode: "A", collectionCode: "X", threshold: thresholds[0] },
        { metric, libraryCode: "B", collectionCode: "X", threshold: thresholds[1] },
      ],
    );
  }
});

test("custom threshold override builds pairs from the summary data without reading stored targets", () => {
  const summary = {
    chartType: "healthyitems",
    byLibrary: [
      { libraryCode: "A", collections: [{ collectionCode: "X", createdMonths: 36 }] },
      { libraryCode: "B", collections: [{ collectionCode: "X" }] },
    ],
  };
  assert.deepEqual(getMetricCropPairs("doa", summary, ["A", "B"], ["X"], 7), [
    { metric: "doa", libraryCode: "A", collectionCode: "X", threshold: 7 },
    { metric: "doa", libraryCode: "B", collectionCode: "X", threshold: 7 },
  ]);
  assert.throws(() => getMetricCropPairs("doa", summary, ["A", "B"], ["X"]), /DOA/);
});

test("builds one metric-target query from the selected library and collection subsets", () => {
  assert.deepEqual(getMetricCropTargetParams(["age", "grubby"], ["A", "B"], ["X", "Y"]), {
    metricType: ["age", "grubby"],
    libraryCode: "A,B",
    collectionCode: "X,Y",
  });
  assert.deepEqual(getMetricCropTargetParams(["doa"], [], ["X"]), {
    metricType: ["doa"],
    libraryCode: undefined,
    collectionCode: "X",
  });
  assert.deepEqual(getMetricCropTargetParams(["grubby"], [], []), {
    metricType: ["grubby"],
    libraryCode: undefined,
    collectionCode: undefined,
  });
  assert.throws(() => getMetricCropTargetParams([], [], []), /Select at least one/);
  assert.throws(() => getMetricCropTargetParams(["dead"], ["A,B"], []), /unsupported code/);
});

test("resolves selector groups and intersects them with chart crop selections", () => {
  const groupedScope = resolveTargetCropScope({
    libraryCode: ["GROUP_All_Digital_Collections"],
    collectionCode: ["GROUP_All_Adult_Fiction_Collections"],
    collectionGroups: { "All Adult Fiction Collections": ["A-FICTION", "HORROR"] },
    isLibraryCollectionBypassed: false,
    selectedLibraries: [],
    selectedCollections: [],
  });
  assert.deepEqual(groupedScope.libraries, ["BorrowBox", "Cloud Library"]);
  assert.deepEqual(groupedScope.collections, ["A-FICTION", "HORROR"]);
  assert.equal(groupedScope.error, undefined);

  const selectedScope = resolveTargetCropScope({
    libraryCode: ["A", "B"],
    collectionCode: ["X", "Y"],
    isLibraryCollectionBypassed: false,
    selectedLibraries: ["B", "C"],
    selectedCollections: [],
    fallbackLibrary: "A",
    fallbackCollection: "Y",
  });
  assert.deepEqual(selectedScope, { libraries: ["B"], collections: ["Y"] });
});

test("does not widen an empty selector intersection and ignores bypassed filters", () => {
  const emptyScope = resolveTargetCropScope({
    libraryCode: ["A"],
    collectionCode: "ALL",
    isLibraryCollectionBypassed: false,
    selectedLibraries: ["B"],
    selectedCollections: [],
  });
  assert.deepEqual(emptyScope.libraries, []);
  assert.match(emptyScope.error, /does not overlap/);

  const bypassedScope = resolveTargetCropScope({
    libraryCode: ["A"],
    collectionCode: ["X"],
    isLibraryCollectionBypassed: true,
    selectedLibraries: [],
    selectedCollections: [],
  });
  assert.equal(bypassedScope.libraries, undefined);
  assert.equal(bypassedScope.collections, undefined);
  assert.equal(bypassedScope.error, undefined);

  const unresolvedGroupScope = resolveTargetCropScope({
    libraryCode: ["GROUP_Unknown"],
    collectionCode: "ALL",
    isLibraryCollectionBypassed: false,
    selectedLibraries: [],
    selectedCollections: [],
  });
  assert.match(unresolvedGroupScope.error, /could not be resolved/);

  const groupsNotLoadedScope = resolveTargetCropScope({
    libraryCode: "ALL_LIBRARIES",
    collectionCode: ["GROUP_All_Adult_Fiction_Collections"],
    isLibraryCollectionBypassed: false,
    selectedLibraries: [],
    selectedCollections: [],
  });
  assert.match(groupsNotLoadedScope.error, /could not be resolved/);
});

test("rejects missing and conflicting thresholds", () => {
  const data = { chartType: "grubby", byLibrary: [
    { libraryCode: "A", collections: [{ collectionCode: "X", minCharges: null }] },
  ] };
  assert.throws(() => getGrubbyCropPairs(data, ["A"], []), /No valid Grubby checkout threshold/);
  data.byLibrary[0].collections = [
    { collectionCode: "X", minCharges: 1 }, { collectionCode: "X", minCharges: 2 },
  ];
  assert.throws(() => getGrubbyCropPairs(data, ["A"], []), /Conflicting/);
  data.byLibrary[0].collections = [{ collectionCode: "ALL", minCharges: 1 }];
  assert.throws(() => getGrubbyCropPairs(data, ["A"], []), /unsupported code/);
});

test("queries each pair with its threshold and hydrates unique barcodes", async () => {
  const requests = [];
  let hydrated;
  const pairs = getGrubbyCropPairs(chart, ["A"], []);
  const result = await fetchGrubbyCropBooks(pairs, async (params) => {
    requests.push(params);
    return { items: params.collectionCode === "X" ? [book("1"), book("2")] : [book("2"), book("3")], isLimited: false };
  }, async (barcodes) => {
    hydrated = barcodes;
    return barcodes.map(book);
  });
  assert.deepEqual(requests, [
    { mode: "weeding", filterType: "grubby", libraryCode: "A", collectionCode: "X", minCharges: 10 },
    { mode: "weeding", filterType: "grubby", libraryCode: "A", collectionCode: "Y", minCharges: 0 },
  ]);
  assert.deepEqual(hydrated, ["1", "2", "3"]);
  assert.equal(result.length, 3);
});

test("blocks limited, empty, missing-barcode and over-limit results before hydration", async () => {
  const hydrate = () => { throw new Error("unexpected hydration"); };
  await assert.rejects(fetchGrubbyCropBooks([pair], async () => ({ items: [book("1")], isLimited: true }), hydrate), /limited/);
  await assert.rejects(fetchGrubbyCropBooks([pair], async () => ({ items: [], isLimited: false }), hydrate), /No items/);
  await assert.rejects(fetchGrubbyCropBooks([pair], async () => ({ items: [book("")], isLimited: false }), hydrate), /missing its barcode/);
  await assert.rejects(fetchGrubbyCropBooks([pair], async () => ({
    items: Array.from({ length: 5001 }, (_, index) => book(String(index))), isLimited: false,
  }), hydrate), /more than 5,000/);
});

test("fetches one results-by-target barcode set and hydrates unique items", async () => {
  const requests = [];
  let hydrated;
  const books = await fetchMetricCropBooksByTarget(
    ["grubby", "age"],
    ["A", "B"],
    ["X", "Y"],
    async (params) => {
      requests.push(params);
      return { barcodes: ["1", "2", "1"], isLimited: false };
    },
    async (barcodes) => {
      hydrated = barcodes;
      return barcodes.map(book);
    },
  );
  assert.deepEqual(requests, [{
    metricType: ["grubby", "age"],
    libraryCode: "A,B",
    collectionCode: "X,Y",
  }]);
  assert.deepEqual(hydrated, ["1", "2"]);
  assert.deepEqual(books, [book("1"), book("2")]);
});

test("rejects capped, empty, malformed, and over-limit results-by-target responses", async () => {
  const hydrate = () => { throw new Error("unexpected hydration"); };
  await assert.rejects(fetchMetricCropBooksByTarget(
    ["dead"], ["A"], [], async () => ({ barcodes: ["1"], isLimited: true }), hydrate,
  ), /limited/);
  await assert.rejects(fetchMetricCropBooksByTarget(
    ["dead"], ["A"], [], async () => ({ barcodes: [], isLimited: false }), hydrate,
  ), /No items/);
  await assert.rejects(fetchMetricCropBooksByTarget(
    ["dead"], ["A"], [], async () => ({ barcodes: [" "], isLimited: false }), hydrate,
  ), /missing its barcode/);
  await assert.rejects(fetchMetricCropBooksByTarget(
    ["dead"], ["A"], [], async () => ({
      barcodes: Array.from({ length: 5001 }, (_, index) => String(index)),
      isLimited: false,
    }), hydrate,
  ), /more than 5,000/);
});

test("rejects incomplete or unexpected hydration and propagates fetch failures", async () => {
  const fetchLite = async () => ({ items: [book("1"), book("2")], isLimited: false });
  await assert.rejects(fetchGrubbyCropBooks([pair], fetchLite, async () => [book("1")]), /Some items/);
  await assert.rejects(fetchGrubbyCropBooks([pair], fetchLite, async () => [book("1"), book("3")]), /unexpected/);
  await assert.rejects(fetchGrubbyCropBooks([pair], fetchLite, async () => [book("1"), book("1")]), /duplicate/);
  await assert.rejects(fetchGrubbyCropBooks([pair], async () => { throw new Error("network failure"); }, async () => []), /network failure/);
});

test("attaches every matching health reason to each target crop item, sorted and deduplicated", async () => {
  const books = await fetchMetricCropBooksByTarget(
    ["grubby", "age", "dead"],
    ["A"],
    ["X"],
    async () => ({
      barcodes: ["1", "2", "3"],
      items: [
        { barcode: "1", metrics: ["age", "grubby", "grubby"] },
        { barcode: "2", metrics: ["grubby"] },
      ],
      isLimited: false,
    }),
    async (barcodes) => barcodes.map(book),
  );
  assert.deepEqual(books, [
    { ...book("1"), healthReasons: ["grubby", "age"] },
    { ...book("2"), healthReasons: ["grubby"] },
    book("3"),
  ]);
});

test("attaches the health reasons of each metric pair in DOA, Dead, Grubby, Old order", async () => {
  const pairs = [
    { metric: "age", libraryCode: "A", collectionCode: "X", threshold: 1 },
    { metric: "dead", libraryCode: "A", collectionCode: "X", threshold: 1 },
    { metric: "doa", libraryCode: "A", collectionCode: "X", threshold: 1 },
  ];
  const fetchLite = async (params) => ({
    items: params.filterType === "dead" ? [book("1"), book("2")] : [book("1")],
    isLimited: false,
  });
  const books = await fetchMetricCropBooks(pairs, fetchLite, async (barcodes) => barcodes.map(book));
  assert.deepEqual(books, [
    { ...book("1"), healthReasons: ["doa", "dead", "age"] },
    { ...book("2"), healthReasons: ["dead"] },
  ]);
});

test("does not repeat a metric when the same item matches it in two collections", async () => {
  const pairs = [
    { metric: "dead", libraryCode: "A", collectionCode: "X", threshold: 1 },
    { metric: "dead", libraryCode: "A", collectionCode: "Y", threshold: 1 },
  ];
  const fetchLite = async () => ({ items: [book("1")], isLimited: false });
  const books = await fetchMetricCropBooks(pairs, fetchLite, async (barcodes) => barcodes.map(book));
  assert.deepEqual(books, [{ ...book("1"), healthReasons: ["dead"] }]);
});

test("prepares and creates a crop only after complete fetch and context validation", async () => {
  const calls = [];
  const crop = { id: "crop-1" };
  const dependencies = {
    fetchLite: async () => { calls.push("fetch"); return { items: [book("1")], isLimited: false }; },
    hydrate: async (barcodes) => { calls.push("hydrate"); return barcodes.map(book); },
    prepare: async (books) => { calls.push("prepare"); return books; },
    checkContext: () => { calls.push("context"); },
    onSaving: () => { calls.push("saving"); },
    create: async (books) => { calls.push("create"); assert.equal(books.length, 1); return crop; },
  };
  assert.equal(await createGrubbyCrop([pair], dependencies), crop);
  assert.deepEqual(calls, ["fetch", "hydrate", "prepare", "context", "saving", "create"]);
  calls.length = 0;
  await assert.rejects(createGrubbyCrop([pair], {
    ...dependencies, hydrate: async () => [],
  }), /Some items/);
  assert.deepEqual(calls, ["fetch"]);
  calls.length = 0;
  await assert.rejects(createGrubbyCrop([pair], {
    ...dependencies, checkContext: () => { throw new Error("garden changed"); },
  }), /garden changed/);
  assert.deepEqual(calls, ["fetch", "hydrate", "prepare"]);
});

test("creates a metric crop from target barcodes only after preparation and context validation", async () => {
  const calls = [];
  const crop = { id: "target-crop" };
  const result = await createMetricCropByTarget(["age"], ["A"], ["X"], {
    fetchByTarget: async (params) => {
      calls.push(["fetch", params]);
      return { barcodes: ["1"], isLimited: false };
    },
    hydrate: async (barcodes) => {
      calls.push(["hydrate", barcodes]);
      return barcodes.map(book);
    },
    prepare: async (books) => {
      calls.push(["prepare", books]);
      return books;
    },
    checkContext: () => calls.push(["context"]),
    onSaving: () => calls.push(["saving"]),
    create: async (books) => {
      calls.push(["create", books]);
      return crop;
    },
  });
  assert.equal(result, crop);
  assert.deepEqual(calls.map(([name]) => name), [
    "fetch", "hydrate", "prepare", "context", "saving", "create",
  ]);
  assert.deepEqual(calls[0][1], {
    metricType: ["age"],
    libraryCode: "A",
    collectionCode: "X",
  });
});

test("uses the real lite and barcode API clients for all metric filters", async (context) => {
  const requests = [];
  context.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(String(input));
    requests.push(url);
    if (url.pathname === "/results-lite") {
      return Response.json({
        items: [{ item_barcode: "123", catalog_title: "A book", item_status: "AVAILABLE" }],
        isLimited: false,
      });
    }
    if (url.pathname === "/results-by-barcodes") {
      return Response.json({
        availableItems: { items: [{ item_barcode: "123", item_collection: "X", catalog_title: "A book" }] },
      });
    }
    if (url.pathname === "/results-by-target") {
      return Response.json({
        metricType: "Grubby",
        barcodes: ["123"],
        totalItems: 1,
        isLimited: false,
        limitMessage: null,
      });
    }
    throw new Error(`Unexpected request: ${url.pathname}`);
  });
  let savedBooks;
  const crop = await createGrubbyCrop([{ ...pair, minCharges: 0 }], {
    fetchLite: (params) => fetchResultsLite("https://example.invalid", params),
    hydrate: (barcodes) => fetchResultsByBarcodes("https://example.invalid", barcodes, true),
    prepare: async (books) => books,
    checkContext: () => {},
    onSaving: () => {},
    create: async (books) => { savedBooks = books; return { id: "saved" }; },
  });
  assert.equal(crop.id, "saved");
  assert.equal(savedBooks[0].humeLibraryData.item_barcode, "123");
  assert.equal(savedBooks[0].humeLibraryData.item_collection, "X");
  assert.equal(requests[0].searchParams.get("libraryCode"), "A");
  assert.equal(requests[0].searchParams.get("collectionCode"), "X");
  assert.equal(requests[0].searchParams.get("minCharges"), "0");
  assert.equal(requests[1].searchParams.get("barcodes"), "123");
  assert.equal(requests[1].searchParams.get("includeTitlePresence"), "true");

  await fetchResultsLite("https://example.invalid", {
    mode: "weeding", filterType: "dead", libraryCode: "A", collectionCode: "X", inactiveMonths: 12,
  });
  await fetchResultsLite("https://example.invalid", {
    mode: "weeding", filterType: "tooold", libraryCode: "A", collectionCode: "X", createdMonths: 36,
  });
  await fetchResultsLite("https://example.invalid", {
    mode: "weeding", filterType: "doa", doa: true, libraryCode: "A", collectionCode: "X", createdMonths: 3,
  });
  const liteRequests = requests.filter((request) => request.pathname === "/results-lite");
  assert.equal(liteRequests.length, 4);
  assert.equal(liteRequests[1].searchParams.get("inactiveMonths"), "12");
  assert.equal(liteRequests[2].searchParams.get("createdMonths"), "36");
  assert.equal(liteRequests[3].searchParams.get("createdMonths"), "3");
  assert.equal(liteRequests[3].searchParams.get("doa"), "true");

  const targetResult = await fetchResultsByTarget("https://example.invalid", {
    metricType: ["grubby", "doa"],
    libraryCode: "A,B",
    collectionCode: "X,Y",
  });
  const targetRequest = requests.find((request) => request.pathname === "/results-by-target");
  assert.deepEqual(targetResult, { barcodes: ["123"], isLimited: false });
  assert.equal(targetRequest.searchParams.get("metricType"), "grubby,doa");
  assert.equal(targetRequest.searchParams.get("libraryCode"), "A,B");
  assert.equal(targetRequest.searchParams.get("collectionCode"), "X,Y");
});

test("collectTargetBarcodes asks for a raised limit only when exporting", async () => {
  const { collectTargetBarcodes } = require("./grubbyCrop.ts");
  const requests = [];
  const barcodes = Array.from({ length: 7000 }, (_, i) => `B${i}`);
  const fetchByTarget = async (params) => {
    requests.push(params);
    return { barcodes, items: [{ barcode: "B1", metrics: ["dead", "age"] }], isLimited: false };
  };

  const exported = await collectTargetBarcodes(["dead"], ["A"], [], fetchByTarget, 20000, "export");
  assert.equal(requests[0].limit, 20000);
  assert.equal(exported.barcodes.size, 7000);
  assert.deepEqual(exported.reasons.get("B1"), ["dead", "age"]);

  await assert.rejects(
    collectTargetBarcodes(["dead"], ["A"], [], fetchByTarget),
    /A crop cannot contain more than 5,000 items/,
  );
  assert.equal(requests[1].limit, undefined);

  await assert.rejects(
    collectTargetBarcodes(["dead"], ["A"], [], async () => ({ barcodes: [], isLimited: true }), 20000, "export"),
    /An export cannot contain more than 20,000 items/,
  );
});

test("collectPairBarcodes merges reasons across pairs and enforces the export cap", async () => {
  const { collectPairBarcodes } = require("./grubbyCrop.ts");
  const book = (barcode) => ({ humeLibraryData: { item_barcode: barcode } });
  const pairs = [
    { metric: "dead", libraryCode: "A", collectionCode: "X", threshold: 12 },
    { metric: "age", libraryCode: "A", collectionCode: "Y", threshold: 60 },
  ];
  const fetchLite = async (params) => ({
    items: params.collectionCode === "X" ? [book("1"), book("2")] : [book("2"), book("3")],
    isLimited: false,
  });

  const collected = await collectPairBarcodes(pairs, fetchLite, 20000, "export");
  assert.deepEqual([...collected.barcodes], ["1", "2", "3"]);
  assert.deepEqual(collected.reasons.get("2"), ["dead", "age"]);

  await assert.rejects(collectPairBarcodes(pairs, fetchLite, 2, "export"), /An export cannot contain more than 2 items/);
  await assert.rejects(
    collectPairBarcodes(pairs, async () => ({ items: [], isLimited: true }), 20000, "export"),
    /Results were limited to 5,000 items/,
  );
});
