/**
 * sharedPresets.ts
 *
 * Preset data that is used in multiple places:
 *  - Step2Background (BACKGROUND_PRESETS, IMAGE_BACKGROUND_PRESETS)
 *  - Step3Covers     (makeLayout, GRID_MIN, GRID_MAX)
 *  - Step4Styling    (FRAME_STYLE_PRESETS)
 *  - SocialTileContext (randomizeSettings)
 */

import { Image, Platform } from "react-native";
import { Layout, AspectRatio } from "../components/LayoutSelector";
import { FramePreset } from "../components/CoverGrid";

// ── Background presets ────────────────────────────────────────────────────────

export interface BackgroundPreset {
  id: string;
  label: string;
  colors: string[];
  direction: "horizontal" | "vertical" | "diagonal" | "radial";
  /** Static image asset via require() — renders as Image swatch instead of gradient. */
  image?: number | string | { uri: string };
}

export const BACKGROUND_PRESETS: BackgroundPreset[] = [
  {
    id: "midnight",
    label: "Midnight",
    colors: ["#2c3e50", "#3498db"],
    direction: "diagonal",
  },
  {
    id: "ember",
    label: "Ember",
    colors: ["#fc4a1a", "#f7b733"],
    direction: "horizontal",
  },
  {
    id: "canopy",
    label: "Canopy",
    colors: ["#093028", "#237a57"],
    direction: "vertical",
  },
  {
    id: "halo",
    label: "Halo",
    colors: ["#6dd5fa", "#2980b9", "#1a1a2e"],
    direction: "radial",
  },
  {
    id: "dusk",
    label: "Dusk",
    colors: ["#dd5e89", "#f7bb97"],
    direction: "vertical",
  },
  {
    id: "cosmos",
    label: "Cosmos",
    colors: ["#0f0c29", "#302b63", "#24243e"],
    direction: "diagonal",
  },
  {
    id: "greens",
    label: "Greens",
    colors: ["#77BC1F", "#00A774"],
    direction: "diagonal",
  },
  // "Jellybeans" image preset is excluded from random selection because it
  // uses a require() asset — the URI must be resolved on the native thread and
  // cannot be trivially stored as a plain color string in state.
];

// ── Image background presets ──────────────────────────────────────────────────
// These use static bundled assets (shelf photos). They are portable across
// devices because the asset is part of the app bundle, so they CAN be saved
// and restored via template by preset ID (unlike user-picked camera images).
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const IMAGE_BACKGROUND_PRESETS: BackgroundPreset[] = [
  {
    id: "shelf",
    label: "Shelf",
    colors: [],
    direction: "diagonal",
    image: require("../../../assets/emptyshelf2.png"),
  },
   {
    id: "waves",
    label: "Waves",
    colors: [],
    direction: "diagonal",
    image: require("../../../assets/waves.jpg"),
  },
  {
    id: "leaves",
    label: "Leaves",
    colors: [],
    direction: "diagonal",
    image: require("../../../assets/leaves.jpg"),
  },
  {
    id: "diamonds",
    label: "Diamonds",
    colors: [],
    direction: "diagonal",
    image: require("../../../assets/diamonds.jpg"),
  },
  {
    id: "clouds",
    label: "Clouds",
    colors: [],
    direction: "diagonal",
    image: require("../../../assets/clouds.jpg"),
  },
  {
    id: "colours",
    label: "Colours",
    colors: [],
    direction: "diagonal",
    image: require("../../../assets/colours.jpg"),
  },
];

/** All background presets (gradient + image). Used by randomizeSettings. */
export const ALL_BACKGROUND_PRESETS: BackgroundPreset[] = [
  ...BACKGROUND_PRESETS,
  ...IMAGE_BACKGROUND_PRESETS,
];

/**
 * Resolves a BackgroundPreset's `image` field to a string URI.
 * On native, require() returns a number → Image.resolveAssetSource().
 * On web, Metro/webpack returns a string or { uri } object.
 * Returns null if the source cannot be resolved.
 */
export const resolvePresetImageUri = (
  source: BackgroundPreset["image"],
): string | null => {
  if (source == null) return null;
  if (typeof source === "string") return source;
  if (typeof source === "object" && "uri" in source) return source.uri;
  if (Platform.OS === "web") return null; // number handle is not usable on web
  try {
    return Image.resolveAssetSource(source as number).uri ?? null;
  } catch {
    return null;
  }
};

// ── Grid layout ───────────────────────────────────────────────────────────────

export const GRID_MIN = 1;
export const GRID_MAX = 8;

const clampGrid = (v: number) =>
  Math.min(GRID_MAX, Math.max(GRID_MIN, Math.round(v)));

/** Builds a Layout from independent column/row counts, clamped to the allowed range. */
export const makeLayout = (
  cols: number,
  rows: number,
  aspectRatio: AspectRatio,
): Layout => {
  const c = clampGrid(cols);
  const r = clampGrid(rows);
  return {
    id: `${c}x${r}`,
    name: `${c}×${r}`,
    cols: c,
    rows: r,
    maxCovers: c * r,
    aspectRatio,
  };
};

// ── Frame style presets ───────────────────────────────────────────────────────

export interface FrameStylePreset {
  label: string;
  style: FramePreset;
  bw: number;
  radius: number;
  /** Every preset owns a canonical colour — swatch never reflects user colour */
  color: string;
}

export const FRAME_STYLE_PRESETS: FrameStylePreset[] = [
  { label: "Bare", style: "none", bw: 0, radius: 0, color: "#000000" },
  { label: "Classic", style: "solid", bw: 2, radius: 4, color: "#000000" },
  { label: "Polaroid", style: "solid", bw: 8, radius: 2, color: "#ffffff" },
  { label: "Rounded", style: "none", bw: 0, radius: 20, color: "#000000" },
  { label: "Neon", style: "glow", bw: 4, radius: 8, color: "#00e5ff" },
];
