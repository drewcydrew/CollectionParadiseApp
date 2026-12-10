import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  Text,
  StyleSheet,
  View,
  TouchableOpacity,
  Platform,
} from "react-native";
import { Crop } from "../types/types";
import { applyCoverImageSizeToUrl } from "../api/coverImageUrl";
import { formatCropAsCarousel } from "./exportFormatters";
import { normaliseCoverUrl } from "./useResolvedCoverAssets";
import { wrapSnippetForPreview } from "./exportTokens";
import { lightColours } from "../styles/colours";
import { useTheme } from "../context/ThemeContext";
import { IconButton } from "../components/Button";
import CarouselConfigPanel from "./CarouselConfigPanel";
import { ExportSortMode, sortBooksForExport } from "../utils/bookHelpers";
import { CoverDimensionMap } from "../api/coverImageMeta";

// WebView is a native-only module — import conditionally to avoid web errors
let WebView: any = null;
if (Platform.OS !== "web") {
  WebView = require("react-native-webview").WebView;
}

interface CarouselPreviewProps {
  crop: Crop | null;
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

interface CarouselConfig {
  includeIsbn: boolean;
  includeLibraryFields: boolean;
  includeOpenLibraryData: boolean;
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

const defaultConfig: CarouselConfig = {
  includeIsbn: true,
  includeLibraryFields: false,
  includeOpenLibraryData: false,
  cardsPerView: 4,
  itemWidth: 130,
  itemHeight: 200,
  gap: 8,
  showTitles: false,
  showArrows: true,
  overlayArrows: true,
  showIndicators: true,
  showTooltips: true,
  showTitle: true,
  showSubtitle: true,
  textColour: "#0071bb",
  backgroundColor: "#ffffff",
  titleText: "",
  subtitleText: "",
  sortMode: "original",
};

const CarouselPreview: React.FC<CarouselPreviewProps> = ({
  crop,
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

  const [carouselConfig, setCarouselConfig] = useState<CarouselConfig>(() => {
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
      showTitles: initialConfig.showTitles ?? defaultConfig.showTitles,
      showArrows: initialConfig.showArrows ?? defaultConfig.showArrows,
      showIndicators:
        initialConfig.showIndicators ?? defaultConfig.showIndicators,
      showTooltips: initialConfig.showTooltips ?? defaultConfig.showTooltips,
      showTitle: initialConfig.showTitle ?? defaultConfig.showTitle,
      showSubtitle: initialConfig.showSubtitle ?? defaultConfig.showSubtitle,
      includeIsbn: initialConfig.includeIsbn ?? defaultConfig.includeIsbn,
      includeLibraryFields:
        initialConfig.includeLibraryFields ??
        defaultConfig.includeLibraryFields,
      includeOpenLibraryData:
        initialConfig.includeOpenLibraryData ??
        defaultConfig.includeOpenLibraryData,
      gap: initialConfig.gap ?? defaultConfig.gap,
      overlayArrows: initialConfig.overlayArrows ?? defaultConfig.overlayArrows,
      textColour: initialConfig.textColour ?? defaultConfig.textColour,
      backgroundColor:
        initialConfig.backgroundColor ?? defaultConfig.backgroundColor,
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
    onConfigChangeRef.current?.(carouselConfig);
  }, [carouselConfig]);

  const sortedCrop = useMemo(() => {
    if (!crop) return null;
    return {
      ...crop,
      books: sortBooksForExport(crop.books, carouselConfig.sortMode),
    };
  }, [crop, carouselConfig.sortMode]);

  const resolvedCrop = useMemo(() => {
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
    if (!resolvedCrop) return "";
    return formatCropAsCarousel(resolvedCrop, {
      ...carouselConfig,
      backgroundColor: carouselConfig.backgroundColor,
      coverImageSize: preferredCoverImageSize,
      coverDimensions,
      borrowUrl,
    });
  }, [
    resolvedCrop,
    carouselConfig,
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

  const updateCardsPerView = (value: number) => {
    setCarouselConfig((prev) => ({
      ...prev,
      cardsPerView: Math.max(2, Math.min(8, value)),
    }));
  };

  const updateItemSize = (width: number, height: number, newGap?: number) => {
    setCarouselConfig((prev) => ({
      ...prev,
      itemWidth: Math.max(50, Math.min(250, width)),
      itemHeight: Math.max(75, Math.min(380, height)),
      ...(newGap !== undefined
        ? { gap: Math.max(0, Math.min(40, newGap)) }
        : {}),
    }));
  };

  const updateGap = (value: number) => {
    setCarouselConfig((prev) => ({
      ...prev,
      gap: Math.max(0, Math.min(40, value)),
    }));
  };

  const toggleConfigOption = (option: keyof CarouselConfig) => {
    if (typeof carouselConfig[option] === "boolean") {
      setCarouselConfig((prev) => ({ ...prev, [option]: !prev[option] }));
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
            showConfigPanel ? "Hide carousel options" : "Show carousel options"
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
              themedStyles.configPanelContainer,
              Platform.OS !== "web" && themedStyles.configPanelOverlay,
            ]}
          >
            <CarouselConfigPanel
              config={carouselConfig}
              onUpdateCardsPerView={updateCardsPerView}
              onUpdateItemSize={updateItemSize}
              onToggleConfigOption={toggleConfigOption}
              onUpdateBackgroundColor={(color) =>
                setCarouselConfig((prev) => ({
                  ...prev,
                  backgroundColor: color,
                }))
              }
              onUpdateTextColor={(color) =>
                setCarouselConfig((prev) => ({
                  ...prev,
                  textColour: color,
                }))
              }
              onUpdateGap={updateGap}
              onUpdateTitleText={(text) =>
                setCarouselConfig((prev) => ({ ...prev, titleText: text }))
              }
              onUpdateSubtitleText={(text) =>
                setCarouselConfig((prev) => ({ ...prev, subtitleText: text }))
              }
              onUpdateSortMode={(mode) =>
                setCarouselConfig((prev) => ({ ...prev, sortMode: mode }))
              }
            />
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
              title="Carousel Preview"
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
    configPanelContainer: {
      width: "33.333%",
      backgroundColor: colours.panelBackground,
      borderRightWidth: 1,
      borderRightColor: colours.border,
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

export default CarouselPreview;
