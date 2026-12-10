import { useEffect, useRef, useState } from "react";
import { Book } from "../types/types";
import {
  CoverDimensionMap,
  fetchCoverImageMetaBatch,
} from "../api/coverImageMeta";

/**
 * Resolves real cover dimensions so exports can render covers at their natural
 * aspect ratio. Results are cached for the lifetime of the screen.
 */
export const useCoverDimensions = (books: Book[] | undefined) => {
  const [coverDimensions, setCoverDimensions] = useState<CoverDimensionMap>(
    new Map(),
  );
  const [isLoadingDimensions, setIsLoadingDimensions] = useState(false);
  const requestedUrlsRef = useRef<Set<string>>(new Set());
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const pending = [
      ...new Set(
        (books ?? [])
          .map((book) => book.CoverURL)
          .filter((url): url is string => !!url),
      ),
    ].filter((url) => !requestedUrlsRef.current.has(url));

    if (pending.length === 0) return;

    pending.forEach((url) => requestedUrlsRef.current.add(url));
    setIsLoadingDimensions(true);

    (async () => {
      const resolved = await fetchCoverImageMetaBatch(pending);
      if (!isMountedRef.current) return;

      if (resolved.size > 0) {
        setCoverDimensions((prev) => new Map([...prev, ...resolved]));
      }
      setIsLoadingDimensions(false);
    })();
  }, [books]);

  return { coverDimensions, isLoadingDimensions };
};
