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
global.IS_REACT_ACT_ENVIRONMENT = true;
const React = require("react");
const { act } = React;
const { createRoot } = require("react-dom/client");

const requests = [];
const targetRequests = [];
const hydratedBarcodes = [];
const createdCrops = [];
const navigations = [];
const book = { humeLibraryData: { item_barcode: "123" } };
const pickerSeeds = [];
const spreadsheetExports = [];
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "react-native") return {
    Alert: { alert: () => {} },
    Platform: { OS: "web" },
  };
  if (request === "@react-navigation/native") return {
    useNavigation: () => ({ navigate: (...args) => navigations.push(args) }),
  };
  if (request === "../context/EndpointSettings") return { useSettings: () => ({ serverlessUrl: "server" }) };
  if (request === "../context/garden/GardenContext") return { useGarden: () => ({ activeGardenId: "garden" }) };
  if (request === "../context/crop/CropContext") {
    const cropActions = () => ({
      createAndLoadCrop: async (...args) => {
        createdCrops.push(args);
        return { id: "crop-1" };
      },
    });
    return { useCrop: cropActions, useCropActions: cropActions };
  }
  if (request === "../api/results") return {
    fetchResultsLite: async (server, params) => {
      requests.push({ server, params });
      return { items: [book], isLimited: false };
    },
    fetchResultsByTarget: async (server, params) => {
      targetRequests.push({ server, params });
      return { barcodes: ["123"], isLimited: false };
    },
    fetchResultsByBarcodes: async (_server, barcodes) => {
      hydratedBarcodes.push(barcodes);
      return [book];
    },
  };
  if (request === "../context/SaveCropPreferencesContext") return {
    useSaveCropPreferences: () => ({ spreadsheetFormat: "xlsx", setSpreadsheetFormat: async () => {} }),
  };
  if (request === "../utils/itemSpreadsheetExport") return {
    exportItemsAsSpreadsheet: async (request) => {
      spreadsheetExports.push(request);
      return { fileName: "file.xlsx", requested: request.barcodes.length, found: request.barcodes.length };
    },
    describeMissingItems: () => null,
    formatExportProgress: () => "Preparing spreadsheet…",
    isExportCancelled: () => false,
  };
  if (request === "../api/cropSavePreprocessing") return {
    prepareBooksForCropSave: async (_server, books) => books,
  };
  if (request === "../components/SaveCropModal") return {
    __esModule: true,
    default: ({ visible, title, onConfirm, errorText, advanced, spreadsheet }) => visible
      ? React.createElement("div", { "data-testid": "crop-modal" },
          React.createElement("span", null, title),
          errorText && React.createElement("span", null, errorText),
          advanced && React.createElement("button", {
            "data-testid": "toggle-advanced",
            onClick: advanced.onToggle,
          }, advanced.label),
          advanced && advanced.expanded && React.createElement("span", { "data-testid": "advanced-open" }),
          advanced && advanced.expanded && advanced.panel,
          spreadsheet && React.createElement("button", {
            "data-testid": "export-spreadsheet",
            onClick: spreadsheet.onExport,
          }, spreadsheet.format),
          React.createElement("button", {
            "data-testid": "confirm-crop",
            onClick: onConfirm,
          }, "Confirm"))
      : null,
  };
  if (request === "./CustomCropThresholdPicker") return {
    __esModule: true,
    default: ({ onChange, initialThreshold }) => {
      pickerSeeds.push(initialThreshold);
      React.useEffect(() => {
        onChange({ threshold: 5, count: 10, limitReason: null });
      }, []);
      return React.createElement("span", { "data-testid": "picker" }, "picker");
    },
  };
  if (request === "./MetricEditor") return {
    METRIC_VALUE_UNITS: { doa: "months", dead: "months", age: "months", grubby: "checkouts" },
  };
  return originalLoad.call(this, request, parent, isMain);
};
const { useMetricCropSave } = require("./useMetricCropSave.tsx");
Module._load = originalLoad;

test("metric crop save uses each metric target, creates the crop, and opens Harvest", async () => {
  let controller;
  const Harness = () => {
    controller = useMetricCropSave();
    return controller.modal;
  };
  const root = createRoot(document.getElementById("root"));
  await act(async () => root.render(React.createElement(Harness)));
  const cases = [
    {
      metric: "grubby",
      thresholdField: "minCharges",
      threshold: 3,
      params: { filterType: "grubby", minCharges: 3 },
    },
    {
      metric: "dead",
      thresholdField: "inactiveMonths",
      threshold: 12,
      params: { filterType: "dead", inactiveMonths: 12 },
    },
    {
      metric: "age",
      thresholdField: "createdMonths",
      threshold: 36,
      params: { filterType: "tooold", createdMonths: 36 },
    },
    {
      metric: "doa",
      thresholdField: "createdMonths",
      threshold: 3,
      params: { filterType: "doa", doa: true, createdMonths: 3 },
    },
  ];
  for (const { metric, thresholdField, threshold } of cases) {
    const data = {
      chartType: metric,
      byLibrary: [{
        libraryCode: "A",
        collections: [{ collectionCode: "X", [thresholdField]: threshold }],
      }],
    };
    await act(async () => controller.openCrop(data, ["A"], ["X"], {}, metric));
    assert.ok(document.querySelector('[data-testid="crop-modal"]'));
    await act(async () => {
      document.querySelector('[data-testid="confirm-crop"]').click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }

  assert.deepEqual(requests, cases.map(({ params }) => ({
    server: "server",
    params: {
      mode: "weeding",
      ...params,
      libraryCode: "A",
      collectionCode: "X",
    },
  })));
  assert.equal(createdCrops.length, 4);
  assert.equal(createdCrops[0][0], "garden");
  assert.match(createdCrops[0][1], /^Grubby targets /);
  assert.equal(createdCrops[0][3], "Weed");
  assert.deepEqual(createdCrops[0][4], [{ ...book, healthReasons: ["grubby"] }]);
  assert.match(createdCrops[1][1], /^Dead targets /);
  assert.match(createdCrops[2][1], /^Old targets /);
  assert.match(createdCrops[3][1], /^DOA targets /);
  assert.equal(navigations.length, 4);
  assert.ok(navigations.every((args) =>
    args[0] === "Harvest" && args[1].cropId === "crop-1" && args[1].clearFilters === true));
  await act(async () => root.unmount());
});

test("summary metric crop save queries results-by-target and hydrates returned barcodes", async () => {
  requests.length = 0;
  targetRequests.length = 0;
  hydratedBarcodes.length = 0;
  createdCrops.length = 0;
  navigations.length = 0;
  let controller;
  const Harness = () => {
    controller = useMetricCropSave();
    return controller.modal;
  };
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(React.createElement(Harness)));
  const metrics = ["doa", "dead", "age", "grubby"];
  for (const metric of metrics) {
    await act(async () => controller.openTargetCrop([metric], ["A", "B"], ["X", "Y"]));
    await act(async () => {
      container.querySelector('[data-testid="confirm-crop"]').click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }

  assert.deepEqual(targetRequests, metrics.map((metric) => ({
    server: "server",
    params: { metricType: [metric], libraryCode: "A,B", collectionCode: "X,Y" },
  })));
  assert.deepEqual(hydratedBarcodes, metrics.map(() => ["123"]));
  assert.equal(createdCrops.length, 4);
  assert.ok(createdCrops.every((args) => args[3] === "Health"));
  assert.equal(requests.length, 0);
  assert.equal(navigations.length, 4);
  await act(async () => root.unmount());
  container.remove();
});

test("summary crop save narrows results-by-target and the stored query by BISAC and DEI", async () => {
  targetRequests.length = 0;
  createdCrops.length = 0;
  let controller;
  const Harness = () => {
    controller = useMetricCropSave();
    return controller.modal;
  };
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(React.createElement(Harness)));
  await act(async () => controller.openTargetCrop(["dead"], ["A"], [], {
    categoryFilters: { bisac: "FAMILY & RELATIONSHIPS", dei: "Disability" },
  }));
  await act(async () => {
    container.querySelector('[data-testid="confirm-crop"]').click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  assert.equal(targetRequests.length, 1);
  assert.equal(targetRequests[0].params.bisac, "FAMILY & RELATIONSHIPS");
  assert.equal(targetRequests[0].params.dei, "Disability");
  const cultivation = createdCrops[0][5].cultivation;
  assert.equal(cultivation.targetQuery.bisac, "FAMILY & RELATIONSHIPS");
  assert.equal(cultivation.targetQuery.dei, "Disability");
  assert.match(cultivation.summary, /BISAC: FAMILY & RELATIONSHIPS · DEI: Disability/);

  // A plain chart crop opened afterwards does not keep the previous filters.
  targetRequests.length = 0;
  await act(async () => controller.openTargetCrop(["dead"], ["A"], []));
  await act(async () => {
    container.querySelector('[data-testid="confirm-crop"]').click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  assert.equal(targetRequests[0].params.bisac, undefined);
  assert.equal(targetRequests[0].params.dei, undefined);
  await act(async () => root.unmount());
  container.remove();
});

test("custom crop slider starts at the average stored target for the crop scope", async () => {
  let controller;
  const Harness = () => {
    controller = useMetricCropSave();
    return controller.modal;
  };
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(React.createElement(Harness)));
  const data = {
    chartType: "healthyitems",
    byLibrary: [{
      libraryCode: "A",
      collections: [
        { collectionCode: "X", doa: { createdMonths: 48 } },
        { collectionCode: "Y", doa: { createdMonths: 36 } },
        { collectionCode: "Z", doa: { createdMonths: null } },
      ],
    }],
  };
  pickerSeeds.length = 0;
  await act(async () => controller.openTargetCrop(["doa"], ["A"], ["X", "Y", "Z"], { customData: data }));
  await act(async () => {
    container.querySelector('[data-testid="toggle-advanced"]').click();
  });
  assert.equal(pickerSeeds.at(-1), 42);
  await act(async () => root.unmount());
  container.remove();
});

test("custom crop saves at the chosen threshold via lite queries without changing targets", async () => {
  let controller;
  const Harness = () => {
    controller = useMetricCropSave();
    return controller.modal;
  };
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(React.createElement(Harness)));
  const data = {
    chartType: "healthyitems",
    byLibrary: [{ libraryCode: "A", collections: [{ collectionCode: "X", createdMonths: 36 }] }],
  };
  const liteBefore = requests.length;
  const targetsBefore = targetRequests.length;
  const cropsBefore = createdCrops.length;
  await act(async () => controller.openTargetCrop(["doa"], ["A"], ["X"], { customData: data }));
  await act(async () => {
    container.querySelector('[data-testid="toggle-advanced"]').click();
  });
  await act(async () => {
    container.querySelector('[data-testid="confirm-crop"]').click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  assert.deepEqual(requests.slice(liteBefore), [{
    server: "server",
    params: { mode: "weeding", filterType: "doa", doa: true, createdMonths: 5, libraryCode: "A", collectionCode: "X" },
  }]);
  assert.equal(targetRequests.length, targetsBefore);
  assert.equal(createdCrops.length, cropsBefore + 1);
  assert.match(createdCrops[cropsBefore][1], /≥ 5/);
  assert.equal(createdCrops[cropsBefore][5], undefined);
  await act(async () => root.unmount());
  container.remove();
});

test("expanding a multi-attribute crop shows crop type options but keeps the target query save", async () => {
  let controller;
  const Harness = () => {
    controller = useMetricCropSave();
    return controller.modal;
  };
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(React.createElement(Harness)));
  const data = { chartType: "healthyitems", byLibrary: [] };
  const liteBefore = requests.length;
  const targetsBefore = targetRequests.length;
  await act(async () => controller.openTargetCrop(["doa", "dead"], ["A"], ["X"], { customData: data }));
  assert.equal(container.querySelector('[data-testid="advanced-open"]'), null);
  await act(async () => {
    container.querySelector('[data-testid="toggle-advanced"]').click();
  });
  assert.ok(container.querySelector('[data-testid="advanced-open"]'));
  assert.equal(container.querySelector('[data-testid="picker"]'), null);
  await act(async () => {
    container.querySelector('[data-testid="confirm-crop"]').click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  assert.equal(requests.length, liteBefore);
  assert.equal(targetRequests.length, targetsBefore + 1);
  await act(async () => root.unmount());
  container.remove();
});

test("saving as a spreadsheet exports the selection's barcodes with health reasons and saves no crop", async () => {
  let controller;
  const Harness = () => {
    controller = useMetricCropSave();
    return controller.modal;
  };
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(React.createElement(Harness)));
  const cropsBefore = createdCrops.length;
  spreadsheetExports.length = 0;
  await act(async () => controller.openTargetCrop(["doa"], ["A"], ["X"]));
  assert.equal(container.querySelector('[data-testid="export-spreadsheet"]').textContent, "xlsx");
  await act(async () => {
    container.querySelector('[data-testid="export-spreadsheet"]').click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  assert.equal(spreadsheetExports.length, 1);
  assert.equal(spreadsheetExports[0].serverlessUrl, "server");
  assert.deepEqual(spreadsheetExports[0].barcodes, ["123"]);
  assert.equal(spreadsheetExports[0].format, "xlsx");
  assert.equal(typeof spreadsheetExports[0].healthReasons, "object");
  // The Reason column text, one entry per item that has health reasons.
  assert.equal(typeof spreadsheetExports[0].reasons, "object");
  for (const [barcode, text] of Object.entries(spreadsheetExports[0].reasons)) {
    assert.ok(spreadsheetExports[0].barcodes.includes(barcode));
    assert.match(text, /^Health: /);
  }
  assert.match(spreadsheetExports[0].name, /DOA/);
  assert.equal(createdCrops.length, cropsBefore);
  // The dialog closes once the file is saved.
  assert.equal(container.querySelector('[data-testid="crop-modal"]'), null);
  await act(async () => root.unmount());
  container.remove();
});
