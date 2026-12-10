/**
 * exportTokens.ts
 *
 * Shared design tokens and CSS helpers for all HTML export formats
 * (HTML list, Gallery, Carousel).  A single source of truth ensures
 * that preview (WebView) and downloaded/copied code are always visually
 * identical across formats.
 */

import { Platform } from "react-native";

// ─── Background Colour Presets (shared across all rich export formats) ─────────
export const BACKGROUND_PRESETS: { label: string; value: string }[] = [
  { label: "White", value: "#ffffff" },
  { label: "Teal",  value: "#009B8F" },
  { label: "Gold",  value: "#F4A100" },
  { label: "Black", value: "#000000" },
  { label: "Blue",  value: "#0071bb" },
];

// ─── Text / Accent Colour Presets (HTML export) ───────────────────────────────
export const TEXT_COLOR_PRESETS: { label: string; value: string }[] = [
  { label: "Blue",  value: "#0071bb" },
  { label: "Dark",  value: "#2C2C2C" },
  { label: "Teal",  value: "#009B8F" },
  { label: "White", value: "#ffffff" },
  { label: "Gold",  value: "#F4A100" },
];

// ─── Brand Colours ────────────────────────────────────────────────────────────
export const BRAND_BLUE = "#0071bb";
export const BRAND_GREEN = "#8cc63e";
export const BRAND_GREEN_DARK = "#6fa32e";
export const BRAND_TEXT_DARK = "#1a1a1a";
export const BRAND_TEXT_MEDIUM = "#333333";
export const BRAND_TEXT_MUTED = "#666666";
export const BRAND_BG_WHITE = "#ffffff";
export const BRAND_BG_LIGHT = "#f4f6f8";
export const BRAND_BG_BOOK_PLACEHOLDER = "#e8f4f8";
export const BRAND_PLACEHOLDER_TEXT = "#999999";
export const BRAND_BORDER = "#dee2e6";

// ─── Typography Scale ─────────────────────────────────────────────────────────
export const FONT_SIZE_CROP_TITLE = 42; // px — crop name heading
export const FONT_SIZE_SECTION_HEADING = 24; // px
export const FONT_SIZE_BOOK_TITLE = 20; // px
export const FONT_SIZE_META = 16; // px
export const FONT_SIZE_DETAIL = 14; // px
export const FONT_SIZE_SMALL = 12; // px
export const FONT_SIZE_CAROUSEL_ITEM_TITLE = 11; // px — title under carousel card

// ─── Z-Index Scale ────────────────────────────────────────────────────────────
export const Z_CONTENT = 1;
export const Z_HOVER = 10;
export const Z_TOOLTIP = 100;

// ─── Layout Constants ─────────────────────────────────────────────────────────
export const TOOLTIP_WIDTH = 220; // px
export const TOOLTIP_BORDER_RADIUS = 8; // px
export const BORROW_BUTTON_BORDER_RADIUS = 25; // px
export const COVER_BORDER_RADIUS = 6; // px

// ─── Animation Constants ──────────────────────────────────────────────────────
export const HOVER_TRANSITION = "all 0.25s ease";
export const HOVER_TRANSFORM = "translateY(-5px) scale(1.05)";
export const HOVER_SHADOW = "0 8px 25px rgba(0, 0, 0, 0.22)";

// ─── Shared CSS Helpers ───────────────────────────────────────────────────────

/**
 * Returns a `<link>` tag that loads the Roboto family from Google Fonts.
 * Included once in every exported document's `<head>`.
 */
export const GOOGLE_FONTS_LINK = `<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Roboto:ital,wght@0,400;0,500;0,700;1,400&display=swap" rel="stylesheet">`;

/**
 * CSS reset + base styles shared by every export format.
 * Injected inside a `<style>` tag in each formatter.
 */
export const getSharedBaseCSS = (): string => `
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  body {
    font-family: 'Roboto', sans-serif;
    font-size: ${FONT_SIZE_META}px;
    color: ${BRAND_TEXT_MUTED};
    background-color: ${BRAND_BG_WHITE};
    line-height: 1.5;
    -webkit-font-smoothing: antialiased;
  }

  a { color: inherit; text-decoration: none; }
  img { display: block; max-width: 100%; }

  /* ── Hume header / footer ── */
  .hume-header {
    background-color: ${BRAND_BLUE};
    padding: 14px 24px;
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 4px;
  }
  .hume-wordmark-hume {
    color: #ffffff;
    font-size: 20px;
    font-weight: 800;
    letter-spacing: 0.5px;
  }
  .hume-wordmark-libraries {
    color: ${BRAND_GREEN};
    font-size: 20px;
    font-weight: 800;
    letter-spacing: 0.5px;
  }
  .hume-wordmark-url {
    color: rgba(255,255,255,0.70);
    font-size: 12px;
    font-weight: 400;
    margin-left: 10px;
  }
  .hume-footer {
    background-color: ${BRAND_BLUE};
    color: rgba(255,255,255,0.80);
    text-align: center;
    padding: 14px 24px;
    font-size: ${FONT_SIZE_SMALL}px;
    margin-top: 40px;
  }

  /* ── Crop title / meta ── */
  .crop-title {
    font-size: ${FONT_SIZE_CROP_TITLE}px;
    font-weight: 700;
    color: ${BRAND_BLUE};
    letter-spacing: -0.5px;
    line-height: 1.1;
    margin-bottom: 12px;
  }
  .crop-meta {
    font-size: ${FONT_SIZE_META}px;
    color: ${BRAND_TEXT_MUTED};
    margin-bottom: 6px;
  }

  /* ── Section heading ── */
  .section-heading {
    font-size: ${FONT_SIZE_SECTION_HEADING}px;
    font-weight: 700;
    color: ${BRAND_BLUE};
    margin-bottom: 20px;
  }

  /* ── Borrow button ── */
  .borrow-button {
    display: inline-block;
    background-color: ${BRAND_GREEN};
    color: #ffffff;
    font-size: ${FONT_SIZE_DETAIL}px;
    font-weight: 600;
    letter-spacing: 0.5px;
    text-transform: uppercase;
    padding: 12px 24px;
    border-radius: ${BORROW_BUTTON_BORDER_RADIUS}px;
    margin-top: 14px;
    margin-bottom: 14px;
    border: 1px solid ${BRAND_GREEN_DARK};
    cursor: pointer;
    transition: ${HOVER_TRANSITION};
    box-shadow: 0 2px 6px rgba(140,198,62,0.35);
  }
  .borrow-button:hover {
    background-color: ${BRAND_GREEN_DARK};
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(140,198,62,0.45);
  }

  /* ── Tooltip ── */
  .export-tooltip {
    position: absolute;
    bottom: calc(100% + 12px);
    left: 50%;
    transform: translateX(-50%);
    width: ${TOOLTIP_WIDTH}px;
    background-color: ${BRAND_BLUE};
    color: #ffffff;
    font-size: ${FONT_SIZE_SMALL}px;
    font-weight: 600;
    text-align: center;
    line-height: 1.4;
    padding: 10px 14px;
    border-radius: ${TOOLTIP_BORDER_RADIUS}px;
    border: 2px solid ${BRAND_GREEN};
    z-index: ${Z_TOOLTIP};
    opacity: 0;
    visibility: hidden;
    transition: ${HOVER_TRANSITION};
    pointer-events: none;
    box-shadow: 0 6px 18px rgba(0,0,0,0.25);
  }
  .export-tooltip::after {
    content: '';
    position: absolute;
    top: 100%;
    left: 50%;
    transform: translateX(-50%);
    border: 7px solid transparent;
    border-top-color: ${BRAND_GREEN};
  }

  /* ── Book cover / placeholder ── */
  .book-cover {
    border-radius: ${COVER_BORDER_RADIUS}px;
    object-fit: cover;
    box-shadow: 0 2px 8px rgba(0,0,0,0.10);
  }
  .book-cover-placeholder {
    background-color: ${BRAND_BG_BOOK_PLACEHOLDER};
    border-radius: ${COVER_BORDER_RADIUS}px;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 2px 8px rgba(0,0,0,0.10);
  }
  .book-cover-placeholder span {
    color: ${BRAND_PLACEHOLDER_TEXT};
    font-size: ${FONT_SIZE_SMALL}px;
    text-align: center;
    padding: 4px;
  }

  @media print {
    .borrow-button { display: none; }
    .hume-footer { margin-top: 20px; }
  }
`;

/**
 * CSS for the hoverable card style used by Gallery and Carousel formats.
 * Requires the parent element to have `position: relative`.
 */
export const getCardHoverCSS = (): string => `
  .export-card {
    position: relative;
    cursor: pointer;
    transition: ${HOVER_TRANSITION};
    border-radius: ${COVER_BORDER_RADIUS}px;
  }
  .export-card:hover {
    transform: ${HOVER_TRANSFORM};
    box-shadow: ${HOVER_SHADOW};
    z-index: ${Z_HOVER};
  }
  .export-card:hover .export-tooltip {
    opacity: 1;
    visibility: visible;
  }
`;

/**
 * Returns the standard Hume Libraries header HTML string.
 */
export const getHumeHeaderHTML = (): string =>
  `<header class="hume-header">
    <span class="hume-wordmark-hume">Hume</span>
    <span class="hume-wordmark-libraries">Libraries</span>
    <span class="hume-wordmark-url">humelibraries.vic.gov.au</span>
  </header>`;

/**
 * Returns the standard Hume Libraries footer HTML string.
 */
export const getHumeFooterHTML = (): string =>
  `<footer class="hume-footer">© Hume City Council. All rights reserved.</footer>`;

/**
 * Wraps an HTML snippet (which already contains its own <style> and <script>
 * blocks) into a minimal full-document shell for display in a WebView or iframe.
 * The snippet itself is passed through unchanged so that the preview renders
 * exactly what the user will embed or download.
 */
export const wrapSnippetForPreview = (snippet: string): string =>
  `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="${Platform.OS === 'web' ? 'width=device-width, initial-scale=1.0, maximum-scale=1.0' : 'width=1024, initial-scale=1.0'}">
  <style>
    html, body { margin: 0; padding: 0; background: #ffffff; }
  </style>
</head>
<body>
  ${snippet}
</body>
</html>`;
