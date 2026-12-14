import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChartDataParams,
  fetchDetailedChartData,
  fetchTopAuthorsChartData,
  fetchTopTitlesChartData,
} from "../api/chartData";
import { TopTitlesMonths } from "../components/Charts/ChartControlsShared";

/** Charts whose data is loaded for a specific timeframe. */
export const TIMEFRAME_CHART_KEYS = ["top_titles", "top_authors"];

/** How many charts to keep, across all recently used filters. */
const MAX_LOADED_CHARTS = 24;
/** After this long a chart is loaded again instead of being reused. */
const MAX_AGE_MS = 10 * 60 * 1000;

interface LoadedChart {
  requestKey: string;
  filterKey: string;
  chartKey: string;
  data: any;
  loadedAt: number;
}

const sorted = (value?: string | string[]): string | string[] =>
  Array.isArray(value) ? [...value].sort() : value || "";

/** The same filters always give the same key, whatever order they were picked in. */
const getFilterKey = (serverlessUrl: string, filters: ChartDataParams): string =>
  JSON.stringify([
    serverlessUrl,
    filters.author || "",
    filters.title || "",
    filters.subject || "",
    sorted(filters.libraryCode),
    sorted(filters.collectionCode),
    sorted(filters.bisacCode),
    sorted(filters.geographyCode),
    sorted(filters.deiCode),
    sorted(filters.itemTypeCode),
    sorted(filters.excludedLibraries),
    sorted(filters.excludedPreviousLibraries),
  ]);

const getRequestKey = (
  filterKey: string,
  chartKey: string,
  months: TopTitlesMonths,
): string =>
  TIMEFRAME_CHART_KEYS.includes(chartKey)
    ? `${chartKey}:${months}:${filterKey}`
    : `${chartKey}:${filterKey}`;

const fetchChart = async (
  serverlessUrl: string,
  filters: ChartDataParams,
  chartKey: string,
  months: TopTitlesMonths,
  signal: AbortSignal,
): Promise<any> => {
  const response =
    chartKey === "top_titles"
      ? await fetchTopTitlesChartData(serverlessUrl, { ...filters, months }, signal)
      : chartKey === "top_authors"
        ? await fetchTopAuthorsChartData(serverlessUrl, { ...filters, months }, signal)
        : await fetchDetailedChartData(
            serverlessUrl,
            { ...filters, charts: chartKey },
            signal,
          );
  return response.charts?.[chartKey] || { itemsByCategory: [] };
};

/**
 * Loads the chart being viewed, for the current filters. Every result is stored under the
 * filters it was requested with, so a slow response can never appear under newer filters,
 * and returning to recent filters doesn't load them again.
 *
 * `chartKey` is the API name of the chart to load, or undefined when none is shown.
 */
export const useAnalyzeCharts = (
  serverlessUrl: string,
  filters: ChartDataParams,
  chartKey: string | undefined,
  months: TopTitlesMonths,
) => {
  const [loadedCharts, setLoadedCharts] = useState<LoadedChart[]>([]);
  const [failure, setFailure] = useState<{
    requestKey: string;
    message: string;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const inFlightRef = useRef(
    new Map<string, { filterKey: string; controller: AbortController }>(),
  );
  const viewedRequestKeyRef = useRef<string | null>(null);

  const filterKey = getFilterKey(serverlessUrl, filters);
  const requestKey =
    serverlessUrl && chartKey ? getRequestKey(filterKey, chartKey, months) : null;

  useEffect(() => {
    viewedRequestKeyRef.current = requestKey;
    const inFlight = inFlightRef.current;

    // Requests for other filters are no longer wanted. Another chart for the same filters
    // is left to finish, so it is ready if the user goes back to it.
    inFlight.forEach((request, key) => {
      if (request.filterKey !== filterKey) {
        request.controller.abort();
        inFlight.delete(key);
      }
    });

    if (!requestKey || !chartKey || inFlight.has(requestKey)) return;
    const loaded = loadedCharts.find((chart) => chart.requestKey === requestKey);
    if (loaded && Date.now() - loaded.loadedAt < MAX_AGE_MS) return;

    const request = { filterKey, controller: new AbortController() };
    inFlight.set(requestKey, request);
    setFailure(null);
    if (loaded) {
      setLoadedCharts((previous) =>
        previous.filter((chart) => chart.requestKey !== requestKey),
      );
    }

    fetchChart(serverlessUrl, filters, chartKey, months, request.controller.signal)
      .then((data) => {
        if (request.controller.signal.aborted) return;
        setLoadedCharts((previous) => {
          const others = previous.filter((chart) => chart.requestKey !== requestKey);
          // The oldest are dropped first, starting with those for other filters
          return [
            ...others.filter((chart) => chart.filterKey !== filterKey),
            ...others.filter((chart) => chart.filterKey === filterKey),
            { requestKey, filterKey, chartKey, data, loadedAt: Date.now() },
          ].slice(-MAX_LOADED_CHARTS);
        });
      })
      .catch((error) => {
        if (request.controller.signal.aborted) return;
        console.error(`[ChartData] Error fetching ${chartKey} chart:`, error);
        // A chart that isn't being viewed is simply requested again when it is opened
        if (viewedRequestKeyRef.current === requestKey) {
          setFailure({
            requestKey,
            message: error instanceof Error ? error.message : String(error),
          });
        }
      })
      .finally(() => {
        if (inFlight.get(requestKey) === request) inFlight.delete(requestKey);
      });
    // requestKey stands in for the filters, chart and timeframe, whose arrays are rebuilt
    // on every render. loadedCharts is left out so a failed request never repeats itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey, attempt]);

  useEffect(() => {
    const inFlight = inFlightRef.current;
    return () => {
      inFlight.forEach(({ controller }) => controller.abort());
      inFlight.clear();
    };
  }, []);

  const retry = useCallback(() => setAttempt((current) => current + 1), []);

  // Everything already loaded for the current filters (and timeframe, where it applies)
  const charts: Record<string, any> = {};
  loadedCharts.forEach((chart) => {
    if (chart.requestKey === getRequestKey(filterKey, chart.chartKey, months)) {
      charts[chart.chartKey] = chart.data;
    }
  });

  const error =
    failure && failure.requestKey === requestKey ? failure.message : null;
  const loading =
    !serverlessUrl || (!!chartKey && !charts[chartKey] && error === null);

  return { charts, loading, error, retry };
};
