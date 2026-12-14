const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  module._compile(compiled, filename);
};
const { fetchResultsAggregated, fetchResultsLite } = require("./results");

/** Runs a request against a stubbed server and returns the status values it asked for. */
const requestedStatuses = async (fetcher, params) => {
  const originalFetch = global.fetch;
  let requested;
  global.fetch = async (url) => {
    requested = new URL(url);
    throw new Error("stubbed");
  };
  try {
    await fetcher("http://server/api", params).catch(() => {});
  } finally {
    global.fetch = originalFetch;
  }
  assert.ok(requested, "no request was made");
  return requested.searchParams.getAll("status");
};

for (const fetcher of [fetchResultsLite, fetchResultsAggregated]) {
  for (const mode of ["weeding", "find", "transfer"]) {
    test(`${fetcher.name} sends statuses once in ${mode} mode`, async () => {
      const params = { mode, filterType: "grubby", top: 20, minCharges: 5 };
      assert.deepEqual(
        await requestedStatuses(fetcher, { ...params, status: ["available", "on-loan"] }),
        ["available,on-loan"],
      );
      assert.deepEqual(await requestedStatuses(fetcher, { ...params, status: [] }), []);
      assert.deepEqual(await requestedStatuses(fetcher, params), []);
    });
  }
}
