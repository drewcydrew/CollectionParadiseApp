import React, { useState } from "react";
import {
  Image,
  ImageStyle,
  StyleProp,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from "react-native";

import Panel from "../components/Panel";
import Button from "../components/Button";
import ShelfTitleSearchRow from "./ShelfTitleSearchRow";
import type {
  MasterListSelection,
  ShelfPanelColours,
  ShelfTitleSearchEntry,
} from "./ShelfPanelTypes";

type ShelfResultsStyles = {
  emptyText: StyleProp<TextStyle>;
  masterGalleryCard: StyleProp<ViewStyle>;
  masterGalleryGrid: StyleProp<ViewStyle>;
  masterOverlayAuthor: StyleProp<TextStyle>;
  masterOverlayTitle: StyleProp<TextStyle>;
  masterThumbnailFallback: StyleProp<ViewStyle>;
  masterThumbnailFallbackText: StyleProp<TextStyle>;
  masterThumbnailImage: StyleProp<ImageStyle>;
  masterThumbnailOverlay: StyleProp<ViewStyle>;
  masterThumbnailWrap: StyleProp<ViewStyle>;
  resultsHeading: StyleProp<TextStyle>;
  resultsPanelHorizontal: StyleProp<ViewStyle>;
  resultsPanelsContainer: StyleProp<ViewStyle>;
  saveAsCropButton: StyleProp<ViewStyle>;
  searchAllButton: StyleProp<ViewStyle>;
  summaryHintText: StyleProp<TextStyle>;
  summaryText: StyleProp<TextStyle>;
  scopeText: StyleProp<TextStyle>;
  titlesHeading: StyleProp<TextStyle>;
};

interface ShelfResultsPanelProps {
  isHorizontalLayout: boolean;
  ignoredTitleCount: number;
  lastAnalysisScope: "full" | "selected" | null;
  masterListSelections: MasterListSelection[];
  titleSearchEntries: ShelfTitleSearchEntry[];
  orderedTitleSearchEntries: ShelfTitleSearchEntry[];
  masterCardMinWidth: number;
  maxOcrTitles: number;
  hasSearchableTitles: boolean;
  isAnyTitleSearching: boolean;
  serverlessUrl: string;
  isDesktopLayout: boolean;
  colours: ShelfPanelColours;
  styles: ShelfResultsStyles;
  buildBarcodeThumbnailUrl: (barcode: string | undefined) => string | null;
  onSaveMasterListAsCrop: () => void;
  onSearchAllTitles: () => void;
  onFieldChange: (
    entryId: string,
    field: "title" | "author",
    value: string,
  ) => void;
  onSearchTitle: (entryId: string) => void;
  onSelectResult: (entryId: string, resultIndex: number) => void;
}

const ShelfResultsPanel: React.FC<ShelfResultsPanelProps> = ({
  isHorizontalLayout,
  ignoredTitleCount,
  lastAnalysisScope,
  masterListSelections,
  titleSearchEntries,
  orderedTitleSearchEntries,
  masterCardMinWidth,
  maxOcrTitles,
  hasSearchableTitles,
  isAnyTitleSearching,
  serverlessUrl,
  isDesktopLayout,
  colours,
  styles,
  buildBarcodeThumbnailUrl,
  onSaveMasterListAsCrop,
  onSearchAllTitles,
  onFieldChange,
  onSearchTitle,
  onSelectResult,
}) => {
  const [isResultsExpanded, setIsResultsExpanded] = useState(true);
  const [isManualCorrectionExpanded, setIsManualCorrectionExpanded] =
    useState(true);

  const renderMasterList = () => (
    <>
      {ignoredTitleCount > 0 && (
        <Text style={[styles.summaryHintText, { color: colours.idleText }]}>
          Showing the first {maxOcrTitles} detected titles. {ignoredTitleCount}{" "}
          additional title
          {ignoredTitleCount === 1 ? " was" : "s were"} ignored to keep search
          responsive.
        </Text>
      )}

      {lastAnalysisScope && (
        <Text style={[styles.scopeText, { color: colours.idleText }]}>
          {lastAnalysisScope === "selected"
            ? "Analyzed selected area"
            : "Analyzed full image"}
        </Text>
      )}

      <Text
        style={[
          styles.resultsHeading,
          styles.titlesHeading,
          { color: colours.text },
        ]}
      >
        Master List
      </Text>
      <Text style={[styles.summaryText, { color: colours.textSecondary }]}>
        {masterListSelections.length} selected from {titleSearchEntries.length}{" "}
        detected title{titleSearchEntries.length === 1 ? "" : "s"}
      </Text>

      {masterListSelections.length > 0 ? (
        <View style={styles.masterGalleryGrid}>
          {masterListSelections.map((selection) => {
            const barcode = selection.book.humeLibraryData?.item_barcode;
            const thumbnailUrl = buildBarcodeThumbnailUrl(barcode);

            return (
              <View
                key={`${selection.entryId}-${barcode || selection.book.Title || "book"}`}
                style={[
                  styles.masterGalleryCard,
                  { width: masterCardMinWidth, flexGrow: 0 },
                  {
                    borderColor: colours.border,
                    backgroundColor: colours.background,
                  },
                ]}
              >
                <View
                  style={[
                    styles.masterThumbnailWrap,
                    { backgroundColor: colours.panelBackground },
                  ]}
                >
                  {thumbnailUrl ? (
                    <Image
                      source={{ uri: thumbnailUrl }}
                      style={styles.masterThumbnailImage}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={styles.masterThumbnailFallback}>
                      <Text
                        style={[
                          styles.masterThumbnailFallbackText,
                          { color: colours.idleText },
                        ]}
                      >
                        No barcode image
                      </Text>
                    </View>
                  )}

                  <View style={styles.masterThumbnailOverlay}>
                    <Text
                      style={[styles.masterOverlayTitle, { color: "#FFFFFF" }]}
                      numberOfLines={2}
                    >
                      {selection.book.Title || "Untitled"}
                    </Text>
                    {selection.book.Author ? (
                      <Text
                        style={[
                          styles.masterOverlayAuthor,
                          { color: "rgba(255,255,255,0.92)" },
                        ]}
                        numberOfLines={1}
                      >
                        by {selection.book.Author}
                      </Text>
                    ) : null}
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <Text style={[styles.emptyText, { color: colours.idleText }]}>
          No master list items yet. Run title searches, then select matches to
          build the list.
        </Text>
      )}

      <Button
        label="Save as Crop"
        icon="save-outline"
        variant="primary"
        size="md"
        style={styles.saveAsCropButton}
        onPress={onSaveMasterListAsCrop}
        disabled={masterListSelections.length === 0}
      />
    </>
  );

  const renderManualCorrection = () => (
    <>
      <Button
        label="Search All"
        icon="search"
        variant="neutral"
        size="md"
        style={styles.searchAllButton}
        onPress={onSearchAllTitles}
        disabled={!hasSearchableTitles || isAnyTitleSearching}
      />

      {orderedTitleSearchEntries.length > 0 ? (
        orderedTitleSearchEntries.map((entry) => (
          <ShelfTitleSearchRow
            key={entry.id}
            title={entry.title}
            author={entry.author}
            results={entry.results}
            serverlessUrl={serverlessUrl}
            isDesktopLayout={isDesktopLayout}
            selectedResultIndex={entry.selectedResultIndex}
            isSearching={entry.isSearching}
            hasSearched={entry.hasSearched}
            isLimited={entry.isLimited}
            error={entry.error}
            colours={colours}
            onTitleChange={(nextTitle) =>
              onFieldChange(entry.id, "title", nextTitle)
            }
            onAuthorChange={(nextAuthor) =>
              onFieldChange(entry.id, "author", nextAuthor)
            }
            onSearch={() => onSearchTitle(entry.id)}
            onSelectResult={(resultIndex) =>
              onSelectResult(entry.id, resultIndex)
            }
          />
        ))
      ) : (
        <Text style={[styles.emptyText, { color: colours.idleText }]}>
          No titles could be identified from this image.
        </Text>
      )}
    </>
  );

  return (
    <View
      style={[
        styles.resultsPanelsContainer,
        { flexDirection: isHorizontalLayout ? "row" : "column" },
      ]}
    >
      <Panel
        style={isHorizontalLayout ? styles.resultsPanelHorizontal : undefined}
        title="Shelf Results"
        collapsible
        expanded={isResultsExpanded}
        onExpandedChange={setIsResultsExpanded}
        collapseAccessibilityLabel={
          isResultsExpanded
            ? "Collapse shelf results panel"
            : "Expand shelf results panel"
        }
      >
        {renderMasterList()}
      </Panel>
      <Panel
        style={isHorizontalLayout ? styles.resultsPanelHorizontal : undefined}
        title="Manual Correction"
        collapsible
        expanded={isManualCorrectionExpanded}
        onExpandedChange={setIsManualCorrectionExpanded}
        collapseAccessibilityLabel={
          isManualCorrectionExpanded
            ? "Collapse manual correction panel"
            : "Expand manual correction panel"
        }
      >
        {renderManualCorrection()}
      </Panel>
    </View>
  );
};

export default ShelfResultsPanel;
