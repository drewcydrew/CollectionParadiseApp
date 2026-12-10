import React, { useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Platform,
  StyleProp,
  ViewStyle,
  Modal,
  ScrollView,
  Image,
  Alert,
  TextInput,
} from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import ColorPicker from "react-native-wheel-color-picker";
import * as ImagePicker from "expo-image-picker";
import Button from "../../components/Button";
import ButtonGroup from "../../components/ButtonGroup";
import Chip from "../../components/Chip";
import { useTheme } from "../../context/ThemeContext";
import { lightColours, darkColours } from "../../styles/colours";

type BackgroundType = "gradient" | "image";
export type GradientDirection =
  | "horizontal"
  | "vertical"
  | "diagonal"
  | "radial";
export type AspectRatio = "portrait" | "square" | "landscape";

type ColorSelectionPanelProps = {
  colors: string[];
  onColorsChange: (colors: string[]) => void;
  backgroundType?: BackgroundType;
  onBackgroundTypeChange?: (type: BackgroundType) => void;
  backgroundImage?: string | null;
  onBackgroundImageChange?: (imageUri: string | null) => void;
  gradientDirection?: GradientDirection;
  onGradientDirectionChange?: (direction: GradientDirection) => void;
  aspectRatio?: AspectRatio;
  onAspectRatioChange?: (ratio: AspectRatio) => void;
  style?: StyleProp<ViewStyle>;
  maxColors?: number;
};

const ColorSelectionPanel: React.FC<ColorSelectionPanelProps> = ({
  colors,
  onColorsChange,
  backgroundType = "gradient",
  onBackgroundTypeChange,
  backgroundImage,
  onBackgroundImageChange,
  gradientDirection = "horizontal",
  onGradientDirectionChange,
  aspectRatio = "square",
  onAspectRatioChange,
  style,
  maxColors = 8,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const [modalVisible, setModalVisible] = useState(false);
  const [editingColorIndex, setEditingColorIndex] = useState<number>(0);
  const [tempColor, setTempColor] = useState(colors[0] || "#ffffff");
  const [hexInput, setHexInput] = useState("");

  const openColorPicker = (index: number) => {
    setEditingColorIndex(index);
    setTempColor(colors[index] || "#ffffff");
    setHexInput(colors[index] || "#ffffff");
    setModalVisible(true);
  };

  const handleColorChange = (color: string) => {
    setTempColor(color);
    setHexInput(color);
  };

  const handleHexInputChange = (text: string) => {
    setHexInput(text);

    const cleanHex = text.trim();
    const hexPattern = /^#?([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/;

    if (hexPattern.test(cleanHex)) {
      const formattedHex = cleanHex.startsWith("#") ? cleanHex : `#${cleanHex}`;

      let fullHex = formattedHex;
      if (formattedHex.length === 4) {
        fullHex = `#${formattedHex[1]}${formattedHex[1]}${formattedHex[2]}${formattedHex[2]}${formattedHex[3]}${formattedHex[3]}`;
      }

      setTempColor(fullHex.toUpperCase());
    }
  };

  const saveColorSelection = () => {
    const newColors = [...colors];
    newColors[editingColorIndex] = tempColor;
    onColorsChange(newColors);
    setModalVisible(false);
  };

  const cancelColorSelection = () => {
    setModalVisible(false);
  };

  const addColor = () => {
    if (colors.length < maxColors) {
      const lastColor = colors[colors.length - 1] || "#ffffff";
      onColorsChange([...colors, lastColor]);
    }
  };

  const removeColor = (index: number) => {
    if (colors.length > 1) {
      const newColors = colors.filter((_, i) => i !== index);
      onColorsChange(newColors);
    }
  };

  const generateRandomColor = () => {
    return (
      "#" + ((Math.random() * 0xffffff) << 0).toString(16).padStart(6, "0")
    );
  };

  const randomizeColors = () => {
    const randomColors = colors.map(() => generateRandomColor());
    onColorsChange(randomColors);
  };

  const selectBackgroundImage = async () => {
    try {
      const permissionResult =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (permissionResult.granted === false) {
        Alert.alert(
          "Permission required",
          "Permission to access camera roll is required!",
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        onBackgroundImageChange?.(result.assets[0].uri);
      }
    } catch (error) {
      console.error("Error picking image:", error);
      Alert.alert("Error", "Failed to select image");
    }
  };

  const removeBackgroundImage = () => {
    onBackgroundImageChange?.(null);
  };

  const gradientColors =
    colors.length >= 2
      ? (colors as [string, string, ...string[]])
      : (["#ffffff", "#000000"] as [string, string]);

  const aspectRatios: { id: AspectRatio; name: string; description: string }[] =
    [
      { id: "portrait", name: "Portrait", description: "Tall format" },
      { id: "square", name: "Square", description: "1:1 ratio" },
      { id: "landscape", name: "Landscape", description: "Wide format" },
    ];

  const getGradientStart = (direction: GradientDirection) => {
    switch (direction) {
      case "horizontal":
        return { x: 0, y: 0 };
      case "vertical":
        return { x: 0, y: 0 };
      case "diagonal":
        return { x: 0, y: 0 };
      default:
        return { x: 0, y: 0 };
    }
  };

  const getGradientEnd = (direction: GradientDirection) => {
    switch (direction) {
      case "horizontal":
        return { x: 1, y: 0 };
      case "vertical":
        return { x: 0, y: 1 };
      case "diagonal":
        return { x: 1, y: 1 };
      default:
        return { x: 1, y: 0 };
    }
  };

  return (
    <View style={[themedStyles.colorSection, style]}>
      {/* Aspect Ratio Selection */}
      {onAspectRatioChange && (
        <View style={themedStyles.aspectRatioSection}>
          <Text style={themedStyles.sectionTitle}>Canvas Aspect Ratio</Text>
          <ButtonGroup style={themedStyles.aspectRatioButtons}>
            {aspectRatios.map((ratio) => (
              <Chip
                key={ratio.id}
                label={ratio.name}
                selected={aspectRatio === ratio.id}
                tone="primary"
                size="sm"
                onPress={() => onAspectRatioChange(ratio.id)}
                accessibilityRole="tab"
                style={themedStyles.flexChip}
              />
            ))}
          </ButtonGroup>
        </View>
      )}

      {/* Background Type Selection */}
      <View style={themedStyles.backgroundTypeSection}>
        <Text style={themedStyles.sectionTitle}>Background Type</Text>
        <ButtonGroup style={themedStyles.backgroundTypeButtons}>
          <Chip
            label="Gradient"
            icon="color-palette-outline"
            selected={backgroundType === "gradient"}
            tone="primary"
            size="sm"
            onPress={() => onBackgroundTypeChange?.("gradient")}
            accessibilityRole="tab"
            style={themedStyles.flexChip}
          />

          <Chip
            label="Image"
            icon="image-outline"
            selected={backgroundType === "image"}
            tone="primary"
            size="sm"
            onPress={() => onBackgroundTypeChange?.("image")}
            accessibilityRole="tab"
            style={themedStyles.flexChip}
          />
        </ButtonGroup>
      </View>

      {/* Gradient Section - only show if gradient is selected */}
      {backgroundType === "gradient" && (
        <ScrollView
          style={themedStyles.scrollableContent}
          contentContainerStyle={themedStyles.scrollableContentContainer}
          showsVerticalScrollIndicator={false}
        >
          <View style={themedStyles.gradientSection}>
            <View style={themedStyles.titleRow}>
              <Text style={themedStyles.colorSectionTitle}>
                Background Gradient
              </Text>
            </View>

            {/* Gradient Direction Controls - NEW: Square and buttons side by side */}
            {onGradientDirectionChange && (
              <View style={themedStyles.directionSection}>
                <Text style={themedStyles.directionLabel}>
                  Gradient Direction
                </Text>

                {/* Horizontal layout: square on left, buttons on right */}
                <View style={themedStyles.directionMainContainer}>
                  {/* Single gradient preview square */}
                  <View style={themedStyles.gradientPreviewContainer}>
                    <LinearGradient
                      colors={gradientColors}
                      start={getGradientStart(gradientDirection)}
                      end={getGradientEnd(gradientDirection)}
                      style={themedStyles.directionPreviewSquare}
                    />
                  </View>

                  {/* Direction buttons in a column */}
                  <View style={themedStyles.directionButtonsColumn}>
                    <Chip
                      label="Horizontal"
                      selected={gradientDirection === "horizontal"}
                      tone="primary"
                      size="sm"
                      onPress={() => onGradientDirectionChange("horizontal")}
                      accessibilityRole="tab"
                      style={themedStyles.directionChip}
                    />

                    <Chip
                      label="Vertical"
                      selected={gradientDirection === "vertical"}
                      tone="primary"
                      size="sm"
                      onPress={() => onGradientDirectionChange("vertical")}
                      accessibilityRole="tab"
                      style={themedStyles.directionChip}
                    />

                    <Chip
                      label="Diagonal"
                      selected={gradientDirection === "diagonal"}
                      tone="primary"
                      size="sm"
                      onPress={() => onGradientDirectionChange("diagonal")}
                      accessibilityRole="tab"
                      style={themedStyles.directionChip}
                    />
                  </View>
                </View>
              </View>
            )}

            <View style={themedStyles.colorSwatchContainer}>
              {colors.map((color, index) => (
                <TouchableOpacity
                  key={`color-${index}`}
                  style={themedStyles.colorSwatchWrapper}
                  onPress={() => openColorPicker(index)}
                >
                  <View
                    style={[
                      themedStyles.colorSwatch,
                      { backgroundColor: color },
                    ]}
                  >
                    {colors.length > 1 && (
                      <TouchableOpacity
                        style={themedStyles.removeColorButton}
                        onPress={() => removeColor(index)}
                      >
                        <MaterialIcons name="close" size={10} color="#333" />
                      </TouchableOpacity>
                    )}
                  </View>
                  <Text style={themedStyles.swatchLabel}>{index + 1}</Text>
                </TouchableOpacity>
              ))}

              {colors.length < maxColors && (
                <TouchableOpacity
                  style={themedStyles.colorSwatchWrapper}
                  onPress={addColor}
                >
                  <View style={themedStyles.addColorButton}>
                    <MaterialIcons name="add" size={16} color={colours.text} />
                  </View>
                  <Text style={themedStyles.swatchLabel}>Add</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* NEW: Moved randomize button below color swatches */}
            <View style={themedStyles.randomizeSection}>
              <Button
                label="Randomize Colors"
                icon="shuffle-outline"
                variant="neutral"
                size="sm"
                style={themedStyles.randomizeButton}
                onPress={randomizeColors}
              />
            </View>
          </View>
        </ScrollView>
      )}

      {/* Image Section - only show if image is selected */}
      {backgroundType === "image" && (
        <ScrollView
          style={themedStyles.scrollableContent}
          contentContainerStyle={themedStyles.scrollableContentContainer}
          showsVerticalScrollIndicator={false}
        >
          <View style={themedStyles.imageSection}>
            <Text style={themedStyles.colorSectionTitle}>Background Image</Text>

            {backgroundImage ? (
              <View style={themedStyles.selectedImageContainer}>
                <Image
                  source={{ uri: backgroundImage }}
                  style={themedStyles.selectedImagePreview}
                />
                <View style={themedStyles.imageActions}>
                  <Button
                    label="Change"
                    icon="create-outline"
                    variant="neutral"
                    size="sm"
                    style={themedStyles.changeImageButton}
                    onPress={selectBackgroundImage}
                  />
                  <Button
                    label="Remove"
                    icon="trash-outline"
                    variant="destructive"
                    size="sm"
                    style={themedStyles.removeImageButton}
                    onPress={removeBackgroundImage}
                  />
                </View>
              </View>
            ) : (
              <Button
                label="Select Background Image"
                icon="image-outline"
                variant="neutral"
                size="md"
                fullWidth
                style={themedStyles.selectImageButton}
                onPress={selectBackgroundImage}
              />
            )}
          </View>
        </ScrollView>
      )}

      {/* Color Picker Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={modalVisible}
        onRequestClose={cancelColorSelection}
      >
        <View style={themedStyles.modalOverlay}>
          <View style={themedStyles.modalContent}>
            <Text style={themedStyles.modalTitle}>
              {colors.length === 1
                ? "Edit Background Color"
                : `Edit Color Stop ${editingColorIndex + 1}`}
            </Text>

            <View style={themedStyles.pickerContainer}>
              <ColorPicker
                color={tempColor}
                onColorChange={handleColorChange}
                thumbSize={30}
                sliderSize={30}
                noSnap={true}
                row={false}
              />
            </View>

            <View style={themedStyles.colorPreviewRow}>
              <Text style={themedStyles.colorValue}>
                {tempColor.toUpperCase()}
              </Text>
              <View
                style={[
                  themedStyles.colorPreview,
                  { backgroundColor: tempColor },
                ]}
              />
            </View>

            {/* NEW: Manual hex input section */}
            <View style={themedStyles.hexInputSection}>
              <Text style={themedStyles.hexInputLabel}>
                Or enter hex color:
              </Text>
              <TextInput
                style={themedStyles.hexInput}
                value={hexInput}
                onChangeText={handleHexInputChange}
                placeholder="#FF0000 or FF0000"
                placeholderTextColor={colours.border}
                maxLength={7}
                autoCapitalize="characters"
                autoCorrect={false}
                selectTextOnFocus={true}
              />
              <Text style={themedStyles.hexInputHint}>
                Examples: #FF0000, FF0000, #F00, F00
              </Text>
            </View>

            <View style={themedStyles.modalButtons}>
              <Button
                label="Cancel"
                variant="neutral"
                size="sm"
                style={themedStyles.modalButton}
                onPress={cancelColorSelection}
              />

              <Button
                label="Done"
                variant="primary"
                size="sm"
                style={themedStyles.modalButton}
                onPress={saveColorSelection}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    colorSection: {
      flex: 1,
      backgroundColor: colours.panelBackground,
    },

    // Add scrollable content wrapper
    scrollableContent: {
      flex: 1,
    },

    // NEW: Add content container style for proper bottom padding
    scrollableContentContainer: {
      paddingBottom: 24, // Add bottom padding to ensure content is accessible
      flexGrow: 1,
    },

    // Background type selection - more compact
    backgroundTypeSection: {
      padding: 6,
      borderBottomWidth: 1,
      borderBottomColor: colours.border, // Back to solid border
    },
    sectionTitle: {
      fontSize: 10, // Reduced from 12
      fontWeight: "500",
      color: colours.text,
      marginBottom: 4, // Reduced from 6
    },

    // Aspect ratio selection
    aspectRatioSection: {
      padding: 6,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    aspectRatioButtons: {
      flexDirection: "row",
      gap: 4,
    },
    flexChip: { flex: 1 },

    backgroundTypeButtons: {
      flexDirection: "row",
      gap: 4, // Reduced from 6
    },

    // Gradient section - optimized for panel
    gradientSection: {
      padding: 6,
    },
    titleRow: {
      marginBottom: 8,
    },
    colorSectionTitle: {
      fontSize: 12,
      fontWeight: "600",
      color: colours.text,
    },
    randomizeButton: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colours.background,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colours.border,
      minWidth: 120,
      justifyContent: "center",
    },

    // NEW: Randomize section styles
    randomizeSection: {
      marginTop: 12,
      alignItems: "center",
    },

    // Direction section - more compact
    directionSection: {
      marginBottom: 12,
    },
    directionLabel: {
      fontSize: 10,
      color: colours.text,
      fontWeight: "600",
      marginBottom: 8,
    },

    // NEW: Main container for square and buttons side by side
    directionMainContainer: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 8,
      gap: 12,
    },

    // Container for the preview square
    gradientPreviewContainer: {
      alignItems: "center",
    },

    // Preview square showing current gradient direction
    directionPreviewSquare: {
      width: 60,
      height: 60,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      ...(Platform.OS === "web"
        ? { boxShadow: "0 2px 6px rgba(0, 0, 0, 0.10)" }
        : {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.1,
            shadowRadius: 4,
            elevation: 2,
          }),
    },

    // NEW: Column container for direction buttons
    directionButtonsColumn: {
      flex: 1,
      gap: 4,
    },
    directionChip: { width: "100%" },

    // Color swatches - larger rectangles for better visibility
    colorSwatchContainer: {
      flexDirection: "row",
      flexWrap: "wrap",
      flex: 1,
      alignContent: "flex-start",
      justifyContent: "flex-start",
      gap: 4, // Use gap instead of margins for more consistent spacing
    },
    colorSwatchWrapper: {
      alignItems: "center",
      flex: 1,
      minWidth: 0, // Allow flexible sizing
      maxWidth: "30%", // Maximum 3 items per row
    },
    colorSwatch: {
      width: "100%",
      height: 32, // Increased from 20 for better visibility
      borderRadius: 4, // Changed from circular to rectangular
      borderWidth: 1,
      borderColor: "#ddd",
      marginBottom: 3,
      justifyContent: "center", // Center the remove button
      alignItems: "center",
      position: "relative", // For absolute positioning of remove button
    },
    removeColorButton: {
      position: "absolute",
      top: -2, // Position above the color swatch
      right: -2,
      width: 14, // Slightly larger for better touch target
      height: 14,
      borderRadius: 7,
      backgroundColor: "rgba(255, 255, 255, 0.9)", // White background for better contrast
      borderWidth: 1,
      borderColor: "rgba(0, 0, 0, 0.2)",
      justifyContent: "center",
      alignItems: "center",
      ...(Platform.OS === "web"
        ? { boxShadow: "0 1px 2px rgba(0, 0, 0, 0.20)" }
        : {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.2,
            shadowRadius: 1,
            elevation: 2,
          }),
    },
    addColorButton: {
      width: "100%",
      height: 32, // Match the color swatch height
      borderRadius: 4, // Match the color swatch style
      borderWidth: 1,
      borderColor: colours.border,
      marginBottom: 3,
      backgroundColor: colours.background,
      justifyContent: "center",
      alignItems: "center",
      borderStyle: "dashed",
    },
    swatchLabel: {
      color: colours.text,
      fontSize: 8,
      textAlign: "center",
      lineHeight: 10,
      fontWeight: "500", // Make labels slightly bolder
    },

    // Image section - optimized for panel
    imageSection: {
      padding: 6,
    },
    selectImageButton: {
      minHeight: 80, // Increased from 50 for better touch target
      borderWidth: 2,
      borderColor: colours.border,
      borderStyle: "dashed",
      borderRadius: 4,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: colours.background,
    },
    selectedImageContainer: {
      borderRadius: 4,
      overflow: "hidden",
    },
    selectedImagePreview: {
      width: "100%",
      height: 80, // Increased from 40 for better preview
      borderRadius: 4,
    },
    imageActions: {
      flexDirection: "row",
      justifyContent: "space-around",
      padding: 4, // Reduced from 6
      backgroundColor: colours.background,
    },
    changeImageButton: { flex: 1 },
    removeImageButton: { flex: 1 },

    // Modal styles - keep existing for good usability
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.5)",
      justifyContent: "center",
      alignItems: "center",
    },
    modalContent: {
      width: "85%",
      backgroundColor: colours.background,
      borderRadius: 10,
      padding: 20,
      ...(Platform.OS === "web"
        ? { boxShadow: "0 2px 8px rgba(0, 0, 0, 0.25)" }
        : {
            shadowColor: "#000",
            shadowOffset: {
              width: 0,
              height: 2,
            },
            shadowOpacity: 0.25,
            shadowRadius: 4,
            elevation: 5,
          }),
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: "600",
      color: colours.text,
      textAlign: "center",
      marginBottom: 15,
    },
    pickerContainer: {
      height: 250,
      marginBottom: 15,
    },
    colorPreviewRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 20,
    },
    colorPreview: {
      width: 50,
      height: 50,
      borderRadius: 25,
      borderWidth: 1,
      borderColor: "#ddd",
    },
    colorValue: {
      color: colours.text,
      fontSize: 16,
      fontWeight: "500",
    },
    modalButtons: {
      flexDirection: "row",
      gap: 12,
    },
    modalButton: {
      flex: 1,
    },

    // NEW: Hex input styles
    hexInputSection: {
      marginBottom: 20,
      paddingTop: 15,
      borderTopWidth: 1,
      borderTopColor: colours.border,
    },
    hexInputLabel: {
      fontSize: 14,
      fontWeight: "500",
      color: colours.text,
      marginBottom: 8,
    },
    hexInput: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 6,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 16,
      color: colours.text,
      backgroundColor: colours.background,
    },
    hexInputHint: {
      fontSize: 12,
      color: colours.text,
      opacity: 0.6,
      marginTop: 4,
      fontStyle: "italic",
    },
  });

//export { type GradientDirection };
export default ColorSelectionPanel;
