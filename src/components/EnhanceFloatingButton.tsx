import React, { useState, useEffect } from "react";
import {
  TouchableOpacity,
  StyleSheet,
  View,
  Text,
  ActivityIndicator,
  Linking,
  Image,
  Modal,
  ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { EnhancementProgress, useSavedCrops } from "../context/SavedCrops";
import colours from "../styles/colours";

interface EnhanceFloatingButtonProps {
  cropId: string | null;
}

const EnhanceFloatingButton: React.FC<EnhanceFloatingButtonProps> = ({
  cropId,
}) => {
  const { enhanceCropBooksWithMetadata, enhancementProgress } = useSavedCrops();
  const [completionModalVisible, setCompletionModalVisible] = useState(false);
  const [sourceSelectionModalVisible, setSourceSelectionModalVisible] =
    useState(false); // NEW
  const [completionData, setCompletionData] = useState<{
    successCount: number;
    skippedCount: number;
    noBarcodeCount: number;
    noIsbnCount: number;
    failureCount: number;
    openLibraryCount: number;
    googleBooksCount: number;
    syndeticsCount: number;
    rateLimitedCount: number;
    openLibraryRateLimitedCount: number;
    googleBooksRateLimitedCount: number;
  } | null>(null);

  // Don't show button if no crop is active
  if (!cropId) return null;

  const isEnhancing =
    enhancementProgress?.cropId === cropId && enhancementProgress.isEnhancing;

  const progress =
    enhancementProgress?.cropId === cropId && enhancementProgress.totalBooks > 0
      ? Math.round(
          (enhancementProgress.processedCount /
            enhancementProgress.totalBooks) *
            100,
        )
      : 0;

  // Watch for enhancement completion
  useEffect(() => {
    if (
      enhancementProgress?.cropId === cropId &&
      !enhancementProgress.isEnhancing &&
      enhancementProgress.processedCount > 0
    ) {
      setCompletionData({
        successCount: enhancementProgress.successCount,
        skippedCount: enhancementProgress.skippedCount,
        noBarcodeCount: enhancementProgress.noBarcodeCount,
        noIsbnCount: enhancementProgress.noIsbnCount,
        failureCount: enhancementProgress.failureCount,
        openLibraryCount: enhancementProgress.openLibraryCount || 0,
        googleBooksCount: enhancementProgress.googleBooksCount || 0,
        syndeticsCount: enhancementProgress.syndeticsCount || 0, // NEW
        rateLimitedCount: enhancementProgress.rateLimitedCount || 0,
        openLibraryRateLimitedCount:
          enhancementProgress.openLibraryRateLimitedCount || 0,
        googleBooksRateLimitedCount:
          enhancementProgress.googleBooksRateLimitedCount || 0,
      });
      setCompletionModalVisible(true);
    }
  }, [enhancementProgress, cropId]);

  const handlePress = async () => {
    if (!cropId || isEnhancing) return;

    // Show source selection modal instead of immediately starting enhancement
    setSourceSelectionModalVisible(true);
  };

  // NEW: Handle source selection and start enhancement
  const handleSourceSelection = async (
    source: "hybrid" | "openLibrary" | "googleBooks" | "syndetics",
  ) => {
    setSourceSelectionModalVisible(false);

    if (!cropId) return;

    try {
      // FIXED: Pass the selected source to the enhancement function
      await enhanceCropBooksWithMetadata(cropId, undefined, source);
    } catch (error) {
      console.error("Error enhancing books:", error);
    }
  };

  const closeCompletionModal = () => {
    setCompletionModalVisible(false);
    setCompletionData(null);
  };

  const closeSourceSelectionModal = () => {
    setSourceSelectionModalVisible(false);
  };

  return (
    <>
      <View style={styles.container}>
        {isEnhancing && enhancementProgress && (
          <View style={styles.progressContainer}>
            <Text style={styles.progressText}>
              {progress}% ({enhancementProgress.processedCount}/
              {enhancementProgress.totalBooks})
            </Text>
            <Text style={styles.statusText}>
              ✓ {enhancementProgress.successCount} • ⏭{" "}
              {enhancementProgress.skippedCount} • 🏷️{" "}
              {enhancementProgress.noBarcodeCount} • 📚{" "}
              {enhancementProgress.noIsbnCount} • ✗{" "}
              {enhancementProgress.failureCount}
              {(enhancementProgress.openLibraryCount > 0 ||
                enhancementProgress.googleBooksCount > 0) && (
                <Text>
                  {" "}
                  • 📖 {enhancementProgress.openLibraryCount || 0} • 🌐{" "}
                  {enhancementProgress.googleBooksCount || 0}
                  {enhancementProgress.syndeticsCount > 0 &&
                    ` • 📷 ${enhancementProgress.syndeticsCount}`}{" "}
                  {/* NEW */}
                </Text>
              )}
              {/* Update progress display to show separate rate limits */}
              {enhancementProgress.rateLimitedCount > 0 && (
                <Text style={styles.rateLimitText}>
                  {" "}
                  • ⏸️ {enhancementProgress.rateLimitedCount} rate limited
                  {enhancementProgress.openLibraryRateLimitedCount > 0 &&
                    ` (📖 ${enhancementProgress.openLibraryRateLimitedCount} OL)`}
                  {enhancementProgress.googleBooksRateLimitedCount > 0 &&
                    ` (🌐 ${enhancementProgress.googleBooksRateLimitedCount} GB)`}
                </Text>
              )}
            </Text>
            <Text style={styles.messageText} numberOfLines={1}>
              {enhancementProgress.lastMessage}
            </Text>
            <TouchableOpacity
              style={styles.attributionContainer}
              onPress={() => Linking.openURL("https://openlibrary.org")}
            >
              <Text style={styles.attributionText}>
                Data from OpenLibrary.org & Google Books
              </Text>
            </TouchableOpacity>
          </View>
        )}
        <TouchableOpacity
          style={[styles.button, isEnhancing ? styles.buttonEnhancing : null]}
          onPress={handlePress}
          disabled={isEnhancing}
        >
          {isEnhancing ? (
            <ActivityIndicator color="#ffffff" size="small" />
          ) : (
            <>
              <Ionicons name="library-outline" size={24} color={colours.text} />
              <Text style={styles.buttonText}>ISBN</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* NEW: Source Selection Modal */}
      <Modal
        animationType="slide"
        transparent
        visible={sourceSelectionModalVisible}
        onRequestClose={closeSourceSelectionModal}
      >
        <View style={styles.modalContainer}>
          <SafeAreaView style={styles.modalView}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Choose Enhancement Source</Text>
              <TouchableOpacity onPress={closeSourceSelectionModal}>
                <Ionicons name="close" size={24} color={colours.text} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalContent}>
              <Text style={styles.sourceDescription}>
                Select which service to use for enhancing your books with cover
                images and metadata:
              </Text>

              {/* OpenLibrary Option */}
              <TouchableOpacity
                style={styles.sourceOption}
                onPress={() => handleSourceSelection("openLibrary")}
              >
                <View style={styles.sourceOptionHeader}>
                  <Ionicons name="library-outline" size={24} color="#FF9800" />
                  <Text style={styles.sourceOptionTitle}>OpenLibrary Only</Text>
                </View>
                <Text style={styles.sourceOptionDescription}>
                  Free, comprehensive book database with detailed metadata and
                  some cover images. Best for complete book information.
                  {"\n"}Rate limit: 100 queries per 5 minutes.
                </Text>
              </TouchableOpacity>

              {/* Google Books Option */}
              <TouchableOpacity
                style={styles.sourceOption}
                onPress={() => handleSourceSelection("googleBooks")}
              >
                <View style={styles.sourceOptionHeader}>
                  <Ionicons name="logo-google" size={24} color="#4285F4" />
                  <Text style={styles.sourceOptionTitle}>
                    Google Books Only
                  </Text>
                </View>
                <Text style={styles.sourceOptionDescription}>
                  Excellent cover images and good metadata coverage.
                  High-quality book information from Google's extensive
                  database.
                  {"\n"}Rate limit: 100 queries per minute.
                </Text>
              </TouchableOpacity>

              {/* Syndetics Option */}
              <TouchableOpacity
                style={styles.sourceOption}
                onPress={() => handleSourceSelection("syndetics")}
              >
                <View style={styles.sourceOptionHeader}>
                  <Ionicons name="image-outline" size={24} color="#9C27B0" />
                  <Text style={styles.sourceOptionTitle}>Syndetics Only</Text>
                </View>
                <Text style={styles.sourceOptionDescription}>
                  Cover images only. Fast and reliable for book covers, but
                  doesn't provide additional metadata. No rate limits.
                </Text>
              </TouchableOpacity>

              {/* Hybrid Option (Experimental) - moved to bottom */}
              <TouchableOpacity
                style={[styles.sourceOption, styles.experimentalOption]}
                onPress={() => handleSourceSelection("hybrid")}
              >
                <View style={styles.sourceOptionHeader}>
                  <Ionicons name="layers-outline" size={24} color="#607D8B" />
                  <Text style={styles.sourceOptionTitle}>Smart Hybrid</Text>
                  <View style={styles.experimentalBadge}>
                    <Text style={styles.experimentalText}>EXPERIMENTAL</Text>
                  </View>
                </View>
                <Text style={styles.sourceOptionDescription}>
                  Tries OpenLibrary first for comprehensive data, then Google
                  Books for better cover images, with Syndetics as a final
                  fallback for covers only. May be slower due to multiple API
                  calls.
                </Text>
              </TouchableOpacity>

              <View style={styles.attributionSection}>
                <Text style={styles.attributionNote}>
                  All sources are free to use and respect the terms of service
                  of their respective providers.
                </Text>
              </View>
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>

      {/* Completion Modal */}
      <Modal
        animationType="slide"
        transparent
        visible={completionModalVisible}
        onRequestClose={closeCompletionModal}
      >
        <View style={styles.modalContainer}>
          <SafeAreaView style={styles.modalView}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Enhancement Complete</Text>
              <TouchableOpacity onPress={closeCompletionModal}>
                <Ionicons name="close" size={24} color={colours.text} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalContent}>
              {completionData && (
                <>
                  <View style={styles.resultsContainer}>
                    <Text style={styles.resultItem}>
                      • {completionData.successCount} books updated successfully
                    </Text>
                    {completionData.openLibraryCount > 0 && (
                      <Text style={styles.resultItem}>
                        • {completionData.openLibraryCount} enhanced with
                        OpenLibrary data
                      </Text>
                    )}
                    {completionData.googleBooksCount > 0 && (
                      <Text style={styles.resultItem}>
                        • {completionData.googleBooksCount} enhanced with Google
                        Books covers
                      </Text>
                    )}
                    {completionData.syndeticsCount > 0 && (
                      <Text style={styles.resultItem}>
                        • {completionData.syndeticsCount} enhanced with
                        Syndetics covers
                      </Text>
                    )}
                    <Text style={styles.resultItem}>
                      • {completionData.skippedCount} already had data
                    </Text>
                    <Text style={styles.resultItem}>
                      • {completionData.noBarcodeCount} books had no barcode
                    </Text>
                    <Text style={styles.resultItem}>
                      • {completionData.noIsbnCount} books had no ISBN data
                    </Text>
                    <Text style={styles.resultItem}>
                      • {completionData.failureCount} books could not find
                      public data
                    </Text>
                    {/* Update completion modal to show separate rate limiting */}
                    {completionData.openLibraryRateLimitedCount > 0 && (
                      <Text style={styles.resultItem}>
                        • {completionData.openLibraryRateLimitedCount} books
                        were rate limited by OpenLibrary API
                      </Text>
                    )}
                    {completionData.googleBooksRateLimitedCount > 0 && (
                      <Text style={styles.resultItem}>
                        • {completionData.googleBooksRateLimitedCount} books
                        were rate limited by Google Books API
                      </Text>
                    )}
                  </View>

                  <View style={styles.multiSourceAttributionContainer}>
                    <TouchableOpacity
                      style={styles.modalAttributionContainer}
                      onPress={() => Linking.openURL("https://openlibrary.org")}
                    >
                      <Text style={styles.openLibraryAttributionText}>
                        Data from OpenLibrary.org
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.modalAttributionContainer}
                      onPress={() =>
                        Linking.openURL(
                          "https://books.google.com/intl/en/googlebooks/about/",
                        )
                      }
                    >
                      <Image
                        source={require("../../assets/poweredbygoogle.png")}
                        style={styles.modalGoogleAttributionImage}
                        resizeMode="contain"
                      />
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    style={styles.okButton}
                    onPress={closeCompletionModal}
                  >
                    <Text style={styles.okButtonText}>OK</Text>
                  </TouchableOpacity>
                </>
              )}
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    bottom: 20,
    right: 20,
    alignItems: "flex-end",
  },
  button: {
    backgroundColor: colours.panelBackground,
    borderColor: colours.border,
    borderWidth: 1,
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: "center",
    alignItems: "center",
    elevation: 6,
  },
  buttonEnhancing: {
    backgroundColor: colours.panelBackground,
  },
  progressContainer: {
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    padding: 8,
    borderRadius: 4,
    marginBottom: 8,
    maxWidth: 250,
  },
  progressText: {
    color: colours.text,
    fontSize: 12,
    fontWeight: "bold",
  },
  statusText: {
    color: colours.text,
    fontSize: 11,
    opacity: 0.9,
    marginTop: 2,
  },
  messageText: {
    color: colours.text,
    fontSize: 10,
    opacity: 0.8,
    marginTop: 2,
  },
  buttonText: {
    color: colours.text,
    fontSize: 12,
    fontWeight: "500",
    marginTop: 2,
  },
  googleAttributionImage: {
    height: 16,
    width: 80, // Adjust based on your image proportions and space constraints
  },
  attributionContainer: {
    marginTop: 4,
    paddingVertical: 2,
    paddingHorizontal: 4,
    borderRadius: 2,
    alignSelf: "center",
    alignItems: "center",
  },
  attributionText: {
    fontSize: 10,
    color: colours.text,
    opacity: 0.7,
    fontStyle: "italic",
  },
  multiSourceAttributionContainer: {
    marginBottom: 25,
  },
  openLibraryAttributionText: {
    fontSize: 12,
    color: colours.text,
    opacity: 0.7,
    fontStyle: "italic",
  },

  // Modal styles - updated to match IsbnWizard
  modalContainer: {
    flex: 1,
    justifyContent: "center",
    backgroundColor: "rgba(0, 0, 0, 0.5)",
  },
  modalView: {
    margin: 20,
    backgroundColor: colours.panelBackground,
    borderColor: colours.border,
    borderWidth: 1,
    borderRadius: 20,
    padding: 0, // Remove padding from main container
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
    maxHeight: "80%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 0, // Remove margin
    borderBottomWidth: 1,
    borderBottomColor: colours.border,
    paddingBottom: 15,
    paddingHorizontal: 20, // Add horizontal padding
    paddingTop: 20, // Add top padding
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: colours.text,
  },
  modalContent: {
    paddingBottom: 30,
    paddingHorizontal: 20, // Add horizontal padding to scroll content
  },
  resultsContainer: {
    width: "100%",
    marginBottom: 25,
    marginTop: 20, // Add top margin for spacing
  },
  resultItem: {
    fontSize: 16,
    color: colours.text,
    marginBottom: 12, // Increased spacing between items
    paddingLeft: 0, // Remove left padding
  },
  modalAttributionContainer: {
    alignItems: "flex-start", // Left align like IsbnWizard
    justifyContent: "flex-start",
    marginBottom: 25,
    paddingVertical: 8,
  },
  modalGoogleAttributionImage: {
    height: 24,
    width: 120,
  },
  okButton: {
    backgroundColor: colours.panelBackground,
    paddingVertical: 12,
    paddingHorizontal: 30,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colours.border,
    alignSelf: "center", // Center the button
  },
  okButtonText: {
    color: colours.text,
    fontSize: 16,
    fontWeight: "600",
  },
  rateLimitText: {
    color: "#ff9800", // Orange color to indicate rate limiting
    fontWeight: "500",
  },

  // NEW: Source selection modal styles
  sourceDescription: {
    fontSize: 16,
    color: colours.text,
    marginBottom: 20,
    lineHeight: 22,
    opacity: 0.8,
  },
  sourceOption: {
    backgroundColor: colours.panelBackground,
    borderColor: colours.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  recommendedOption: {
    borderColor: "#4CAF50",
    borderWidth: 2,
  },
  sourceOptionHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  sourceOptionTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: colours.text,
    marginLeft: 12,
    flex: 1,
  },
  recommendedBadge: {
    backgroundColor: "#4CAF50",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  recommendedText: {
    color: "#ffffff",
    fontSize: 10,
    fontWeight: "600",
  },
  sourceOptionDescription: {
    fontSize: 14,
    color: colours.text,
    opacity: 0.8,
    lineHeight: 20,
    marginLeft: 36,
  },
  attributionSection: {
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: colours.border,
  },
  attributionNote: {
    fontSize: 12,
    color: colours.text,
    opacity: 0.6,
    fontStyle: "italic",
    textAlign: "center",
  },
  experimentalOption: {
    borderColor: "#607D8B",
    borderWidth: 1,
    opacity: 0.9,
  },
  experimentalBadge: {
    backgroundColor: "#607D8B",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  experimentalText: {
    color: "#ffffff",
    fontSize: 10,
    fontWeight: "600",
  },
});

export default EnhanceFloatingButton;
