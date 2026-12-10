import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  Text,
  StyleSheet,
  View,
  TouchableOpacity,
  ScrollView,
  Platform,
  TextInput,
} from "react-native";
import { Crop } from "../types/types";
import { applyCoverImageSizeToUrl } from "../api/coverImageUrl";
import { formatCropAsGallery } from "./exportFormatters";
import { normaliseCoverUrl } from "./useResolvedCoverAssets";
import {
  wrapSnippetForPreview,
  BACKGROUND_PRESETS,
  TEXT_COLOR_PRESETS,
} from "./exportTokens";
import { lightColours } from "../styles/colours";
import { useTheme } from "../context/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { IconButton } from "../components/Button";
import Chip from "../components/Chip";
import ColourPickerRow from "./ColourPickerRow";
import { ExportSortMode, sortBooksForExport } from "../utils/bookHelpers";
import { CoverDimensionMap } from "../api/coverImageMeta";

// WebView is a native-only module — import conditionally to avoid web errors
let WebView: any = null;
if (Platform.OS !== "web") {
  WebView = require("react-native-webview").WebView;
}

interface GalleryPreviewProps {
  crop: Crop | null;
  includeIsbn: boolean;
  includeLibraryFields: boolean;
  includeOpenLibraryData: boolean;
  showFullHeader?: boolean;
  initialConfig?: any;
  onConfigChange?: (config: any) => void;
  onCodeReady?: (code: string) => void;
  coverDimensions?: CoverDimensionMap;
  isActive?: boolean;
  resolvedCoverMap?: Record<string, string>;
  borrowUrl?: string;
}

interface GalleryConfig {
  itemWidth: number;
  itemHeight: number;
  gap: number;
  showTitles: boolean;
  showTooltips: boolean;
  booksPerRow: number;
  showHeaderImage: boolean;
  showTitle: boolean;
  showSubtitle: boolean;
  backgroundColor: string;
  textColour: string;
  includeIsbn: boolean;
  includeLibraryFields: boolean;
  includeOpenLibraryData: boolean;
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

const defaultConfig: GalleryConfig = {
  itemWidth: 120,
  itemHeight: 185,
  gap: 8,
  showTitles: false,
  showTooltips: true,
  booksPerRow: 4,
  showHeaderImage: true,
  showTitle: true,
  showSubtitle: true,
  backgroundColor: "#ffffff",
  textColour: "#0071bb",
  includeIsbn: true,
  includeLibraryFields: false,
  includeOpenLibraryData: false,
  titleText: "",
  subtitleText: "",
  sortMode: "original",
};

const GalleryPreview: React.FC<GalleryPreviewProps> = ({
  crop,
  includeIsbn,
  includeLibraryFields,
  includeOpenLibraryData,
  showFullHeader = true,
  initialConfig,
  onConfigChange,
  onCodeReady,
  coverDimensions,
  isActive,
  resolvedCoverMap,
  borrowUrl,
}) => {
  const { colours, preferredCoverImageSize } = useTheme();
  const themedStyles = styles(colours);

  const [showConfigPanel, setShowConfigPanel] = useState(false);

  const [galleryConfig, setGalleryConfig] = useState<GalleryConfig>(() => {
    const defaultTitleText = crop?.name ?? "";
    const defaultSubtitleText = `${crop?.books?.length ?? 0} books`;
    if (!initialConfig)
      return {
        ...defaultConfig,
        titleText: defaultTitleText,
        subtitleText: defaultSubtitleText,
      };
    return {
      ...defaultConfig,
      ...initialConfig,
      itemWidth:
        typeof initialConfig.itemWidth === "number" &&
        !isNaN(initialConfig.itemWidth)
          ? Math.max(80, Math.min(200, initialConfig.itemWidth))
          : defaultConfig.itemWidth,
      itemHeight:
        typeof initialConfig.itemHeight === "number" &&
        !isNaN(initialConfig.itemHeight)
          ? Math.max(120, Math.min(300, initialConfig.itemHeight))
          : defaultConfig.itemHeight,
      booksPerRow:
        typeof initialConfig.booksPerRow === "number" &&
        !isNaN(initialConfig.booksPerRow)
          ? Math.max(1, Math.min(8, Math.floor(initialConfig.booksPerRow)))
          : defaultConfig.booksPerRow,
      gap:
        typeof initialConfig.gap === "number" && !isNaN(initialConfig.gap)
          ? Math.max(0, Math.min(40, initialConfig.gap))
          : defaultConfig.gap,
      showTitles: initialConfig.showTitles ?? defaultConfig.showTitles,
      showTooltips: initialConfig.showTooltips ?? defaultConfig.showTooltips,
      showHeaderImage:
        initialConfig.showHeaderImage ?? defaultConfig.showHeaderImage,
      showTitle:
        initialConfig.showTitle ??
        initialConfig.showHeaderText ??
        defaultConfig.showTitle,
      showSubtitle:
        initialConfig.showSubtitle ??
        initialConfig.showHeaderText ??
        defaultConfig.showSubtitle,
      backgroundColor:
        initialConfig.backgroundColor ?? defaultConfig.backgroundColor,
      textColour: initialConfig.textColour ?? defaultConfig.textColour,
      includeIsbn: initialConfig.includeIsbn ?? defaultConfig.includeIsbn,
      includeLibraryFields:
        initialConfig.includeLibraryFields ??
        defaultConfig.includeLibraryFields,
      includeOpenLibraryData:
        initialConfig.includeOpenLibraryData ??
        defaultConfig.includeOpenLibraryData,
      titleText: initialConfig.titleText ?? defaultTitleText,
      subtitleText: initialConfig.subtitleText ?? defaultSubtitleText,
    };
  });

  // Notify parent of config changes
  const onConfigChangeRef = useRef(onConfigChange);
  useEffect(() => {
    onConfigChangeRef.current = onConfigChange;
  });
  useEffect(() => {
    onConfigChangeRef.current?.(galleryConfig);
  }, [galleryConfig]);

  const sortedCrop = useMemo(() => {
    if (!crop) return null;
    return {
      ...crop,
      books: sortBooksForExport(crop.books, galleryConfig.sortMode),
    };
  }, [crop, galleryConfig.sortMode]);

  const cropForGallery = useMemo(() => {
    if (!sortedCrop) return null;

    return {
      ...sortedCrop,
      books: sortedCrop.books.map((book) => {
        const canonicalCoverUrl = applyCoverImageSizeToUrl(
          normaliseCoverUrl(book.CoverURL),
          preferredCoverImageSize,
        );
        if (!canonicalCoverUrl) {
          return book;
        }

        return {
          ...book,
          CoverURL: canonicalCoverUrl,
        };
      }),
    };
  }, [preferredCoverImageSize, sortedCrop]);

  // Generate HTML code from the formatter — this IS the exported code
  const htmlCode = useMemo(() => {
    if (!cropForGallery) return "";
    return formatCropAsGallery(
      cropForGallery,
      galleryConfig.includeIsbn,
      galleryConfig.includeLibraryFields,
      false,
      true, // legacy showFullHeader — overridden by config fields below
      {
        ...galleryConfig,
        showHeaderImage: galleryConfig.showHeaderImage,
        showTitle: galleryConfig.showTitle,
        showSubtitle: galleryConfig.showSubtitle,
        backgroundColor: galleryConfig.backgroundColor,
        textColour: galleryConfig.textColour,
        coverImageSize: preferredCoverImageSize,
        coverDimensions,
        borrowUrl,
      },
    );
  }, [
    cropForGallery,
    galleryConfig,
    coverDimensions,
    preferredCoverImageSize,
    borrowUrl,
  ]);

  // Surface the generated code to the parent (for copy/download)
  useEffect(() => {
    if (onCodeReady && htmlCode && isActive) {
      onCodeReady(htmlCode);
    }
  }, [htmlCode, onCodeReady, isActive]);

  // Wrap snippet in a minimal full document for WebView display
  const previewHtml = useMemo(
    () => (htmlCode ? wrapSnippetForPreview(htmlCode) : ""),
    [htmlCode],
  );

  if (!crop) return null;

  const updateCoverWidth = (value: number) => {
    setGalleryConfig((prev) => ({
      ...prev,
      itemWidth: Math.max(50, Math.min(250, value)),
    }));
  };

  // itemHeight is persisted under its original key but now caps cover height.
  const updateMaxCoverHeight = (value: number) => {
    setGalleryConfig((prev) => ({
      ...prev,
      itemHeight: Math.max(75, Math.min(380, value)),
    }));
  };

  const updateGap = (value: number) => {
    setGalleryConfig((prev) => ({
      ...prev,
      gap: Math.max(0, Math.min(40, value)),
    }));
  };

  const updateBooksPerRow = (value: number) => {
    setGalleryConfig((prev) => ({
      ...prev,
      booksPerRow: Math.max(1, Math.min(8, value)),
    }));
  };

  const toggleConfigOption = (option: keyof GalleryConfig) => {
    if (typeof galleryConfig[option] === "boolean") {
      setGalleryConfig((prev) => ({ ...prev, [option]: !prev[option] }));
    }
  };

  return (
    <View style={themedStyles.container}>
      {/* Header */}
      <View style={themedStyles.panelHeader}>
        <View style={themedStyles.panelTitleContainer}>
          <Text style={themedStyles.panelTitle}>Visual Preview</Text>
          <Text style={themedStyles.panelSubtitle}>
            Live preview — hover effects work here
          </Text>
        </View>
        <IconButton
          icon="options-outline"
          accessibilityLabel={
            showConfigPanel ? "Hide gallery options" : "Show gallery options"
          }
          variant={showConfigPanel ? "primary" : "neutral"}
          size="md"
          onPress={() => setShowConfigPanel(!showConfigPanel)}
        />
      </View>

      {/* Main content */}
      <View style={themedStyles.contentArea}>
        {/* Config panel */}
        {showConfigPanel && (
          <View
            style={[
              themedStyles.configPanel,
              Platform.OS !== "web" && themedStyles.configPanelOverlay,
            ]}
          >
            <Text style={themedStyles.configTitle}>Gallery Configuration</Text>

            <ScrollView
              style={themedStyles.configScrollView}
              showsVerticalScrollIndicator={true}
              nestedScrollEnabled={true}
            >
              {/* Item size */}
              <View style={themedStyles.configSection}>
                <Text style={themedStyles.configSectionTitle}>Sort order</Text>
                <View style={themedStyles.sortOptionsWrap}>
                  {SORT_OPTIONS.map((option) => (
                    <Chip
                      key={option.value}
                      label={option.label}
                      selected={galleryConfig.sortMode === option.value}
                      tone="primary"
                      size="sm"
                      onPress={() =>
                        setGalleryConfig((prev) => ({
                          ...prev,
                          sortMode: option.value,
                        }))
                      }
                    />
                  ))}
                </View>
              </View>

              <View style={themedStyles.configSection}>
                <Text style={themedStyles.configLabel}>
                  Cover width: {galleryConfig.itemWidth}px
                </Text>
                <View style={themedStyles.configButtons}>
                  <IconButton
                    icon="remove"
                    accessibilityLabel="Decrease cover width"
                    variant="neutral"
                    size="sm"
                    onPress={() =>
                      updateCoverWidth(galleryConfig.itemWidth - 10)
                    }
                    disabled={galleryConfig.itemWidth <= 50}
                  />
                  <IconButton
                    icon="add"
                    accessibilityLabel="Increase cover width"
                    variant="neutral"
                    size="sm"
                    onPress={() =>
                      updateCoverWidth(galleryConfig.itemWidth + 10)
                    }
                    disabled={galleryConfig.itemWidth >= 250}
                  />
                </View>
              </View>

              <View style={themedStyles.configSection}>
                <Text style={themedStyles.configLabel}>
                  Max cover height: {galleryConfig.itemHeight}px
                </Text>
                <View style={themedStyles.configButtons}>
                  <IconButton
                    icon="remove"
                    accessibilityLabel="Decrease maximum cover height"
                    variant="neutral"
                    size="sm"
                    onPress={() =>
                      updateMaxCoverHeight(galleryConfig.itemHeight - 10)
                    }
                    disabled={galleryConfig.itemHeight <= 75}
                  />
                  <IconButton
                    icon="add"
                    accessibilityLabel="Increase maximum cover height"
                    variant="neutral"
                    size="sm"
                    onPress={() =>
                      updateMaxCoverHeight(galleryConfig.itemHeight + 10)
                    }
                    disabled={galleryConfig.itemHeight >= 380}
                  />
                </View>
              </View>

              {/* Gap between covers */}
              <View style={themedStyles.configSection}>
                <Text style={themedStyles.configLabel}>
                  Cover gap: {galleryConfig.gap}px
                </Text>
                <View style={themedStyles.configButtons}>
                  <IconButton
                    icon="remove"
                    accessibilityLabel="Decrease cover gap"
                    variant="neutral"
                    size="sm"
                    onPress={() => updateGap(galleryConfig.gap - 1)}
                    disabled={galleryConfig.gap <= 0}
                  />
                  <IconButton
                    icon="add"
                    accessibilityLabel="Increase cover gap"
                    variant="neutral"
                    size="sm"
                    onPress={() => updateGap(galleryConfig.gap + 1)}
                    disabled={galleryConfig.gap >= 40}
                  />
                </View>
              </View>

              {/* Books per row */}
              <View style={themedStyles.configSection}>
                <Text style={themedStyles.configLabel}>Books per row</Text>
                <View style={themedStyles.stepperRow}>
                  <IconButton
                    icon="remove"
                    accessibilityLabel="Decrease books per row"
                    variant="neutral"
                    size="sm"
                    onPress={() =>
                      updateBooksPerRow(galleryConfig.booksPerRow - 1)
                    }
                    disabled={galleryConfig.booksPerRow <= 1}
                  />
                  <Text style={themedStyles.stepperValue}>
                    {galleryConfig.booksPerRow}
                  </Text>
                  <IconButton
                    icon="add"
                    accessibilityLabel="Increase books per row"
                    variant="neutral"
                    size="sm"
                    onPress={() =>
                      updateBooksPerRow(galleryConfig.booksPerRow + 1)
                    }
                    disabled={galleryConfig.booksPerRow >= 8}
                  />
                </View>
              </View>

              {/* Display options */}
              <View style={themedStyles.configSection}>
                <Text style={themedStyles.configSectionTitle}>
                  Display Options
                </Text>

                <TouchableOpacity
                  style={themedStyles.configToggle}
                  onPress={() => toggleConfigOption("showHeaderImage")}
                >
                  <View
                    style={[
                      themedStyles.checkbox,
                      galleryConfig.showHeaderImage &&
                        themedStyles.checkboxChecked,
                    ]}
                  >
                    {galleryConfig.showHeaderImage && (
                      <Ionicons name="checkmark" size={12} color="white" />
                    )}
                  </View>
                  <Text style={themedStyles.configToggleText}>
                    Show header image
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={themedStyles.configToggle}
                  onPress={() => toggleConfigOption("showTitle")}
                >
                  <View
                    style={[
                      themedStyles.checkbox,
                      galleryConfig.showTitle && themedStyles.checkboxChecked,
                    ]}
                  >
                    {galleryConfig.showTitle && (
                      <Ionicons name="checkmark" size={12} color="white" />
                    )}
                  </View>
                  <Text style={themedStyles.configToggleText}>Show title</Text>
                </TouchableOpacity>

                <TextInput
                  style={[
                    themedStyles.configTextInput,
                    !galleryConfig.showTitle &&
                      themedStyles.configTextInputDisabled,
                  ]}
                  value={galleryConfig.titleText}
                  onChangeText={(text) =>
                    setGalleryConfig((prev) => ({ ...prev, titleText: text }))
                  }
                  placeholder={crop?.name ?? "Title"}
                  placeholderTextColor={colours.idleText}
                  editable={galleryConfig.showTitle}
                />

                <TouchableOpacity
                  style={themedStyles.configToggle}
                  onPress={() => toggleConfigOption("showSubtitle")}
                >
                  <View
                    style={[
                      themedStyles.checkbox,
                      galleryConfig.showSubtitle &&
                        themedStyles.checkboxChecked,
                    ]}
                  >
                    {galleryConfig.showSubtitle && (
                      <Ionicons name="checkmark" size={12} color="white" />
                    )}
                  </View>
                  <Text style={themedStyles.configToggleText}>
                    Show subtitle
                  </Text>
                </TouchableOpacity>

                <TextInput
                  style={[
                    themedStyles.configTextInput,
                    !galleryConfig.showSubtitle &&
                      themedStyles.configTextInputDisabled,
                  ]}
                  value={galleryConfig.subtitleText}
                  onChangeText={(text) =>
                    setGalleryConfig((prev) => ({
                      ...prev,
                      subtitleText: text,
                    }))
                  }
                  placeholder={`${crop?.books?.length ?? 0} books`}
                  placeholderTextColor={colours.idleText}
                  editable={galleryConfig.showSubtitle}
                />

                <TouchableOpacity
                  style={themedStyles.configToggle}
                  onPress={() => toggleConfigOption("showTitles")}
                >
                  <View
                    style={[
                      themedStyles.checkbox,
                      galleryConfig.showTitles && themedStyles.checkboxChecked,
                    ]}
                  >
                    {galleryConfig.showTitles && (
                      <Ionicons name="checkmark" size={12} color="white" />
                    )}
                  </View>
                  <Text style={themedStyles.configToggleText}>
                    Show book titles
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={themedStyles.configToggle}
                  onPress={() => toggleConfigOption("showTooltips")}
                >
                  <View
                    style={[
                      themedStyles.checkbox,
                      galleryConfig.showTooltips &&
                        themedStyles.checkboxChecked,
                    ]}
                  >
                    {galleryConfig.showTooltips && (
                      <Ionicons name="checkmark" size={12} color="white" />
                    )}
                  </View>
                  <Text style={themedStyles.configToggleText}>
                    Show hover tooltips
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Background colour */}
              <View style={themedStyles.configSection}>
                <Text style={themedStyles.configSectionTitle}>Background</Text>
                <ColourPickerRow
                  value={galleryConfig.backgroundColor}
                  onChange={(colour) =>
                    setGalleryConfig((prev) => ({
                      ...prev,
                      backgroundColor: colour,
                    }))
                  }
                  presets={BACKGROUND_PRESETS}
                />
              </View>

              {/* Text colour */}
              <View style={themedStyles.configSection}>
                <Text style={themedStyles.configSectionTitle}>Text Colour</Text>
                <ColourPickerRow
                  value={galleryConfig.textColour}
                  onChange={(colour) =>
                    setGalleryConfig((prev) => ({
                      ...prev,
                      textColour: colour,
                    }))
                  }
                  presets={TEXT_COLOR_PRESETS}
                />
              </View>

              {/* Additional data */}
              <View style={themedStyles.configSection}>
                <Text style={themedStyles.configSectionTitle}>
                  Additional Data
                </Text>

                <TouchableOpacity
                  style={themedStyles.configToggle}
                  onPress={() => toggleConfigOption("includeIsbn")}
                >
                  <View
                    style={[
                      themedStyles.checkbox,
                      galleryConfig.includeIsbn && themedStyles.checkboxChecked,
                    ]}
                  >
                    {galleryConfig.includeIsbn && (
                      <Ionicons name="checkmark" size={12} color="white" />
                    )}
                  </View>
                  <Text style={themedStyles.configToggleText}>
                    Include ISBN
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={themedStyles.configToggle}
                  onPress={() => toggleConfigOption("includeLibraryFields")}
                >
                  <View
                    style={[
                      themedStyles.checkbox,
                      galleryConfig.includeLibraryFields &&
                        themedStyles.checkboxChecked,
                    ]}
                  >
                    {galleryConfig.includeLibraryFields && (
                      <Ionicons name="checkmark" size={12} color="white" />
                    )}
                  </View>
                  <Text style={themedStyles.configToggleText}>
                    Include library fields
                  </Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        )}

        {/* WebView preview — renders the exact same HTML as the export */}
        <View
          style={[
            themedStyles.previewArea,
            Platform.OS === "web" &&
              showConfigPanel &&
              themedStyles.previewAreaWithConfig,
          ]}
        >
          {Platform.OS === "web" ? (
            // @ts-ignore — iframe is valid HTML on web
            <iframe
              srcDoc={previewHtml}
              style={{ flex: 1, border: "none", width: "100%", height: "100%" }}
              title="Gallery Preview"
              sandbox="allow-scripts allow-same-origin"
            />
          ) : (
            WebView && (
              <WebView
                source={{ html: previewHtml }}
                style={{ flex: 1 }}
                originWhitelist={["*"]}
                scalesPageToFit={false}
                showsVerticalScrollIndicator
                javaScriptEnabled
              />
            )
          )}
        </View>
      </View>
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    contentArea: {
      flex: 1,
      flexDirection: "row",
    },
    panelHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      padding: 16,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    panelTitleContainer: {
      flex: 1,
    },
    panelTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 4,
    },
    panelSubtitle: {
      fontSize: 14,
      color: colours.idleText,
    },
    configPanel: {
      width: "33.333%",
      backgroundColor: colours.panelBackground,
      borderRightWidth: 1,
      borderRightColor: colours.border,
      padding: 16,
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
    configButtons: {
      flexDirection: "row",
      gap: 8,
    },
    sortOptionsWrap: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    stepperRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 0,
    },
    stepperValue: {
      width: 36,
      textAlign: "center",
      fontSize: 15,
      fontWeight: "600",
      color: colours.text,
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
    previewArea: {
      flex: 1,
      backgroundColor: "#ffffff",
    },
    previewAreaWithConfig: {
      width: "66.667%",
    },
    configPanelOverlay: {
      position: "absolute",
      right: 0,
      top: 0,
      bottom: 0,
      width: 312,
      zIndex: 10,
      borderRightWidth: 0,
      borderLeftWidth: 1,
      borderLeftColor: colours.border,
    },
  });

export default GalleryPreview;
