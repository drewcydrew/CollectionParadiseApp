import { getThresholdMinValue } from "../CultivateScreen/CustomSliderShared";

export type TargetOutcome = {
  unhealthyCount: number;
  unhealthyPercent: number;
  allowedCount: number | null;
  allowedPercent: number | null;
  met: boolean | null;
  overBy: number;
  minValueToMeet: number | null;
};

type Params = {
  distribution: [number, number][];
  totalCount: number;
  metricValue: number;
  targetPercent: number | null;
};

/** Number of items the distribution bars represent, which can be fewer than the collection total. */
export const getDistributionTotal = (distribution: [number, number][]): number =>
  distribution.reduce(
    (sum, [, count]) => (Number.isFinite(count) && count > 0 ? sum + count : sum),
    0,
  );

/** Mirrors the gauge rule in targetsScoreUtils: a collection is "above" target when unhealthy > total * target / 100. */
export const getTargetOutcome = ({ distribution, totalCount, metricValue, targetPercent }: Params): TargetOutcome => {
  const unhealthyCount = distribution.reduce(
    (sum, [value, count]) => (value >= metricValue ? sum + count : sum),
    0,
  );
  const unhealthyPercent = totalCount > 0 ? (unhealthyCount * 100) / totalCount : 0;
  if (targetPercent === null) {
    return {
      unhealthyCount,
      unhealthyPercent,
      allowedCount: null,
      allowedPercent: null,
      met: null,
      overBy: 0,
      minValueToMeet: null,
    };
  }
  const allowed = (totalCount * targetPercent) / 100;
  return {
    unhealthyCount,
    unhealthyPercent,
    allowedCount: Math.round(allowed),
    allowedPercent: targetPercent,
    met: unhealthyCount <= allowed,
    overBy: Math.max(0, Math.ceil(unhealthyCount - allowed)),
    minValueToMeet: getThresholdMinValue(distribution, totalCount, targetPercent),
  };
};
