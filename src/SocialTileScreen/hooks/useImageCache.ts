import { useState, useCallback, useRef, useEffect } from "react";
import { Platform } from "react-native";

export interface CachedImage {
  originalUrl: string;
  localUrl: string;
  failed?: boolean;
}

export interface PreviewImageState {
  loaded: boolean;
  failed: boolean;
  error?: string;
  dimensions?: { width: number; height: number };
}

/**
 * Cover images are always served by our own `coverimages` proxy:
 *  - on web the bytes are fetched as a blob so html2canvas can read them
 *  - `&meta=true` returns authoritative server-measured dimensions
 * On native the <Image> loads the remote URL directly, so nothing is cached.
 */
export const useImageCache = () => {
  const [cachedImages, setCachedImages] = useState<Map<string, CachedImage>>(
    new Map()
  );
  const [downloadingImages, setDownloadingImages] = useState<Set<string>>(
    new Set()
  );
  const [previewImageStates, setPreviewImageStates] = useState<
    Map<string, PreviewImageState>
  >(new Map());

  const isMountedRef = useRef(true);
  const processedUrlsRef = useRef<Set<string>>(new Set());
  const inFlightUrlsRef = useRef<Set<string>>(new Set());
  const processedMetadataUrlsRef = useRef<Set<string>>(new Set());
  const blobUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
      blobUrlsRef.current.forEach((blobUrl) => URL.revokeObjectURL(blobUrl));
      blobUrlsRef.current.clear();
    };
  }, []);

  /** Web only — a blob URL is required for html2canvas to read pixel data. */
  const fetchBlobUrl = async (url: string): Promise<string | null> => {
    try {
      const response = await fetch(url, {
        mode: "cors",
        credentials: "omit",
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        console.warn(`[useImageCache] HTTP ${response.status} for: ${url}`);
        return null;
      }

      const blobUrl = URL.createObjectURL(await response.blob());
      blobUrlsRef.current.add(blobUrl);
      return blobUrl;
    } catch (error) {
      console.warn(`[useImageCache] Fetch failed for ${url}:`, error);
      return null;
    }
  };

  const downloadSelectedImages = useCallback(async (urls: string[]) => {
    if (!isMountedRef.current || Platform.OS !== "web") return;

    const uniqueUrls = [...new Set(urls)];
    const urlsToDownload = uniqueUrls.filter((url) => {
      const cached = cachedImages.get(url);
      if (cached && cached.localUrl && !cached.failed) return false;
      if (processedUrlsRef.current.has(url)) return false;
      if (inFlightUrlsRef.current.has(url)) return false;
      return true;
    });

    if (urlsToDownload.length === 0) return;

    urlsToDownload.forEach((url) => {
      processedUrlsRef.current.add(url);
      inFlightUrlsRef.current.add(url);
    });

    setDownloadingImages((prev) => new Set([...prev, ...urlsToDownload]));

    await Promise.all(
      urlsToDownload.map(async (url) => {
        const blobUrl = await fetchBlobUrl(url);
        if (!isMountedRef.current) return;

        setCachedImages((prev) =>
          new Map(prev).set(url, {
            originalUrl: url,
            localUrl: blobUrl ?? url,
            failed: blobUrl == null,
          })
        );

        setPreviewImageStates((prev) =>
          new Map(prev).set(url, {
            ...prev.get(url),
            loaded: blobUrl != null,
            failed: blobUrl == null,
            error: blobUrl != null ? undefined : "Failed to fetch image",
          })
        );

        inFlightUrlsRef.current.delete(url);

        setDownloadingImages((prev) => {
          const next = new Set(prev);
          next.delete(url);
          return next;
        });
      })
    );
  }, [cachedImages]);

  /** Records load success/failure reported by a rendered <Image>. */
  const handlePreviewImageLoad = useCallback(
    (coverUrl: string, success: boolean) => {
      if (!isMountedRef.current) return;

      setPreviewImageStates((prev) => {
        const current = prev.get(coverUrl);
        if (current?.loaded === success && current?.failed === !success) {
          return prev;
        }

        return new Map(prev).set(coverUrl, {
          loaded: success,
          failed: !success,
          error: success ? undefined : "Failed to load image",
          dimensions: current?.dimensions,
        });
      });
    },
    []
  );

  /**
   * Server-measured dimensions from `&meta=true` — the sole source of cover
   * aspect ratios, since client-side onLoad measurement is unreliable on web.
   */
  const fetchCoverMetadata = useCallback((urls: string[]) => {
    const urlsToFetch = [...new Set(urls)].filter(
      (url) => !processedMetadataUrlsRef.current.has(url)
    );
    if (urlsToFetch.length === 0) return;

    urlsToFetch.forEach((url) => processedMetadataUrlsRef.current.add(url));

    urlsToFetch.forEach(async (url) => {
      try {
        const response = await fetch(
          `${url}${url.includes("?") ? "&" : "?"}meta=true`
        );
        if (!response.ok) return;

        const meta = await response.json();
        if (!isMountedRef.current || !meta?.width || !meta?.height) return;

        setPreviewImageStates((prev) => {
          const current = prev.get(url);
          return new Map(prev).set(url, {
            loaded: current?.loaded ?? false,
            failed: current?.failed ?? false,
            dimensions: { width: meta.width, height: meta.height },
          });
        });
      } catch (error) {
        console.warn(
          `[useImageCache] Cover metadata fetch failed for ${url}:`,
          error
        );
      }
    });
  }, []);

  return {
    cachedImages,
    downloadingImages,
    previewImageStates,
    downloadSelectedImages,
    fetchCoverMetadata,
    handlePreviewImageLoad,
  };
};
