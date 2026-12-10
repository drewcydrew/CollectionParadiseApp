export interface CoverImageDimensions {
  width: number;
  height: number;
}

export type CoverDimensionMap = Map<string, CoverImageDimensions>;

const REQUEST_TIMEOUT_MS = 8000;
const MAX_CONCURRENT_REQUESTS = 6;

/** Only our own proxy exposes the `meta=true` JSON response. */
const isProxyCoverUrl = (url: string): boolean => url.includes("/coverimages");

/**
 * Server-measured cover dimensions. Client-side measurement is unreliable on
 * web, so the proxy's `meta=true` response is the only trusted source.
 */
export const fetchCoverImageMeta = async (
  url: string,
): Promise<CoverImageDimensions | null> => {
  if (!url || !isProxyCoverUrl(url)) return null;

  try {
    const response = await fetch(
      `${url}${url.includes("?") ? "&" : "?"}meta=true`,
      { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) },
    );
    if (!response.ok) return null;

    const meta = await response.json();
    if (!meta?.width || !meta?.height) return null;

    return { width: Number(meta.width), height: Number(meta.height) };
  } catch (error) {
    console.warn(`[coverImageMeta] Metadata fetch failed for ${url}:`, error);
    return null;
  }
};

export const fetchCoverImageMetaBatch = async (
  urls: string[],
): Promise<CoverDimensionMap> => {
  const unique = [...new Set(urls.filter(Boolean))];
  const results: CoverDimensionMap = new Map();
  let cursor = 0;

  const worker = async () => {
    while (cursor < unique.length) {
      const url = unique[cursor++];
      const dimensions = await fetchCoverImageMeta(url);
      if (dimensions) results.set(url, dimensions);
    }
  };

  await Promise.all(
    Array.from(
      { length: Math.min(MAX_CONCURRENT_REQUESTS, unique.length) },
      worker,
    ),
  );

  return results;
};
