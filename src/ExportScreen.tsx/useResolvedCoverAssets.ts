import { useEffect, useState } from "react";
import {
  applyCoverImageSizeToUrl,
  DEFAULT_COVER_IMAGE_SIZE,
  toSecureImageUrl,
  type CoverImageSize,
} from "../api/coverImageUrl";
import { Book } from "../types/types";

const resolvedCoverAssetCache = new Map<string, Promise<string | null>>();

export const normaliseCoverUrl = (url?: string | null): string | null => {
  if (!url) return null;
  const cleaned = url.trim();
  if (!cleaned) return null;
  if (/^data:|^blob:|^(file|content|ph|assets-library):/i.test(cleaned)) {
    return null;
  }
  return toSecureImageUrl(cleaned);
};

export const readBlobAsDataUrl = async (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }
      reject(new Error("Failed to convert blob to data URL"));
    };
    reader.onerror = () =>
      reject(reader.error ?? new Error("Blob read failed"));
    reader.readAsDataURL(blob);
  });

export const resolveCoverAsset = async (
  coverUrl?: string | null,
  size: CoverImageSize = DEFAULT_COVER_IMAGE_SIZE,
): Promise<string | null> => {
  const normalisedUrl = applyCoverImageSizeToUrl(
    normaliseCoverUrl(coverUrl),
    size,
  );
  if (!normalisedUrl) return null;

  // Skip re-fetching for resolved image payloads already in data/blob form.
  if (/^data:|^blob:/i.test(normalisedUrl)) {
    return normalisedUrl;
  }

  const cached = resolvedCoverAssetCache.get(normalisedUrl);
  if (cached) {
    return cached;
  }

  const pending = (async () => {
    try {
      const response = await fetch(normalisedUrl, {
        headers: { Accept: "image/*" },
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        return normalisedUrl;
      }

      const blob = await response.blob();
      if (!blob || blob.size === 0) {
        return normalisedUrl;
      }

      return await readBlobAsDataUrl(blob);
    } catch (error) {
      console.warn(
        `[useResolvedCoverAssets] Cover fetch failed for ${normalisedUrl}:`,
        error,
      );
      return normalisedUrl;
    }
  })();

  resolvedCoverAssetCache.set(normalisedUrl, pending);
  return pending;
};

export const useResolvedCoverAssets = (
  books: Book[] | undefined,
  preferredCoverImageSize: CoverImageSize = DEFAULT_COVER_IMAGE_SIZE,
) => {
  const [resolvedCoverMap, setResolvedCoverMap] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!books) {
      setResolvedCoverMap({});
      return;
    }

    let isCancelled = false;
    const uniqueUrls = [
      ...new Set(
        books
          .map((book) =>
            applyCoverImageSizeToUrl(
              normaliseCoverUrl(book.CoverURL),
              preferredCoverImageSize,
            ),
          )
          .filter((url): url is string => !!url),
      ),
    ];

    if (uniqueUrls.length === 0) {
      setResolvedCoverMap({});
      return;
    }

    (async () => {
      const resolved = await Promise.all(
        uniqueUrls.map(async (url) => {
          const asset = await resolveCoverAsset(url, preferredCoverImageSize);
          return [url, asset ?? url] as const;
        }),
      );

      if (isCancelled) {
        return;
      }

      setResolvedCoverMap((previous) => ({
        ...previous,
        ...Object.fromEntries(resolved),
      }));
    })();

    return () => {
      isCancelled = true;
    };
  }, [books, preferredCoverImageSize]);

  return resolvedCoverMap;
};
