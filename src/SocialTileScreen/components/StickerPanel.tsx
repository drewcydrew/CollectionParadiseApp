import React, { useState } from "react";
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";

export interface Sticker {
  id: string;
  type: "emoji" | "icon" | "shape";
  content: string; // emoji character or icon name
  x: number;
  y: number;
  size: number;
  rotation: number;
  color?: string; // for icons and shapes
}

interface StickerPanelProps {
  stickers: Sticker[];
  onAddSticker: (sticker: Omit<Sticker, "x" | "y">) => void;
  onRemoveSticker: (stickerId: string) => void;
  onClearAllStickers: () => void;
  selectedStickerId?: string;
  onSelectSticker: (stickerId: string | undefined) => void;
}

const StickerPanel: React.FC<StickerPanelProps> = ({
  stickers,
  onAddSticker,
  onRemoveSticker,
  onClearAllStickers,
  selectedStickerId,
  onSelectSticker,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const [activeCategory, setActiveCategory] = useState<
    "emoji" | "icons" | "shapes"
  >("emoji");

  // Emoji categories - FIXED: Remove duplicates
  const emojiCategories = {
    faces: [
      "😀",
      "😃",
      "😄",
      "😁",
      "😆",
      "😅",
      "😂",
      "🤣",
      "😊",
      "😇",
      "🙂",
      "🙃",
      "😉",
      "😌",
      "😍",
      "🥰",
      "😘",
      "😗",
      "😙",
      "😚",
      "😋",
      "😛",
      "😝",
      "😜",
      "🤪",
      "🤨",
      "🧐",
      "🤓",
    ],
    animals: [
      "🐶",
      "🐱",
      "🐭",
      "🐹",
      "🐰",
      "🦊",
      "🐻",
      "🐼",
      "🐻‍❄️",
      "🐨",
      "🐯",
      "🦁",
      "🐮",
      "🐷",
      "🐸",
      "🐵",
      "🙈",
      "🙉",
      "🙊",
      "🐒",
      "🐔",
      "🐧",
      "🐦",
      "🐤",
      "🐣",
      "🐥",
    ],
    hearts: [
      "❤️",
      "🧡",
      "💛",
      "💚",
      "💙",
      "💜",
      "🖤",
      "🤍",
      "🤎",
      "💔",
      "❣️",
      "💕",
      "💞",
      "💓",
      "💗",
      "💖",
      "💘",
      "💝",
      "💟",
    ],
    nature: [
      "🌸",
      "🌺",
      "🌻",
      "🌷",
      "🌹",
      "🥀",
      "🌾",
      "🌿",
      "🍀",
      "🍃",
      "🌱",
      "🌳",
      "🌲",
      "🌴",
      "🌵",
      "🌼", // Remove duplicate 🌶️
      "🍄",
      "🌰",
      "🌙", // Move 🌼 here instead of duplicate
      "⭐",
      "🌟",
      "✨",
      "⚡",
      "☀️",
      "🌈",
    ],
    food: [
      "🍎",
      "🍊",
      "🍋",
      "🍌",
      "🍉",
      "🍇",
      "🍓",
      "🍈",
      "🍒",
      "🍑",
      "🥭",
      "🍍",
      "🥥",
      "🥝",
      "🍅",
      "🍆",
      "🥑",
      "🥦",
      "🥬",
      "🥒",
      "🌶️",
      "🌽",
      "🥕",
      "🧄",
      "🧅",
      "🥔",
      "🍠",
    ],
    objects: [
      "⚽",
      "🏀",
      "🏈",
      "⚾",
      "🥎",
      "🎾",
      "🏐",
      "🏉",
      "🥏",
      "🎱",
      "🪀",
      "🏓",
      "🏸",
      "🏒",
      "🏑",
      "🥍",
      "🏏",
      "🪃",
      "🥅",
      "⛳",
      "🪁",
      "🏹",
      "🎣",
      "🤿",
      "🥊",
      "🥋",
      "🎽",
    ],
  };

  // Icon options
  const iconOptions = [
    "heart",
    "star",
    "checkmark-circle",
    "close-circle",
    "thumbs-up",
    "thumbs-down",
    "flame",
    "flash",
    "diamond",
    "trophy",
    "medal",
    "ribbon",
    "gift",
    "balloon",
    "musical-note",
    "camera",
    "image",
    "bookmark",
    "flag",
  ];

  // Shape options with corresponding icons
  const shapeOptions = [
    { name: "Circle", icon: "ellipse" },
    { name: "Square", icon: "square" },
    { name: "Triangle", icon: "triangle" },
    { name: "Arrow Up", icon: "arrow-up" },
    { name: "Arrow Down", icon: "arrow-down" },
    { name: "Arrow Left", icon: "arrow-back" },
    { name: "Arrow Right", icon: "arrow-forward" },
  ];

  const sizeOptions = [
    { size: 20, label: "Small" },
    { size: 32, label: "Medium" },
    { size: 48, label: "Large" },
    { size: 64, label: "X-Large" },
  ];

  const colorOptions = [
    "#FF0000",
    "#FF8800",
    "#FFFF00",
    "#88FF00",
    "#00FF00",
    "#00FF88",
    "#00FFFF",
    "#0088FF",
    "#0000FF",
    "#8800FF",
    "#FF00FF",
    "#FF0088",
    "#FFFFFF",
    "#CCCCCC",
    "#888888",
    "#444444",
    "#000000",
  ];

  const addSticker = (
    content: string,
    type: "emoji" | "icon" | "shape",
    color?: string,
  ) => {
    const newSticker: Omit<Sticker, "x" | "y"> = {
      id: Date.now().toString(),
      type,
      content,
      size: 32,
      rotation: 0,
      ...(color && { color }),
    };
    onAddSticker(newSticker);
  };

  const renderEmojiGrid = () => {
    const currentEmojis =
      emojiCategories[activeCategory as keyof typeof emojiCategories] ||
      emojiCategories.faces;

    return (
      <ScrollView
        style={themedStyles.contentScroll}
        contentContainerStyle={themedStyles.emojiGrid}
      >
        {currentEmojis.map((emoji, index) => (
          <TouchableOpacity
            key={`${activeCategory}-${index}-${emoji}`} // FIXED: Use unique key combining category, index, and emoji
            style={themedStyles.emojiButton}
            onPress={() => addSticker(emoji, "emoji")}
          >
            <Text style={themedStyles.emojiText}>{emoji}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    );
  };

  const renderIconGrid = () => {
    return (
      <ScrollView
        style={themedStyles.contentScroll}
        contentContainerStyle={themedStyles.iconGrid}
      >
        <View style={themedStyles.colorPalette}>
          {colorOptions.map((color) => (
            <View
              key={color}
              style={[themedStyles.colorSwatch, { backgroundColor: color }]}
            />
          ))}
        </View>
        <View style={themedStyles.iconButtons}>
          {iconOptions.map((iconName) => (
            <TouchableOpacity
              key={iconName}
              style={themedStyles.iconButton}
              onPress={() => addSticker(iconName, "icon", colorOptions[0])}
            >
              <Ionicons name={iconName as any} size={24} color={colours.text} />
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    );
  };

  const renderShapeGrid = () => {
    return (
      <ScrollView
        style={themedStyles.contentScroll}
        contentContainerStyle={themedStyles.shapeGrid}
      >
        <View style={themedStyles.colorPalette}>
          {colorOptions.map((color) => (
            <View
              key={color}
              style={[themedStyles.colorSwatch, { backgroundColor: color }]}
            />
          ))}
        </View>
        <View style={themedStyles.shapeButtons}>
          {shapeOptions.map((shape) => (
            <TouchableOpacity
              key={shape.name}
              style={themedStyles.shapeButton}
              onPress={() => addSticker(shape.icon, "shape", colorOptions[0])}
            >
              <Ionicons
                name={shape.icon as any}
                size={24}
                color={colours.text}
              />
              <Text style={themedStyles.shapeButtonText}>{shape.name}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    );
  };

  return (
    <ScrollView
      style={themedStyles.container}
      contentContainerStyle={themedStyles.contentContainer}
      showsVerticalScrollIndicator={false}
    >
      {/* Category Selection */}
      <View style={themedStyles.section}>
        <Text style={themedStyles.sectionTitle}>Sticker Categories</Text>
        <View style={themedStyles.categoryButtons}>
          {(["emoji", "icons", "shapes"] as const).map((category) => (
            <TouchableOpacity
              key={category}
              style={[
                themedStyles.categoryButton,
                activeCategory === category &&
                  themedStyles.activeCategoryButton,
              ]}
              onPress={() => setActiveCategory(category)}
            >
              <Text
                style={[
                  themedStyles.categoryButtonText,
                  activeCategory === category &&
                    themedStyles.activeCategoryButtonText,
                ]}
              >
                {category.charAt(0).toUpperCase() + category.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Emoji Subcategories */}
      {activeCategory === "emoji" && (
        <View style={themedStyles.section}>
          <Text style={themedStyles.sectionTitle}>Emoji Types</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={themedStyles.subcategoryButtons}>
              {Object.keys(emojiCategories).map((subcategory) => (
                <TouchableOpacity
                  key={subcategory}
                  style={themedStyles.subcategoryButton}
                  onPress={() => setActiveCategory(subcategory as any)}
                >
                  <Text style={themedStyles.subcategoryButtonText}>
                    {subcategory.charAt(0).toUpperCase() + subcategory.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        </View>
      )}

      {/* Content Grid */}
      <View style={themedStyles.section}>
        <Text style={themedStyles.sectionTitle}>
          {activeCategory === "emoji"
            ? "Select Emoji"
            : activeCategory === "icons"
              ? "Select Icon"
              : "Select Shape"}
        </Text>
        {activeCategory === "emoji" && renderEmojiGrid()}
        {activeCategory === "icons" && renderIconGrid()}
        {activeCategory === "shapes" && renderShapeGrid()}
      </View>

      {/* Sticker Management */}
      <View style={themedStyles.section}>
        <Text style={themedStyles.sectionTitle}>
          Current Stickers ({stickers.length})
        </Text>
        {stickers.length > 0 ? (
          <View style={themedStyles.stickerManagement}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={themedStyles.currentStickers}>
                {stickers.map((sticker) => (
                  <TouchableOpacity
                    key={sticker.id}
                    style={[
                      themedStyles.currentStickerButton,
                      selectedStickerId === sticker.id &&
                        themedStyles.selectedStickerButton,
                    ]}
                    onPress={() =>
                      onSelectSticker(
                        selectedStickerId === sticker.id
                          ? undefined
                          : sticker.id,
                      )
                    }
                  >
                    {sticker.type === "emoji" ? (
                      <Text style={themedStyles.currentStickerEmoji}>
                        {sticker.content}
                      </Text>
                    ) : (
                      <Ionicons
                        name={sticker.content as any}
                        size={16}
                        color={sticker.color || colours.text}
                      />
                    )}
                    <TouchableOpacity
                      style={themedStyles.removeStickerButton}
                      onPress={() => onRemoveSticker(sticker.id)}
                    >
                      <Ionicons name="close" size={12} color="#fff" />
                    </TouchableOpacity>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
            <TouchableOpacity
              style={themedStyles.clearAllButton}
              onPress={onClearAllStickers}
            >
              <Ionicons name="trash" size={14} color={colours.text} />
              <Text style={themedStyles.clearAllButtonText}>Clear All</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <Text style={themedStyles.noStickersText}>
            No stickers added yet. Select from categories above.
          </Text>
        )}
      </View>

      {/* Instructions */}
      <View style={themedStyles.section}>
        <Text style={themedStyles.sectionTitle}>How to Use Stickers</Text>
        <Text style={themedStyles.instructionText}>
          • Select a sticker from the categories above
        </Text>
        <Text style={themedStyles.instructionText}>
          • Switch to drawing mode and select the sticker tool
        </Text>
        <Text style={themedStyles.instructionText}>
          • Tap on the collage to place at standard size
        </Text>
        <Text style={themedStyles.instructionText}>
          • Or drag while placing to adjust size and rotation
        </Text>
        <Text style={themedStyles.instructionText}>
          • Drag direction determines both size and rotation angle
        </Text>
        <Text style={themedStyles.instructionText}>
          • Tap placed stickers to select them (blue border)
        </Text>
        <Text style={themedStyles.instructionText}>
          • Drag selected stickers to move them around
        </Text>
        <Text style={themedStyles.instructionText}>
          • Use the management section below to remove stickers
        </Text>
      </View>
    </ScrollView>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colours.panelBackground,
    },
    contentContainer: {
      paddingBottom: 24,
      flexGrow: 1,
    },
    section: {
      padding: 12,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    sectionTitle: {
      fontSize: 12,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 8,
    },
    categoryButtons: {
      flexDirection: "row",
      gap: 4,
    },
    categoryButton: {
      flex: 1,
      paddingHorizontal: 8,
      paddingVertical: 8,
      borderRadius: 6,
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
      alignItems: "center",
    },
    activeCategoryButton: {
      backgroundColor: colours.primary,
      borderColor: colours.primary,
    },
    categoryButtonText: {
      fontSize: 10,
      fontWeight: "500",
      color: colours.text,
    },
    activeCategoryButtonText: {
      color: "#fff",
    },
    subcategoryButtons: {
      flexDirection: "row",
      gap: 8,
      paddingRight: 16,
    },
    subcategoryButton: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 4,
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
    },
    subcategoryButtonText: {
      fontSize: 9,
      color: colours.text,
    },
    contentScroll: {
      maxHeight: 200,
    },
    emojiGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
    },
    emojiButton: {
      width: "18%",
      aspectRatio: 1,
      justifyContent: "center",
      alignItems: "center",
      marginBottom: 4,
      borderRadius: 4,
      backgroundColor: colours.background,
    },
    emojiText: {
      fontSize: 20,
    },
    colorPalette: {
      flexDirection: "row",
      flexWrap: "wrap",
      marginBottom: 12,
      gap: 4,
    },
    colorSwatch: {
      width: 16,
      height: 16,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
    },
    iconGrid: {
      gap: 8,
    },
    iconButtons: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    iconButton: {
      width: 44,
      height: 44,
      justifyContent: "center",
      alignItems: "center",
      borderRadius: 4,
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
    },
    shapeGrid: {
      gap: 8,
    },
    shapeButtons: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    shapeButton: {
      width: 60,
      height: 60,
      justifyContent: "center",
      alignItems: "center",
      borderRadius: 4,
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
    },
    shapeButtonText: {
      fontSize: 8,
      color: colours.text,
      marginTop: 2,
      textAlign: "center",
    },
    stickerManagement: {
      gap: 8,
    },
    currentStickers: {
      flexDirection: "row",
      gap: 6,
      paddingRight: 16,
    },
    currentStickerButton: {
      width: 40,
      height: 40,
      justifyContent: "center",
      alignItems: "center",
      borderRadius: 6,
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
      position: "relative",
    },
    selectedStickerButton: {
      borderColor: colours.primary,
      backgroundColor: colours.primary + "20",
    },
    currentStickerEmoji: {
      fontSize: 16,
    },
    removeStickerButton: {
      position: "absolute",
      top: -4,
      right: -4,
      width: 16,
      height: 16,
      borderRadius: 8,
      backgroundColor: "#ff4444",
      justifyContent: "center",
      alignItems: "center",
    },
    clearAllButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 6,
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
      gap: 6,
    },
    clearAllButtonText: {
      fontSize: 10,
      color: colours.text,
      fontWeight: "500",
    },
    noStickersText: {
      fontSize: 10,
      color: colours.text,
      opacity: 0.6,
      textAlign: "center",
      paddingVertical: 16,
    },
    instructionText: {
      fontSize: 10,
      color: colours.text,
      opacity: 0.7,
      marginBottom: 4,
    },
  });

export default StickerPanel;
