import React, { useState } from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Button from "../components/Button";
import Badge, { type BadgeTone } from "../components/Badge";

import { Book } from "../types/types";
import type {
  SimpleSearchMatchQuality,
  SimpleSearchResult,
} from "../api/results";

type ShelfTitleSearchRowColours = {
  text: string;
  idleText: string;
  border: string;
  background: string;
  panelBackground: string;
  primary: string;
  warning: string;
};

type ShelfTitleSearchRowProps = {
  title: string;
  author: string;
  results: SimpleSearchResult[];
  serverlessUrl: string;
  isDesktopLayout?: boolean;
  selectedResultIndex: number | null;
  isSearching: boolean;
  hasSearched: boolean;
  isLimited: boolean;
  error: string | null;
  colours: ShelfTitleSearchRowColours;
  onTitleChange: (nextTitle: string) => void;
  onAuthorChange: (nextAuthor: string) => void;
  onSearch: () => void;
  onSelectResult: (index: number) => void;
};

const formatLastActivity = (book: Book): string => {
  const lastActivity = book.humeLibraryData?.item_last_activity_date;
  if (!lastActivity) return "No activity data";

  const date = new Date(lastActivity);
  return Number.isNaN(date.getTime())
    ? "No activity data"
    : date.toLocaleDateString();
};

const MATCH_QUALITY_BADGES: Record<
  SimpleSearchMatchQuality,
  { label: string; tone: BadgeTone }
> = {
  title_author: { label: "Title + author", tone: "primary" },
  title: { label: "Title only", tone: "neutral" },
  partial: { label: "Partial match", tone: "warning" },
};

const formatCopies = (result: SimpleSearchResult): string => {
  const copies = `${result.copyCount} ${result.copyCount === 1 ? "copy" : "copies"}`;
  return result.libraryCount > 1
    ? `${copies} · ${result.libraryCount} libraries`
    : copies;
};

const buildBarcodeThumbnailUrl = (
  baseUrl: string,
  barcode: string | undefined,
): string | null => {
  const trimmedBarcode = barcode?.trim();
  if (!trimmedBarcode) return null;

  const normalizedBase = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  return `${normalizedBase}/coverimagebybarcode?barcode=${encodeURIComponent(trimmedBarcode)}`;
};

const ShelfTitleSearchRow: React.FC<ShelfTitleSearchRowProps> = ({
  title,
  author,
  results,
  serverlessUrl,
  isDesktopLayout = false,
  selectedResultIndex,
  isSearching,
  hasSearched,
  isLimited,
  error,
  colours,
  onTitleChange,
  onAuthorChange,
  onSearch,
  onSelectResult,
}) => {
  const [loadedImageKeys, setLoadedImageKeys] = useState<Record<string, true>>(
    {},
  );
  const [errorImageKeys, setErrorImageKeys] = useState<Record<string, true>>(
    {},
  );

  const displayedResults = results;
  const resultCardWidth = isDesktopLayout ? 152 : 180;

  const markImageLoaded = (key: string) => {
    setLoadedImageKeys((previous) =>
      previous[key] ? previous : { ...previous, [key]: true },
    );
  };

  const markImageError = (key: string) => {
    setErrorImageKeys((previous) =>
      previous[key] ? previous : { ...previous, [key]: true },
    );
  };

  const inputStyle = [
    styles.input,
    {
      borderColor: colours.border,
      backgroundColor: colours.background,
      color: colours.text,
    },
  ];

  return (
    <View style={styles.card}>
      <View
        style={[styles.rowHeader, !isDesktopLayout && styles.rowHeaderStacked]}
      >
        <View style={[styles.fieldBlock, isDesktopLayout && styles.fieldBlockRow]}>
          <Text style={[styles.label, { color: colours.text }]}>Title</Text>
          <TextInput
            style={inputStyle}
            value={title}
            onChangeText={onTitleChange}
            placeholder="Book title"
            placeholderTextColor={colours.idleText}
            autoCapitalize="words"
            autoCorrect={true}
            returnKeyType="search"
            onSubmitEditing={onSearch}
            accessibilityLabel="Title"
          />
        </View>

        <View style={[styles.fieldBlock, isDesktopLayout && styles.fieldBlockRow]}>
          <Text style={[styles.label, { color: colours.text }]}>
            Author <Text style={styles.optionalLabel}>(optional)</Text>
          </Text>
          <TextInput
            style={inputStyle}
            value={author}
            onChangeText={onAuthorChange}
            placeholder="Author name"
            placeholderTextColor={colours.idleText}
            autoCapitalize="words"
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={onSearch}
            accessibilityLabel="Author"
          />
        </View>

        <Button
          label="Search"
          icon="search"
          variant="primary"
          loading={isSearching}
          style={[
            styles.searchButton,
            !isDesktopLayout && styles.searchButtonStacked,
          ]}
          onPress={onSearch}
          disabled={!title.trim()}
        />
      </View>

      {error && (
        <Text style={[styles.errorText, { color: colours.warning }]}>
          {error}
        </Text>
      )}

      {isLimited && (
        <View style={[styles.limitedBanner, { borderColor: colours.border }]}>
          <Ionicons name="warning-outline" size={16} color={colours.warning} />
          <Text style={[styles.limitedBannerText, { color: colours.text }]}>
            More works matched than shown. Add or refine the author to narrow
            the list.
          </Text>
        </View>
      )}

      {hasSearched ? (
        displayedResults.length > 0 ? (
          <View style={styles.resultsBlock}>
            <Text style={[styles.resultsHeading, { color: colours.text }]}>
              {displayedResults.length} matching work
              {displayedResults.length === 1 ? "" : "s"}
            </Text>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={true}
              contentContainerStyle={styles.horizontalResultsContent}
            >
              {displayedResults.map((result, index) => {
                const { book } = result;
                const matchBadge = MATCH_QUALITY_BADGES[result.matchQuality];
                const status = book.humeLibraryData?.item_status;
                const barcode = book.humeLibraryData?.item_barcode;
                const key = `${barcode || book.Title || "result"}-${index}`;
                const thumbnailUrl = buildBarcodeThumbnailUrl(
                  serverlessUrl,
                  barcode,
                );
                const hasError = thumbnailUrl
                  ? errorImageKeys[key] === true
                  : true;
                const hasLoaded = loadedImageKeys[key] === true;

                return (
                  <TouchableOpacity
                    key={key}
                    activeOpacity={0.85}
                    onPress={() => onSelectResult(index)}
                    style={[
                      styles.resultCard,
                      { width: resultCardWidth },
                      {
                        borderColor:
                          selectedResultIndex === index
                            ? colours.primary
                            : colours.border,
                        backgroundColor: colours.panelBackground,
                      },
                      selectedResultIndex === index && {
                        ...styles.selectedResultCard,
                        backgroundColor: colours.background,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.thumbnailContainer,
                        isDesktopLayout
                          ? {
                              height: undefined,
                              aspectRatio: 3 / 4,
                            }
                          : null,
                        {
                          borderColor: colours.border,
                          backgroundColor: colours.background,
                        },
                      ]}
                    >
                      {thumbnailUrl ? (
                        <>
                          <Image
                            source={{ uri: thumbnailUrl }}
                            style={[
                              styles.thumbnailImage,
                              { opacity: hasLoaded && !hasError ? 1 : 0.05 },
                            ]}
                            resizeMode="cover"
                            onLoad={() => markImageLoaded(key)}
                            onError={() => markImageError(key)}
                          />

                          {(!hasLoaded || hasError) && (
                            <View style={styles.thumbnailOverlay}>
                              {hasError ? (
                                <>
                                  <Ionicons
                                    name="image-outline"
                                    size={16}
                                    color={colours.idleText}
                                  />
                                  <Text
                                    style={[
                                      styles.thumbnailFallbackText,
                                      { color: colours.idleText },
                                    ]}
                                  >
                                    Image unavailable
                                  </Text>
                                </>
                              ) : (
                                <ActivityIndicator
                                  size="small"
                                  color={colours.idleText}
                                />
                              )}
                            </View>
                          )}
                        </>
                      ) : (
                        <View style={styles.thumbnailOverlay}>
                          <Ionicons
                            name="barcode-outline"
                            size={16}
                            color={colours.idleText}
                          />
                          <Text
                            style={[
                              styles.thumbnailFallbackText,
                              { color: colours.idleText },
                            ]}
                          >
                            No barcode
                          </Text>
                        </View>
                      )}
                    </View>

                    <Text
                      style={[styles.resultTitle, { color: colours.text }]}
                      numberOfLines={2}
                    >
                      {book.Title || "Untitled"}
                    </Text>
                    {book.Author ? (
                      <Text
                        style={[styles.resultAuthor, { color: colours.text }]}
                        numberOfLines={1}
                      >
                        by {book.Author}
                      </Text>
                    ) : null}

                    <View style={styles.matchBadgeWrap}>
                      <Badge
                        label={matchBadge.label}
                        size="sm"
                        tone={matchBadge.tone}
                        variant="subtle"
                      />
                    </View>

                    <Text
                      style={[styles.resultMeta, { color: colours.text }]}
                    >
                      {formatCopies(result)}
                    </Text>

                    {barcode ? (
                      <Text
                        style={[styles.resultMeta, { color: colours.text }]}
                      >
                        Copy: {barcode}
                      </Text>
                    ) : null}

                    {status ? (
                      <Text
                        style={[styles.resultMeta, { color: colours.text }]}
                      >
                        Status: {status}
                      </Text>
                    ) : null}
                    <Text style={[styles.resultMeta, { color: colours.text }]}>
                      Last activity: {formatLastActivity(book)}
                    </Text>
                    <View style={styles.selectionBadgeWrap}>
                      <Badge
                        label={
                          selectedResultIndex === index
                            ? "Selected for master list"
                            : "Tap to select"
                        }
                        uppercase
                        size="sm"
                        tone={
                          selectedResultIndex === index ? "primary" : "neutral"
                        }
                        variant={
                          selectedResultIndex === index ? "subtle" : "outline"
                        }
                      />
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        ) : (
          <Text style={[styles.emptyText, { color: colours.idleText }]}>
            No matching results found.
          </Text>
        )
      ) : (
        <Text style={[styles.emptyText, { color: colours.idleText }]}>
          Edit the title or author above, then press Search to check matches.
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    gap: 10,
  },
  rowHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  rowHeaderStacked: {
    flexDirection: "column",
    alignItems: "stretch",
  },
  fieldBlock: {
    gap: 6,
  },
  fieldBlockRow: {
    flex: 1,
  },
  optionalLabel: {
    fontWeight: "500",
    textTransform: "none",
    letterSpacing: 0,
  },
  label: {
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === "web" ? 10 : 12,
    fontSize: 15,
    fontWeight: "500",
  },
  searchButton: {
    minWidth: 104,
    marginTop: 20,
  },
  searchButtonStacked: {
    marginTop: 0,
  },
  errorText: {
    fontSize: 13,
    fontWeight: "600",
  },
  limitedBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderRadius: 10,
    backgroundColor: "rgba(0,0,0,0.03)",
  },
  limitedBannerText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
  },
  resultsBlock: {
    gap: 8,
  },
  horizontalResultsContent: {
    gap: 10,
    paddingBottom: 2,
  },
  resultsHeading: {
    fontSize: 13,
    fontWeight: "700",
  },
  resultCard: {
    width: 180,
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    gap: 4,
  },
  selectedResultCard: {
    borderWidth: 2,
  },
  thumbnailContainer: {
    height: 120,
    borderRadius: 8,
    borderWidth: 1,
    overflow: "hidden",
    justifyContent: "center",
  },
  thumbnailImage: {
    width: "100%",
    height: "100%",
  },
  thumbnailOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
    gap: 6,
  },
  thumbnailFallbackText: {
    fontSize: 11,
    fontWeight: "600",
    textAlign: "center",
  },
  resultTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  resultAuthor: {
    fontSize: 12,
    fontWeight: "500",
  },
  resultMeta: {
    fontSize: 11,
    lineHeight: 14,
  },
  selectionBadgeWrap: {
    marginTop: 2,
  },
  matchBadgeWrap: {
    flexDirection: "row",
    marginVertical: 2,
  },
  emptyText: {
    fontSize: 12,
    fontStyle: "italic",
  },
});

export default ShelfTitleSearchRow;
