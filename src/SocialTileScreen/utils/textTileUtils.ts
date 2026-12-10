import { TextLabel } from "../hooks/useDrawingState";
import {
  Layout,
  LayoutMode,
  ScatteredOptions,
} from "../components/LayoutSelector";
import { DrawingPath } from "./canvasObjectTypes";

// ── TextTileSlot ─────────────────────────────────────────────────────────────
//
// Stores a title or subtitle as a position-based config (no pixel coords).
// Pixel coords are derived at render time from the actual canvas dimensions,
// so the same slot looks correct in both the mini preview and the export view.

export interface TextTileSlot {
  enabled: boolean;
  text: string;
  /** Base font size for a 1000 px-wide canvas — scales with canvas width. */
  fontSize: number;
  fontWeight: "normal" | "bold" | "italic";
  color: string;
  backgroundColor: string | null;
  backgroundOpacity: number;
  padding: number;
  borderRadius: number;
  position: "top" | "center" | "bottom";
  /**
   * Normalized horizontal position (0 = left, 1 = right, 0.5 = centre).
   * When set, overrides the default horizontal-centre alignment.
   * Cleared when the user taps a position preset chip.
   */
  customX?: number;
  /**
   * Normalized vertical position (0 = top, 1 = bottom).
   * When set, overrides the Y_ANCHOR preset placement.
   * Cleared when the user taps a position preset chip.
   */
  customY?: number;
  /** Optional clockwise rotation in degrees. */
  rotation?: number;
}

export const DEFAULT_TITLE_SLOT: TextTileSlot = {
  enabled: false,
  text: "",
  fontSize: 64,
  fontWeight: "bold",
  color: "#ffffff",
  backgroundColor: "#000000",
  backgroundOpacity: 0.6,
  padding: 8,
  borderRadius: 16,
  position: "top",
};

// ── IconSlot ─────────────────────────────────────────────────────────────────
//
// Stores a single image overlay (icon) with normalized position and pixel size.

export interface IconSlot {
  enabled: boolean;
  /** URI of the image to display. null = use the default asset. */
  imageUri: string | null;
  /** Selects which built-in icon asset to use when imageUri is null. */
  defaultIconKey?: "icon1" | "icon2" | "icon3" | "icon4";
  /** Display width in canvas pixels. */
  size: number;
  /** Natural aspect ratio of the image (width / height). 1 = square. */
  aspectRatio: number;
  /** Background fill colour behind the image. null = transparent. */
  backgroundColor: string | null;
  /** Opacity of the background fill (0–1). */
  backgroundOpacity: number;
  /** Normalized horizontal centre (0 = left edge, 1 = right edge). */
  customX: number;
  /** Normalized vertical centre (0 = top edge, 1 = bottom edge). */
  customY: number;
  /** Optional clockwise rotation in degrees. */
  rotation?: number;
}

/**
 * Natural aspect ratio (width / height) of the default built-in icon asset
 * (app-logo.png, 1232 × 987 px).
 */
export const DEFAULT_ICON_ASPECT_RATIO = 1232 / 987; // ≈ 1.25

export const DEFAULT_ICON_SLOT: IconSlot = {
  enabled: false,
  imageUri: null,
  defaultIconKey: "icon1",
  size: 150,
  aspectRatio: DEFAULT_ICON_ASPECT_RATIO,
  backgroundColor: "#ffffff",
  backgroundOpacity: 0.6,
  customX: 0.85,
  customY: 0.85,
};

export const DEFAULT_SUBTITLE_SLOT: TextTileSlot = {
  enabled: false,
  text: "",
  fontSize: 36,
  fontWeight: "normal",
  color: "#ffffff",
  backgroundColor: "#000000",
  backgroundOpacity: 0.6,
  padding: 6,
  borderRadius: 16,
  position: "bottom",
};

// Vertical anchor percentages per position name
const Y_ANCHOR: Record<TextTileSlot["position"], number> = {
  top: 0.09,
  center: 0.50,
  bottom: 0.91,
};

/**
 * Convert title + subtitle slots into properly-positioned TextLabel objects
 * for the given canvas pixel dimensions.
 */
export function slotsToTextLabels(
  title: TextTileSlot,
  subtitle: TextTileSlot,
  canvasWidth: number,
  canvasHeight: number,
): TextLabel[] {
  const scale = canvasWidth / 1000;
  const labels: TextLabel[] = [];

  const push = (slot: TextTileSlot, id: string, extraY = 0) => {
    if (!slot.enabled || !slot.text.trim()) return;
    // Use custom normalized coords when set; fall back to preset anchors.
    const x =
      slot.customX !== undefined
        ? slot.customX * canvasWidth
        : canvasWidth / 2;
    const y =
      slot.customY !== undefined
        ? slot.customY * canvasHeight
        : Y_ANCHOR[slot.position] * canvasHeight + extraY;
    labels.push({
      id,
      text: slot.text,
      x,
      y,
      fontSize: Math.round(slot.fontSize * scale),
      fontWeight: slot.fontWeight,
      color: slot.color,
      backgroundColor: slot.backgroundColor,
      backgroundOpacity: slot.backgroundOpacity,
      padding: Math.round(slot.padding * scale),
      borderRadius: Math.round(slot.borderRadius * scale),
      rotation: slot.rotation ?? 0,
    });
  };

  // If both slots share the same position AND neither has a custom position,
  // offset the subtitle so they don't overlap.
  const titleHasCustom = title.customX !== undefined || title.customY !== undefined;
  const subtitleHasCustom = subtitle.customX !== undefined || subtitle.customY !== undefined;
  const samePos =
    !titleHasCustom &&
    !subtitleHasCustom &&
    title.enabled &&
    subtitle.enabled &&
    title.text.trim() &&
    subtitle.text.trim() &&
    title.position === subtitle.position;

  const subtitleOffset = samePos ? Math.round(title.fontSize * scale * 1.4) : 0;

  push(title, "title_slot");
  push(subtitle, "subtitle_slot", subtitleOffset);

  return labels;
}

// ── Template types ────────────────────────────────────────────────────────────

/** All step 1–5 settings that can be saved as a reusable template. */
export interface SocialTileTemplateSettings {
  // Step 1
  selectedPresetId: string;
  // Step 2 — backgroundImage is never persisted (device URIs are not portable).
  //           For static image presets (shelf etc.), backgroundPresetId is saved
  //           instead and the URI is re-resolved at apply time.
  //           backgroundType is "gradient" for custom gradients; "image" for
  //           static preset images (backgroundPresetId will be non-null).
  backgroundColors: string[];
  backgroundType: "gradient" | "image";
  gradientDirection: "horizontal" | "vertical" | "diagonal" | "radial";
  /** ID of the active BackgroundPreset (gradient or image). Null for custom gradients. */
  backgroundPresetId?: string | null;
  /** How a background image is scaled to fill the canvas. Defaults to "cover". */
  backgroundImageFit?: "cover" | "contain" | "stretch";
  // Step 3
  layoutMode: LayoutMode;
  selectedLayout: Layout;
  // Step 3 — grid spacing (0 = default implicit spacing from coverSize alone)
  hGap: number;
  vGap: number;
  // Step 3 — grid centrepoint offset (-1..+1, 0 = centred)
  gridOffsetX: number;
  gridOffsetY: number;
  // Step 4
  coverSize: number;
  borderWidth: number;
  borderColor: string;
  borderStyle: "solid" | "dashed" | "dotted";
  scatteredOptions: ScatteredOptions;
  /** Number of covers to show in scattered mode (independent of grid layout count). */
  scatteredCoverCount?: number;
  /** Seed value for scattered position RNG — persisted so layout is stable across sessions. */
  shuffleKey?: number;
  /** "none" | "solid" | "glow" — inline to avoid circular import with SocialTileContext */
  framePreset: "none" | "solid" | "glow";
  coverBorderRadius: number;
  /** Global rotation degrees applied to all grid-mode covers (0 = upright). */
  coverRotation?: number;
  /** Ordered cover URLs selected at save time — restored on load for exact reproduction. */
  selectedCovers?: string[];
  // Step 5 — iconSlot.imageUri is always null (device URIs are not portable)
  titleSlot: TextTileSlot;
  subtitleSlot: TextTileSlot;
  iconSlot: IconSlot;
  // Step 4: Ordered canvas objects (drawings, stickers, text, and images).
  // settingsVersion 2+: geometry is normalised to 0-1 range; snapshotCanvasDims is null.
  // settingsVersion 3 adds portable text and keyed image object variants.
  // settingsVersion 1 / undefined (legacy): absolute pixel coords;
  //   snapshotCanvasDims records the canvas size at save time for scaling on load.
  drawingPaths: DrawingPath[];
  snapshotCanvasDims: { width: number; height: number } | null;
  /** 1 (or undefined) = legacy pixels; 2 = normalised drawings; 3 = expanded canvas objects. */
  settingsVersion?: number;
}

export interface SocialTileTemplate {
  id: string;
  name: string;
  createdAt: string;
  /** ISO datetime of the last local mutation — drives last-write-wins conflict resolution. */
  editedAt?: string;
  /** Soft-delete flag; true means this is a tombstone that should be propagated to the server. */
  deleted?: boolean;
  settings: SocialTileTemplateSettings;
}
