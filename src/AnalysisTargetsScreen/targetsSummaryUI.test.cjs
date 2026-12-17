const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const ts = require("typescript");
const { JSDOM } = require("jsdom");

const compile = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
  }).outputText, filename);
};
require.extensions[".ts"] = compile;
require.extensions[".tsx"] = compile;
const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>");
global.window = dom.window;
global.document = dom.window.document;
global.navigator = dom.window.navigator;
global.IS_REACT_ACT_ENVIRONMENT = true;
const React = require("react");
const { act } = React;
const { createRoot } = require("react-dom/client");
const animatedSharedValues = [];
const appStateListeners = [];
const animatedReactions = [];

const originalLoad = Module._load;
let requestHandler;
let endpoint = "server";
let viewportWidth = 1200;
const platform = { OS: "web" };
const cropTargetOpenRequests = [];
const cropScopeSummaries = [];
const saveTargetsMetricValueRequests = [];
let saveTargetsMetricValueHandler = async () => {};
const statisticsRequests = [];
const statisticsResponse = {
  count: 200,
  charges_distribution: [[10, 2], [30, 5], [45, 3]],
  inactivity_distribution: [[1, 1]],
  doa_months_distribution: [[3, 4], [12, 6]],
  age_months_distribution: [[36, 8], [96, 12]],
};
const colours = {
  text: "#111",
  primary: "#070",
  secondary: "#a0a",
  tertiary: "#aa0",
  quaternary: "#a00",
  border: "#aaa",
  warning: "#a00",
  background: "#fff",
};
const element = (tag) => ({ children, accessibilityLabel, accessibilityState, accessibilityRole, onPress, onFocus, onBlur, ...props }) => {
  const resolvedStyle = (Array.isArray(props.style) ? props.style : [props.style])
    .filter(Boolean).reduce((combined, style) => ({ ...combined, ...style }), {});
  return React.createElement(
    tag,
    {
      "aria-label": accessibilityLabel,
      "aria-description": props.accessibilityHint,
      "aria-selected": accessibilityState?.selected,
      "aria-checked": accessibilityState?.checked,
      "aria-busy": accessibilityState?.busy,
      "data-testid": props.testID,
      "data-background-color": resolvedStyle.backgroundColor,
      "data-border-width": resolvedStyle.borderWidth,
      "data-border-color": resolvedStyle.borderColor,
      "data-flex": resolvedStyle.flex,
      "data-flex-basis": resolvedStyle.flexBasis,
      "data-flex-direction": resolvedStyle.flexDirection,
      "data-flex-wrap": resolvedStyle.flexWrap,
      "data-align-self": resolvedStyle.alignSelf,
      "data-left": resolvedStyle.left,
      "data-width": resolvedStyle.width,
      "data-max-width": resolvedStyle.maxWidth,
      "data-height": resolvedStyle.height,
      role: accessibilityRole,
      onClick: onPress,
      onFocus,
      onBlur,
      ...(tag === "button" ? { type: "button", disabled: props.disabled } : {}),
    },
    children,
  );
};
const Button = ({ label, onPress, accessibilityLabel, accessibilityHint, disabled }) =>
  React.createElement("button", { onClick: onPress, "aria-label": accessibilityLabel, "aria-description": accessibilityHint, disabled, type: "button" }, label);
Module._load = function (request, parent, isMain) {
  if (request === "react-native-reanimated") return {
    Easing: { cubic: () => (value) => value, out: (easing) => easing },
    cancelAnimation: () => {},
    runOnJS: (callback) => callback,
    useAnimatedReaction: (prepare, react) => React.useEffect(() => {
      const reaction = { prepare, react };
      animatedReactions.push(reaction);
      return () => {
        const index = animatedReactions.indexOf(reaction);
        if (index >= 0) animatedReactions.splice(index, 1);
      };
    }, []),
    useReducedMotion: () => false,
    useSharedValue: (value) => {
      const sharedValue = React.useRef({ value });
      if (!animatedSharedValues.includes(sharedValue.current)) animatedSharedValues.push(sharedValue.current);
      return sharedValue.current;
    },
    withTiming: (value) => value,
  };
  if (request === "react-native") return {
    ActivityIndicator: element("span"), Pressable: element("button"), Text: element("span"),
    View: element("div"), StyleSheet: { create: (styles) => styles, absoluteFillObject: {} },
    Platform: platform,
    Modal: ({ visible, children }) => (visible ? React.createElement("section", { "data-testid": "metric-value-modal" }, children) : null),
    TextInput: ({ value, onChangeText, accessibilityLabel, placeholder }) =>
      React.createElement("input", { value, placeholder, "aria-label": accessibilityLabel, onChange: (event) => onChangeText(event.target.value) }),
    TouchableWithoutFeedback: ({ children }) => children,
    KeyboardAvoidingView: element("div"),
    ScrollView: element("div"),
    Keyboard: { dismiss: () => {} },
    AppState: {
      addEventListener: (_type, listener) => {
        appStateListeners.push(listener);
        return { remove: () => { appStateListeners.splice(appStateListeners.indexOf(listener), 1); } };
      },
    },
    useWindowDimensions: () => ({ width: viewportWidth }),
  };
  if (request === "react-native-svg") return {
    __esModule: true,
    default: ({ children, width, height, viewBox }) => React.createElement("svg", { width, height, viewBox }, children),
    Circle: ({ testID, cx, cy, r, fill, stroke, strokeWidth, strokeDasharray, strokeDashoffset, strokeLinecap, rotation, origin, accessibilityLabel }) =>
      React.createElement("circle", {
        "data-testid": testID,
        "data-dasharray": strokeDasharray,
        "data-dashoffset": strokeDashoffset,
        cx, cy, r, fill, stroke,
        "stroke-width": strokeWidth,
        "stroke-linecap": strokeLinecap,
        transform: rotation == null ? undefined : `rotate(${rotation} ${origin?.replace(", ", " ")})`,
        "aria-label": accessibilityLabel,
      }),
    Path: ({ testID, d, stroke, strokeWidth }) => React.createElement("path", { "data-testid": testID, d, stroke, "data-stroke-width": strokeWidth }),
    Line: ({ testID, x1, y1, x2, y2, stroke }) =>
      React.createElement("line", { "data-testid": testID, x1, y1, x2, y2, stroke }),
  };
  if (request === "../components/Button") return { __esModule: true, default: Button, IconButton: Button };
  if (request === "../components/Panel") return { __esModule: true, default: ({ children, headerActions, expanded }) =>
    React.createElement("section", { "data-testid": "summary-panel" }, headerActions, expanded && children) };
  if (request === "../context/ThemeContext") return { useTheme: () => ({ colours }) };
  if (request === "../context/EndpointSettings") return { useSettings: () => ({ serverlessUrl: endpoint }) };
  if (request === "../api/targetsCharts") return {
    fetchTargetsCharts: (...args) => requestHandler(...args),
    saveTargetsMetricValue: (...args) => {
      saveTargetsMetricValueRequests.push(args);
      return saveTargetsMetricValueHandler(...args);
    },
  };
  if (request === "../api/statistics") return {
    fetchStatistics: async (...args) => {
      statisticsRequests.push(args);
      return statisticsResponse;
    },
  };
  if (request === "../CultivateScreen/CustomSilder") return {
    RangeSlider: ({ label, value, max, onValueChange, compact }) =>
      React.createElement("input", {
        type: "range",
        "aria-label": label,
        "data-compact": compact ? "true" : "false",
        value,
        max,
        onChange: (event) => onValueChange(event.target.value),
      }),
  };
  if (request === "./useMetricCropSave") return {
    useMetricCropSave: () => ({
      openTargetCrop: (metrics, libraries, collections, { customData, scopeSummary, ...options } = {}) => {
        cropScopeSummaries.push(scopeSummary);
        return cropTargetOpenRequests.push([metrics, libraries, collections, options]);
      },
      modal: null,
      isSaving: false,
    }),
  };
  return originalLoad.call(this, request, parent, isMain);
};
const { useSummaryTargetsData, SCOPE_DEBOUNCE_MS, STALE_AFTER_MS } = require("./useSummaryTargetsData.ts");
const { processBisacCode, processDeiCode, describeCategoryFilters } = require("./targetsSharedData.ts");
const Summary = require("./TargetsSummaryChart.tsx").default;
const { useAnimatedGaugeValues } = require("./useAnimatedGaugeValues.ts");
Module._load = originalLoad;

const chartData = (chartType, byLibrary = []) => ({ chartType, byLibrary });
const library = (libraryCode, collections) => ({ libraryCode, collections });
const collection = (collectionCode, matchingItems, totalItems, thresholdValue) =>
  ({ collectionCode, matchingItems, totalItems, thresholdValue });
const healthMetric = (matchingItems, totalItems, thresholdValue) =>
  ({ matchingItems, totalItems, thresholdValue });
const healthCollection = (collectionCode, totalItems, counts, thresholds) => ({
  collectionCode,
  totalItems,
  invalidItems: Object.values(counts).reduce((sum, count) => sum + count, 0),
  metricCombinations: Object.entries(counts)
    .filter(([, count]) => count > 0)
    .map(([metric, count]) => ({ count, metrics: [metric] })),
  doaItems: counts.doa,
  deadItems: counts.dead,
  ageItems: counts.age,
  grubbyItems: counts.grubby,
  doa: healthMetric(counts.doa, totalItems, thresholds.doa),
  dead: healthMetric(counts.dead, totalItems, thresholds.dead),
  age: healthMetric(counts.age, totalItems, thresholds.age),
  grubby: healthMetric(counts.grubby, totalItems, thresholds.grubby),
});
const healthyData = () => chartData("healthyitems", [
  library("A", [
    healthCollection("X", 100, { doa: 5, dead: 5, age: 10, grubby: 20 }, { doa: 5, dead: 10, age: 25, grubby: 10 }),
    healthCollection("Y", 100, { doa: 5, dead: 5, age: 5, grubby: 5 }, { doa: 5, dead: 10, age: 25, grubby: 10 }),
  ]),
  library("B", [
    healthCollection("X", 100, { doa: 0, dead: 0, age: 0, grubby: 40 }, { doa: 5, dead: 10, age: 25, grubby: 20 }),
    healthCollection("Y", 100, { doa: 0, dead: 0, age: 0, grubby: 0 }, { doa: 5, dead: 10, age: 25, grubby: 10 }),
  ]),
]);
const grubbyData = () => chartData("grubby", [
  { libraryCode: "A", collections: [{ collectionCode: "X", minCharges: 3 }, { collectionCode: "Y", minCharges: 4 }] },
  { libraryCode: "B", collections: [{ collectionCode: "X", minCharges: 5 }, { collectionCode: "Y", minCharges: 6 }] },
]);
const layoutHealthyData = () => {
  const data = healthyData();
  for (const [libraryCode, collectionCodes] of [["C", ["A", "B", "C"]], ["D", ["D", "E", "F"]]]) {
    data.byLibrary.push(library(libraryCode, collectionCodes.map((collectionCode) =>
      healthCollection(collectionCode, 100, { doa: 1, dead: 1, age: 1, grubby: 1 }, { doa: 5, dead: 10, age: 25, grubby: 10 }),
    )));
  }
  return data;
};
const overflowHealthyData = () => chartData("healthyitems", Array.from({ length: 6 }, (_, libraryIndex) => {
  const count = libraryIndex * 5;
  return library(`L${libraryIndex + 1}`, Array.from({ length: 2 }, (_, collectionIndex) =>
    healthCollection(
      `C${libraryIndex + 1}-${collectionIndex + 1}`,
      100,
      { doa: count, dead: count, age: count, grubby: count },
      { doa: 5, dead: 10, age: 25, grubby: 10 },
    ),
  ));
}));
const manyCollectionsData = (count) => chartData("healthyitems", [
  library("A", Array.from({ length: count }, (_, index) =>
    healthCollection(
      `C${String(index + 1).padStart(3, "0")}`,
      100,
      { doa: 10, dead: 5, age: 2, grubby: 3 },
      { doa: 5, dead: 10, age: 25, grubby: 10 },
    ),
  )),
]);
const targetState = (data, error = null, loading = false, refresh = () => {}) =>
  ({ data, error, loading, refresh });
const dialPoint = (ratio, radius) => {
  const angle = Math.PI + ratio * Math.PI;
  return { x: 90 + radius * Math.cos(angle), y: 76 + radius * Math.sin(angle) };
};
// Reads a ring arc's clockwise-from-12-o'clock start angle and sweep (in degrees) from its path data.
const arcAngles = (d) => {
  const values = d.match(/-?\d+(\.\d+)?/g).map(Number);
  const angleOf = (x, y) => (Math.atan2(x - 50, 50 - y) * 180 / Math.PI + 360) % 360;
  const start = angleOf(values[0], values[1]);
  if ((d.match(/A/g) ?? []).length === 2) return { start, sweep: 360 };
  const end = angleOf(values[values.length - 2], values[values.length - 1]);
  return { start, sweep: (end - start + 360) % 360 };
};
const dialArc = (startRatio, endRatio) => {
  if (endRatio <= startRatio) return "";
  const start = dialPoint(startRatio, 60);
  const end = dialPoint(endRatio, 60);
  return `M ${start.x} ${start.y} A 60 60 0 0 1 ${end.x} ${end.y}`;
};
const renderSummary = async (healthyItems, width = 1200, selectorScope = {}) => {
  viewportWidth = width;
  const root = createRoot(document.getElementById("root"));
  await act(async () => root.render(React.createElement(Summary, {
    healthyItems, scopeKey: "scope", expandedOverride: true, ...selectorScope,
  })));
  return root;
};
const click = async (selector) => {
  const item = document.querySelector(selector);
  assert.ok(item, `Expected element ${selector}`);
  await act(async () => item.click());
  await act(async () => {
    for (const reaction of animatedReactions) {
      const prepared = reaction.prepare();
      reaction.react(prepared, undefined);
    }
  });
};

test("gauge values animate updates, retarget smoothly, and honor reduced motion", async () => {
  const sharedValueStart = animatedSharedValues.length;
  const reactionStart = animatedReactions.length;
  const Harness = ({ values, reducedMotion = false }) => {
    const displayValues = useAnimatedGaugeValues(values, reducedMotion);
    return React.createElement("span", { "data-testid": "animated-values" }, displayValues.join(","));
  };
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(React.createElement(Harness, { values: [0] })));
  const output = () => container.querySelector('[data-testid="animated-values"]').textContent;
  assert.equal(output(), "0");

  await act(async () => root.render(React.createElement(Harness, { values: [100] })));
  const progress = animatedSharedValues
    .slice(sharedValueStart)
    .find((sharedValue) => typeof sharedValue.value === "number");
  const advance = async (value) => act(async () => {
    progress.value = value;
    for (const reaction of animatedReactions.slice(reactionStart)) {
      const prepared = reaction.prepare();
      reaction.react(prepared, undefined);
    }
  });
  await advance(0.5);
  assert.equal(output(), "50");

  await act(async () => root.render(React.createElement(Harness, { values: [200] })));
  await advance(0.5);
  assert.equal(output(), "125");

  await act(async () => root.render(React.createElement(Harness, { values: [300], reducedMotion: true })));
  assert.equal(output(), "300");
  await act(async () => root.unmount());
  container.remove();
});

test("desktop summary aligns two-column libraries and metrics over a four-column collections grid", async () => {
  const root = await renderSummary(targetState(layoutHealthyData()), 1400);
  const columns = document.querySelector('[data-testid="summary-layout-columns"]');
  assert.equal(columns.getAttribute("data-flex-direction"), "column");
  assert.deepEqual(
    [...columns.children].map((column) => column.getAttribute("data-testid")),
    ["summary-top-row", "summary-collection-column"],
  );
  const topRow = document.querySelector('[data-testid="summary-top-row"]');
  assert.equal(topRow.getAttribute("data-flex-direction"), "row");
  assert.deepEqual(
    [...topRow.children].map((column) => column.getAttribute("data-testid")),
    ["summary-library-column", "summary-metric-column"],
  );
  assert.ok([...topRow.children].every((column) => column.getAttribute("data-flex") === "1"));
  for (const [grid, rowPrefix, expectedCounts, columnsPerRow] of [
    ["summary-library-grid", "summary-library-row-", [2, 2], 2],
    ["summary-collection-grid", "summary-collection-row-", [4, 4], 4],
    ["summary-metric-grid", "summary-metric-row-", [2, 2], 2],
  ]) {
    const rows = [...document.querySelectorAll(`[data-testid^="${rowPrefix}"]`)];
    const cards = rows.map((row) => [...row.querySelectorAll(
      'button[aria-label]:not([aria-label^="Save items for "]):not([aria-label^="Edit "])',
    )]);
    assert.deepEqual(cards.map((rowCards) => rowCards.length), expectedCounts);
    assert.ok(rows.every((row) => row.getAttribute("data-flex-direction") === "row" &&
      row.children.length === columnsPerRow &&
      [...row.querySelectorAll('button[aria-label]:not([aria-label^="Save items for "]):not([aria-label^="Edit "])')]
        .map((card) => card.parentElement)
        .every((card) =>
          card.getAttribute("data-flex-basis") === "0" && card.getAttribute("data-height") === "240")));
    assert.ok(document.querySelector(`[data-testid="${grid}"]`));
  }
  assert.deepEqual(
    [...document.querySelectorAll('[data-testid^="summary-metric-row-"] button[aria-label]:not([aria-label^="Save items for "]):not([aria-label^="Edit "])')]
      .map((card) => card.getAttribute("aria-label").split(":")[0]),
    ["Grubby", "Old", "Dead", "DOA"],
  );
  await act(async () => root.unmount());
});

test("summary gauge grids wrap responsively on tablet, mobile, and wide desktop", async () => {
  const tabletRoot = await renderSummary(targetState(healthyData()), 900);
  assert.equal(document.querySelector('[data-testid="summary-top-row"]').getAttribute("data-flex-direction"), "column");
  assert.deepEqual(
    [...document.querySelectorAll('[data-testid^="summary-collection-row-"]')]
      .map((row) => row.querySelectorAll('button[aria-label]:not([aria-label^="Save items for "]):not([aria-label^="Edit target for "])').length),
    [2],
  );
  assert.deepEqual(
    [...document.querySelectorAll('[data-testid^="summary-metric-row-"]')]
      .map((row) => row.querySelectorAll('button[aria-label]:not([aria-label^="Save items for "]):not([aria-label^="Edit "])').length),
    [2, 2],
  );
  await act(async () => tabletRoot.unmount());

  const mobileRoot = await renderSummary(targetState(healthyData()), 500);
  const mobileColumns = document.querySelector('[data-testid="summary-layout-columns"]');
  assert.equal(mobileColumns.getAttribute("data-flex-direction"), "column");
  assert.deepEqual(
    [...mobileColumns.children].map((column) => column.getAttribute("data-testid")),
    ["summary-top-row", "summary-collection-column"],
  );
  assert.equal(document.querySelectorAll('[data-testid^="summary-metric-row-"]').length, 4);
  assert.ok([...document.querySelectorAll('[data-testid^="summary-metric-row-"]')]
    .every((row) => row.querySelectorAll('button[aria-label]:not([aria-label^="Save items for "]):not([aria-label^="Edit "])').length === 1));
  await act(async () => mobileRoot.unmount());

  const wideRoot = await renderSummary(targetState(layoutHealthyData()), 1700);
  assert.deepEqual(
    [...document.querySelectorAll('[data-testid^="summary-collection-row-"]')]
      .map((row) => row.querySelectorAll('button[aria-label]:not([aria-label^="Save items for "]):not([aria-label^="Edit target for "])').length),
    [4, 4],
  );
  assert.deepEqual(
    [...document.querySelectorAll('[data-testid^="summary-metric-row-"]')]
      .map((row) => row.querySelectorAll('button[aria-label]:not([aria-label^="Save items for "]):not([aria-label^="Edit "])').length),
    [2, 2],
  );
  await act(async () => wideRoot.unmount());
});

test("native stacks the sections and lets the content set every card height", async () => {
  platform.OS = "ios";
  try {
    for (const [width, metricRows] of [[768, [2, 2]], [1024, [4]], [1366, [4]], [375, [1, 1, 1, 1]]]) {
      const root = await renderSummary(targetState(healthyData()), width);
      assert.equal(
        document.querySelector('[data-testid="summary-top-row"]').getAttribute("data-flex-direction"), "column", `${width}`);
      assert.deepEqual(
        [...document.querySelectorAll('[data-testid^="summary-metric-row-"]')]
          .map((row) => row.querySelectorAll('button[aria-label$="elected"]').length),
        metricRows, `${width}`);
      for (const section of ["library", "metric", "collection"]) {
        const grid = document.querySelector(`[data-testid="summary-${section}-grid"]`);
        assert.equal(grid.getAttribute("data-height"), null, `${width} ${section} grid`);
        const rows = [...grid.querySelectorAll(`[data-testid^="summary-${section}-row-"]`)];
        assert.ok(rows.length > 0);
        assert.ok(rows.every((row) => row.getAttribute("data-height") === null), `${width} ${section} rows`);
        const bodies = [...grid.querySelectorAll('button[aria-label$="elected"]')];
        assert.ok(bodies.length > 0);
        for (const body of bodies) {
          // A zero-basis body would shrink below its content and overlap the footer.
          assert.equal(body.getAttribute("data-flex"), null, `${width} ${section} body`);
          assert.equal(body.getAttribute("data-flex-basis"), "auto");
          assert.equal(body.parentElement.getAttribute("data-height"), "auto");
          assert.match(body.parentElement.textContent, /Edit limits.*Save/);
        }
      }
      await act(async () => root.unmount());
    }
  } finally {
    platform.OS = "web";
  }
});

test("the all-attributes editor is compact while the single editor keeps its full size", async () => {
  const root = await openAllAttributes();
  const singleSlider = document.querySelector('input[aria-label="Grubby attribute value"][type="range"]');
  assert.equal(singleSlider.getAttribute("data-compact"), "false");
  assert.match(document.querySelector('[data-testid="metric-value-modal"]').textContent, /Items at or above/);
  assert.match(document.querySelector('[data-testid="metric-value-modal"]').textContent, /Allowed zone/);

  await click('button[aria-label="Edit all four attributes for this collection"]');
  const modal = allModal();
  assert.equal(modal.querySelectorAll('input[type="range"][data-compact="true"]').length, 4);
  assert.equal(modal.querySelectorAll('input[type="range"][data-compact="false"]').length, 0);
  // One shared legend replaces the per-chart legends and explanatory sentences.
  assert.equal(modal.querySelectorAll('[data-testid="all-metrics-legend"]').length, 1);
  assert.equal((modal.textContent.match(/Allowed zone/g) ?? []).length, 1);
  assert.doesNotMatch(modal.textContent, /Items at or above/);
  assert.doesNotMatch(modal.textContent, /Choose when an item counts as unhealthy/);
  for (const metric of ["doa", "dead", "grubby", "age"]) {
    assert.match(quadrant(metric).textContent, /Unhealthy now/);
    assert.match(quadrant(metric).textContent, /Allowed/);
    assert.match(quadrant(metric).textContent, /items? shown/);
    assert.match(quadrant(metric).textContent, /(Target met|Over target by)/);
  }
  await act(async () => root.unmount());
});

test("the all-attributes editor shows four, two or one quadrant per row by window width", async () => {
  for (const [width, basis] of [[1920, "24%"], [1500, "24%"], [1499, "48%"], [900, "48%"], [600, "100%"]]) {
    const root = await openAllAttributes(width);
    await click('button[aria-label="Edit all four attributes for this collection"]');
    const bases = ["doa", "dead", "grubby", "age"].map((metric) => quadrant(metric).getAttribute("data-flex-basis"));
    assert.deepEqual(bases, Array(4).fill(basis), `${width}px`);
    await act(async () => root.unmount());
  }
});

test("a sole visible library fills the desktop frame and stays compact when the layout stacks", async () => {
  const data = healthyData();
  const singleLibraryState = targetState(chartData("healthyitems", [data.byLibrary[0]]));
  const root = await renderSummary(singleLibraryState, 1400);
  const assertSingleLibraryLayout = (width, expectedCardHeight, expectedGaugeSize, expectedGridHeight) => {
    viewportWidth = width;
    const libraryGrid = document.querySelector('[data-testid="summary-library-grid"]');
    const rows = libraryGrid.querySelectorAll('[data-testid^="summary-library-row-"]');
    const card = document.querySelector('[aria-label^="A:"]');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].children.length, 1);
    assert.equal(card.parentElement.getAttribute("data-height"), String(expectedCardHeight));
    assert.equal(card.parentElement.getAttribute("data-flex-basis"), "0");
    assert.equal(libraryGrid.getAttribute("data-height"), String(expectedGridHeight));
    assert.ok(Math.abs(Number(card.querySelector("svg").getAttribute("width")) - expectedGaugeSize) < 0.001);
  };

  assertSingleLibraryLayout(1400, 488, 300, 488);
  viewportWidth = 900;
  await act(async () => root.render(React.createElement(Summary, {
    healthyItems: singleLibraryState, scopeKey: "scope", expandedOverride: true,
  })));
  assertSingleLibraryLayout(900, 240, 125, 240);
  viewportWidth = 500;
  await act(async () => root.render(React.createElement(Summary, {
    healthyItems: singleLibraryState, scopeKey: "scope", expandedOverride: true,
  })));
  assertSingleLibraryLayout(500, 240, 125, 240);
  assert.equal(document.querySelector('[data-testid^="summary-metric-row-"] button[aria-label]:not([aria-label^="Save items for "]):not([aria-label^="Edit "])')
    .parentElement.getAttribute("data-height"), "240");
  await act(async () => root.unmount());
});

test("on web, crops over 2,000 items open for export only and over 50,000 are disabled", async () => {
  cropTargetOpenRequests.length = 0;
  const thresholds = { doa: 5, dead: 10, age: 25, grubby: 10 };
  const data = chartData("healthyitems", [
    library("A", [
      healthCollection("BIG", 10000, { doa: 2500, dead: 0, age: 0, grubby: 0 }, thresholds),
      healthCollection("SMALL", 100, { doa: 5, dead: 0, age: 0, grubby: 0 }, thresholds),
    ]),
    library("H", [
      healthCollection("HUGE", 100000, { doa: 0, dead: 0, age: 0, grubby: 50001 }, thresholds),
    ]),
  ]);
  const root = await renderSummary(targetState(data));
  const crop = (label) => document.querySelector(`button[aria-label="Save items for ${label}"]`);
  // Between 2,000 and 50,000: the dialog opens, on Spreadsheet, with saving a crop disabled.
  assert.equal(crop("A library").disabled, false);
  assert.equal(crop("BIG collection").disabled, false);
  assert.equal(crop("SMALL collection").disabled, false);
  assert.match(crop("SMALL collection").getAttribute("aria-description"), /This crop holds unhealthy items in SMALL/);
  // Over 50,000: blocked even for export.
  assert.equal(crop("H library").disabled, true);
  assert.match(crop("H library").getAttribute("aria-description"), /Too many items to export \(50,001\)\. Exports are limited to 50,000/);
  assert.equal(crop("HUGE collection").disabled, true);
  assert.equal(crop("Grubby attribute").disabled, true);

  await act(async () => crop("A library").click());
  assert.equal(cropTargetOpenRequests.length, 1);
  assert.match(cropTargetOpenRequests[0][3].cropLimitReason, /Crops are limited to 2,000 items \(this selection has about 2,505\)\. Save it as a spreadsheet instead\./);
  await act(async () => crop("SMALL collection").click());
  assert.equal(cropTargetOpenRequests.length, 2);
  assert.equal(cropTargetOpenRequests[1][3].cropLimitReason, undefined);
  await act(async () => crop("H library").click());
  assert.equal(cropTargetOpenRequests.length, 2);
  await act(async () => root.unmount());
});

test("crop buttons stay enabled at exactly 2,000 items", async () => {
  const thresholds = { doa: 5, dead: 10, age: 25, grubby: 10 };
  const data = chartData("healthyitems", [
    library("A", [healthCollection("X", 10000, { doa: 2000, dead: 0, age: 0, grubby: 0 }, thresholds)]),
  ]);
  const root = await renderSummary(targetState(data));
  assert.equal(document.querySelector('button[aria-label="Save items for A library"]').disabled, false);
  assert.equal(document.querySelector('button[aria-label="Save items for X collection"]').disabled, false);
  await act(async () => root.unmount());
});

test("two, three and five libraries fill the desktop frame without empty cells", async () => {
  const libraryCountData = (count) => chartData("healthyitems", Array.from({ length: count }, (_, index) =>
    library(`L${index + 1}`, [
      healthCollection(`C${index + 1}`, 100, { doa: 1, dead: 1, age: 1, grubby: 1 }, { doa: 5, dead: 10, age: 25, grubby: 10 }),
    ])));
  for (const [count, expectedRows] of [[2, [2]], [3, [3]], [5, [3, 2]]]) {
    const root = await renderSummary(targetState(libraryCountData(count)), 1400);
    const grid = document.querySelector('[data-testid="summary-library-grid"]');
    const rows = [...grid.querySelectorAll('[data-testid^="summary-library-row-"]')];
    assert.deepEqual(rows.map((row) => row.children.length), expectedRows, `${count} libraries`);
    assert.equal(grid.getAttribute("data-height"), "488");
    const rowHeights = rows.map((row) => Number(row.getAttribute("data-height")));
    assert.ok(Math.abs(rowHeights.reduce((sum, height) => sum + height, 0) + 8 * (rows.length - 1) - 488) < 1e-9);
    rows.forEach((row, index) => {
      const cards = [...row.querySelectorAll('button[aria-label]:not([aria-label^="Save items for "]):not([aria-label^="Edit target for "])')];
      assert.ok(cards.every((card) => Number(card.parentElement.getAttribute("data-height")) === rowHeights[index]));
    });
    await act(async () => root.unmount());
  }
});

test("overflow grids retain fixed frames, shrink cards, and prioritize exceeded gauges", async () => {
  const root = await renderSummary(targetState(overflowHealthyData()), 1400);
  const libraryGrid = document.querySelector('[data-testid="summary-library-grid"]');
  const collectionGrid = document.querySelector('[data-testid="summary-collection-grid"]');
  assert.equal(libraryGrid.getAttribute("data-height"), "488");
  assert.equal(collectionGrid.getAttribute("data-height"), "488");
  assert.deepEqual(
    [...document.querySelectorAll('[data-testid^="summary-library-row-"]')]
      .map((row) => row.querySelectorAll('button[aria-label]:not([aria-label^="Save items for "]):not([aria-label^="Edit target for "])').length),
    [3, 3],
  );
  assert.deepEqual(
    [...document.querySelectorAll('[data-testid^="summary-collection-row-"]')]
      .map((row) => row.querySelectorAll('button[aria-label]:not([aria-label^="Save items for "]):not([aria-label^="Edit target for "])').length),
    [5, 5, 2],
  );
  assert.ok([...libraryGrid.querySelectorAll('button[aria-label] svg')]
    .every((gauge) => Number(gauge.getAttribute("width")) < 100));
  assert.ok([...document.querySelectorAll('[data-testid^="summary-collection-row-"]')]
    .every((row) => Number(row.getAttribute("data-height")) < 240));
  assert.deepEqual(
    [...libraryGrid.querySelectorAll('button[aria-label]:not([aria-label^="Save items for "]):not([aria-label^="Edit target for "])')]
      .map((card) => card.getAttribute("aria-label").split(":")[0]),
    ["L6", "L5", "L4", "L1", "L2", "L3"],
  );
  await act(async () => root.unmount());
});

test("collection cards simplify above 24 visible items and stay legible in dense responsive grids", async () => {
  const normalState = targetState(manyCollectionsData(24));
  const root = await renderSummary(normalState, 1200);
  const collectionCards = () => document.querySelectorAll(
    '[data-testid^="summary-collection-row-"] button[aria-label]:not([aria-label^="Save items for "]):not([aria-label^="Edit target for "])',
  );
  const collectionCropButtons = () => document.querySelectorAll(
    'button[aria-label^="Save items for "][aria-label$=" collection"]',
  );
  assert.equal(collectionCards().length, 24);
  assert.equal(document.querySelectorAll('[data-testid="collection-compact-track"]').length, 0);
  assert.equal(collectionCropButtons().length, 24);
  assert.equal(document.querySelectorAll('[data-testid="collection-gauge-quantity"]').length, 24);

  const compactState = targetState(manyCollectionsData(25));
  await act(async () => root.render(React.createElement(Summary, {
    healthyItems: compactState, scopeKey: "scope", expandedOverride: true,
  })));
  assert.equal(collectionCards().length, 25);
  assert.equal(document.querySelectorAll('[data-testid="collection-compact-track"]').length, 25);
  assert.equal(document.querySelectorAll('[data-testid="collection-compact-percent"]').length, 25);
  assert.equal(document.querySelectorAll('[data-testid="collection-compact-target-marker"]').length, 25);
  assert.equal(document.querySelectorAll('[data-testid="collection-gauge-quantity"]').length, 0);
  assert.equal(collectionCropButtons().length, 0);
  assert.equal(document.querySelectorAll('[data-testid^="collection-compact-segment-"]').length, 0);
  assert.ok(document.querySelector('[data-testid="collection-compact-fill"]'));
  assert.equal(
    document.querySelector('[data-testid="collection-compact-percent"]').textContent,
    "20%",
  );
  assert.equal(document.querySelector('[data-testid="collection-compact-status"]').textContent, "✓");
  const allowedText = document.querySelector('[data-testid="collection-compact-allowed"]').textContent;
  assert.match(allowedText, /^Allowed \d+ · [\d.]+%$/);
  const compactTarget = parseFloat(allowedText.split("·")[1]);
  const compactScale = Math.min(100, Math.max(5, Math.ceil(Math.max(20, compactTarget) * 1.25)));
  assert.ok(Math.abs(parseFloat(
    document.querySelector('[data-testid="collection-compact-fill"]').getAttribute("data-width"),
  ) - (20 / compactScale) * 100) < 1e-9);

  const denseState = targetState(manyCollectionsData(45));
  await act(async () => root.render(React.createElement(Summary, {
    healthyItems: denseState, scopeKey: "scope", expandedOverride: true,
  })));
  assert.equal(collectionCards().length, 45);
  assert.equal(collectionCropButtons().length, 0);
  const firstCollection = document.querySelector('[aria-label^="C001:"]');
  await act(async () => firstCollection.click());
  assert.equal(document.querySelector('[aria-label^="C001:"]').getAttribute("aria-selected"), "true");

  viewportWidth = 600;
  await act(async () => root.render(React.createElement(Summary, {
    healthyItems: denseState, scopeKey: "scope", expandedOverride: true,
  })));
  assert.equal(collectionCards().length, 45);
  assert.equal(document.querySelectorAll('[data-testid="collection-compact-track"]').length, 45);
  assert.equal(collectionCropButtons().length, 0);
  assert.equal(document.querySelector('[aria-label^="C001:"]').getAttribute("aria-selected"), "true");
  await act(async () => root.unmount());
});

test("health metrics order exceeded targets before metrics at or below target", async () => {
  const data = chartData("healthyitems", [
    library("A", [
      healthCollection("X", 100, { doa: 0, dead: 1, age: 40, grubby: 15 }, { doa: 5, dead: 10, age: 25, grubby: 10 }),
    ]),
  ]);
  const root = await renderSummary(targetState(data));
  assert.deepEqual(
    [...document.querySelectorAll('[data-testid^="summary-metric-row-"] button[aria-label]:not([aria-label^="Save items for "]):not([aria-label^="Edit "])')]
      .map((card) => card.getAttribute("aria-label").split(":")[0]),
    ["Old", "Grubby", "Dead", "DOA"],
  );
  await act(async () => root.unmount());
});

const flushScopeDebounce = () =>
  act(async () => { await new Promise((resolve) => setTimeout(resolve, SCOPE_DEBOUNCE_MS + 40)); });
const hookChartTypes = ["healthyitems", "grubby", "age", "dead", "doa"];

test("summary requests fetch healthyitems first and retain detailed charts with scoped refresh", async () => {
  const requests = [];
  requestHandler = (server, params) => new Promise((resolve, reject) => requests.push({ server, params, resolve, reject }));
  let latest;
  const Harness = ({ libraryCode, bypass = false, collectionCode = "ALL", showChild = true }) => {
    latest = useSummaryTargetsData(libraryCode, collectionCode, bypass);
    return showChild ? React.createElement("span", null, "chart") : null;
  };
  const root = createRoot(document.getElementById("root"));
  await act(async () => root.render(React.createElement(Harness, { libraryCode: "A" })));
  assert.equal(requests.length, 5);
  assert.deepEqual(requests.map((request) => request.params.chartType), hookChartTypes);
  assert.deepEqual(requests.map((request) => request.params.libraryCode), ["A", "A", "A", "A", "A"]);
  await act(async () => requests[1].resolve(chartData("grubby", [library("A", [])])));
  assert.equal(latest.charts.grubby.data.byLibrary[0].libraryCode, "A");
  assert.equal(typeof latest.charts.grubby.updatedAt, "number");
  await act(async () => root.render(React.createElement(Harness, { libraryCode: "A", showChild: false })));
  await act(async () => root.render(React.createElement(Harness, { libraryCode: "A", showChild: true })));
  assert.equal(requests.length, 5);
  await act(async () => latest.charts.grubby.refresh());
  assert.equal(requests.length, 6);
  assert.equal(latest.charts.grubby.loading, true);
  assert.equal(latest.charts.grubby.data.byLibrary[0].libraryCode, "A", "a refresh keeps the previous data on show");
  assert.equal(latest.charts.grubby.stale, false);
  await act(async () => latest.charts.grubby.refresh());
  assert.equal(requests.length, 7);
  assert.equal(requests[5].params.signal.aborted, true, "the superseded request is aborted");
  await act(async () => {
    requests[6].resolve(chartData("grubby", [library("newest", [])]));
    requests[5].resolve(chartData("grubby", [library("stale", [])]));
  });
  assert.equal(latest.charts.grubby.data.byLibrary[0].libraryCode, "newest");
  await act(async () => latest.healthyItems.refresh());
  assert.equal(requests.length, 8);
  assert.equal(requests[7].params.chartType, "healthyitems");
  await act(async () => requests[7].resolve(chartData("healthyitems", [])));
  assert.equal(latest.healthyItems.data.chartType, "healthyitems");

  await act(async () => root.render(React.createElement(Harness, { libraryCode: "B" })));
  assert.equal(requests.length, 8, "scope changes wait for the debounce");
  assert.equal(latest.charts.grubby.data.byLibrary[0].libraryCode, "newest");
  assert.equal(latest.charts.grubby.stale, true);
  assert.equal(latest.charts.grubby.loading, true);
  await flushScopeDebounce();
  assert.equal(requests.length, 13);
  assert.deepEqual(requests.slice(8).map((request) => request.params.chartType), hookChartTypes);
  assert.equal(requests[2].params.signal.aborted, true, "in-flight requests for the previous scope are aborted");
  await act(async () => {
    requests[2].resolve(chartData("age", [library("A", [])]));
    requests[9].resolve(chartData("grubby", [library("B", [])]));
    requests[10].resolve(chartData("age", [library("B", [])]));
    requests[11].reject(new Error("offline"));
    requests[12].resolve(chartData("doa", [library("B", [])]));
    requests[8].resolve(chartData("healthyitems", [library("B", [])]));
  });
  assert.equal(latest.charts.grubby.data.byLibrary[0].libraryCode, "B");
  assert.equal(latest.charts.grubby.stale, false);
  assert.equal(latest.charts.age.data.byLibrary[0].libraryCode, "B");
  assert.equal(latest.charts.dead.error, "offline");
  assert.equal(latest.charts.dead.data, null, "data from another scope is not kept after a failure");
  assert.equal(latest.charts.doa.data.byLibrary[0].libraryCode, "B");
  assert.equal(latest.healthyItems.data.byLibrary[0].libraryCode, "B");
  await act(async () => latest.charts.dead.refresh());
  assert.equal(requests.length, 14);
  await act(async () => requests[13].resolve(chartData("dead", [library("B", [])])));
  assert.equal(latest.charts.dead.error, null);
  await act(async () => root.render(React.createElement(Harness, { libraryCode: "B", collectionCode: "X" })));
  await flushScopeDebounce();
  assert.equal(requests.length, 19);
  assert.equal(requests[14].params.collectionCode, "X");
  await act(async () => root.render(React.createElement(Harness, { libraryCode: "B", bypass: true })));
  await flushScopeDebounce();
  assert.equal(requests.length, 24);
  assert.equal(requests[19].params.libraryCode, undefined);
  endpoint = "other-server";
  await act(async () => root.render(React.createElement(Harness, { libraryCode: "B", bypass: true })));
  await flushScopeDebounce();
  assert.equal(requests.length, 29);
  assert.equal(requests[24].server, "other-server");
  await act(async () => root.unmount());
  assert.equal(requests[24].params.signal.aborted, true);
  endpoint = "server";
});

test("BISAC and DEI selections narrow every summary request and change the scope", async () => {
  const requests = [];
  requestHandler = (server, params) => new Promise((resolve, reject) => requests.push({ server, params, resolve, reject }));
  const Harness = ({ bisac = ["ALL_BISAC"], dei = ["ALL_DEI"], bypass = false }) => {
    useSummaryTargetsData("A", "ALL", bypass, true, bisac, dei);
    return null;
  };
  const root = createRoot(document.getElementById("root"));
  await act(async () => root.render(React.createElement(Harness)));
  assert.equal(requests.length, 5);
  assert.ok(requests.every((request) => request.params.bisac === undefined && request.params.dei === undefined),
    "the All options send no filter");

  await act(async () => root.render(React.createElement(Harness, { bisac: ["FAMILY & RELATIONSHIPS"] })));
  await flushScopeDebounce();
  assert.equal(requests.length, 10, "a BISAC change refetches every chart");
  assert.deepEqual(requests.slice(5).map((request) => request.params.chartType), hookChartTypes);
  assert.ok(requests.slice(5).every((request) =>
    request.params.bisac === "FAMILY & RELATIONSHIPS" && request.params.dei === undefined));

  await act(async () => root.render(React.createElement(Harness, {
    bisac: ["ALL_BISAC", "FICTION", "HISTORY"],
    dei: ["Disability"],
  })));
  await flushScopeDebounce();
  assert.equal(requests.length, 15);
  assert.ok(requests.slice(10).every((request) =>
    request.params.bisac === "FICTION,HISTORY" && request.params.dei === "Disability"));

  await act(async () => root.render(React.createElement(Harness, { bisac: ["FICTION"], dei: ["Disability"], bypass: true })));
  await flushScopeDebounce();
  assert.equal(requests.length, 20);
  assert.ok(requests.slice(15).every((request) => request.params.bisac === undefined && request.params.dei === undefined),
    "the bypass drops category narrowing");
  await act(async () => root.unmount());
});

test("category codes drop the All options and describe the active filters", () => {
  assert.equal(processBisacCode(["ALL_BISAC"]), undefined);
  assert.equal(processBisacCode(["ALL_BISAC", "", "FICTION", "HISTORY"]), "FICTION,HISTORY");
  assert.equal(processBisacCode("FICTION"), "FICTION");
  assert.equal(processDeiCode(["ALL_DEI"]), undefined);
  assert.equal(processDeiCode(["Disability"]), "Disability");
  assert.equal(describeCategoryFilters({}), null);
  assert.equal(describeCategoryFilters({ bisac: "FICTION,HISTORY", dei: "Disability" }),
    "BISAC: FICTION, HISTORY · DEI: Disability");
});

test("a failed refresh keeps the data already on show and reports the error", async () => {
  const requests = [];
  requestHandler = (server, params) => new Promise((resolve, reject) => requests.push({ server, params, resolve, reject }));
  let latest;
  const Harness = () => {
    latest = useSummaryTargetsData("A", "ALL", false);
    return null;
  };
  const root = createRoot(document.getElementById("root"));
  await act(async () => root.render(React.createElement(Harness)));
  await act(async () => requests[0].resolve(chartData("healthyitems", [library("A", [])])));
  await act(async () => latest.healthyItems.refresh());
  assert.equal(latest.healthyItems.loading, true);
  assert.ok(latest.healthyItems.data);
  await act(async () => requests[5].reject(new Error("HTTP 503")));
  assert.equal(latest.healthyItems.loading, false);
  assert.equal(latest.healthyItems.error, "HTTP 503");
  assert.equal(latest.healthyItems.data.byLibrary[0].libraryCode, "A");
  await act(async () => latest.healthyItems.refresh());
  assert.equal(latest.healthyItems.error, null);
  await act(async () => root.unmount());
});

test("recent scopes are served from cache and old data is refreshed when the app returns to the foreground", async () => {
  const requests = [];
  requestHandler = (server, params) => new Promise((resolve, reject) => requests.push({ server, params, resolve, reject }));
  let latest;
  const Harness = ({ libraryCode, focused = true }) => {
    latest = useSummaryTargetsData(libraryCode, "ALL", false, focused);
    return null;
  };
  const resolveAll = (from, name) => act(async () => {
    requests.slice(from, from + 5).forEach((request) =>
      request.resolve(chartData(request.params.chartType, [library(name, [])])));
  });
  const realNow = Date.now;
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(Harness, { libraryCode: "A" })));
    await resolveAll(0, "A");
    await act(async () => root.render(React.createElement(Harness, { libraryCode: "B" })));
    await flushScopeDebounce();
    await resolveAll(5, "B");
    assert.equal(requests.length, 10);
    await act(async () => root.render(React.createElement(Harness, { libraryCode: "A" })));
    await flushScopeDebounce();
    assert.equal(requests.length, 10, "a scope fetched within the TTL is not requested again");
    assert.equal(latest.healthyItems.data.byLibrary[0].libraryCode, "A");
    assert.equal(latest.healthyItems.loading, false);

    await act(async () => appStateListeners.forEach((listener) => listener("active")));
    assert.equal(requests.length, 10, "fresh data is not refetched on foreground");
    Date.now = () => realNow() + STALE_AFTER_MS + 1000;
    await act(async () => appStateListeners.forEach((listener) => listener("background")));
    assert.equal(requests.length, 10);
    await act(async () => appStateListeners.forEach((listener) => listener("active")));
    assert.equal(requests.length, 15, "stale data is refetched when the app becomes active");
    assert.ok(latest.healthyItems.data, "previous values stay visible while refreshing");
    await resolveAll(10, "A");

    Date.now = () => realNow() + 2 * STALE_AFTER_MS + 2000;
    await act(async () => root.render(React.createElement(Harness, { libraryCode: "A", focused: false })));
    assert.equal(requests.length, 15);
    await act(async () => root.render(React.createElement(Harness, { libraryCode: "A", focused: true })));
    assert.equal(requests.length, 20, "stale data is refetched when the screen regains focus");
  } finally {
    Date.now = realNow;
  }
  await act(async () => root.unmount());
});

test("healthyitems renders linked library doughnuts, collection gauges, and metric bullet charts", async () => {
  const root = await renderSummary(targetState(healthyData()));
  const metricCard = document.querySelector('[aria-label^="Grubby:"]');
  const panel = document.querySelector('[data-testid="summary-panel"]');
  assert.equal(metricCard.getAttribute("aria-selected"), "true");
  assert.ok(panel.contains(metricCard));
  const libraryCard = document.querySelector('[aria-label^="A:"]');
  const collectionCard = document.querySelector('[aria-label^="X:"]');
  assert.equal(document.querySelector('[aria-label^="Library sort field:"]'), null);
  assert.equal(document.querySelector('[aria-label^="Sort libraries "]'), null);
  assert.ok(libraryCard.compareDocumentPosition(metricCard) & 4);
  assert.ok(metricCard.compareDocumentPosition(collectionCard) & 4);
  assert.match(document.body.textContent, /Libraries/);
  assert.match(document.body.textContent, /Collections/);
  assert.match(document.body.textContent, /Health Attributes/);
  const libraryA = libraryCard;
  assert.match(libraryA.getAttribute("aria-label"), /60 items identified for review/);
  assert.match(libraryA.getAttribute("aria-label"), /70\.00% healthy/);
  assert.match(libraryA.getAttribute("aria-label"), /Metric distribution: DOA 10 items \(5\.0%\), Dead 10 items \(5\.0%\), Old 15 items \(7\.5%\), Grubby 25 items \(12\.5%\)/);
  assert.equal(libraryA.querySelector('[data-testid="library-gauge-rate"]').textContent, "30%");
  assert.equal(libraryA.querySelector('[data-testid="library-status-chip"]').textContent, "✓ Within target");
  assert.equal(libraryA.querySelector('[data-testid="library-gauge-quantity"]').textContent, "60");
  assert.equal(libraryA.querySelector('[data-testid="library-gauge-allowed"]'), null);
  assert.doesNotMatch(libraryA.textContent, /Allowed/);
  assert.doesNotMatch(libraryA.getAttribute("aria-label"), /allowed/);
  assert.match(libraryA.textContent, /Unhealthy now/);
  assert.match(libraryA.textContent, / of 200/);
  assert.equal(libraryA.querySelector('[data-testid="library-gauge-legend"]').textContent, "DOA 10Dead 10Old 15Grubby 25");
  assert.equal(libraryA.querySelector('[data-testid="library-metric-rule"]').textContent, "Unhealthy on any of 4 health attributes");
  assert.ok(libraryA.querySelector('[data-testid="library-gauge-target-tick"]'));
  assert.ok(document.querySelector('button[aria-label="Edit target for A library"]'));
  const healthyArc = libraryA.querySelector('[data-testid="library-gauge-healthy"]');
  assert.equal(healthyArc.getAttribute("stroke"), "#72BF44");
  const librarySegments = [...libraryA.querySelectorAll('[data-testid^="library-gauge-segment-"]')];
  assert.deepEqual(librarySegments.map((segment) => segment.getAttribute("data-testid")), [
    "library-gauge-segment-doa",
    "library-gauge-segment-dead",
    "library-gauge-segment-age",
    "library-gauge-segment-grubby",
  ]);
  assert.deepEqual(librarySegments.map((segment) => segment.getAttribute("stroke")), [
    "#a00", "#a0a", "#aa0", "#070",
  ]);
  const ringWidths = new Set([healthyArc, ...librarySegments].map((arc) =>
    arc.getAttribute("stroke-width") ?? arc.getAttribute("data-stroke-width")));
  assert.equal(ringWidths.size, 1);
  assert.ok([...librarySegments, healthyArc].every((arc) => arc.getAttribute("stroke-linecap") === null));
  assert.notEqual(healthyArc.getAttribute("stroke"),
    librarySegments.find((segment) => segment.getAttribute("data-testid") === "library-gauge-segment-grubby").getAttribute("stroke"));
  // Unhealthy attributes fill the first 30% of the ring clockwise (10/10/15/25 of 60 findings),
  // each shortened by a constant 2.5 degree gap; the healthy remainder closes the ring.
  const arcs = [...librarySegments, healthyArc].map((arc) => arcAngles(arc.getAttribute("d")));
  [[1.25, 15.5], [19.25, 15.5], [37.25, 24.5], [64.25, 42.5], [109.25, 249.5]].forEach(([start, sweep], index) => {
    assert.ok(Math.abs(arcs[index].start - start) < 0.05, `arc ${index} start ${arcs[index].start}`);
    assert.ok(Math.abs(arcs[index].sweep - sweep) < 0.05, `arc ${index} sweep ${arcs[index].sweep}`);
  });
  const doaSegment = librarySegments[0];
  await act(async () => doaSegment.dispatchEvent(new window.MouseEvent("mouseover", { bubbles: true })));
  assert.ok(document.body.textContent.includes("10 DOA items (5.0% of library)"));
  await act(async () => doaSegment.dispatchEvent(new window.MouseEvent("mouseout", { bubbles: true })));
  assert.ok(!document.body.textContent.includes("10 DOA items (5.0% of library)"));
  assert.match(collectionCard.getAttribute("aria-label"), /80 items identified for review across 200 items \(40\.0%\).*Target <=55\.0%.*Allowed 110 items\./);
  assert.equal(collectionCard.querySelector('[data-testid="collection-gauge-quantity"]').textContent, "80");
  assert.equal(collectionCard.querySelector('[data-testid="collection-gauge-rate"]').textContent, "40%");
  assert.match(collectionCard.textContent, /Unhealthy now/);
  assert.match(collectionCard.textContent, / of 200/);
  assert.equal(collectionCard.querySelector('[data-testid="collection-gauge-target"]').textContent, "▲ Target 55%");
  assert.equal(collectionCard.querySelector('[data-testid="collection-rule-scope"]').textContent, "Unhealthy on any of 4 health attributes");
  assert.match(metricCard.getAttribute("aria-label"), /15 items above target/);
  assert.match(metricCard.textContent, /\d+\.\d{2}%/);
  assert.match(metricCard.querySelector('[data-testid="metric-bullet-target-label"]').textContent, /^▲ Target \d+(\.\d+)?%$/);
  assert.doesNotMatch(metricCard.textContent, /\bfindings?\b/);
  assert.equal(metricCard.parentElement.getAttribute("data-background-color"), "rgba(237, 29, 36, 0.08)");
  assert.equal(metricCard.querySelector('[data-testid="metric-bullet-fill"]').getAttribute("data-background-color"), "#070");
  const ageCard = document.querySelector('[aria-label^="Old:"]');
  assert.notEqual(ageCard.parentElement.getAttribute("data-background-color"), "rgba(237, 29, 36, 0.08)");
  assert.equal(document.querySelector('[aria-label^="Old:"]').getAttribute("aria-selected"), "true");
  const xCard = collectionCard;
  assert.equal(xCard.querySelector("svg"), null);
  assert.equal(xCard.querySelector('[data-testid="chart-gauge-red-zone"]'), null);
  const targetTick = xCard.querySelector('[data-testid="chart-gauge-target"]');
  assert.ok(targetTick);
  const collectionScale = 69; // 1.25 x the 55% target, rounded up
  assert.equal(xCard.querySelectorAll('[data-testid^="collection-gauge-segment-"]').length, 0);
  const fill = xCard.querySelector('[data-testid="collection-gauge-fill"]');
  assert.ok(fill);
  assert.ok(Math.abs(parseFloat(fill.getAttribute("data-width")) - (40 / collectionScale) * 100) < 1e-9);
  assert.ok(Math.abs(parseFloat(targetTick.getAttribute("data-left")) - (55 / collectionScale) * 100) < 1e-9);
  assert.equal(xCard.querySelector('[data-testid="collection-gauge-excess"]'), null);
  assert.equal(xCard.querySelector('[data-testid="collection-status-chip"]').textContent, "✓ Within target");
  assert.equal(xCard.querySelector('[data-testid="collection-gauge-allowed"]').textContent, "110");
  assert.equal(xCard.querySelector('[data-testid="collection-gauge-target-percent"]').textContent, "55%");
  assert.equal(xCard.querySelector('[data-testid="collection-gauge-legend"]'), null);
  assert.equal(document.querySelector('[aria-label^="DOA:"] [data-testid="metric-gauge-swatch"]').getAttribute("data-background-color"), "#a00");
  assert.equal(xCard.parentElement.getAttribute("data-height"), "240");

  await click('[aria-label^="Old:"]');
  assert.equal(document.querySelector('[aria-label^="Old:"]').getAttribute("aria-selected"), "true");
  assert.equal(document.querySelector('[aria-label^="Grubby:"]').getAttribute("aria-selected"), "false");
  assert.match(document.querySelector('[aria-label^="A:"]').getAttribute("aria-label"), /15 items identified for review/);
  assert.deepEqual(
    [...document.querySelector('[aria-label^="A:"]').querySelectorAll('[data-testid^="library-gauge-segment-"]')]
      .map((segment) => segment.getAttribute("data-testid")),
    ["library-gauge-segment-age"],
  );
  assert.match(document.querySelector('[aria-label^="X:"]').getAttribute("aria-label"), /10 items identified for review across 200 items \(5\.0%\).*Target <=25\.0%/);
  await click('[aria-label^="Grubby:"]');
  assert.equal(document.querySelector('[aria-label^="Grubby:"]').getAttribute("aria-selected"), "true");
  assert.match(document.querySelector('[aria-label^="A:"]').getAttribute("aria-label"), /40 items identified for review/);
  await click('[aria-label^="Old:"]');
  assert.equal(document.querySelector('[aria-label^="Old:"]').getAttribute("aria-selected"), "false");
  assert.equal(document.querySelector('[aria-label^="Grubby:"]').getAttribute("aria-selected"), "true");
  await click('[aria-label="Clear library, collection, and health attribute targets"]');
  assert.equal(document.querySelector('[aria-label^="DOA:"]').getAttribute("aria-selected"), "true");
  assert.equal(document.querySelector('[aria-label^="Old:"]').getAttribute("aria-selected"), "true");
  assert.equal(document.querySelector('[aria-label="Clear library, collection, and health attribute targets"]'), null);
  await act(async () => root.unmount());
});

test("collection gauges sort by target excess and show the per-metric breakdown", async () => {
  const data = chartData("healthyitems", [
    library("A", [
      healthCollection("X", 100, { doa: 8, dead: 0, age: 0, grubby: 0 }, { doa: 4, dead: 0, age: 0, grubby: 0 }),
      healthCollection("Y", 100, { doa: 20, dead: 0, age: 0, grubby: 0 }, { doa: 12, dead: 0, age: 0, grubby: 0 }),
      healthCollection("Z", 100, { doa: 5, dead: 0, age: 0, grubby: 0 }, { doa: 10, dead: 0, age: 0, grubby: 0 }),
      healthCollection("W", 100, { doa: 1, dead: 0, age: 0, grubby: 0 }, { doa: null, dead: 0, age: 0, grubby: 0 }),
    ]),
  ]);
  const root = await renderSummary(targetState(data));
  await click('[aria-label^="DOA:"]');
  const cards = [...document.querySelectorAll(
    '[data-testid^="summary-collection-row-"] button[aria-label]:not([aria-label^="Save items for "]):not([aria-label^="Edit target for "])',
  )];
  assert.deepEqual(cards.map((card) => card.getAttribute("aria-label").split(":")[0]), ["Y", "X", "Z", "W"]);
  assert.match(cards[0].getAttribute("aria-label"), /20 items identified for review across 100 items \(20\.0%\).*Target <=12\.0%/);
  assert.ok(cards[0].querySelector('[data-testid="collection-gauge-fill"]'));
  assert.doesNotMatch(cards[0].getAttribute("aria-label"), /Distribution:/);
  assert.equal(cards[0].querySelector('[data-testid="collection-gauge-legend"]'), null);
  assert.equal(cards[0].querySelector('[data-testid="collection-status-chip"]').textContent, "▲ 8 over target");
  assert.equal(cards[0].querySelector('[data-testid="collection-gauge-allowed"]').textContent, "12");
  assert.ok(cards[0].querySelector('[data-testid="collection-gauge-excess"]'));
  assert.equal(cards[3].querySelector('[data-testid="collection-status-chip"]'), null);
  assert.equal(cards[3].querySelector('[data-testid="collection-gauge-allowed"]').textContent, "—");
  await act(async () => root.unmount());
});

test("collection gauges show the stacked breakdown and legend when totals-only is off", async () => {
  const data = chartData("healthyitems", [
    library("A", [
      healthCollection("X", 100, { doa: 8, dead: 0, age: 0, grubby: 0 }, { doa: 4, dead: 0, age: 0, grubby: 0 }),
    ]),
  ]);
  const root = await renderSummary(targetState(data), 1200, { collectionTotalsOnly: false });
  await click('[aria-label^="DOA:"]');
  const card = document.querySelector('[aria-label^="X:"]');
  assert.equal(card.querySelector('[data-testid="collection-gauge-fill"]'), null);
  assert.equal(card.querySelector('[data-testid="collection-gauge-segment-doa"]').getAttribute("data-background-color"), "#a00");
  assert.equal(card.querySelector('[data-testid="collection-gauge-legend"]').textContent, "DOA 8");
  assert.match(card.getAttribute("aria-label"), /Distribution: DOA 8 items \(8\.0%\)/);
  await act(async () => root.unmount());
});

test("the unified Clear button appears for each chart selection and restores defaults", async () => {
  const root = await renderSummary(targetState(healthyData()));
  const clearButton = '[aria-label="Clear library, collection, and health attribute targets"]';
  assert.equal(document.querySelector(clearButton), null);
  assert.equal(document.querySelector('[aria-label="Select all health attributes"]'), null);

  await click('[aria-label^="Old:"]');
  assert.ok(document.querySelector(clearButton));
  await click(clearButton);
  assert.equal(document.querySelector(clearButton), null);
  assert.equal(document.querySelector('[aria-label^="Old:"]').getAttribute("aria-selected"), "true");
  assert.equal(document.querySelector('[aria-label^="Grubby:"]').getAttribute("aria-selected"), "true");

  await click('[aria-label^="A:"]');
  assert.ok(document.querySelector(clearButton));
  await click(clearButton);
  assert.equal(document.querySelector(clearButton), null);
  assert.equal(document.querySelector('[aria-label^="A:"]').getAttribute("aria-selected"), "false");

  await click('[aria-label^="X:"]');
  assert.ok(document.querySelector(clearButton));
  await click(clearButton);
  assert.equal(document.querySelector(clearButton), null);
  assert.equal(document.querySelector('[aria-label^="X:"]').getAttribute("aria-selected"), "false");
  await act(async () => root.unmount());
});

test("selected library, metric, and collection cards share a clear border cue", async () => {
  const healthyItems = targetState(healthyData());
  const root = await renderSummary(healthyItems, 1200);
  await click('[aria-label^="A:"]');
  await click('[aria-label^="Old:"]');
  await click('[aria-label^="X:"]');

  const assertSelectionCue = (selector, selected) => {
    const button = document.querySelector(selector);
    assert.ok(button, `Expected card ${selector}`);
    const card = button.parentElement;
    assert.equal(button.getAttribute("aria-selected"), String(selected));
    assert.equal(card.getAttribute("data-border-width"), selected ? "4" : "2");
    assert.equal(card.getAttribute("data-border-color"), selected ? "#070" : "#aaa");
    assert.equal(card.querySelector('[data-testid="summary-selected-badge"]'), null);
    assert.equal((card.textContent.match(/Selected/g) || []).length, 0);
  };
  const assertAllSelectionCues = () => {
    assertSelectionCue('[aria-label^="A:"]', true);
    assertSelectionCue('[aria-label^="B:"]', false);
    assertSelectionCue('[aria-label^="Old:"]', true);
    assertSelectionCue('[aria-label^="Grubby:"]', false);
    assertSelectionCue('[aria-label^="X:"]', true);
    assertSelectionCue('[aria-label^="Y:"]', false);
  };

  assertAllSelectionCues();
  viewportWidth = 500;
  await act(async () => root.render(React.createElement(Summary, {
    healthyItems, scopeKey: "scope", expandedOverride: true,
  })));
  assertAllSelectionCues();
  await act(async () => root.unmount());
});

test("all metric crop actions use selected libraries and collections", async () => {
  cropTargetOpenRequests.length = 0;
  const root = await renderSummary(targetState(healthyData()));
  assert.equal(document.querySelectorAll('button[aria-label^="Save items for "]').length, 8);

  await click('button[aria-label^="X:"]');
  assert.equal(document.querySelectorAll('button[aria-label^="Save items for "]').length, 8);
  await click('button[aria-label^="Old:"]');
  assert.equal(document.querySelector('button[aria-label^="Grubby:"]').getAttribute("aria-selected"), "false");
  assert.ok(document.querySelector('button[aria-label="Save items for Grubby attribute"]'));
  await click('button[aria-label="Save items for Grubby attribute"]');
  assert.deepEqual(cropTargetOpenRequests[0][0], ["grubby"]);
  assert.deepEqual(cropTargetOpenRequests[0][1], []);
  assert.deepEqual(cropTargetOpenRequests[0][2], ["X"]);

  await click('button[aria-label^="X:"]');
  assert.equal(document.querySelectorAll('button[aria-label^="Save items for "]').length, 8);
  await click('button[aria-label^="A:"]');
  await click('button[aria-label^="B:"]');
  await click('button[aria-label^="X:"]');
  await click('button[aria-label^="Y:"]');

  const expectedMetrics = ["Grubby", "Old", "Dead", "DOA"];
  assert.equal(document.querySelectorAll('button[aria-label^="Save items for "]').length, 8);
  for (const metric of expectedMetrics) {
    const metricGauge = document.querySelector(`button[aria-label^="${metric}:"]`);
    const createButton = document.querySelector(`button[aria-label="Save items for ${metric} attribute"]`);
    assert.ok(createButton);
    assert.equal(metricGauge.parentElement.contains(createButton), true);
  }
  for (const metric of expectedMetrics) {
    await click(`button[aria-label="Save items for ${metric} attribute"]`);
  }
  assert.equal(cropTargetOpenRequests.length, 5);
  for (const [index, metric] of expectedMetrics.entries()) {
    const request = cropTargetOpenRequests[index + 1];
    assert.deepEqual(request[0], [metric === "Old" ? "age" : metric.toLowerCase()]);
    assert.deepEqual(request[1], ["A", "B"]);
    assert.deepEqual(request[2], ["X", "Y"]);
    assert.deepEqual(request[3], {});
  }

  await click('button[aria-label^="X:"]');
  await click('button[aria-label^="Y:"]');
  await click('button[aria-label^="A:"]');
  await click('button[aria-label^="B:"]');
  assert.equal(document.querySelectorAll('button[aria-label^="Save items for "]').length, 8);
  await act(async () => root.unmount());
});

test("summary crop actions retain LibraryCollectionSelector filters without chart selections", async () => {
  cropTargetOpenRequests.length = 0;
  const root = await renderSummary(targetState(healthyData()), 1200, {
    libraryCode: ["A", "B"],
    collectionCode: ["X", "Y"],
  });

  await click('button[aria-label="Save items for DOA attribute"]');
  assert.deepEqual(cropTargetOpenRequests[0], [
    ["doa"],
    ["A", "B"],
    ["X", "Y"],
    {},
  ]);
  await click('button[aria-label="Save items for A library"]');
  assert.deepEqual(cropTargetOpenRequests[1], [
    ["grubby", "age", "dead", "doa"],
    ["A"],
    ["X", "Y"],
    {},
  ]);
  await click('button[aria-label="Save items for X collection"]');
  assert.deepEqual(cropTargetOpenRequests[2], [
    ["grubby", "age", "dead", "doa"],
    ["A", "B"],
    ["X"],
    {},
  ]);
  await act(async () => root.unmount());
});

test("library, metric, and collection crop actions use card fallbacks without selections", async () => {
  cropTargetOpenRequests.length = 0;
  const root = await renderSummary(targetState(healthyData()));
  const createButtons = [...document.querySelectorAll('button[aria-label^="Save items for "]')];
  assert.equal(createButtons.length, 8);
  assert.ok(createButtons.every((button) => !button.disabled));

  await click('button[aria-label="Save items for A library"]');
  assert.deepEqual(cropTargetOpenRequests[0], [
    ["grubby", "age", "dead", "doa"],
    ["A"],
    [],
    {},
  ]);
  assert.equal(document.querySelector('button[aria-label^="A:"]').getAttribute("aria-selected"), "false");

  await click('button[aria-label="Save items for Grubby attribute"]');
  assert.deepEqual(cropTargetOpenRequests[1], [
    ["grubby"],
    [],
    [],
    {},
  ]);
  assert.equal(document.querySelector('button[aria-label^="Grubby:"]').getAttribute("aria-selected"), "true");

  await click('button[aria-label="Save items for X collection"]');
  assert.deepEqual(cropTargetOpenRequests[2], [
    ["grubby", "age", "dead", "doa"],
    [],
    ["X"],
    {},
  ]);
  assert.equal(document.querySelector('button[aria-label^="X:"]').getAttribute("aria-selected"), "false");
  await act(async () => root.unmount());
});

test("library and collection crop actions replace their own side of the targeting and keep the rest", async () => {
  cropTargetOpenRequests.length = 0;
  cropScopeSummaries.length = 0;
  const root = await renderSummary(targetState(healthyData()));
  await click('button[aria-label^="A:"]');
  await click('button[aria-label^="B:"]');
  await click('button[aria-label^="X:"]');
  await click('button[aria-label^="Y:"]');
  await click('button[aria-label^="Old:"]');
  await click('button[aria-label^="Grubby:"]');

  await click('button[aria-label="Save items for A library"]');
  assert.deepEqual(cropTargetOpenRequests[0], [
    ["grubby", "age"],
    ["A"],
    ["X", "Y"],
    {},
  ]);
  assert.match(cropScopeSummaries[0], /unhealthy Grubby and Old items at A in X, Y/);
  await click('button[aria-label="Save items for X collection"]');
  assert.deepEqual(cropTargetOpenRequests[1], [
    ["grubby", "age"],
    ["A", "B"],
    ["X"],
    {},
  ]);
  await click('button[aria-label="Save items for Old attribute"]');
  assert.deepEqual(cropTargetOpenRequests[2], [
    ["age"],
    ["A", "B"],
    ["X", "Y"],
    {},
  ]);
  assert.equal(document.querySelector('button[aria-label^="A:"]').getAttribute("aria-selected"), "true");
  assert.equal(document.querySelector('button[aria-label^="X:"]').getAttribute("aria-selected"), "true");
  await act(async () => root.unmount());
});

test("metric gauge reports the metric value an item must exceed to be unhealthy", async () => {
  const grubbyCollection = healthCollection("X", 200, { doa: 0, dead: 0, age: 0, grubby: 5 }, { doa: 10, dead: 10, age: 10, grubby: 10 });
  grubbyCollection.grubby.minCharges = 30;
  const data = chartData("healthyitems", [library("A", [grubbyCollection])]);
  const root = await renderSummary(targetState(data));
  const grubbyCard = document.querySelector('[aria-label^="Grubby:"]');
  assert.equal(grubbyCard.querySelector('[data-testid="metric-bullet-metric-value"]').textContent, "Unhealthy at ≥ 30 checkouts");
  assert.match(grubbyCard.getAttribute("aria-label"), /Metric >= 30\.00 checkouts\./);
  const doaCard = document.querySelector('[aria-label^="DOA:"]');
  assert.equal(doaCard.querySelector('[data-testid="metric-bullet-metric-value"]').textContent, "No attribute value set");
  await act(async () => root.unmount());
});

test("a metric card's Edit opens the single editor for one library and collection and the batch editor, limited to that attribute, for several", async () => {
  const editGrubby = 'button[aria-label="Edit Grubby target"]';
  const single = chartData("healthyitems", [library("A", [
    healthCollection("X", 100, { doa: 0, dead: 0, age: 0, grubby: 0 }, { doa: 5, dead: 10, age: 25, grubby: 10 }),
    healthCollection("Y", 100, { doa: 0, dead: 0, age: 0, grubby: 0 }, { doa: 5, dead: 10, age: 25, grubby: 10 }),
  ])]);
  const root = await renderSummary(targetState(single));
  await click(editGrubby);
  assert.deepEqual(
    [...document.querySelectorAll('[data-testid^="all-metrics-quadrant-"]')].map((node) => node.getAttribute("data-testid")),
    ["all-metrics-quadrant-grubby"],
  );
  assert.match(document.querySelector('[data-testid="all-metrics-batch"]').textContent, /Same values for 2 collections in A/);
  assert.match(document.querySelector('[data-testid="all-metrics-modal"]').textContent, /LIBRARYA/, "a single library is named in the chip");
  assert.match(document.querySelector('[data-testid="all-metrics-modal"]').textContent, /COLLECTION2 selected/);
  assert.doesNotMatch(document.querySelector('[data-testid="all-metrics-modal"]').textContent, /\bpairs?\b/i);
  assert.match(document.querySelector('[data-testid="all-metrics-modal"]').textContent, /Edit Grubby limit/);
  await click('button[aria-label="Show editors for all four attributes"]');
  assert.equal(document.querySelectorAll('[data-testid^="all-metrics-quadrant-"]').length, 4);
  await click('button[aria-label="Cancel all attributes update"]');

  await click('button[aria-label^="X:"]');
  await click(editGrubby);
  assert.equal(document.querySelector('[data-testid="all-metrics-modal"]'), null);
  assert.ok(document.querySelector('input[type="range"][aria-label="Grubby attribute value"]'));
  await act(async () => root.unmount());
});

test("the targeting panel's Edit limits edits only the targeted attributes for every targeted library and collection", async () => {
  const sharedCollection = (code) => healthCollection(code, 100, { doa: 0, dead: 0, age: 0, grubby: 0 }, { doa: 5, dead: 10, age: 25, grubby: 10 });
  const data = chartData("healthyitems", [
    library("A", [sharedCollection("X"), sharedCollection("Y")]),
    library("B", [sharedCollection("X")]),
  ]);
  const root = await renderSummary(targetState(data));
  const editLimits = 'button[aria-label="Edit limits for the targeted libraries and collections"]';
  assert.match(document.querySelector(editLimits).textContent, /Edit limits \(2 libraries, 2 collections, all 4 attributes\)/);
  await click('button[aria-label^="A:"]');
  await click('button[aria-label^="X:"]');
  await click('button[aria-label^="Grubby:"]');
  await click('button[aria-label^="Old:"]');
  assert.match(document.querySelector(editLimits).textContent, /Edit limits \(1 library, 1 collection, 2 attributes\)/);
  assert.match(document.querySelector('[data-testid="summary-scope-line"]').textContent, /1 library × 1 collection · Grubby and Old/);
  await click('button[aria-label^="B:"]');
  assert.match(document.querySelector('[data-testid="summary-scope-line"]').textContent, /2 libraries × 1 collection · /);
  assert.match(document.querySelector('[data-testid="summary-targeting-hint"]').getAttribute("aria-description"), /same values of the 2 targeted attributes to every targeted library and collection/);
  await click(editLimits);
  assert.deepEqual(
    [...document.querySelectorAll('[data-testid^="all-metrics-quadrant-"]')].map((node) => node.getAttribute("data-testid")),
    ["all-metrics-quadrant-grubby", "all-metrics-quadrant-age"],
  );
  assert.match(document.querySelector('[data-testid="all-metrics-batch"]').textContent, /Same values for X across 2 libraries/);
  await act(async () => root.unmount());
});

test("collection cards report the selected metric value and edit it when one library holds the collection", async () => {
  saveTargetsMetricValueRequests.length = 0;
  statisticsRequests.length = 0;
  const grubbyCollection = healthCollection("X", 200, { doa: 0, dead: 0, age: 0, grubby: 5 }, { doa: 10, dead: 10, age: 10, grubby: 10 });
  grubbyCollection.grubby.minCharges = 30;
  const root = await renderSummary(targetState(chartData("healthyitems", [library("A", [grubbyCollection])])));
  await click('button[aria-label^="Grubby:"]');
  const valueText = () => document.querySelector('[data-testid="collection-metric-value"]')?.textContent;
  assert.equal(valueText(), "Unhealthy at ≥ 30 checkouts");
  await click('button[aria-label="Edit target for X collection"]');
  assert.deepEqual(statisticsRequests.at(-1), [endpoint, { libraryCode: "A", collectionCode: "X" }]);
  const view = document.defaultView;
  const slider = document.querySelector('input[type="range"][aria-label="Grubby attribute value"]');
  Object.getOwnPropertyDescriptor(view.HTMLInputElement.prototype, "value").set.call(slider, "45");
  await act(async () => slider.dispatchEvent(new view.Event("input", { bubbles: true })));
  await click('button[aria-label="Apply attribute value update"]');
  assert.deepEqual(saveTargetsMetricValueRequests.at(-1), [endpoint, { libraryCode: "A", collectionCode: "X", metric: "grubby", value: 45 }]);
  assert.equal(document.querySelector('[data-testid="metric-value-modal"]'), null);
  await act(async () => root.unmount());
});

test("collection metric value is hidden when several metrics are selected or the collection spans libraries, but Edit stays available", async () => {
  const sharedCollection = () => healthCollection("X", 100, { doa: 0, dead: 0, age: 0, grubby: 0 }, { doa: 5, dead: 10, age: 25, grubby: 10 });
  const data = chartData("healthyitems", [library("A", [sharedCollection()]), library("B", [sharedCollection()])]);
  const root = await renderSummary(targetState(data));
  assert.equal(document.querySelector('[data-testid="collection-metric-value"]'), null);
  await click('button[aria-label^="Grubby:"]');
  assert.equal(document.querySelector('[data-testid="collection-metric-value"]'), null);
  assert.ok(document.querySelector('button[aria-label="Edit target for X collection"]'));
  assert.equal(document.querySelector('[data-testid="collection-rule-scope"]').textContent, "Grubby rule varies by library");
  await act(async () => root.unmount());
});

test("metric value update slider previews the impact before saving", async () => {
  saveTargetsMetricValueRequests.length = 0;
  statisticsRequests.length = 0;
  const grubbyCollection = healthCollection("X", 200, { doa: 0, dead: 0, age: 0, grubby: 5 }, { doa: 10, dead: 10, age: 10, grubby: 10 });
  grubbyCollection.grubby.minCharges = 30;
  const root = await renderSummary(targetState(chartData("healthyitems", [library("A", [grubbyCollection])])));
  await click('button[aria-label^="X:"]');
  await click('button[aria-label="Edit Grubby target"]');
  assert.deepEqual(statisticsRequests.at(-1), [endpoint, { libraryCode: "A", collectionCode: "X" }]);
  const slider = document.querySelector('input[type="range"][aria-label="Grubby attribute value"]');
  assert.equal(slider.value, "30");
  const modalText = () => document.querySelector('[data-testid="metric-value-modal"]').textContent;
  assert.match(modalText(), /Unhealthy now8 items/);
  assert.match(modalText(), /Items at or above 30 checkouts are unhealthy/);

  const view = slider.ownerDocument.defaultView;
  Object.getOwnPropertyDescriptor(view.HTMLInputElement.prototype, "value").set.call(slider, "45");
  await act(async () => slider.dispatchEvent(new view.Event("input", { bubbles: true })));
  assert.match(modalText(), /Unhealthy now3 items/);
  assert.match(modalText(), /Items at or above 45 checkouts are unhealthy/);

  await click('button[aria-label="Apply attribute value update"]');
  assert.deepEqual(saveTargetsMetricValueRequests.at(-1), [endpoint, { libraryCode: "A", collectionCode: "X", metric: "grubby", value: 45 }]);
  assert.equal(document.querySelector('[data-testid="metric-value-modal"]'), null);
  await act(async () => root.unmount());
});

test("metric value update can change the target percentage and sends it with the value", async () => {
  saveTargetsMetricValueRequests.length = 0;
  const grubbyCollection = healthCollection("X", 200, { doa: 0, dead: 0, age: 0, grubby: 5 }, { doa: 10, dead: 10, age: 10, grubby: 10 });
  grubbyCollection.grubby.minCharges = 30;
  const root = await renderSummary(targetState(chartData("healthyitems", [library("A", [grubbyCollection])])));
  await click('button[aria-label^="X:"]');
  await click('button[aria-label="Edit Grubby target"]');
  const view = document.defaultView;
  const targetInput = document.querySelector('input[aria-label="Grubby target percentage"]');
  assert.equal(targetInput.value, "10");
  Object.getOwnPropertyDescriptor(view.HTMLInputElement.prototype, "value").set.call(targetInput, "20");
  await act(async () => targetInput.dispatchEvent(new view.Event("input", { bubbles: true })));
  assert.match(document.querySelector('[data-testid="metric-value-modal"]').textContent, /Up to 20% of X \(40 items\) may be unhealthy/);
  await click('button[aria-label="Apply attribute value update"]');
  assert.deepEqual(saveTargetsMetricValueRequests.at(-1), [endpoint, { libraryCode: "A", collectionCode: "X", metric: "grubby", value: 30, thresholdValue: 20 }]);
  await act(async () => root.unmount());
});

test("metric value update steppers and presets set the metric value and target percentage", async () => {
  saveTargetsMetricValueRequests.length = 0;
  const grubbyCollection = healthCollection("X", 200, { doa: 0, dead: 0, age: 0, grubby: 5 }, { doa: 10, dead: 10, age: 10, grubby: 10 });
  grubbyCollection.grubby.minCharges = 30;
  const root = await renderSummary(targetState(chartData("healthyitems", [library("A", [grubbyCollection])])));
  await click('button[aria-label^="X:"]');
  await click('button[aria-label="Edit Grubby target"]');
  const targetInput = () => document.querySelector('input[aria-label="Grubby target percentage"]');
  const modalText = () => document.querySelector('[data-testid="metric-value-modal"]').textContent;
  assert.equal(document.querySelector('button[aria-label="Apply attribute value update"]').disabled, true);
  await click('button[aria-label="Increase Grubby target percentage"]');
  assert.equal(targetInput().value, "11");
  await click('button[aria-label="Set Grubby target to 20 percent"]');
  assert.equal(targetInput().value, "20");
  await click('button[aria-label="Set Grubby target to 50 percent"]');
  assert.equal(targetInput().value, "50");
  assert.equal(document.querySelector('button[aria-label="Set Grubby target to 50 percent"]').getAttribute("aria-selected"), "true");
  assert.ok(
    targetInput().compareDocumentPosition(document.querySelector('input[aria-label="Grubby attribute value"][type="range"]')) & 4,
    "the allowed-to-be-unhealthy controls come before the chart",
  );
  await click('button[aria-label="Set Grubby target to 20 percent"]');
  assert.equal(targetInput().value, "20");
  await click('button[aria-label="Increase Grubby attribute value"]');
  assert.equal(document.querySelector('input[aria-label="Grubby attribute value"][type="range"]').value, "31");
  assert.match(modalText(), /Items at or above 31 checkouts are unhealthy/);
  await click('button[aria-label="Apply attribute value update"]');
  assert.deepEqual(saveTargetsMetricValueRequests.at(-1), [endpoint, { libraryCode: "A", collectionCode: "X", metric: "grubby", value: 31, thresholdValue: 20 }]);
  await act(async () => root.unmount());
});

const allAttributesCollection = () => {
  const collection = healthCollection("X", 200, { doa: 5, dead: 5, age: 5, grubby: 5 }, { doa: 10, dead: 10, age: 10, grubby: 10 });
  collection.grubby.minCharges = 30;
  collection.doa.createdMonths = 3;
  collection.dead.inactiveMonths = 12;
  collection.age.createdMonths = 36;
  return collection;
};
const openAllAttributes = async (width = 1400) => {
  const root = await renderSummary(targetState(chartData("healthyitems", [library("A", [allAttributesCollection()])])), width);
  await click('button[aria-label^="X:"]');
  await click('button[aria-label="Edit Grubby target"]');
  return root;
};
const allModal = () => document.querySelector('[data-testid="all-metrics-modal"]');
const quadrant = (metric) => document.querySelector(`[data-testid="all-metrics-quadrant-${metric}"]`);

test("the single editor links to an editor for all four attributes and carries over the draft", async () => {
  const root = await openAllAttributes();
  await click('button[aria-label="Set Grubby target to 20 percent"]');
  await click('button[aria-label="Increase Grubby attribute value"]');
  assert.equal(allModal(), null);
  await click('button[aria-label="Edit all four attributes for this collection"]');
  assert.ok(allModal());
  assert.equal(document.querySelector('input[aria-label="Grubby attribute value"][type="range"]'), quadrant("grubby").querySelector('input[type="range"]'));
  for (const [metric, label] of [["doa", "DOA"], ["dead", "Dead"], ["grubby", "Grubby"], ["age", "Old"]]) {
    assert.ok(quadrant(metric), `${metric} quadrant`);
    assert.ok(quadrant(metric).querySelector(`input[aria-label="${label} target percentage"]`));
    assert.ok(quadrant(metric).querySelector(`button[aria-label="Set ${label} target to 50 percent"]`));
    assert.match(quadrant(metric).textContent, /Unhealthy now/);
  }
  assert.deepEqual(
    [...document.querySelectorAll('[data-testid^="all-metrics-quadrant-"]')].map((node) => node.getAttribute("data-testid")),
    ["all-metrics-quadrant-doa", "all-metrics-quadrant-dead", "all-metrics-quadrant-grubby", "all-metrics-quadrant-age"],
  );
  assert.equal(quadrant("grubby").querySelector('input[aria-label="Grubby target percentage"]').value, "20");
  assert.equal(quadrant("grubby").querySelector('input[type="range"]').value, "31");
  assert.equal(quadrant("doa").querySelector('input[aria-label="DOA target percentage"]').value, "10");
  assert.equal(quadrant("doa").querySelector('input[type="range"]').value, "3");
  assert.equal(quadrant("age").querySelector('input[type="range"]').value, "36");
  assert.match(document.querySelector('[data-testid="all-metrics-summary"]').textContent, /\d of 4 targets met/);
  await act(async () => root.unmount());
});

test("applying all attributes saves only the attributes that were edited, in order", async () => {
  saveTargetsMetricValueRequests.length = 0;
  const root = await openAllAttributes();
  await click('button[aria-label="Set Grubby target to 20 percent"]');
  await click('button[aria-label="Increase Grubby attribute value"]');
  await click('button[aria-label="Edit all four attributes for this collection"]');
  await click('button[aria-label="Set DOA target to 50 percent"]');
  await click('button[aria-label="Apply all attributes update"]');
  assert.deepEqual(saveTargetsMetricValueRequests, [
    [endpoint, { libraryCode: "A", collectionCode: "X", metric: "doa", value: 3, thresholdValue: 50 }],
    [endpoint, { libraryCode: "A", collectionCode: "X", metric: "grubby", value: 31, thresholdValue: 20 }],
  ]);
  assert.equal(allModal(), null);
  await act(async () => root.unmount());
});

test("apply stays disabled until an attribute is edited", async () => {
  const root = await openAllAttributes();
  await click('button[aria-label="Edit all four attributes for this collection"]');
  assert.equal(document.querySelector('button[aria-label="Apply all attributes update"]').disabled, true);
  await click('button[aria-label="Decrease Dead attribute value"]');
  assert.equal(document.querySelector('button[aria-label="Apply all attributes update"]').disabled, false);
  await act(async () => root.unmount());
});

test("a partly failed save keeps the editor open and retries only the failed attributes", async () => {
  saveTargetsMetricValueRequests.length = 0;
  const originalHandler = saveTargetsMetricValueHandler;
  saveTargetsMetricValueHandler = async (_url, params) => {
    if (params.metric === "doa") throw new Error("HTTP 500");
  };
  try {
    const root = await openAllAttributes();
    await click('button[aria-label="Edit all four attributes for this collection"]');
    await click('button[aria-label="Set DOA target to 50 percent"]');
    await click('button[aria-label="Set Dead target to 20 percent"]');
    await click('button[aria-label="Apply all attributes update"]');
    assert.deepEqual(saveTargetsMetricValueRequests.map(([, params]) => params.metric), ["doa", "dead"]);
    assert.ok(allModal(), "the editor stays open");
    const message = document.querySelector('[data-testid="all-metrics-error"]').textContent;
    assert.match(message, /Saved Dead\./);
    assert.match(message, /Could not save DOA \(HTTP 500\)/);

    saveTargetsMetricValueHandler = async () => {};
    await click('button[aria-label="Apply all attributes update"]');
    assert.deepEqual(saveTargetsMetricValueRequests.map(([, params]) => params.metric), ["doa", "dead", "doa"]);
    assert.equal(allModal(), null);
    await act(async () => root.unmount());
  } finally {
    saveTargetsMetricValueHandler = originalHandler;
  }
});

const switcherData = () => {
  const thresholds = { doa: 5, dead: 5, age: 5, grubby: 5 };
  const bX = healthCollection("X", 200, { doa: 5, dead: 5, age: 5, grubby: 5 }, thresholds);
  bX.grubby.minCharges = 20;
  bX.doa.createdMonths = 6;
  bX.dead.inactiveMonths = 24;
  bX.age.createdMonths = 60;
  return chartData("healthyitems", [
    library("A", [
      allAttributesCollection(),
      healthCollection("Y", 200, { doa: 1, dead: 1, age: 1, grubby: 1 }, { doa: 10, dead: 10, age: 10, grubby: 10 }),
    ]),
    library("B", [bX]),
  ]);
};
const openSwitcher = async () => {
  const root = await renderSummary(targetState(switcherData()), 1400);
  await click('button[aria-label^="A:"]');
  await click('button[aria-label^="X:"]');
  await click('button[aria-label="Edit Grubby target"]');
  await click('button[aria-label="Edit all four attributes for this collection"]');
  return root;
};
const optionLabels = (kind) =>
  [...document.querySelectorAll(`[data-testid="pair-select-panel-${kind}"] button`)]
    .map((button) => button.getAttribute("aria-label"));
const switchPair = async (kind, value) => {
  await click(`button[aria-label^="${kind === "library" ? "Library" : "Collection"}: "]`);
  await click(`button[aria-label^="Switch ${kind} to ${value}"]`);
};
const rangeOf = (metric) => quadrant(metric).querySelector('input[type="range"]').value;
const targetOf = (metric, label) => quadrant(metric).querySelector(`input[aria-label="${label} target percentage"]`).value;

test("the compact editor offers the libraries and collections that are on screen, narrowed to real pairs", async () => {
  const root = await openSwitcher();
  assert.ok(document.querySelector('button[aria-label="Library: A, change"]'));
  assert.ok(document.querySelector('button[aria-label="Collection: X, change"]'));
  await click('button[aria-label="Library: A, change"]');
  assert.deepEqual(optionLabels("library"), ["Switch library to A", "Switch library to B"]);
  await click('button[aria-label="Collection: X, change"]');
  assert.equal(document.querySelector('[data-testid="pair-select-panel-library"]'), null, "one list is open at a time");
  assert.deepEqual(optionLabels("collection"), ["Switch collection to X", "Switch collection to Y"]);
  await click('button[aria-label="Switch collection to Y"]');
  assert.equal(document.querySelector('[data-testid="pair-select-panel-collection"]'), null);
  // Only A holds Y, so there is nothing to switch the library to.
  assert.equal(document.querySelector('button[aria-label^="Library: "]'), null);
  assert.match(allModal().textContent, /LIBRARYA/);
  assert.match(allModal().textContent, /COLLECTIONY/);
  await act(async () => root.unmount());
});

test("switching shows the other pair's saved values and fetches its statistics only once", async () => {
  const root = await openSwitcher();
  const requestsBefore = statisticsRequests.length;
  assert.equal(rangeOf("grubby"), "30");
  assert.equal(rangeOf("doa"), "3");
  assert.equal(targetOf("doa", "DOA"), "10");
  await switchPair("library", "B");
  assert.deepEqual(statisticsRequests.at(-1), [endpoint, { libraryCode: "B", collectionCode: "X" }]);
  assert.equal(statisticsRequests.length, requestsBefore + 1);
  assert.equal(rangeOf("grubby"), "20");
  assert.equal(rangeOf("doa"), "6");
  assert.equal(rangeOf("dead"), "24");
  assert.equal(targetOf("doa", "DOA"), "5");
  assert.match(allModal().textContent, /LIBRARYB/);
  await switchPair("library", "A");
  assert.equal(statisticsRequests.length, requestsBefore + 1, "a revisited pair uses the cached statistics");
  assert.equal(rangeOf("grubby"), "30");
  await act(async () => root.unmount());
});

test("unsaved edits are kept per pair when switching and marked in the option list", async () => {
  const root = await openSwitcher();
  await click('button[aria-label="Set DOA target to 50 percent"]');
  await switchPair("library", "B");
  assert.equal(targetOf("doa", "DOA"), "5", "the other pair starts from its own saved target");
  await click('button[aria-label="Set Dead target to 20 percent"]');
  await click('button[aria-label="Library: B, change"]');
  assert.deepEqual(optionLabels("library"), ["Switch library to A, has unsaved edits", "Switch library to B, has unsaved edits"]);
  await click('button[aria-label^="Switch library to A"]');
  assert.equal(targetOf("doa", "DOA"), "50");
  assert.match(document.querySelector('[data-testid="all-metrics-summary"]').textContent,   /edits in X across 2 libraries/);
    assert.match(document.querySelector('button[aria-label="Apply all attributes update"]').textContent, /Apply 2 changes \(X across 2 libraries\)/);
  await switchPair("library", "B");
  assert.equal(targetOf("dead", "Dead"), "20");
  await act(async () => root.unmount());
});

test("one Apply saves the edits of every pair to its own library and collection", async () => {
  saveTargetsMetricValueRequests.length = 0;
  const root = await openSwitcher();
  await click('button[aria-label="Set DOA target to 50 percent"]');
  await switchPair("library", "B");
  await click('button[aria-label="Set Dead target to 20 percent"]');
  await click('button[aria-label="Apply all attributes update"]');
  assert.deepEqual(saveTargetsMetricValueRequests, [
    [endpoint, { libraryCode: "A", collectionCode: "X", metric: "doa", value: 3, thresholdValue: 50 }],
    [endpoint, { libraryCode: "B", collectionCode: "X", metric: "dead", value: 24, thresholdValue: 20 }],
  ]);
  assert.equal(allModal(), null);
  await act(async () => root.unmount());
});

test("a failed save in another pair names the pair and a retry only sends what failed", async () => {
  saveTargetsMetricValueRequests.length = 0;
  const originalHandler = saveTargetsMetricValueHandler;
  saveTargetsMetricValueHandler = async (_url, params) => {
    if (params.libraryCode === "B") throw new Error("HTTP 500");
  };
  try {
    const root = await openSwitcher();
    await click('button[aria-label="Set DOA target to 50 percent"]');
    await switchPair("library", "B");
    await click('button[aria-label="Set Dead target to 20 percent"]');
    await click('button[aria-label="Apply all attributes update"]');
    assert.ok(allModal(), "the editor stays open");
    assert.match(
      document.querySelector('[data-testid="all-metrics-error"]').textContent,
      /Saved A \/ X: DOA\. Could not save B \/ X: Dead \(HTTP 500\)\./,
    );
    saveTargetsMetricValueHandler = async () => {};
    await click('button[aria-label="Apply all attributes update"]');
    assert.deepEqual(
      saveTargetsMetricValueRequests.map(([, params]) => `${params.libraryCode}/${params.metric}`),
      ["A/doa", "B/dead", "B/dead"],
    );
    assert.equal(allModal(), null);
    await act(async () => root.unmount());
  } finally {
    saveTargetsMetricValueHandler = originalHandler;
  }
});

test("metric value update reports whether the target is met", async () => {
  const grubbyCollection = healthCollection("X", 200, { doa: 0, dead: 0, age: 0, grubby: 5 }, { doa: 10, dead: 10, age: 10, grubby: 10 });
  grubbyCollection.grubby.minCharges = 30;
  const root = await renderSummary(targetState(chartData("healthyitems", [library("A", [grubbyCollection])])));
  await click('button[aria-label^="X:"]');
  await click('button[aria-label="Edit Grubby target"]');
  const modalText = () => document.querySelector('[data-testid="metric-value-modal"]').textContent;
  // The mock charges distribution holds 2 + 5 + 3 items, while the collection has 200.
  assert.match(modalText(), /10 items shown in A \/ X, by checkouts/);
  assert.match(modalText(), /= 20 of 200 items/);
  assert.match(modalText(), /Allowed20 items/);
  assert.match(modalText(), /Target met/);
  await click('button[aria-label="Set Grubby target to 5 percent"]');
  assert.match(modalText(), /Allowed10 items/);
  assert.match(modalText(), /Target met/);
  const view = document.defaultView;
  const targetInput = document.querySelector('input[aria-label="Grubby target percentage"]');
  Object.getOwnPropertyDescriptor(view.HTMLInputElement.prototype, "value").set.call(targetInput, "2");
  await act(async () => targetInput.dispatchEvent(new view.Event("input", { bubbles: true })));
  assert.match(modalText(), /Over target by 4 items/);
  assert.match(modalText(), /The target is met at 45 checkouts or higher/);
  await act(async () => root.unmount());
});

test("metric value update blocks Apply when the target percentage is outside 1-100", async () => {
  saveTargetsMetricValueRequests.length = 0;
  const grubbyCollection = healthCollection("X", 200, { doa: 0, dead: 0, age: 0, grubby: 5 }, { doa: 10, dead: 10, age: 10, grubby: 10 });
  grubbyCollection.grubby.minCharges = 30;
  const root = await renderSummary(targetState(chartData("healthyitems", [library("A", [grubbyCollection])])));
  await click('button[aria-label^="X:"]');
  await click('button[aria-label="Edit Grubby target"]');
  const view = document.defaultView;
  const targetInput = document.querySelector('input[aria-label="Grubby target percentage"]');
  Object.getOwnPropertyDescriptor(view.HTMLInputElement.prototype, "value").set.call(targetInput, "150");
  await act(async () => targetInput.dispatchEvent(new view.Event("input", { bubbles: true })));
  assert.match(document.querySelector('[data-testid="metric-value-modal"]').textContent, /whole number from 1 to 100/);
  await click('button[aria-label="Apply attribute value update"]');
  assert.equal(saveTargetsMetricValueRequests.length, 0);
  await act(async () => root.unmount());
});

test("metric value update keeps the dialog open and shows the error when saving fails", async () => {
  saveTargetsMetricValueHandler = async () => { throw new Error("HTTP 500: boom"); };
  try {
    const grubbyCollection = healthCollection("X", 200, { doa: 0, dead: 0, age: 0, grubby: 5 }, { doa: 10, dead: 10, age: 10, grubby: 10 });
    grubbyCollection.grubby.minCharges = 30;
    const root = await renderSummary(targetState(chartData("healthyitems", [library("A", [grubbyCollection])])));
    await click('button[aria-label^="X:"]');
    await click('button[aria-label="Edit Grubby target"]');
    await click('button[aria-label="Set Grubby target to 20 percent"]');
    await click('button[aria-label="Apply attribute value update"]');
    assert.match(document.querySelector('[data-testid="metric-value-modal"]').textContent, /HTTP 500: boom/);
    await act(async () => root.unmount());
  } finally {
    saveTargetsMetricValueHandler = async () => {};
  }
});

test("metric bullet chart shows the item count, current rate, and target", async () => {
  const data = chartData("healthyitems", [
    library("A", [
      healthCollection("X", 200, { doa: 5, dead: 0, age: 0, grubby: 0 }, { doa: 10, dead: 10, age: 10, grubby: 10 }),
    ]),
  ]);
  const root = await renderSummary(targetState(data));
  const doaCard = document.querySelector('[aria-label^="DOA:"]');
  assert.match(doaCard.getAttribute("aria-label"), /5 items identified for review across 200 total items\. Rate 2\.50% of items\. Attribute: -\. Target less than or equal to 10\.00%/);
  assert.equal(doaCard.querySelector('[data-testid="metric-bullet-count"]').textContent, "5");
  assert.equal(doaCard.querySelector('[data-testid="metric-bullet-rate"]').textContent, "2.50%");
  assert.equal(doaCard.querySelector('[data-testid="metric-bullet-target-label"]').textContent, "▲ Target 10%");
  // Scale runs to 13% (1.25x the larger of rate and target, rounded up)
  const percentOf = (testId, attribute) => parseFloat(doaCard.querySelector(`[data-testid="${testId}"]`).getAttribute(attribute));
  assert.ok(Math.abs(percentOf("metric-bullet-target", "data-left") - (10 / 13) * 100) < 1e-9);
  assert.ok(Math.abs(percentOf("metric-bullet-fill", "data-width") - (2.5 / 13) * 100) < 1e-9);
  assert.equal(doaCard.querySelector('[data-testid="metric-bullet-fill"]').getAttribute("data-background-color"), "#a00");
  assert.equal(doaCard.querySelector('[data-testid="metric-bullet-allowed"]'), null);
  assert.equal(doaCard.querySelector('[data-testid="metric-bullet-target-label"]').textContent, "▲ Target 10%");
  assert.equal(doaCard.querySelector('[data-testid="metric-status-chip"]').textContent, "✓ Within target");
  assert.equal(doaCard.querySelector('[data-testid="metric-bullet-excess"]'), null);
  assert.match(doaCard.textContent, /Unhealthy now/);
  assert.match(doaCard.textContent, / of 200/);
  assert.doesNotMatch(doaCard.textContent, /\bfindings?\b/);
  assert.ok(doaCard.querySelector('[data-testid="metric-bullet-track"]'));
  assert.ok(doaCard.textContent.includes("0%"));
  assert.ok(doaCard.textContent.includes("13%"));
  await act(async () => root.unmount());
});

test("metric bullet chart marks rates that exceed the target", async () => {
  const data = chartData("healthyitems", [
    library("A", [
      healthCollection("X", 200, { doa: 50, dead: 0, age: 0, grubby: 0 }, { doa: 10, dead: 10, age: 10, grubby: 10 }),
    ]),
  ]);
  const root = await renderSummary(targetState(data));
  const doaCard = document.querySelector('[aria-label^="DOA:"]');
  assert.match(doaCard.getAttribute("aria-label"), /50 items identified for review across 200 total items\. Rate 25\.00% of items\. Attribute: -\. Target less than or equal to 10\.00%\. 30 items above target/);
  assert.equal(doaCard.querySelector('[data-testid="metric-bullet-rate"]').textContent, "25.00%");
  // Scale runs to 32% (1.25 x 25 rounded up), so the fill and target stay readable
  const percentOf = (testId, attribute) => parseFloat(doaCard.querySelector(`[data-testid="${testId}"]`).getAttribute(attribute));
  assert.ok(Math.abs(percentOf("metric-bullet-fill", "data-width") - (25 / 32) * 100) < 1e-9);
  assert.ok(Math.abs(percentOf("metric-bullet-target", "data-left") - (10 / 32) * 100) < 1e-9);
  assert.ok(Math.abs(percentOf("metric-bullet-excess", "data-left") - (10 / 32) * 100) < 1e-9);
  assert.equal(doaCard.querySelector('[data-testid="metric-status-chip"]').textContent, "▲ 30 over target");
  assert.equal(doaCard.querySelector('[data-testid="metric-bullet-allowed"]'), null);
  assert.doesNotMatch(doaCard.getAttribute("aria-label"), /Allowed/);
  assert.equal(doaCard.parentElement.getAttribute("data-background-color"), "rgba(237, 29, 36, 0.08)");
  assert.doesNotMatch(doaCard.textContent, /\bfindings?\b/);
  await act(async () => root.unmount());
});

test("metric bullet chart keeps zero targets and labels unavailable targets", async () => {
  const dataForTarget = (thresholdValue) => chartData("healthyitems", [
    library("A", [
      healthCollection("X", 100, { doa: 5, dead: 0, age: 0, grubby: 0 }, {
        doa: thresholdValue, dead: 10, age: 10, grubby: 10,
      }),
    ]),
  ]);
  const zeroTargetRoot = await renderSummary(targetState(dataForTarget(0)));
  const zeroTargetCard = document.querySelector('[aria-label^="DOA:"]');
  assert.match(zeroTargetCard.getAttribute("aria-label"), /Target less than or equal to 0\.00%/);
  assert.equal(zeroTargetCard.querySelector('[data-testid="metric-bullet-target-label"]').textContent, "▲ Target 0%");
  assert.equal(zeroTargetCard.querySelector('[data-testid="metric-bullet-target"]').getAttribute("data-left"), "0%");
  assert.equal(zeroTargetCard.querySelector('[data-testid="metric-bullet-allowed"]'), null);
  await act(async () => zeroTargetRoot.unmount());

  const noTargetRoot = await renderSummary(targetState(dataForTarget(null)));
  const noTargetCard = document.querySelector('[aria-label^="DOA:"]');
  assert.match(noTargetCard.getAttribute("aria-label"), /Target unavailable/);
  assert.equal(noTargetCard.querySelector('[data-testid="metric-bullet-target-label"]').textContent, "Target unavailable");
  assert.equal(noTargetCard.querySelector('[data-testid="metric-bullet-target"]'), null);
  assert.equal(noTargetCard.querySelector('[data-testid="metric-bullet-allowed"]'), null);
  assert.equal(noTargetCard.querySelector('[data-testid="metric-status-chip"]'), null);
  assert.equal(noTargetCard.querySelector('[data-testid="metric-bullet-rate"]').textContent, "5.00%");
  await act(async () => noTargetRoot.unmount());
});

test("metric bullet chart does not present unavailable data as zero", async () => {
  const data = chartData("healthyitems", [
    library("A", [
      healthCollection("X", 100, { doa: 101, dead: 0, age: 0, grubby: 0 }, { doa: 10, dead: 10, age: 10, grubby: 10 }),
    ]),
  ]);
  const root = await renderSummary(targetState(data));
  const doaCard = document.querySelector('[aria-label^="DOA:"]');
  assert.equal(doaCard.querySelector('[data-testid="metric-bullet-count"]').textContent, "—");
  assert.equal(doaCard.querySelector('[data-testid="metric-bullet-rate"]').textContent, "—");
  assert.equal(doaCard.querySelector('[data-testid="metric-bullet-target-label"]').textContent, "Target unavailable");
  assert.match(doaCard.getAttribute("aria-label"), /Item count unavailable\. Rate unavailable\. Attribute: -\. Target unavailable/);
  await act(async () => root.unmount());
});

test("metric bullet chart sizes its scale to the larger of rate and target", async () => {
  const data = chartData("healthyitems", [
    library("A", [
      healthCollection("X", 100, { doa: 75, dead: 0, age: 0, grubby: 0 }, { doa: 60, dead: 10, age: 10, grubby: 10 }),
    ]),
  ]);
  const root = await renderSummary(targetState(data));
  const doaCard = document.querySelector('[aria-label^="DOA:"]');
  assert.match(doaCard.getAttribute("aria-label"), /Rate 75\.00% of items\. Attribute: -\. Target less than or equal to 60\.00%/);
  assert.equal(doaCard.querySelector('[data-testid="metric-bullet-rate"]').textContent, "75.00%");
  assert.ok(Math.abs(parseFloat(doaCard.querySelector('[data-testid="metric-bullet-fill"]').getAttribute("data-width")) - (75 / 94) * 100) < 1e-9);
  assert.ok(Math.abs(parseFloat(doaCard.querySelector('[data-testid="metric-bullet-target"]').getAttribute("data-left")) - (60 / 94) * 100) < 1e-9);
  await act(async () => root.unmount());
});

test("library cards always offer Edit limits, while the rule shows only for one collection and one metric", async () => {
  saveTargetsMetricValueRequests.length = 0;
  statisticsRequests.length = 0;
  const grubbyCollection = healthCollection("X", 200, { doa: 0, dead: 0, age: 0, grubby: 5 }, { doa: 10, dead: 10, age: 10, grubby: 10 });
  grubbyCollection.grubby.minCharges = 30;
  const otherCollection = healthCollection("Y", 100, { doa: 0, dead: 0, age: 0, grubby: 5 }, { doa: 10, dead: 10, age: 10, grubby: 10 });
  const data = chartData("healthyitems", [library("A", [grubbyCollection]), library("B", [otherCollection])]);
  const root = await renderSummary(targetState(data));
  const editA = 'button[aria-label="Edit target for A library"]';
  assert.ok(document.querySelector(editA));
  await click('button[aria-label^="X:"]');
  assert.ok(document.querySelector(editA));
  assert.equal(document.querySelector('[aria-label^="A:"] [data-testid="library-metric-rule"]').textContent, "Unhealthy on any of 4 health attributes");
  await click('button[aria-label^="Grubby:"]');
  assert.ok(document.querySelector(editA));
  assert.ok(document.querySelector('button[aria-label="Edit target for B library"]'));
  assert.equal(document.querySelector('[aria-label^="A:"] [data-testid="library-metric-rule"]').textContent, "Unhealthy at ≥ 30 checkouts");
  assert.equal(document.querySelector('[aria-label^="B:"] [data-testid="library-metric-rule"]').textContent, "Grubby rule varies by collection");
  await click(editA);
  assert.deepEqual(statisticsRequests.at(-1), [endpoint, { libraryCode: "A", collectionCode: "X" }]);
  const view = document.defaultView;
  const slider = document.querySelector('input[type="range"][aria-label="Grubby attribute value"]');
  assert.equal(slider.value, "30");
  Object.getOwnPropertyDescriptor(view.HTMLInputElement.prototype, "value").set.call(slider, "45");
  await act(async () => slider.dispatchEvent(new view.Event("input", { bubbles: true })));
  await click('button[aria-label="Apply attribute value update"]');
  assert.deepEqual(saveTargetsMetricValueRequests.at(-1), [endpoint, { libraryCode: "A", collectionCode: "X", metric: "grubby", value: 45 }]);
  await click('button[aria-label^="Old:"]');
  assert.ok(document.querySelector(editA));
  await act(async () => root.unmount());
});

test("library gauge reports the healthy complement of metric findings", async () => {
  const data = chartData("healthyitems", [
    library("A", [
      healthCollection("X", 100, { doa: 5, dead: 0, age: 0, grubby: 0 }, { doa: 5, dead: 10, age: 25, grubby: 10 }),
    ]),
  ]);
  const root = await renderSummary(targetState(data));
  const libraryA = document.querySelector('[aria-label^="A:"]');
  assert.match(libraryA.getAttribute("aria-label"), /95\.00% healthy/);
  assert.equal(libraryA.querySelector('[data-testid="library-gauge-rate"]').textContent, "5%");
  const healthyArc = libraryA.querySelector('[data-testid="library-gauge-healthy"]');
  // 95% healthy is 342 degrees, less the 2.5 degree gap shared with its neighbour.
  assert.ok(Math.abs(arcAngles(healthyArc.getAttribute("d")).sweep - 339.5) < 0.05);
  await act(async () => root.unmount());
});

test("library and collection selections filter the metric gauges and each other", async () => {
  const root = await renderSummary(targetState(healthyData()));
  await click('[aria-label^="X:"]');
  assert.equal(document.querySelector('[aria-label^="X:"]').getAttribute("aria-selected"), "true");
  assert.match(document.querySelector('[aria-label^="A:"]').getAttribute("aria-label"), /40 items identified for review/);
  assert.match(document.querySelector('[aria-label^="B:"]').getAttribute("aria-label"), /40 items identified for review/);
  assert.match(document.querySelector('[aria-label^="Grubby:"]').getAttribute("aria-label"), /30 items above target/);
  await click('[aria-label^="Grubby:"]');
  assert.match(document.querySelector('[aria-label^="A:"]').getAttribute("aria-label"), /20 items identified for review/);

  await click('[aria-label^="A:"]');
  assert.match(document.querySelector('[aria-label^="X:"]').getAttribute("aria-label"), /20 items identified for review across 100 items \(20\.0%\).*Target <=10\.0%/);
  assert.match(document.querySelector('[aria-label^="Grubby:"]').getAttribute("aria-label"), /10 items above target/);
  assert.equal(document.querySelector('[aria-label^="X:"]').querySelectorAll('[data-testid^="collection-gauge-segment-"]').length, 0);
  await click('[aria-label^="Y:"]');
  assert.match(document.querySelector('[aria-label^="A:"]').getAttribute("aria-label"), /25 items identified for review/);
  await click('[aria-label^="B:"]');
  assert.match(document.querySelector('[aria-label^="X:"]').getAttribute("aria-label"), /60 items identified for review across 200 items \(30\.0%\).*Target <=15\.0%/);
  assert.match(document.querySelector('[aria-label^="Y:"]').getAttribute("aria-label"), /5 items identified for review across 200 items \(2\.5%\).*Target <=10\.0%/);

  await click(hideHealthyToggle);
  assert.equal(document.querySelector(hideHealthyToggle).getAttribute("aria-checked"), "true");
  assert.ok(document.querySelector('[aria-label^="X:"]'));
  assert.ok(document.querySelector('[data-testid="summary-collection-grid"] [aria-label^="Y:"]'), "a targeted collection stays visible");
  await click('[aria-label="Clear library, collection, and health attribute targets"]');
  assert.equal(document.querySelector('[aria-label="Clear library, collection, and health attribute targets"]'), null);
  assert.equal(document.querySelector('[aria-label^="Grubby:"]').getAttribute("aria-selected"), "true");
  assert.ok(!document.querySelector('[aria-label^="DOA:"]'), "metrics within target are hidden once nothing selects them");
  assert.ok(!document.querySelector('[data-testid="summary-collection-grid"] [aria-label^="Y:"]'), "unselected, within-target collections are hidden again");
  await act(async () => root.unmount());
});

const unhealthyMixData = () => chartData("healthyitems", [
  library("A", [
    healthCollection("X", 100, { doa: 10, dead: 20, age: 30, grubby: 40 }, { doa: 5, dead: 10, age: 25, grubby: 10 }),
    healthCollection("Y", 100, { doa: 1, dead: 1, age: 1, grubby: 1 }, { doa: 5, dead: 10, age: 25, grubby: 10 }),
  ]),
  library("B", [
    healthCollection("Z", 100, { doa: 0, dead: 0, age: 0, grubby: 0 }, { doa: 5, dead: 10, age: 25, grubby: 10 }),
  ]),
]);
const hideHealthyToggle = '[aria-label="Hide healthy libraries, health attributes and collections"]';
const grid = (name) => `[data-testid="summary-${name}-grid"]`;

test("Target unhealthy items can be pressed repeatedly until the targets stop changing", async () => {
  const root = await renderSummary(targetState(unhealthyMixData()));
  const button = () => document.querySelector('[aria-label="Target the unhealthy libraries, health attributes and collections"]');
  const hint = () => document.querySelector('[data-testid="summary-targeting-hint"]').getAttribute("aria-description");
  assert.equal(button().disabled, false);
  let presses = 0;
  while (!button().disabled && presses < 6) {
    await click('[aria-label="Target the unhealthy libraries, health attributes and collections"]');
    presses += 1;
  }
  assert.ok(presses >= 1 && presses < 6, `converged after ${presses} presses`);
  assert.equal(button().disabled, true);
  assert.match(hint(), /nothing more to target/);
  await act(async () => root.unmount());
});

test("the selection bar separates targeting from display and removes single targets", async () => {
  const root = await renderSummary(targetState(unhealthyMixData()));
  const bar = () => document.querySelector('[data-testid="summary-selection-bar"]').textContent;
  const hint = () => document.querySelector('[data-testid="summary-targeting-hint"]').getAttribute("aria-description");
  const clearTargets = '[aria-label="Clear library, collection, and health attribute targets"]';
  assert.match(bar(), /Targeting/);
  assert.match(bar(), /Actions/);
  assert.doesNotMatch(bar(), /Display|Act on targets/);
  assert.ok(document.querySelector(`[data-testid="summary-selection-bar"] ${hideHealthyToggle}`), "Hide healthy items sits in the Actions section");
  assert.match(bar(), /Libraries:All/);
  assert.match(bar(), /Health attributes:All/);
  assert.match(bar(), /Collections:All/);
  assert.match(hint(), /Counting everything/);
  assert.equal(document.querySelector(clearTargets), null);

  await click(`${grid("collection")} button[aria-label^="X:"]`);
  await click('button[aria-label^="Grubby:"]');
  assert.match(bar(), /Collections:X ×/);
  assert.match(bar(), /Health attributes:Grubby ×/);
  assert.match(hint(), /Edit limits (applies the same values|changes)/);
  assert.ok(document.querySelector(clearTargets));

  await click('[aria-label="Remove collection X from the targets"]');
  assert.match(bar(), /Collections:All/);
  await click('[aria-label="Remove health attribute Grubby from the targets"]');
  assert.match(bar(), /Health attributes:All/);
  assert.equal(document.querySelector(clearTargets), null);
  await act(async () => root.unmount());
});

test("Hide healthy items only hides cards within target and says how many", async () => {
  const root = await renderSummary(targetState(unhealthyMixData()));
  const display = () => document.querySelector('[data-testid="summary-display-hint"]').getAttribute("aria-description");
  assert.match(display(), /Would hide 1 library · 3 health attributes · 2 collections within target/);
  assert.match(document.querySelector('[data-testid="summary-libraries-badge"]').textContent, /1 of 2 over target/);
  assert.match(document.querySelector('[data-testid="summary-collections-badge"]').textContent, /1 of 3 over target/);
  const libraryCards = () => document.querySelectorAll(`${grid("library")} [data-testid="library-gauge-rate"]`).length;
  const collectionCards = () => document.querySelectorAll(`${grid("collection")} [data-testid="collection-gauge-quantity"]`).length;
  assert.equal(libraryCards(), 2);
  assert.equal(collectionCards(), 3);
  assert.ok(document.querySelector('[aria-label^="Old:"]'));

  await click(hideHealthyToggle);
  assert.equal(libraryCards(), 1);
  assert.equal(collectionCards(), 1);
  assert.ok(document.querySelector(`${grid("collection")} [aria-label^="X:"]`));
  assert.equal(document.querySelector('[aria-label^="Old:"]'), null, "a health attribute within target is hidden");
  assert.equal(document.querySelector('[aria-label^="DOA:"]'), null);
  assert.ok(document.querySelector('[aria-label^="Grubby:"]'));
  assert.match(display(), /Hiding 1 library · 3 health attributes · 2 collections within target/);
  assert.match(document.querySelector('[data-testid="summary-libraries-badge"]').textContent, /1 of 2 over target · 1 healthy hidden/);
  assert.match(document.querySelector('[data-testid="summary-collections-badge"]').textContent, /1 of 3 over target · 2 healthy hidden/);

  await click(hideHealthyToggle);
  assert.equal(libraryCards(), 2);
  assert.equal(collectionCards(), 3);
  assert.ok(document.querySelector('[aria-label^="Old:"]'));
  assert.doesNotMatch(document.querySelector('[data-testid="summary-libraries-badge"]').textContent, /hidden/);
  await act(async () => root.unmount());
});

test("Hide healthy items explains an empty section and offers to show healthy items", async () => {
  const healthy = chartData("healthyitems", [library("A", [
    healthCollection("X", 100, { doa: 0, dead: 0, age: 0, grubby: 0 }, { doa: 5, dead: 10, age: 25, grubby: 10 }),
  ])]);
  const root = await renderSummary(targetState(healthy));
  await click(hideHealthyToggle);
  assert.match(document.body.textContent, /All libraries are within target, so they are hidden/);
  assert.match(document.body.textContent, /All collections are within target, so they are hidden/);
  assert.match(document.body.textContent, /All health attributes are within target, so they are hidden/);
  await click('button[aria-label="Show healthy items, including those within target"]');
  assert.equal(document.querySelector(hideHealthyToggle).getAttribute("aria-checked"), "false");
  await act(async () => root.unmount());
});

test("the help explains the difference between targeting and hiding", async () => {
  const root = await renderSummary(targetState(unhealthyMixData()));
  assert.equal(document.querySelector('[data-testid="summary-help"]'), null);
  await click('[aria-label="How targeting and hiding work"]');
  const help = document.querySelector('[data-testid="summary-help"]').textContent;
  assert.match(help, /Targeting:.*numbers are recomputed/);
  assert.match(help, /Hiding:.*never changes any numbers/);
  await act(async () => root.unmount());
});

test("the summary stays on screen, greyed, while it reloads and after a failed refresh", async () => {
  const data = unhealthyMixData();
  let refreshes = 0;
  const loadingRoot = await renderSummary({ ...targetState(data, null, true, () => { refreshes += 1; }), updatedAt: Date.now() - 120000 });
  assert.ok(document.querySelector('[data-testid="summary-updating-bar"]'));
  assert.match(document.querySelector('[data-testid="summary-updating-bar"]').textContent, /Updating\.\.\. Last updated 2 min ago/);
  assert.equal(document.querySelector('[data-testid="summary-content"]').getAttribute("aria-busy"), "true");
  assert.ok(document.querySelector('[aria-label^="Grubby:"]'), "previous values remain");
  assert.equal(document.querySelector('[data-testid="summary-skeleton-card"]'), null);
  assert.ok(document.querySelector('[data-testid="summary-library-grid"]'), "previous cards remain");
  await act(async () => loadingRoot.unmount());

  const staleRoot = await renderSummary({ ...targetState(data, null, true), stale: true });
  assert.match(document.querySelector('[data-testid="summary-updating-bar"]').textContent, /Updating for the new selection/);
  await act(async () => staleRoot.unmount());

  const errorRoot = await renderSummary({ ...targetState(data, "HTTP 503", false, () => { refreshes += 1; }), updatedAt: Date.now() - 300000 });
  assert.equal(document.querySelector('[data-testid="summary-updating-bar"]'), null);
  assert.equal(document.querySelector('[data-testid="summary-content"]').getAttribute("aria-busy"), "false");
  assert.match(document.querySelector('[data-testid="summary-error-bar"]').textContent, /Healthy items: HTTP 503 Showing data from 5 min ago/);
  assert.ok(document.querySelector('[aria-label^="Grubby:"]'));
  await click('[aria-label="Retry healthy items summary data"]');
  assert.equal(refreshes, 1);
  await act(async () => errorRoot.unmount());
});

test("the first load shows skeleton cards in each section instead of collapsing", async () => {
  const root = await renderSummary(targetState(null, null, true));
  for (const name of ["library", "metric", "collection"]) {
    assert.ok(document.querySelector(`[data-testid="summary-${name}-skeleton"]`), `${name} skeleton`);
  }
  assert.ok(document.querySelectorAll('[data-testid="summary-skeleton-card"]').length >= 12);
  assert.equal(document.querySelector('[data-testid="summary-updating-bar"]'), null);
  assert.equal(document.querySelector('[data-testid="summary-overall-health"]'), null);
  await act(async () => root.unmount());
});

test("saving a target refreshes the summary and the matching detail chart, and the panel stays open", async () => {
  saveTargetsMetricValueRequests.length = 0;
  const refreshed = [];
  const grubbyCollection = healthCollection("X", 200, { doa: 0, dead: 0, age: 0, grubby: 5 }, { doa: 10, dead: 10, age: 10, grubby: 10 });
  grubbyCollection.grubby.minCharges = 30;
  let healthyRefreshes = 0;
  const root = await renderSummary(
    targetState(chartData("healthyitems", [library("A", [grubbyCollection])]), null, false, () => { healthyRefreshes += 1; }),
    1200,
    { detailRefreshers: { grubby: () => refreshed.push("grubby"), age: () => refreshed.push("age") } },
  );
  await click('button[aria-label^="X:"]');
  await click('button[aria-label^="Grubby:"]');
  await click('button[aria-label="Edit Grubby target"]');
  const view = document.defaultView;
  const slider = document.querySelector('input[type="range"][aria-label="Grubby attribute value"]');
  Object.getOwnPropertyDescriptor(view.HTMLInputElement.prototype, "value").set.call(slider, "45");
  await act(async () => slider.dispatchEvent(new view.Event("input", { bubbles: true })));
  await click('button[aria-label="Apply attribute value update"]');
  assert.equal(healthyRefreshes, 1);
  assert.deepEqual(refreshed, ["grubby"]);
  assert.ok(document.querySelector('[data-testid="summary-content"]'), "the summary is still rendered");
  await act(async () => root.unmount());
});

test("library and collection gauges count a shared item once across stacked metrics", async () => {
  const data = chartData("healthyitems", [
    library("A", [
      {
        collectionCode: "X",
        totalItems: 100,
        metricCombinations: [{ count: 80, metrics: ["doa", "dead", "age", "grubby"] }],
        doa: healthMetric(80, 100, 20),
        dead: healthMetric(80, 100, 20),
        age: healthMetric(80, 100, 20),
        grubby: healthMetric(80, 100, 20),
      },
    ]),
  ]);
  const root = await renderSummary(targetState(data));
  const libraryA = document.querySelector('[aria-label^="A:"]');
  assert.match(libraryA.getAttribute("aria-label"), /80 items identified for review/);
  assert.match(libraryA.getAttribute("aria-label"), /20\.00% healthy/);
  assert.equal(libraryA.querySelector('[data-testid="library-gauge-rate"]').textContent, "80%");
  const librarySegments = [...libraryA.querySelectorAll('[data-testid^="library-gauge-segment-"]')];
  assert.deepEqual(librarySegments.map((segment) => segment.getAttribute("data-testid")), ["library-gauge-segment-doa"]);
  assert.match(document.querySelector('[aria-label^="X:"]').getAttribute("aria-label"), /80 items identified for review across 100 items \(80\.0%\).*Target <=80\.0%/);
  assert.equal(document.querySelector('[data-testid="collection-gauge-quantity"]').textContent, "80");
  await act(async () => root.unmount());
});

test("library gauge segments report the unhealthy count for the hovered metric on web", async () => {
  const root = await renderSummary(targetState(healthyData()));
  const libraryA = document.querySelector('[aria-label^="A:"]');
  const segment = libraryA.querySelector('[data-testid^="library-gauge-segment-"]');
  const [, count, percent] = segment.getAttribute("aria-label").match(/^([\d,]+) \w+ items \(([\d.]+)% of library\)$/);
  await act(async () => segment.dispatchEvent(new window.MouseEvent("mouseover", { bubbles: true })));
  assert.ok(document.body.textContent.includes(`items (${percent}% of library)`), document.body.textContent);
  await act(async () => segment.dispatchEvent(new window.MouseEvent("mouseout", { bubbles: true })));
  assert.ok(!document.body.textContent.includes(`(${percent}% of library)`));
  await act(async () => root.unmount());
});

test("healthyitems load error is shown and retry invokes the request refresh", async () => {
  let retries = 0;
  const root = await renderSummary(targetState(null, "offline", false, () => { retries += 1; }));
  assert.match(document.body.textContent, /Healthy items: offline/);
  assert.match(document.body.textContent, /Library data unavailable/);
  assert.match(document.body.textContent, /Collection data unavailable/);
  await click('[aria-label="Retry healthy items summary data"]');
  assert.equal(retries, 1);
  await act(async () => root.unmount());
});

test("Dead and DOA charts remain adjacent in the Analysis Targets screen", () => {
  const source = fs.readFileSync(`${__dirname}/AnalysisTargetsScreen.tsx`, "utf8");
  assert.ok(source.indexOf('title="Dead"') < source.indexOf('title="DOA"'));
});
