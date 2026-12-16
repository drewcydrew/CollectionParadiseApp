import { useEffect, useMemo, useState } from "react";
import {
  fetchStatistics,
  StatisticsParams,
  StatisticsResponse,
} from "../api/statistics";
import { toRangeParams, WeedingFilter, WeedingMatch } from "./weedingFilters";

export interface WeedingStatistics {
  /** Null until the first response, or when the request fails. */
  stats: StatisticsResponse | null;
  /** Statistics for the Dead slider, which ignore its own range. */
  inactivityStats: StatisticsResponse | null;
  /** True when the statistics cover every item in scope, not only those the filters match. */
  isWholeScope: boolean;
  loading: boolean;
}

const EMPTY = { stats: null, inactivityStats: null, isWholeScope: false };

/**
 * Histogram data for the weeding sliders. The server leaves each slider's own range out of
 * its histogram, so one request covers them all. The exception is the maximum inactivity,
 * which it applies to the inactivity histogram too; when that is set, a second request
 * without it keeps the Dead slider's full range.
 *
 * When matching any filter, the other sliders don't limit what one can add, so the
 * histograms cover the whole scope.
 *
 * Earlier data stays available while new data loads. `scope` must be memoized.
 */
export const useWeedingStatistics = (
  serverlessUrl: string,
  scope: StatisticsParams,
  filters: WeedingFilter[],
  match: WeedingMatch,
  enabled: boolean,
): WeedingStatistics => {
  const [data, setData] =
    useState<Omit<WeedingStatistics, "loading">>(EMPTY);
  const [loading, setLoading] = useState(false);

  // Adding an unset slider doesn't change the request, so it doesn't refetch.
  const isWholeScope = match === "any";
  const rangeKey = JSON.stringify(isWholeScope ? {} : toRangeParams(filters));
  const ranges = useMemo(() => JSON.parse(rangeKey), [rangeKey]);

  useEffect(() => {
    if (!enabled || !serverlessUrl) {
      setData(EMPTY);
      setLoading(false);
      return;
    }

    // Ignore a slower, older request that finishes after a newer one
    let isCurrent = true;
    const load = async () => {
      setLoading(true);
      try {
        const { inactiveMonths, maxInactiveMonths, ...otherRanges } = ranges;
        const [stats, separateInactivity] = await Promise.all([
          fetchStatistics(serverlessUrl, { ...scope, ...ranges }),
          maxInactiveMonths !== undefined
            ? fetchStatistics(serverlessUrl, { ...scope, ...otherRanges })
            : null,
        ]);
        if (isCurrent) {
          setData({
            stats,
            inactivityStats: separateInactivity ?? stats,
            isWholeScope,
          });
        }
      } catch (error) {
        if (!isCurrent) return;
        console.error("Error fetching weeding statistics:", error);
        setData(EMPTY);
      } finally {
        if (isCurrent) setLoading(false);
      }
    };

    load();
    return () => {
      isCurrent = false;
    };
  }, [serverlessUrl, scope, ranges, isWholeScope, enabled]);

  return { ...data, loading };
};
