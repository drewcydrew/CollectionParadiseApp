import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  Image,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";

import Button from "../components/Button";
import { FormatSelector } from "./FormatSelector";
import ExportControls from "./ExportControls";
import type { CsvTable } from "./exportFormatters";
import ExportPreview from "./ExportPreview";
import { lightColours } from "../styles/colours";
import { useTheme } from "../context/ThemeContext";
import { Crop, getCropDisplayImage, RootStackParamList } from "../types/types";
import { SavedCropsStorage } from "../context/SavedCropsStorage";
import { filterActiveBooks } from "../utils/bookHelpers";
import {
  ExportFormat,
  PdfExportPreferences,
  useExportPreferences,
} from "../context/ExportPreferencesContext";
import { useCoverDimensions } from "./useCoverDimensions";
import { useResolvedCoverAssets } from "./useResolvedCoverAssets";
import { resolveCropImageDataUri } from "./resolveCropImageAsset";
import { useSettings } from "../context/EndpointSettings";

type ExportScreenRouteProp = RouteProp<RootStackParamList, "ExportScreen">;

const ExportScreen: React.FC = () => {
  const route = useRoute<ExportScreenRouteProp>();
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();
  const { cropId } = route.params;

  const { colours, preferredCoverImageSize } = useTheme();
  const { selectedConfig } = useSettings();
  const {
    isLoading: isLoadingExportPreferences,
    getFormatPreferences,
    updateFormatPreferences,
  } = useExportPreferences();
  const themedStyles = styles(colours);

  // â”€â”€ Crop loading â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [activeCrop, setActiveCrop] = useState<Crop | null>(null);
  const [isLoadingCrop, setIsLoadingCrop] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const crop = await SavedCropsStorage.loadCropById(cropId);
        if (!cancelled) {
          // Export should exclude sync tombstones (soft-deleted books).
          const exportCrop = crop
            ? {
                ...crop,
                books: filterActiveBooks(crop.books),
              }
            : null;
          setActiveCrop(exportCrop);
        }
      } catch (error) {
        console.error("[ExportScreen] Failed to load crop:", error);
      } finally {
        if (!cancelled) setIsLoadingCrop(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [cropId]);

  // â”€â”€ Export format & options â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [exportFormat, setExportFormat] = useState<string>("csv");
  const [formattedText, setFormattedText] = useState<string>("");
  const [csvTable, setCsvTable] = useState<CsvTable | null>(null);
  const [showFullHeader] = useState(true);

  const csvConfig = getFormatPreferences("csv");
  const htmlConfig = getFormatPreferences("html");
  const galleryConfig = getFormatPreferences("gallery");
  const carouselConfig = getFormatPreferences("carousel");
  const pdfConfig = getFormatPreferences("pdf");

  // DATA exports are saved as .txt or .xlsx when those options are ticked.
  const controlsFormat =
    exportFormat === "csv" && csvConfig.exportAsXlsx
      ? "xlsx"
      : exportFormat === "csv" && csvConfig.exportAsTxt
        ? "txt"
        : exportFormat;

  // â”€â”€ Image processing â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // Process the crop image to base64 once when the crop loads (or if the
  // image URI changes).  Format is NOT a dependency â€” the base64 is only
  // needed by ExportControls when the user taps export, so it should be ready
  // well before they switch formats.
  const [cachedCropImage, setCachedCropImage] = useState<string | null>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);

  const { coverDimensions } = useCoverDimensions(activeCrop?.books);
  const resolvedCoverMap = useResolvedCoverAssets(
    activeCrop?.books,
    preferredCoverImageSize,
  );

  useEffect(() => {
    let cancelled = false;

    const processCropImage = async () => {
      const displayImageUri = activeCrop
        ? getCropDisplayImage(activeCrop)
        : null;

      if (!displayImageUri) {
        setCachedCropImage(null);
        return;
      }

      setIsProcessingImage(true);
      const dataUri = await resolveCropImageDataUri(displayImageUri);
      if (cancelled) return;

      setCachedCropImage(dataUri);
      setIsProcessingImage(false);
    };

    processCropImage();

    return () => {
      cancelled = true;
    };
    // Only re-run when the actual image URI changes, not on format switches.
  }, [activeCrop?.localImageUri, activeCrop?.remoteImageUrl]);

  const handleCsvConfigChange = useCallback(
    (updates: any) => {
      void updateFormatPreferences("csv", updates);
    },
    [updateFormatPreferences],
  );

  const handleHtmlConfigChange = useCallback(
    (updates: any) => {
      void updateFormatPreferences("html", updates);
    },
    [updateFormatPreferences],
  );

  const handleGalleryConfigChange = useCallback(
    (updates: any) => {
      void updateFormatPreferences("gallery", updates);
    },
    [updateFormatPreferences],
  );

  const handleCarouselConfigChange = useCallback(
    (updates: any) => {
      void updateFormatPreferences("carousel", updates);
    },
    [updateFormatPreferences],
  );

  const handlePdfConfigChange = useCallback(
    (updates: Partial<PdfExportPreferences>) => {
      void updateFormatPreferences("pdf", updates);
    },
    [updateFormatPreferences],
  );

  // â”€â”€ Generated code (for HTML/Gallery/Carousel copy feature) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [generatedCode, setGeneratedCode] = useState<string>("");

  const handleCodeReady = useCallback((code: string) => {
    setGeneratedCode(code);
  }, []);

  const handleFormattedTextChange = useCallback((text: string) => {
    setFormattedText(text);
  }, []);

  const handleTableChange = useCallback((nextTable: CsvTable | null) => {
    setCsvTable(nextTable);
  }, []);

  const handleBack = () => navigation.goBack();

  // â”€â”€ Render â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  if (isLoadingCrop || isLoadingExportPreferences) {
    return (
      <SafeAreaView
        style={[themedStyles.container, themedStyles.loadingContainer]}
        edges={["top", "left", "right", "bottom"]}
      >
        <View style={themedStyles.headerRow}>
          <Button
            label="Back"
            icon="chevron-back"
            size="sm"
            variant="ghost"
            style={themedStyles.headerSide}
            onPress={handleBack}
            accessibilityLabel="Go back"
          />

          <View style={themedStyles.headerCenter}>
            <View style={themedStyles.headerTitleContainer}>
              <Image
                source={require("../../assets/logonew.png")}
                style={themedStyles.headerIcon}
                resizeMode="contain"
              />
              <View style={themedStyles.headerTextBlock}>
                <Text style={themedStyles.headerTitleText}>Export</Text>
                <Text
                  style={themedStyles.headerSubtitleText}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {activeCrop?.name ?? "Loading crop..."}
                </Text>
              </View>
            </View>
          </View>

          <View style={themedStyles.headerSide} />
        </View>
        <ActivityIndicator size="large" color={colours.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={themedStyles.container}
      edges={["top", "left", "right", "bottom"]}
    >
      <View style={themedStyles.headerRow}>
        <Button
          label="Back"
          icon="chevron-back"
          size="sm"
          variant="ghost"
          style={themedStyles.headerSide}
          onPress={handleBack}
          accessibilityLabel="Go back"
        />

        <View style={themedStyles.headerCenter}>
          <View style={themedStyles.headerTitleContainer}>
            <Image
              source={require("../../assets/logonew.png")}
              style={themedStyles.headerIcon}
              resizeMode="contain"
            />
            <View style={themedStyles.headerTextBlock}>
              <Text style={themedStyles.headerTitleText}>Export</Text>
              <Text
                style={themedStyles.headerSubtitleText}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {activeCrop?.name ?? "No crop loaded"}
              </Text>
            </View>
          </View>
        </View>

        <FormatSelector
          exportFormat={exportFormat}
          setExportFormat={setExportFormat}
          rightSlot={
            <ExportControls
              crop={activeCrop}
              content={formattedText}
              table={csvTable}
              format={controlsFormat}
              onComplete={handleBack}
              onCancel={handleBack}
              galleryConfig={galleryConfig}
              carouselConfig={carouselConfig}
              htmlConfig={htmlConfig}
              cachedCropImage={cachedCropImage}
              generatedCode={generatedCode}
            />
          }
        />
      </View>

      {/* ExportPreview always occupies the same tree position â€” format
          components are lazy-mounted and hidden rather than unmounted, so
          switching back to carousel/gallery/html is instantaneous. */}
      <ExportPreview
        crop={activeCrop}
        format={exportFormat}
        csvConfig={csvConfig}
        onFormattedTextChange={handleFormattedTextChange}
        onTableChange={handleTableChange}
        galleryConfig={galleryConfig}
        carouselConfig={carouselConfig}
        htmlConfig={htmlConfig}
        pdfConfig={pdfConfig}
        onCsvConfigChange={handleCsvConfigChange}
        onGalleryConfigChange={handleGalleryConfigChange}
        onCarouselConfigChange={handleCarouselConfigChange}
        onHtmlConfigChange={handleHtmlConfigChange}
        onPdfConfigChange={handlePdfConfigChange}
        onCodeReady={handleCodeReady}
        cachedCropImage={cachedCropImage}
        coverDimensions={coverDimensions}
        resolvedCoverMap={resolvedCoverMap}
        borrowUrl={selectedConfig.borrowUrl}
      />
    </SafeAreaView>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colours.background,
    },
    loadingContainer: {
      justifyContent: "center",
      alignItems: "center",
    },
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderBottomWidth: 0.5,
      borderBottomColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    headerSide: {
      minWidth: 56,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "flex-start",
    },
    headerCenter: {
      flex: 1,
      minWidth: 0,
      alignItems: "flex-start",
      paddingHorizontal: 4,
    },
    headerTitleContainer: {
      flexDirection: "row",
      alignItems: "center",
      minWidth: 0,
    },
    headerIcon: {
      width: 28,
      height: 28,
      marginRight: 10,
    },
    headerTextBlock: {
      alignItems: "flex-start",
      minWidth: 0,
      flexShrink: 1,
    },
    headerTitleText: {
      fontSize: 17,
      fontWeight: "600",
      color: colours.text,
      lineHeight: 20,
    },
    headerSubtitleText: {
      fontSize: 11,
      fontWeight: "400",
      color: colours.idleText,
      lineHeight: 14,
    },
  });

export default ExportScreen;
