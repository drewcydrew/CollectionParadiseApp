import React, { useState } from "react";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SvgXml } from "react-native-svg";
import Chip from "../../components/Chip";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { BORDER_RADIUS, SPACING, TYPOGRAPHY } from "../DesignSystem";
import {
  SVG_BOOKLOVERS_STICKER_LIST,
  SVG_BOOKS_STICKER_LIST,
  SVG_CUSTOM_STICKER_LIST,
  SVG_LIBRARY_STICKER_LIST,
  SVG_READING_STICKER_LIST,
  SVG_STICKER_ASSETS,
  SvgStickerEntry,
} from "../constants/svgStickerAssets";
import { BUILTIN_ICONS } from "../utils/iconAssets";
import { PortableImageSource } from "../utils/canvasObjectTypes";
import PropertySection from "./freeDraw/PropertySection";

type Category =
  "logos" | "reading" | "library" | "booklovers" | "books" | "custom";

const CATEGORIES: Array<{ key: Category; label: string }> = [
  { key: "logos", label: "Logos" },
  { key: "reading", label: "Reading" },
  { key: "library", label: "Library" },
  { key: "booklovers", label: "Book lovers" },
  { key: "books", label: "Books" },
  { key: "custom", label: "Custom" },
];

const SVG_LISTS: Record<Exclude<Category, "logos">, SvgStickerEntry[]> = {
  reading: SVG_READING_STICKER_LIST,
  library: SVG_LIBRARY_STICKER_LIST,
  booklovers: SVG_BOOKLOVERS_STICKER_LIST,
  books: SVG_BOOKS_STICKER_LIST,
  custom: SVG_CUSTOM_STICKER_LIST,
};

interface FreeDrawImagePaletteProps {
  onAdd: (source: PortableImageSource, aspectRatio: number) => void;
}

const FreeDrawImagePalette: React.FC<FreeDrawImagePaletteProps> = ({
  onAdd,
}) => {
  const { colours } = useTheme();
  const s = styles(colours);
  const [category, setCategory] = useState<Category>("logos");

  return (
    <View style={s.panel}>
      <PropertySection title="Asset">
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={s.row}>
            {CATEGORIES.map((item) => (
              <Chip
                key={item.key}
                label={item.label}
                selected={category === item.key}
                tone="primary"
                size="sm"
                onPress={() => setCategory(item.key)}
                accessibilityRole="tab"
              />
            ))}
          </View>
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={s.row}>
            {category === "logos"
              ? BUILTIN_ICONS.map((icon) => (
                  <TouchableOpacity
                    key={icon.key}
                    style={s.item}
                    onPress={() =>
                      onAdd(
                        { kind: "builtin", key: icon.key },
                        icon.aspectRatio,
                      )
                    }
                  >
                    <Image
                      source={icon.asset}
                      style={s.preview}
                      resizeMode="contain"
                    />
                    <Text style={s.itemLabel} numberOfLines={1}>
                      {icon.label}
                    </Text>
                  </TouchableOpacity>
                ))
              : SVG_LISTS[category].map((item) => (
                  <TouchableOpacity
                    key={item.key}
                    style={s.item}
                    onPress={() => onAdd({ kind: "svg", key: item.key }, 1)}
                  >
                    <SvgXml
                      xml={SVG_STICKER_ASSETS[item.key] ?? ""}
                      width={42}
                      height={42}
                    />
                    <Text style={s.itemLabel} numberOfLines={1}>
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                ))}
          </View>
        </ScrollView>
      </PropertySection>
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    panel: {},
    row: { flexDirection: "row", gap: SPACING.xs, alignItems: "center" },
    item: {
      width: 76,
      height: 72,
      alignItems: "center",
      justifyContent: "center",
      padding: 4,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: BORDER_RADIUS.small,
      backgroundColor: colours.background,
    },
    preview: { width: 44, height: 42 },
    itemLabel: {
      width: "100%",
      marginTop: 2,
      textAlign: "center",
      fontSize: 9,
      color: colours.text,
    },
  });

export default FreeDrawImagePalette;
