/** Card chrome around the body: 2px border + 10px padding on each side. */
export const LIBRARY_CARD_CHROME = 24;
/** The same for native cards: 2px border + 12px padding. */
export const NATIVE_CARD_CHROME = 28;
/** Height the native library donut, stats and legend are arranged for; larger text can still grow the card. */
export const NATIVE_LIBRARY_BODY_HEIGHT = 132;
const NATIVE_MIN_SCALE = 0.85;
const HEADER_ESTIMATE = 44;
const FOOTER_ESTIMATE = 47;

const MIN_DONUT = 48;
const MAX_DONUT = 300;
const MAX_TEXT_WIDTH = 360;
const BASE_TEXT_WIDTH = 150;
const BASE_STATS_HEIGHT = 64;
const LEGEND_ITEM_WIDTH = 66;
const LEGEND_LINE_HEIGHT = 15;
const LEGEND_GAP = 6;
const STACK_GAP = 8;
export const MIN_SCALE = 0.7;
const MAX_SCALE = 1.6;
const SIDE_BIAS = 1.1;
const TARGET_ASPECT = 1.3;
const MIN_CELL_WIDTH = 200;
const MIN_CELL_HEIGHT = 200;
const MAX_ROWS = 12;

export type LibraryBodyLayout = {
  orientation: "side" | "stacked";
  donutSize: number;
  /** Width available to the stats column (side) or the full body (stacked). */
  textWidth: number;
  /** Multiplier applied to the stat and legend font sizes. */
  scale: number;
  showLegend: boolean;
  gap: number;
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const legendLines = (legendCount: number, scale: number, width: number) =>
  Math.max(1, Math.ceil(legendCount * LEGEND_ITEM_WIDTH * scale / Math.max(1, width)));

const textHeight = (scale: number, width: number, legendCount: number, withLegend: boolean) =>
  BASE_STATS_HEIGHT * scale + (withLegend && legendCount > 0
    ? LEGEND_GAP + legendLines(legendCount, scale, width) * LEGEND_LINE_HEIGHT * scale
    : 0);

const fitScale = (
  maxScale: number,
  width: number,
  availableHeight: number,
  legendCount: number,
  withLegend: boolean,
): number | null => {
  for (let scale = maxScale; scale >= MIN_SCALE - 0.0001; scale -= 0.05) {
    if (textHeight(scale, width, legendCount, withLegend) <= availableHeight) return scale;
  }
  return null;
};

const sideLayout = (width: number, height: number, legendCount: number): LibraryBodyLayout | null => {
  const gap = width < 300 ? 10 : 16;
  let donutSize = Math.min(height, MAX_DONUT, (width - gap) * 0.6);
  let textWidth = Math.min(width - gap - donutSize, MAX_TEXT_WIDTH);
  const minTextWidth = BASE_TEXT_WIDTH * MIN_SCALE;
  if (textWidth < minTextWidth) {
    textWidth = minTextWidth;
    donutSize = Math.min(donutSize, width - gap - minTextWidth);
  }
  if (donutSize < MIN_DONUT) return null;
  const maxScale = clamp(textWidth / BASE_TEXT_WIDTH, MIN_SCALE, MAX_SCALE);
  const withLegend = fitScale(maxScale, textWidth, height, legendCount, true);
  if (withLegend !== null) {
    return { orientation: "side", donutSize, textWidth, scale: withLegend, showLegend: legendCount > 0, gap };
  }
  const without = fitScale(maxScale, textWidth, height, legendCount, false);
  return {
    orientation: "side", donutSize, textWidth, scale: without ?? MIN_SCALE, showLegend: false, gap,
  };
};

const stackedLayout = (width: number, height: number, legendCount: number): LibraryBodyLayout | null => {
  const maxScale = clamp(width / 170, MIN_SCALE, 1.3);
  for (const withLegend of legendCount > 0 ? [true, false] : [false]) {
    for (let scale = maxScale; scale >= MIN_SCALE - 0.0001; scale -= 0.05) {
      const donutSize = Math.min(
        width,
        MAX_DONUT,
        height - textHeight(scale, width, legendCount, withLegend) - STACK_GAP,
      );
      if (donutSize >= MIN_DONUT) {
        return { orientation: "stacked", donutSize, textWidth: width, scale, showLegend: withLegend, gap: STACK_GAP };
      }
    }
  }
  return null;
};

/** Chooses the arrangement of donut, stats and legend for a card body of the given size. */
export const getLibraryBodyLayout = (
  width: number,
  height: number,
  legendCount = 4,
): LibraryBodyLayout => {
  const safeWidth = Math.max(1, width);
  const safeHeight = Math.max(1, height);
  const side = sideLayout(safeWidth, safeHeight, legendCount);
  const stacked = stackedLayout(safeWidth, safeHeight, legendCount);
  if (side && stacked) return side.donutSize * SIDE_BIAS >= stacked.donutSize ? side : stacked;
  if (side ?? stacked) return (side ?? stacked) as LibraryBodyLayout;
  const donutSize = clamp(Math.min(safeWidth, safeHeight), 32, MIN_DONUT);
  return {
    orientation: "side",
    donutSize,
    textWidth: Math.max(1, safeWidth - donutSize - 10),
    scale: MIN_SCALE,
    showLegend: false,
    gap: 10,
  };
};

/** Native body layout: depends on the card width only, because the card height follows the content. */
export const getNativeLibraryBodyLayout = (cellWidth: number, legendCount: number): LibraryBodyLayout => {
  const layout = getLibraryBodyLayout(cellWidth - NATIVE_CARD_CHROME, NATIVE_LIBRARY_BODY_HEIGHT, legendCount);
  return { ...layout, scale: Math.max(NATIVE_MIN_SCALE, layout.scale), showLegend: legendCount > 0 };
};

/** Estimated body area of a card cell, used until the real body has been measured. */
export const getLibraryBodySize = (cellWidth: number, cellHeight: number) => ({
  width: Math.max(1, cellWidth - LIBRARY_CARD_CHROME),
  height: Math.max(1, cellHeight - LIBRARY_CARD_CHROME - HEADER_ESTIMATE - FOOTER_ESTIMATE),
});

export type LibraryGridPlan = {
  /** Number of cards in each row; later rows may hold fewer. */
  rows: number[];
  cellHeight: number;
  gridHeight: number;
  /** Width of each card in the matching row. */
  cellWidths: number[];
};

type PlanInput = {
  count: number;
  frameWidth: number;
  frameHeight: number;
  gap: number;
  maxCellHeight?: number;
};

const distribute = (count: number, rowCount: number): number[] => {
  const base = Math.floor(count / rowCount);
  const extra = count % rowCount;
  return Array.from({ length: rowCount }, (_, index) => base + (index < extra ? 1 : 0));
};

const evaluate = (rows: number[], cellHeight: number, frameWidth: number, gap: number) => {
  let worst = Number.POSITIVE_INFINITY;
  let area = 0;
  let validity = 1;
  const cellWidths = rows.map((cards) => {
    const cellWidth = (frameWidth - (cards - 1) * gap) / cards;
    const body = getLibraryBodySize(cellWidth, cellHeight);
    const { donutSize } = getLibraryBodyLayout(body.width, body.height);
    const aspectPenalty = Math.min(2, Math.abs(Math.log(cellWidth / cellHeight / TARGET_ASPECT)));
    worst = Math.min(worst, donutSize * Math.max(0.7, 1 - 0.15 * aspectPenalty));
    area += cards * donutSize * donutSize;
    validity = Math.min(validity, cellWidth / MIN_CELL_WIDTH, cellHeight / MIN_CELL_HEIGHT);
    return cellWidth;
  });
  return { worst, area, validity, cellWidths };
};

/**
 * Picks the row split whose smallest donut is largest. Rows divide the frame height and the
 * cards in each row divide its width, so no cell is ever left empty.
 */
export const getLibraryGridPlan = ({
  count,
  frameWidth,
  frameHeight,
  gap,
  maxCellHeight = Number.POSITIVE_INFINITY,
}: PlanInput): LibraryGridPlan => {
  if (count <= 0) {
    return { rows: [], cellHeight: 0, gridHeight: 0, cellWidths: [] };
  }
  let best: (LibraryGridPlan & { worst: number; area: number; validity: number }) | null = null;
  for (let rowCount = 1; rowCount <= Math.min(count, MAX_ROWS); rowCount += 1) {
    const cellHeight = Math.min(maxCellHeight, (frameHeight - (rowCount - 1) * gap) / rowCount);
    if (cellHeight < 1) break;
    const rows = distribute(count, rowCount);
    const { worst, area, validity, cellWidths } = evaluate(rows, cellHeight, frameWidth, gap);
    const better = best === null
      || validity > best.validity + 0.001
      || (Math.abs(validity - best.validity) <= 0.001 && (
        worst > best.worst + 0.5
        || (Math.abs(worst - best.worst) <= 0.5 && area > best.area + 1)
      ));
    if (better) {
      best = {
        rows,
        cellHeight,
        gridHeight: rowCount * cellHeight + (rowCount - 1) * gap,
        cellWidths,
        worst,
        area,
        validity,
      };
    }
  }
  const { rows, cellHeight, gridHeight, cellWidths } = best as LibraryGridPlan;
  return { rows, cellHeight, gridHeight, cellWidths };
};

/**
 * Native rows of at most `columns` cards, as even as possible. The cards in a row share its full width and
 * take their height from their content, so the plan has no heights.
 */
export const getNativeLibraryPlan = (
  count: number,
  columns: number,
  frameWidth: number,
  gap: number,
): Pick<LibraryGridPlan, "rows" | "cellWidths"> => {
  const rows = count > 0 ? distribute(count, Math.ceil(count / columns)) : [];
  return { rows, cellWidths: rows.map((cards) => (frameWidth - (cards - 1) * gap) / cards) };
};

export const splitRowsByCounts = <T,>(items: T[], counts: number[]): T[][] => {
  let offset = 0;
  return counts.map((rowCount) => {
    const row = items.slice(offset, offset + rowCount);
    offset += rowCount;
    return row;
  });
};
