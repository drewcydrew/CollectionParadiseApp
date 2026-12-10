import { AspectRatio } from "../components/LayoutSelector";

export interface SocialMediaPreset {
  id: string;
  label: string;
  platform: string;
  /** Ionicons icon name */
  icon: string;
  aspectRatio: AspectRatio;
  /** Display pixel hint (not used for capture, but shown in the UI) */
  displayWidth: number;
  displayHeight: number;
  description: string;
}

export const SOCIAL_MEDIA_PRESETS: SocialMediaPreset[] = [
  {
    id: "instagram-square",
    label: "Instagram Post",
    platform: "Instagram",
    icon: "albums-outline",
    aspectRatio: "square",
    displayWidth: 1080,
    displayHeight: 1080,
    description: "1:1 · 1080 × 1080 px",
  },
  {
    id: "instagram-portrait",
    label: "Instagram Portrait",
    platform: "Instagram",
    icon: "image-outline",
    aspectRatio: "portrait",
    displayWidth: 1080,
    displayHeight: 1350,
    description: "4:5 · 1080 × 1350 px",
  },
  {
    id: "instagram-story",
    label: "Story / Reel",
    platform: "Instagram",
    icon: "phone-portrait-outline",
    aspectRatio: "portrait",
    displayWidth: 1080,
    displayHeight: 1920,
    description: "9:16 · 1080 × 1920 px",
  },
  {
    id: "twitter-post",
    label: "X / Twitter Post",
    platform: "X / Twitter",
    icon: "chatbubble-outline",
    aspectRatio: "landscape",
    displayWidth: 1200,
    displayHeight: 675,
    description: "16:9 · 1200 × 675 px",
  },
  {
    id: "facebook-post",
    label: "Facebook Post",
    platform: "Facebook",
    icon: "earth-outline",
    aspectRatio: "landscape",
    displayWidth: 1200,
    displayHeight: 630,
    description: "1.91:1 · 1200 × 630 px",
  },
  {
    id: "pinterest-pin",
    label: "Pinterest Pin",
    platform: "Pinterest",
    icon: "bookmarks-outline",
    aspectRatio: "portrait",
    displayWidth: 1000,
    displayHeight: 1500,
    description: "2:3 · 1000 × 1500 px",
  },
  {
    id: "custom-square",
    label: "Square",
    platform: "General",
    icon: "square-outline",
    aspectRatio: "square",
    displayWidth: 1080,
    displayHeight: 1080,
    description: "1:1 · General use",
  },
  {
    id: "custom-portrait",
    label: "Portrait",
    platform: "General",
    icon: "tablet-portrait-outline",
    aspectRatio: "portrait",
    displayWidth: 1080,
    displayHeight: 1440,
    description: "3:4 · General use",
  },
  {
    id: "custom-landscape",
    label: "Landscape",
    platform: "General",
    icon: "tablet-landscape-outline",
    aspectRatio: "landscape",
    displayWidth: 1440,
    displayHeight: 1080,
    description: "4:3 · General use",
  },
];

export const DEFAULT_PRESET =
  SOCIAL_MEDIA_PRESETS.find((p) => p.id === "custom-square") ??
  SOCIAL_MEDIA_PRESETS[0]; // General Square
