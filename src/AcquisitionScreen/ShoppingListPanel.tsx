import React, { useState } from "react";
import {
  View,
  Text,
  Image,
  StyleSheet,
  ScrollView,
  TextInput,
  Platform,
  Alert,
  useWindowDimensions,
} from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import Panel from "../components/Panel";
import Button, { IconButton } from "../components/Button";
import Chip from "../components/Chip";
import Badge from "../components/Badge";
import {
  AcquisitionMissingEntry,
  AcquisitionSearchResponse,
} from "../api/acquisitionsSearch";
import { BookMetadataResponse } from "../api/bookMetadata";
import { isValidIsbn } from "../api/isbnPriceEstimate";
import type { IsbnPriceEstimate } from "../api/isbnPriceEstimate";
import { type HarryHartogPriceEstimate } from "../api/harryHartogPriceEstimate";
import {
  getPreferredPurchasePriceEstimate,
  getPurchasePriceSummary,
} from "./acquisitionExportUtils";
import { RangeSlider } from "../CultivateScreen/CustomSilder";

const AUD_FORMATTER = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
});

const slugify = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const SHOW_BOOKTOPIA_CONTROLS = false;

const buildBooktopiaUrl = (
  title: string | null | undefined,
  author: string | null | undefined,
  isbn: string | null | undefined,
): string => {
  if (!SHOW_BOOKTOPIA_CONTROLS) return "";
  const titleSlug = slugify(title ?? "");
  const authorSlug = slugify(author ?? "");
  const normalizedIsbn = (isbn ?? "").replace(/[\s-]/g, "");
  if (!titleSlug || !authorSlug || !normalizedIsbn) return "";
  return `https://www.booktopia.com.au/${titleSlug}-${authorSlug}/book/${normalizedIsbn}.html`;
};

export interface ShoppingListPanelProps {
  advancedOptionsEnabled: boolean;
  serverlessUrl: string;
  searchResults: AcquisitionSearchResponse;
  purchaseEntries: AcquisitionMissingEntry[];
  displayedShoppingEntries: AcquisitionMissingEntry[];
  shoppingListMetadata: Record<string, BookMetadataResponse | null>;
  metadataLookupStatuses: Record<string, ShoppingMetadataLookupStatus>;
  purchasePriceEstimates: Record<string, IsbnPriceEstimate>;
  hartogPriceEstimates: Record<string, HarryHartogPriceEstimate>;
  /** Changes the requested qty for a title by delta; reaching zero deletes the request. */
  onChangeQty: (key: string, delta: number) => void;
  /** Permanently removes the title from the request and the entry table. */
  onDeleteEntry: (key: string) => void;
  onEditEntry: (key: string, field: "author" | "title", value: string) => void;
  shoppingListSort: {
    field: "none" | "title" | "author" | "date";
    dir: "asc" | "desc";
  };
  onSetSort: (sort: {
    field: "none" | "title" | "author" | "date";
    dir: "asc" | "desc";
  }) => void;
  shoppingYearRange: {
    min: string;
    max: string;
  };
  shoppingYearBounds: { min: number; max: number } | null;
  shoppingYearDistribution: [number, number][];
  onSetShoppingYearRange: (range: { min: string; max: string }) => void;
  onResetShoppingYearRange: () => void;
  shoppingViewMode: "list" | "gallery";
  onSetViewMode: (mode: "list" | "gallery") => void;
  shoppingExpanded: boolean;
  onToggleExpanded: () => void;
  isEnrichingShoppingList: boolean;
  shoppingEnrichProgress: { done: number; total: number } | null;
  wishlistSaving: boolean;
  onGetMetadata: () => void;
  onLookupMetadata: (entryKey: string, lookupType: "title" | "isbn") => void;
  onCopyShoppingList: () => void;
  onSendToSupplier: () => void;
  onSaveCrop: () => void;
  outputTitleCount: number;
  purchaseCopyCount: number;
  isExporting: boolean;
  exportError: string | null;
  onExportList: () => void;
  purchaseLookupIsbnCount: number;
  isFetchingPurchaseLinks: boolean;
  purchaseLinkProgress: { done: number; total: number } | null;
  purchaseLinksError: string | null;
  purchaseLinksFetchedCount: number;
  onGetPurchaseLinks: () => void;
  isFetchingHartogPrices: boolean;
  hartogPriceProgress: { done: number; total: number } | null;
  hartogPricesError: string | null;
  hartogPricesFetchedCount: number;
  hartogLookupTitleCount: number;
  onGetHartogPrices: () => void;
  booktopiaLookupCount: number;
  isFetchingBooktopiaPrices: boolean;
  booktopiaPriceProgress: { done: number; total: number } | null;
  booktopiaPricesError: string | null;
  booktopiaPricesFetchedCount: number;
  onGetBooktopiaPrices: () => void;
  onOpenPurchaseLink: (url: string) => void;
}

export type ShoppingMetadataLookupStatus = {
  state: "loading" | "found" | "notFound" | "error";
  message?: string;
  lookupType?: "title" | "isbn";
};

const ShoppingListPanel: React.FC<ShoppingListPanelProps> = ({
  advancedOptionsEnabled,
  serverlessUrl,
  searchResults,
  purchaseEntries,
  displayedShoppingEntries,
  shoppingListMetadata,
  metadataLookupStatuses,
  purchasePriceEstimates,
  hartogPriceEstimates,
  onChangeQty,
  onDeleteEntry,
  onEditEntry,
  shoppingListSort,
  onSetSort,
  shoppingYearRange,
  shoppingYearBounds,
  shoppingYearDistribution,
  onSetShoppingYearRange,
  onResetShoppingYearRange,
  shoppingViewMode,
  onSetViewMode,
  shoppingExpanded,
  onToggleExpanded,
  isEnrichingShoppingList,
  shoppingEnrichProgress,
  wishlistSaving,
  onGetMetadata,
  onLookupMetadata,
  onCopyShoppingList,
  onSendToSupplier,
  onSaveCrop,
  outputTitleCount,
  purchaseCopyCount,
  isExporting,
  exportError,
  onExportList,
  purchaseLookupIsbnCount,
  isFetchingPurchaseLinks,
  purchaseLinkProgress,
  purchaseLinksError,
  purchaseLinksFetchedCount,
  onGetPurchaseLinks,
  isFetchingHartogPrices,
  hartogPriceProgress,
  hartogPricesError,
  hartogPricesFetchedCount,
  hartogLookupTitleCount,
  onGetHartogPrices,
  booktopiaLookupCount,
  isFetchingBooktopiaPrices,
  booktopiaPriceProgress,
  booktopiaPricesError,
  booktopiaPricesFetchedCount,
  onGetBooktopiaPrices,
  onOpenPurchaseLink,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const { width: windowWidth } = useWindowDimensions();
  const [panelWidth, setPanelWidth] = useState<number | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [failedCoverUrls, setFailedCoverUrls] = useState<Set<string>>(
    new Set(),
  );
  const getCoverCandidates = (
    entryIsbn: string | null | undefined,
    metadata: BookMetadataResponse | null,
  ): string[] => {
    const candidates: string[] = [];
    const baseUrl = serverlessUrl.replace(/\/+$/, "");
    for (const isbn of [metadata?.isbn, entryIsbn]) {
      const normalizedIsbn = isbn?.replace(/[\s-]/g, "").toUpperCase();
      if (!normalizedIsbn || !isValidIsbn(normalizedIsbn)) continue;
      candidates.push(
        `${baseUrl}/coverimages?isbn=${encodeURIComponent(normalizedIsbn)}&size=large`,
      );
    }
    const metadataCoverUrl = metadata?.coverUrl?.trim();
    if (metadataCoverUrl) candidates.push(metadataCoverUrl);
    return [...new Set(candidates)];
  };
  const markCoverFailed = (coverUrl: string) => {
    setFailedCoverUrls((previous) => {
      if (previous.has(coverUrl)) return previous;
      const next = new Set(previous);
      next.add(coverUrl);
      return next;
    });
  };
  const renderMetadataLookup = (entry: AcquisitionMissingEntry) => {
    if (!advancedOptionsEnabled || !showAdvanced) return null;

    const status = metadataLookupStatuses[entry._key];
    const title = entry.title?.trim() ?? "";
    const isbn = entry.isbn?.trim() ?? "";
    const isLoading = status?.state === "loading";
    return (
      <View style={themedStyles.metadataLookupRow}>
        <Button
          label={
            isLoading && status.lookupType === "title"
              ? "Searching…"
              : "By title"
          }
          variant="ghost"
          size="sm"
          icon="search-outline"
          loading={isLoading && status.lookupType === "title"}
          disabled={isLoading || isEnrichingShoppingList || !title}
          onPress={() => onLookupMetadata(entry._key, "title")}
          accessibilityLabel={`Look up metadata by title for ${title || "this title"}`}
        />
        <Button
          label={
            isLoading && status.lookupType === "isbn" ? "Searching…" : "By ISBN"
          }
          variant="ghost"
          size="sm"
          icon="search-outline"
          loading={isLoading && status.lookupType === "isbn"}
          disabled={isLoading || isEnrichingShoppingList || !isValidIsbn(isbn)}
          onPress={() => onLookupMetadata(entry._key, "isbn")}
          accessibilityLabel={`Look up metadata by ISBN ${isbn || "for this title"}`}
        />
        {status?.message ? (
          <Text
            style={
              status.state === "error" || status.state === "notFound"
                ? themedStyles.errorText
                : themedStyles.statusText
            }
            accessibilityLiveRegion="polite"
          >
            {status.message}
          </Text>
        ) : null}
      </View>
    );
  };
  const effectivePanelWidth = panelWidth ?? windowWidth;
  const numGalleryCols =
    effectivePanelWidth >= 1300
      ? 5
      : effectivePanelWidth >= 1020
        ? 4
        : effectivePanelWidth >= 720
          ? 3
          : 2;
  const galleryInnerWidth = Math.max(0, effectivePanelWidth - 34);
  const galleryTileWidth = Math.floor(
    (galleryInnerWidth - 8 * (numGalleryCols - 1)) / numGalleryCols,
  );
  const purchasePriceSummary = getPurchasePriceSummary(
    purchaseEntries,
    purchasePriceEstimates,
    hartogPriceEstimates,
    shoppingListMetadata,
  );
  const renderPurchaseDetails = (
    entryKey: string,
    title: string,
    qty: number,
    style: StyleProp<ViewStyle>,
    booktopiaUrl: string,
  ) => {
    const estimate = getPreferredPurchasePriceEstimate(
      { _key: entryKey, title },
      purchasePriceEstimates,
      hartogPriceEstimates,
      shoppingListMetadata,
    );
    if (!estimate && !booktopiaUrl) return null;

    const firstPurchaseLink = estimate?.purchaseLinks[0];
    const lineTotal =
      !estimate || estimate.estimatedPriceAUD === undefined
        ? undefined
        : (Math.round(estimate.estimatedPriceAUD * 100) * qty) / 100;
    return (
      <View style={style}>
        {estimate && lineTotal !== undefined && (
          <View style={{ alignItems: "flex-end" }}>
            <Text style={themedStyles.purchasePrice}>
              {AUD_FORMATTER.format(lineTotal)}
            </Text>
            {qty > 1 && estimate.estimatedPriceAUD !== undefined && (
              <Text style={themedStyles.unitPrice}>
                {AUD_FORMATTER.format(estimate.estimatedPriceAUD)} each
              </Text>
            )}
          </View>
        )}
        {firstPurchaseLink ? (
          <Button
            label="Buy"
            variant="ghost"
            size="sm"
            icon="open-outline"
            onPress={() => onOpenPurchaseLink(firstPurchaseLink)}
            accessibilityRole="link"
            accessibilityLabel={`Buy ${title} from purchase link`}
          />
        ) : null}
        {booktopiaUrl ? (
          <Button
            label="Booktopia"
            variant="ghost"
            size="sm"
            icon="open-outline"
            onPress={() => onOpenPurchaseLink(booktopiaUrl)}
            accessibilityRole="link"
            accessibilityLabel={`Buy ${title} from Booktopia`}
          />
        ) : null}
      </View>
    );
  };

  const currentRangeMin =
    shoppingYearBounds !== null
      ? Number.isNaN(parseInt(shoppingYearRange.min, 10))
        ? shoppingYearBounds.min
        : parseInt(shoppingYearRange.min, 10)
      : null;

  const currentRangeMax =
    shoppingYearBounds !== null
      ? Number.isNaN(parseInt(shoppingYearRange.max, 10))
        ? shoppingYearBounds.max
        : parseInt(shoppingYearRange.max, 10)
      : null;

  const isYearRangeNarrowed =
    shoppingYearBounds !== null &&
    currentRangeMin !== null &&
    currentRangeMax !== null &&
    (currentRangeMin !== shoppingYearBounds.min ||
      currentRangeMax !== shoppingYearBounds.max);

  const purchaseSummaryText = `${purchaseCopyCount} copies for purchase${
    purchasePriceSummary
      ? ` (estimated ${AUD_FORMATTER.format(purchasePriceSummary.totalEstimatedPriceAUD)})`
      : ""
  }`;
  const unpricedTitleCount = purchasePriceSummary
    ? purchasePriceSummary.totalTitleCount -
      purchasePriceSummary.pricedTitleCount
    : outputTitleCount;
  const hiddenByFilterCount =
    outputTitleCount - displayedShoppingEntries.length;
  const isBusy =
    isEnrichingShoppingList ||
    isFetchingPurchaseLinks ||
    isFetchingHartogPrices ||
    isFetchingBooktopiaPrices;

  const confirmDelete = (key: string, title: string) => {
    const message = `Delete "${title}" from your list? It will also be removed from the entry table.`;
    if (Platform.OS === "web") {
      if (typeof window === "undefined" || window.confirm(message)) {
        onDeleteEntry(key);
      }
      return;
    }
    Alert.alert("Delete item", message, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => onDeleteEntry(key),
      },
    ]);
  };

  const renderQtyStepper = (
    entry: AcquisitionMissingEntry,
    title: string,
    compact = false,
  ) => {
    const qty = entry.missingQty ?? 1;
    const willDelete = qty <= 1 && (entry.foundQty ?? 0) === 0;
    const willLeaveList = qty <= 1 && !willDelete;
    return (
      <View
        style={[themedStyles.stepper, compact && themedStyles.stepperCompact]}
      >
        <IconButton
          icon={willDelete ? "trash-outline" : "remove"}
          variant="ghost"
          size="sm"
          iconColour={willDelete ? colours.warning : colours.text}
          onPress={() => onChangeQty(entry._key, -1)}
          accessibilityRole="button"
          accessibilityLabel={
            willDelete
              ? `Remove ${title} from the list`
              : willLeaveList
                ? `Stop buying ${title}; copies already collected from libraries are kept`
                : `Buy one fewer copy of ${title}`
          }
        />
        <Text
          style={themedStyles.stepperQty}
          accessibilityLabel={`Quantity to buy: ${qty}`}
        >
          ×{qty}
        </Text>
        <IconButton
          icon="add"
          variant="ghost"
          size="sm"
          iconColour={colours.text}
          onPress={() => onChangeQty(entry._key, 1)}
          accessibilityRole="button"
          accessibilityLabel={`Buy one more copy of ${title}`}
        />
      </View>
    );
  };

  const renderYearRange = () => (
    <View style={themedStyles.yearFilterContainer}>
      <View style={themedStyles.yearFilterHeader}>
        <Text style={themedStyles.yearFilterLabel}>Published year range</Text>
        {isYearRangeNarrowed && (
          <Button
            label="Reset"
            variant="ghost"
            size="sm"
            onPress={onResetShoppingYearRange}
          />
        )}
      </View>
      {shoppingYearBounds === null ? (
        <Text style={themedStyles.yearFilterUnavailableText}>
          No valid published years available yet.
        </Text>
      ) : shoppingYearBounds.min === shoppingYearBounds.max ? (
        <Text style={themedStyles.yearFilterUnavailableText}>
          All known items are from {shoppingYearBounds.min}.
        </Text>
      ) : (
        <>
          <Text style={themedStyles.yearFilterValueText}>
            {currentRangeMin} to {currentRangeMax}
          </Text>
          <RangeSlider
            label=""
            value={String(currentRangeMin)}
            onValueChange={(nextMin) => {
              if (currentRangeMax === null || shoppingYearBounds === null)
                return;
              const parsed = parseInt(nextMin, 10);
              const clampedMin = Number.isNaN(parsed)
                ? shoppingYearBounds.min
                : Math.min(
                    Math.max(parsed, shoppingYearBounds.min),
                    currentRangeMax,
                  );
              onSetShoppingYearRange({
                min: String(clampedMin),
                max: String(currentRangeMax),
              });
            }}
            placeholder="Published year"
            min={shoppingYearBounds.min}
            max={shoppingYearBounds.max}
            step={1}
            unit="year"
            maxValue={String(currentRangeMax)}
            onMaxValueChange={(nextMax) => {
              if (currentRangeMin === null || shoppingYearBounds === null)
                return;
              const parsed = parseInt(nextMax, 10);
              const clampedMax = Number.isNaN(parsed)
                ? shoppingYearBounds.max
                : Math.max(
                    Math.min(parsed, shoppingYearBounds.max),
                    currentRangeMin,
                  );
              onSetShoppingYearRange({
                min: String(currentRangeMin),
                max: String(clampedMax),
              });
            }}
            showMaxSlider={true}
            showBackground={true}
            distributionData={shoppingYearDistribution}
            showPercentageMarkers={true}
          />
          <Text style={themedStyles.yearFilterHintText}>
            Items without a known year remain visible.
          </Text>
        </>
      )}
    </View>
  );

  return (
    <Panel
      style={themedStyles.panel}
      title="For Purchase"
      summary={
        shoppingExpanded
          ? ""
          : searchResults.totalMissing === 0
            ? "Nothing to buy."
            : purchaseSummaryText
      }
      collapsible
      expanded={shoppingExpanded}
      onExpandedChange={onToggleExpanded}
      collapseAccessibilityLabel={
        shoppingExpanded ? "Collapse shopping list" : "Expand shopping list"
      }
      titleAdornment={
        <Badge
          label={purchaseCopyCount}
          variant="solid"
          tone="primary"
          size="sm"
        />
      }
      headerActions={
        <Button
          label="Save as Crop"
          variant="secondary"
          size="sm"
          icon="save-outline"
          onPress={onSaveCrop}
          accessibilityLabel={
            "Save shopping list with " +
            purchaseCopyCount +
            " copies as a Crop"
          }
          disabled={wishlistSaving || outputTitleCount === 0}
        />
      }
      onLayout={(event) => {
        const nextWidth = Math.round(event.nativeEvent.layout.width);
        setPanelWidth((current) =>
          current === nextWidth ? current : nextWidth,
        );
      }}
    >
      {shoppingExpanded && (
        <>
          {searchResults.totalMissing === 0 ? (
            <Text style={themedStyles.successText}>
              Nothing to buy — every requested copy is being collected from your
              libraries.
            </Text>
          ) : (
            <>
              <Text style={themedStyles.hintText}>
                Titles you still need to buy. Use − / + to change how many
                copies you want; collecting copies from libraries reduces this
                list automatically.
              </Text>

              <View
                style={themedStyles.topTotalFooter}
                accessibilityLiveRegion="polite"
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={themedStyles.totalLabel}>Total to buy</Text>
                  <Text style={themedStyles.totalMeta}>
                    {purchaseCopyCount}{" "}
                    {purchaseCopyCount === 1 ? "copy" : "copies"} ·{" "}
                    {outputTitleCount}{" "}
                    {outputTitleCount === 1 ? "title" : "titles"}
                  </Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={themedStyles.totalPrice}>
                    {purchasePriceSummary
                      ? AUD_FORMATTER.format(
                          purchasePriceSummary.totalEstimatedPriceAUD,
                        )
                      : "—"}
                  </Text>
                  <Text style={themedStyles.totalMeta}>
                    {!purchasePriceSummary
                      ? "Run a price lookup to estimate cost"
                      : unpricedTitleCount > 0
                        ? `Estimated · ${unpricedTitleCount} ${unpricedTitleCount === 1 ? "title" : "titles"} unpriced`
                        : "Estimated · all titles priced"}
                  </Text>
                </View>
              </View>

              {/* Shopping-list actions */}
              <View style={themedStyles.actionRow}>
                <Button
                  label="Copy"
                  variant="neutral"
                  size="sm"
                  icon="copy-outline"
                  onPress={onCopyShoppingList}
                  disabled={outputTitleCount === 0}
                  accessibilityLabel="Copy shopping list with quantities"
                />
                <Button
                  label="Export"
                  variant="neutral"
                  size="sm"
                  icon="download-outline"
                  loading={isExporting}
                  onPress={onExportList}
                  disabled={
                    isExporting ||
                    isFetchingPurchaseLinks ||
                    isFetchingHartogPrices ||
                    isFetchingBooktopiaPrices ||
                    outputTitleCount === 0
                  }
                  accessibilityRole="button"
                  accessibilityLabel={
                    "Export CSV shopping list with " +
                    purchaseCopyCount +
                    " " +
                    (purchaseCopyCount === 1 ? "copy" : "copies")
                  }
                />
                <Button
                  label="Send to supplier"
                  variant="neutral"
                  size="sm"
                  icon="mail-outline"
                  onPress={onSendToSupplier}
                  disabled={outputTitleCount === 0}
                  accessibilityRole="button"
                  accessibilityLabel={
                    "Draft supplier email for " +
                    purchaseCopyCount +
                    " " +
                    (purchaseCopyCount === 1 ? "copy" : "copies")
                  }
                />
                {SHOW_BOOKTOPIA_CONTROLS && (
                  <Button
                    label={
                      isFetchingBooktopiaPrices
                        ? `${booktopiaPriceProgress?.done ?? 0}/${booktopiaPriceProgress?.total ?? booktopiaLookupCount}`
                        : "Get Booktopia prices"
                    }
                    variant="neutral"
                    size="sm"
                    icon="pricetag-outline"
                    loading={isFetchingBooktopiaPrices}
                    onPress={onGetBooktopiaPrices}
                    disabled={
                      isBusy || isExporting || booktopiaLookupCount === 0
                    }
                    accessibilityRole="button"
                    accessibilityLabel={
                      isFetchingBooktopiaPrices
                        ? "Fetching Booktopia prices"
                        : `Fetch Booktopia prices for ${booktopiaLookupCount} titles`
                    }
                  />
                )}
                <View style={themedStyles.actionSpacer} />
                {advancedOptionsEnabled && (
                  <Button
                    label={showAdvanced ? "Hide advanced" : "Advanced"}
                    variant="ghost"
                    size="sm"
                    icon={showAdvanced ? "chevron-up" : "options-outline"}
                    onPress={() => setShowAdvanced((value) => !value)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: showAdvanced }}
                    accessibilityLabel={
                      showAdvanced
                        ? "Hide advanced shopping list options"
                        : "Show advanced shopping list options: sort, year range and gallery view"
                    }
                  />
                )}
              </View>

              {exportError && (
                <Text style={themedStyles.errorText}>{exportError}</Text>
              )}
              {purchaseLinksError && (
                <Text style={themedStyles.errorText}>{purchaseLinksError}</Text>
              )}
              {hartogPricesError && (
                <Text style={themedStyles.errorText}>{hartogPricesError}</Text>
              )}
              {SHOW_BOOKTOPIA_CONTROLS && booktopiaPricesError && (
                <Text style={themedStyles.errorText}>
                  {booktopiaPricesError}
                </Text>
              )}
              {SHOW_BOOKTOPIA_CONTROLS &&
                !booktopiaPricesError &&
                booktopiaPricesFetchedCount > 0 && (
                  <Text style={themedStyles.statusText}>
                    Booktopia prices updated for {booktopiaPricesFetchedCount}{" "}
                    {booktopiaPricesFetchedCount === 1 ? "title" : "titles"}.
                  </Text>
                )}
              {!purchaseLinksError && purchaseLinksFetchedCount > 0 && (
                <Text style={themedStyles.statusText}>
                  Price estimates fetched for {purchaseLinksFetchedCount}{" "}
                  {purchaseLinksFetchedCount === 1 ? "title" : "titles"}.
                </Text>
              )}
              {!hartogPricesError && hartogPricesFetchedCount > 0 && (
                <Text style={themedStyles.statusText}>
                  Harry Hartog prices fetched for {hartogPricesFetchedCount}{" "}
                  {hartogPricesFetchedCount === 1 ? "title" : "titles"}.
                </Text>
              )}

              {/* Advanced: view mode, sort, year range */}
              {advancedOptionsEnabled && showAdvanced && (
                <View style={themedStyles.shoppingToolbar}>
                  <View style={themedStyles.actionRow}>
                    <Button
                      label={
                        isEnrichingShoppingList
                          ? (shoppingEnrichProgress?.done ?? 0) +
                            "/" +
                            (shoppingEnrichProgress?.total ?? 0)
                          : "Get Metadata"
                      }
                      variant="secondary"
                      size="sm"
                      icon="book-outline"
                      loading={isEnrichingShoppingList}
                      onPress={onGetMetadata}
                      disabled={isBusy}
                    />
                    <Button
                      label={
                        isFetchingPurchaseLinks
                          ? `${purchaseLinkProgress?.done ?? 0}/${purchaseLinkProgress?.total ?? purchaseLookupIsbnCount}`
                          : "Get Purchase Links"
                      }
                      variant="secondary"
                      size="sm"
                      icon="link-outline"
                      loading={isFetchingPurchaseLinks}
                      onPress={onGetPurchaseLinks}
                      disabled={
                        isBusy || isExporting || purchaseLookupIsbnCount === 0
                      }
                      accessibilityRole="button"
                      accessibilityLabel={
                        isFetchingPurchaseLinks
                          ? "Fetching estimated prices and purchase links"
                          : `Fetch estimated prices and purchase links for ${purchaseLookupIsbnCount} ISBNs`
                      }
                    />
                    <Button
                      label={
                        isFetchingHartogPrices
                          ? `${hartogPriceProgress?.done ?? 0}/${hartogPriceProgress?.total ?? hartogLookupTitleCount}`
                          : "Get Hartog Prices"
                      }
                      variant="secondary"
                      size="sm"
                      icon="pricetag-outline"
                      loading={isFetchingHartogPrices}
                      onPress={onGetHartogPrices}
                      disabled={
                        isBusy || isExporting || hartogLookupTitleCount === 0
                      }
                      accessibilityRole="button"
                      accessibilityLabel={
                        isFetchingHartogPrices
                          ? "Fetching Harry Hartog prices and purchase links"
                          : `Fetch Harry Hartog prices and purchase links for ${hartogLookupTitleCount} titles`
                      }
                    />
                  </View>
                  <View style={themedStyles.shoppingToolbarRow}>
                    <Text style={themedStyles.yearFilterLabel}>View</Text>
                    <View style={{ flexDirection: "row", gap: 6 }}>
                      {(
                        [
                          { mode: "list", icon: "list-outline" },
                          { mode: "gallery", icon: "grid-outline" },
                        ] as { mode: "list" | "gallery"; icon: string }[]
                      ).map(({ mode, icon }) => (
                        <Chip
                          key={mode}
                          label={mode === "list" ? "List" : "Gallery"}
                          icon={icon as any}
                          tone="primary"
                          selected={shoppingViewMode === mode}
                          onPress={() => onSetViewMode(mode)}
                        />
                      ))}
                    </View>
                  </View>
                  <View
                    style={[themedStyles.shoppingToolbarRow, { marginTop: 8 }]}
                  >
                    <Text style={themedStyles.yearFilterLabel}>Sort</Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{ gap: 6 }}
                    >
                      {(
                        [
                          { field: "none", label: "Default" },
                          { field: "title", label: "Title" },
                          { field: "author", label: "Author" },
                          { field: "date", label: "Date" },
                        ] as {
                          field: "none" | "title" | "author" | "date";
                          label: string;
                        }[]
                      ).map(({ field, label }) => {
                        const isActive = shoppingListSort.field === field;
                        return (
                          <Chip
                            key={field}
                            label={
                              label +
                              (isActive && field !== "none"
                                ? shoppingListSort.dir === "asc"
                                  ? " \u2191"
                                  : " \u2193"
                                : "")
                            }
                            tone="secondary"
                            selected={isActive}
                            onPress={() => {
                              if (isActive && field !== "none") {
                                onSetSort({
                                  ...shoppingListSort,
                                  dir:
                                    shoppingListSort.dir === "asc"
                                      ? "desc"
                                      : "asc",
                                });
                              } else {
                                onSetSort({ field, dir: "asc" });
                              }
                            }}
                          />
                        );
                      })}
                    </ScrollView>
                  </View>
                  {renderYearRange()}
                </View>
              )}

              {hiddenByFilterCount > 0 && (
                <View style={themedStyles.filterNotice}>
                  <Text style={themedStyles.statusText}>
                    {hiddenByFilterCount}{" "}
                    {hiddenByFilterCount === 1 ? "title is" : "titles are"}{" "}
                    hidden by the year filter (still counted in the total).
                  </Text>
                  <Button
                    label="Show all"
                    variant="ghost"
                    size="sm"
                    onPress={onResetShoppingYearRange}
                  />
                </View>
              )}
              {displayedShoppingEntries.length === 0 &&
                outputTitleCount > 0 && (
                  <Text style={themedStyles.statusText}>
                    No titles match the current filters.
                  </Text>
                )}

              {shoppingViewMode === "gallery" ? (
                <View style={themedStyles.galleryGrid}>
                  {displayedShoppingEntries.map((entry) => {
                    const meta = shoppingListMetadata[entry._key] ?? null;
                    const displayTitle =
                      entry.title || meta?.title || entry.isbn || "Untitled";
                    const displayAuthor = entry.author || meta?.authors[0];
                    const qty = entry.missingQty ?? 1;
                    const displayIsbn = entry.isbn || meta?.isbn;
                    const coverUrl =
                      getCoverCandidates(entry.isbn, meta).find(
                        (candidate) => !failedCoverUrls.has(candidate),
                      ) ?? null;

                    return (
                      <View
                        key={entry._key}
                        style={[
                          themedStyles.galleryTile,
                          { width: galleryTileWidth },
                        ]}
                      >
                        <IconButton
                          icon="trash-outline"
                          variant="overlay"
                          size="sm"
                          accessibilityLabel={
                            "Delete " + displayTitle + " from the list"
                          }
                          onPress={() =>
                            confirmDelete(entry._key, displayTitle)
                          }
                          hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                          style={themedStyles.galleryTileRemove}
                        />
                        <Badge
                          label={"×" + qty}
                          variant="overlay"
                          size="md"
                          style={themedStyles.galleryTileQtyBadge}
                        />

                        {coverUrl ? (
                          <Image
                            source={{ uri: coverUrl }}
                            style={[
                              themedStyles.galleryTileCover,
                              { width: "100%" },
                            ]}
                            resizeMode="cover"
                            onError={() => markCoverFailed(coverUrl)}
                          />
                        ) : (
                          <View
                            style={[
                              themedStyles.galleryTilePlaceholder,
                              { width: "100%" },
                            ]}
                          >
                            <Ionicons
                              name="book-outline"
                              size={20}
                              color={colours.idleText}
                            />
                            <Text
                              style={themedStyles.galleryTilePlaceholderText}
                              numberOfLines={2}
                            >
                              {displayIsbn ?? displayTitle}
                            </Text>
                          </View>
                        )}
                        <View style={themedStyles.galleryTileInfo}>
                          <Text
                            style={themedStyles.galleryTileTitle}
                            numberOfLines={2}
                          >
                            {displayTitle}
                          </Text>
                          {!!displayAuthor && (
                            <Text
                              style={themedStyles.galleryTileAuthor}
                              numberOfLines={1}
                            >
                              {displayAuthor}
                            </Text>
                          )}
                          {(entry.foundQty ?? 0) > 0 && (
                            <Text style={themedStyles.collectingText}>
                              +{entry.foundQty} collecting
                            </Text>
                          )}
                          {renderMetadataLookup(entry)}
                          {renderQtyStepper(entry, displayTitle, true)}
                          {renderPurchaseDetails(
                            entry._key,
                            displayTitle,
                            qty,
                            themedStyles.galleryPurchaseDetails,
                            buildBooktopiaUrl(
                              entry.title || meta?.title,
                              displayAuthor,
                              displayIsbn,
                            ),
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>
              ) : (
                <View style={themedStyles.listContainer}>
                  {displayedShoppingEntries.map((entry) => {
                    const meta = shoppingListMetadata[entry._key] ?? null;
                    const metaLine = [
                      entry.isbn || meta?.isbn,
                      meta?.publisher,
                      meta?.publishedDate,
                    ]
                      .filter(Boolean)
                      .join(" \u00b7 ");
                    const qty = entry.missingQty ?? 1;
                    const displayTitle =
                      entry.title || entry.isbn || "this title";
                    const coverUrl =
                      getCoverCandidates(entry.isbn, meta).find(
                        (candidate) => !failedCoverUrls.has(candidate),
                      ) ?? null;

                    return (
                      <View key={entry._key} style={themedStyles.bookRow}>
                        {coverUrl ? (
                          <Image
                            source={{ uri: coverUrl }}
                            style={themedStyles.coverThumb}
                            resizeMode="cover"
                            onError={() => markCoverFailed(coverUrl)}
                          />
                        ) : (
                          <View style={themedStyles.coverPlaceholder}>
                            <Ionicons
                              name="book-outline"
                              size={14}
                              color={colours.idleText}
                            />
                          </View>
                        )}
                        <View style={themedStyles.bookRowInfo}>
                          <TextInput
                            style={themedStyles.bookRowTitleInput}
                            value={entry.title ?? meta?.title ?? ""}
                            placeholder={entry.isbn || "Title"}
                            placeholderTextColor={colours.idleText}
                            onChangeText={(v) =>
                              onEditEntry(entry._key, "title", v)
                            }
                            accessibilityLabel="Title"
                          />
                          <TextInput
                            style={themedStyles.bookRowAuthorInput}
                            value={entry.author ?? meta?.authors[0] ?? ""}
                            placeholder="Author"
                            placeholderTextColor={colours.idleText}
                            onChangeText={(v) =>
                              onEditEntry(entry._key, "author", v)
                            }
                            accessibilityLabel="Author"
                          />
                          {!!metaLine && (
                            <Text
                              style={themedStyles.bookRowMeta}
                              numberOfLines={1}
                            >
                              {metaLine}
                            </Text>
                          )}
                          {(entry.foundQty ?? 0) > 0 && (
                            <Text style={themedStyles.collectingText}>
                              +{entry.foundQty} collecting from libraries (
                              {entry.desiredQty ?? qty} wanted)
                            </Text>
                          )}
                          {renderMetadataLookup(entry)}
                        </View>
                        <View style={themedStyles.bookRowRight}>
                          {renderQtyStepper(entry, displayTitle)}
                          {renderPurchaseDetails(
                            entry._key,
                            displayTitle,
                            qty,
                            themedStyles.bookRowPurchaseDetails,
                            buildBooktopiaUrl(
                              entry.title || meta?.title,
                              entry.author || meta?.authors[0],
                              entry.isbn || meta?.isbn,
                            ),
                          )}
                        </View>
                        <IconButton
                          icon="trash-outline"
                          variant="ghost"
                          size="sm"
                          iconColour={colours.idleText}
                          style={themedStyles.removeButton}
                          onPress={() =>
                            confirmDelete(entry._key, displayTitle)
                          }
                          accessibilityRole="button"
                          accessibilityLabel={
                            "Delete " + displayTitle + " from the list"
                          }
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        />
                      </View>
                    );
                  })}
                </View>
              )}

              {/* Live total */}
              <View
                style={themedStyles.totalFooter}
                accessibilityLiveRegion="polite"
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={themedStyles.totalLabel}>Total to buy</Text>
                  <Text style={themedStyles.totalMeta}>
                    {purchaseCopyCount}{" "}
                    {purchaseCopyCount === 1 ? "copy" : "copies"} ·{" "}
                    {outputTitleCount}{" "}
                    {outputTitleCount === 1 ? "title" : "titles"}
                  </Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={themedStyles.totalPrice}>
                    {purchasePriceSummary
                      ? AUD_FORMATTER.format(
                          purchasePriceSummary.totalEstimatedPriceAUD,
                        )
                      : "—"}
                  </Text>
                  <Text style={themedStyles.totalMeta}>
                    {!purchasePriceSummary
                      ? "Run a price lookup to estimate cost"
                      : unpricedTitleCount > 0
                        ? `Estimated · ${unpricedTitleCount} ${unpricedTitleCount === 1 ? "title" : "titles"} unpriced`
                        : "Estimated · all titles priced"}
                  </Text>
                </View>
              </View>
            </>
          )}
        </>
      )}
    </Panel>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    panel: {
      marginVertical: 8,
    },
    successText: {
      fontSize: 14,
      color: colours.primary,
      fontStyle: "italic",
    },
    panelActionHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 8,
      marginBottom: 4,
    },
    summaryText: {
      fontSize: 13,
      color: colours.textSecondary,
      flex: 1,
      minWidth: 0,
      marginRight: 8,
    },

    shoppingToolbar: {
      padding: 10,
      marginBottom: 8,
      borderRadius: 6,
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
    },
    shoppingToolbarRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: 8,
    },
    showingText: {
      fontSize: 12,
      color: colours.textSecondary,
      fontStyle: "italic",
    },
    yearFilterContainer: {
      marginTop: 8,
    },
    yearFilterHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 6,
    },
    yearFilterLabel: {
      fontSize: 12,
      color: colours.textSecondary,
      fontWeight: "600",
    },
    yearFilterValueText: {
      fontSize: 12,
      color: colours.text,
      marginBottom: 4,
    },
    yearFilterHintText: {
      marginTop: 4,
      fontSize: 11,
      color: colours.textSecondary,
    },
    yearFilterUnavailableText: {
      fontSize: 12,
      color: colours.textSecondary,
      fontStyle: "italic",
    },
    bookRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colours.border,
      gap: 10,
    },
    coverThumb: {
      width: 36,
      height: 50,
      borderRadius: 3,
      backgroundColor: colours.border,
      flexShrink: 0,
    },
    coverPlaceholder: {
      width: 36,
      height: 50,
      borderRadius: 3,
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
      justifyContent: "center",
      alignItems: "center",
      flexShrink: 0,
    },
    bookRowInfo: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    bookRowPurchaseDetails: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "flex-end",
      flexWrap: "wrap",
      gap: 6,
      marginLeft: 8,
    },
    galleryPurchaseDetails: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 4,
      marginTop: 2,
    },
    purchasePrice: {
      fontSize: 12,
      fontWeight: "600",
      color: colours.text,
    },
    bookRowTitle: {
      fontSize: 13,
      fontWeight: "600",
      color: colours.text,
    },
    bookRowAuthor: {
      fontSize: 12,
      color: colours.textSecondary,
    },
    bookRowTitleInput: {
      fontSize: 13,
      fontWeight: "600",
      color: colours.text,
      padding: 0,
    },
    bookRowAuthorInput: {
      fontSize: 12,
      color: colours.text,
      padding: 0,
    },
    bookRowMeta: {
      fontSize: 11,
      color: colours.textSecondary,
    },
    isbnChipText: {
      fontSize: 13,
      fontFamily: "monospace",
      color: colours.text,
    },
    metaTagsRow: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 6,
      marginTop: 2,
    },
    galleryTileQtyBadge: { position: "absolute", top: 4, left: 4, zIndex: 1 },
    isbnChipRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: 6,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colours.border,
    },
    removeButton: { marginLeft: 4 },
    hintText: {
      fontSize: 12,
      color: colours.textSecondary,
      marginBottom: 8,
    },
    topTotalFooter: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      marginBottom: 12,
      paddingBottom: 12,
      paddingHorizontal: 4,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    actionRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 6,
      marginBottom: 6,
    },
    actionSpacer: { flexGrow: 1 },
    errorText: { color: colours.warning, fontSize: 12, marginBottom: 2 },
    statusText: {
      fontSize: 12,
      color: colours.textSecondary,
      flexShrink: 1,
    },
    filterNotice: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      marginBottom: 4,
    },
    listContainer: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colours.border,
      marginTop: 4,
    },
    bookRowRight: {
      alignItems: "flex-end",
      gap: 4,
      flexShrink: 0,
    },
    collectingText: {
      fontSize: 11,
      color: colours.primary,
      fontWeight: "600",
    },
    metadataLookupRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 4,
      marginTop: 2,
    },
    stepper: {
      flexDirection: "row",
      alignItems: "center",
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 999,
      backgroundColor: colours.background,
    },
    stepperCompact: { alignSelf: "flex-start", marginTop: 4 },
    stepperQty: {
      minWidth: 30,
      textAlign: "center",
      fontSize: 14,
      fontWeight: "700",
      color: colours.text,
    },
    unitPrice: {
      fontSize: 10,
      color: colours.textSecondary,
    },
    totalFooter: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      marginTop: 12,
      paddingTop: 12,
      paddingHorizontal: 4,
      borderTopWidth: 2,
      borderTopColor: colours.border,
    },
    totalLabel: {
      fontSize: 15,
      fontWeight: "700",
      color: colours.text,
    },
    totalMeta: {
      fontSize: 12,
      color: colours.textSecondary,
    },
    totalPrice: {
      fontSize: 20,
      fontWeight: "700",
      color: colours.text,
    },
    galleryGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 8,
    },
    galleryTile: {
      borderRadius: 6,
      overflow: "hidden",
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
      position: "relative",
    },
    galleryTileCover: {
      aspectRatio: 2 / 3,
    },
    galleryTilePlaceholder: {
      aspectRatio: 2 / 3,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: colours.background,
      gap: 4,
      padding: 6,
    },
    galleryTilePlaceholderText: {
      fontSize: 9,
      color: colours.textSecondary,
      textAlign: "center",
      fontFamily: "monospace",
    },
    galleryTileInfo: {
      padding: 6,
      gap: 2,
    },
    galleryTileTitle: {
      fontSize: 11,
      fontWeight: "600",
      color: colours.text,
    },
    galleryTileAuthor: {
      fontSize: 10,
      color: colours.textSecondary,
    },
    galleryTileRemove: { position: "absolute", top: 4, right: 4, zIndex: 1 },
  });

export default ShoppingListPanel;
