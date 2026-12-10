/**
 * Built-in icon assets for the Social Tile icon overlay.
 *
 * Single source of truth for all built-in icon asset requires, labels and
 * aspect ratios. Consumed by both the picker UI (Step5Text) and the renderer
 * (IconLayer) so the two never diverge.
 */

// eslint-disable-next-line @typescript-eslint/no-require-imports
const APP_LOGO_ASSET = require("../../../assets/Icons/app-logo.png") as number;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const WARM_WINTER_READS_ASSET = require("../../../assets/Icons/warm-winter-reads.png") as number;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const HUME_LOGO_ASSET = require("../../../assets/Icons/hume-logo.png") as number;
const YARRA_LOGO_ASSET = require("../../../assets/Icons/yarra-logo.png") as number;

export interface BuiltinIconEntry {
  key: "icon1" | "icon2" | "icon3" | "icon4";
  label: string;
  /** Natural aspect ratio (width / height) of the source image. */
  aspectRatio: number;
  asset: number;
}

/**
 * Ordered list of all built-in icons shown in the picker.
 * Order determines the chip order in the UI.
 */
export const BUILTIN_ICONS: BuiltinIconEntry[] = [
  {
    key: "icon1",
    label: "App Logo",
    aspectRatio: 1232 / 987, // ≈ 1.25
    asset: APP_LOGO_ASSET,
  },
  {
    key: "icon2",
    label: "Warm Winter Reads",
    aspectRatio: 1, // 3001 × 3000 ≈ 1:1
    asset: WARM_WINTER_READS_ASSET,
  },
  {
    key: "icon3",
    label: "Hume Libraries",
    aspectRatio: 2048 / 701, // ≈ 2.92
    asset: HUME_LOGO_ASSET,
  },
  {
    key: "icon4",
    label: "Yarra Libraries",
    aspectRatio: 2048 / 701, // ≈ 2.92
    asset: YARRA_LOGO_ASSET,
  },
];

/**
 * O(1) asset lookup by defaultIconKey.
 * Falls back to icon1 for any unrecognised key (e.g. legacy data).
 */
export const BUILTIN_ICON_ASSET_MAP: Record<string, number> = Object.fromEntries(
  BUILTIN_ICONS.map((icon) => [icon.key, icon.asset]),
);
