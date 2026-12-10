import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  Platform,
  KeyboardAvoidingView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import colours from "../styles/colours";

interface InfoDisplayProps {
  title?: string;
  content: string | React.ReactNode;
}

const InfoDisplay: React.FC<InfoDisplayProps> = ({
  title = "Information",
  content,
}) => {
  const [modalVisible, setModalVisible] = useState(true);
  const [isDismissed, setIsDismissed] = useState(false);

  const openModal = () => setModalVisible(true);
  const closeModal = () => setModalVisible(false);

  const handleDismiss = () => {
    setIsDismissed(true);
    closeModal();
  };

  // Don't render the button if it's been dismissed
  if (isDismissed) {
    return null;
  }

  return (
    <>
      {/* Floating Info Button */}
      <TouchableOpacity style={styles.floatingButton} onPress={openModal}>
        <Ionicons name="information-circle" size={28} color={colours.text} />
      </TouchableOpacity>

      {/* Info Modal */}
      <Modal
        visible={modalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={closeModal}
      >
        <View
          //behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.modalOverlay}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{title}</Text>
              <TouchableOpacity onPress={closeModal} style={styles.closeButton}>
                <Ionicons name="close" size={24} color={colours.text} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              {typeof content === "string" ? (
                <Text style={styles.modalText}>{content}</Text>
              ) : (
                content
              )}
            </ScrollView>

            {/* Dismiss button in footer */}
            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.dismissButton}
                onPress={handleDismiss}
              >
                <Text style={styles.dismissText}>Don't Show Again</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  floatingButton: {
    position: "absolute",
    top: 20,
    right: 20,
    width: 40, // Slightly smaller
    height: 40, // Slightly smaller
    borderRadius: 20,
    borderColor: colours.border,
    borderWidth: 1,
    backgroundColor: colours.panelBackground,
    justifyContent: "center",
    alignItems: "center",
    elevation: 5,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    zIndex: 999,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    padding: 20,
  },
  modalContent: {
    backgroundColor: colours.panelBackground,
    borderColor: colours.border,
    borderWidth: 1,
    borderRadius: 10,
    width: "90%",
    maxWidth: 500,
    maxHeight: "80%",
    padding: 0,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: colours.text,
  },
  closeButton: {
    padding: 5,
  },
  modalBody: {
    padding: 16,
  },
  modalText: {
    fontSize: 16,
    lineHeight: 24,
    color: colours.text,
  },
  modalFooter: {
    padding: 16,
    alignItems: "center",
  },
  dismissButton: {
    padding: 10,
    color: colours.text,
  },
  dismissText: {
    color: colours.text,
    fontWeight: "500",
    fontSize: 14,
  },
});

export default InfoDisplay;
