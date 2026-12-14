import React, { useState } from "react";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useTheme } from "../context/ThemeContext";
import {
  PDF_GALLERY_MAX_COLUMNS,
  PDF_GALLERY_MIN_COLUMNS,
  PdfExportPreferences,
  PdfLayout,
} from "../context/ExportPreferencesContext";
import { ExportSortMode } from "../utils/bookHelpers";
import { IconButton } from "../components/Button";
import Chip from "../components/Chip";

// WebView is a native-only module — import conditionally to avoid web errors
let WebView: any = null;
if (Platform.OS !== "web") {
  WebView = require("react-native-webview").WebView;
}

const SORT_OPTIONS: Array<{ label: string; value: ExportSortMode }> = [
  { label: "Original", value: "original" },
  { label: "Title A-Z", value: "title-asc" },
  { label: "Author A-Z", value: "author-asc" },
  { label: "Title Z-A", value: "title-desc" },
  { label: "Author Z-A", value: "author-desc" },
];

const LAYOUT_OPTIONS: Array<{ label: string; value: PdfLayout }> = [
  { label: "List", value: "list" },
  { label: "Gallery", value: "gallery" },
];

const COLUMN_OPTIONS = Array.from(
  { length: PDF_GALLERY_MAX_COLUMNS - PDF_GALLERY_MIN_COLUMNS + 1 },
  (_, index) => PDF_GALLERY_MIN_COLUMNS + index,
);

type BooleanPdfKey = {
  [K in keyof PdfExportPreferences]: PdfExportPreferences[K] extends boolean
    ? K
    : never;
}[keyof PdfExportPreferences];

const TOGGLE_OPTIONS: Array<{ key: BooleanPdfKey; label: string }> = [
  { key: "showHeaderImage", label: "Header image" },
  { key: "showTitle", label: "Title" },
  { key: "showSubtitle", label: "Subtitle" },
  { key: "showNumbers", label: "Numbers" },
  { key: "showCoverImages", label: "Cover images" },
  { key: "includeIsbn", label: "ISBN" },
  { key: "includeLibraryFields", label: "Library fields" },
  { key: "includeMetadata", label: "Metadata" },
  { key: "showFoundBox", label: "Found box" },
  { key: "showNotFoundBox", label: "Not found box" },
];

interface PdfPreviewProps {
  html: string;
  config: PdfExportPreferences;
  onConfigChange: (updates: Partial<PdfExportPreferences>) => void;
}

const PdfPreview: React.FC<PdfPreviewProps> = ({
  html,
  config,
  onConfigChange,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const [showConfigPanel, setShowConfigPanel] = useState(false);

  return (
    <View style={themedStyles.container}>
      <View style={themedStyles.panelHeader}>
        <View style={themedStyles.panelTitleContainer}>
          <Text style={themedStyles.panelTitle}>PDF Worksheet</Text>
          <Text style={themedStyles.panelSubtitle}>
            {config.layout === "gallery"
              ? "Printable cover gallery of crop items with found / not found boxes"
              : "Printable list of crop items with found / not found boxes"}
          </Text>
        </View>
        <IconButton
          icon="options-outline"
          accessibilityLabel={
            showConfigPanel ? "Hide PDF options" : "Show PDF options"
          }
          variant={showConfigPanel ? "primary" : "neutral"}
          size="md"
          onPress={() => setShowConfigPanel(!showConfigPanel)}
        />
      </View>

      <View style={themedStyles.contentArea}>
        {showConfigPanel && (
          <View
            style={[
              themedStyles.configPanel,
              Platform.OS !== "web" && themedStyles.configPanelOverlay,
            ]}
          >
            <Text style={themedStyles.configTitle}>PDF Configuration</Text>
            <ScrollView
              style={themedStyles.configScrollView}
              showsVerticalScrollIndicator={true}
              nestedScrollEnabled={true}
            >
              <View style={themedStyles.configSection}>
                <Text style={themedStyles.configSectionTitle}>Layout</Text>
                <View style={themedStyles.chipWrap}>
                  {LAYOUT_OPTIONS.map((option) => (
                    <Chip
                      key={option.value}
                      label={option.label}
                      selected={config.layout === option.value}
                      tone="primary"
                      size="sm"
                      accessibilityRole="tab"
                      onPress={() => onConfigChange({ layout: option.value })}
                    />
                  ))}
                </View>
              </View>

              {config.layout === "gallery" && (
                <View style={themedStyles.configSection}>
                  <Text style={themedStyles.configSectionTitle}>
                    Books per row
                  </Text>
                  <View style={themedStyles.chipWrap}>
                    {COLUMN_OPTIONS.map((columns) => (
                      <Chip
                        key={columns}
                        label={String(columns)}
                        selected={config.galleryColumns === columns}
                        tone="primary"
                        size="sm"
                        accessibilityRole="tab"
                        onPress={() =>
                          onConfigChange({ galleryColumns: columns })
                        }
                      />
                    ))}
                  </View>
                </View>
              )}

              <View style={themedStyles.configSection}>
                <Text style={themedStyles.configSectionTitle}>Sort order</Text>
                <View style={themedStyles.chipWrap}>
                  {SORT_OPTIONS.map((option) => (
                    <Chip
                      key={option.value}
                      label={option.label}
                      selected={config.sortMode === option.value}
                      tone="primary"
                      size="sm"
                      accessibilityRole="tab"
                      onPress={() => onConfigChange({ sortMode: option.value })}
                    />
                  ))}
                </View>
              </View>

              <View style={themedStyles.configSection}>
                <Text style={themedStyles.configSectionTitle}>Include</Text>
                <View style={themedStyles.chipWrap}>
                  {TOGGLE_OPTIONS.map(({ key, label }) => (
                    <Chip
                      key={key}
                      label={label}
                      selected={config[key]}
                      tone="primary"
                      size="sm"
                      accessibilityRole="checkbox"
                      onPress={() => onConfigChange({ [key]: !config[key] })}
                    />
                  ))}
                </View>
              </View>
            </ScrollView>
          </View>
        )}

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
              srcDoc={html}
              style={{ flex: 1, border: "none", width: "100%", height: "100%" }}
              title="PDF Preview"
              sandbox="allow-same-origin"
            />
          ) : (
            WebView && (
              <WebView
                source={{ html }}
                style={{ flex: 1 }}
                originWhitelist={["*"]}
                scalesPageToFit={false}
                showsVerticalScrollIndicator
              />
            )
          )}
        </View>
      </View>
    </View>
  );
};

const styles = (colours: any) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    panelHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      padding: 12,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    panelTitleContainer: {
      flex: 1,
    },
    panelTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colours.text,
    },
    panelSubtitle: {
      fontSize: 12,
      color: colours.textSecondary,
    },
    contentArea: {
      flex: 1,
      flexDirection: "row",
    },
    configPanel: {
      width: "33.333%",
      backgroundColor: colours.panelBackground,
      borderRightWidth: 1,
      borderRightColor: colours.border,
      padding: 16,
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
    chipWrap: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    previewArea: {
      flex: 1,
      backgroundColor: "#ffffff",
    },
    previewAreaWithConfig: {
      width: "66.667%",
    },
  });

export default PdfPreview;
