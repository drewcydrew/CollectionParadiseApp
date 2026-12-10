import React from "react";
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";

interface ProgressIndicatorProps {
  coverProgress: any;
  metadataProgress: any;
  isbnProgress: any;
  coverCompletionModalVisible: boolean;
  setCoverCompletionModalVisible: (visible: boolean) => void;
  coverCompletionData: any;
  setCoverCompletionData: (data: any) => void;
  metadataCompletionModalVisible: boolean;
  setMetadataCompletionModalVisible: (visible: boolean) => void;
  metadataCompletionData: any;
  setMetadataCompletionData: (data: any) => void;
  isbnCompletionModalVisible: boolean;
  setIsbnCompletionModalVisible: (visible: boolean) => void;
  isbnCompletionData: any;
  setIsbnCompletionData: (data: any) => void;
}

const HarvestProgressIndicators: React.FC<ProgressIndicatorProps> = ({
  coverProgress,
  metadataProgress,
  isbnProgress,
  coverCompletionModalVisible,
  setCoverCompletionModalVisible,
  coverCompletionData,
  setCoverCompletionData,
  metadataCompletionModalVisible,
  setMetadataCompletionModalVisible,
  metadataCompletionData,
  setMetadataCompletionData,
  isbnCompletionModalVisible,
  setIsbnCompletionModalVisible,
  isbnCompletionData,
  setIsbnCompletionData,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const closeCoverCompletionModal = () => {
    setCoverCompletionModalVisible(false);
    setCoverCompletionData(null);
  };

  const closeMetadataCompletionModal = () => {
    setMetadataCompletionModalVisible(false);
    setMetadataCompletionData(null);
  };

  const closeIsbnCompletionModal = () => {
    setIsbnCompletionModalVisible(false);
    setIsbnCompletionData(null);
  };

  const renderProgressCard = (
    progress: any,
    bottom: number,
    attributionText: string,
  ) => {
    if (!progress || !progress.isActive) return null;

    const progressPercent =
      progress.totalBooks > 0
        ? Math.round((progress.processedCount / progress.totalBooks) * 100)
        : 0;

    return (
      <View
        style={[
          themedStyles.progressFloatingContainer,
          { bottom },
          { pointerEvents: "none" },
        ]}
      >
        <View style={themedStyles.progressCard}>
          <Text style={themedStyles.progressText}>
            {progressPercent}% ({progress.processedCount}/{progress.totalBooks})
          </Text>
          <Text style={themedStyles.statusText}>
            ✓{" "}
            {progress.coverFoundCount ||
              progress.metadataFoundCount ||
              progress.isbnFoundCount ||
              0}{" "}
            • {progress.isbnFoundCount ? `📚 ${progress.isbnFoundCount}` : ""} •
            ✗{" "}
            {progress.coverFailedCount ||
              progress.metadataFailedCount ||
              progress.isbnFailedCount ||
              0}
            {progress.rateLimitedCount > 0 && (
              <Text style={themedStyles.rateLimitText}>
                {" "}
                • ⏸️ {progress.rateLimitedCount} rate limited
              </Text>
            )}
          </Text>
          <Text style={themedStyles.messageText} numberOfLines={1}>
            {progress.lastMessage}
          </Text>
          <View style={themedStyles.attributionContainer}>
            <Text style={themedStyles.attributionText}>{attributionText}</Text>
          </View>
        </View>
      </View>
    );
  };

  const renderCompletionModal = (
    visible: boolean,
    onClose: () => void,
    title: string,
    completionData: any,
    attributionText: string,
  ) => {
    return (
      <Modal
        animationType="slide"
        transparent
        visible={visible}
        onRequestClose={onClose}
      >
        <View style={themedStyles.modalContainer}>
          <SafeAreaView style={themedStyles.modalView}>
            <View style={themedStyles.modalHeader}>
              <Text style={themedStyles.modalTitle}>{title}</Text>
              <TouchableOpacity onPress={onClose}>
                <Ionicons name="close" size={24} color={colours.text} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={themedStyles.modalContent}>
              {completionData && (
                <>
                  <View style={themedStyles.resultsContainer}>
                    {completionData.coverFoundCount !== undefined && (
                      <Text style={themedStyles.resultItem}>
                        ✓ {completionData.coverFoundCount} covers found
                        successfully
                      </Text>
                    )}
                    {completionData.metadataFoundCount !== undefined && (
                      <Text style={themedStyles.resultItem}>
                        ✓ {completionData.metadataFoundCount} books enhanced
                        successfully
                      </Text>
                    )}
                    {completionData.isbnFoundCount !== undefined && (
                      <Text style={themedStyles.resultItem}>
                        📚 {completionData.isbnFoundCount} ISBNs discovered
                      </Text>
                    )}
                    {completionData.skippedCount > 0 && (
                      <Text style={themedStyles.resultItem}>
                        ⏭ {completionData.skippedCount} books skipped
                      </Text>
                    )}
                    {(completionData.coverFailedCount > 0 ||
                      completionData.metadataFailedCount > 0 ||
                      completionData.isbnFailedCount > 0) && (
                      <Text style={themedStyles.resultItem}>
                        ✗{" "}
                        {completionData.coverFailedCount ||
                          completionData.metadataFailedCount ||
                          completionData.isbnFailedCount}{" "}
                        failed
                      </Text>
                    )}
                    {completionData.rateLimitedCount > 0 && (
                      <Text style={themedStyles.resultItem}>
                        ⏸️ {completionData.rateLimitedCount} rate limited
                      </Text>
                    )}
                  </View>

                  <View style={themedStyles.modalAttributionContainer}>
                    <Text style={themedStyles.openLibraryAttributionText}>
                      {attributionText}
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={themedStyles.okButton}
                    onPress={onClose}
                  >
                    <Text style={themedStyles.okButtonText}>OK</Text>
                  </TouchableOpacity>
                </>
              )}
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>
    );
  };

  return (
    <>
      {/* Progress Indicators */}
      {renderProgressCard(isbnProgress, 160, "ISBN data from Hume Libraries")}
      {renderProgressCard(coverProgress, 20, "Cover images from Syndetics")}
      {renderProgressCard(metadataProgress, 90, "Metadata from Google Books")}

      {/* Completion Modals */}
      {renderCompletionModal(
        isbnCompletionModalVisible,
        closeIsbnCompletionModal,
        "ISBN Lookup Complete",
        isbnCompletionData,
        "ISBN data provided by Hume Libraries",
      )}
      {renderCompletionModal(
        coverCompletionModalVisible,
        closeCoverCompletionModal,
        "Cover Lookup Complete",
        coverCompletionData,
        "Cover images provided by Syndetics",
      )}
      {renderCompletionModal(
        metadataCompletionModalVisible,
        closeMetadataCompletionModal,
        "Metadata Enhancement Complete",
        metadataCompletionData,
        "Metadata provided by Google Books & OpenLibrary",
      )}
    </>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    progressFloatingContainer: {
      position: "absolute",
      right: 20,
      alignItems: "flex-end",
      zIndex: 1500,
    },
    progressCard: {
      backgroundColor: "rgba(0, 0, 0, 0.8)",
      padding: 12,
      borderRadius: 8,
      maxWidth: 250,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.25,
            shadowRadius: 4,
            elevation: 6,
          }
        : null),
    },
    progressText: {
      color: "#fff",
      fontSize: 12,
      fontWeight: "bold",
      marginBottom: 4,
      textAlign: "center",
    },
    statusText: {
      color: "#fff",
      fontSize: 11,
      opacity: 0.9,
      marginBottom: 4,
      textAlign: "center",
    },
    messageText: {
      color: "#fff",
      fontSize: 10,
      opacity: 0.8,
      marginBottom: 8,
      textAlign: "center",
    },
    rateLimitText: {
      color: colours.secondary,
      fontWeight: "500",
    },
    attributionContainer: {
      paddingVertical: 2,
      paddingHorizontal: 4,
      borderRadius: 2,
      alignSelf: "center",
      alignItems: "center",
    },
    attributionText: {
      fontSize: 9,
      color: "#fff",
      opacity: 0.7,
      fontStyle: "italic",
      textAlign: "center",
    },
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
      padding: 0,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.25,
            shadowRadius: 4,
            elevation: 5,
          }
        : null),
      maxHeight: "80%",
    },
    modalHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      paddingBottom: 15,
      paddingHorizontal: 20,
      paddingTop: 20,
    },
    modalTitle: {
      fontSize: 20,
      fontWeight: "bold",
      color: colours.text,
    },
    modalContent: {
      paddingBottom: 30,
      paddingHorizontal: 20,
    },
    resultsContainer: {
      width: "100%",
      marginBottom: 25,
      marginTop: 20,
    },
    resultItem: {
      fontSize: 16,
      color: colours.text,
      marginBottom: 12,
      paddingLeft: 0,
    },
    modalAttributionContainer: {
      alignItems: "flex-start",
      justifyContent: "flex-start",
      marginBottom: 25,
      paddingVertical: 8,
    },
    openLibraryAttributionText: {
      fontSize: 12,
      color: colours.text,
      opacity: 0.7,
      fontStyle: "italic",
    },
    okButton: {
      backgroundColor: colours.panelBackground,
      paddingVertical: 12,
      paddingHorizontal: 30,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      alignSelf: "center",
    },
    okButtonText: {
      color: colours.text,
      fontSize: 16,
      fontWeight: "600",
    },
  });

export default HarvestProgressIndicators;
