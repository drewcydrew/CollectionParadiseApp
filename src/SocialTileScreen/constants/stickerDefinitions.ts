// ─── Drawing sticker categories ───────────────────────────────────────────────
//
// Curated emoji sets for the Social Tile Step 6 (Free Draw) sticker tool.
// Organised into visually-exciting thematic groups so the picker modal can
// display a category tab bar rather than one undifferentiated flat list.
//
// NOTE: The GenerateCoverScreen has its own StickerDefinitions.ts — this file
// is intentionally scoped to SocialTileScreen only.

export interface DrawingStickerCategory {
  label: string;
  icon: string; // single emoji used as the tab icon
  stickers: string[];
}

export type DrawingStickerCategoryKey =
  | "expressions"
  | "art"
  | "nature"
  | "cosmos"
  | "animals"
  | "cozy";

export const DRAWING_STICKER_CATEGORIES: Record<
  DrawingStickerCategoryKey,
  DrawingStickerCategory
> = {
  expressions: {
    label: "Expressions",
    icon: "🤩",
    stickers: [
      "🤯", "😍", "🥳", "🫶", "😤", "🫠", "🥸", "😂",
      "🤩", "🫣", "😱", "🤪", "🥹", "🫡", "😈", "🤡",
      "🥲", "😭", "🤬", "😏", "🧐", "🤓", "😎", "🫥",
      "🤤", "🤑", "😋", "🤗", "🤫", "😶‍🌫️", "😮‍💨", "🥶",
    ],
  },
  art: {
    label: "Art",
    icon: "🎨",
    stickers: [
      "🎨", "✍️", "🎭", "🎬", "🎵", "💃", "🎤", "🖌️",
      "🎶", "🎸", "🎹", "🎺", "🎻", "🪗", "🎷", "🥁",
      "🎪", "🎠", "🎡", "🎢", "🎯", "🎲", "♟️", "🃏",
      "🪩", "🕺", "🎭", "🎞️", "📸", "🎥", "🪄", "✨",
    ],
  },
  nature: {
    label: "Nature",
    icon: "🌸",
    stickers: [
      "🌸", "🦋", "🌈", "🌊", "🌙", "🍂", "🌺", "🌿",
      "🍀", "🌻", "🌹", "🌷", "🌼", "🍁", "🌾", "🎋",
      "🍄", "🌵", "🌴", "🌲", "🌳", "🌱", "🪷", "🪻",
      "💧", "❄️", "🌬️", "⛈️", "🌤️", "🌅", "🌄", "🏔️",
    ],
  },
  cosmos: {
    label: "Cosmos",
    icon: "⭐",
    stickers: [
      "⭐", "🌟", "💫", "🪐", "🔮", "☄️", "🌌", "🌠",
      "🛸", "🚀", "👽", "🌙", "🌛", "🌜", "🌝", "🌚",
      "🌞", "🌍", "🌎", "🌏", "🪨", "🌑", "🔭", "🛰️",
      "💥", "✨", "🌈", "⚡", "🎆", "🎇", "🧨", "🪄",
    ],
  },
  animals: {
    label: "Animals",
    icon: "🦊",
    stickers: [
      "🦊", "🐱", "🦄", "🐉", "🦚", "🐼", "🦁", "🐺",
      "🦜", "🦋", "🦢", "🦩", "🐦‍🔥", "🐸", "🦔", "🦦",
      "🐨", "🐯", "🦝", "🦙", "🐧", "🦅", "🦉", "🦇",
      "🐠", "🦈", "🐙", "🦑", "🌸", "🪲", "🐝", "🦋",
    ],
  },
  cozy: {
    label: "Cozy",
    icon: "☕",
    stickers: [
      "☕", "📚", "🍵", "🧋", "🕯️", "🛋️", "📖", "🍪",
      "🧣", "🧸", "🪴", "🧩", "🎁", "🎀", "🫖", "🍫",
      "🥐", "🧇", "🍩", "🎂", "🧁", "🍰", "🫙", "🍯",
      "📝", "✒️", "🖊️", "📌", "📎", "🗒️", "🌿", "🪑",
    ],
  },
};

// ─── Flat list used by FlatList grids that don't need category grouping ───────
export const ALL_DRAWING_STICKERS: string[] = Object.values(
  DRAWING_STICKER_CATEGORIES,
).flatMap((cat) => cat.stickers);

// ─── Quick-access stickers shown in the toolbar row before "More" ─────────────
// One visually distinctive pick from each category.
export const QUICK_DRAWING_STICKERS: string[] = [
  "🎨", // art
  "🦋", // nature / animals
  "🌈", // nature
  "⭐", // cosmos
  "🥳", // expressions
  "🌸", // nature
  "🔥", // energy
  "✨", // cosmos
];
