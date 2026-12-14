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

const platform = { OS: "web" };
let viewportWidth = 1200;
const colours = { text: "#111", textSecondary: "#555", primary: "#070", secondary: "#a0a", tertiary: "#aa0", quaternary: "#a00", border: "#aaa", warning: "#a00", background: "#fff" };
const flatten = (style) => Object.assign({}, ...[style].flat(Infinity).filter(Boolean));
// Views report the content width once after mounting, as React Native does.
const element = (tag) => function MockElement({ children, style, testID, onPress, onLayout, accessibilityLabel, accessibilityState, accessibilityRole, disabled, numberOfLines }) {
  React.useEffect(() => {
    onLayout?.({ nativeEvent: { layout: { width: viewportWidth - 50, height: 100 } } });
  }, []);
  return React.createElement(tag, {
    "data-testid": testID,
    "data-style": JSON.stringify(flatten(style)),
    "data-lines": numberOfLines,
    "aria-label": accessibilityLabel,
    "aria-selected": accessibilityState?.selected,
    role: accessibilityRole,
    onClick: onPress,
    disabled,
  }, children);
};
const MockButton = ({ label, icon, size, variant, onPress, accessibilityLabel, disabled, style }) => React.createElement("button", {
  onClick: onPress, "aria-label": accessibilityLabel, disabled, "data-icon": [icon, size, variant].join(), "data-style": JSON.stringify(flatten(style)),
}, label);
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "react-native") return {
    ActivityIndicator: element("span"), Pressable: element("button"), Text: element("span"), View: element("div"),
    StyleSheet: { create: (styles) => styles, absoluteFillObject: {} },
    Platform: platform,
    useWindowDimensions: () => ({ width: viewportWidth, height: 800, fontScale: 1 }),
  };
  if (request === "react-native-reanimated") return { useReducedMotion: () => true };
  if (request === "../components/Panel") return { __esModule: true, default: ({ children }) => React.createElement("section", null, children) };
  if (request === "../components/Button") return { __esModule: true, default: MockButton, IconButton: MockButton };
  if (request === "../context/ThemeContext") return { useTheme: () => ({ colours }) };
  if (request === "../AnalysisTargetsScreen/useAnimatedGaugeValues") return { useAnimatedGaugeValues: (values) => values };
  if (request === "./useTransferCropSave") return {
    getTransferSaveLimitReason: (count) => (count === 0 ? "Nothing to save." : null),
    useTransferCropSave: () => ({ open: () => {}, isSaving: false, modal: null }),
  };
  return originalLoad.call(this, request, parent, isMain);
};
const TransferSummaryPanel = require("./TransferSummaryPanel.tsx").default;
Module._load = originalLoad;

const counts = (matchingItems, totalItems = 1000) => ({ matchingItems, totalItems, ageItems: matchingItems * 3, useItems: matchingItems * 4, activityItems: matchingItems * 2 });
const transferData = (libraryCount, collectionCount) => ({
  byLibrary: Array.from({ length: libraryCount }, (_, l) => {
    const collections = Array.from({ length: collectionCount }, (_, c) => ({ collectionCode: `C${String(c + 1).padStart(2, "0")}`, ...counts((l + c) * 7) }));
    const total = (key) => collections.reduce((sum, row) => sum + row[key], 0);
    return { libraryCode: `Library ${l + 1}`, collections, matchingItems: total("matchingItems"), totalItems: total("totalItems"), ageItems: total("ageItems"), useItems: total("useItems"), activityItems: total("activityItems") };
  }),
});
const criteria = { createdMonths: "60", maxCreatedMonths: "", minCharges: "15", maxCharges: "", inactiveMonths: "13", maxInactiveMonths: "" };
const panelFor = (data) => React.createElement(TransferSummaryPanel, {
  state: { data, loading: false, stale: false, error: null, updatedAt: null, refresh: () => {} }, params: {}, criteria, scopeKey: "scope",
});
const render = async (data, width) => {
  viewportWidth = width;
  const root = createRoot(document.getElementById("root"));
  await act(async () => root.render(panelFor(data)));
  return root;
};

const all = (selector) => [...document.querySelectorAll(selector)];
const styleOf = (node) => JSON.parse(node.getAttribute("data-style"));
const cards = (kind) => all(`[data-testid^="transfer-${kind}-card-"]`);
/** Number of cards in each row of a section. */
const rowsOf = (kind) => {
  const rows = new Map();
  for (const card of cards(kind)) {
    const row = card.closest('[data-style*=\'"alignItems":"stretch","gap":8\']');
    rows.set(row, (rows.get(row) ?? 0) + 1);
  }
  return [...rows.values()];
};
const onNative = async (run) => {
  platform.OS = "ios";
  try { await run(); } finally { platform.OS = "web"; }
};

test("native shows every card, sized by its content and flexing to fill the row", () => onNative(async () => {
  for (const [width, libraryRows, collectionRows] of [[768, [2, 1], [4]], [1024, [3], [4]], [390, [1, 1, 1], [2, 2]]]) {
    const root = await render(transferData(3, 4), width);
    assert.deepEqual(rowsOf("library"), libraryRows, `${width} libraries`);
    assert.deepEqual(rowsOf("collection"), collectionRows, `${width} collections`);
    for (const card of [...cards("library"), ...cards("collection")]) {
      const style = styleOf(card);
      assert.equal(style.height, "auto");
      assert.equal(style.width, undefined);
      assert.deepEqual([style.flexGrow, style.flexBasis], [1, 0]);
      // Directly inside the row: a fixed-width wrapper is what collapsed on iPad.
      assert.equal(styleOf(card.parentElement).width, undefined);
      assert.equal(styleOf(card.parentElement).alignItems, "stretch");
      const body = styleOf(card.querySelector("button"));
      assert.deepEqual([body.flex, body.flexBasis, body.flexShrink], [undefined, "auto", 0]);
      assert.match(card.textContent, /candidates?.*Save$/);
    }
    await act(async () => root.unmount());
  }
}));

test("native columns follow rotation in both directions", () => onNative(async () => {
  const data = transferData(3, 8);
  const root = await render(data, 1024);
  const rotate = async (width) => {
    viewportWidth = width;
    await act(async () => root.render(panelFor(data)));
    return [rowsOf("library"), rowsOf("collection")];
  };
  assert.deepEqual([rowsOf("library"), rowsOf("collection")], [[3], [5, 3]]);
  assert.deepEqual(await rotate(768), [[2, 1], [4, 4]]);
  assert.deepEqual(await rotate(1024), [[3], [5, 3]]);
  await act(async () => root.unmount());
}));

test("native cards keep their outer size when they are selected", () => onNative(async () => {
  const root = await render(transferData(3, 4), 768);
  const size = (card) => styleOf(card).borderWidth + styleOf(card).padding;
  const before = [size(cards("library")[0]), size(cards("collection")[0])];
  await act(async () => cards("library")[0].querySelector("button").click());
  await act(async () => cards("collection")[0].querySelector("button").click());
  assert.equal(styleOf(cards("library")[0]).borderWidth, 4);
  assert.equal(styleOf(cards("collection")[0]).borderWidth, 4);
  assert.deepEqual([size(cards("library")[0]), size(cards("collection")[0])], before);
  await act(async () => root.unmount());
}));

test("web keeps fixed-width cells from the measured width and fixed card heights", async () => {
  const root = await render(transferData(3, 4), 1024);
  // 974 wide: two library columns and six collection columns.
  assert.ok(cards("library").every((card) => styleOf(card).height === 200 && styleOf(card.parentElement).width === 483));
  assert.ok(cards("collection").every((card) => styleOf(card).height === 150 && styleOf(card.parentElement).width === 155));
  await act(async () => root.unmount());
});
