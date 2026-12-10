import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { IconButton } from "../components/Button";
import Chip from "../components/Chip";
import { lightColours } from "../styles/colours";
import { useTheme } from "../context/ThemeContext";
import { BACKGROUND_PRESETS, TEXT_COLOR_PRESETS } from "./exportTokens";
import ColourPickerRow from "./ColourPickerRow";
import { ExportSortMode } from "../utils/bookHelpers";

interface CarouselConfig {
  cardsPerView: number;
  itemWidth: number;
  itemHeight: number;
  gap: number;
  showTitles: boolean;
  showArrows: boolean;
  overlayArrows: boolean;
  showIndicators: boolean;
  showTooltips: boolean;
  showTitle: boolean;
  showSubtitle: boolean;
  textColour: string;
  backgroundColor: string;
  titleText: string;
  subtitleText: string;
  sortMode: ExportSortMode;
}

const SORT_OPTIONS: Array<{ label: string; value: ExportSortMode }> = [
  { label: "Original", value: "original" },
  { label: "Title A-Z", value: "title-asc" },
  { label: "Author A-Z", value: "author-asc" },
  { label: "Title Z-A", value: "title-desc" },
  { label: "Author Z-A", value: "author-desc" },
];

interface CarouselConfigPanelProps {
  config: CarouselConfig;
  onUpdateCardsPerView: (value: number) => void;
  onUpdateItemSize: (width: number, height: number, gap?: number) => void;
  onUpdateGap: (gap: number) => void;
  onToggleConfigOption: (option: keyof CarouselConfig) => void;
  onUpdateBackgroundColor: (color: string) => void;
  onUpdateTextColor: (color: string) => void;
  onUpdateTitleText: (text: string) => void;
  onUpdateSubtitleText: (text: string) => void;
  onUpdateSortMode: (mode: ExportSortMode) => void;
}

const CarouselConfigPanel: React.FC<CarouselConfigPanelProps> = ({
  config,
  onUpdateCardsPerView,
  onUpdateItemSize,
  onUpdateGap,
  onToggleConfigOption,
  onUpdateBackgroundColor,
  onUpdateTextColor,
  onUpdateTitleText,
  onUpdateSubtitleText,
  onUpdateSortMode,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  return (
    <View style={themedStyles.configPanel}>
      <Text style={themedStyles.configTitle}>Carousel Configuration</Text>

      <ScrollView
        style={themedStyles.configScrollView}
        showsVerticalScrollIndicator={true}
        nestedScrollEnabled={true}
      >
        <View style={themedStyles.configSection}>
          <Text style={themedStyles.configSectionTitle}>Sort order</Text>
          <View style={themedStyles.sortOptionsWrap}>
            {SORT_OPTIONS.map((option) => (
              <Chip
                key={option.value}
                label={option.label}
                selected={config.sortMode === option.value}
                tone="primary"
                size="sm"
                onPress={() => onUpdateSortMode(option.value)}
              />
            ))}
          </View>
        </View>

        {/* Cards per view */}
        <View style={themedStyles.configSection}>
          <Text style={themedStyles.configLabel}>
            Cards per view: {config.cardsPerView}
          </Text>
          <View style={themedStyles.configButtons}>
            <IconButton
              icon="remove"
              accessibilityLabel="Decrease cards per view"
              variant="neutral"
              size="sm"
              onPress={() => onUpdateCardsPerView(config.cardsPerView - 1)}
              disabled={config.cardsPerView <= 2}
            />
            <IconButton
              icon="add"
              accessibilityLabel="Increase cards per view"
              variant="neutral"
              size="sm"
              onPress={() => onUpdateCardsPerView(config.cardsPerView + 1)}
              disabled={config.cardsPerView >= 8}
            />
          </View>
        </View>

        {/* Cover width — heights follow each cover's true aspect ratio */}
        <View style={themedStyles.configSection}>
          <Text style={themedStyles.configLabel}>
            Cover width: {config.itemWidth}px
          </Text>
          <View style={themedStyles.configButtons}>
            <IconButton
              icon="remove"
              accessibilityLabel="Decrease cover width"
              variant="neutral"
              size="sm"
              onPress={() =>
                onUpdateItemSize(config.itemWidth - 10, config.itemHeight)
              }
              disabled={config.itemWidth <= 50}
            />
            <IconButton
              icon="add"
              accessibilityLabel="Increase cover width"
              variant="neutral"
              size="sm"
              onPress={() =>
                onUpdateItemSize(config.itemWidth + 10, config.itemHeight)
              }
              disabled={config.itemWidth >= 250}
            />
          </View>
        </View>

        <View style={themedStyles.configSection}>
          <Text style={themedStyles.configLabel}>
            Max cover height: {config.itemHeight}px
          </Text>
          <View style={themedStyles.configButtons}>
            <IconButton
              icon="remove"
              accessibilityLabel="Decrease maximum cover height"
              variant="neutral"
              size="sm"
              onPress={() =>
                onUpdateItemSize(config.itemWidth, config.itemHeight - 10)
              }
              disabled={config.itemHeight <= 75}
            />
            <IconButton
              icon="add"
              accessibilityLabel="Increase maximum cover height"
              variant="neutral"
              size="sm"
              onPress={() =>
                onUpdateItemSize(config.itemWidth, config.itemHeight + 10)
              }
              disabled={config.itemHeight >= 380}
            />
          </View>
        </View>

        {/* Gap between cards */}
        <View style={themedStyles.configSection}>
          <Text style={themedStyles.configLabel}>Card gap: {config.gap}px</Text>
          <View style={themedStyles.configButtons}>
            <IconButton
              icon="remove"
              accessibilityLabel="Decrease card gap"
              variant="neutral"
              size="sm"
              onPress={() => onUpdateGap(config.gap - 1)}
              disabled={config.gap <= 0}
            />
            <IconButton
              icon="add"
              accessibilityLabel="Increase card gap"
              variant="neutral"
              size="sm"
              onPress={() => onUpdateGap(config.gap + 1)}
              disabled={config.gap >= 40}
            />
          </View>
        </View>

        {/* Background colour */}
        <View style={themedStyles.configSection}>
          <Text style={themedStyles.configSectionTitle}>Background</Text>
          <ColourPickerRow
            value={config.backgroundColor}
            onChange={onUpdateBackgroundColor}
            presets={BACKGROUND_PRESETS}
          />
        </View>

        {/* Text colour */}
        <View style={themedStyles.configSection}>
          <Text style={themedStyles.configSectionTitle}>Text Colour</Text>
          <ColourPickerRow
            value={config.textColour}
            onChange={onUpdateTextColor}
            presets={TEXT_COLOR_PRESETS}
          />
        </View>

        {/* Toggle options */}
        <View style={themedStyles.configSection}>
          <Text style={themedStyles.configSectionTitle}>Display Options</Text>
          <TouchableOpacity
            style={themedStyles.configToggle}
            onPress={() => onToggleConfigOption("showTitle")}
          >
            <View
              style={[
                themedStyles.checkbox,
                config.showTitle && themedStyles.checkboxChecked,
              ]}
            >
              {config.showTitle && (
                <Ionicons name="checkmark" size={12} color="white" />
              )}
            </View>
            <Text style={themedStyles.configToggleText}>Show title</Text>
          </TouchableOpacity>

          <TextInput
            style={[
              themedStyles.configTextInput,
              !config.showTitle && themedStyles.configTextInputDisabled,
            ]}
            value={config.titleText}
            onChangeText={onUpdateTitleText}
            placeholder="Title"
            placeholderTextColor={colours.idleText}
            editable={config.showTitle}
          />

          <TouchableOpacity
            style={themedStyles.configToggle}
            onPress={() => onToggleConfigOption("showSubtitle")}
          >
            <View
              style={[
                themedStyles.checkbox,
                config.showSubtitle && themedStyles.checkboxChecked,
              ]}
            >
              {config.showSubtitle && (
                <Ionicons name="checkmark" size={12} color="white" />
              )}
            </View>
            <Text style={themedStyles.configToggleText}>Show subtitle</Text>
          </TouchableOpacity>

          <TextInput
            style={[
              themedStyles.configTextInput,
              !config.showSubtitle && themedStyles.configTextInputDisabled,
            ]}
            value={config.subtitleText}
            onChangeText={onUpdateSubtitleText}
            placeholder="Subtitle"
            placeholderTextColor={colours.idleText}
            editable={config.showSubtitle}
          />

          <TouchableOpacity
            style={themedStyles.configToggle}
            onPress={() => onToggleConfigOption("showTitles")}
          >
            <View
              style={[
                themedStyles.checkbox,
                config.showTitles && themedStyles.checkboxChecked,
              ]}
            >
              {config.showTitles && (
                <Ionicons name="checkmark" size={12} color="white" />
              )}
            </View>
            <Text style={themedStyles.configToggleText}>Show book titles</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={themedStyles.configToggle}
            onPress={() => onToggleConfigOption("showArrows")}
          >
            <View
              style={[
                themedStyles.checkbox,
                config.showArrows && themedStyles.checkboxChecked,
              ]}
            >
              {config.showArrows && (
                <Ionicons name="checkmark" size={12} color="white" />
              )}
            </View>
            <Text style={themedStyles.configToggleText}>
              Show navigation arrows
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              themedStyles.configToggle,
              !config.showArrows && themedStyles.configToggleDisabled,
            ]}
            onPress={() => onToggleConfigOption("overlayArrows")}
            disabled={!config.showArrows}
          >
            <View
              style={[
                themedStyles.checkbox,
                config.overlayArrows &&
                  config.showArrows &&
                  themedStyles.checkboxChecked,
              ]}
            >
              {config.overlayArrows && config.showArrows && (
                <Ionicons name="checkmark" size={12} color="white" />
              )}
            </View>
            <Text
              style={[
                themedStyles.configToggleText,
                !config.showArrows && themedStyles.configToggleTextDisabled,
              ]}
            >
              Overlay arrows on content
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={themedStyles.configToggle}
            onPress={() => onToggleConfigOption("showIndicators")}
          >
            <View
              style={[
                themedStyles.checkbox,
                config.showIndicators && themedStyles.checkboxChecked,
              ]}
            >
              {config.showIndicators && (
                <Ionicons name="checkmark" size={12} color="white" />
              )}
            </View>
            <Text style={themedStyles.configToggleText}>
              Show page indicators
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={themedStyles.configToggle}
            onPress={() => onToggleConfigOption("showTooltips")}
          >
            <View
              style={[
                themedStyles.checkbox,
                config.showTooltips && themedStyles.checkboxChecked,
              ]}
            >
              {config.showTooltips && (
                <Ionicons name="checkmark" size={12} color="white" />
              )}
            </View>
            <Text style={themedStyles.configToggleText}>
              Show hover tooltips
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    configPanel: {
      padding: 16,
      flex: 1,
    },
    configScrollView: {
      flex: 1,
    },
    configTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 16,
    },
    configSection: {
      marginBottom: 16,
    },
    configSectionTitle: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 12,
      marginTop: 8,
    },
    configLabel: {
      fontSize: 14,
      fontWeight: "500",
      color: colours.text,
      marginBottom: 8,
    },
    configSubLabel: {
      fontSize: 12,
      fontWeight: "400",
      color: colours.idleText,
      marginBottom: 6,
      marginTop: 8,
    },
    configButtons: {
      flexDirection: "row",
      gap: 8,
    },
    sortOptionsWrap: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    configToggle: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 8,
    },
    checkbox: {
      width: 16,
      height: 16,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 3,
      marginRight: 8,
      justifyContent: "center",
      alignItems: "center",
    },
    checkboxChecked: {
      backgroundColor: colours.primary,
      borderColor: colours.primary,
    },
    configToggleText: {
      fontSize: 14,
      color: colours.text,
    },
    configToggleDisabled: {
      opacity: 0.4,
    },
    configToggleTextDisabled: {
      color: colours.idleText,
    },
    configTextInput: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 6,
      paddingHorizontal: 10,
      paddingVertical: 6,
      fontSize: 13,
      color: colours.text,
      backgroundColor: colours.panelBackground,
      marginBottom: 10,
      marginTop: 2,
    },
    configTextInputDisabled: {
      opacity: 0.35,
    },
  });

export default CarouselConfigPanel;
