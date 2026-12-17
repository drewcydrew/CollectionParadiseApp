import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { fetchTargetsCharts } from "../api/targetsCharts";
import type { TargetsChartsResponse } from "../api/targetsCharts";
import { useSettings } from "../context/EndpointSettings";
import {
  processBisacCode,
  processCollectionCode,
  processDeiCode,
  processLibraryCode,
  SUMMARY_CHART_TYPES,
} from "./targetsSharedData";
import type {
  SummaryChartType,
  SummaryTargetsDataState,
  TargetDataState,
} from "./targetsSharedData";

/** Data older than this is refetched when the app or screen returns to the foreground. */
export const STALE_AFTER_MS = 5 * 60 * 1000;
/** Rapid library/collection changes are coalesced into a single set of requests. */
export const SCOPE_DEBOUNCE_MS = 300;
const MAX_CACHED_SCOPES = 5;

type DataState = Omit<TargetDataState, "refresh"> & { updatedAt: number | null; stale: boolean };
type SummaryRequestType = SummaryChartType | "healthyitems";
type State = Record<SummaryRequestType, DataState>;
type CacheEntry = Partial<Record<SummaryRequestType, { data: TargetsChartsResponse; updatedAt: number }>>;

// The summary comes from healthyitems, so it is requested before the per-metric detail charts.
const REQUEST_ORDER: SummaryRequestType[] = ["healthyitems", ...SUMMARY_CHART_TYPES];

export const isOlderThan = (updatedAt: number, now: number, maxAgeMs: number) =>
  now - updatedAt >= maxAgeMs;

const emptyEntry = (loading: boolean, error: string | null = null): DataState => ({
  data: null,
  loading,
  error,
  updatedAt: null,
  stale: false,
});

const emptyState = (loading: boolean): State => ({
  grubby: emptyEntry(loading),
  age: emptyEntry(loading),
  dead: emptyEntry(loading),
  doa: emptyEntry(loading),
  healthyitems: emptyEntry(loading),
});

// Keeps the previous scope's data on screen, flagged as stale, until the new scope's data arrives.
const carryOver = (charts: State, loading: boolean): State => {
  const next = {} as State;
  REQUEST_ORDER.forEach((type) => {
    const entry = charts[type];
    next[type] = { ...entry, stale: entry.data !== null, loading: loading || entry.loading };
  });
  return next;
};

export const useSummaryTargetsData = (
  libraryCode: string | string[],
  collectionCode: string | string[],
  bypass: boolean,
  focused = true,
  bisacCode?: string | string[],
  deiCode?: string | string[],
): SummaryTargetsDataState => {
  const { serverlessUrl } = useSettings();
  const library = bypass ? undefined : processLibraryCode(libraryCode);
  const collection = bypass ? undefined : processCollectionCode(collectionCode);
  // Like Cultivate, the library/collection bypass also drops BISAC and DEI narrowing.
  const bisac = bypass ? undefined : processBisacCode(bisacCode);
  const dei = bypass ? undefined : processDeiCode(deiCode);
  const scope = JSON.stringify([serverlessUrl, library, collection, bisac, dei]);
  const [stored, setStored] = useState<{ scope: string; charts: State }>({
    scope,
    charts: emptyState(true),
  });
  const storedRef = useRef(stored);
  storedRef.current = stored;
  const generations = useRef<Record<SummaryRequestType, number>>({
    grubby: 0,
    age: 0,
    dead: 0,
    doa: 0,
    healthyitems: 0,
  });
  const controllers = useRef<Partial<Record<SummaryRequestType, AbortController>>>({});
  const cache = useRef(new Map<string, CacheEntry>());
  const hasLoaded = useRef(false);
  const currentScope = useRef(scope);
  currentScope.current = scope;

  const remember = (scopeKey: string, type: SummaryRequestType, data: TargetsChartsResponse, updatedAt: number) => {
    const entry: CacheEntry = { ...(cache.current.get(scopeKey) ?? {}), [type]: { data, updatedAt } };
    cache.current.delete(scopeKey);
    cache.current.set(scopeKey, entry);
    while (cache.current.size > MAX_CACHED_SCOPES) {
      cache.current.delete(cache.current.keys().next().value as string);
    }
  };

  const load = useCallback((type: SummaryRequestType, force = false) => {
    const cached = cache.current.get(scope)?.[type];
    const generation = ++generations.current[type];
    controllers.current[type]?.abort();
    controllers.current[type] = undefined;

    if (!force && cached && !isOlderThan(cached.updatedAt, Date.now(), STALE_AFTER_MS)) {
      setStored((previous) => ({
        scope,
        charts: {
          ...(previous.scope === scope ? previous.charts : carryOver(previous.charts, false)),
          [type]: { data: cached.data, loading: false, error: null, updatedAt: cached.updatedAt, stale: false },
        },
      }));
      return;
    }

    setStored((previous) => {
      const base = previous.scope === scope ? previous.charts : carryOver(previous.charts, false);
      const current: DataState = cached
        ? { data: cached.data, loading: false, error: null, updatedAt: cached.updatedAt, stale: false }
        : base[type];
      return {
        scope,
        charts: {
          ...base,
          [type]: serverlessUrl
            ? { ...current, loading: true, error: null }
            : emptyEntry(false, "No server is configured."),
        },
      };
    });
    if (!serverlessUrl) return;

    const controller = typeof AbortController === "undefined" ? undefined : new AbortController();
    controllers.current[type] = controller;
    void fetchTargetsCharts(serverlessUrl, {
      chartType: type,
      libraryCode: library,
      collectionCode: collection,
      bisac,
      dei,
      signal: controller?.signal,
    }).then((data) => {
      if (currentScope.current !== scope || generations.current[type] !== generation) return;
      const updatedAt = Date.now();
      remember(scope, type, data, updatedAt);
      setStored((previous) => previous.scope !== scope ? previous : ({
        ...previous,
        charts: { ...previous.charts, [type]: { data, loading: false, error: null, updatedAt, stale: false } },
      }));
    }).catch((error: unknown) => {
      if (currentScope.current !== scope || generations.current[type] !== generation) return;
      console.error(`Failed to load ${type} targets:`, error);
      const message = error instanceof Error ? error.message : "Failed to fetch targets.";
      // A failed refresh keeps the data already on show; data from another scope is dropped.
      setStored((previous) => {
        if (previous.scope !== scope) return previous;
        const current = previous.charts[type];
        const keep = !current.stale && current.data !== null;
        return {
          ...previous,
          charts: {
            ...previous.charts,
            [type]: {
              data: keep ? current.data : null,
              loading: false,
              error: message,
              updatedAt: keep ? current.updatedAt : null,
              stale: false,
            },
          },
        };
      });
    });
  }, [scope, serverlessUrl, library, collection, bisac, dei]);

  useEffect(() => {
    const run = () => {
      hasLoaded.current = true;
      REQUEST_ORDER.forEach((type) => load(type));
    };
    const timer = hasLoaded.current ? setTimeout(run, SCOPE_DEBOUNCE_MS) : undefined;
    if (!timer) run();
    return () => {
      if (timer) clearTimeout(timer);
      REQUEST_ORDER.forEach((type) => {
        generations.current[type] += 1;
        controllers.current[type]?.abort();
      });
    };
  }, [load]);

  const refreshIfStale = useCallback(() => {
    const { scope: storedScope, charts } = storedRef.current;
    if (storedScope !== currentScope.current) return;
    const now = Date.now();
    REQUEST_ORDER.forEach((type) => {
      const entry = charts[type];
      if (!entry.loading && entry.updatedAt !== null && isOlderThan(entry.updatedAt, now, STALE_AFTER_MS)) {
        load(type, true);
      }
    });
  }, [load]);

  useEffect(() => {
    const subscription = AppState?.addEventListener?.("change", (status: string) => {
      if (status === "active") refreshIfStale();
    });
    return () => subscription?.remove?.();
  }, [refreshIfStale]);

  const wasFocused = useRef(focused);
  useEffect(() => {
    if (focused && !wasFocused.current) refreshIfStale();
    wasFocused.current = focused;
  }, [focused, refreshIfStale]);

  const charts = stored.scope === scope ? stored.charts : carryOver(stored.charts, true);
  const view = (type: SummaryRequestType): TargetDataState => ({
    ...charts[type],
    refresh: () => load(type, true),
  });
  return {
    charts: {
      grubby: view("grubby"),
      age: view("age"),
      dead: view("dead"),
      doa: view("doa"),
    },
    healthyItems: view("healthyitems"),
  };
};
