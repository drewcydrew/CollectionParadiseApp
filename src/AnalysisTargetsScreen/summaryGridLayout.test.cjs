const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, filename);
};
const {
  NATIVE_MIN_COLLECTION_CARD_WIDTH,
  NATIVE_MIN_LIBRARY_CARD_WIDTH,
  NATIVE_MIN_METRIC_CARD_WIDTH,
  getNativeGridColumns,
  getTargetLabelLayout,
} = require("./summaryGridLayout.ts");

const columnsFor = (width, fontScale) => [
  getNativeGridColumns(width, NATIVE_MIN_LIBRARY_CARD_WIDTH, fontScale),
  getNativeGridColumns(width, NATIVE_MIN_METRIC_CARD_WIDTH, fontScale, [1, 2, 4]),
  getNativeGridColumns(width, NATIVE_MIN_COLLECTION_CARD_WIDTH, fontScale),
];

test("native columns follow the width: phone, iPad portrait and iPad landscape", () => {
  assert.deepEqual(columnsFor(325), [1, 1, 1]);
  assert.deepEqual(columnsFor(718), [2, 2, 3]);
  assert.deepEqual(columnsFor(974), [3, 4, 4]);
  assert.deepEqual(columnsFor(1), [1, 1, 1]);
});

test("larger system text gives fewer native columns and smaller text never gives more", () => {
  assert.deepEqual(columnsFor(974, 1.5), [2, 2, 2]);
  assert.deepEqual(columnsFor(718, 0.8), columnsFor(718, 1));
});

test("web target labels keep their positions and 15/85 cut-offs", () => {
  assert.deepEqual(getTargetLabelLayout(null), { placement: null, showMinimum: true, showMaximum: true });
  assert.deepEqual(getTargetLabelLayout(14), {
    placement: { left: "14%", alignItems: "flex-start" }, showMinimum: false, showMaximum: true,
  });
  for (const position of [15, 50, 85]) {
    assert.deepEqual(getTargetLabelLayout(position), {
      placement: { left: `${position}%`, marginLeft: -40 }, showMinimum: true, showMaximum: true,
    });
  }
  assert.deepEqual(getTargetLabelLayout(86), {
    placement: { right: "14%", alignItems: "flex-end" }, showMinimum: true, showMaximum: false,
  });
});

test("native target labels drop the scale label they would run into", () => {
  // Target 15% on a 20% scale: the label used to collide with "20%".
  assert.deepEqual(getTargetLabelLayout(75, true), {
    placement: { left: "75%", marginLeft: -50 }, showMinimum: true, showMaximum: false,
  });
  assert.equal(getTargetLabelLayout(25, true).showMinimum, false);
  const middle = getTargetLabelLayout(50, true);
  assert.ok(middle.showMinimum && middle.showMaximum);
});
