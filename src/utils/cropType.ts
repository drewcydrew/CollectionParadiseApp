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

/** Ionicons glyph name for each crop type (kept as a string to avoid importing UI code here). */
const CROP_TYPE_ICONS: Record<string, string> = {
  Weed: "leaf-outline",
  Status: "search-outline",
  Transfer: "swap-horizontal-outline",
  Display: "easel-outline",
  [ACQUISITIONS_CROP_TYPE]: "bag-handle-outline",
  [TO_ACTION_CROP_TYPE]: "square-outline",
  Complete: "checkbox-outline",
  [HEALTH_CROP_TYPE]: "heart-outline",
  [OTHER_CROP_TYPE]: "apps-outline",
};

/** Icon for a crop type; unknown types use the "Other" icon. */
export function getCropTypeIcon(type?: string | null): string {
  return (
    CROP_TYPE_ICONS[normalizeCropTypeForGrouping(type)] ??
    CROP_TYPE_ICONS[OTHER_CROP_TYPE]
  );
}
