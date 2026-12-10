import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Book, PublicData } from "../../types/types";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { useSettings } from "../../context/EndpointSettings";
import { applyCoverImageSizeToUrl } from "../../api/coverImageUrl";
import { lookupIsbn } from "../../api/isbnLookup";
import { fetchIsbnMetadata } from "../../api/isbnMetadata";
import { fetchBookMetadata } from "../../api/bookMetadata";
import BookInfoRow from "./BookInfoRow";

interface Props {
  item: Book;
  onIsbnSelected: (isbn: string) => void;
  onMetadataFetched: (
    bookUpdates: Partial<Book>,
    publicDataUpdates: Partial<PublicData>,
  ) => void;
}

const PublicDataSection: React.FC<Props> = ({
  item,
  onIsbnSelected,
  onMetadataFetched,
}) => {
  const { colours, preferredCoverImageSize } = useTheme();
  const themedStyles = styles(colours);
  const { serverlessUrl } = useSettings();

  const publicData = item.openLibraryData || {};
  const barcode = item.humeLibraryData?.item_barcode;
  const currentIsbn = publicData.Item_isbn ?? "";
  const title =
    item.Title?.trim() || item.humeLibraryData?.catalog_title?.trim() || "";
  const author =
    item.Author?.trim() ||
    item.humeLibraryData?.catalog_author?.trim() ||
    undefined;

  const [isbnOptions, setIsbnOptions] = useState<string[]>([]);
  const [isbnLoading, setIsbnLoading] = useState(false);
  const [isbnLookupFailed, setIsbnLookupFailed] = useState(false);
  const [isbnDropdownOpen, setIsbnDropdownOpen] = useState(false);
  const [isMetadataLoading, setIsMetadataLoading] = useState(false);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);

  useEffect(() => {
    if (!barcode || !serverlessUrl) return;

    let cancelled = false;
    setIsbnLoading(true);
    setIsbnLookupFailed(false);

    lookupIsbn(serverlessUrl, barcode)
      .then((response) => {
        if (cancelled) return;
        if (response.isbns && response.isbns.length > 0) {
          setIsbnOptions(response.isbns.map((entry) => entry.isbn));
        } else {
          setIsbnLookupFailed(true);
        }
      })
      .catch(() => {
        if (!cancelled) setIsbnLookupFailed(true);
      })
      .finally(() => {
        if (!cancelled) setIsbnLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [barcode, serverlessUrl]);

  const handleGetMetadata = async () => {
    if (!currentIsbn || !serverlessUrl) return;
    setIsMetadataLoading(true);
    try {
      const metadataUrl = `${serverlessUrl}/isbn-metadata?isbn=${encodeURIComponent(currentIsbn.trim())}`;
      console.log("[PublicDataSection] Fetching ISBN metadata:", metadataUrl);
      const meta = await fetchIsbnMetadata(serverlessUrl, currentIsbn);

      const bookUpdates: Partial<Book> = {};
      const publicDataUpdates: Partial<PublicData> = {};

      if (meta.title) bookUpdates.Title = meta.title;
      if (meta.authors && meta.authors.length > 0)
        bookUpdates.Author = meta.authors.join(" / ");
      if (meta.coverUrl) bookUpdates.CoverURL = meta.coverUrl;
      if (meta.publishedDate)
        publicDataUpdates.Published_Date = meta.publishedDate;
      if (meta.publisher) publicDataUpdates.Publisher = meta.publisher;
      if (meta.description) publicDataUpdates.Description = meta.description;
      if (meta.pageCount) publicDataUpdates.Page_Count = meta.pageCount;

      onMetadataFetched(bookUpdates, publicDataUpdates);
    } catch (error: any) {
      Alert.alert(
        "Metadata not found",
        error?.message ?? "Could not fetch metadata for this ISBN.",
      );
    } finally {
      setIsMetadataLoading(false);
    }
  };

  const handleGetMetadataByTitle = async () => {
    if (!title || !serverlessUrl) return;
    setIsMetadataLoading(true);
    try {
      const meta = await fetchBookMetadata(serverlessUrl, { title, author });
      if (!meta) {
        Alert.alert(
          "Metadata not found",
          `Could not find metadata for "${title}".`,
        );
        return;
      }

      const bookUpdates: Partial<Book> = {};
      const publicDataUpdates: Partial<PublicData> = {};

      if (meta.title) bookUpdates.Title = meta.title;
      if (meta.isbn?.trim())
        publicDataUpdates.Item_isbn = meta.isbn.trim();
      if (meta.authors.length > 0)
        bookUpdates.Author = meta.authors.join(" / ");
      if (meta.coverUrl) bookUpdates.CoverURL = meta.coverUrl;
      if (meta.publishedDate)
        publicDataUpdates.Published_Date = meta.publishedDate;
      if (meta.publisher) publicDataUpdates.Publisher = meta.publisher;
      if (meta.description) publicDataUpdates.Description = meta.description;
      if (meta.pageCount != null)
        publicDataUpdates.Page_Count = meta.pageCount;
      if (meta.categories.length > 0)
        publicDataUpdates.Subjects = meta.categories;

      onMetadataFetched(bookUpdates, publicDataUpdates);
    } catch (error) {
      Alert.alert(
        "Metadata not found",
        error instanceof Error
          ? error.message
          : "Could not fetch metadata for this title.",
      );
    } finally {
      setIsMetadataLoading(false);
    }
  };

  const coverThumbUri = (isbn: string) =>
    applyCoverImageSizeToUrl(
      `${serverlessUrl}/coverimages?isbn=${isbn}`,
      preferredCoverImageSize,
    )!;

  const renderIsbnPicker = () => {
    if (isbnLoading) {
      return (
        <View style={themedStyles.isbnLoadingRow}>
          <ActivityIndicator size="small" color={colours.primary} />
          <Text style={themedStyles.mutedText}>Loading ISBNs…</Text>
        </View>
      );
    }

    if (isbnOptions.length === 0) {
      return (
        <>
          <BookInfoRow label="ISBN" value={currentIsbn} monospace />
          {barcode && isbnLookupFailed && (
            <Text style={themedStyles.noteText}>
              No ISBNs found for this barcode
            </Text>
          )}
        </>
      );
    }

    return (
      <View>
        <TouchableOpacity
          style={themedStyles.isbnPickerTrigger}
          onPress={() => setIsbnDropdownOpen((open) => !open)}
          activeOpacity={0.7}
        >
          <Image
            source={{ uri: coverThumbUri(currentIsbn || isbnOptions[0]) }}
            style={themedStyles.isbnThumbnail}
            resizeMode="contain"
          />
          <View style={{ flex: 1 }}>
            <Text style={themedStyles.isbnLabel}>ISBN</Text>
            <Text style={themedStyles.isbnValue} numberOfLines={1}>
              {currentIsbn || "Select ISBN"}
            </Text>
          </View>
          <Text style={themedStyles.mutedText}>
            {isbnOptions.length} option{isbnOptions.length === 1 ? "" : "s"}
          </Text>
          <Ionicons
            name={isbnDropdownOpen ? "chevron-up" : "chevron-down"}
            size={16}
            color={colours.text}
          />
        </TouchableOpacity>
        {isbnDropdownOpen && (
          <View style={themedStyles.isbnDropdownList}>
            {isbnOptions.map((isbn, index) => (
              <TouchableOpacity
                key={isbn}
                style={[
                  themedStyles.isbnDropdownItem,
                  index === isbnOptions.length - 1 &&
                    themedStyles.isbnDropdownItemLast,
                  isbn === currentIsbn && themedStyles.isbnDropdownItemSelected,
                ]}
                onPress={() => {
                  onIsbnSelected(isbn);
                  setIsbnDropdownOpen(false);
                }}
                activeOpacity={0.7}
              >
                <Image
                  source={{ uri: coverThumbUri(isbn) }}
                  style={themedStyles.isbnThumbnail}
                  resizeMode="contain"
                />
                <Text style={themedStyles.isbnValue} numberOfLines={1}>
                  {isbn}
                </Text>
                {isbn === currentIsbn && (
                  <Ionicons
                    name="checkmark"
                    size={16}
                    color={colours.primary}
                  />
                )}
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>
    );
  };

  const description = publicData.Description?.trim();

  return (
    <View style={themedStyles.container}>
      <View style={themedStyles.isbnBlock}>
        {renderIsbnPicker()}
        <TouchableOpacity
          style={[
            themedStyles.metadataButton,
            (!currentIsbn || isMetadataLoading) &&
              themedStyles.metadataButtonDisabled,
          ]}
          onPress={handleGetMetadata}
          disabled={!currentIsbn || isMetadataLoading}
          activeOpacity={0.7}
        >
          {isMetadataLoading ? (
            <ActivityIndicator size="small" color={colours.primary} />
          ) : (
            <>
              <Ionicons
                name="cloud-download-outline"
                size={15}
                color={colours.text}
              />
              <Text style={themedStyles.metadataButtonText}>Get Metadata</Text>
            </>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            themedStyles.metadataButton,
            (!title || !serverlessUrl || isMetadataLoading) &&
              themedStyles.metadataButtonDisabled,
          ]}
          onPress={handleGetMetadataByTitle}
          disabled={!title || !serverlessUrl || isMetadataLoading}
          activeOpacity={0.7}
        >
          {isMetadataLoading ? (
            <ActivityIndicator size="small" color={colours.primary} />
          ) : (
            <>
              <Ionicons
                name="cloud-download-outline"
                size={15}
                color={colours.text}
              />
              <Text style={themedStyles.metadataButtonText}>
                Get Metadata by Title
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <BookInfoRow label="Author" value={publicData.Author} />
      <BookInfoRow label="Publisher" value={publicData.Publisher} />
      <BookInfoRow label="Published" value={publicData.Published_Date} />
      <BookInfoRow label="Pages" value={publicData.Page_Count || undefined} />
      <BookInfoRow label="Subjects" value={publicData.Subjects} />

      {description ? (
        <View style={themedStyles.descriptionBlock}>
          <Text style={themedStyles.descriptionLabel}>Description</Text>
          <Text
            style={themedStyles.descriptionText}
            numberOfLines={descriptionExpanded ? undefined : 4}
            selectable
          >
            {description}
          </Text>
          {description.length > 220 && (
            <TouchableOpacity
              onPress={() => setDescriptionExpanded((v) => !v)}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Text style={themedStyles.showMoreText}>
                {descriptionExpanded ? "Show less" : "Show more"}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      ) : null}
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      paddingHorizontal: 12,
      paddingBottom: 8,
      marginBottom: 10,
    },
    isbnBlock: {
      gap: 8,
      marginTop: 6,
      marginBottom: 6,
    },
    isbnLoadingRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingVertical: 8,
    },
    mutedText: {
      fontSize: 12,
      color: colours.idleText,
    },
    noteText: {
      fontSize: 12,
      color: colours.idleText,
      fontStyle: "italic",
      marginTop: 4,
    },
    isbnPickerTrigger: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      padding: 8,
      backgroundColor: colours.background,
    },
    isbnLabel: {
      fontSize: 11,
      color: colours.idleText,
    },
    isbnValue: {
      flex: 1,
      fontSize: 14,
      color: colours.text,
      letterSpacing: 0.4,
    },
    isbnThumbnail: {
      width: 30,
      height: 45,
      borderRadius: 3,
      backgroundColor: colours.border,
    },
    isbnDropdownList: {
      marginTop: 4,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      overflow: "hidden",
      backgroundColor: colours.panelBackground,
    },
    isbnDropdownItem: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      padding: 8,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    isbnDropdownItemLast: {
      borderBottomWidth: 0,
    },
    isbnDropdownItemSelected: {
      backgroundColor: colours.background,
    },
    metadataButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      paddingVertical: 8,
      minHeight: 36,
    },
    metadataButtonDisabled: {
      opacity: 0.4,
    },
    metadataButtonText: {
      fontSize: 13,
      fontWeight: "600",
      color: colours.text,
    },
    descriptionBlock: {
      paddingTop: 8,
    },
    descriptionLabel: {
      fontSize: 12,
      color: colours.idleText,
      marginBottom: 4,
    },
    descriptionText: {
      fontSize: 13,
      lineHeight: 19,
      color: colours.text,
    },
    showMoreText: {
      fontSize: 12,
      fontWeight: "600",
      color: colours.primary,
      marginTop: 4,
    },
  });

export default PublicDataSection;
