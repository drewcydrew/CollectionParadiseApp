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
const { resolveUnhealthyCascade, resolveUnhealthySelection } = require("./unhealthyCascade.ts");

const metric = (matchingItems, totalItems, thresholdValue) => ({ matchingItems, totalItems, thresholdValue });
const row = (collectionCode, totalItems, counts) => ({
  collectionCode,
  totalItems,
  doa: metric(counts.doa ?? 0, totalItems, 10),
  dead: metric(counts.dead ?? 0, totalItems, 10),
  age: metric(counts.age ?? 0, totalItems, 10),
  grubby: metric(counts.grubby ?? 0, totalItems, 10),
});
const library = (libraryCode, collections) => ({ libraryCode, collections });
const ALL = ["grubby", "age", "dead", "doa"];
const input = (data, overrides = {}) => ({
  data, libraries: [], collections: [], selectedMetrics: ALL, onlyUnhealthy: true, ...overrides,
});

// Library A has a badly over-target collection X; B, C and D are large and healthy, so across all
// libraries the same collection looks fine.
const dilutedData = () => ({
  chartType: "healthyitems",
  byLibrary: [
    library("A", [row("X", 100, { doa: 30, dead: 30, age: 30 }), row("Y", 100, {})]),
    library("B", [row("X", 1000, {}), row("Y", 1000, {})]),
    library("C", [row("X", 1000, {}), row("Y", 1000, {})]),
    library("D", [row("X", 1000, {}), row("Y", 1000, {})]),
  ],
});

test("only unhealthy selects unhealthy libraries, then their unhealthy metrics and collections", () => {
  const cascade = resolveUnhealthyCascade(input(dilutedData()));
  assert.equal(cascade.active, true);
  assert.deepEqual(cascade.libraries, ["A"]);
  assert.deepEqual(cascade.metrics, ["age", "dead", "doa"]);
  assert.deepEqual(cascade.collections, ["X"], "A's over-target collection is not averaged away by B, C and D");
  assert.deepEqual(cascade.auto, { libraries: true, metrics: true, collections: true });
  assert.deepEqual(cascade.show.collections, ["X"]);
  assert.deepEqual(cascade.counts.libraries, { total: 4, over: 1 });
  assert.equal(cascade.counts.metrics.over, 3);
  assert.equal(cascade.counts.collections.over, 1);
  assert.equal(cascade.noUnhealthyLibraries, false);
});

test("a manual choice replaces the automatic one at that level and later levels still cascade", () => {
  const manualMetric = resolveUnhealthyCascade(input(dilutedData(), { selectedMetrics: ["age"] }));
  assert.deepEqual(manualMetric.libraries, ["A"]);
  assert.deepEqual(manualMetric.metrics, ["age"]);
  assert.deepEqual(manualMetric.collections, ["X"]);
  assert.deepEqual(manualMetric.auto, { libraries: true, metrics: false, collections: true });

  const manualLibrary = resolveUnhealthyCascade(input(dilutedData(), { libraries: ["B"] }));
  assert.deepEqual(manualLibrary.libraries, ["B"]);
  assert.deepEqual(manualLibrary.collections, [], "B has nothing over target");
  assert.deepEqual(manualLibrary.show.libraries, ["A", "B"], "unhealthy libraries stay available to pick");

  const manualCollection = resolveUnhealthyCascade(input(dilutedData(), { collections: ["Y"] }));
  assert.deepEqual(manualCollection.collections, ["Y"]);
  assert.deepEqual(manualCollection.summaryCollections, ["Y"]);
  assert.deepEqual(manualCollection.show.collections, ["Y"], "libraries are judged within the chosen collection, and Y is healthy everywhere");
});

test("a metric or collection is unhealthy if it is over target in any unhealthy library", () => {
  const data = dilutedData();
  data.byLibrary[1] = library("B", [row("X", 100, {}), row("Y", 100, { grubby: 60, age: 60 })]);
  const cascade = resolveUnhealthyCascade(input(data));
  assert.deepEqual(cascade.libraries, ["A", "B"]);
  assert.deepEqual(cascade.collections.sort(), ["X", "Y"]);
  assert.deepEqual(cascade.metrics, ["grubby", "age", "dead", "doa"]);
});

test("with nothing over target the cascade is empty rather than unfiltered", () => {
  const healthy = { chartType: "healthyitems", byLibrary: [library("A", [row("X", 100, {})])] };
  const cascade = resolveUnhealthyCascade(input(healthy));
  assert.equal(cascade.noUnhealthyLibraries, true);
  assert.deepEqual(cascade.libraries, []);
  assert.deepEqual(cascade.show, { libraries: [], metrics: [], collections: [] });
  assert.deepEqual(cascade.counts.libraries, { total: 1, over: 0 });
});

test("it is a passthrough when off or without data", () => {
  const off = resolveUnhealthyCascade(input(dilutedData(), { onlyUnhealthy: false, libraries: ["B"] }));
  assert.equal(off.active, false);
  assert.deepEqual(off.libraries, ["B"]);
  assert.equal(resolveUnhealthyCascade(input(null)).active, false);
});

test("select unhealthy items targets exactly the cards that are over target, each card on its own aggregate", () => {
  // A is over target on its own, but across all libraries X and the attributes look healthy, as their cards do.
  const selection = resolveUnhealthySelection(dilutedData());
  assert.deepEqual(selection.libraries, ["A"]);
  assert.deepEqual(selection.metrics, ALL, "no attribute card is over target, so attributes stay un-narrowed");
  assert.deepEqual(selection.collections, []);
});

test("pressing select unhealthy items again follows cards that become unhealthy under the new targets", () => {
  const first = resolveUnhealthySelection(dilutedData());
  assert.deepEqual(first.libraries, ["A"]);
  const second = resolveUnhealthySelection(dilutedData(), first);
  assert.deepEqual(second, { libraries: ["A"], metrics: ["age", "dead", "doa"], collections: ["X"] });
  assert.equal(resolveUnhealthySelection(dilutedData(), second), null, "nothing changes once the targets have converged");
});

test("select unhealthy items still targets over-target attributes and collections when every library is within target", () => {
  // Libraries and collections each allow 40% unhealthy (the four 10% limits). The library total is 30%, within target;
  // collection X is 60% and the Dead attribute is 30% against its 10%.
  const data = {
    chartType: "healthyitems",
    byLibrary: [library("A", [row("X", 100, { dead: 60 }), row("Y", 100, {})])],
  };
  const selection = resolveUnhealthySelection(data);
  assert.notEqual(selection, null);
  assert.deepEqual(selection.libraries, [], "a within-target library is left un-narrowed");
  assert.deepEqual(selection.metrics, ["dead"]);
  assert.deepEqual(selection.collections, ["X"]);
});

test("select unhealthy items has nothing to apply when no card is over target", () => {
  const healthy = { chartType: "healthyitems", byLibrary: [library("A", [row("X", 100, {})])] };
  assert.equal(resolveUnhealthySelection(healthy), null);
  assert.equal(resolveUnhealthySelection(null), null);
});
