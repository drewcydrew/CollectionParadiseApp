import { useEffect, useMemo, useState } from "react";
import {
  fetchStatistics,
  StatisticsParams,
  StatisticsResponse,
} from "../api/statistics";
import { toRangeParams, WeedingFilter } from "./weedingFilters";

export interface WeedingStatistics {
  /** Null until the first response, or when the request fails. */
  stats: StatisticsResponse | null;
  /** Statistics for the Dead slider, which ignore its own range. */
  inactivityStats: StatisticsResponse | null;
  loading: boolean;
}

const EMPTY = { stats: null, inactivityStats: null };

/**
 * Histogram data for the weeding sliders. The server leaves each slider's own range out of
 * its histogram, so one request covers them all. The exception is the maximum inactivity,
 * which it applies to the inactivity histogram too; when that is set, a second request
 * without it keeps the Dead slider's full range.
 *
 * Earlier data stays available while new data loads. `scope` must be memoized.
 */
export const useWeedingStatistics = (
  serverlessUrl: string,
  scope: StatisticsParams,
  filters: WeedingFilter[],
  enabled: boolean,
): WeedingStatistics => {
  const [data, setData] =
    useState<Omit<WeedingStatistics, "loading">>(EMPTY);
  const [loading, setLoading] = useState(false);

  // Adding an unset slider doesn't change the request, so it doesn't refetch.
  const rangeKey = JSON.stringify(toRangeParams(filters));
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
          setData({ stats, inactivityStats: separateInactivity ?? stats });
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
  }, [serverlessUrl, scope, ranges, enabled]);

  return { ...data, loading };
};
