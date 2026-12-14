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
  RING_GAP_DEGREES,
  buildLibraryRing,
  buildRingSlices,
  buildTargetTick,
} = require("./libraryGaugeGeometry.ts");
const {
  getLibraryBodyLayout,
  getLibraryGridPlan,
  getNativeLibraryBodyLayout,
  getNativeLibraryPlan,
  splitRowsByCounts,
} = require("./libraryGridPlan.ts");

const GAP = 8;
const desktopFrame = { frameWidth: 668, frameHeight: 488, gap: GAP };
const stackedFrame = { frameWidth: 342, frameHeight: 984, gap: GAP, maxCellHeight: 240 };

test("ring slices are separated by a constant gap and never overlap", () => {
  const slices = buildRingSlices([
    { key: "a", weight: 10 },
    { key: "b", weight: 30 },
    { key: "c", weight: 60 },
  ]);
  assert.deepEqual(slices.map((slice) => slice.key), ["a", "b", "c"]);
  slices.forEach((slice, index) => {
    const next = slices[(index + 1) % slices.length];
    const gap = ((next.startDegrees - slice.endDegrees) % 360 + 360) % 360;
    assert.ok(Math.abs(gap - RING_GAP_DEGREES) < 1e-9, `gap after ${slice.key} was ${gap}`);
  });
});

test("a lone slice is a closed ring and zero-weight slices are dropped", () => {
  const slices = buildRingSlices([{ key: "only", weight: 4 }, { key: "none", weight: 0 }]);
  assert.equal(slices.length, 1);
  assert.equal(slices[0].endDegrees - slices[0].startDegrees, 360);
  assert.equal((slices[0].path.match(/A/g) ?? []).length, 2);
  assert.deepEqual(buildRingSlices([]), []);
});

test("tiny slices stay visible instead of collapsing into the gap", () => {
  const [tiny] = buildRingSlices([{ key: "tiny", weight: 0.1 }, { key: "rest", weight: 99.9 }]);
  assert.ok(tiny.endDegrees - tiny.startDegrees >= 1.5);
});

test("library ring runs attributes clockwise from 12 o'clock and closes with the healthy remainder", () => {
  const slices = buildLibraryRing(0.3, [
    { metric: "doa", count: 10 },
    { metric: "dead", count: 10 },
    { metric: "age", count: 15 },
    { metric: "grubby", count: 25 },
  ]);
  assert.deepEqual(slices.map((slice) => slice.key), ["doa", "dead", "age", "grubby", "healthy"]);
  assert.ok(Math.abs(slices[0].startDegrees - (9 - (18 - RING_GAP_DEGREES) / 2)) < 1e-9);
  const healthy = slices[4];
  assert.ok(Math.abs((healthy.endDegrees - healthy.startDegrees) - (252 - RING_GAP_DEGREES)) < 1e-9);
});

test("library ring has no healthy slice at 100% unhealthy and no attribute slices at 0%", () => {
  const allUnhealthy = buildLibraryRing(1, [{ metric: "doa", count: 1 }, { metric: "dead", count: 1 }]);
  assert.deepEqual(allUnhealthy.map((slice) => slice.key), ["doa", "dead"]);
  const noneUnhealthy = buildLibraryRing(0, [{ metric: "doa", count: 5 }]);
  assert.deepEqual(noneUnhealthy.map((slice) => slice.key), ["healthy"]);
  assert.deepEqual(buildLibraryRing(0.2, []).map((slice) => slice.key), ["unattributed", "healthy"]);
});

test("the target tick sits at the target share of the ring and is hidden at the extremes", () => {
  const quarter = buildTargetTick(25);
  assert.ok(quarter.x2 > quarter.x1 && Math.abs(quarter.y1 - 50) < 1e-9 && Math.abs(quarter.y2 - 50) < 1e-9);
  const half = buildTargetTick(50);
  assert.ok(half.y2 > half.y1 && Math.abs(half.x1 - 50) < 1e-9);
  assert.equal(buildTargetTick(null), null);
  assert.equal(buildTargetTick(0), null);
  assert.equal(buildTargetTick(100), null);
});

test("every library count fills the frame with no empty cell", () => {
  for (const [name, input] of [["desktop", desktopFrame], ["stacked", stackedFrame]]) {
    for (let count = 1; count <= 12; count += 1) {
      const plan = getLibraryGridPlan({ count, ...input });
      assert.equal(plan.rows.reduce((sum, cards) => sum + cards, 0), count, `${name} ${count}`);
      assert.ok(plan.rows.every((cards) => cards > 0), `${name} ${count} has an empty row`);
      assert.ok(plan.gridHeight <= input.frameHeight + 1e-9, `${name} ${count} overflows the frame`);
      plan.rows.forEach((cards, index) => {
        const used = plan.cellWidths[index] * cards + (cards - 1) * GAP;
        assert.ok(Math.abs(used - input.frameWidth) < 1e-9, `${name} ${count} row ${index} is not full width`);
      });
    }
  }
});

test("desktop plans give one to five libraries a full, even layout", () => {
  const rowsFor = (count, frame = desktopFrame) => getLibraryGridPlan({ count, ...frame }).rows;
  assert.deepEqual(rowsFor(1), [1]);
  assert.deepEqual(rowsFor(2), [2]);
  assert.deepEqual(rowsFor(3), [3]);
  assert.deepEqual(rowsFor(4), [2, 2]);
  assert.deepEqual(rowsFor(5), [3, 2]);
  assert.deepEqual(rowsFor(3, { frameWidth: 568, frameHeight: 488, gap: GAP }), [2, 1]);
  const single = getLibraryGridPlan({ count: 1, ...desktopFrame });
  assert.equal(single.cellHeight, 488);
  assert.equal(single.cellWidths[0], 668);
});

test("stacked layouts cap card height and shrink the grid to its content", () => {
  const single = getLibraryGridPlan({ count: 1, ...stackedFrame });
  assert.deepEqual([single.rows, single.cellHeight, single.gridHeight], [[1], 240, 240]);
  const pair = getLibraryGridPlan({ count: 2, ...stackedFrame });
  assert.deepEqual([pair.rows, pair.gridHeight], [[1, 1], 2 * 240 + GAP]);
});

test("native library rows stretch to the full width and stay even", () => {
  const plan = getNativeLibraryPlan(3, 2, 500, GAP);
  assert.deepEqual(plan, { rows: [2, 1], cellWidths: [246, 500] });
  assert.deepEqual(splitRowsByCounts(["a", "b", "c"], plan.rows), [["a", "b"], ["c"]]);
  assert.deepEqual(getNativeLibraryPlan(4, 3, 974, GAP).rows, [2, 2]);
  assert.deepEqual(getNativeLibraryPlan(1, 3, 974, GAP), { rows: [1], cellWidths: [974] });
  assert.deepEqual(getNativeLibraryPlan(0, 3, 974, GAP), { rows: [], cellWidths: [] });
});

test("native library bodies fit the card width with readable text and a legend", () => {
  for (const width of [270, 300, 319, 355, 718, 974]) {
    const layout = getNativeLibraryBodyLayout(width, 4);
    assert.ok(layout.scale >= 0.85, `${width} scale`);
    assert.ok(layout.showLegend, `${width} legend`);
    assert.ok(layout.donutSize >= 100, `${width} donut`);
    assert.equal(layout.orientation, "side");
    assert.ok(layout.donutSize + layout.gap + layout.textWidth <= width - 28 + 1e-9, `${width} overflows`);
  }
});

test("card body layout picks side-by-side for wide bodies and stacked for tall narrow ones", () => {
  const wide = getLibraryBodyLayout(644, 373);
  assert.equal(wide.orientation, "side");
  assert.equal(wide.donutSize, 300);
  assert.ok(wide.showLegend);
  assert.ok(wide.donutSize + wide.gap + wide.textWidth <= 644 + 1e-9);
  const tall = getLibraryBodyLayout(190, 373);
  assert.equal(tall.orientation, "stacked");
  assert.ok(tall.donutSize > 150 && tall.donutSize <= 190);
});

test("card body layout never exceeds its body and keeps text readable", () => {
  for (const width of [120, 190, 306, 428, 644, 1000]) {
    for (const height of [60, 125, 200, 373, 500]) {
      const layout = getLibraryBodyLayout(width, height);
      assert.ok(layout.scale >= 0.7 - 1e-9 && layout.scale <= 1.6 + 1e-9, `${width}x${height} scale`);
      if (layout.orientation === "side") {
        assert.ok(layout.donutSize + layout.gap <= width + 1e-9 || width < 140, `${width}x${height} side width`);
        assert.ok(layout.donutSize <= height + 1e-9 || height < 48, `${width}x${height} side height`);
      } else {
        assert.ok(layout.donutSize <= width + 1e-9, `${width}x${height} stacked width`);
      }
    }
  }
});
