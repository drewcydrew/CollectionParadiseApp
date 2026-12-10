export type BadgeKey =
  | "status"
  | "onlyCopy"
  | "libraryAvailability"
  | "healthReasons"
  | "checkouts";

export type BadgeDisplaySize = "sm" | "md" | "lg";

export type BadgeAppearanceStyle = "solid" | "frosted" | "outline" | "tinted";

export interface BadgeConfig {
  enabled: boolean;
  size: BadgeDisplaySize;
  style: BadgeAppearanceStyle;
}

export type BadgeSettings = Record<BadgeKey, BadgeConfig>;

export const BADGE_SETTINGS_STORAGE_KEY = "userBadgeSettings";
export const LEGACY_SHOW_HEALTH_REASONS_STORAGE_KEY = "userShowHealthReasons";

export const BADGE_SIZE_OPTIONS: readonly {
  value: BadgeDisplaySize;
  label: string;
}[] = [
  { value: "sm", label: "S" },
  { value: "md", label: "M" },
  { value: "lg", label: "L" },
];

export const BADGE_STYLE_OPTIONS: readonly {
  value: BadgeAppearanceStyle;
  label: string;
}[] = [
  { value: "solid", label: "Solid" },
  { value: "frosted", label: "Frosted" },
  { value: "outline", label: "Outline" },
  { value: "tinted", label: "Tinted" },
];

const VALID_SIZES = new Set<BadgeDisplaySize>(["sm", "md", "lg"]);
const VALID_STYLES = new Set<BadgeAppearanceStyle>([
  "solid",
  "frosted",
  "outline",
  "tinted",
]);

export const DEFAULT_BADGE_SETTINGS: BadgeSettings = {
  status: { enabled: true, size: "md", style: "frosted" },
  onlyCopy: { enabled: true, size: "md", style: "solid" },
  libraryAvailability: { enabled: true, size: "md", style: "solid" },
  healthReasons: { enabled: true, size: "md", style: "outline" },
  checkouts: { enabled: false, size: "md", style: "solid" },
};

export const BADGE_OPTIONS: readonly {
  key: BadgeKey;
  label: string;
  description: string;
}[] = [
  {
    key: "status",
    label: "Status",
    description: "Item status such as ON-LOAN or LOST-ASSUM.",
  },
  {
    key: "onlyCopy",
    label: "Final copy",
    description: "Flags titles with only one copy left across libraries.",
  },
  {
    key: "libraryAvailability",
    label: "Library availability",
    description: "Available and total copies at each library.",
  },
  {
    key: "healthReasons",
    label: "Health reasons",
    description: "Labels such as GRUBBY or OLD showing why an item was added.",
  },
  {
    key: "checkouts",
    label: "Checkouts",
    description: "Number of checkouts in the last 24 months.",
  },
];

/**
 * Tolerantly parses stored settings.
 * Supports both legacy boolean values (`{ status: false }`) and per-badge config objects.
 */
export const normaliseBadgeSettings = (raw: unknown): BadgeSettings => {
  const source =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const settings: BadgeSettings = {
    status: { ...DEFAULT_BADGE_SETTINGS.status },
    onlyCopy: { ...DEFAULT_BADGE_SETTINGS.onlyCopy },
    libraryAvailability: { ...DEFAULT_BADGE_SETTINGS.libraryAvailability },
    healthReasons: { ...DEFAULT_BADGE_SETTINGS.healthReasons },
    checkouts: { ...DEFAULT_BADGE_SETTINGS.checkouts },
  };

  (Object.keys(settings) as BadgeKey[]).forEach((key) => {
    const entry = source[key];
    if (typeof entry === "boolean") {
      settings[key].enabled = entry;
      return;
    }
    if (entry && typeof entry === "object") {
      const candidate = entry as Record<string, unknown>;
      if (typeof candidate.enabled === "boolean") {
        settings[key].enabled = candidate.enabled;
      }
      if (VALID_SIZES.has(candidate.size as BadgeDisplaySize)) {
        settings[key].size = candidate.size as BadgeDisplaySize;
      }
      if (VALID_STYLES.has(candidate.style as BadgeAppearanceStyle)) {
        settings[key].style = candidate.style as BadgeAppearanceStyle;
      }
    }
  });

  return settings;
};
