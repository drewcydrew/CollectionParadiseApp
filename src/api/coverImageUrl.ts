export const COVER_IMAGE_SIZES = ["small", "medium", "large"] as const;
export type CoverImageSize = (typeof COVER_IMAGE_SIZES)[number];

export const DEFAULT_COVER_IMAGE_SIZE: CoverImageSize = "medium";

// Hosts that are only reachable on this machine or the local network, such as
// a dataportal run with `npm run dev`. They serve plain HTTP, so an https://
// upgrade would make every request to them fail.
const LOCAL_HOST_PATTERN =
  /^(localhost|[^.]+\.localhost|127(\.\d{1,3}){3}|\[::1\]|10(\.\d{1,3}){3}|192\.168(\.\d{1,3}){2}|172\.(1[6-9]|2\d|3[01])(\.\d{1,3}){2})$/i;

/** Host of an http(s) URL, without port; parsed by hand because React Native's URL lacks `hostname`. */
const getUrlHost = (url: string): string | null => {
  const match = /^https?:\/\/(?:[^@/?#]*@)?(\[[^\]]+\]|[^/:?#]+)/i.exec(url);
  return match ? match[1] : null;
};

export const isLocalNetworkUrl = (url: string): boolean => {
  const host = getUrlHost(url);
  return host !== null && LOCAL_HOST_PATTERN.test(host);
};

/**
 * Upgrades an http:// image URL to https:// so remote images are never loaded
 * insecurely, except for local/LAN hosts, which only serve plain HTTP.
 */
export const toSecureImageUrl = <T extends string | null | undefined>(
  url: T,
): T => {
  if (!url || !/^http:/i.test(url) || isLocalNetworkUrl(url)) return url;
  return url.replace(/^http:/i, "https:") as T;
};

export const buildBarcodeCoverUrl = (
  barcode: string | null | undefined,
  baseUrl: string,
): string | undefined => {
  const trimmedBarcode = barcode?.trim();
  if (!trimmedBarcode) return undefined;

  const normalizedBaseUrl = baseUrl.replace(/\/+$/, "");
  return `${normalizedBaseUrl}/coverimagebybarcode?barcode=${encodeURIComponent(trimmedBarcode)}`;
};

export const buildProxyCoverUrl = (
  isbn: string | null | undefined,
  baseUrl: string,
  size: CoverImageSize = DEFAULT_COVER_IMAGE_SIZE,
): string | undefined => {
  if (!isbn) return undefined;

  const normalizedBaseUrl = baseUrl.replace(/\/+$/, "");
  const params = new URLSearchParams({
    isbn,
    size,
  });

  return `${normalizedBaseUrl}/coverimages?${params.toString()}`;
};

export const applyCoverImageSizeToUrl = (
  url: string | null | undefined,
  size: CoverImageSize = DEFAULT_COVER_IMAGE_SIZE,
): string | undefined => {
  if (!url) return undefined;

  // Data URLs and blob URLs are already resolved image payloads and must not be
  // mutated with a size query string. The browser treats these as complete URLs
  // in their own right, so appending ?size=... makes them invalid.
  if (/^data:|^blob:/i.test(url)) {
    return url;
  }

  const normalizedUrl = url.replace(/([?&])size=[^&]*/g, "");
  const separator = normalizedUrl.includes("?") ? "&" : "?";

  return `${normalizedUrl}${separator}size=${size}`;
};
