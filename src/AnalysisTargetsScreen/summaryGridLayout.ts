import type { ViewStyle } from "react-native";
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
export const MIN_CARD_WIDTH = 140;
export const COMPACT_COLLECTION_MIN_CARD_WIDTH = 96;
export const COMPACT_COLLECTION_THRESHOLD = 24;
/** Narrowest readable card on native, where the card height follows its content. */
export const NATIVE_MIN_LIBRARY_CARD_WIDTH = 300;
export const NATIVE_MIN_METRIC_CARD_WIDTH = 225;
export const NATIVE_MIN_COLLECTION_CARD_WIDTH = 220;
export const NATIVE_MIN_DENSE_COLLECTION_CARD_WIDTH = 160;
export const NATIVE_MIN_TRANSFER_COLLECTION_CARD_WIDTH = 160;
/** Screen margins, panel padding and panel borders on both sides of the cards on native. */
const NATIVE_CONTENT_INSET = 50;
export const METRIC_CARD_ORDER: SummaryChartType[] = ["doa", "dead", "grubby", "age"];

export type GridLayout = {
  columns: number;
  rows: number;
  cardHeight: number;
  frameHeight: number;
  cardScale: number;
};

/**
 * Width available to the cards on native. Taken from the window rather than from onLayout, whose last value can
 * belong to the previous orientation.
 */
export const getNativeContentWidth = (windowWidth: number): number =>
  Math.max(1, windowWidth - NATIVE_CONTENT_INSET);

/**
 * How many columns of readable cards fit on native. Larger system text needs wider cards, so it gives fewer
 * columns. `allowed` limits the result, e.g. to avoid three cards and a lone fourth.
 */
export const getNativeGridColumns = (
  width: number,
  minCardWidth: number,
  fontScale = 1,
  allowed?: number[],
): number => {
  const cardWidth = minCardWidth * Math.max(1, fontScale);
  const fit = Math.max(1, Math.floor((width + GRID_GAP) / (cardWidth + GRID_GAP)));
  return allowed ? Math.max(1, ...allowed.filter((columns) => columns <= fit)) : fit;
};

export type TargetLabelLayout = {
  /** Position of the target label under the bar, or null when there is no target. */
  placement: ViewStyle | null;
  showMinimum: boolean;
  showMaximum: boolean;
};

/**
 * Places the target label under a bullet bar and drops the 0% and maximum labels it would run into.
 * Native uses wider margins because its narrower cards bring the labels closer together.
 */
export const getTargetLabelLayout = (position: number | null, native = false): TargetLabelLayout => {
  if (position === null) return { placement: null, showMinimum: true, showMaximum: true };
  const edge = native ? 20 : 15;
  const clearance = native ? 32 : 15;
  const width = native ? 100 : 80;
  return {
    placement: position < edge
      ? { left: `${position}%`, alignItems: "flex-start" }
      : position > 100 - edge
        ? { right: `${100 - position}%`, alignItems: "flex-end" }
        : { left: `${position}%`, marginLeft: -width / 2 },
    showMinimum: position >= clearance,
    showMaximum: position <= 100 - clearance,
  };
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
