import React, { useMemo, useState } from "react";
import {
  Image,
  ImageStyle,
  Platform,
  Pressable,
  PressableProps,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Button from "../components/Button";

import Panel from "../components/Panel";
import type {
  MasterListSelection,
  ShelfPanelColours,
  ShelfTitleSearchEntry,
} from "./ShelfPanelTypes";

type ContextPressableProps = PressableProps & {
  onContextMenu?: (event: React.MouseEvent<HTMLElement>) => void;
};

const ContextPressable =
  Pressable as React.ComponentType<ContextPressableProps>;

type ShelfResultsInteractiveStyles = {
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

interface ShelfResultsPanelInteractiveProps {
  isHorizontalLayout: boolean;
  ignoredTitleCount: number;
  lastAnalysisScope: "full" | "selected" | null;
  masterListSelections: MasterListSelection[];
  titleSearchEntries: ShelfTitleSearchEntry[];
  /** Same entries, with ones needing review first. */
  orderedTitleSearchEntries: ShelfTitleSearchEntry[];
  masterCardMinWidth: number;
  maxOcrTitles: number;
  hasSearchableTitles: boolean;
  isAnyTitleSearching: boolean;
  serverlessUrl: string;
  isDesktopLayout: boolean;
  colours: ShelfPanelColours;
  styles: ShelfResultsInteractiveStyles;
  containerStyle?: StyleProp<ViewStyle>;
  buildBarcodeThumbnailUrl: (barcode: string | undefined) => string | null;
  onSaveMasterListAsCrop: () => void;
  onSearchAllTitles: () => void;
  onSearchTitle: (entryId: string) => void;
  onSelectResult: (entryId: string, resultIndex: number) => void;
  onAddBlankEntry: () => string;
  onOpenCorrection: (entryId: string) => void;
}

const ShelfResultsPanelInteractive: React.FC<
  ShelfResultsPanelInteractiveProps
> = ({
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
  containerStyle,
  buildBarcodeThumbnailUrl,
  onSaveMasterListAsCrop,
  onSearchAllTitles,
  onSearchTitle,
  onSelectResult,
  onAddBlankEntry,
  onOpenCorrection,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);

  const selectionByEntryId = useMemo(
    () =>
      new Map(
        masterListSelections.map((selection) => [selection.entryId, selection]),
      ),
    [masterListSelections],
  );
  const detectedEntryCount = titleSearchEntries.filter(
    (entry) => entry.origin === "detected",
  ).length;
  const manualEntryCount = titleSearchEntries.length - detectedEntryCount;

  const addBlankEntry = () => {
    onOpenCorrection(onAddBlankEntry());
  };

  return (
    <View
      style={[
        styles.resultsPanelsContainer,
        containerStyle,
        { flexDirection: isHorizontalLayout ? "row" : "column" },
      ]}
    >
      <Panel
        style={isHorizontalLayout ? styles.resultsPanelHorizontal : undefined}
        title="Shelf Results"
        collapsible
        expanded={isExpanded}
        onExpandedChange={setIsExpanded}
        collapseAccessibilityLabel={
          isExpanded
            ? "Collapse shelf results panel"
            : "Expand shelf results panel"
        }
      >
        <>
          {ignoredTitleCount > 0 && (
            <Text style={[styles.summaryHintText, { color: colours.idleText }]}>
              Showing the first {maxOcrTitles} detected titles.{" "}
              {ignoredTitleCount} additional title
              {ignoredTitleCount === 1 ? " was" : "s were"} ignored to keep
              search responsive.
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
            {masterListSelections.length} selected from{" "}
            {titleSearchEntries.length} shelf position
            {titleSearchEntries.length === 1 ? "" : "s"}
            {manualEntryCount > 0
              ? ` (${manualEntryCount} manually added)`
              : ""}
          </Text>

          <View
            style={[
              styles.masterGalleryGrid,
              titleSearchEntries.length === 0 && localStyles.emptyGrid,
            ]}
          >
            {orderedTitleSearchEntries.map((entry, index) => {
              const selection = selectionByEntryId.get(entry.id);
              const book = selection?.book;
              const barcode = book?.humeLibraryData?.item_barcode;
              const thumbnailUrl = book
                ? buildBarcodeThumbnailUrl(barcode)
                : null;
              const detectedTitle = entry.title.trim();
              const detectedAuthor = entry.author.trim();
              const entryTitle = book?.Title || detectedTitle;
              const displayTitle =
                entryTitle || `Blank shelf entry ${index + 1}`;
              const needsReview =
                !book && entry.hasSearched && !entry.isSearching;
              const shouldCheckMatch =
                Boolean(selection) && selection?.matchQuality !== "title_author";
              const statusText = book
                ? book.Author
                  ? `by ${book.Author}`
                  : "Selected book"
                : !detectedTitle
                  ? "Add a title to search"
                  : entry.isSearching
                    ? "Searching..."
                    : needsReview
                      ? entry.results.length > 0
                        ? "Needs review: possible matches"
                        : "Needs review: no match found"
                      : detectedAuthor
                        ? `by ${detectedAuthor}`
                        : "No book selected";

              return (
                <ContextPressable
                  key={entry.id}
                  style={[
                    styles.masterGalleryCard,
                    { width: masterCardMinWidth, flexGrow: 0 },
                    {
                      borderColor: colours.border,
                      backgroundColor: colours.background,
                    },
                  ]}
                  onPress={() => onOpenCorrection(entry.id)}
                  onLongPress={() => onOpenCorrection(entry.id)}
                  onContextMenu={
                    Platform.OS === "web"
                      ? (event) => {
                          event.preventDefault();
                          onOpenCorrection(entry.id);
                        }
                      : undefined
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`${displayTitle}. ${statusText}. Open entry actions.`}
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
                    ) : book ? (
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
                    ) : (
                      <View style={localStyles.blankEntry}>
                        <Ionicons
                          name={
                            entry.origin === "manual"
                              ? "add-circle-outline"
                              : "book-outline"
                          }
                          size={34}
                          color={colours.idleText}
                        />
                        <Text
                          style={[
                            localStyles.blankEntryLabel,
                            { color: colours.idleText },
                          ]}
                          numberOfLines={3}
                        >
                          {entryTitle || "Blank shelf position"}
                        </Text>
                        {detectedAuthor ? (
                          <Text
                            style={[
                              localStyles.blankEntryAuthor,
                              { color: colours.idleText },
                            ]}
                            numberOfLines={1}
                          >
                            {detectedAuthor}
                          </Text>
                        ) : null}
                      </View>
                    )}

                    {(needsReview || shouldCheckMatch) && (
                      <View
                        style={[
                          localStyles.reviewMarker,
                          { backgroundColor: colours.warning },
                        ]}
                        accessibilityLabel={
                          needsReview ? "Needs review" : "Check match"
                        }
                      >
                        <Ionicons name="alert" size={12} color="#FFFFFF" />
                        <Text style={localStyles.reviewMarkerText}>
                          {needsReview ? "Review" : "Check"}
                        </Text>
                      </View>
                    )}

                    <View style={styles.masterThumbnailOverlay}>
                      <Text
                        style={[
                          styles.masterOverlayTitle,
                          { color: "#FFFFFF" },
                        ]}
                        numberOfLines={2}
                      >
                        {book?.Title || displayTitle}
                      </Text>
                      <Text
                        style={[
                          styles.masterOverlayAuthor,
                          { color: "rgba(255,255,255,0.92)" },
                        ]}
                        numberOfLines={1}
                      >
                        {statusText}
                      </Text>
                    </View>
                    <View style={localStyles.entryActionIcon}>
                      <Ionicons
                        name="ellipsis-horizontal"
                        size={16}
                        color="#FFFFFF"
                      />
                    </View>
                  </View>
                </ContextPressable>
              );
            })}
          </View>

          {titleSearchEntries.length === 0 && (
            <Text style={[styles.emptyText, { color: colours.idleText }]}>
              No shelf positions yet. Add a blank entry to search for a title.
            </Text>
          )}

          <View style={localStyles.listActions}>
            <Button
              label="Search All"
              icon="search"
              variant="neutral"
              size="md"
              style={[styles.searchAllButton, localStyles.listActionButton]}
              onPress={onSearchAllTitles}
              disabled={!hasSearchableTitles || isAnyTitleSearching}
            />
            <Button
              label="Add Blank"
              icon="add"
              variant="primary"
              size="md"
              style={[styles.searchAllButton, localStyles.listActionButton]}
              onPress={addBlankEntry}
              accessibilityLabel="Add blank shelf entry"
            />
          </View>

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
      </Panel>
    </View>
  );
};

const localStyles = StyleSheet.create({
  emptyGrid: {
    minHeight: 1,
  },
  blankEntry: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 10,
  },
  blankEntryLabel: {
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
  },
  blankEntryAuthor: {
    fontSize: 11,
    textAlign: "center",
  },
  reviewMarker: {
    position: "absolute",
    top: 6,
    left: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 10,
  },
  reviewMarkerText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  entryActionIcon: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.62)",
  },
  listActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
  },
  listActionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 0,
    marginBottom: 0,
    minWidth: 0,
  },
});

export default ShelfResultsPanelInteractive;
