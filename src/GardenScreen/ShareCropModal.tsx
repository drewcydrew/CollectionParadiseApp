import React, { useState } from "react";
import {
  View,
  Text,
  Modal,
  ScrollView,
  Pressable,
  TouchableOpacity,
  StyleSheet,
  Platform,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SearchParams } from "../context/SavedCrops";
import { Book } from "../types/types";
import { lightColours } from "../styles/colours";
import { useTheme } from "../context/ThemeContext";
import { CombinedGarden } from "../utils/combineGardens";

// Type definition for the crop item
type SavedCropItem = {
  id: string;
  name: string;
  books: Book[];
  dateCreated: string;
  searchParams?: SearchParams;
  image?: string;
};

interface ShareCropModalProps {
  visible: boolean;
  selectedList: SavedCropItem | null;
  shareMode: "copy" | "move";
  setShareMode: (mode: "copy" | "move") => void;
  selectedTargetGarden: string;
  setSelectedTargetGarden: (garden: string) => void;
  gardens: CombinedGarden[];
  isLoadingGardens: boolean;
  currentGardenId: string; // ID of the active garden (for correct filter logic)
  onShareList: () => void;
  onClose: () => void;
}

const ShareCropModal: React.FC<ShareCropModalProps> = ({
  visible,
  selectedList,
  shareMode,
  setShareMode,
  selectedTargetGarden,
  setSelectedTargetGarden,
  gardens,
  isLoadingGardens,
  currentGardenId,
  onShareList,
  onClose,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const [hoveredStatusGardenId, setHoveredStatusGardenId] = useState<
    string | null
  >(null);

  // Determine if we're in batch mode (when selectedList is null)
  const isBatchMode = selectedList === null;

  // Filter gardens: when moving, exclude current garden
  const filteredGardens = gardens.filter(
    (g) => shareMode === "copy" || g.id !== currentGardenId,
  );

  const getStatusMeta = (
    source: CombinedGarden["source"],
  ): {
    icon: keyof typeof Ionicons.glyphMap;
    description: string;
  } => {
    if (source === "local") {
      return {
        icon: "cloud-offline-outline",
        description:
          "Local garden. Sync to share with other users in your tenancy.",
      };
    }
    if (source === "database") {
      return {
        icon: "cloud-outline",
        description:
          "Online garden. This garden has not been opened on this device.",
      };
    }
    return {
      icon: "cloud",
      description: "Synced garden. Previously opened on this device.",
    };
  };

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={themedStyles.modalOverlay}>
        <View style={themedStyles.modalContainer}>
          <View style={themedStyles.modalHeader}>
            <Ionicons name="leaf-outline" size={32} color={colours.primary} />
          </View>
          <Text style={themedStyles.modalTitle}>
            {isBatchMode ? "Move / Copy Crops" : "Move / Copy Crop"}
          </Text>
          <Text style={themedStyles.modalDescription}>
            {isBatchMode
              ? `${
                  shareMode === "copy" ? "Copy" : "Move"
                } selected crops to${shareMode === "copy" ? " a" : " another"} garden`
              : `${shareMode === "copy" ? "Copy" : "Move"} "${
                  selectedList?.name
                }" to${shareMode === "copy" ? " a" : " another"} garden`}
          </Text>

          {/* Share Mode Toggle */}
          <View style={themedStyles.shareModeToggle}>
            <TouchableOpacity
              style={[
                themedStyles.shareModeButton,
                shareMode === "copy" && themedStyles.shareModeButtonActive,
              ]}
              onPress={() => setShareMode("copy")}
            >
              <Text
                style={
                  shareMode === "copy"
                    ? themedStyles.shareModeTextActive
                    : themedStyles.shareModeText
                }
              >
                Copy
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                themedStyles.shareModeButton,
                shareMode === "move" && themedStyles.shareModeButtonActive,
              ]}
              onPress={() => setShareMode("move")}
            >
              <Text
                style={
                  shareMode === "move"
                    ? themedStyles.shareModeTextActive
                    : themedStyles.shareModeText
                }
              >
                Move
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={themedStyles.modalLabel}>Select Target Garden:</Text>

          {isLoadingGardens ? (
            <View style={themedStyles.loadingContainer}>
              <ActivityIndicator size="large" color={colours.primary} />
              <Text style={themedStyles.loadingText}>Loading gardens...</Text>
            </View>
          ) : filteredGardens.length === 0 ? (
            <View style={themedStyles.emptyContainer}>
              <Text style={themedStyles.emptyText}>
                No other gardens found.
              </Text>
            </View>
          ) : (
            <ScrollView style={themedStyles.gardenList}>
              {filteredGardens.map((garden) =>
                (() => {
                  const statusMeta = getStatusMeta(garden.source);
                  return (
                    <TouchableOpacity
                      key={garden.id}
                      style={[
                        themedStyles.gardenItem,
                        selectedTargetGarden === garden.id &&
                          themedStyles.gardenItemSelected,
                      ]}
                      onPress={() => setSelectedTargetGarden(garden.id)}
                    >
                      <View style={themedStyles.gardenItemContent}>
                        <View style={themedStyles.gardenItemIcon}>
                          <Ionicons
                            name={
                              selectedTargetGarden === garden.id
                                ? "radio-button-on"
                                : "radio-button-off"
                            }
                            size={24}
                            color={
                              selectedTargetGarden === garden.id
                                ? colours.primary
                                : colours.text
                            }
                          />
                        </View>
                        <View style={themedStyles.gardenItemText}>
                          <View style={themedStyles.gardenNameContainer}>
                            <Text style={themedStyles.gardenName}>
                              {garden.name || garden.id}
                            </Text>
                          </View>
                          <View style={themedStyles.collectionMetaRow}>
                            <Pressable
                              accessibilityRole="image"
                              accessibilityLabel={statusMeta.description}
                              onHoverIn={
                                Platform.OS === "web"
                                  ? () => setHoveredStatusGardenId(garden.id)
                                  : undefined
                              }
                              onHoverOut={
                                Platform.OS === "web"
                                  ? () =>
                                      setHoveredStatusGardenId((prev) =>
                                        prev === garden.id ? null : prev,
                                      )
                                  : undefined
                              }
                              style={[
                                themedStyles.metaBadge,
                                Platform.OS === "web" &&
                                  hoveredStatusGardenId === garden.id &&
                                  themedStyles.metaBadgeHovered,
                              ]}
                            >
                              <Ionicons
                                name={statusMeta.icon}
                                size={12}
                                color={colours.idleText}
                              />
                              {Platform.OS === "web" &&
                                hoveredStatusGardenId === garden.id && (
                                  <View style={themedStyles.statusTooltip}>
                                    <Text
                                      style={themedStyles.statusTooltipText}
                                    >
                                      {statusMeta.description}
                                    </Text>
                                  </View>
                                )}
                            </Pressable>
                          </View>
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })(),
              )}
            </ScrollView>
          )}

          <View style={themedStyles.modalButtons}>
            <TouchableOpacity
              style={[themedStyles.modalButton, themedStyles.cancelButton]}
              onPress={onClose}
            >
              <Text style={themedStyles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                themedStyles.modalButton,
                themedStyles.confirmButton,
                !selectedTargetGarden && themedStyles.confirmButtonDisabled,
              ]}
              onPress={onShareList}
              disabled={!selectedTargetGarden}
            >
              <Text style={themedStyles.confirmButtonText}>
                {shareMode === "copy" ? "Copy" : "Move"}{" "}
                {isBatchMode ? "Crops" : "Crop"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

// Update styles to accept colours as a parameter
const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
    },
    modalContainer: {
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
      marginBottom: 20,
      lineHeight: 20,
    },
    modalLabel: {
      fontSize: 14,
      fontWeight: "500",
      marginTop: 8,
      marginBottom: 8,
      color: colours.text,
    },
    shareModeToggle: {
      flexDirection: "row",
      marginBottom: 16,
      borderRadius: 4,
      borderWidth: 1,
      borderColor: colours.border,
      overflow: "hidden",
    },
    shareModeButton: {
      flex: 1,
      paddingVertical: 8,
      alignItems: "center",
      backgroundColor: colours.panelBackground,
    },
    shareModeButtonActive: {
      backgroundColor: colours.panelBackground,
    },
    shareModeText: {
      color: colours.idleText,
      fontWeight: "500",
    },
    shareModeTextActive: {
      color: colours.text,
      fontWeight: "500",
    },
    loadingContainer: {
      paddingVertical: 40,
      alignItems: "center",
    },
    loadingText: {
      marginTop: 12,
      fontSize: 14,
      color: colours.text,
      opacity: 0.7,
    },
    emptyContainer: {
      paddingVertical: 40,
      alignItems: "center",
    },
    emptyText: {
      fontSize: 14,
      color: colours.text,
      opacity: 0.7,
    },
    gardenList: {
      maxHeight: 300,
      width: "100%",
      marginBottom: 20,
    },
    gardenItem: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      marginBottom: 8,
      backgroundColor: colours.panelBackground,
      overflow: "visible",
      ...(Platform.OS === "web" && {
        // @ts-ignore
        cursor: "pointer",
      }),
    },
    gardenItemSelected: {
      borderColor: colours.primary,
      borderWidth: 2,
    },
    gardenItemContent: {
      flexDirection: "row",
      alignItems: "center",
      padding: 12,
      overflow: "visible",
    },
    gardenItemIcon: {
      marginRight: 12,
    },
    gardenItemText: {
      flex: 1,
      overflow: "visible",
    },
    gardenNameContainer: {
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "space-between",
      flex: 1,
      minWidth: 0,
    },
    gardenName: {
      fontSize: 16,
      fontWeight: "500",
      color: colours.text,
      marginBottom: 4,
      alignSelf: "flex-start",
    },
    collectionMetaRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      flexWrap: "wrap",
      overflow: "visible",
    },
    metaBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      position: "relative",
      overflow: "visible",
      zIndex: 1,
    },
    metaBadgeHovered: {
      zIndex: 999,
    },
    statusTooltip: {
      position: "absolute",
      top: -48,
      left: 0,
      width: 260,
      minWidth: 220,
      paddingHorizontal: 8,
      paddingVertical: 6,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
      zIndex: 1000,
      overflow: "visible",
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.12,
            shadowRadius: 4,
            elevation: 4,
          }
        : null),
    },
    statusTooltipText: {
      color: colours.text,
      fontSize: 11,
      lineHeight: 14,
    },
    modalButtons: {
      flexDirection: "row",
      gap: 12,
      width: "100%",
      justifyContent: "space-between",
    },
    modalButton: {
      flex: 1,
      paddingVertical: 12,
      paddingHorizontal: 20,
      borderRadius: 8,
      alignItems: "center",
    },
    cancelButton: {
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
    },
    cancelButtonText: {
      color: colours.text,
      fontSize: 16,
      fontWeight: "600",
    },
    confirmButton: {
      backgroundColor: colours.primary,
    },
    confirmButtonDisabled: {
      opacity: 0.5,
    },
    confirmButtonText: {
      color: colours.background,
      fontSize: 16,
      fontWeight: "600",
    },
  });

export default ShareCropModal;
