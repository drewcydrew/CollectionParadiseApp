const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  module._compile(compiled, filename);
};
const {
  DEFAULT_WEEDING_FILTERS,
  addFilter,
  canMatchAll,
  fromSavedCultivation,
  getAddBlockedReason,
  isAnySearch,
  isFiltering,
  removeFilter,
  toFiltersParam,
  toRangeParams,
  toSavedFields,
  updateFilter,
} = require("./weedingFilters");

const f = (type, min = "0", max = "") => ({ type, min, max });

test("filters are added in order, once each, and removed with their range", () => {
  let filters = addFilter(DEFAULT_WEEDING_FILTERS, "tooold", "all");
  filters = addFilter(filters, "tooold", "all");
  filters = updateFilter(filters, "tooold", { min: "60" });
  filters = updateFilter(filters, "tooold", { max: "120" });
  assert.deepEqual(filters, [f("grubby"), f("tooold", "60", "120")]);
  assert.deepEqual(addFilter(removeFilter(filters, "tooold"), "tooold", "all"), [f("grubby"), f("tooold")]);
  assert.deepEqual(removeFilter([f("grubby")], "grubby"), []);
});

test("Dead on Arrival combines with Grubby and Age only when matching any", () => {
  const covered = "Covered by Dead on Arrival, unless you match any";
  assert.equal(getAddBlockedReason([f("doa")], "grubby", "all"), covered);
  assert.equal(getAddBlockedReason([f("doa")], "tooold", "all"), covered);
  assert.equal(getAddBlockedReason([f("doa")], "dead", "all"), null);
  assert.equal(getAddBlockedReason([f("dead")], "doa", "all"), null);
  assert.equal(
    getAddBlockedReason([f("grubby"), f("tooold")], "doa", "all"),
    "Remove Grubby and Age first, or match any",
  );
  assert.deepEqual(addFilter([f("doa")], "grubby", "all"), [f("doa")]);

  assert.deepEqual(addFilter([f("doa")], "grubby", "any"), [f("doa"), f("grubby")]);
  assert.equal(getAddBlockedReason([f("doa")], "doa", "any"), "Already added");
  assert.equal(canMatchAll([f("doa"), f("grubby")]), false);
  assert.equal(canMatchAll([f("doa"), f("dead")]), true);
  assert.equal(canMatchAll([f("grubby"), f("tooold")]), true);
});

test("matching any needs two filters that narrow the results", () => {
  const grubby = f("grubby", "20");
  assert.equal(isAnySearch([grubby, f("tooold", "60")], "any"), true);
  assert.equal(isAnySearch([grubby, f("tooold", "60")], "all"), false);
  assert.equal(isAnySearch([grubby, f("tooold")], "any"), false);
  assert.equal(isAnySearch([grubby, f("doa")], "any"), true);
  assert.equal(isAnySearch([], "any"), false);
});

test("the filters parameter lists only filters that narrow the results", () => {
  assert.equal(
    toFiltersParam([f("grubby", "20"), f("dead"), f("tooold", "60", "120"), f("doa")]),
    "grubby:20:,tooold:60:120,doa::",
  );
  assert.equal(toFiltersParam([f("grubby", "0", "0")]), "grubby::0");
});

test("range params combine every filter and leave out unset bounds", () => {
  assert.deepEqual(toRangeParams(DEFAULT_WEEDING_FILTERS), {});
  assert.deepEqual(
    toRangeParams([f("grubby", "20", "40"), f("dead", "12"), f("tooold", "0", "60")]),
    { minCharges: 20, maxCharges: 40, inactiveMonths: 12, maxCreatedMonths: 60 },
  );
  assert.deepEqual(toRangeParams([f("grubby", "0", "0")]), { maxCharges: 0 });
  assert.deepEqual(toRangeParams([f("doa", "18"), f("dead", "6", "24")]), {
    createdMonths: 18,
    maxCharges: 1,
    inactiveMonths: 6,
    maxInactiveMonths: 24,
  });
});

test("only Dead on Arrival filters without a range", () => {
  assert.equal(isFiltering(f("grubby")), false);
  assert.equal(isFiltering(f("grubby", "1")), true);
  assert.equal(isFiltering(f("dead", "0", "9")), true);
  assert.equal(isFiltering(f("doa")), true);
});

test("single-filter weeding saves load, including their legacy field names", () => {
  const load = (fields) => fromSavedCultivation({ mode: "weeding", ...fields });
  assert.deepEqual(load({ filterType: "grubby", threshold: "12", maxThreshold: "" }), {
    filters: [f("grubby", "12")],
    match: "all",
  });
  assert.deepEqual(
    load({ filterType: "dead", inactiveMonths: "6", maxWeedingInactiveMonths: "24" }).filters,
    [f("dead", "6", "24")],
  );
  assert.deepEqual(
    load({ filterType: "tooold", weedingCreatedMonths: "60", maxWeedingCreatedMonths: "90" }).filters,
    [f("tooold", "60", "90")],
  );
  assert.deepEqual(load({ filterType: "tooold", yearsOld: "60" }).filters, [f("tooold", "60")]);
  assert.deepEqual(load({ filterType: "doa", createdYears: 18 }).filters, [f("doa", "18")]);
});

test("Transfers saves become the sliders that have a range, plus their statuses", () => {
  assert.deepEqual(
    fromSavedCultivation({
      mode: "transfer",
      minCharges: "5",
      maxCharges: "",
      createdMonths: "0",
      maxCreatedMonths: "36",
      inactiveMonths: "12",
      maxInactiveMonths: "",
      transferStatusEnabled: true,
      statusType: ["available"],
    }),
    {
      filters: [f("grubby", "5"), f("tooold", "0", "36"), f("dead", "12")],
      match: "all",
      statuses: ["available"],
    },
  );
  assert.deepEqual(fromSavedCultivation({ mode: "transfer", statusType: "lost" }), {
    filters: DEFAULT_WEEDING_FILTERS,
    match: "all",
  });
});

test("Status saves become statuses plus a Dead slider", () => {
  assert.deepEqual(
    fromSavedCultivation({ mode: "find", statusType: ["missing", "lost"], inactiveWeeks: "4" }),
    { filters: [f("dead", "4")], match: "all", statuses: ["missing", "lost"] },
  );
  assert.deepEqual(fromSavedCultivation({ mode: "find" }), {
    filters: [f("dead")],
    match: "all",
    statuses: ["missing"],
  });
});

test("combined filters survive saving and loading", () => {
  const filters = [f("grubby", "20"), f("tooold", "60", "120")];
  const saved = toSavedFields(filters, "all", ["available"]);
  assert.deepEqual(fromSavedCultivation(saved), { filters, match: "all", statuses: ["available"] });
  assert.equal("weedingMatch" in saved, false);
  // Older app versions read the first filter.
  assert.equal(saved.filterType, "grubby");
  assert.equal(saved.threshold, "20");
  assert.deepEqual(fromSavedCultivation(toSavedFields([], "all", [])), { filters: [], match: "all" });
});

test("matching any survives saving, with combinations only it allows", () => {
  const filters = [f("grubby", "20"), f("doa", "12")];
  const saved = toSavedFields(filters, "any", []);
  assert.equal(saved.weedingMatch, "any");
  assert.deepEqual(fromSavedCultivation(saved), { filters, match: "any" });
});

test("invalid saved combinations are dropped", () => {
  assert.deepEqual(
    fromSavedCultivation({
      mode: "weeding",
      weedingFilters: [f("doa"), f("grubby", "3"), f("unknown"), f("doa", "9")],
    }).filters,
    [f("doa")],
  );
});

test("only filters that narrow the results are named, or the first when none do", () => {
  const { getNamedFilters } = require("./weedingFilters");
  const unset = { type: "grubby", min: "0", max: "" };
  const dead = { type: "dead", min: "6", max: "" };
  const doa = { type: "doa", min: "0", max: "" };
  assert.deepEqual(getNamedFilters([unset, dead]), [dead]);
  assert.deepEqual(getNamedFilters([doa, { ...dead, min: "0" }]), [doa]);
  assert.deepEqual(getNamedFilters([unset, { ...dead, min: "0" }]), [unset]);
  assert.deepEqual(getNamedFilters([]), []);
});
