export const RING_CENTRE = 50;
export const RING_RADIUS = 38;
export const RING_WIDTH = 14;
export const RING_GAP_DEGREES = 2.5;
export const MIN_SLICE_DEGREES = 1.5;
const TICK_OVERHANG = 3;

export type RingSliceInput = { key: string; weight: number };
export type RingSlice = { key: string; startDegrees: number; endDegrees: number; path: string };

const round = (value: number) => Number(value.toFixed(3));

// Angles run clockwise from 12 o'clock.
const pointAt = (degrees: number, radius = RING_RADIUS) => {
  const radians = degrees * Math.PI / 180;
  return {
    x: round(RING_CENTRE + radius * Math.sin(radians)),
    y: round(RING_CENTRE - radius * Math.cos(radians)),
  };
};

export const arcPath = (startDegrees: number, endDegrees: number): string => {
  const sweep = endDegrees - startDegrees;
  const start = pointAt(startDegrees);
  if (sweep >= 359.99) {
    const opposite = pointAt(startDegrees + 180);
    return `M ${start.x} ${start.y} A ${RING_RADIUS} ${RING_RADIUS} 0 1 1 ${opposite.x} ${opposite.y} ` +
      `A ${RING_RADIUS} ${RING_RADIUS} 0 1 1 ${start.x} ${start.y}`;
  }
  const end = pointAt(endDegrees);
  return `M ${start.x} ${start.y} A ${RING_RADIUS} ${RING_RADIUS} 0 ${sweep > 180 ? 1 : 0} 1 ${end.x} ${end.y}`;
};

/**
 * Splits the ring into butt-capped arcs proportional to `weight`, separated by a constant
 * gap so that neighbouring slices never overlap. A lone slice is drawn as a closed ring.
 */
export const buildRingSlices = (
  inputs: RingSliceInput[],
  gapDegrees = RING_GAP_DEGREES,
): RingSlice[] => {
  const slices = inputs.filter(({ weight }) => Number.isFinite(weight) && weight > 0);
  const total = slices.reduce((sum, { weight }) => sum + weight, 0);
  if (total <= 0) return [];
  if (slices.length === 1) {
    return [{ key: slices[0].key, startDegrees: 0, endDegrees: 360, path: arcPath(0, 360) }];
  }
  let cursor = 0;
  return slices.map(({ key, weight }) => {
    const span = 360 * weight / total;
    const middle = cursor + span / 2;
    cursor += span;
    const drawn = Math.max(span - gapDegrees, MIN_SLICE_DEGREES);
    const startDegrees = middle - drawn / 2;
    const endDegrees = middle + drawn / 2;
    return { key, startDegrees, endDegrees, path: arcPath(startDegrees, endDegrees) };
  });
};

export type LibraryRingSegment = { metric: string; count: number };

export const HEALTHY_SLICE_KEY = "healthy";
export const UNATTRIBUTED_SLICE_KEY = "unattributed";

/**
 * Unhealthy attribute slices run clockwise from 12 o'clock and the healthy remainder closes
 * the ring, so the filled arc and the target tick share a single scale.
 */
export const buildLibraryRing = (
  unhealthyShare: number,
  segments: LibraryRingSegment[],
): RingSlice[] => {
  const share = Math.max(0, Math.min(1, unhealthyShare));
  const segmentTotal = segments.reduce((sum, { count }) => sum + Math.max(0, count), 0);
  const attributed = segmentTotal > 0
    ? segments.map(({ metric, count }) => ({ key: metric, weight: share * Math.max(0, count) / segmentTotal }))
    : [{ key: UNATTRIBUTED_SLICE_KEY, weight: share }];
  return buildRingSlices([...attributed, { key: HEALTHY_SLICE_KEY, weight: 1 - share }]);
};

export type TargetTick = { x1: number; y1: number; x2: number; y2: number };

export const buildTargetTick = (targetPercent: number | null): TargetTick | null => {
  if (targetPercent === null || !(targetPercent > 0) || targetPercent >= 100) return null;
  const degrees = targetPercent * 3.6;
  const inner = pointAt(degrees, RING_RADIUS - RING_WIDTH / 2 - TICK_OVERHANG);
  const outer = pointAt(degrees, RING_RADIUS + RING_WIDTH / 2 + TICK_OVERHANG);
  return { x1: inner.x, y1: inner.y, x2: outer.x, y2: outer.y };
};
