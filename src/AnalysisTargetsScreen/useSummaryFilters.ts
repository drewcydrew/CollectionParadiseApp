import { useCallback, useEffect, useState } from "react";
import { SUMMARY_CHART_TYPES } from "./targetsSharedData";
import type { SummaryChartType } from "./targetsSharedData";

export const toggleListItem = (items: string[], item: string): string[] =>
  items.includes(item) ? items.filter((value) => value !== item) : [...items, item];

/**
 * Selecting from "all metrics" drills down to one; further selections combine them,
 * and deselecting the last one returns to all.
 */
export const toggleMetricSelection = (
  previous: SummaryChartType[],
  metric: SummaryChartType,
): SummaryChartType[] => {
  if (SUMMARY_CHART_TYPES.every((type) => previous.includes(type))) return [metric];
  if (previous.includes(metric)) {
    const next = previous.filter((type) => type !== metric);
    return next.length ? next : [...SUMMARY_CHART_TYPES];
  }
  return SUMMARY_CHART_TYPES.filter((type) => previous.includes(type) || type === metric);
};

/** Library, collection, health attribute targets and the "hide healthy items" view toggle. Targets reset when the scope changes. */
export const useSummaryFilters = (scopeKey: string) => {
  const [libraries, setLibraries] = useState<string[]>([]);
  const [collections, setCollections] = useState<string[]>([]);
  const [selectedMetrics, setSelectedMetrics] = useState<SummaryChartType[]>([...SUMMARY_CHART_TYPES]);
  const [hideHealthy, setHideHealthy] = useState(false);

  useEffect(() => {
    setLibraries([]);
    setCollections([]);
  }, [scopeKey]);

  const allMetricsSelected = SUMMARY_CHART_TYPES.every((type) => selectedMetrics.includes(type));
  const hasSelections = libraries.length > 0 || collections.length > 0 || !allMetricsSelected;

  const clearSelections = useCallback(() => {
    setLibraries([]);
    setCollections([]);
    setSelectedMetrics([...SUMMARY_CHART_TYPES]);
  }, []);

  /** Replaces the library, metric and collection selections in one step. */
  const selectUnhealthy = useCallback((selection: { libraries: string[]; metrics: SummaryChartType[]; collections: string[] }) => {
    setLibraries(selection.libraries);
    setCollections(selection.collections);
    setSelectedMetrics(selection.metrics.length ? selection.metrics : [...SUMMARY_CHART_TYPES]);
  }, []);

  return {
    libraries,
    collections,
    selectedMetrics,
    hideHealthy,
    allMetricsSelected,
    hasSelections,
    toggleLibrary: (code: string) => setLibraries((previous) => toggleListItem(previous, code)),
    toggleCollection: (code: string) => setCollections((previous) => toggleListItem(previous, code)),
    toggleMetric: (metric: SummaryChartType) =>
      setSelectedMetrics((previous) => toggleMetricSelection(previous, metric)),
    toggleHideHealthy: () => setHideHealthy((previous) => !previous),
    setHideHealthy,
    clearSelections,
    selectUnhealthy,
  };
};
