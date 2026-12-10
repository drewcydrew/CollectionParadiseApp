import React from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import { Garden } from "../types/types";

interface GardenDetailsModalProps {
  visible: boolean;
  garden: Garden | null;
  onClose: () => void;
}

const GardenDetailsModal: React.FC<GardenDetailsModalProps> = ({
  visible,
  garden,
  onClose,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  if (!garden) return null;

  const formatDate = (iso: string | undefined): string | null => {
    if (!iso) return null;
    try {
      return new Date(iso).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch {
      return null;
    }
  };

  const createdFormatted = formatDate(garden.createdDate);
  const modifiedFormatted = formatDate(
    garden.lastEditedDate ?? garden.lastModified,
  );
  const creatorLabel = garden.createdByName ?? garden.createdBy ?? null;

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={themedStyles.modalOverlay}>
        {/* Backdrop — closes modal when pressing outside */}
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
        />
        <View style={themedStyles.modalContent}>
          <Text style={themedStyles.modalTitle}>{garden.name}</Text>

          <View style={themedStyles.detailsList}>
            {/* Creator */}
            {creatorLabel !== null && (
              <View style={themedStyles.detailRow}>
                <Ionicons
                  name="person-outline"
                  size={16}
                  color={colours.idleText}
                  style={themedStyles.detailIcon}
                />
                <View style={themedStyles.detailTextBlock}>
                  <Text style={themedStyles.detailLabel}>Created by</Text>
                  <Text style={themedStyles.detailValue}>{creatorLabel}</Text>
                </View>
              </View>
            )}

            {/* Crop count */}
            {garden.cropCount !== undefined && (
              <View style={themedStyles.detailRow}>
                <Ionicons
                  name="library-outline"
                  size={16}
                  color={colours.idleText}
                  style={themedStyles.detailIcon}
                />
                <View style={themedStyles.detailTextBlock}>
                  <Text style={themedStyles.detailLabel}>Crops</Text>
                  <Text style={themedStyles.detailValue}>
                    {garden.cropCount === 1
                      ? "1 crop"
                      : `${garden.cropCount} crops`}
                  </Text>
                </View>
              </View>
            )}

            {/* Visibility */}
            {garden.visibility !== undefined && (
              <View style={themedStyles.detailRow}>
                <Ionicons
                  name={
                    garden.visibility === "private"
                      ? "lock-closed-outline"
                      : "eye-outline"
                  }
                  size={16}
                  color={colours.idleText}
                  style={themedStyles.detailIcon}
                />
                <View style={themedStyles.detailTextBlock}>
                  <Text style={themedStyles.detailLabel}>Visibility</Text>
                  <Text style={themedStyles.detailValue}>
                    {garden.visibility === "private" ? "Private" : "Shared"}
                  </Text>
                </View>
              </View>
            )}

            {/* Password protection */}
            {garden.isProtected && (
              <View style={themedStyles.detailRow}>
                <Ionicons
                  name="lock-closed-outline"
                  size={16}
                  color={colours.idleText}
                  style={themedStyles.detailIcon}
                />
                <View style={themedStyles.detailTextBlock}>
                  <Text style={themedStyles.detailLabel}>Protection</Text>
                  <Text style={themedStyles.detailValue}>
                    Password protected
                  </Text>
                </View>
              </View>
            )}

            {/* Created date */}
            {createdFormatted !== null && (
              <View style={themedStyles.detailRow}>
                <Ionicons
                  name="calendar-outline"
                  size={16}
                  color={colours.idleText}
                  style={themedStyles.detailIcon}
                />
                <View style={themedStyles.detailTextBlock}>
                  <Text style={themedStyles.detailLabel}>Created</Text>
                  <Text style={themedStyles.detailValue}>
                    {createdFormatted}
                  </Text>
                </View>
              </View>
            )}

            {/* Last modified */}
            {modifiedFormatted !== null && (
              <View style={themedStyles.detailRow}>
                <Ionicons
                  name="time-outline"
                  size={16}
                  color={colours.idleText}
                  style={themedStyles.detailIcon}
                />
                <View style={themedStyles.detailTextBlock}>
                  <Text style={themedStyles.detailLabel}>Last modified</Text>
                  <Text style={themedStyles.detailValue}>
                    {modifiedFormatted}
                  </Text>
                </View>
              </View>
            )}
          </View>

          {/* Close Button */}
          <TouchableOpacity style={themedStyles.closeButton} onPress={onClose}>
            <Text style={themedStyles.closeButtonText}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
    },
    modalContent: {
      width: "90%",
      maxWidth: 500,
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 1,
      borderRadius: 12,
      padding: 20,
      ...(Platform.OS !== "web"
        ? {
            elevation: 5,
          }
        : null),
    },
    modalTitle: {
      fontSize: 20,
      fontWeight: "bold",
      color: colours.text,
      marginBottom: 20,
      textAlign: "center",
    },
    detailsList: {
      gap: 0,
    },
    detailRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    detailIcon: {
      marginRight: 12,
      marginTop: 2,
    },
    detailTextBlock: {
      flex: 1,
    },
    detailLabel: {
      fontSize: 11,
      textTransform: "uppercase",
      letterSpacing: 0.6,
      color: colours.idleText,
      marginBottom: 2,
    },
    detailValue: {
      fontSize: 14,
      color: colours.text,
      fontWeight: "500",
    },
    closeButton: {
      paddingVertical: 12,
      alignItems: "center",
      marginTop: 16,
      borderTopWidth: 1,
      borderTopColor: colours.border,
    },
    closeButtonText: {
      fontSize: 16,
      color: colours.text,
      fontWeight: "600",
    },
  });

export default GardenDetailsModal;
