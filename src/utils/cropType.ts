export const ACQUISITIONS_CROP_TYPE = "Acquisitions";
export const TO_ACTION_CROP_TYPE = "To Action";
export const LEGACY_SHOP_CROP_TYPE = "shop";
export const DEFAULT_CROP_TYPE = "Display";
export const OTHER_CROP_TYPE = "Other";
export const HEALTH_CROP_TYPE = "Health";

export const CROP_TYPE_OPTIONS = [
  "Weed",
  "Transfer",
  "Status",
  DEFAULT_CROP_TYPE,
  ACQUISITIONS_CROP_TYPE,
  TO_ACTION_CROP_TYPE,
  "Complete",
  HEALTH_CROP_TYPE,
] as const;

export function isLegacyShopCropType(type?: string | null): boolean {
  return (type ?? "").trim().toLowerCase() === LEGACY_SHOP_CROP_TYPE;
}

export function normalizeCropType(type?: string | null, fallback = ""): string {
  const trimmed = (type ?? "").trim();
  if (!trimmed) {
    return fallback;
  }
  if (isLegacyShopCropType(trimmed)) {
    return ACQUISITIONS_CROP_TYPE;
  }
  if (trimmed === "Find") {
    return "Status";
  }
  return trimmed;
}

export function normalizeCropTypeForGrouping(type?: string | null): string {
  return normalizeCropType(type, OTHER_CROP_TYPE);
}
