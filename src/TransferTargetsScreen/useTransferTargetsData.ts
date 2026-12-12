import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import type { ResultsParams } from "../api/results";
import { fetchTransferTargets } from "../api/transferTargets";
import type { TransferTargetsResponse } from "../api/transferTargets";
import { useSettings } from "../context/EndpointSettings";

/** Data older than this is refetched when the app or screen returns to the foreground. */
const STALE_AFTER_MS = 5 * 60 * 1000;
/** Slider drags and rapid scope changes are combined into a single request. */
const DEBOUNCE_MS = 400;
const MAX_CACHED = 8;

export type TransferTargetsState = {
  data: TransferTargetsResponse | null;
  loading: boolean;
  error: string | null;
  updatedAt: number | null;
  /** The data on show belongs to a previous scope or criteria. */
  stale: boolean;
  refresh: () => void;
};

type Stored = {
  key: string;
  data: TransferTargetsResponse | null;
  loading: boolean;
  error: string | null;
  updatedAt: number | null;
};

export const useTransferTargetsData = (params: ResultsParams, focused = true): TransferTargetsState => {
  const { serverlessUrl } = useSettings();
  const key = JSON.stringify([serverlessUrl, params]);
  const [stored, setStored] = useState<Stored>({ key, data: null, loading: true, error: null, updatedAt: null });
  const storedRef = useRef(stored);
  storedRef.current = stored;
  const cache = useRef(new Map<string, { data: TransferTargetsResponse; updatedAt: number }>());
  const controller = useRef<AbortController | undefined>(undefined);
  const generation = useRef(0);
  const currentKey = useRef(key);
  currentKey.current = key;
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const hasLoaded = useRef(false);

  const load = useCallback((force = false) => {
    const requestKey = currentKey.current;
    const requestParams = paramsRef.current;
    const thisGeneration = ++generation.current;
    controller.current?.abort();
    controller.current = undefined;

    const cached = cache.current.get(requestKey);
    if (!force && cached && Date.now() - cached.updatedAt < STALE_AFTER_MS) {
      setStored({ key: requestKey, data: cached.data, loading: false, error: null, updatedAt: cached.updatedAt });
      return;
    }
    if (!serverlessUrl) {
      setStored({ key: requestKey, data: null, loading: false, error: "No server is configured.", updatedAt: null });
      return;
    }
    // Keep showing the previous numbers (flagged stale) while the new ones load.
    setStored((previous) => ({ ...previous, key: requestKey, loading: true, error: null }));

    const abort = typeof AbortController === "undefined" ? undefined : new AbortController();
    controller.current = abort;
    fetchTransferTargets(serverlessUrl, requestParams, abort?.signal)
      .then((data) => {
        if (generation.current !== thisGeneration) return;
        const updatedAt = Date.now();
        cache.current.delete(requestKey);
        cache.current.set(requestKey, { data, updatedAt });
        while (cache.current.size > MAX_CACHED) {
          cache.current.delete(cache.current.keys().next().value as string);
        }
        setStored({ key: requestKey, data, loading: false, error: null, updatedAt });
      })
      .catch((error: unknown) => {
        if (generation.current !== thisGeneration) return;
        if (error instanceof Error && error.name === "AbortError") return;
        console.error("Failed to load transfer targets:", error);
        const message = error instanceof Error ? error.message : "Failed to fetch transfer targets.";
        setStored((previous) => ({ ...previous, loading: false, error: message }));
      });
  }, [serverlessUrl]);

  useEffect(() => {
    if (!hasLoaded.current) {
      hasLoaded.current = true;
      load();
      return;
    }
    const timer = setTimeout(() => load(), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [key, load]);

  useEffect(() => () => {
    generation.current += 1;
    controller.current?.abort();
  }, []);

  const refreshIfStale = useCallback(() => {
    const { updatedAt, loading } = storedRef.current;
    if (!loading && updatedAt !== null && Date.now() - updatedAt >= STALE_AFTER_MS) load(true);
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

  const refresh = useCallback(() => load(true), [load]);
  const pending = stored.key !== key;
  return {
    data: stored.data,
    loading: stored.loading || pending,
    error: stored.error,
    updatedAt: stored.updatedAt,
    stale: (pending || stored.loading) && stored.data !== null,
    refresh,
  };
};
