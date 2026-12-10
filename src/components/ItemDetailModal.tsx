import React from "react";
import { useEffect, useState } from "react";
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
  Linking,
  Alert,
  Image,
  ActivityIndicator,
} from "react-native";
import { Book } from "../types/types";
import { Ionicons } from "@expo/vector-icons";
import { lightColours } from "../styles/colours";
import { useTheme } from "../context/ThemeContext";

interface ItemDetailModalProps {
  visible: boolean;
  item: Book | null;
  onClose: () => void;
}

export const ItemDetailModal: React.FC<ItemDetailModalProps> = ({
  visible,
  item,
  onClose,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const [coverImage, setCoverImage] = useState<string | null>(null);
  const [imageLoading, setImageLoading] = useState(false);

  useEffect(() => {
    if (item && visible) {
      fetchBookCover();
    }

    // Clear the image when modal closes
    return () => {
      setCoverImage(null);
    };
  }, [item, visible]);

  if (!item) return null;

  const fetchBookCover = async () => {
    if (!item.Title) return;

    setImageLoading(true);

    try {
      const title = cleanTitle(item.Title);
      const author = item.Author ? formatAuthorName(item.Author) : "";

      // Create query for Google Books API
      let query = encodeURIComponent(`intitle:${title}`);
      if (author) {
        query += encodeURIComponent(` inauthor:${author}`);
      }

      const response = await fetch(
        `https://www.googleapis.com/books/v1/volumes?q=${query}&maxResults=1`,
      );

      const data = await response.json();

      if (
        data.items &&
        data.items.length > 0 &&
        data.items[0].volumeInfo &&
        data.items[0].volumeInfo.imageLinks
      ) {
        // Get the thumbnail URL
        let imageUrl = data.items[0].volumeInfo.imageLinks.thumbnail;

        // Convert http to https if needed
        if (imageUrl && imageUrl.startsWith("http:")) {
          imageUrl = imageUrl.replace("http:", "https:");
        }

        setCoverImage(imageUrl);
      } else {
        setCoverImage(null);
      }
    } catch (error) {
      console.error("Error fetching book cover:", error);
      setCoverImage(null);
    } finally {
      setImageLoading(false);
    }
  };

  if (!item) return null;

  const formatDate = (dateString: string | undefined) => {
    if (!dateString) return "No date available";

    const date = new Date(dateString);
    const day = date.getDate().toString().padStart(2, "0");
    const month = (date.getMonth() + 1).toString().padStart(2, "0");
    const year = date.getFullYear();

    return `${day}/${month}/${year}`;
  };

  const cleanTitle = (title: string | undefined): string => {
    if (!title) return "No title";
    return title.replace(/\/+$/, "").trim();
  };

  const formatAuthorName = (author: string | undefined): string => {
    if (!author) return "Unknown author";

    // Remove trailing comma and whitespace
    const cleanAuthor = author.replace(/,\s*$/, "");

    // Split on comma and trim whitespace
    const parts = cleanAuthor.split(",").map((part) => part.trim());

    // If we have both last and first name, swap them
    if (parts.length >= 2) {
      return `${parts[1]} ${parts[0]}`;
    }

    // If only one part, return as is
    return parts[0];
  };

  const searchOnline = () => {
    const title = cleanTitle(item.Title);
    const author = item.Author ? formatAuthorName(item.Author) : "";

    // Create search query
    let searchQuery = title;
    if (author) {
      searchQuery += ` ${author}`;
    }

    // Create search URL (using Google as default)
    const url = `https://www.google.com/search?q=${encodeURIComponent(
      searchQuery,
    )}`;

    // Open URL in browser
    Linking.canOpenURL(url)
      .then((supported) => {
        if (supported) {
          return Linking.openURL(url);
        } else {
          Alert.alert("Error", "Cannot open browser");
        }
      })
      .catch((error) => {
        console.error("An error occurred", error);
      });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={themedStyles.modalContainer}>
        <View style={themedStyles.modalContent}>
          <View style={themedStyles.modalHeader}>
            <TouchableOpacity
              onPress={onClose}
              style={themedStyles.closeButton}
            >
              <Ionicons name="close" size={24} color={colours.text} />
            </TouchableOpacity>
          </View>

          <ScrollView style={themedStyles.scrollView}>
            {/* Title row with search button */}
            <View style={themedStyles.titleContainer}>
              <Text style={themedStyles.title}>{cleanTitle(item.Title)}</Text>
              <TouchableOpacity
                onPress={searchOnline}
                style={themedStyles.floatingSearchButton}
              >
                <Ionicons name="globe-outline" size={22} color={colours.text} />
              </TouchableOpacity>
            </View>

            {item.Author && (
              <View style={themedStyles.detailRow}>
                <Text style={themedStyles.value}>
                  {formatAuthorName(item.Author)}
                </Text>
              </View>
            )}

            {imageLoading ? (
              <View style={themedStyles.coverImageContainer}>
                <ActivityIndicator size="large" color={colours.primary} />
              </View>
            ) : coverImage ? (
              <View style={themedStyles.coverImageContainer}>
                <Image
                  source={{ uri: coverImage }}
                  style={themedStyles.coverImage}
                  resizeMode="contain"
                />
              </View>
            ) : null}

            <View style={themedStyles.sectionTitle}>
              <Text style={themedStyles.sectionTitleText}>Item Details</Text>
            </View>

            <View style={themedStyles.detailRow}>
              <Text style={themedStyles.label}>Barcode</Text>
              <Text style={themedStyles.value}>
                {item.humeLibraryData?.item_barcode}
              </Text>
            </View>

            <View style={themedStyles.detailRow}>
              <Text style={themedStyles.label}>Location</Text>
              <Text style={themedStyles.value}>
                {item.humeLibraryData?.item_library_code}
              </Text>
            </View>

            <View style={themedStyles.detailRow}>
              <Text style={themedStyles.label}>Collection</Text>
              <Text style={themedStyles.value}>
                {item.humeLibraryData?.item_collection}
              </Text>
            </View>

            <View style={themedStyles.detailRow}>
              <Text style={themedStyles.label}>Call Number</Text>
              <Text style={themedStyles.value}>
                {item.humeLibraryData?.item_call_number}
              </Text>
            </View>

            <View style={themedStyles.sectionTitle}>
              <Text style={themedStyles.sectionTitleText}>
                Usage Statistics
              </Text>
            </View>

            <View style={themedStyles.detailRow}>
              <Text style={themedStyles.label}>Total Checkouts</Text>
              <Text style={themedStyles.value}>
                {item.humeLibraryData?.item_legacy_total_charges}
              </Text>
            </View>

            <View style={themedStyles.detailRow}>
              <Text style={themedStyles.label}>Current Status</Text>
              <Text style={themedStyles.value}>
                {item.humeLibraryData?.item_status}
              </Text>
            </View>

            <View style={themedStyles.detailRow}>
              <Text style={themedStyles.label}>Created</Text>
              <Text style={themedStyles.value}>
                {formatDate(item.humeLibraryData?.item_created_date)}
              </Text>
            </View>

            <View style={themedStyles.detailRow}>
              <Text style={themedStyles.label}>Last Activity</Text>
              <Text style={themedStyles.value}>
                {formatDate(item.humeLibraryData?.item_last_activity_date)}
              </Text>
            </View>

            <View style={themedStyles.sectionTitle}>
              <Text style={themedStyles.sectionTitleText}>Categories</Text>
            </View>

            <View style={themedStyles.detailRow}>
              <Text style={themedStyles.label}>Type</Text>
              <Text style={themedStyles.value}>
                {item.humeLibraryData?.item_type}
              </Text>
            </View>

            {item.humeLibraryData?.item_category1 && (
              <View style={themedStyles.detailRow}>
                <Text style={themedStyles.label}>Categories</Text>
                <Text style={themedStyles.value}>
                  {[
                    item.humeLibraryData?.item_category1,
                    item.humeLibraryData?.item_category2,
                    item.humeLibraryData?.item_category3,
                    item.humeLibraryData?.item_category4,
                    item.humeLibraryData?.item_category5,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </Text>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    modalContainer: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "flex-end",
    },
    modalContent: {
      backgroundColor: colours.panelBackground,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      maxHeight: "80%",
      paddingBottom: Platform.OS === "ios" ? 40 : 24,
      borderWidth: 1,
      borderColor: colours.border,
      borderBottomWidth: 0,
    },
    modalHeader: {
      flexDirection: "row",
      justifyContent: "flex-end",
      padding: 16,
    },
    closeButton: {
      padding: 4,
    },
    scrollView: {
      paddingHorizontal: 16,
    },
    title: {
      fontSize: 24,
      fontWeight: "600",
      color: colours.text,
      flex: 1,
      marginRight: 12,
    },
    detailRow: {
      marginBottom: 16,
    },
    label: {
      fontSize: 14,
      color: colours.text,
      marginBottom: 4,
      opacity: 0.7,
    },
    value: {
      fontSize: 16,
      color: colours.text,
    },
    sectionTitle: {
      marginTop: 24,
      marginBottom: 16,
      paddingBottom: 8,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    sectionTitleText: {
      fontSize: 18,
      fontWeight: "600",
      color: colours.text,
    },
    searchButton: {
      backgroundColor: colours.background,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      padding: 10,
      borderRadius: 8,
      marginTop: 10,
      marginBottom: 20,
      borderWidth: 1,
      borderColor: colours.border,
    },
    searchButtonText: {
      color: colours.text,
      marginLeft: 8,
      fontWeight: "500",
    },
    coverImageContainer: {
      alignItems: "center",
      justifyContent: "center",
      height: 200,
      marginBottom: 16,
    },
    coverImage: {
      width: 140,
      height: 200,
      borderRadius: 8,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.2,
      shadowRadius: 3,
      borderWidth: 1,
      borderColor: colours.border,
    },
    titleContainer: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 16,
    },
    floatingSearchButton: {
      backgroundColor: colours.background,
      borderRadius: 20,
      width: 40,
      height: 40,
      alignItems: "center",
      justifyContent: "center",
      elevation: 3,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.2,
      shadowRadius: 2,
      borderWidth: 1,
      borderColor: colours.border,
    },
  });
