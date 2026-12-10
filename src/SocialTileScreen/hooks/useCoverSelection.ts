import { useState, useMemo, useCallback, useEffect } from 'react';
import { Book } from '../../types/types';
import {
  buildProxyCoverUrl,
  applyCoverImageSizeToUrl,
  type CoverImageSize,
} from '../../api/coverImageUrl';

/**
 * Hook to manage cover selection with optimized extraction
 * Replaces O(n²) logic with Set-based deduplication
 */
export const useCoverSelection = (
  books: Book[],
  maxCovers: number = 24,
  serverlessUrl: string = '',
  preferredCoverImageSize: CoverImageSize = 'medium',
) => {
  const [selectedCovers, setSelectedCovers] = useState<string[]>([]);
  const [availableCovers, setAvailableCovers] = useState<string[]>([]);

  // Extract unique covers from books, preferring the coverimages proxy so every
  // cover shares one URL shape (and therefore supports the &meta=true endpoint).
  useEffect(() => {
    if (!books || books.length === 0) {
      setAvailableCovers([]);
      return;
    }

    const seen = new Set<string>();
    const uniqueCovers: string[] = [];

    for (const book of books) {
      const proxied = serverlessUrl
        ? buildProxyCoverUrl(
            book.openLibraryData?.Item_isbn,
            serverlessUrl,
            preferredCoverImageSize,
          )
        : undefined;
      const url =
        proxied ??
        applyCoverImageSizeToUrl(book.CoverURL?.trim(), preferredCoverImageSize);
      if (!url) continue;

      if (!seen.has(url)) {
        seen.add(url);
        uniqueCovers.push(url);
      }
    }

    setAvailableCovers(uniqueCovers);
  }, [books, serverlessUrl, preferredCoverImageSize]);

  // Auto-select covers when available covers change (separate effect)
  useEffect(() => {
    if (selectedCovers.length === 0 && availableCovers.length > 0) {
      const autoSelectCount = Math.min(maxCovers, availableCovers.length);
      setSelectedCovers(availableCovers.slice(0, autoSelectCount));
    }
  }, [availableCovers, maxCovers]);

  // Toggle cover selection
  const toggleCover = useCallback((coverUrl: string) => {
    setSelectedCovers((prev) => {
      if (prev.includes(coverUrl)) {
        // Deselect
        return prev.filter((url) => url !== coverUrl);
      } else {
        // Select only if under limit
        if (prev.length < maxCovers) {
          return [...prev, coverUrl];
        }
        return prev;
      }
    });
  }, [maxCovers]);

  // Select all covers (up to max)
  const selectAll = useCallback(() => {
    const toSelect = availableCovers.slice(0, maxCovers);
    setSelectedCovers(toSelect);
  }, [availableCovers, maxCovers]);

  // Deselect all covers
  const deselectAll = useCallback(() => {
    setSelectedCovers([]);
  }, []);

  // Select random N covers
  const selectRandom = useCallback((count: number) => {
    const shuffled = [...availableCovers].sort(() => Math.random() - 0.5);
    const toSelect = shuffled.slice(0, Math.min(count, maxCovers));
    setSelectedCovers(toSelect);
  }, [availableCovers, maxCovers]);

  // Manually set selected covers (with validation)
  const setCovers = useCallback((covers: string[]) => {
    const validCovers = covers.filter(url => availableCovers.includes(url));
    const limited = validCovers.slice(0, maxCovers);
    setSelectedCovers(limited);
  }, [availableCovers, maxCovers]);

  // Check if at limit
  const isAtLimit = useMemo(() => {
    return selectedCovers.length >= maxCovers;
  }, [selectedCovers.length, maxCovers]);

  // Check if cover is selected
  const isCoverSelected = useCallback((coverUrl: string) => {
    return selectedCovers.includes(coverUrl);
  }, [selectedCovers]);

  return {
    selectedCovers,
    availableCovers,
    toggleCover,
    selectAll,
    deselectAll,
    selectRandom,
    setCovers,
    isAtLimit,
    isCoverSelected,
    selectedCount: selectedCovers.length,
    availableCount: availableCovers.length,
  };
};
