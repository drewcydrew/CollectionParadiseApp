import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StyleProp,
  ViewStyle,
} from "react-native";
import { SvgXml } from "react-native-svg";
import Chip from "../../components/Chip";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { SPACING, TYPOGRAPHY, BORDER_RADIUS } from "../DesignSystem";
import {
  DRAWING_STICKER_CATEGORIES,
  DrawingStickerCategoryKey,
} from "../constants/stickerDefinitions";
import {
  SVG_STICKER_ASSETS,
  SVG_READING_STICKER_LIST,
  SVG_LIBRARY_STICKER_LIST,
  SVG_BOOKLOVERS_STICKER_LIST,
  SVG_BOOKS_STICKER_LIST,
  SVG_CUSTOM_STICKER_LIST,
} from "../constants/svgStickerAssets";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface StickerPickerContentProps {
  selectedSticker: string;
  onSelectSticker: (sticker: string) => void;
  /** Renders tabs and stickers as single scrolling rows instead of wrapping grids. */
  compact?: boolean;
}

// ─── Category key order ───────────────────────────────────────────────────────

const CATEGORY_KEYS = Object.keys(
  DRAWING_STICKER_CATEGORIES,
) as DrawingStickerCategoryKey[];

const READING_TAB_KEY = "reading" as const;
const LIBRARY_TAB_KEY = "library" as const;
const BOOKLOVERS_TAB_KEY = "booklovers" as const;
const BOOKS_TAB_KEY = "books" as const;
const CUSTOM_TAB_KEY = "custom" as const;

// ─── Component ────────────────────────────────────────────────────────────────

const StickerPickerContent: React.FC<StickerPickerContentProps> = ({
  selectedSticker,
  onSelectSticker,
  compact = false,
}) => {
  const { colours } = useTheme();
  const s = styles(colours);

  const [activeTab, setActiveTab] = useState<
    | DrawingStickerCategoryKey
    | typeof READING_TAB_KEY
    | typeof LIBRARY_TAB_KEY
    | typeof BOOKLOVERS_TAB_KEY
    | typeof BOOKS_TAB_KEY
    | typeof CUSTOM_TAB_KEY
  >(CATEGORY_KEYS[0]);

  const isReadingTab = activeTab === READING_TAB_KEY;
  const isLibraryTab = activeTab === LIBRARY_TAB_KEY;
  const isBookloversTab = activeTab === BOOKLOVERS_TAB_KEY;
  const isBooksTab = activeTab === BOOKS_TAB_KEY;
  const isCustomTab = activeTab === CUSTOM_TAB_KEY;
  const isSvgTab =
    isReadingTab ||
    isLibraryTab ||
    isBookloversTab ||
    isBooksTab ||
    isCustomTab;
  const currentStickers = isSvgTab
    ? []
    : DRAWING_STICKER_CATEGORIES[activeTab as DrawingStickerCategoryKey]
        .stickers;

  const renderList = (
    wrapStyle: StyleProp<ViewStyle>,
    children: React.ReactNode,
  ) =>
    compact ? (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={s.list}
        contentContainerStyle={s.compactRow}
      >
        {children}
      </ScrollView>
    ) : (
      <ScrollView style={s.list} nestedScrollEnabled>
        <View style={wrapStyle}>{children}</View>
      </ScrollView>
    );

  const tabs = (
    <>
      {CATEGORY_KEYS.map((key) => {
        const cat = DRAWING_STICKER_CATEGORIES[key];
        const isActive = key === activeTab;
        return (
          <Chip
            key={key}
            label={cat.label}
            selected={isActive}
            tone="primary"
            size="sm"
            onPress={() => setActiveTab(key)}
            accessibilityRole="tab"
          />
        );
      })}
      <Chip
        label="Reading"
        selected={isReadingTab}
        tone="primary"
        size="sm"
        onPress={() => setActiveTab(READING_TAB_KEY)}
        accessibilityRole="tab"
      />
      <Chip
        label="Library"
        selected={isLibraryTab}
        tone="primary"
        size="sm"
        onPress={() => setActiveTab(LIBRARY_TAB_KEY)}
        accessibilityRole="tab"
      />
      <Chip
        label="Booklovers"
        selected={isBookloversTab}
        tone="primary"
        size="sm"
        onPress={() => setActiveTab(BOOKLOVERS_TAB_KEY)}
        accessibilityRole="tab"
      />
      <Chip
        label="Books"
        selected={isBooksTab}
        tone="primary"
        size="sm"
        onPress={() => setActiveTab(BOOKS_TAB_KEY)}
        accessibilityRole="tab"
      />
      <Chip
        label="Custom"
        selected={isCustomTab}
        tone="primary"
        size="sm"
        onPress={() => setActiveTab(CUSTOM_TAB_KEY)}
        accessibilityRole="tab"
      />
    </>
  );

  return (
    <View style={[s.container, compact && s.containerCompact]}>
      {/* Category tabs */}
      {compact ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={s.tabScroll}
          contentContainerStyle={[s.tabBar, s.tabBarCompact]}
        >
          {tabs}
        </ScrollView>
      ) : (
        <View style={s.tabBar}>{tabs}</View>
      )}

      {/* Sticker grid — emoji */}
      {!isSvgTab &&
        renderList(
          s.gridWrap,
          currentStickers.map((item, idx) => (
            <TouchableOpacity
              key={`${activeTab}-${item}-${idx}`}
              style={[
                s.stickerItem,
                selectedSticker === item && s.stickerItemActive,
              ]}
              onPress={() => onSelectSticker(item)}
            >
              <Text style={s.stickerText}>{item}</Text>
            </TouchableOpacity>
          )),
        )}

      {/* Reading stickers grid */}
      {isReadingTab &&
        renderList(
          s.svgGridWrap,
          SVG_READING_STICKER_LIST.map((item) => {
            const svgValue = `svg:${item.key}`;
            const isSelected = selectedSticker === svgValue;
            return (
              <TouchableOpacity
                key={item.key}
                style={[s.svgItem, isSelected && s.stickerItemActive]}
                onPress={() => onSelectSticker(svgValue)}
              >
                <SvgXml
                  xml={SVG_STICKER_ASSETS[item.key] ?? ""}
                  width={48}
                  height={48}
                />
                <Text style={s.svgLabel}>{item.label}</Text>
              </TouchableOpacity>
            );
          }),
        )}

      {/* Library stickers grid */}
      {isLibraryTab &&
        renderList(
          s.svgGridWrap,
          SVG_LIBRARY_STICKER_LIST.map((item) => {
            const svgValue = `svg:${item.key}`;
            const isSelected = selectedSticker === svgValue;
            return (
              <TouchableOpacity
                key={item.key}
                style={[s.svgItem, isSelected && s.stickerItemActive]}
                onPress={() => onSelectSticker(svgValue)}
              >
                <SvgXml
                  xml={SVG_STICKER_ASSETS[item.key] ?? ""}
                  width={48}
                  height={48}
                />
                <Text style={s.svgLabel}>{item.label}</Text>
              </TouchableOpacity>
            );
          }),
        )}

      {/* Booklovers stickers grid */}
      {isBookloversTab &&
        renderList(
          s.svgGridWrap,
          SVG_BOOKLOVERS_STICKER_LIST.map((item) => {
            const svgValue = `svg:${item.key}`;
            const isSelected = selectedSticker === svgValue;
            return (
              <TouchableOpacity
                key={item.key}
                style={[s.svgItem, isSelected && s.stickerItemActive]}
                onPress={() => onSelectSticker(svgValue)}
              >
                <SvgXml
                  xml={SVG_STICKER_ASSETS[item.key] ?? ""}
                  width={48}
                  height={48}
                />
                <Text style={s.svgLabel}>{item.label}</Text>
              </TouchableOpacity>
            );
          }),
        )}

      {/* Books stickers grid */}
      {isBooksTab &&
        renderList(
          s.svgGridWrap,
          SVG_BOOKS_STICKER_LIST.map((item) => {
            const svgValue = `svg:${item.key}`;
            const isSelected = selectedSticker === svgValue;
            return (
              <TouchableOpacity
                key={item.key}
                style={[s.svgItem, isSelected && s.stickerItemActive]}
                onPress={() => onSelectSticker(svgValue)}
              >
                <SvgXml
                  xml={SVG_STICKER_ASSETS[item.key] ?? ""}
                  width={48}
                  height={48}
                />
                <Text style={s.svgLabel}>{item.label}</Text>
              </TouchableOpacity>
            );
          }),
        )}

      {/* Custom stickers grid */}
      {isCustomTab &&
        renderList(
          s.svgGridWrap,
          SVG_CUSTOM_STICKER_LIST.map((item) => {
            const svgValue = `svg:${item.key}`;
            const isSelected = selectedSticker === svgValue;
            return (
              <TouchableOpacity
                key={item.key}
                style={[s.svgItem, isSelected && s.stickerItemActive]}
                onPress={() => onSelectSticker(svgValue)}
              >
                <SvgXml
                  xml={SVG_STICKER_ASSETS[item.key] ?? ""}
                  width={48}
                  height={48}
                />
                <Text style={s.svgLabel}>{item.label}</Text>
              </TouchableOpacity>
            );
          }),
        )}
    </View>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      borderTopWidth: 1,
      borderTopColor: colours.border,
      maxHeight: 280,
    },
    containerCompact: {
      borderTopWidth: 0,
      maxHeight: undefined,
    },
    list: {
      flexGrow: 0,
      maxHeight: 200,
    },
    compactRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: SPACING.xs,
      gap: SPACING.xs,
    },
    tabScroll: {
      flexGrow: 0,
    },
    tabBarCompact: {
      flexWrap: "nowrap",
      borderBottomWidth: 0,
    },
    gridWrap: {
      flexDirection: "row",
      flexWrap: "wrap",
      padding: SPACING.sm,
    },
    svgGridWrap: {
      flexDirection: "row",
      flexWrap: "wrap",
      padding: SPACING.sm,
    },
    // ── Tab bar ──────────────────────────────────────────────────────────────
    tabBar: {
      flexDirection: "row",
      flexWrap: "wrap",
      paddingHorizontal: SPACING.sm,
      paddingVertical: SPACING.xs,
      gap: SPACING.xs,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    // ── Sticker grid ─────────────────────────────────────────────────────────
    grid: {
      padding: SPACING.sm,
    },
    stickerItem: {
      width: 42,
      height: 42,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: BORDER_RADIUS.small,
      borderWidth: 1.5,
      borderColor: "transparent",
      margin: 2,
    },
    stickerItemActive: {
      borderColor: colours.primary,
      backgroundColor: colours.primary + "20",
    },
    stickerText: {
      fontSize: 22,
    },
    // ── SVG icon grid ─────────────────────────────────────────────────────────
    svgItem: {
      width: 72,
      height: 80,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: BORDER_RADIUS.small,
      borderWidth: 1.5,
      borderColor: "transparent",
      margin: 4,
      padding: 4,
    },
    svgLabel: {
      fontSize: 10,
      color: colours.idleText ?? colours.text,
      marginTop: 2,
      textAlign: "center",
    },
  });

export default StickerPickerContent;
