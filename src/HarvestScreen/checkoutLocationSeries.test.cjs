const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  module._compile(compiled, filename);
};
const { buildCheckoutLocationSeries } = require("./checkoutLocationSeries.ts");

test("splits charges and renewals per location and month", () => {
  const result = buildCheckoutLocationSeries([
    { month: "2023-05", count: 2, charges: 1, renewals: 1, location: "Jasmine Library" },
    { month: "2023-07", count: 1, charges: 0, renewals: 1, location: "Jasmine Library" },
  ]);

  assert.equal(result.totalCharges, 1);
  assert.equal(result.totalRenewals, 2);
  assert.deepEqual(result.sortedMonths, ["2023-05", "2023-07"]);
  assert.deepEqual(result.locationSeries[0].monthMap.get("2023-05"), {
    charges: 1,
    renewals: 1,
  });
  assert.equal(result.maxMonthlyTotal, 2);
});

test("treats entries without charges/renewals as checkouts", () => {
  const result = buildCheckoutLocationSeries([
    { month: "2021-01", count: 3, location: "Main" },
  ]);

  assert.equal(result.totalCharges, 3);
  assert.equal(result.totalRenewals, 0);
  assert.deepEqual(result.locationSeries[0].monthMap.get("2021-01"), {
    charges: 3,
    renewals: 0,
  });
});

test("groups by location and sorts by total activity descending", () => {
  const result = buildCheckoutLocationSeries([
    { month: "2023-01", count: 1, charges: 1, renewals: 0, location: "Small" },
    { month: "2023-01", count: 4, charges: 2, renewals: 2, location: "Big" },
    { month: "2023-02", count: 1, charges: 0, renewals: 1, location: "Big" },
  ]);

  assert.deepEqual(
    result.locationSeries.map((s) => s.location),
    ["Big", "Small"],
  );
  assert.equal(result.locationSeries[0].totalRenewals, 3);
  assert.equal(result.maxMonthlyTotal, 4);
});

test("includeRenewals false drops renewals and drives totals from checkouts", () => {
  const result = buildCheckoutLocationSeries(
    [{ month: "2023-05", count: 2, charges: 1, renewals: 1, location: "Main" }],
    { includeRenewals: false },
  );

  assert.equal(result.totalRenewals, 0);
  assert.equal(result.totalCharges, 1);
  assert.equal(result.maxMonthlyTotal, 1);
  assert.deepEqual(result.locationSeries[0].monthMap.get("2023-05"), {
    charges: 1,
    renewals: 0,
  });
});
