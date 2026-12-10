import React from "react";
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
} from "react-native";
import Button from "../../components/Button";
import ButtonGroup from "../../components/ButtonGroup";
import Chip from "../../components/Chip";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";

export interface Layout {
  id: string;
  name: string;
  rows: number;
  cols: number;
  maxCovers: number;
  aspectRatio: "portrait" | "square" | "landscape";
}

export type AspectRatio = "portrait" | "square" | "landscape";
export type LayoutMode = "grid" | "scattered";

export interface ScatteredOptions {
  randomSize: boolean;
  randomRotation: boolean;
  /** Max rotation ±degrees for each scattered cover (default 15). */
  rotationRange: number;
}

interface LayoutSelectorProps {
  selectedAspectRatio: AspectRatio;
  onAspectRatioChange: (aspectRatio: AspectRatio) => void;
  currentImageCount: number;
  coverSize: number;
  onCoverSizeChange: (size: number) => void;
  layoutMode: LayoutMode;
  onLayoutModeChange: (mode: LayoutMode) => void;
  // NEW: Add scattered options props
  scatteredOptions?: ScatteredOptions;
  onScatteredOptionsChange?: (options: ScatteredOptions) => void;
  availableCovers?: string[];
  selectedCovers?: string[];
  onShuffleCovers?: () => void;
  onShuffleLayout?: () => void;
  onImageCountChange?: (count: number) => void;
}

const defaultScatteredOptions: ScatteredOptions = {
  randomSize: true,
  randomRotation: true,
  rotationRange: 15,
};

const LayoutSelector: React.FC<LayoutSelectorProps> = ({
  selectedAspectRatio,
  onAspectRatioChange,
  currentImageCount,
  coverSize,
  onCoverSizeChange,
  layoutMode,
  onLayoutModeChange,
  // NEW: Add scattered options with defaults
  scatteredOptions = defaultScatteredOptions,
  onScatteredOptionsChange,
  availableCovers = [],
  selectedCovers = [],
  onShuffleCovers,
  onShuffleLayout,
  onImageCountChange,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const aspectRatios: { id: AspectRatio; name: string; description: string }[] =
    [
      { id: "portrait", name: "Portrait", description: "Tall format" },
      { id: "square", name: "Square", description: "1:1 ratio" },
      { id: "landscape", name: "Landscape", description: "Wide format" },
    ];

  const coverSizePresets = [
    { size: 0.6, label: "Small", description: "More spacing" },
    { size: 0.8, label: "Medium", description: "Balanced" },
    { size: 1.0, label: "Large", description: "Full size" },
    { size: 1.5, label: "Max", description: "Maximum overlap" },
  ];

  const layoutModes: { id: LayoutMode; name: string; description: string }[] = [
    { id: "grid", name: "Grid", description: "Organized rows" },
    { id: "scattered", name: "Scattered", description: "Random placement" },
  ];

  // Check if shuffle options are available
  const canShuffleCovers =
    availableCovers.length > currentImageCount && onShuffleCovers;
  // Shuffle layout works in both grid (shuffles order) and scattered mode (randomizes positions)
  const canShuffleLayout = !!onShuffleLayout;

  // NEW: Dynamic image count presets based on aspect ratio
  const getImageCountPresets = (aspectRatio: AspectRatio) => {
    switch (aspectRatio) {
      case "portrait":
        return [
          { count: 6, label: "6 (2×3)", description: "2×3 grid" },
          { count: 12, label: "12 (3×4)", description: "3×4 grid" },
          { count: 20, label: "20 (4×5)", description: "4×5 grid" },
        ];
      case "square":
        return [
          { count: 4, label: "4 (2×2)", description: "2×2 grid" },
          { count: 9, label: "9 (3×3)", description: "3×3 grid" },
          { count: 16, label: "16 (4×4)", description: "4×4 grid" },
          { count: 25, label: "25 (5×5)", description: "5×5 grid" },
        ];
      case "landscape":
        return [
          { count: 6, label: "6 (3×2)", description: "3×2 grid" },
          { count: 12, label: "12 (4×3)", description: "4×3 grid" },
          { count: 20, label: "20 (5×4)", description: "5×4 grid" },
        ];
      default:
        return [
          { count: 6, label: "6 Covers" },
          { count: 12, label: "12 Covers" },
          { count: 24, label: "24 Covers" },
        ];
    }
  };

  const imageCountPresets = getImageCountPresets(selectedAspectRatio);

  return (
    <ScrollView
      style={themedStyles.layoutSection}
      contentContainerStyle={themedStyles.scrollContent}
      showsVerticalScrollIndicator={false}
      scrollEnabled={true}
      bounces={true}
      keyboardShouldPersistTaps="handled"
    >
      {/* Layout Mode Selection */}
      <View style={themedStyles.fullWidthSection}>
        <Text style={themedStyles.sectionTitle}>Layout Mode</Text>
      <ButtonGroup style={themedStyles.compactButtonContainer}>
        {layoutModes.map((mode) => (
          <Chip
            key={mode.id}
            label={mode.name}
            selected={layoutMode === mode.id}
            tone="primary"
            size="sm"
            onPress={() => onLayoutModeChange(mode.id)}
            accessibilityRole="tab"
            style={themedStyles.flexChip}
          />
        ))}
      </ButtonGroup>
      </View>

      {/* NEW: Scattered Layout Options - only show when scattered mode is selected */}
      {layoutMode === "scattered" && onScatteredOptionsChange && (
        <View style={themedStyles.scatteredOptionsContainer}>
          <Text style={themedStyles.sectionTitle}>
            Scattered Layout Options
          </Text>
          <View style={themedStyles.scatteredOptionsGrid}>
            <Chip
              label="Random Size"
              icon={scatteredOptions.randomSize ? "resize" : "resize-outline"}
              selected={scatteredOptions.randomSize}
              tone="primary"
              size="sm"
              onPress={() =>
                onScatteredOptionsChange({
                  ...scatteredOptions,
                  randomSize: !scatteredOptions.randomSize,
                })
              }
              accessibilityRole="checkbox"
              style={themedStyles.flexChip}
            />

            <Chip
              label="Random Rotation"
              icon={
                scatteredOptions.randomRotation ? "refresh" : "refresh-outline"
              }
              selected={scatteredOptions.randomRotation}
              tone="primary"
              size="sm"
              onPress={() =>
                onScatteredOptionsChange({
                  ...scatteredOptions,
                  randomRotation: !scatteredOptions.randomRotation,
                })
              }
              accessibilityRole="checkbox"
              style={themedStyles.flexChip}
            />
          </View>
          <Text style={themedStyles.scatteredOptionsHint}>
            Toggle randomization of cover sizes and rotations in scattered mode
          </Text>
        </View>
      )}

      {/* Grid Presets */}
      <View style={themedStyles.fullWidthSection}>
        <Text style={themedStyles.sectionTitle}>
          {selectedAspectRatio === "square"
            ? "Square Grid Presets"
            : selectedAspectRatio === "portrait"
              ? "Portrait Grid Presets"
              : "Landscape Grid Presets"}
        </Text>
        <View style={themedStyles.gridPresetsContainer}>
          {imageCountPresets.map((preset) => (
          <Chip
            key={preset.count}
            label={preset.label}
            selected={currentImageCount === preset.count}
            tone="primary"
            size="sm"
            onPress={() => onImageCountChange?.(preset.count)}
            disabled={availableCovers.length < preset.count}
            accessibilityRole="tab"
            style={themedStyles.gridPresetChip}
          />
        ))}
        </View>
      </View>

      {/* Cover Size */}
      <View style={themedStyles.fullWidthSection}>
        <Text style={themedStyles.sectionTitle}>
          {layoutMode === "scattered" && scatteredOptions.randomSize
            ? "Base Cover Size"
            : "Cover Size"}
        </Text>
        <ButtonGroup style={themedStyles.compactButtonContainer}>
          {coverSizePresets.map((preset) => (
            <Chip
              key={preset.size}
              label={preset.label}
              selected={Math.abs(coverSize - preset.size) < 0.01}
              tone="primary"
              size="sm"
              onPress={() => onCoverSizeChange(preset.size)}
              accessibilityRole="tab"
              style={themedStyles.flexChip}
            />
          ))}
        </ButtonGroup>
        {layoutMode === "scattered" && scatteredOptions.randomSize && (
          <Text style={themedStyles.coverSizeHint}>
            Random size variation: ±40% from base size
          </Text>
        )}
      </View>

      {/* Shuffle Buttons */}
      {(onShuffleCovers || onShuffleLayout) && (
        <View style={themedStyles.shuffleRowContainer}>
          <View style={themedStyles.shuffleButtonsContainer}>
            {/* Shuffle Covers Button */}
            {onShuffleCovers && (
              <Button
                label="Shuffle Covers"
                icon="images"
                variant="neutral"
                size="sm"
                style={themedStyles.shuffleButton}
                onPress={onShuffleCovers}
                disabled={!canShuffleCovers}
              />
            )}

            {/* Shuffle Layout Button */}
            {onShuffleLayout && (
              <Button
                label="Shuffle Layout"
                icon="shuffle"
                variant="neutral"
                size="sm"
                style={themedStyles.shuffleButton}
                onPress={onShuffleLayout}
                disabled={!canShuffleLayout}
              />
            )}
          </View>

          {/* Hint Text */}
          <View style={themedStyles.shuffleHintContainer}>
            {onShuffleCovers && (
              <Text style={themedStyles.shuffleHintText}>
                {canShuffleCovers
                  ? `Covers: Randomly select from ${availableCovers.length} available`
                  : "Covers: Not enough covers available to shuffle"}
              </Text>
            )}
            {onShuffleLayout && (
              <Text style={themedStyles.shuffleHintText}>
                {layoutMode === "scattered"
                  ? "Layout: Randomize positions in scattered mode"
                  : "Layout: Randomize order in grid"}
              </Text>
            )}
          </View>
        </View>
      )}
    </ScrollView>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    layoutSection: {
      flex: 1, // Changed to allow full height usage
      backgroundColor: colours.panelBackground,
    },
    // NEW: Add scroll content container with padding
    scrollContent: {
      padding: 16,
      paddingBottom: 24, // Extra bottom padding to ensure content is accessible
      flexGrow: 1, // Allow content to grow as needed
    },
    rowContainer: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginBottom: 20,
      gap: 12,
    },
    shuffleRowContainer: {
      alignItems: "center",
      marginTop: 10,
      paddingTop: 20,
      borderTopWidth: 1,
      borderTopColor: colours.border,
      marginBottom: 0, // Remove bottom margin since we have scroll padding
    },
    shuffleButtonsContainer: {
      flexDirection: "row",
      gap: 12,
      marginBottom: 12,
    },
    halfWidth: {
      flex: 1,
    },
    fullWidthSection: {
      marginBottom: 20,
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 8,
    },
    compactButtonContainer: {
      flexDirection: "row",
    },
    flexChip: {
      flex: 1,
    },
    compactButton: {
      flex: 1,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 6,
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      alignItems: "center",
      minHeight: 44,
      justifyContent: "center",
    },
    compactButtonSelected: {
      backgroundColor: colours.primary,
      borderColor: colours.primary,
    },
    compactButtonText: {
      fontSize: 12,
      fontWeight: "600",
      color: colours.text,
      textAlign: "center",
    },
    compactButtonTextSelected: {
      color: "#fff",
    },
    // NEW: Add disabled button styles
    compactButtonDisabled: {
      opacity: 0.5,
    },
    compactButtonTextDisabled: {
      color: colours.border,
    },
    shuffleButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 8,
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      minWidth: 130, // Slightly smaller to fit two buttons
    },
    shuffleButtonDisabled: {
      opacity: 0.5,
    },
    shuffleButtonText: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.text,
      marginLeft: 8,
    },
    shuffleButtonTextDisabled: {
      color: colours.border,
    },
    shuffleHintContainer: {
      alignItems: "center",
      gap: 4,
    },
    shuffleHintText: {
      fontSize: 11, // Slightly smaller
      color: colours.text,
      opacity: 0.7,
      textAlign: "center",
      maxWidth: 320, // Wider to accommodate longer text
    },
    // NEW: Grid presets container - allows for variable number of buttons
    gridPresetsContainer: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 4,
    },
    gridPresetChip: {
      flex: 1,
      minWidth: "30%",
      maxWidth: "48%",
    },
    gridPresetButton: {
      paddingHorizontal: 6,
      paddingVertical: 8,
      borderRadius: 6,
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      alignItems: "center",
      minHeight: 36,
      justifyContent: "center",
      // Dynamic width based on number of presets
      minWidth: "48%", // Allow 2 per row
      maxWidth: "32%", // Allow 3 per row for square (4 presets)
      flex: 1,
    },
    gridPresetButtonText: {
      fontSize: 10, // Slightly smaller to fit grid labels
      fontWeight: "600",
      color: colours.text,
      textAlign: "center",
      lineHeight: 12,
    },
    // NEW: Scattered options styles
    scatteredOptionsContainer: {
      marginBottom: 20,
      paddingHorizontal: 16,
    },
    scatteredOptionsGrid: {
      flexDirection: "row",
      gap: 8,
    },
    scatteredOptionButton: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 8,
      paddingVertical: 10,
      borderRadius: 6,
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      gap: 6,
    },
    scatteredOptionText: {
      fontSize: 12,
      fontWeight: "600",
      color: colours.text,
      textAlign: "center",
    },
    scatteredOptionsHint: {
      fontSize: 10,
      color: colours.text,
      opacity: 0.7,
      textAlign: "center",
      marginTop: 6,
      fontStyle: "italic",
    },
    coverSizeHint: {
      fontSize: 9,
      color: colours.text,
      opacity: 0.6,
      textAlign: "center",
      marginTop: 4,
      fontStyle: "italic",
    },
  });

export default LayoutSelector;
