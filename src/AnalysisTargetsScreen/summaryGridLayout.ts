import type { SummaryChartType } from "./targetsSharedData";

export const gridRows = <T,>(items: T[], columnCount: number): T[][] => {
  const rows: T[][] = [];
  for (let index = 0; index < items.length; index += columnCount) {
    rows.push(items.slice(index, index + columnCount));
  }
  return rows;
};

export const GRID_GAP = 8;
export const BASE_CARD_HEIGHT = 240;
export const TABLET_MIN_COLLECTION_CARD_WIDTH = 120;
export const TABLET_LANDSCAPE_CARD_HEIGHT = 136;
export const TABLET_PORTRAIT_CARD_HEIGHT = 144;
export const TABLET_LANDSCAPE_COLLECTION_HEIGHT = 86;
export const TABLET_PORTRAIT_COLLECTION_HEIGHT = 92;
export const MIN_CARD_WIDTH = 140;
export const COMPACT_COLLECTION_MIN_CARD_WIDTH = 96;
export const COMPACT_COLLECTION_THRESHOLD = 24;
export const METRIC_CARD_ORDER: SummaryChartType[] = ["doa", "dead", "grubby", "age"];

export type GridLayout = {
  columns: number;
  rows: number;
  cardHeight: number;
  frameHeight: number;
  cardScale: number;
};

export const getAdaptiveGridLayout = (
  itemCount: number,
  baseColumns: number,
  baseRows: number,
  frameWidth: number,
  minimumCardWidth = MIN_CARD_WIDTH,
  baseCardHeight = BASE_CARD_HEIGHT,
): GridLayout => {
  const frameHeight = baseRows * baseCardHeight + (baseRows - 1) * GRID_GAP;
  const baseCardWidth = (frameWidth - (baseColumns - 1) * GRID_GAP) / baseColumns;
  const baseAspectRatio = baseCardWidth / baseCardHeight;
  const baseCapacity = baseColumns * baseRows;
  let columns = baseColumns;
  let rows = Math.max(1, Math.ceil(itemCount / baseColumns));

  if (itemCount > baseCapacity) {
    const maxColumns = Math.max(
      baseColumns,
      Math.min(itemCount, Math.floor((frameWidth + GRID_GAP) / (minimumCardWidth + GRID_GAP))),
    );
    let bestScore = Number.POSITIVE_INFINITY;
    let bestScale = 0;
    for (let candidateColumns = baseColumns; candidateColumns <= maxColumns; candidateColumns += 1) {
      const candidateRows = Math.ceil(itemCount / candidateColumns);
      if (candidateRows < baseRows) continue;
      const candidateWidth = (frameWidth - (candidateColumns - 1) * GRID_GAP) / candidateColumns;
      const candidateHeight = Math.max(
        1,
        (frameHeight - (candidateRows - 1) * GRID_GAP) / candidateRows,
      );
      const candidateAspectRatio = candidateWidth / candidateHeight;
      const score = Math.abs(Math.log(candidateAspectRatio / baseAspectRatio));
      const candidateScale = Math.min(
        1,
        baseColumns / candidateColumns,
        baseRows / candidateRows,
      );
      if (score < bestScore - 0.0001 ||
          (Math.abs(score - bestScore) <= 0.0001 && candidateScale > bestScale)) {
        columns = candidateColumns;
        rows = candidateRows;
        bestScore = score;
        bestScale = candidateScale;
      }
    }
  }

  const cardHeight = itemCount <= baseCapacity
    ? baseCardHeight
    : Math.max(1, (frameHeight - (rows - 1) * GRID_GAP) / rows);
  const cardScale = Math.min(1, baseColumns / columns, baseRows / rows);
  return { columns, rows, cardHeight, frameHeight, cardScale };
};
