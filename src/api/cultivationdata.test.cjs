const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  module._compile(compiled, filename);
};
const originalLoad = Module._load;
Module._load = (request, ...rest) =>
  request === "./utils" ? { handleApiError: () => {} } : originalLoad(request, ...rest);
const {
  mapDatabaseCultivationToSavedCultivation,
  mapSavedCultivationToRecord,
} = require("./cultivationdata.ts");
Module._load = originalLoad;
const {
  fromSavedCultivation,
  toSavedFields,
} = require("../CultivateScreen/weedingFilters.ts");

const sync = (cultivation) =>
  mapDatabaseCultivationToSavedCultivation(
    JSON.parse(
      JSON.stringify(
        mapSavedCultivationToRecord({ id: "1", name: "n", savedAt: "2026-01-01T00:00:00.000Z", ...cultivation }, "garden"),
      ),
    ),
  );

test("combined weeding filters and statuses survive syncing", () => {
  const filters = [
    { type: "tooold", min: "60", max: "120" },
    { type: "grubby", min: "20", max: "" },
    { type: "dead", min: "0", max: "36" },
  ];
  const synced = sync(toSavedFields(filters, "any", ["available", "on-loan"]));
  assert.deepEqual(fromSavedCultivation(synced), {
    filters,
    match: "any",
    statuses: ["available", "on-loan"],
  });
  // App versions that predate combined filters read the first one from these fields
  assert.equal(synced.filterType, "tooold");
  assert.equal(synced.weedingCreatedMonths, "60");
});

test("former Transfers and Status saves still convert after syncing", () => {
  assert.deepEqual(
    fromSavedCultivation(sync({ mode: "transfer", minCharges: "28", inactiveMonths: "15", createdMonths: "0" })),
    { filters: [{ type: "grubby", min: "28", max: "" }, { type: "dead", min: "15", max: "" }], match: "all" },
  );
  assert.deepEqual(
    fromSavedCultivation(sync({ mode: "find", statusType: ["missing", "lost"], inactiveWeeks: "5" })),
    { filters: [{ type: "dead", min: "5", max: "" }], match: "all", statuses: ["missing", "lost"] },
  );
});
