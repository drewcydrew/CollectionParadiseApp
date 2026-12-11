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
const dom = new JSDOM("<!doctype html><html><body></body></html>");
global.window = dom.window;
global.document = dom.window.document;
global.IS_REACT_ACT_ENVIRONMENT = true;
const React = require("react");
const { act } = React;
const { createRoot } = require("react-dom/client");

const element = (tag) => ({ children, accessibilityLabel, accessibilityRole, accessibilityState, onPress, disabled }) =>
  React.createElement(tag, {
    "aria-label": accessibilityLabel,
    role: accessibilityRole,
    "aria-checked": accessibilityState?.checked === undefined ? undefined : String(accessibilityState.checked),
    disabled: tag === "button" ? Boolean(disabled) : undefined,
    onClick: onPress,
  }, children);

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "react-native") return {
    ActivityIndicator: element("span"), Text: element("span"), View: element("div"),
    TouchableOpacity: element("button"), ScrollView: element("div"), KeyboardAvoidingView: element("div"),
    StyleSheet: { create: (styles) => styles },
    Platform: { OS: "web" },
    Modal: ({ visible, children }) => (visible ? React.createElement("section", { "data-testid": "modal" }, children) : null),
    TextInput: ({ value, onChangeText, accessibilityLabel, placeholder }) =>
      React.createElement("input", { value, placeholder, "aria-label": accessibilityLabel, onChange: (event) => onChangeText(event.target.value) }),
  };
  if (request === "@expo/vector-icons") return { Ionicons: () => null };
  if (request === "../context/ThemeContext") return { useTheme: () => ({ colours: {} }) };
  if (request === "../utils/spreadsheetExport") return {
    SPREADSHEET_FORMAT_OPTIONS: [{ value: "xlsx", label: "Excel (.xlsx)" }, { value: "csv", label: "CSV" }],
    SPREADSHEET_FORMAT_SHORT_LABEL: { xlsx: "Excel", csv: "CSV" },
  };
  return originalLoad.call(this, request, parent, isMain);
};
const SaveCropModal = require("./SaveCropModal.tsx").default;
Module._load = originalLoad;

const buttons = () => [...document.querySelectorAll("button")];
const button = (text) => buttons().find((b) => b.textContent === text);
const primary = () => buttons()[buttons().length - 1];

const setup = async (props = {}) => {
  const calls = { confirm: 0, export: 0, formats: [] };
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const render = (extra = {}) => root.render(React.createElement(SaveCropModal, {
    visible: true,
    title: "Save Search Results",
    cropName: "Weed Grubby",
    onCropNameChange: () => {},
    openAfterSaving: true,
    onOpenAfterSavingChange: () => {},
    cropType: "Weed",
    onCropTypeChange: () => {},
    onConfirm: () => { calls.confirm += 1; },
    onCancel: () => {},
    spreadsheet: {
      format: "xlsx",
      onFormatChange: (format) => calls.formats.push(format),
      onExport: () => { calls.export += 1; },
    },
    ...props,
    ...extra,
  }));
  await act(async () => render());
  return { calls, root, container, render };
};

const teardown = async ({ root, container }) => {
  await act(async () => root.unmount());
  container.remove();
};

test("the dialog opens on Crop and saves a crop", async () => {
  const ctx = await setup();
  assert.equal(document.querySelector('[aria-label="Save as crop"]').getAttribute("aria-checked"), "true");
  assert.ok(button("Weed"), "crop type chips are shown");
  assert.match(document.body.textContent, /Open crop after saving/);
  assert.equal(primary().textContent, "Save crop");
  await act(async () => primary().click());
  assert.equal(ctx.calls.confirm, 1);
  assert.equal(ctx.calls.export, 0);
  await teardown(ctx);
});

test("choosing Spreadsheet swaps the crop options for formats and exports instead", async () => {
  const ctx = await setup();
  await act(async () => document.querySelector('[aria-label="Save as spreadsheet"]').click());
  assert.equal(button("Weed"), undefined, "crop type chips are hidden");
  assert.doesNotMatch(document.body.textContent, /Open crop after saving/);
  assert.equal(primary().textContent, "Export Excel");
  await act(async () => button("CSV").click());
  assert.deepEqual(ctx.calls.formats, ["csv"]);
  await act(async () => ctx.render({ spreadsheet: { format: "csv", onFormatChange: () => {}, onExport: () => { ctx.calls.export += 1; } } }));
  assert.equal(primary().textContent, "Export CSV");
  await act(async () => primary().click());
  assert.equal(ctx.calls.export, 1);
  assert.equal(ctx.calls.confirm, 0);
  await teardown(ctx);
});

test("a selection too large to crop opens on Spreadsheet, and Crop explains why it is disabled", async () => {
  const reason = "Crops are limited to 5,000 items. Save them as a spreadsheet instead.";
  const ctx = await setup({ saveDisabledReason: reason });
  assert.equal(document.querySelector('[aria-label="Save as spreadsheet"]').getAttribute("aria-checked"), "true");
  assert.equal(primary().disabled, false);
  await act(async () => document.querySelector('[aria-label="Save as crop"]').click());
  assert.match(document.body.textContent, /Crops are limited to 5,000 items/);
  assert.equal(primary().disabled, true);
  await teardown(ctx);
});

test("without spreadsheet options the dialog is the plain crop dialog with a Save button", async () => {
  const ctx = await setup({ spreadsheet: undefined });
  assert.equal(document.querySelector('[aria-label="Save as spreadsheet"]'), null);
  assert.equal(primary().textContent, "Save");
  await teardown(ctx);
});

test("while exporting, every control is locked and the progress label is shown", async () => {
  const ctx = await setup({ saveDisabledReason: "too big" });
  await act(async () => ctx.render({
    saveDisabledReason: "too big",
    spreadsheet: { format: "xlsx", onFormatChange: () => {}, onExport: () => {}, isExporting: true },
  }));
  assert.match(document.body.textContent, /Preparing spreadsheet…/);
  assert.equal(primary().textContent, "Exporting…");
  assert.ok(buttons().every((b) => b.disabled));
  await teardown(ctx);
});

test("with onCancelExport, Cancel stays enabled during an export and stops it instead of closing", async () => {
  let stopped = 0;
  let closed = 0;
  const ctx = await setup({ onCancel: () => { closed += 1; } });
  await act(async () => ctx.render({
    spreadsheet: {
      format: "xlsx",
      onFormatChange: () => {},
      onExport: () => {},
      isExporting: true,
      exportingLabel: "Exporting 10,000 of 40,000 items…",
      onCancelExport: () => { stopped += 1; },
    },
  }));
  assert.match(document.body.textContent, /Exporting 10,000 of 40,000 items…/);
  const cancel = document.querySelector('[aria-label="Stop export"]');
  assert.ok(cancel);
  assert.equal(cancel.disabled, false);
  assert.equal(primary().disabled, true);
  await act(async () => cancel.click());
  assert.equal(stopped, 1);
  assert.equal(closed, 0);
  await teardown(ctx);
});
