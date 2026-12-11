/**
 * Web-only: saves text as a file through a temporary object URL and <a download>.
 * Native callers should write the file and share it instead.
 */
export const downloadTextFile = (content: string, fileName: string, mimeType: string): void => {
  downloadBlob(new Blob([content], { type: mimeType }), fileName);
};

const downloadBlob = (blob: Blob, fileName: string): void => {
  if (typeof document === "undefined" || typeof URL === "undefined") {
    throw new Error("File downloads are only available in a web browser.");
  }
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.download = fileName;
  link.href = objectUrl;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoking straight away can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
};

/** Web-only: saves raw bytes (e.g. an .xlsx workbook) as a file. */
export const downloadBytesFile = (bytes: Uint8Array, fileName: string, mimeType: string): void => {
  // JSZip's bytes are typed over ArrayBufferLike; they are a plain ArrayBuffer at run time.
  downloadBlob(new Blob([bytes as BlobPart], { type: mimeType }), fileName);
};

/** Web-only: saves base64-encoded bytes (e.g. an .xlsx workbook) as a file. */
export const downloadBase64File = (base64: string, fileName: string, mimeType: string): void => {
  if (typeof atob === "undefined") {
    throw new Error("File downloads are only available in a web browser.");
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  downloadBlob(new Blob([bytes], { type: mimeType }), fileName);
};

/** A filesystem-safe file name built from free text, e.g. a crop name. */
export const toSafeFileName = (raw: string, extension: string, fallback = "export"): string => {
  const base = raw
    .trim()
    .replace(/[^a-zA-Z0-9 _-]+/g, "-")
    .replace(/\s+/g, " ")
    .replace(/-{2,}/g, "-")
    .replace(/^[-\s]+|[-\s]+$/g, "")
    .slice(0, 100);
  return `${base || fallback}.${extension}`;
};
