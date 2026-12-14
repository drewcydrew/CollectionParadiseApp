import React, { useEffect, useMemo, useRef } from "react";
import { View } from "react-native";
import { Crop } from "../types/types";
import HTMLPreview from "./HTMLPreview";
import GalleryPreview from "./GalleryPreview";
import CarouselPreview from "./CarouselPreview";
import CsvPreview from "./CsvPreview";
import PdfPreview from "./PdfPreview";
import {
  CsvExportPreferences,
  PdfExportPreferences,
} from "../context/ExportPreferencesContext";
import {
  CsvTable,
  formatCropAsHTML,
  formatCropAsGallery,
  formatCropAsCarousel,
  formatCropAsPdfHtml,
} from "./exportFormatters";
import { ExportSortMode, sortBooksForExport } from "../utils/bookHelpers";
import { CoverDimensionMap } from "../api/coverImageMeta";
import { useTheme } from "../context/ThemeContext";
import { applyCoverImageSizeToUrl } from "../api/coverImageUrl";
import { normaliseCoverUrl } from "./useResolvedCoverAssets";

const resolveSortMode = (value: unknown): ExportSortMode => {
  if (
    value === "title-asc" ||
    value === "title-desc" ||
    value === "author-asc" ||
    value === "author-desc"
  ) {
    return value;
  }
  return "original";
};

interface ExportPreviewProps {
  crop: Crop | null;
  format: string;
  csvConfig: CsvExportPreferences;
  onFormattedTextChange: (text: string) => void;
  onTableChange?: (table: CsvTable | null) => void;
  showFullHeader?: boolean;
  galleryConfig?: any;
  carouselConfig?: any;
  htmlConfig?: any;
  pdfConfig: PdfExportPreferences;
  onCsvConfigChange?: (config: Partial<CsvExportPreferences>) => void;
  onGalleryConfigChange?: (config: any) => void;
  onCarouselConfigChange?: (config: any) => void;
  onHtmlConfigChange?: (config: any) => void;
  onPdfConfigChange?: (config: Partial<PdfExportPreferences>) => void;
  onCodeReady?: (code: string) => void;
  cachedCropImage?: string | null;
  coverDimensions?: CoverDimensionMap;
  resolvedCoverMap?: Record<string, string>;
  borrowUrl?: string;
}

// Formats whose preview components are expensive to initialise — we lazy-mount
// them on first visit and keep them alive (hidden) thereafter so that switching
// back is instantaneous.
const LAZY_FORMATS = ["csv", "html", "pdf", "gallery", "carousel"] as const;
type LazyFormat = (typeof LAZY_FORMATS)[number];

const ExportPreview: React.FC<ExportPreviewProps> = ({
  crop,
  format,
  csvConfig,
  onFormattedTextChange,
  onTableChange,
  showFullHeader = true,
  galleryConfig,
  carouselConfig,
  htmlConfig,
  pdfConfig,
  onCsvConfigChange,
  onGalleryConfigChange,
  onCarouselConfigChange,
  onHtmlConfigChange,
  onPdfConfigChange,
  onCodeReady,
  cachedCropImage,
  coverDimensions,
  resolvedCoverMap,
  borrowUrl,
}) => {
  const { preferredCoverImageSize } = useTheme();

  // Track which formats have been visited so we only mount a component once.
  const visitedFormats = useRef<Set<LazyFormat>>(new Set());
  if (LAZY_FORMATS.includes(format as LazyFormat)) {
    visitedFormats.current.add(format as LazyFormat);
  }

  // Same sorting and cover canonicalisation as the HTML preview, so the PDF
  // worksheet matches the preview exactly.
  const pdfHtml = useMemo(() => {
    if (!crop) return "";
    const sortedBooks = sortBooksForExport(
      crop.books,
      resolveSortMode(pdfConfig?.sortMode),
    );
    const cropForPdf = {
      ...crop,
      books: sortedBooks.map((book) => {
        const canonicalCoverUrl = applyCoverImageSizeToUrl(
          normaliseCoverUrl(book.CoverURL),
          preferredCoverImageSize,
        );
        return canonicalCoverUrl ? { ...book, CoverURL: canonicalCoverUrl } : book;
      }),
    };
    return formatCropAsPdfHtml(cropForPdf, {
      layout: pdfConfig.layout,
      galleryColumns: pdfConfig.galleryColumns,
      showHeaderImage: pdfConfig.showHeaderImage,
      showTitle: pdfConfig.showTitle,
      showSubtitle: pdfConfig.showSubtitle,
      titleText: pdfConfig.titleText,
      subtitleText: pdfConfig.subtitleText,
      showNumbers: pdfConfig.showNumbers,
      showCoverImages: pdfConfig.showCoverImages,
      includeIsbn: pdfConfig.includeIsbn,
      includeLibraryFields: pdfConfig.includeLibraryFields,
      includeMetadata: pdfConfig.includeMetadata,
      showFoundBox: pdfConfig.showFoundBox,
      showNotFoundBox: pdfConfig.showNotFoundBox,
      headerImageBase64: cachedCropImage ?? undefined,
      coverImageSize: preferredCoverImageSize,
    });
  }, [crop, pdfConfig, cachedCropImage, preferredCoverImageSize]);

  // Notify parent of the formatted export string for the active format only.
  useEffect(() => {
    if (!crop) {
      onFormattedTextChange("");
      return;
    }

    let formattedText = "";
    switch (format) {
      case "pdf":
        formattedText = pdfHtml;
        break;
      case "html":
        {
          const sortMode = resolveSortMode(htmlConfig?.sortMode);
          const sortedCrop = {
            ...crop,
            books: sortBooksForExport(crop.books, sortMode),
          };
          formattedText = formatCropAsHTML(
            sortedCrop,
            htmlConfig?.includeIsbn ?? true,
            htmlConfig?.includeLibraryFields ?? false,
            htmlConfig?.showHeaderImage ?? true,
            htmlConfig?.showTitle ?? true,
            htmlConfig?.showSubtitle ?? showFullHeader,
            htmlConfig?.showNumbers ?? true,
            htmlConfig?.reformatAuthor ?? false,
            undefined,
            htmlConfig?.backgroundColor ?? "#ffffff",
            (htmlConfig?.layout ?? "cover-left") as
              "cover-left" | "cover-right" | "cover-center",
            htmlConfig?.textColour ?? "#0071bb",
            false,
            htmlConfig?.titleText,
            htmlConfig?.subtitleText,
            htmlConfig?.coverWidth ?? 120,
            htmlConfig?.itemSpacing ?? 36,
            htmlConfig?.includeMetadata ?? false,
            preferredCoverImageSize,
            borrowUrl,
          );
        }
        break;
      case "gallery":
        {
          const sortMode = resolveSortMode(galleryConfig?.sortMode);
          const sortedCrop = {
            ...crop,
            books: sortBooksForExport(crop.books, sortMode),
          };
          formattedText = formatCropAsGallery(
            sortedCrop,
            galleryConfig?.includeIsbn ?? true,
            galleryConfig?.includeLibraryFields ?? false,
            false,
            false,
            {
              ...galleryConfig,
              showHeaderImage: galleryConfig?.showHeaderImage ?? true,
              showTitle: galleryConfig?.showTitle ?? true,
              showSubtitle: galleryConfig?.showSubtitle ?? true,
              backgroundColor: galleryConfig?.backgroundColor ?? "#ffffff",
              textColour: galleryConfig?.textColour ?? "#0071bb",
              coverImageSize: preferredCoverImageSize,
              coverDimensions,
              borrowUrl,
            },
          );
        }
        break;
      case "carousel":
        {
          const sortMode = resolveSortMode(carouselConfig?.sortMode);
          const sortedCrop = {
            ...crop,
            books: sortBooksForExport(crop.books, sortMode),
          };
          formattedText = formatCropAsCarousel(sortedCrop, {
            ...carouselConfig,
            backgroundColor: carouselConfig?.backgroundColor ?? "#ffffff",
            coverImageSize: preferredCoverImageSize,
            coverDimensions,
            borrowUrl,
          });
        }
        break;
      default:
        // csv (DATA) format is handled by CsvPreview which calls onFormattedTextChange directly
        return;
    }

    onFormattedTextChange(formattedText);
  }, [
    crop,
    format,
    pdfHtml,
    onFormattedTextChange,
    showFullHeader,
    galleryConfig,
    carouselConfig,
    htmlConfig,
    coverDimensions,
    preferredCoverImageSize,
    borrowUrl,
  ]);

  // Helper: returns flex:1 when this format is active, display:none otherwise.
  const visibilityStyle = (f: LazyFormat) =>
    format === f ? { flex: 1 } : { display: "none" as const };

  return (
    <View style={{ flex: 1 }}>
      {/* DATA (CSV, optionally TXT) — lazy mount, stays alive once visited */}
      {visitedFormats.current.has("csv") && crop && (
        <View style={visibilityStyle("csv")}>
          <CsvPreview
            crop={crop}
            csvConfig={csvConfig}
            onConfigChange={onCsvConfigChange}
            onFormattedTextChange={onFormattedTextChange}
            onTableChange={onTableChange}
            onCodeReady={onCodeReady}
          />
        </View>
      )}

      {/* HTML — lazy mount */}
      {visitedFormats.current.has("html") && crop && (
        <View style={visibilityStyle("html")}>
          <HTMLPreview
            crop={crop}
            includeIsbn={htmlConfig?.includeIsbn ?? true}
            includeLibraryFields={htmlConfig?.includeLibraryFields ?? false}
            showFullHeader={showFullHeader}
            onCodeReady={onCodeReady}
            isActive={format === "html"}
            initialConfig={htmlConfig}
            onConfigChange={onHtmlConfigChange}
            resolvedCoverMap={resolvedCoverMap}
            borrowUrl={borrowUrl}
          />
        </View>
      )}

      {/* PDF — lazy mount */}
      {visitedFormats.current.has("pdf") && crop && (
        <View style={visibilityStyle("pdf")}>
          <PdfPreview
            html={pdfHtml}
            config={pdfConfig}
            onConfigChange={onPdfConfigChange ?? (() => {})}
          />
        </View>
      )}

      {/* Gallery — lazy mount */}
      {visitedFormats.current.has("gallery") && crop && (
        <View style={visibilityStyle("gallery")}>
          <GalleryPreview
            crop={crop}
            includeIsbn={galleryConfig?.includeIsbn ?? true}
            includeLibraryFields={galleryConfig?.includeLibraryFields ?? false}
            includeOpenLibraryData={
              galleryConfig?.includeOpenLibraryData ?? false
            }
            showFullHeader={showFullHeader}
            onCodeReady={onCodeReady}
            isActive={format === "gallery"}
            initialConfig={galleryConfig}
            onConfigChange={onGalleryConfigChange}
            coverDimensions={coverDimensions}
            resolvedCoverMap={resolvedCoverMap}
            borrowUrl={borrowUrl}
          />
        </View>
      )}

      {/* Carousel — lazy mount, most expensive to initialise */}
      {visitedFormats.current.has("carousel") && crop && (
        <View style={visibilityStyle("carousel")}>
          <CarouselPreview
            crop={crop}
            includeLibraryFields={carouselConfig?.includeLibraryFields ?? false}
            includeOpenLibraryData={
              carouselConfig?.includeOpenLibraryData ?? false
            }
            showFullHeader={showFullHeader}
            onCodeReady={onCodeReady}
            isActive={format === "carousel"}
            initialConfig={carouselConfig}
            onConfigChange={onCarouselConfigChange}
            coverDimensions={coverDimensions}
            resolvedCoverMap={resolvedCoverMap}
            borrowUrl={borrowUrl}
          />
        </View>
      )}
    </View>
  );
};

export default ExportPreview;
