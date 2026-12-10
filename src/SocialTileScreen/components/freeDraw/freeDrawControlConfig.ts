import { Ionicons } from "@expo/vector-icons";

export type DrawingTool =
  | "select"
  | "brush"
  | "circle"
  | "rectangle"
  | "arrow"
  | "bucket"
  | "sticker"
  | "text"
  | "image";

export type ToolFamily = "select" | "draw" | "add";

export const FREE_DRAW_COLORS = [
  "#000000",
  "#ffffff",
  "#ef4444",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#3b82f6",
  "#a855f7",
  "#ec4899",
] as const;

export const OPACITY_OPTIONS = [0.25, 0.5, 0.75, 1] as const;
export const BACKGROUND_OPACITY_OPTIONS = [0.3, 0.6, 1] as const;

export const STROKE_SIZE_OPTIONS = [
  { label: "S", value: 3 },
  { label: "M", value: 8 },
  { label: "L", value: 16 },
  { label: "XL", value: 28 },
] as const;

export const DRAW_TOOLS: Array<{
  value: DrawingTool;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}> = [
  { value: "brush", label: "Brush", icon: "brush-outline" },
  { value: "circle", label: "Circle", icon: "ellipse-outline" },
  { value: "rectangle", label: "Rect", icon: "square-outline" },
  { value: "arrow", label: "Arrow", icon: "arrow-up-outline" },
  { value: "bucket", label: "Fill", icon: "color-fill-outline" },
];

export const ADD_TOOLS: Array<{
  value: DrawingTool;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}> = [
  { value: "sticker", label: "Sticker", icon: "happy-outline" },
  { value: "text", label: "Text", icon: "text-outline" },
  { value: "image", label: "Image", icon: "image-outline" },
];

export const familyForTool = (tool: DrawingTool): ToolFamily => {
  if (tool === "select") return "select";
  return ADD_TOOLS.some((item) => item.value === tool) ? "add" : "draw";
};