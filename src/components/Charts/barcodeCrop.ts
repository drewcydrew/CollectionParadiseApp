import type { Book } from "../../types/types";

export type BarcodeCropDependencies<Crop> = {
  hydrate: (barcodes: string[]) => Promise<Book[]>;
  prepare: (books: Book[]) => Promise<Book[]>;
  checkContext: () => void;
  onSaving: () => void;
  create: (books: Book[]) => Promise<Crop>;
};

export type CropBarcodeMode = "all" | "onePerTitle";

export type TitleBarcodes = {
  category: string;
  itemBarcodes: string[];
  /** Why the row's items are exported, for the spreadsheet's Reason column. */
  reason?: string;
};

/** Barcode to its row's reason; the first row wins when a barcode appears in several. */
export const reasonsByBarcode = (titles: TitleBarcodes[]): Record<string, string> => {
  const reasons: Record<string, string> = {};
  for (const { itemBarcodes, reason } of titles) {
    if (!reason) continue;
    for (const barcode of itemBarcodes) {
      const key = barcode.trim();
      if (key && !(key in reasons)) reasons[key] = reason;
    }
  }
  return reasons;
};

export const selectCropBarcodes = (titles: TitleBarcodes[], mode: CropBarcodeMode): string[] => {
  if (mode === "onePerTitle") {
    return titles
      .map(({ itemBarcodes }) => itemBarcodes.find((barcode) => barcode.trim() !== ""))
      .filter((barcode): barcode is string => barcode !== undefined);
  }
  return titles.reduce<string[]>((all, { itemBarcodes }) => all.concat(itemBarcodes), []);
};

export const selectBarcodesForCrop = (barcodes: string[], maxBarcodes: number): string[] => {
  const unique = Array.from(new Set(barcodes.map((barcode) => barcode.trim()).filter(Boolean)));
  if (unique.length === 0) {
    throw new Error("There are no barcodes to make a crop from.");
  }
  if (unique.length > maxBarcodes) {
    throw new Error(
      `The selection has ${unique.length} barcodes, more than the ${maxBarcodes} that can be fetched at once.`,
    );
  }
  return unique;
};

export const countMissingBarcodes = (requested: string[], books: Book[]): number => {
  const found = new Set(
    books.map((book) => book.humeLibraryData?.item_barcode?.trim()).filter(Boolean),
  );
  return requested.filter((barcode) => !found.has(barcode)).length;
};

export const createBarcodeCrop = async <Crop>(
  barcodes: string[],
  maxBarcodes: number,
  dependencies: BarcodeCropDependencies<Crop>,
): Promise<{ crop: Crop; missingCount: number }> => {
  const requested = selectBarcodesForCrop(barcodes, maxBarcodes);
  const books = await dependencies.hydrate(requested);
  if (books.length === 0) {
    throw new Error("None of these barcodes were found, so no crop was created.");
  }
  const missingCount = countMissingBarcodes(requested, books);
  const prepared = await dependencies.prepare(books);
  dependencies.checkContext();
  dependencies.onSaving();
  const crop = await dependencies.create(prepared);
  return { crop, missingCount };
};
