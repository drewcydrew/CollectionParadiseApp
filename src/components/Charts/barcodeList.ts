export const unpackBarcodes = (raw: unknown): string[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((barcode) => String(barcode ?? "").trim())
    .filter((barcode) => barcode.length > 0);
};
