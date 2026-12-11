const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const ts = require("typescript");
const XLSX = require("xlsx");

const compile = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText, filename);
};
require.extensions[".ts"] = compile;

const downloads = [];
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "react-native") return { Platform: { OS: "web" } };
  if (request === "expo-file-system/legacy" || request === "expo-sharing") return {};
  if (request === "./downloadFile") return {
    downloadTextFile: (content, fileName, mimeType) => downloads.push({ kind: "text", content, fileName, mimeType }),
    downloadBytesFile: (bytes, fileName, mimeType) => downloads.push({ kind: "bytes", bytes, fileName, mimeType }),
    downloadBase64File: () => { throw new Error("web saves bytes, not base64"); },
    toSafeFileName: originalLoad.call(this, "./downloadFile.ts", parent, isMain).toSafeFileName,
  };
  return originalLoad.call(this, request, parent, isMain);
};
const {
  exportItemsAsSpreadsheet,
  isExportCancelled,
  describeMissingItems,
  formatExportProgress,
} = require("./itemSpreadsheetExport.ts");
const { EXPORT_CHUNK_SIZE, MAX_ITEM_EXPORT } = require("../api/itemExport.ts");
Module._load = originalLoad;

const URL_BASE = "http://dataportal.test/api";
const barcodesOf = (count, prefix = "B") => Array.from({ length: count }, (_, i) => `${prefix}${String(i).padStart(6, "0")}`);

/** A stand-in for /export-items-by-barcodes: same CSV shape, a found header, optional failures. */
const fakeServer = ({ missing = new Set(), fail = () => null, delayMs = 2 } = {}) => {
  const state = { requests: [], inFlight: 0, maxInFlight: 0 };
  global.fetch = async (url, init) => {
    assert.equal(url, `${URL_BASE}/export-items-by-barcodes`);
    const body = JSON.parse(init.body);
    const call = state.requests.push(body);
    state.inFlight += 1;
    state.maxInFlight = Math.max(state.maxInFlight, state.inFlight);
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(resolve, delayMs);
        init.signal?.addEventListener("abort", () => {
          clearTimeout(timer);
          const error = new Error("aborted");
          error.name = "AbortError";
          reject(error);
        }, { once: true });
      });
      const failure = fail(body, call);
      if (failure === "network") throw new TypeError("Failed to fetch");
      if (failure) return new Response(JSON.stringify({ error: `failed ${failure}` }), { status: failure });
      const rows = body.barcodes.map((barcode) => {
        const status = missing.has(barcode) ? "Not found" : "Available";
        // Same order as the dataportal: own reason, shared reason, then legacy health reasons.
        const legacy = body.healthReasons?.[barcode]?.length ? `Health: ${body.healthReasons[barcode].join("; ")}` : "";
        const reason = body.reasons?.[barcode] || body.reason || legacy;
        return `"${barcode}","${status}","${reason}"`;
      });
      const found = body.barcodes.filter((barcode) => !missing.has(barcode)).length;
      return new Response(`﻿"Barcode","Status","Reason"\r\n${rows.join("\r\n")}\r\n`, {
        status: 200,
        headers: { "Content-Type": "text/csv; charset=utf-8", "X-Export-Found": String(found) },
      });
    } finally {
      state.inFlight -= 1;
    }
  };
  return state;
};

const csvLines = (download) => download.content.replace(/^﻿/, "").trimEnd().split("\r\n");

test("large exports go out in chunks, two at a time, and come back as one file in order", async () => {
  downloads.length = 0;
  const server = fakeServer();
  const barcodes = barcodesOf(12000);
  const progress = [];
  const result = await exportItemsAsSpreadsheet({
    serverlessUrl: URL_BASE,
    barcodes: [...barcodes, barcodes[5], ` ${barcodes[6]} `, ""],
    name: "Big export",
    format: "csv",
    onProgress: (done, total) => progress.push([done, total]),
  });

  assert.deepEqual(server.requests.map((body) => body.barcodes.length), [5000, 5000, 2000]);
  assert.ok(server.requests.every((body) => body.barcodes.length <= EXPORT_CHUNK_SIZE));
  assert.equal(server.maxInFlight, 2);
  assert.deepEqual(progress[0], [0, 12000]);
  assert.deepEqual(progress.at(-1), [12000, 12000]);
  assert.deepEqual(result, { fileName: "Big export.csv", requested: 12000, found: 12000 });

  assert.equal(downloads.length, 1);
  assert.match(downloads[0].content, /^﻿"Barcode"/);
  assert.equal(downloads[0].content.indexOf("﻿", 1), -1);
  const lines = csvLines(downloads[0]);
  assert.equal(lines.length, 12001);
  assert.equal(lines.filter((line) => line.startsWith('"Barcode"')).length, 1);
  assert.deepEqual(lines.slice(1).map((line) => line.split(",")[0].replace(/"/g, "")), barcodes);
});

test("an Excel export joins the chunks into one sheet with one header row", async () => {
  downloads.length = 0;
  fakeServer();
  const barcodes = barcodesOf(7000);
  await exportItemsAsSpreadsheet({ serverlessUrl: URL_BASE, barcodes, name: "Excel export", format: "xlsx" });

  assert.equal(downloads[0].kind, "bytes");
  const workbook = XLSX.read(downloads[0].bytes, { type: "array" });
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1 });
  assert.equal(rows.length, 7001);
  assert.deepEqual(rows[0], ["Barcode", "Status", "Reason"]);
  assert.deepEqual(rows.slice(1).map((row) => row[0]), barcodes);
});

test("each request carries only its own per-item reasons and health reasons", async () => {
  downloads.length = 0;
  const server = fakeServer();
  const barcodes = barcodesOf(6000);
  await exportItemsAsSpreadsheet({
    serverlessUrl: URL_BASE,
    barcodes,
    name: "Reasons",
    format: "csv",
    reasons: { [barcodes[0]]: "Health: DOA", [barcodes[5500]]: "Health: Dead; Grubby", other: "Health: Old" },
    healthReasons: { [barcodes[0]]: ["doa"], [barcodes[5500]]: ["grubby", "dead"], other: ["age"] },
  });
  assert.deepEqual(server.requests[0].reasons, { [barcodes[0]]: "Health: DOA" });
  assert.deepEqual(server.requests[1].reasons, { [barcodes[5500]]: "Health: Dead; Grubby" });
  assert.deepEqual(server.requests[0].healthReasons, { [barcodes[0]]: ["doa"] });
  assert.deepEqual(server.requests[1].healthReasons, { [barcodes[5500]]: ["grubby", "dead"] });
  assert.equal(server.requests[0].reason, undefined);
  const lines = csvLines(downloads[0]);
  assert.equal(lines[1], `"${barcodes[0]}","Available","Health: DOA"`);
  assert.equal(lines[5501], `"${barcodes[5500]}","Available","Health: Dead; Grubby"`);
  assert.equal(lines[2], `"${barcodes[1]}","Available",""`);
});

test("a shared reason goes with every request and fills every row", async () => {
  downloads.length = 0;
  const server = fakeServer();
  const barcodes = barcodesOf(6000);
  await exportItemsAsSpreadsheet({
    serverlessUrl: URL_BASE,
    barcodes,
    name: "Shared reason",
    format: "csv",
    reason: " Weed: Grubby, 21 or more checkouts ",
  });
  assert.deepEqual(server.requests.map((body) => body.reason), [
    "Weed: Grubby, 21 or more checkouts",
    "Weed: Grubby, 21 or more checkouts",
  ]);
  assert.equal(server.requests[0].reasons, undefined);
  const lines = csvLines(downloads[0]);
  assert.ok(lines.slice(1).every((line) => line.endsWith(',"Weed: Grubby, 21 or more checkouts"')));
});

test("a chunk that fails with a server error is retried once", async () => {
  downloads.length = 0;
  let failed = false;
  const server = fakeServer({
    fail: (body) => {
      if (!failed && body.barcodes[0] === "B005000") {
        failed = true;
        return 503;
      }
      return null;
    },
  });
  const result = await exportItemsAsSpreadsheet({ serverlessUrl: URL_BASE, barcodes: barcodesOf(8000), name: "Retry", format: "csv" });
  assert.equal(server.requests.length, 3);
  assert.equal(result.found, 8000);
  assert.equal(csvLines(downloads[0]).length, 8001);
});

test("a network failure twice in a row fails the export without saving", async () => {
  downloads.length = 0;
  const server = fakeServer({ fail: () => "network" });
  await assert.rejects(
    exportItemsAsSpreadsheet({ serverlessUrl: URL_BASE, barcodes: barcodesOf(10), name: "x", format: "csv" }),
    /Could not reach the server/,
  );
  assert.equal(server.requests.length, 2);
  assert.equal(downloads.length, 0);
});

test("a refused request is not retried and shows the server's message", async () => {
  downloads.length = 0;
  const server = fakeServer({ fail: () => 400 });
  await assert.rejects(
    exportItemsAsSpreadsheet({ serverlessUrl: URL_BASE, barcodes: barcodesOf(10), name: "x", format: "csv" }),
    /failed 400/,
  );
  assert.equal(server.requests.length, 1);
  assert.equal(downloads.length, 0);
});

test("cancelling stops the export and saves nothing", async () => {
  downloads.length = 0;
  const server = fakeServer({ delayMs: 20 });
  const controller = new AbortController();
  const pending = exportItemsAsSpreadsheet({
    serverlessUrl: URL_BASE,
    barcodes: barcodesOf(20000),
    name: "x",
    format: "csv",
    signal: controller.signal,
    onProgress: (done) => { if (done >= 5000) controller.abort(); },
  });
  await assert.rejects(pending, (error) => isExportCancelled(error));
  assert.ok(server.requests.length < 4);
  assert.equal(downloads.length, 0);
});

test("exports over the limit are refused before any request", async () => {
  const server = fakeServer();
  assert.equal(MAX_ITEM_EXPORT, 50000);
  await assert.rejects(
    exportItemsAsSpreadsheet({ serverlessUrl: URL_BASE, barcodes: barcodesOf(50001), name: "x", format: "csv" }),
    /Too many items to export \(50,001\)\. Exports are limited to 50,000/,
  );
  await assert.rejects(
    exportItemsAsSpreadsheet({ serverlessUrl: URL_BASE, barcodes: [" ", ""], name: "x", format: "csv" }),
    /No items were found/,
  );
  assert.equal(server.requests.length, 0);
});

test("missing barcodes are counted across chunks and described once", async () => {
  downloads.length = 0;
  const barcodes = barcodesOf(6000);
  fakeServer({ missing: new Set([barcodes[1], barcodes[5999]]) });
  const result = await exportItemsAsSpreadsheet({ serverlessUrl: URL_BASE, barcodes, name: "x", format: "csv" });
  assert.equal(result.found, 5998);
  assert.equal(describeMissingItems(result), 'Exported 6,000 rows. 2 barcodes were not found and are marked "Not found".');
  assert.equal(describeMissingItems({ ...result, found: 5999 }), 'Exported 6,000 rows. 1 barcode was not found and is marked "Not found".');
  assert.equal(describeMissingItems({ ...result, found: 6000 }), null);
  assert.equal(describeMissingItems({ ...result, found: null }), null);
});

test("progress text counts items only for multi-chunk exports", () => {
  assert.equal(formatExportProgress(0, 64), "Preparing spreadsheet…");
  assert.equal(formatExportProgress(10000, 40000), "Exporting 10,000 of 40,000 items…");
});
