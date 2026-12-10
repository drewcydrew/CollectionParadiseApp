const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

require.extensions[".ts"] = (module, filename) => {
  const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  module._compile(compiled, filename);
};
const { evaluateLibrary, buildCollectionGaugeSummaries, buildLibraryCollectionSummary, buildHealthyItemsSummary, buildOverallHealthSummary, buildTargetsSummary, sortCollectionsBySeverity, weightedThreshold, formatMetricRule, getAllowedItems, getBulletScaleMax, formatThresholdChip, countOverTarget, isOverTarget, filterUnhealthyRows, getScopeMetricValue } = require("./targetsScoreUtils.ts");
const { toggleMetricSelection, toggleListItem } = require("./useSummaryFilters.ts");
const { formatUpdatedAgo } = require("./summaryFormat.ts");
const { fetchTargetsCharts } = require("../api/targetsCharts.ts");
const { getThresholdMinValue } = require("../CultivateScreen/CustomSliderShared.ts");
const response = (chartType, byLibrary) => ({ chartType, byLibrary });
const lib = (libraryCode, collections) => ({ libraryCode, collections });
const row = (collectionCode, matchingItems, totalItems, thresholdValue, matchingItemsIncludingLost) =>
  ({ collectionCode, matchingItems, totalItems, thresholdValue, matchingItemsIncludingLost });
const healthyMetric = (matchingItems, totalItems, thresholdValue) =>
  ({ matchingItems, totalItems, thresholdValue });
const healthyRow = (collectionCode, totalItems, counts, thresholds) => ({
  collectionCode,
  totalItems,
  invalidItems: Object.values(counts).reduce((sum, count) => sum + count, 0),
  metricCombinations: Object.entries(counts)
    .filter(([, count]) => count > 0)
    .map(([metric, count]) => ({ count, metrics: [metric] })),
  doa: healthyMetric(counts.doa, totalItems, thresholds.doa),
  dead: healthyMetric(counts.dead, totalItems, thresholds.dead),
  age: healthyMetric(counts.age, totalItems, thresholds.age),
  grubby: healthyMetric(counts.grubby, totalItems, thresholds.grubby),
});
const state = (data, error = null, loading = false) => ({ data, error, loading });

test("metric card helpers format the rule, allowed quantity and bar scale", () => {
  assert.equal(formatMetricRule(12, "doa"), "≥ 12 months old");
  assert.equal(formatMetricRule(23, "grubby"), "≥ 23 checkouts");
  assert.equal(formatMetricRule(7.5, "dead"), "≥ 7.5 months inactive");
  assert.equal(formatMetricRule(null, "age"), null);
  assert.equal(getAllowedItems(1479, 5), 74);
  assert.equal(getAllowedItems(100, null), null);
  assert.equal(getAllowedItems(0, 10), null);
  assert.equal(getBulletScaleMax(3.11, 5), 7);
  assert.equal(getBulletScaleMax(0, 0), 5);
  assert.equal(getBulletScaleMax(90, 10), 100);
  assert.equal(getBulletScaleMax(null, null), 5);
});

test("formatUpdatedAgo describes how old the data is", () => {
  const now = 10_000_000;
  assert.equal(formatUpdatedAgo(null, now), null);
  assert.equal(formatUpdatedAgo(now - 20_000, now), "just now");
  assert.equal(formatUpdatedAgo(now - 5 * 60_000, now), "5 min ago");
  assert.equal(formatUpdatedAgo(now - 3 * 3_600_000, now), "3 h ago");
});

test("over-target helpers count rows and keep selected rows when filtering to unhealthy", () => {
  const rows = [
    { code: "A", thresholdStatus: "above" },
    { code: "B", thresholdStatus: "below" },
    { code: "C", thresholdStatus: "at" },
    { code: "D", thresholdStatus: null },
  ];
  assert.equal(countOverTarget(rows), 1);
  assert.equal(isOverTarget(rows[1]), false);
  assert.deepEqual(filterUnhealthyRows(rows, false, () => false).map((row) => row.code), ["A", "B", "C", "D"]);
  assert.deepEqual(filterUnhealthyRows(rows, true, () => false).map((row) => row.code), ["A"]);
  assert.deepEqual(filterUnhealthyRows(rows, true, (row) => row.code === "C").map((row) => row.code), ["A", "C"]);
});

test("toggleMetricSelection drills down from all metrics, combines, and returns to all", () => {
  const all = ["grubby", "age", "dead", "doa"];
  assert.deepEqual(toggleMetricSelection(all, "age"), ["age"]);
  assert.deepEqual(toggleMetricSelection(["age"], "grubby"), ["grubby", "age"]);
  assert.deepEqual(toggleMetricSelection(["grubby", "age"], "age"), ["grubby"]);
  assert.deepEqual(toggleMetricSelection(["age"], "age"), all);
  assert.deepEqual(toggleListItem(["A"], "B"), ["A", "B"]);
  assert.deepEqual(toggleListItem(["A", "B"], "A"), ["B"]);
});

test("formatThresholdChip labels over and within target and hides unknown status", () => {
  assert.deepEqual(formatThresholdChip({ thresholdStatus: "above", thresholdDeltaItems: 1234 }), { text: "▲ 1,234 over target", tone: "above", glyph: "▲" });
  assert.equal(formatThresholdChip({ thresholdStatus: "at", thresholdDeltaItems: 0 }).text, "✓ Within target");
  assert.equal(formatThresholdChip({ thresholdStatus: "below", thresholdDeltaItems: 5 }).tone, "within");
  assert.equal(formatThresholdChip({ thresholdStatus: null, thresholdDeltaItems: null }), null);
});

test("getThresholdMinValue finds the lowest value whose right tail fits the target allowance", () => {
  const distribution = [[10, 70], [20, 10], [30, 10], [40, 10]];
  assert.equal(getThresholdMinValue(distribution, 100, 20), 30);
  assert.equal(getThresholdMinValue(distribution, 100, 30), 20);
  assert.equal(getThresholdMinValue(distribution, 100, 100), 10);
});

test("getThresholdMinValue returns null when there is no usable allowance", () => {
  const distribution = [[10, 30], [40, 70]];
  assert.equal(getThresholdMinValue(distribution, 100, null), null);
  assert.equal(getThresholdMinValue(distribution, 100, 0), null);
  assert.equal(getThresholdMinValue(distribution, 0, 20), null);
  assert.equal(getThresholdMinValue(distribution, 100, 5), null);
});

test("getScopeMetricValue averages the stored target over the crop scope, ignoring nulls", () => {
  const data = {
    chartType: "healthyitems",
    byLibrary: [
      { libraryCode: "A", collections: [{ collectionCode: "X", grubby: { minCharges: 40 } }, { collectionCode: "Y", grubby: { minCharges: null } }] },
      { libraryCode: "B", collections: [{ collectionCode: "Z", grubby: { minCharges: 60 } }] },
    ],
  };
  assert.equal(getScopeMetricValue(data, "grubby", ["A"], []), 40);
  assert.equal(getScopeMetricValue(data, "grubby", [], ["X", "Z"]), 50);
  assert.equal(getScopeMetricValue(data, "grubby", [], []), 50);
  assert.equal(getScopeMetricValue(data, "grubby", ["A"], ["Y"]), null);
});

test("healthyitems response normalization preserves metric counts and thresholds", async () => {
  const originalFetch = global.fetch;
  const payload = response("healthyitems", [
    lib("A", [{
      collectionCode: "X",
      totalItems: 10,
      invalidItems: 4,
      doaItems: 1,
      deadItems: 1,
      ageItems: 1,
      grubbyItems: 1,
      doa: { matchingItems: 1, totalItems: 10, createdMonths: 6, thresholdValue: 5 },
      dead: { matchingItems: 1, totalItems: 10, inactiveMonths: 12, thresholdValue: 10 },
      age: { matchingItems: 1, totalItems: 10, createdMonths: 24, thresholdValue: 15 },
      grubby: { matchingItems: 1, totalItems: 10, minCharges: 3, thresholdValue: 20 },
    }]),
  ]);
  let requestUrl = "";
  global.fetch = async (url) => {
    requestUrl = url;
    return { ok: true, json: async () => payload };
  };
  try {
    const result = await fetchTargetsCharts("https://example.test", { chartType: "healthyitems" });
    assert.match(requestUrl, /chartType=healthyitems/);
    assert.equal(result.chartType, "healthyitems");
    assert.equal(result.byLibrary[0].collections[0].invalidItems, 4);
    assert.deepEqual(result.byLibrary[0].collections[0].doa, {
      matchingItems: 1, totalItems: 10, createdMonths: 6, inactiveMonths: null,
      minCharges: null, thresholdValue: 5,
    });
    assert.equal(result.byLibrary[0].collections[0].grubby.minCharges, 3);
    assert.equal(result.byLibrary[0].collections[0].dead.thresholdValue, 10);
  } finally {
    global.fetch = originalFetch;
  }
});

test("healthyitems metric summaries use each metric's own target, not the combined collection target", () => {
  const data = response("healthyitems", [lib("A", [
    healthyRow("X", 100, { doa: 0, dead: 0, age: 0, grubby: 25 }, { doa: 5, dead: 10, age: 15, grubby: 25 }),
  ])]);
  const summary = buildHealthyItemsSummary(data, [], [], []);
  const combined = summary.collections.find((collection) => collection.collectionCode === "X").unhealthyTargetPercent;
  const grubby = summary.metrics.find((metric) => metric.code === "grubby").unhealthyTargetPercent;
  assert.equal(grubby, 25);
  assert.notEqual(combined, grubby);
});

test("healthyitems library rows carry the unhealthy target, verdict and metric value", () => {
  const withMinCharges = (collectionCode, minCharges, grubby) => ({
    ...healthyRow(collectionCode, 100, { doa: 0, dead: 0, age: 0, grubby }, { doa: 5, dead: 10, age: 15, grubby: 10 }),
    grubby: { matchingItems: grubby, totalItems: 100, minCharges, thresholdValue: 10 },
  });
  const data = response("healthyitems", [
    lib("A", [withMinCharges("X", 30, 15)]),
    lib("B", [withMinCharges("X", 40, 10)]),
  ]);
  const summary = buildHealthyItemsSummary(data, [], ["X"], ["grubby"]);
  const a = summary.libraries.find((library) => library.code === "A");
  const b = summary.libraries.find((library) => library.code === "B");
  assert.equal(a.unhealthyTargetPercent, 10);
  assert.equal(a.healthyTargetPercent, 90);
  assert.equal(a.thresholdStatus, "above");
  assert.equal(a.thresholdDeltaItems, 5);
  assert.equal(a.metricValues.grubby, 30);
  assert.equal(b.thresholdStatus, "at");
  assert.equal(b.metricValues.grubby, 40);
});

test("healthyitems metric summaries average the metric value across collections", () => {
  const withMinCharges = (collectionCode, minCharges) => ({
    ...healthyRow(collectionCode, 10, { doa: 0, dead: 0, age: 0, grubby: 1 }, { doa: 5, dead: 10, age: 15, grubby: 20 }),
    grubby: { matchingItems: 1, totalItems: 10, minCharges, thresholdValue: 20 },
  });
  const data = response("healthyitems", [lib("A", [withMinCharges("X", 20), withMinCharges("Y", 30)])]);
  const summary = buildHealthyItemsSummary(data, [], [], []);
  assert.equal(summary.metrics.find((metric) => metric.code === "grubby").metricValue, 25);
  assert.equal(summary.metrics.find((metric) => metric.code === "doa").metricValue, null);
  assert.equal(summary.collections.find((collection) => collection.collectionCode === "X").metricValues.grubby, 20);
  assert.equal(summary.collections.find((collection) => collection.collectionCode === "X").metricValues.doa, null);
});

test("healthyitems summary aggregates selected reason counts and cross-filters all three tiers", () => {
  const data = response("healthyitems", [
    lib("A", [
      healthyRow("X", 100, { doa: 5, dead: 5, age: 10, grubby: 20 }, { doa: 5, dead: 10, age: 25, grubby: 10 }),
      healthyRow("Y", 100, { doa: 5, dead: 5, age: 5, grubby: 5 }, { doa: 5, dead: 10, age: 25, grubby: 10 }),
    ]),
    lib("B", [
      healthyRow("X", 100, { doa: 0, dead: 0, age: 0, grubby: 40 }, { doa: 5, dead: 10, age: 25, grubby: 20 }),
    ]),
  ]);
  const summary = buildHealthyItemsSummary(data, [], [], ["grubby", "age", "dead", "doa"]);
  assert.deepEqual(buildOverallHealthSummary(data), {
    healthyPercent: 200 * 100 / 300,
    totalItems: 300,
    unavailable: 0,
  });
  assert.deepEqual(buildOverallHealthSummary(data, ["A"]), {
    healthyPercent: 70,
    totalItems: 200,
    unavailable: 0,
  });
  assert.deepEqual(buildOverallHealthSummary(data, ["A", "B"]), {
    healthyPercent: 200 * 100 / 300,
    totalItems: 300,
    unavailable: 0,
  });
  assert.equal(summary.libraries[0].reviewItems, 60);
  assert.equal(summary.libraries[0].totalItems, 200);
  assert.equal(summary.libraries[0].healthyTargetPercent, 50);
  assert.deepEqual(summary.libraries[0].metricFindings, {
    doa: 10, dead: 10, age: 15, grubby: 25,
  });
  assert.equal(summary.collections[0].reviewItems, 80);
  assert.equal(summary.collections[0].totalItems, 200);
  assert.equal(summary.collections[0].unhealthyTargetPercent, 55);
  assert.deepEqual(summary.collections[0].metricFindings, {
    grubby: 60, age: 10, dead: 5, doa: 5,
  });
  assert.deepEqual(summary.metrics.map(({ code, reviewItems, totalItems }) =>
    ({ code, reviewItems, totalItems })), [
    { code: "grubby", reviewItems: 65, totalItems: 300 },
    { code: "age", reviewItems: 15, totalItems: 300 },
    { code: "dead", reviewItems: 10, totalItems: 300 },
    { code: "doa", reviewItems: 10, totalItems: 300 },
  ]);

  const drilledDown = buildHealthyItemsSummary(data, [], [], ["grubby"]);
  assert.equal(drilledDown.libraries[0].reviewItems, 25);
  assert.deepEqual(drilledDown.libraries[0].metricFindings, { grubby: 25 });
  assert.equal(drilledDown.collections[0].reviewItems, 60);

  const filtered = buildHealthyItemsSummary(data, ["A"], ["X"], ["age", "doa"]);
  assert.equal(filtered.libraries[0].reviewItems, 15);
  assert.equal(filtered.libraries[0].totalItems, 100);
  assert.deepEqual(filtered.libraries[0].metricFindings, { doa: 5, age: 10 });
  assert.equal(filtered.collections.length, 2);
  assert.equal(filtered.collections[0].reviewItems, 15);
  assert.deepEqual(filtered.collections[0].metricFindings, { age: 10, doa: 5 });
  assert.equal(filtered.metrics[0].reviewItems, 20);
  assert.equal(filtered.metrics[0].totalItems, 100);
  assert.equal(filtered.metrics[1].reviewItems, 10);
  assert.equal(filtered.metrics[1].unhealthyTargetPercent, 25);
});

test("collection severity sorting prioritizes percentage-point excess over target", () => {
  const collection = (collectionCode, reviewItems, unhealthyTargetPercent, thresholdStatus) => ({
    collectionCode, reviewItems, totalItems: 100, unhealthyTargetPercent, thresholdStatus,
  });
  const collections = [
    collection("Z", 10, 10, "at"),
    collection("X", 8, 4, "above"),
    collection("U", 1, null, null),
    collection("B", 14, 10, "above"),
    collection("C", 5, 10, "below"),
    collection("A", 18, 12, "above"),
  ];

  assert.deepEqual(sortCollectionsBySeverity(collections).map(({ collectionCode }) => collectionCode), [
    "A", "B", "X", "C", "Z", "U",
  ]);
  assert.deepEqual(collections.map(({ collectionCode }) => collectionCode), [
    "Z", "X", "U", "B", "C", "A",
  ]);
});

test("metric combinations give a union total without double counting inclusive metrics", () => {
  const data = response("healthyitems", [
    lib("A", [{
      collectionCode: "X",
      totalItems: 100,
      metricCombinations: [
        { count: 10, metrics: ["doa", "dead"] },
        { count: 5, metrics: ["grubby"] },
        { count: 2, metrics: ["age", "grubby"] },
      ],
      doa: healthyMetric(10, 100, 5),
      dead: healthyMetric(10, 100, 10),
      age: healthyMetric(2, 100, 20),
      grubby: healthyMetric(7, 100, 31),
    }]),
  ]);
  const summary = buildHealthyItemsSummary(data, [], [], ["grubby", "age", "dead", "doa"]);
  assert.equal(summary.libraries[0].reviewItems, 17);
  assert.equal(summary.collections[0].reviewItems, 17);
  assert.deepEqual(summary.libraries[0].metricFindings, {
    doa: 10, dead: 0, age: 2, grubby: 5,
  });
});

test("metric combinations count each item once for a selected metric subset", () => {
  const data = response("healthyitems", [
    lib("A", [{
      collectionCode: "X",
      totalItems: 100,
      metricCombinations: [
        { count: 10, metrics: ["doa", "dead"] },
        { count: 5, metrics: ["grubby"] },
      ],
      doa: healthyMetric(10, 100, 5),
      dead: healthyMetric(10, 100, 10),
      age: healthyMetric(0, 100, 20),
      grubby: healthyMetric(5, 100, 31),
    }]),
  ]);
  const summary = buildHealthyItemsSummary(data, [], [], ["doa", "dead"]);
  assert.equal(summary.libraries[0].reviewItems, 10);
  assert.equal(summary.collections[0].reviewItems, 10);
});

test("rows without metric combinations expose no per-metric split", () => {
  const data = response("healthyitems", [
    lib("A", [{
      collectionCode: "X",
      totalItems: 100,
      doa: healthyMetric(80, 100, 20),
      dead: healthyMetric(80, 100, 20),
      age: healthyMetric(80, 100, 20),
      grubby: healthyMetric(80, 100, 20),
    }]),
  ]);
  const summary = buildHealthyItemsSummary(data, [], [], ["grubby", "age", "dead", "doa"]);
  assert.equal(summary.libraries[0].reviewItems, 320);
  assert.equal(summary.libraries[0].totalItems, 100);
  assert.equal(summary.libraries[0].percent, -220);
  assert.equal(buildOverallHealthSummary(data).healthyPercent, 0);
  assert.equal(summary.collections[0].reviewItems, 320);
  assert.deepEqual(summary.libraries[0].metricFindings, {});
  assert.equal(summary.collections[0].thresholdDeltaItems, 240);
  assert.equal(summary.collections[0].unhealthyTargetPercent, 80);
  assert.deepEqual(summary.collections[0].metricFindings, {});
});

test("metric findings attribute each shared item to one metric so they sum to the headline", () => {
  const data = response("healthyitems", [
    lib("A", [{
      collectionCode: "X",
      totalItems: 100,
      metricCombinations: [
        { count: 20, metrics: ["doa", "dead"] },
        { count: 10, metrics: ["dead"] },
        { count: 40, metrics: ["age"] },
        { count: 10, metrics: ["age", "grubby"] },
        { count: 20, metrics: ["grubby"] },
      ],
      doa: healthyMetric(20, 100, 5),
      dead: healthyMetric(30, 100, 5),
      age: healthyMetric(50, 100, 5),
      grubby: healthyMetric(30, 100, 5),
    }]),
  ]);
  const summary = buildHealthyItemsSummary(data, [], [], ["grubby", "age", "dead", "doa"]);
  const expected = { doa: 20, dead: 10, age: 50, grubby: 20 };
  assert.equal(summary.libraries[0].reviewItems, 100);
  assert.deepEqual(summary.libraries[0].metricFindings, expected);
  assert.deepEqual(summary.collections[0].metricFindings, expected);
  assert.equal(Object.values(summary.libraries[0].metricFindings).reduce((sum, count) => sum + count, 0), 100);

  const grubbyOnly = buildHealthyItemsSummary(data, [], [], ["grubby"]);
  assert.equal(grubbyOnly.libraries[0].reviewItems, 30);
  assert.deepEqual(grubbyOnly.libraries[0].metricFindings, { grubby: 30 });
});

test("overall health is unavailable when any library collection lacks a complete metric set", () => {
  const data = response("healthyitems", [
    lib("A", [{
      collectionCode: "X",
      totalItems: 100,
      doa: healthyMetric(1, 100, 5),
      dead: null,
      age: healthyMetric(1, 100, 25),
      grubby: healthyMetric(1, 100, 10),
    }]),
  ]);
  assert.deepEqual(buildOverallHealthSummary(data), {
    healthyPercent: null,
    totalItems: 0,
    unavailable: 1,
  });
});

test("overall health respects selected libraries, collections, and metrics without multiplying item totals", () => {
  const data = response("healthyitems", [
    lib("A", [
      healthyRow("X", 100, { doa: 5, dead: 5, age: 10, grubby: 20 }, { doa: 5, dead: 10, age: 25, grubby: 10 }),
      healthyRow("Y", 100, { doa: 5, dead: 5, age: 5, grubby: 5 }, { doa: 5, dead: 10, age: 25, grubby: 10 }),
    ]),
    lib("B", [
      healthyRow("X", 100, { doa: 0, dead: 0, age: 0, grubby: 40 }, { doa: 5, dead: 10, age: 25, grubby: 20 }),
    ]),
  ]);
  assert.deepEqual(buildOverallHealthSummary(data, ["A"], ["X"], ["age", "doa"]), {
    healthyPercent: 85,
    totalItems: 100,
    unavailable: 0,
  });
  assert.deepEqual(buildOverallHealthSummary(data, [], ["X"], ["age", "doa"]), {
    healthyPercent: 92.5,
    totalItems: 200,
    unavailable: 0,
  });
  assert.deepEqual(buildOverallHealthSummary(data, ["A"], ["Y"], ["grubby"]), {
    healthyPercent: 95,
    totalItems: 100,
    unavailable: 0,
  });

  const partialData = response("healthyitems", [
    lib("A", [{
      collectionCode: "X",
      totalItems: 100,
      doa: healthyMetric(10, 100, 5),
      dead: null,
      age: healthyMetric(0, 100, 25),
      grubby: healthyMetric(0, 100, 10),
    }]),
    lib("B", [{
      collectionCode: "Y",
      totalItems: 100,
      doa: healthyMetric(70, 100, 5),
      dead: null,
      age: healthyMetric(0, 100, 25),
      grubby: healthyMetric(0, 100, 10),
    }]),
  ]);
  assert.deepEqual(buildOverallHealthSummary(partialData, [], ["X"], ["doa"]), {
    healthyPercent: 90,
    totalItems: 100,
    unavailable: 0,
  });
  assert.deepEqual(buildOverallHealthSummary(partialData, [], [], ["doa"]), {
    healthyPercent: 60,
    totalItems: 200,
    unavailable: 0,
  });
  assert.deepEqual(buildOverallHealthSummary(partialData), {
    healthyPercent: null,
    totalItems: 0,
    unavailable: 2,
  });
});

test("library totals use matching item counts and the existing denominator even without a target", () => {
  const data = response("grubby", [
    lib("A", [row("X", 10, 50, 20), row("Y", 15, 50, 30)]),
    lib("B", [row("X", 2, 10, 20, 20)]),
    lib("C", [row("X", 0, 0, 20)]),
    lib("D", [row("X", 0, 10, null)]),
    lib("E", [row("X", 0, 10, 0)]),
    lib("F", [row("X", 5, 10, null), row("Y", 0, 10, 30)]),
  ]);
  assert.deepEqual(evaluateLibrary(data, "A"), { matchingItems: 25, totalItems: 100, target: 25 });
  assert.deepEqual(evaluateLibrary(data, "B"), { matchingItems: 2, totalItems: 20, target: 20 });
  assert.deepEqual(evaluateLibrary(data, "C"), { matchingItems: 0, totalItems: 0, target: null });
  assert.deepEqual(evaluateLibrary(data, "D"), { matchingItems: 0, totalItems: 10, target: null });
  assert.deepEqual(evaluateLibrary(data, "E"), { matchingItems: 0, totalItems: 10, target: 0 });
  assert.deepEqual(evaluateLibrary(data, "F"), { matchingItems: 5, totalItems: 20, target: 30 });
  assert.equal(evaluateLibrary(data, "missing"), null);
  assert.equal(weightedThreshold([{ totalItems: 0, thresholdValue: 5 }]), null);
});

test("collection gauge summaries classify flagged counts against each usable threshold", () => {
  const data = response("grubby", [
    lib("A", [
      row("X", 12, 80, 10, 100),
      row("Y", 10, 100, 10),
      row("Z", 5, 100, 10),
      row("W", 2, 10, null),
      row("V", 11, 10, 5),
    ]),
  ]);
  assert.deepEqual(buildCollectionGaugeSummaries(data, "A"), [
    {
      collectionCode: "X", reviewItems: 12, healthyItems: 88, totalItems: 100,
      unavailable: 0, hasData: true, percent: 88, unhealthyTargetPercent: 10,
      targetCoverage: { configured: 1, total: 1 }, thresholdStatus: "above",
      thresholdDeltaItems: 2, exceeded: true,
    },
    {
      collectionCode: "Y", reviewItems: 10, healthyItems: 90, totalItems: 100,
      unavailable: 0, hasData: true, percent: 90, unhealthyTargetPercent: 10,
      targetCoverage: { configured: 1, total: 1 }, thresholdStatus: "at",
      thresholdDeltaItems: 0, exceeded: false,
    },
    {
      collectionCode: "Z", reviewItems: 5, healthyItems: 95, totalItems: 100,
      unavailable: 0, hasData: true, percent: 95, unhealthyTargetPercent: 10,
      targetCoverage: { configured: 1, total: 1 }, thresholdStatus: "below",
      thresholdDeltaItems: 5, exceeded: false,
    },
    {
      collectionCode: "W", reviewItems: 2, healthyItems: 8, totalItems: 10,
      unavailable: 0, hasData: true, percent: 80, unhealthyTargetPercent: null,
      targetCoverage: { configured: 0, total: 1 }, thresholdStatus: null,
      thresholdDeltaItems: null, exceeded: false,
    },
    {
      collectionCode: "V", reviewItems: 0, healthyItems: 0, totalItems: 0,
      unavailable: 1, hasData: false, percent: null, unhealthyTargetPercent: null,
      targetCoverage: { configured: 0, total: 1 }, thresholdStatus: null,
      thresholdDeltaItems: null, exceeded: false,
    },
  ]);
  assert.equal(buildCollectionGaugeSummaries(data, "missing"), null);
});

test("library and collection summaries cross-filter over the selected chart data", () => {
  const data = response("grubby", [
    lib("A", [row("X", 20, 100, 10), row("Y", 5, 100, 10)]),
    lib("B", [row("X", 40, 100, 20), row("Y", 0, 100, 10)]),
  ]);
  const all = buildLibraryCollectionSummary(data, [], []);
  assert.deepEqual(all.libraries.map(({ code, reviewItems, totalItems }) =>
    ({ code, reviewItems, totalItems })), [
    { code: "A", reviewItems: 25, totalItems: 200 },
    { code: "B", reviewItems: 40, totalItems: 200 },
  ]);
  assert.equal(all.libraries[0].exceedingTargetBy, 10);
  assert.equal(all.libraries[1].exceedingTargetBy, 20);
  const collectionX = all.collections.find((item) => item.collectionCode === "X");
  assert.equal(collectionX.reviewItems, 60);
  assert.equal(collectionX.totalItems, 200);
  assert.equal(collectionX.unhealthyTargetPercent, 15);
  assert.equal(collectionX.thresholdDeltaItems, 30);
  assert.equal(collectionX.exceeded, true);

  const selectedCollection = buildLibraryCollectionSummary(data, [], ["Y"]);
  assert.deepEqual(selectedCollection.libraries.map(({ code, reviewItems, totalItems }) =>
    ({ code, reviewItems, totalItems })), [
    { code: "A", reviewItems: 5, totalItems: 100 },
    { code: "B", reviewItems: 0, totalItems: 100 },
  ]);
  assert.equal(selectedCollection.libraries[0].exceedingTargetBy, 0);

  const selectedLibrary = buildLibraryCollectionSummary(data, ["A"], []);
  assert.deepEqual(selectedLibrary.collections.map(({ collectionCode, reviewItems, totalItems }) =>
    ({ collectionCode, reviewItems, totalItems })), [
    { collectionCode: "X", reviewItems: 20, totalItems: 100 },
    { collectionCode: "Y", reviewItems: 5, totalItems: 100 },
  ]);
  const bothSelected = buildLibraryCollectionSummary(data, ["A"], ["Y"]);
  assert.equal(bothSelected.libraries[0].reviewItems, 5);
  assert.equal(bothSelected.libraries[0].totalItems, 100);
  assert.equal(bothSelected.collections.length, 2);
});

test("cross-filtered totals sum healthy items and denominators, including rows without targets", () => {
  const charts = {
    grubby: state(response("grubby", [
      lib("A", [row("X", 10, 100, 10)]), lib("B", [row("X", 30, 100, 10)]),
    ])),
    age: state(response("age", [
      lib("A", [row("X", 30, 100, 10)]), lib("B", [row("X", 0, 100, null)]),
    ])),
    dead: state(null, "unavailable"),
    doa: state(response("doa", [
      lib("A", [row("X", 5, 100, 10)]), lib("B", [row("X", 10, 100, 10)]),
    ])),
  };
  const summary = buildTargetsSummary(charts, [], []);
  assert.equal(summary.partial, true);
  assert.deepEqual(summary.libraries[0], { code: "A", reviewItems: 45, healthyItems: 255, totalItems: 300, unavailable: 1, hasData: true, percent: 85 });
  assert.deepEqual(summary.libraries[1], { code: "B", reviewItems: 40, healthyItems: 260, totalItems: 300, unavailable: 1, hasData: true, percent: 86.66666666666667 });
  assert.deepEqual(summary.types[0], {
    code: "grubby", reviewItems: 40, healthyItems: 160, totalItems: 200,
    unavailable: 0, hasData: true, percent: 80, healthyTargetPercent: 90,
    targetCoverage: { configured: 2, total: 2 }, detail: null,
  });
  assert.equal(summary.types[2].percent, null);
  assert.equal(summary.types[3].percent, 92.5);
  assert.equal(summary.types[3].reviewItems, 15);
  const filtered = buildTargetsSummary(charts, ["A"], ["grubby", "dead"]);
  assert.equal(filtered.libraries[0].percent, 90);
  assert.equal(filtered.libraries[1].percent, 70);
  assert.deepEqual(filtered.types[0].detail, { matchingItems: 10, totalItems: 100, target: 10 });
  assert.equal(filtered.types[1].percent, 70);
  assert.equal(buildTargetsSummary({ ...charts, age: state(null, null, true) }, [], []).partial, true);
});

test("summary Grubby gauge complements collection counts for a selected library", () => {
  const charts = {
    grubby: state(response("grubby", [
      lib("North Fitzroy", [row("J-ANIMALS", 67, 105, 10), row("PIC-BOOK", 2346, 4073, 10), row("OTHER", 4819, 24904, null)]),
      lib("Other", [row("X", 100, 1000, 10)]),
    ])),
    age: state(response("age", [])),
    dead: state(response("dead", [])),
    doa: state(response("doa", [])),
  };
  const selected = buildTargetsSummary(charts, ["North Fitzroy"], []);
  const grubby = selected.types[0];
  assert.equal(grubby.reviewItems, 7232);
  assert.equal(grubby.healthyItems, 21850);
  assert.equal(grubby.totalItems, 29082);
  assert.equal(grubby.percent.toFixed(2), "75.13");
  assert.equal(grubby.unavailable, 0);
  const combined = buildTargetsSummary(charts, [], []).types[0];
  assert.equal(combined.reviewItems, 7332);
  assert.equal(combined.healthyItems, 22750);
  assert.equal(combined.totalItems, 30082);
});

test("zero counts and zero denominators are distinct from unavailable data", () => {
  const charts = {
    grubby: state(response("grubby", [lib("A", [row("X", 0, 0, null)])])),
    age: state(response("age", [lib("A", [row("X", 0, 5, null)])])),
    dead: state(null, "unavailable"),
    doa: state(null, "unavailable"),
  };
  const summary = buildTargetsSummary(charts, ["A"], []);
  assert.equal(summary.types[0].hasData, true);
  assert.equal(summary.types[0].reviewItems, 0);
  assert.equal(summary.types[0].percent, null);
  assert.equal(summary.types[1].percent, 100);
  assert.equal(summary.types[2].hasData, false);
  assert.equal(summary.libraries[0].healthyItems, 5);
  assert.equal(summary.libraries[0].totalItems, 5);
});

test("healthy counts use the established lost-item denominator and handle percentage boundaries", () => {
  const charts = {
    grubby: state(response("grubby", [lib("A", [row("X", 5, 80, null, 100)])])),
    age: state(response("age", [lib("A", [row("X", 100, 100, null)])])),
    dead: state(response("dead", [lib("A", [row("X", 0, 100, null)])])),
    doa: state(response("doa", [lib("A", [row("X", 20, 100, 5)])])),
  };
  const summary = buildTargetsSummary(charts, ["A"], []);
  assert.equal(summary.types[0].healthyItems, 95);
  assert.equal(summary.types[0].reviewItems, 5);
  assert.equal(summary.types[0].percent, 95);
  assert.equal(summary.types[1].healthyItems, 0);
  assert.equal(summary.types[1].percent, 0);
  assert.equal(summary.types[2].healthyItems, 100);
  assert.equal(summary.types[2].percent, 100);
});

test("inconsistent collection counts are unavailable rather than negative healthy items", () => {
  const charts = {
    grubby: state(response("grubby", [
      lib("A", [row("X", 150, 100, null), row("Y", 0, 100, null)]),
      lib("B", [row("X", 5, 100, null)]),
    ])),
    age: state(null, "unavailable"),
    dead: state(null, "unavailable"),
    doa: state(null, "unavailable"),
  };
  const summary = buildTargetsSummary(charts, [], ["grubby"]);
  assert.equal(summary.libraries[0].hasData, false);
  assert.equal(summary.libraries[0].unavailable, 1);
  assert.equal(summary.types[0].healthyItems, 95);
  assert.equal(summary.types[0].unavailable, 1);
  assert.equal(summary.types[0].percent, 95);
});

test("DOA contributes to default healthy totals and exposes its target detail", () => {
  const charts = {
    grubby: state(response("grubby", [lib("A", [row("X", 20, 100, 10)])])),
    age: state(response("age", [lib("A", [row("X", 25, 100, 10)])])),
    dead: state(response("dead", [lib("A", [row("X", 10, 100, 10)])])),
    doa: state(response("doa", [lib("A", [row("X", 5, 100, 7)])])),
  };
  const allTypes = buildTargetsSummary(charts, [], []);
  assert.equal(allTypes.libraries[0].reviewItems, 60);
  assert.equal(allTypes.libraries[0].healthyItems, 340);
  assert.equal(allTypes.libraries[0].totalItems, 400);
  assert.equal(allTypes.types[3].code, "doa");
  assert.equal(allTypes.types[3].reviewItems, 5);
  assert.equal(allTypes.types[3].percent, 95);
  assert.deepEqual(allTypes.types[3].detail, { matchingItems: 5, totalItems: 100, target: 7 });

  const doaOnly = buildTargetsSummary(charts, ["A"], ["doa"]);
  assert.equal(doaOnly.libraries[0].reviewItems, 5);
  assert.equal(doaOnly.libraries[0].percent, 95);
  assert.equal(doaOnly.types[3].percent, 95);
});

test("chart targets are weighted by item totals and disclose missing target coverage", () => {
  const charts = {
    grubby: state(response("grubby", [
      lib("A", [row("X", 100, 1000, 10)]),
      lib("B", [row("X", 300, 1000, 30)]),
      lib("C", [row("X", 200, 1000, null)]),
    ])),
    age: state(response("age", [])),
    dead: state(response("dead", [])),
    doa: state(response("doa", [])),
  };
  const combined = buildTargetsSummary(charts, [], ["grubby"]).types[0];
  assert.equal(combined.totalItems, 3000);
  assert.equal(combined.healthyTargetPercent, 80);
  assert.deepEqual(combined.targetCoverage, { configured: 2, total: 3 });

  const selected = buildTargetsSummary(charts, ["A"], ["grubby"]).types[0];
  assert.equal(selected.healthyTargetPercent, 90);
  assert.deepEqual(selected.targetCoverage, { configured: 1, total: 1 });

  const noTarget = buildTargetsSummary(charts, ["C"], ["grubby"]).types[0];
  assert.equal(noTarget.healthyTargetPercent, null);
  assert.deepEqual(noTarget.targetCoverage, { configured: 0, total: 1 });
});

test("chart target boundaries support zero and full healthy targets", () => {
  const charts = {
    grubby: state(response("grubby", [
      lib("Zero", [row("X", 100, 100, 100)]),
      lib("Full", [row("X", 0, 100, 0)]),
    ])),
    age: state(response("age", [])),
    dead: state(response("dead", [])),
    doa: state(response("doa", [])),
  };
  const zeroTarget = buildTargetsSummary(charts, ["Zero"], ["grubby"]).types[0];
  const fullTarget = buildTargetsSummary(charts, ["Full"], ["grubby"]).types[0];
  assert.equal(zeroTarget.healthyTargetPercent, 0);
  assert.equal(fullTarget.healthyTargetPercent, 100);
});
