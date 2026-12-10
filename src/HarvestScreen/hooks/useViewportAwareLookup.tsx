import { useState, useEffect, useRef } from "react";
import {
  useBookAvailabilityLookup,
  BookAvailabilityResult,
} from "./useBookAvailabilityLookup";

/**
 * Debounced wrapper for availability lookups
 * Delays API calls to prevent hundreds of concurrent requests on initial render
 * Items that are quickly scrolled past won't trigger lookups
 *
 * This greatly improves performance when switching to gallery/list view modes
 * by only loading data for items that remain visible after mount
 */
export function useViewportAwareLookup(
  author?: string,
  title?: string,
  collection?: string,
  delay: number = 300, // 300ms delay before triggering lookup
) {
  const [shouldLoad, setShouldLoad] = useState(false);
  const hasLoadedRef = useRef(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    // If already loaded, don't re-trigger
    if (hasLoadedRef.current) return;

    // If no params, don't load
    if (!author && !title && !collection) {
      setShouldLoad(false);
      return;
    }

    // Clear any existing timeout
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    // Set a new timeout to trigger load after delay
    timeoutRef.current = setTimeout(() => {
      setShouldLoad(true);
      hasLoadedRef.current = true;
    }, delay);

    // Cleanup on unmount or param change
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [author, title, collection, delay]);

  // Call the actual lookup hook, but only if we should load
  const { loading, error, result } = useBookAvailabilityLookup(
    shouldLoad ? author : undefined,
    shouldLoad ? title : undefined,
    shouldLoad ? collection : undefined,
  );

  return {
    loading: shouldLoad ? loading : false,
    error,
    result,
    deferred: !shouldLoad, // True if we're still waiting to start the lookup
  };
}
