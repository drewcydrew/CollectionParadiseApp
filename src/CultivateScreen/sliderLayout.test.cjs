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
  COMPACT_SLIDER_PROFILE,
  FULL_SLIDER_PROFILE,
  getSliderProfile,
} = require("./sliderLayout.ts");

test("the default profile keeps the legacy slider geometry used by other screens", () => {
  assert.equal(getSliderProfile(), FULL_SLIDER_PROFILE);
  assert.equal(getSliderProfile(false), FULL_SLIDER_PROFILE);
  assert.deepEqual(FULL_SLIDER_PROFILE, {
    height: 160,
    baseline: 80,
    barMax: 70,
    trackTop: 62,
    bandTop: 4,
    bandHeight: 77,
    markerBottom: 20,
    bubbleBottom: 80,
    maxBubbleBottom: 93,
    containerMarginTop: 10,
    groupMarginBottom: 16,
    showLabels: true,
  });
});

test("the compact profile is shorter and keeps every element inside the chart", () => {
  const p = getSliderProfile(true);
  assert.equal(p, COMPACT_SLIDER_PROFILE);
  assert.ok(p.height < FULL_SLIDER_PROFILE.height / 1.5);
  // Bars rise from the baseline and stay inside the chart.
  assert.ok(p.baseline - p.barMax >= 0);
  assert.ok(p.baseline < p.height);
  // The allowance band spans the bars down to the baseline.
  assert.ok(p.bandTop >= 0 && p.bandTop + p.bandHeight >= p.baseline && p.bandTop + p.bandHeight <= p.baseline + 2);
  // The 20px thumb is centred on the track, a couple of pixels under the baseline, as in the full profile.
  const thumbCentre = p.trackTop + 20;
  assert.ok(Math.abs(thumbCentre - p.baseline) <= 3);
  // Tick marks (about 23px tall) sit below the thumb and inside the chart.
  const tickTop = p.height - p.markerBottom - 23;
  assert.ok(tickTop >= thumbCentre + 10);
  assert.ok(p.markerBottom >= 0);
  assert.equal(p.showLabels, false);
  assert.equal(p.bubbleBottom, p.height - p.baseline);
  assert.equal(p.maxBubbleBottom - p.bubbleBottom, FULL_SLIDER_PROFILE.maxBubbleBottom - FULL_SLIDER_PROFILE.bubbleBottom);
});
