/**
 * Largest number of items a crop can hold, shared by every crop-creation path
 * (Cultivate, chart barcode crops, Analysis Targets metric crops, crop refresh).
 *
 * Raised from 5,000 (2,000 on Analysis Targets) once Harvest virtualized its
 * gallery, stopped re-rendering every row per edit, and autosave began writing
 * only changed books. The server accepts up to 20,000 books per crop-sync
 * request, and crop sync uploads are chunked (CROP_SYNC_CHUNK_SIZE).
 */
export const MAX_CROP_ITEMS = 10000;

/**
 * Rows the server's /results-lite endpoint returns before flagging results as
 * limited (Server/routes/results-lite.js). Kept equal to MAX_CROP_ITEMS so a
 * Cultivate preview can cover a full-size crop.
 */
export const RESULTS_LITE_MAX_ROWS = MAX_CROP_ITEMS;

/** Rows /results-by-target returns when no ?limit= is passed. */
export const RESULTS_BY_TARGET_DEFAULT_ROWS = 5000;
