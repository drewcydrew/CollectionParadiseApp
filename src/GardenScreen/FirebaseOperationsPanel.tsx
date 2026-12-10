import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Platform,
  Modal,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { useSavedCrops } from "../context/SavedCrops";
import { useGarden } from "../context/garden/GardenContext";
import { lightColours } from "../styles/colours";

/**
 * FirebaseOperationsPanel Component
 *
 * A collapsible panel for legacy Firebase sync operations.
 * De-emphasized but still accessible for Firebase-backed gardens.
 * Collapsed by default to encourage use of database operations instead.
 */
const FirebaseOperationsPanel: React.FC = () => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const {
    resetLocalChanges,
    hasPendingChanges,
    activeGarden,
    changeGarden: changeFirebaseGarden,
    refreshAvailableCollections,
    gardens,
    documentId,
  } = useSavedCrops();

  const { initGardens, changeGarden: changeGardenContext } = useGarden();

  const refreshGardenContextAfterLegacyOp = async (
    targetGardenId?: string,
    targetGardenName?: string,
  ) => {
    try {
      await initGardens();

      if (targetGardenId) {
        await changeGardenContext(
          targetGardenId,
          targetGardenName || targetGardenId,
        );
      }
    } catch (error) {
      console.warn(
        "[FirebaseOperationsPanel] Failed to refresh GardenContext after Firebase operation:",
        error,
      );
    }
  };

  const [isExpanded, setIsExpanded] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  // Garden selection state
  const [changeGardenModalVisible, setChangeGardenModalVisible] =
    useState(false);
  const [selectedGardenId, setSelectedGardenId] = useState<string>("");
  const [isLoadingGardens, setIsLoadingGardens] = useState(false);

  const hasUnsavedChanges = hasPendingChanges();

  // Check if current garden is Firebase-backed
  const isFirebaseGarden = activeGarden?.storageType === "firebase";

  // Filter gardens to show only Firebase gardens
  const firebaseGardens = gardens.filter((g) => g.storageType === "firebase");

  const handleChangeGarden = async () => {
    setChangeGardenModalVisible(true);
    setSelectedGardenId(documentId || "");

    // Refresh available Firebase gardens
    setIsLoadingGardens(true);
    try {
      await refreshAvailableCollections();
    } catch (error) {
      console.error(
        "[FirebaseOperationsPanel] Error refreshing gardens:",
        error,
      );
      if (Platform.OS === "web") {
        alert("Failed to load Firebase gardens.");
      }
    } finally {
      setIsLoadingGardens(false);
    }
  };

  const handleSelectGarden = async () => {
    if (!selectedGardenId || selectedGardenId === documentId) {
      setChangeGardenModalVisible(false);
      return;
    }

    const selectedGarden = firebaseGardens.find(
      (g) => g.id === selectedGardenId,
    );
    if (!selectedGarden) {
      return;
    }

    try {
      const success = await changeFirebaseGarden(
        selectedGardenId,
        selectedGarden.name || selectedGardenId,
      );
      if (success) {
        await refreshGardenContextAfterLegacyOp(
          selectedGardenId,
          selectedGarden.name || selectedGardenId,
        );
        setChangeGardenModalVisible(false);
        if (Platform.OS === "web") {
          alert(`Switched to Firebase garden: ${selectedGarden.name}`);
        }
      } else {
        if (Platform.OS === "web") {
          alert("Failed to change garden.");
        }
      }
    } catch (error) {
      console.error("[FirebaseOperationsPanel] Error changing garden:", error);
      if (Platform.OS === "web") {
        alert("An error occurred while changing garden.");
      }
    }
  };

  const handleFullSync = async () => {
    if (!isFirebaseGarden) {
      if (Platform.OS === "web") {
        alert(
          "This garden is not Firebase-backed. Use the Database Sync controls instead.",
        );
      } else {
        Alert.alert(
          "Not Firebase Garden",
          "This garden is not Firebase-backed. Use the Database Sync controls instead.",
        );
      }
      return;
    }

    const confirmMessage =
      "Recover from previous Firebase version?\n\nThis is destructive: local data for this garden will be replaced with data from Firebase. Any unsaved local changes will be lost.";

    const performRecovery = async () => {
      setIsSyncing(true);
      try {
        await resetLocalChanges();
        await refreshGardenContextAfterLegacyOp(documentId, activeGarden?.name);
        if (Platform.OS === "web") {
          alert("Recovery complete. Local data reloaded from Firebase.");
        } else {
          Alert.alert(
            "Success",
            "Recovery complete. Local data reloaded from Firebase.",
          );
        }
      } catch (error) {
        console.error(
          "[FirebaseOperationsPanel] Error recovering data:",
          error,
        );
        if (Platform.OS === "web") {
          alert("An error occurred while recovering from Firebase.");
        } else {
          Alert.alert("Error", "An error occurred while recovering data.");
        }
      } finally {
        setIsSyncing(false);
      }
    };

    if (Platform.OS === "web") {
      if (window.confirm(confirmMessage)) {
        performRecovery();
      }
    } else {
      Alert.alert(
        "Recover from Firebase",
        confirmMessage,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Recover",
            style: "destructive",
            onPress: performRecovery,
          },
        ],
        { cancelable: true },
      );
    }
  };

  return (
    <View style={themedStyles.container}>
      {/* Collapsible Header */}
      <TouchableOpacity
        style={themedStyles.header}
        onPress={() => setIsExpanded(!isExpanded)}
        activeOpacity={0.7}
      >
        <View style={themedStyles.headerLeft}>
          <Ionicons
            name="cloud-outline"
            size={20}
            color={colours.text}
            style={themedStyles.headerIcon}
          />
          <Text style={themedStyles.headerTitle}>
            Previous Version Retrieval
          </Text>
          <View style={themedStyles.warningBadge}>
            <Ionicons
              name="information-circle"
              size={14}
              color={colours.text}
            />
          </View>
        </View>
        <Ionicons
          name={isExpanded ? "chevron-up" : "chevron-down"}
          size={20}
          color={colours.text}
        />
      </TouchableOpacity>

      {/* Expanded Content */}
      {isExpanded && (
        <View style={themedStyles.content}>
          <Text style={themedStyles.description}>
            If you synced a garden before app version 2.14, use this to recover
            your previous Firebase data.
          </Text>

          {!isFirebaseGarden && (
            <View style={themedStyles.noticeBox}>
              <Ionicons
                name="alert-circle-outline"
                size={18}
                color={colours.warning}
                style={themedStyles.noticeIcon}
              />
              <Text style={themedStyles.noticeText}>
                Current garden is not Firebase-backed. These controls are
                disabled.
              </Text>
            </View>
          )}

          {/* Sync Status */}
          {hasUnsavedChanges && isFirebaseGarden && (
            <View style={themedStyles.statusContainer}>
              <Ionicons
                name="warning-outline"
                size={16}
                color={colours.warning}
              />
              <Text style={themedStyles.statusText}>
                Recovery is destructive and will overwrite local data for this
                garden.
              </Text>
            </View>
          )}

          {/* Garden Selection */}
          <View style={themedStyles.gardenSectionContainer}>
            <Text style={themedStyles.gardenSectionLabel}>
              Current Firebase Garden
            </Text>
            <View style={themedStyles.gardenInfoRow}>
              <View style={themedStyles.gardenInfo}>
                <Ionicons
                  name="leaf"
                  size={18}
                  color={colours.text}
                  style={{ marginRight: 8 }}
                />
                <Text style={themedStyles.gardenName}>
                  {isFirebaseGarden
                    ? activeGarden?.name || "Unknown"
                    : "Not a Firebase garden"}
                </Text>
                {activeGarden?.isProtected && (
                  <Ionicons
                    name="lock-closed"
                    size={14}
                    color={colours.text}
                    style={{ marginLeft: 6, opacity: 0.6 }}
                  />
                )}
              </View>
              <View style={themedStyles.gardenButtonsRow}>
                <TouchableOpacity
                  style={themedStyles.gardenActionButton}
                  onPress={handleChangeGarden}
                >
                  <Ionicons
                    name="swap-horizontal"
                    size={18}
                    color={colours.text}
                  />
                  <Text style={themedStyles.gardenActionButtonText}>
                    Switch
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {/* Action Buttons */}
          <View style={themedStyles.buttonsContainer}>
            {/* Recovery Button */}
            <TouchableOpacity
              style={[
                themedStyles.actionButton,
                !isFirebaseGarden && themedStyles.actionButtonDisabled,
                isSyncing && themedStyles.actionButtonDisabled,
              ]}
              onPress={handleFullSync}
              disabled={!isFirebaseGarden || isSyncing}
            >
              {isSyncing ? (
                <ActivityIndicator size="small" color={colours.text} />
              ) : (
                <Ionicons name="sync-outline" size={20} color={colours.text} />
              )}
              <Text style={themedStyles.actionButtonText}>
                {isSyncing ? "Recovering..." : "Recover from Firebase"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Change Garden Modal */}
      <Modal
        visible={changeGardenModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setChangeGardenModalVisible(false)}
      >
        <View style={themedStyles.modalOverlay}>
          <View style={themedStyles.gardenSelectionModal}>
            <View style={themedStyles.modalHeader}>
              <Text style={themedStyles.modalTitle}>
                Switch Firebase Garden
              </Text>
              <Text style={themedStyles.modalDescription}>
                Select a Firebase garden to switch to
              </Text>
            </View>

            {isLoadingGardens ? (
              <View style={themedStyles.loadingContainer}>
                <ActivityIndicator size="large" color={colours.text} />
                <Text style={themedStyles.loadingText}>
                  Loading Firebase gardens...
                </Text>
              </View>
            ) : (
              <ScrollView style={themedStyles.gardenList}>
                {firebaseGardens.length === 0 ? (
                  <View style={themedStyles.emptyState}>
                    <Ionicons
                      name="cloud-offline-outline"
                      size={48}
                      color={colours.text}
                      style={{ opacity: 0.3, marginBottom: 12 }}
                    />
                    <Text style={themedStyles.emptyStateText}>
                      No Firebase gardens found
                    </Text>
                  </View>
                ) : (
                  firebaseGardens.map((garden) => (
                    <TouchableOpacity
                      key={garden.id}
                      style={[
                        themedStyles.gardenItem,
                        selectedGardenId === garden.id &&
                          themedStyles.gardenItemSelected,
                      ]}
                      onPress={() => setSelectedGardenId(garden.id)}
                    >
                      <View style={themedStyles.gardenItemLeft}>
                        <Ionicons
                          name={
                            selectedGardenId === garden.id
                              ? "radio-button-on"
                              : "radio-button-off"
                          }
                          size={20}
                          color={
                            selectedGardenId === garden.id
                              ? colours.text
                              : colours.idleText
                          }
                        />
                        <Text
                          style={[
                            themedStyles.gardenItemText,
                            selectedGardenId === garden.id &&
                              themedStyles.gardenItemTextSelected,
                          ]}
                        >
                          {garden.name}
                        </Text>
                        {garden.isProtected && (
                          <Ionicons
                            name="lock-closed"
                            size={14}
                            color={colours.text}
                            style={{ marginLeft: 6, opacity: 0.5 }}
                          />
                        )}
                      </View>
                      {garden.id === documentId && (
                        <View style={themedStyles.currentBadge}>
                          <Text style={themedStyles.currentBadgeText}>
                            Current
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  ))
                )}
              </ScrollView>
            )}

            <View style={themedStyles.modalButtonsContainer}>
              <TouchableOpacity
                style={themedStyles.modalCancelButton}
                onPress={() => setChangeGardenModalVisible(false)}
              >
                <Text style={themedStyles.modalCancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  themedStyles.modalActionButton,
                  (!selectedGardenId || selectedGardenId === documentId) &&
                    themedStyles.modalActionButtonDisabled,
                ]}
                onPress={handleSelectGarden}
                disabled={!selectedGardenId || selectedGardenId === documentId}
              >
                <Text style={themedStyles.modalActionButtonText}>Switch</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      marginTop: 16,
      marginBottom: 16,
      backgroundColor: colours.background,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colours.border,
      overflow: "hidden",
      opacity: 0.85, // Slightly muted to de-emphasize
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      padding: 12,
      backgroundColor: colours.panelBackground,
      ...(Platform.OS === "web" && {
        // @ts-ignore
        cursor: "pointer",
      }),
    },
    headerLeft: {
      flexDirection: "row",
      alignItems: "center",
      flex: 1,
    },
    headerIcon: {
      marginRight: 8,
      opacity: 0.7,
    },
    headerTitle: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.text,
      opacity: 0.8,
    },
    warningBadge: {
      marginLeft: 8,
      opacity: 0.6,
    },
    content: {
      padding: 16,
      paddingTop: 12,
      backgroundColor: colours.panelBackground,
      borderTopWidth: 1,
      borderTopColor: colours.border,
    },
    description: {
      fontSize: 12,
      color: colours.text,
      opacity: 0.6,
      marginBottom: 12,
      lineHeight: 16,
    },
    noticeBox: {
      flexDirection: "row",
      alignItems: "flex-start",
      backgroundColor: colours.warningBackground || colours.background,
      padding: 10,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colours.warning || colours.border,
      marginBottom: 12,
    },
    noticeIcon: {
      marginRight: 8,
      marginTop: 1,
    },
    noticeText: {
      flex: 1,
      fontSize: 12,
      color: colours.text,
      lineHeight: 16,
    },
    statusContainer: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colours.warningBackground || colours.background,
      padding: 8,
      borderRadius: 6,
      marginBottom: 12,
      gap: 6,
    },
    statusText: {
      fontSize: 12,
      color: colours.text,
      flex: 1,
    },
    buttonsContainer: {
      flexDirection: "row",
      gap: 8,
    },
    actionButton: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 6,
      paddingVertical: 10,
      paddingHorizontal: 12,
      gap: 6,
      ...(Platform.OS === "web" && {
        // @ts-ignore
        cursor: "pointer",
      }),
    },
    actionButtonDisabled: {
      opacity: 0.4,
    },
    actionButtonText: {
      fontSize: 13,
      fontWeight: "600",
      color: colours.text,
    },
    // Garden section styles
    gardenSectionContainer: {
      marginBottom: 12,
      paddingBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    gardenSectionLabel: {
      fontSize: 11,
      fontWeight: "700",
      color: colours.text,
      opacity: 0.6,
      marginBottom: 8,
      textTransform: "uppercase",
      letterSpacing: 0.5,
    },
    gardenInfoRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    gardenInfo: {
      flexDirection: "row",
      alignItems: "center",
      flex: 1,
    },
    gardenName: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.text,
      flex: 1,
    },
    gardenButtonsRow: {
      flexDirection: "row",
      gap: 6,
    },
    gardenActionButton: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 4,
      paddingVertical: 6,
      paddingHorizontal: 10,
      gap: 4,
    },
    gardenActionButtonText: {
      fontSize: 12,
      fontWeight: "600",
      color: colours.text,
    },
    // Modal styles
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
    },
    gardenSelectionModal: {
      backgroundColor: colours.panelBackground,
      borderRadius: 12,
      padding: 24,
      width: "90%",
      maxWidth: 500,
      maxHeight: "80%",
      borderWidth: 1,
      borderColor: colours.border,
      ...(Platform.OS !== "web"
        ? {
            ...(Platform.OS === "android" && {
              elevation: 5,
            }),
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 8,
          }
        : null),
    },
    modalHeader: {
      marginBottom: 16,
      alignItems: "center",
    },
    modalTitle: {
      fontSize: 20,
      fontWeight: "bold",
      color: colours.text,
      marginBottom: 8,
      textAlign: "center",
    },
    modalDescription: {
      fontSize: 14,
      color: colours.text,
      opacity: 0.7,
      textAlign: "center",
      lineHeight: 20,
    },
    loadingContainer: {
      alignItems: "center",
      justifyContent: "center",
      padding: 40,
    },
    loadingText: {
      marginTop: 12,
      fontSize: 14,
      color: colours.text,
      opacity: 0.6,
    },
    gardenList: {
      maxHeight: 300,
      marginBottom: 16,
    },
    emptyState: {
      alignItems: "center",
      justifyContent: "center",
      padding: 40,
    },
    emptyStateText: {
      fontSize: 14,
      color: colours.text,
      opacity: 0.6,
      textAlign: "center",
    },
    gardenItem: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      padding: 12,
      borderRadius: 6,
      marginBottom: 6,
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
    },
    gardenItemSelected: {
      borderColor: colours.text,
      backgroundColor: colours.panelBackground,
    },
    gardenItemLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      flex: 1,
    },
    gardenItemText: {
      fontSize: 14,
      color: colours.text,
      flex: 1,
    },
    gardenItemTextSelected: {
      fontWeight: "600",
    },
    currentBadge: {
      backgroundColor: colours.text,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 4,
    },
    currentBadgeText: {
      fontSize: 11,
      fontWeight: "600",
      color: colours.background,
    },
    modalButtonsContainer: {
      flexDirection: "row",
      gap: 12,
      marginTop: 8,
    },
    modalCancelButton: {
      flex: 1,
      padding: 12,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colours.border,
      alignItems: "center",
    },
    modalCancelButtonText: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.text,
    },
    modalActionButton: {
      flex: 1,
      padding: 12,
      borderRadius: 6,
      backgroundColor: colours.text,
      alignItems: "center",
    },
    modalActionButtonDisabled: {
      opacity: 0.4,
    },
    modalActionButtonText: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.background,
    },
  });

export default FirebaseOperationsPanel;
