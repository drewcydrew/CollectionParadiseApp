const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 },
  }).outputText;
  module._compile(compiled, filename);
};
const { addToExclusionList } = require("./exclusionList.ts");

const BASE = "https://example.test/api";
const jsonResponse = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

let calls;
let originalFetch;

beforeEach(() => {
  calls = [];
  originalFetch = global.fetch;
});

afterEach(() => {
  global.fetch = originalFetch;
});

const stubFetch = (handler) => {
  global.fetch = async (url, init) => {
    calls.push({ url, method: init?.method ?? "GET", body: init?.body });
    return handler(url, init);
  };
};

test("posts a barcode that is not already on the list", async () => {
  stubFetch((url, init) =>
    init?.method === "POST"
      ? jsonResponse(201, { row: { id: 7, barcode: "123" } })
      : jsonResponse(200, { rows: [{ id: 1, barcode: "999" }] }),
  );

  const result = await addToExclusionList(BASE, " 123 ", "month");

  assert.equal(result.status, "added");
  assert.equal(calls.at(-1).method, "POST");
  assert.equal(calls.at(-1).url, `${BASE}/exclusion-list`);
  assert.equal(
    calls.at(-1).body,
    JSON.stringify({ barcode: "123", duration: "month" }),
  );
});

test("re-adds a barcode whose existing entry has expired", async () => {
  stubFetch((_url, init) =>
    init?.method === "POST"
      ? jsonResponse(201, { row: { id: 8, barcode: "123" } })
      : jsonResponse(200, {
          rows: [{ id: 3, barcode: "123", expires_at: "2020-01-01T00:00:00Z", expired: true }],
        }),
  );

  const result = await addToExclusionList(BASE, "123", "week");

  assert.equal(result.status, "added");
  assert.equal(calls.at(-1).body, JSON.stringify({ barcode: "123", duration: "week" }));
});

test("does not post when the barcode is already listed, ignoring whitespace", async () => {
  stubFetch(() => jsonResponse(200, { rows: [{ id: 3, barcode: "123 " }] }));

  const result = await addToExclusionList(BASE, "123", "permanent");

  assert.equal(result.status, "exists");
  assert.equal(calls.some((call) => call.method === "POST"), false);
});

test("throws the server error when the POST fails", async () => {
  stubFetch((_url, init) =>
    init?.method === "POST"
      ? jsonResponse(400, { error: "Barcode is required." })
      : jsonResponse(200, { rows: [] }),
  );

  await assert.rejects(() => addToExclusionList(BASE, "123", "permanent"), {
    message: "Barcode is required.",
  });
});
