const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const ts = require("typescript");
const { JSDOM } = require("jsdom");

const loadTypeScript = (module, filename) => {
  const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
      esModuleInterop: true,
    },
  }).outputText;
  module._compile(compiled, filename);
};
require.extensions[".tsx"] = loadTypeScript;
require.extensions[".ts"] = loadTypeScript;

const dom = new JSDOM("<!doctype html><html><body><button id='origin'>Origin</button><div id='root'></div></body></html>", {
  url: "http://localhost",
});
global.window = dom.window;
global.document = dom.window.document;
global.Node = dom.window.Node;
global.HTMLElement = dom.window.HTMLElement;
global.navigator = dom.window.navigator;
global.IS_REACT_ACT_ENVIRONMENT = true;

const React = require("react");
const { act } = React;
const { createRoot } = require("react-dom/client");
const ContextMenu = require("./GrubbyBarContextMenu.web.tsx").default;

test("menu saves the chosen bar and supports dismissal and keyboard focus", async () => {
  const root = createRoot(document.getElementById("root"));
  const origin = document.getElementById("origin");
  let saved = 0;
  const colours = { panelBackground: "#fff", border: "#aaa", text: "#111" };
  const Harness = () => {
    const [open, setOpen] = React.useState(true);
    const close = React.useCallback(() => setOpen(false), []);
    return open && React.createElement(ContextMenu, {
      x: 10000,
      y: 10000,
      label: "Library A",
      colours,
      onClose: close,
      onSave: () => { saved += 1; close(); },
    });
  };

  origin.focus();
  await act(async () => root.render(React.createElement(Harness)));
  const menu = document.querySelector('[role="menu"]');
  const item = document.querySelector('[role="menuitem"]');
  assert.equal(menu.getAttribute("aria-label"), "Actions for Library A");
  assert.equal(item.textContent, "Save as Crop");
  assert.equal(document.activeElement, item);
  assert.equal(parseInt(menu.style.left, 10), window.innerWidth - 220);
  assert.equal(parseInt(menu.style.top, 10), window.innerHeight - 48);
  await act(async () => item.click());
  assert.equal(saved, 1);
  assert.equal(document.querySelector('[role="menu"]'), null);
  await act(async () => root.unmount());

  origin.focus();
  const escapeRoot = createRoot(document.getElementById("root"));
  await act(async () => escapeRoot.render(React.createElement(Harness)));
  await act(async () => window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  assert.equal(document.querySelector('[role="menu"]'), null);
  assert.equal(document.activeElement, origin);
  await act(async () => escapeRoot.unmount());

  const outsideRoot = createRoot(document.getElementById("root"));
  await act(async () => outsideRoot.render(React.createElement(Harness)));
  await act(async () => origin.dispatchEvent(new window.Event("pointerdown", { bubbles: true })));
  assert.equal(document.querySelector('[role="menu"]'), null);
  assert.equal(saved, 1);
  await act(async () => outsideRoot.unmount());
});

test("chart context menu saves all selected bars, or the clicked bar when nothing is selected", async () => {
  const originalLoad = Module._load;
  const colours = {
    panelBackground: "#fff", background: "#fff", border: "#aaa", text: "#111",
    primary: "#070", warning: "#a00",
  };
  const element = (tag) => ({ children, accessibilityLabel, onPress, onContextMenu, ...props }) =>
    React.createElement(tag, {
      "aria-label": accessibilityLabel,
      onClick: onPress,
      onContextMenu,
      ...(tag === "button" ? { type: "button", disabled: props.disabled } : {}),
    }, children);
  const Button = ({ label, onPress, disabled }) =>
    React.createElement("button", { onClick: onPress, disabled }, label);
  Module._load = function (request, parent, isMain) {
    if (request === "react-native") {
      return {
        ActivityIndicator: element("span"), Pressable: element("button"),
        Text: element("span"), View: element("div"),
        StyleSheet: { create: (styles) => styles, absoluteFillObject: {} },
        useWindowDimensions: () => ({ width: 1200 }),
      };
    }
    if (request === "@expo/vector-icons") return { Ionicons: element("span") };
    if (request === "../components/Button") return { __esModule: true, default: Button, IconButton: Button };
    if (request === "../components/Panel") {
      return { __esModule: true, default: ({ children, headerActions }) =>
        React.createElement("div", null, headerActions, children) };
    }
    if (request === "../context/ThemeContext") return { useTheme: () => ({ colours }) };
    return originalLoad.call(this, request, parent, isMain);
  };
  let Chart;
  try {
    Chart = require("./TargetsChart.web.tsx").default;
  } finally {
    Module._load = originalLoad;
  }
  const data = {
    chartType: "grubby",
    byLibrary: [
      { libraryCode: "A", collections: [{ collectionCode: "X", minCharges: 3, totalItems: 2, matchingItems: 1 }] },
      { libraryCode: "B", collections: [{ collectionCode: "X", minCharges: 4, totalItems: 2, matchingItems: 1 }] },
    ],
  };
  const saved = [];
  const root = createRoot(document.getElementById("root"));
  await act(async () => root.render(React.createElement(Chart, {
    data, loading: false, error: null, title: "Grubby",
    onSaveCrop: (libraries, collections) => saved.push({ libraries, collections }),
  })));
  const rightClick = async (label) => {
    const event = new window.MouseEvent("contextmenu", {
      bubbles: true, cancelable: true, clientX: 30, clientY: 40, button: 2,
    });
    await act(async () => document.querySelector(`[aria-label="${label}"]`).dispatchEvent(event));
    assert.equal(event.defaultPrevented, true);
  };
  await rightClick("Select library A");
  assert.equal(document.querySelector('[role="menuitem"]').textContent, "Save as Crop");
  await act(async () => document.querySelector('[role="menuitem"]').click());
  assert.deepEqual(saved, [{ libraries: ["A"], collections: [] }]);

  await act(async () => document.querySelector('[aria-label="Select library A"]').click());
  await act(async () => document.querySelector('[aria-label="Select library B"]').click());
  await rightClick("Select collection X");
  assert.equal(document.querySelector('[role="menuitem"]').textContent, "Save selected bars as Crop");
  assert.equal(document.querySelector('[role="menu"]').getAttribute("aria-label"), "Actions for selected bars");
  await act(async () => document.querySelector('[role="menuitem"]').click());
  assert.deepEqual(saved[1], { libraries: ["A", "B"], collections: [] });
  assert.ok(document.querySelector('[aria-label="Select collection X"]'));

  await act(async () => document.querySelector('[aria-label="Select collection X"]').click());
  await rightClick("Deselect library A");
  await act(async () => document.querySelector('[role="menuitem"]').click());
  assert.deepEqual(saved[2], { libraries: ["A", "B"], collections: ["X"] });
  assert.ok(document.querySelector('[aria-label="Deselect library A"]'));
  assert.ok(document.querySelector('[aria-label="Deselect library B"]'));
  assert.ok(document.querySelector('[aria-label="Deselect collection X"]'));

  await act(async () => root.render(React.createElement(Chart, {
    data: { ...data, chartType: "dead" }, loading: false, error: null,
    title: "Dead", onSaveCrop: () => { throw new Error("unexpected save"); },
  })));
  const otherEvent = new window.MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 });
  await act(async () => document.querySelector('[aria-label="Select library A"]').dispatchEvent(otherEvent));
  assert.equal(otherEvent.defaultPrevented, false);
  assert.equal(document.querySelector('[role="menu"]'), null);
  await act(async () => root.unmount());
  dom.window.close();
});
