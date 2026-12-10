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
import { formatCropAsHTML } from "./exportFormatters";
import { normaliseCoverUrl } from "./useResolvedCoverAssets";
import {
  BACKGROUND_PRESETS,
  TEXT_COLOR_PRESETS,
  wrapSnippetForPreview,
} from "./exportTokens";
import { lightColours } from "../styles/colours";
import { useTheme } from "../context/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { IconButton } from "../components/Button";
import ButtonGroup from "../components/ButtonGroup";
import Chip from "../components/Chip";
import ColourPickerRow from "./ColourPickerRow";
import { ExportSortMode, sortBooksForExport } from "../utils/bookHelpers";

// WebView is a native-only module — import conditionally to avoid web errors
let WebView: any = null;
if (Platform.OS !== "web") {
  WebView = require("react-native-webview").WebView;
}

interface HTMLPreviewProps {
  crop: Crop | null;
  includeIsbn: boolean;
  includeLibraryFields: boolean;
  showFullHeader?: boolean;
  initialConfig?: any;
  onConfigChange?: (config: any) => void;
  onCodeReady?: (code: string) => void;
  isActive?: boolean;
  resolvedCoverMap?: Record<string, string>;
  borrowUrl?: string;
}

interface HTMLConfig {
  showHeaderImage: boolean;
  showTitle: boolean;
  showSubtitle: boolean;
  showNumbers: boolean;
  includeIsbn: boolean;
  includeLibraryFields: boolean;
  includeMetadata: boolean;
  reformatAuthor: boolean;
  backgroundColor: string;
  textColour: string;
  layout: "cover-left" | "cover-right" | "cover-center";
  showBranding: boolean;
  titleText: string;
  subtitleText: string;
  coverWidth: number;
  itemSpacing: number;
  sortMode: ExportSortMode;
}

const SORT_OPTIONS: Array<{ label: string; value: ExportSortMode }> = [
  { label: "Original", value: "original" },
  { label: "Title A-Z", value: "title-asc" },
  { label: "Author A-Z", value: "author-asc" },
  { label: "Title Z-A", value: "title-desc" },
  { label: "Author Z-A", value: "author-desc" },
];

const HTMLPreview: React.FC<HTMLPreviewProps> = ({
  crop,
  includeIsbn,
  includeLibraryFields,
  showFullHeader = true,
  initialConfig,
  onConfigChange,
  onCodeReady,
  isActive,
  resolvedCoverMap,
  borrowUrl,
}) => {
  const { colours, preferredCoverImageSize } = useTheme();
  const themedStyles = styles(colours);

  const [showConfigPanel, setShowConfigPanel] = useState(false);

  const [htmlConfig, setHtmlConfig] = useState<HTMLConfig>({
    showHeaderImage: true,
    showTitle: true,
    showSubtitle: true,
    showNumbers: true,
    includeIsbn: true,
    includeLibraryFields: false,
    includeMetadata: false,
    reformatAuthor: false,
    backgroundColor: "#ffffff",
    textColour: "#0071bb",
    layout: "cover-left",
    titleText: crop?.name ?? "",
    subtitleText: `${crop?.books?.length ?? 0} books`,
    coverWidth: 120,
    itemSpacing: 36,
    sortMode: "original",
    ...initialConfig,
    // Keep branding disabled by default while the control is hidden.
    showBranding: false,
  });

  const sortedCrop = useMemo(() => {
    if (!crop) return null;
    return {
      ...crop,
      books: sortBooksForExport(crop.books, htmlConfig.sortMode),
    };
  }, [crop, htmlConfig.sortMode]);

  const cropForHtml = useMemo(() => {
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

  const htmlCode = useMemo(() => {
    if (!cropForHtml) return "";
    return formatCropAsHTML(
      cropForHtml,
      htmlConfig.includeIsbn,
      htmlConfig.includeLibraryFields,
      htmlConfig.showHeaderImage,
      htmlConfig.showTitle,
      htmlConfig.showSubtitle,
      htmlConfig.showNumbers,
      htmlConfig.reformatAuthor,
      undefined,
      htmlConfig.backgroundColor,
      htmlConfig.layout,
      htmlConfig.textColour,
      htmlConfig.showBranding,
      htmlConfig.titleText,
      htmlConfig.subtitleText,
      htmlConfig.coverWidth,
      htmlConfig.itemSpacing,
      htmlConfig.includeMetadata,
      preferredCoverImageSize,
      borrowUrl,
    );
  }, [
    cropForHtml,
    htmlConfig.includeIsbn,
    htmlConfig.includeLibraryFields,
    htmlConfig.includeMetadata,
    htmlConfig.showHeaderImage,
    htmlConfig.showTitle,
    htmlConfig.showSubtitle,
    htmlConfig.showNumbers,
    htmlConfig.reformatAuthor,
    htmlConfig.backgroundColor,
    htmlConfig.textColour,
    htmlConfig.layout,
    htmlConfig.showBranding,
    htmlConfig.titleText,
    htmlConfig.subtitleText,
    htmlConfig.coverWidth,
    htmlConfig.itemSpacing,
    preferredCoverImageSize,
    borrowUrl,
  ]);

  // Wrap snippet in a minimal full document for WebView display
  const previewHtml = useMemo(
    () => (htmlCode ? wrapSnippetForPreview(htmlCode) : ""),
    [htmlCode],
  );

  // Notify parent of config changes
  const onConfigChangeRef = useRef(onConfigChange);
  useEffect(() => {
    onConfigChangeRef.current = onConfigChange;
  });
  useEffect(() => {
    onConfigChangeRef.current?.(htmlConfig);
  }, [htmlConfig]);

  // Surface the generated code to the parent (for copy/download)
  useEffect(() => {
    if (onCodeReady && htmlCode && isActive) {
      onCodeReady(htmlCode);
    }
  }, [htmlCode, onCodeReady, isActive]);

  if (!crop) return null;

  const toggleConfigOption = (option: keyof HTMLConfig) => {
    if (typeof htmlConfig[option] === "boolean") {
      setHtmlConfig((prev) => ({ ...prev, [option]: !prev[option] }));
    }
  };

  return (
    <View style={themedStyles.container}>
      {/* Header */}
      <View style={themedStyles.panelHeader}>
        <View style={themedStyles.panelTitleContainer}>
          <Text style={themedStyles.panelTitle}>Visual Preview</Text>
          <Text style={themedStyles.panelSubtitle}>
            Live preview — matches exported HTML exactly
          </Text>
        </View>
        <IconButton
          icon="options-outline"
          accessibilityLabel={
            showConfigPanel ? "Hide HTML options" : "Show HTML options"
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
            <Text style={themedStyles.configTitle}>HTML Configuration</Text>

            <ScrollView
              style={themedStyles.configScrollView}
              showsVerticalScrollIndicator={true}
              nestedScrollEnabled={true}
            >
              {/* Header Options */}
              <View style={themedStyles.configSection}>
                <Text style={themedStyles.configSectionTitle}>Sort order</Text>
                <View style={themedStyles.sortOptionsWrap}>
                  {SORT_OPTIONS.map((option) => (
                    <Chip
                      key={option.value}
                      label={option.label}
                      selected={htmlConfig.sortMode === option.value}
                      tone="primary"
                      size="sm"
                      onPress={() =>
                        setHtmlConfig((prev) => ({
                          ...prev,
                          sortMode: option.value,
                        }))
                      }
                    />
                  ))}
                </View>
              </View>

              <View style={themedStyles.configSection}>
                <Text style={themedStyles.configSectionTitle}>
                  Header Options
                </Text>

                {/*
                <TouchableOpacity
                  style={themedStyles.configToggle}
                  onPress={() => toggleConfigOption("showBranding")}
                >
                  <View
                    style={[
                      themedStyles.checkbox,
                      htmlConfig.showBranding && themedStyles.checkboxChecked,
                    ]}
                  >
                    {htmlConfig.showBranding && (
                      <Ionicons name="checkmark" size={12} color="white" />
                    )}
                  </View>
                  <Text style={themedStyles.configToggleText}>
                    Show branding (header &amp; footer)
                  </Text>
                </TouchableOpacity>
                */}

                <TouchableOpacity
                  style={themedStyles.configToggle}
                  onPress={() => toggleConfigOption("showHeaderImage")}
                >
                  <View
                    style={[
                      themedStyles.checkbox,
                      htmlConfig.showHeaderImage &&
                        themedStyles.checkboxChecked,
                    ]}
                  >
                    {htmlConfig.showHeaderImage && (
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
                      htmlConfig.showTitle && themedStyles.checkboxChecked,
                    ]}
                  >
                    {htmlConfig.showTitle && (
                      <Ionicons name="checkmark" size={12} color="white" />
                    )}
                  </View>
                  <Text style={themedStyles.configToggleText}>Show title</Text>
                </TouchableOpacity>

                <TextInput
                  style={[
                    themedStyles.configTextInput,
                    !htmlConfig.showTitle &&
                      themedStyles.configTextInputDisabled,
                  ]}
                  value={htmlConfig.titleText}
                  onChangeText={(text) =>
                    setHtmlConfig((prev) => ({ ...prev, titleText: text }))
                  }
                  placeholder={crop?.name ?? "Title"}
                  placeholderTextColor={colours.idleText}
                  editable={htmlConfig.showTitle}
                />

                <TouchableOpacity
                  style={themedStyles.configToggle}
                  onPress={() => toggleConfigOption("showSubtitle")}
                >
                  <View
                    style={[
                      themedStyles.checkbox,
                      htmlConfig.showSubtitle && themedStyles.checkboxChecked,
                    ]}
                  >
                    {htmlConfig.showSubtitle && (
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
                    !htmlConfig.showSubtitle &&
                      themedStyles.configTextInputDisabled,
                  ]}
                  value={htmlConfig.subtitleText}
                  onChangeText={(text) =>
                    setHtmlConfig((prev) => ({ ...prev, subtitleText: text }))
                  }
                  placeholder={`${crop?.books?.length ?? 0} books`}
                  placeholderTextColor={colours.idleText}
                  editable={htmlConfig.showSubtitle}
                />

                <TouchableOpacity
                  style={themedStyles.configToggle}
                  onPress={() => toggleConfigOption("showNumbers")}
                >
                  <View
                    style={[
                      themedStyles.checkbox,
                      htmlConfig.showNumbers && themedStyles.checkboxChecked,
                    ]}
                  >
                    {htmlConfig.showNumbers && (
                      <Ionicons name="checkmark" size={12} color="white" />
                    )}
                  </View>
                  <Text style={themedStyles.configToggleText}>
                    Show item numbers
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Layout */}
              <View style={themedStyles.configSection}>
                <Text style={themedStyles.configSectionTitle}>Layout</Text>

                <Text style={themedStyles.configLabel}>
                  Cover width: {htmlConfig.coverWidth}px
                </Text>
                <View
                  style={[themedStyles.configButtons, { marginBottom: 12 }]}
                >
                  <IconButton
                    icon="remove"
                    accessibilityLabel="Decrease cover width"
                    variant="neutral"
                    size="sm"
                    onPress={() =>
                      setHtmlConfig((prev) => ({
                        ...prev,
                        coverWidth: Math.max(60, prev.coverWidth - 10),
                      }))
                    }
                    disabled={htmlConfig.coverWidth <= 60}
                  />
                  <IconButton
                    icon="add"
                    accessibilityLabel="Increase cover width"
                    variant="neutral"
                    size="sm"
                    onPress={() =>
                      setHtmlConfig((prev) => ({
                        ...prev,
                        coverWidth: Math.min(200, prev.coverWidth + 10),
                      }))
                    }
                    disabled={htmlConfig.coverWidth >= 200}
                  />
                </View>

                <Text style={themedStyles.configLabel}>
                  Item spacing: {htmlConfig.itemSpacing}px
                </Text>
                <View
                  style={[themedStyles.configButtons, { marginBottom: 12 }]}
                >
                  <IconButton
                    icon="remove"
                    accessibilityLabel="Decrease item spacing"
                    variant="neutral"
                    size="sm"
                    onPress={() =>
                      setHtmlConfig((prev) => ({
                        ...prev,
                        itemSpacing: Math.max(0, prev.itemSpacing - 4),
                      }))
                    }
                    disabled={htmlConfig.itemSpacing <= 0}
                  />
                  <IconButton
                    icon="add"
                    accessibilityLabel="Increase item spacing"
                    variant="neutral"
                    size="sm"
                    onPress={() =>
                      setHtmlConfig((prev) => ({
                        ...prev,
                        itemSpacing: Math.min(80, prev.itemSpacing + 4),
                      }))
                    }
                    disabled={htmlConfig.itemSpacing >= 80}
                  />
                </View>

                <Text style={themedStyles.configLabel}>Cover position</Text>
                <ButtonGroup style={themedStyles.layoutButtonGroup}>
                  <Chip
                    label="Left"
                    selected={htmlConfig.layout === "cover-left"}
                    tone="primary"
                    size="sm"
                    onPress={() =>
                      setHtmlConfig((prev) => ({
                        ...prev,
                        layout: "cover-left",
                      }))
                    }
                  />
                  <Chip
                    label="Right"
                    selected={htmlConfig.layout === "cover-right"}
                    tone="primary"
                    size="sm"
                    onPress={() =>
                      setHtmlConfig((prev) => ({
                        ...prev,
                        layout: "cover-right",
                      }))
                    }
                  />
                  <Chip
                    label="Centre"
                    selected={htmlConfig.layout === "cover-center"}
                    tone="primary"
                    size="sm"
                    onPress={() =>
                      setHtmlConfig((prev) => ({
                        ...prev,
                        layout: "cover-center",
                      }))
                    }
                  />
                </ButtonGroup>
              </View>

              {/* Background Colour */}
              <View style={themedStyles.configSection}>
                <Text style={themedStyles.configSectionTitle}>Background</Text>
                <ColourPickerRow
                  value={htmlConfig.backgroundColor}
                  onChange={(colour) =>
                    setHtmlConfig((prev) => ({
                      ...prev,
                      backgroundColor: colour,
                    }))
                  }
                  presets={BACKGROUND_PRESETS}
                />
              </View>

              {/* Text Colour */}
              <View style={themedStyles.configSection}>
                <Text style={themedStyles.configSectionTitle}>Text Colour</Text>
                <ColourPickerRow
                  value={htmlConfig.textColour}
                  onChange={(colour) =>
                    setHtmlConfig((prev) => ({ ...prev, textColour: colour }))
                  }
                  presets={TEXT_COLOR_PRESETS}
                />
              </View>

              {/* Data Options */}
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
                      htmlConfig.includeIsbn && themedStyles.checkboxChecked,
                    ]}
                  >
                    {htmlConfig.includeIsbn && (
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
                      htmlConfig.includeLibraryFields &&
                        themedStyles.checkboxChecked,
                    ]}
                  >
                    {htmlConfig.includeLibraryFields && (
                      <Ionicons name="checkmark" size={12} color="white" />
                    )}
                  </View>
                  <Text style={themedStyles.configToggleText}>
                    Include library fields
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={themedStyles.configToggle}
                  onPress={() => toggleConfigOption("includeMetadata")}
                >
                  <View
                    style={[
                      themedStyles.checkbox,
                      htmlConfig.includeMetadata &&
                        themedStyles.checkboxChecked,
                    ]}
                  >
                    {htmlConfig.includeMetadata && (
                      <Ionicons name="checkmark" size={12} color="white" />
                    )}
                  </View>
                  <Text style={themedStyles.configToggleText}>
                    Include metadata
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={themedStyles.configToggle}
                  onPress={() => toggleConfigOption("reformatAuthor")}
                >
                  <View
                    style={[
                      themedStyles.checkbox,
                      htmlConfig.reformatAuthor && themedStyles.checkboxChecked,
                    ]}
                  >
                    {htmlConfig.reformatAuthor && (
                      <Ionicons name="checkmark" size={12} color="white" />
                    )}
                  </View>
                  <Text style={themedStyles.configToggleText}>
                    Reformat author (First Last)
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
              title="HTML Preview"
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
    configButtons: {
      flexDirection: "row",
      gap: 8,
    },
    sortOptionsWrap: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    layoutButtonGroup: {
      borderRadius: 999,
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

export default HTMLPreview;
