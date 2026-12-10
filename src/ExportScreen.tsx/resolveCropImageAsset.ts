import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import { normaliseCoverUrl, readBlobAsDataUrl } from "./useResolvedCoverAssets";

const MIME_BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

/** Local schemes that expo-file-system can read directly — downloadAsync rejects these. */
const LOCAL_URI_PATTERN = /^(file|content|ph|assets-library):/i;

const mimeTypeForUri = (uri: string): string => {
  const withoutQuery = uri.split("?")[0];
  const extension = withoutQuery.split(".").pop()?.toLowerCase();
  return (extension && MIME_BY_EXTENSION[extension]) || "image/jpeg";
};

/**
 * Convert a crop image URI into a self-contained `data:` URI for embedding in exports.
 *
 * Returns null when the image cannot be read (e.g. a cross-origin fetch blocked by CORS on
 * web). Callers are expected to fall back to referencing the original URL.
 */
export const resolveCropImageDataUri = async (
  uri?: string | null,
): Promise<string | null> => {
  const normalisedUri = normaliseCoverUrl(uri);
  if (!normalisedUri) return null;

  if (normalisedUri.startsWith("data:")) {
    return normalisedUri;
  }

  const mimeType = mimeTypeForUri(normalisedUri);

  try {
    if (LOCAL_URI_PATTERN.test(normalisedUri)) {
      // downloadAsync is an HTTP downloader and rejects these schemes on Android.
      if (Platform.OS === "web") return null;
      const base64 = await FileSystem.readAsStringAsync(normalisedUri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      return `data:${mimeType};base64,${base64}`;
    }

    if (Platform.OS === "web") {
      const response = await fetch(normalisedUri, {
        headers: { Accept: "image/*" },
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        throw new Error(`Request failed: ${response.status}`);
      }
      return await readBlobAsDataUrl(await response.blob());
    }

    const tempUri = `${FileSystem.cacheDirectory}crop_image_${Date.now()}`;
    try {
      await FileSystem.downloadAsync(normalisedUri, tempUri);
      const base64 = await FileSystem.readAsStringAsync(tempUri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      return `data:${mimeType};base64,${base64}`;
    } finally {
      FileSystem.deleteAsync(tempUri, { idempotent: true }).catch(() => {});
    }
  } catch (error) {
    console.warn(
      `[resolveCropImageDataUri] Could not embed crop image ${normalisedUri}:`,
      error,
    );
    return null;
  }
};
