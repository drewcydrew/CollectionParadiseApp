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
const {
  MAX_BATCH_EDIT_COMBINATIONS,
  chipValue,
  describeCoverage,
  describeCropScope,
  describeTargetScope,
  getEditLimitsLabel,
  getEditLimitsState,
  getTargetingGuide,
} = require("./targetingGuide.ts");

test("the scope line counts targeted libraries, collections and attributes", () => {
  assert.equal(
    describeTargetScope({
      libraries: ["A", "B"],
      collections: ["X", "Y", "Z"],
      metrics: ["grubby", "age"],
      allMetricsSelected: false,
    }),
    "2 libraries × 3 collections · Grubby and Old",
  );
  assert.equal(
    describeTargetScope({ libraries: [], collections: ["X"], metrics: [], allMetricsSelected: true }),
    "all shown libraries × 1 collection · all health attributes",
  );
});

test("coverage names the library and collection instead of counting combinations", () => {
  assert.equal(describeCoverage(["Jasmine"], ["HISTORICAL"]), "Jasmine / HISTORICAL");
  assert.equal(describeCoverage(["Jasmine"], ["X", "Y", "Z"]), "3 collections in Jasmine");
  assert.equal(describeCoverage(["A", "B"], ["HISTORICAL"]), "HISTORICAL across 2 libraries");
  assert.equal(describeCoverage(["A", "B", "C"], ["X", "Y"]), "3 libraries × 2 collections");
  assert.doesNotMatch(describeCoverage(["A", "B"], ["X", "Y"]), /pair/i);
});

test("a header chip shows the code when one is selected and the count otherwise", () => {
  assert.equal(chipValue(["Jasmine Library"]), "Jasmine Library");
  assert.equal(chipValue(["A", "B"]), "2 selected");
});

test("the guide explains what Edit limits will do for the current targeting", () => {
  const base = { hasLibraryOrCollection: true, pairCount: 3, metricCount: 4, allMetricsSelected: true };
  assert.match(getTargetingGuide({ ...base, hasLibraryOrCollection: false, pairCount: null }), /Counting everything/);
  assert.match(getTargetingGuide({ ...base, pairCount: 1 }), /just that library and collection/);
  assert.match(getTargetingGuide(base), /every targeted library and collection at once/);
  assert.doesNotMatch(getTargetingGuide(base), /pair/i);
  assert.match(
    getTargetingGuide({ ...base, metricCount: 2, allMetricsSelected: false }),
    /the 2 targeted attributes/,
  );
  assert.match(
    getTargetingGuide({ ...base, hasLibraryOrCollection: false, allMetricsSelected: false, metricCount: 1 }),
    /Health attributes are targeted/,
  );
});

test("Edit limits is disabled with a reason when there is nothing to edit or too much", () => {
  assert.equal(getEditLimitsState(true, null).enabled, false);
  assert.match(getEditLimitsState(true, 0).reason, /nothing in common/);
  assert.equal(getEditLimitsState(true, 2).reason, null);
  assert.match(getEditLimitsState(false, 2).reason, /every shown library and collection/);
  const tooMany = getEditLimitsState(true, MAX_BATCH_EDIT_COMBINATIONS + 1);
  assert.equal(tooMany.enabled, false);
  assert.match(tooMany.reason, /Too many to edit at once/);
  assert.doesNotMatch(tooMany.reason, /pair/i);
  assert.equal(getEditLimitsLabel(1, 7), "Edit limits (1 library, 7 collections, all 4 attributes)");
  assert.equal(getEditLimitsLabel(1, 20, 2, false), "Edit limits (1 library, 20 collections, 2 attributes)");
  assert.equal(getEditLimitsLabel(2, 1, 1, false), "Edit limits (2 libraries, 1 collection, 1 attribute)");
  assert.equal(getEditLimitsLabel(0, 0), "Edit limits");
});

test("the crop summary names the attributes, scope and size", () => {
  assert.equal(
    describeCropScope({
      metrics: ["grubby"],
      allMetricsSelected: false,
      libraries: ["A"],
      collections: ["X", "Y"],
      size: 412,
    }),
    "This crop holds unhealthy Grubby items at A in X, Y (about 412 items). Limits are not changed.",
  );
  assert.equal(
    describeCropScope({ metrics: [], allMetricsSelected: true, libraries: [], collections: [], size: null }),
    "This crop holds unhealthy items across all libraries and collections. Limits are not changed.",
  );
});
