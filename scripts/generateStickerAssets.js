#!/usr/bin/env node
/**
 * generateStickerAssets.js
 *
 * Scans assets/Stickers/ subdirectories, reads each .svg file, and writes
 * src/SocialTileScreen/constants/svgStickerAssets.ts automatically.
 *
 * Usage:  npm run generate-stickers
 *
 * Key convention:   {dirname}-{NNN}   e.g. "library-001", "reading-020"
 * Label convention: {Dirname} {N}     e.g. "Library 1",   "Reading 20"
 * Export convention: SVG_{DIRNAME_UPPER}_STICKER_LIST
 */

const fs   = require("fs");
const path = require("path");

const ROOT         = path.resolve(__dirname, "..");
const STICKERS_DIR = path.join(ROOT, "assets", "Stickers");
const OUTPUT_FILE  = path.join(
  ROOT,
  "src",
  "SocialTileScreen",
  "constants",
  "svgStickerAssets.ts",
);

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Inline CSS class-based styles into SVG element attributes.
 * Some SVGs use <style>.cls-1{fill:#fff;}</style> + class="cls-1" which
 * react-native-svg does not support. This converts them to inline fill="...".
 */
function inlineSvgStyles(svgContent) {
  const styleMatch = svgContent.match(/<style[^>]*>([\s\S]*?)<\/style>/i);
  if (!styleMatch) return svgContent;

  const styleBlock = styleMatch[1];

  // Parse all simple class rules: .name { prop: val; ... }
  const rules = {};
  const ruleRe = /\.([a-zA-Z0-9_-]+)\s*\{([^}]+)\}/g;
  let rm;
  while ((rm = ruleRe.exec(styleBlock)) !== null) {
    const cls   = rm[1];
    const decls = rm[2];
    rules[cls]  = {};
    const declRe = /([a-zA-Z-]+)\s*:\s*([^;]+);?/g;
    let dm;
    while ((dm = declRe.exec(decls)) !== null) {
      rules[cls][dm[1].trim()] = dm[2].trim();
    }
  }

  if (Object.keys(rules).length === 0) return svgContent;

  // Strip <style> block and any now-empty <defs>
  let result = svgContent.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "");
  result = result.replace(/<defs>\s*<\/defs>/gi, "");

  // Replace class="..." with equivalent inline attributes
  result = result.replace(/\bclass="([^"]+)"/g, (_match, classAttr) => {
    const merged = {};
    for (const name of classAttr.trim().split(/\s+/)) {
      if (rules[name]) Object.assign(merged, rules[name]);
    }
    return Object.entries(merged)
      .map(([k, v]) => `${k}="${v}"`)
      .join(" ");
  });

  return result;
}

/** "reading" → "SVG_READING_STICKER_LIST" */
function listExportName(dirName) {
  return `SVG_${dirName.toUpperCase()}_STICKER_LIST`;
}

/**
 * "library", "001-member card.svg" → "library-001"
 * "custom", "Warm Winter Reads.svg" → "custom-warm-winter-reads"
 */
function deriveKey(dirName, filename) {
  const match = filename.match(/^(\d+)/);
  if (match) {
    const num = match[1].padStart(3, "0");
    return `${dirName}-${num}`;
  }
  // Fallback for non-numbered files: slugify the filename stem.
  const stem = path.basename(filename, path.extname(filename));
  const slug = stem.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return slug ? `${dirName}-${slug}` : null;
}

/**
 * "library", "001-member card.svg" → "Library 1"
 * "custom", "Warm Winter Reads.svg" → "Warm Winter Reads"
 */
function deriveLabel(dirName, filename) {
  const numMatch = filename.match(/^(\d+)/);
  if (numMatch) {
    const n = parseInt(numMatch[1], 10);
    const cap = dirName.charAt(0).toUpperCase() + dirName.slice(1);
    return `${cap} ${n}`;
  }
  // Non-numbered: use the filename stem as the label.
  return path.basename(filename, path.extname(filename));
}

// ─── Scan ─────────────────────────────────────────────────────────────────────

const subdirs = fs
  .readdirSync(STICKERS_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

if (subdirs.length === 0) {
  console.error(`No subdirectories found in ${STICKERS_DIR}`);
  process.exit(1);
}

// assets[key] = svgXmlString
// lists[dirName] = [{ key, label }, ...]
const assets = {};
const lists  = {};

for (const dirName of subdirs) {
  const dirPath = path.join(STICKERS_DIR, dirName);
  const files   = fs
    .readdirSync(dirPath)
    .filter((f) => f.toLowerCase().endsWith(".svg"))
    .sort();

  lists[dirName] = [];

  for (const filename of files) {
    const key = deriveKey(dirName, filename);
    if (!key) {
      console.warn(`  Skipping "${filename}" in ${dirName} — could not derive a key`);
      continue;
    }

    const svgPath    = path.join(dirPath, filename);
    const svgContent = inlineSvgStyles(fs.readFileSync(svgPath, "utf8").trim());

    assets[key] = svgContent;
    lists[dirName].push({ key, label: deriveLabel(dirName, filename) });
  }
}

// ─── Generate TypeScript ──────────────────────────────────────────────────────

const lines = [];

lines.push("// AUTO-GENERATED — do not edit manually.");
lines.push("// Run: npm run generate-stickers");
lines.push("");
lines.push("export interface SvgStickerEntry {");
lines.push("  key: string;");
lines.push("  label: string;");
lines.push("}");
lines.push("");
lines.push("export const SVG_STICKER_ASSETS: Record<string, string> = {};");
lines.push("");

// Asset assignments, grouped by directory
for (const dirName of subdirs) {
  const entries = lists[dirName];
  if (entries.length === 0) continue;

  const cap = dirName.charAt(0).toUpperCase() + dirName.slice(1);
  lines.push(`/** ${cap} stickers from assets/Stickers/${dirName}/. */`);

  for (const { key } of entries) {
    const raw     = assets[key];
    // Escape backticks and template-literal interpolations that might appear in SVG
    const escaped = raw.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${");
    lines.push(`SVG_STICKER_ASSETS[${JSON.stringify(key)}] = \`${escaped}\`;`);
  }

  lines.push("");
}

// List exports, one per directory
for (const dirName of subdirs) {
  const entries    = lists[dirName];
  if (entries.length === 0) continue;

  const exportName = listExportName(dirName);
  const cap        = dirName.charAt(0).toUpperCase() + dirName.slice(1);

  lines.push(`/** ${cap}-themed stickers from assets/Stickers/${dirName}/. */`);
  lines.push(`export const ${exportName}: SvgStickerEntry[] = [`);
  for (const { key, label } of entries) {
    lines.push(`  { key: ${JSON.stringify(key)}, label: ${JSON.stringify(label)} },`);
  }
  lines.push("];");
  lines.push("");
}

// ─── Write ────────────────────────────────────────────────────────────────────

fs.writeFileSync(OUTPUT_FILE, lines.join("\n"), "utf8");

console.log(`✓ Wrote ${OUTPUT_FILE}`);
for (const [dir, entries] of Object.entries(lists)) {
  console.log(`  ${dir}: ${entries.length} sticker${entries.length !== 1 ? "s" : ""} → ${listExportName(dir)}`);
}
