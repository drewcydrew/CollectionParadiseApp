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
const {
  DEFAULT_BADGE_SETTINGS,
  normaliseBadgeSettings,
} = require("./badgeSettings.ts");

test("normaliseBadgeSettings defaults every badge config for missing or invalid input", () => {
  assert.deepEqual(normaliseBadgeSettings(undefined), DEFAULT_BADGE_SETTINGS);
  assert.deepEqual(normaliseBadgeSettings("nope"), DEFAULT_BADGE_SETTINGS);
  assert.deepEqual(normaliseBadgeSettings(null), DEFAULT_BADGE_SETTINGS);
});

test("normaliseBadgeSettings migrates legacy boolean values and ignores unknown keys", () => {
  assert.deepEqual(
    normaliseBadgeSettings({ status: false, onlyCopy: "no", extra: false }),
    {
      ...DEFAULT_BADGE_SETTINGS,
      status: { ...DEFAULT_BADGE_SETTINGS.status, enabled: false },
    },
  );
});

test("normaliseBadgeSettings keeps checkouts disabled by default and honours a saved config", () => {
  assert.equal(DEFAULT_BADGE_SETTINGS.checkouts.enabled, false);
  assert.deepEqual(
    normaliseBadgeSettings({ status: true }).checkouts,
    DEFAULT_BADGE_SETTINGS.checkouts,
  );
  assert.deepEqual(
    normaliseBadgeSettings({
      checkouts: { enabled: true, size: "lg", style: "outline" },
    }).checkouts,
    { enabled: true, size: "lg", style: "outline" },
  );
});

test("normaliseBadgeSettings validates partial config objects and falls back invalid size/style", () => {
  assert.deepEqual(
    normaliseBadgeSettings({
      status: { enabled: false, size: "lg", style: "solid" },
      onlyCopy: { size: "huge", style: "tinted" },
      healthReasons: { enabled: true, style: "unknown" },
    }),
    {
      ...DEFAULT_BADGE_SETTINGS,
      status: { enabled: false, size: "lg", style: "solid" },
      onlyCopy: { ...DEFAULT_BADGE_SETTINGS.onlyCopy, style: "tinted" },
      healthReasons: { ...DEFAULT_BADGE_SETTINGS.healthReasons, enabled: true },
    },
  );
});
