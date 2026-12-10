import React, { useState } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";

interface CropShareModalProps {
  visible: boolean;
  cropName: string;
  shareUrl: string;
  onClose: () => void;
}

const CropShareModal: React.FC<CropShareModalProps> = ({
  visible,
  cropName,
  shareUrl,
  onClose,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await Clipboard.setStringAsync(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable — silently ignore
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={themedStyles.overlay}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
        />
        <View style={themedStyles.modal}>
          {/* Header */}
          <View style={themedStyles.header}>
            <Ionicons name="link-outline" size={24} color={colours.primary} />
            <Text style={themedStyles.title}>Share Crop</Text>
            <TouchableOpacity
              onPress={onClose}
              style={themedStyles.closeButton}
            >
              <Ionicons name="close" size={24} color={colours.text} />
            </TouchableOpacity>
          </View>

          <Text style={themedStyles.description}>
            Share <Text style={themedStyles.cropNameInline}>{cropName}</Text> by
            copying the link below.
          </Text>

          {/* URL box */}
          <View style={themedStyles.urlBox}>
            <Text style={themedStyles.urlText} selectable>
              {shareUrl}
            </Text>
          </View>

          {/* Actions */}
          <View style={themedStyles.buttons}>
            <TouchableOpacity
              style={themedStyles.cancelButton}
              onPress={onClose}
            >
              <Text style={themedStyles.cancelButtonText}>Done</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                themedStyles.copyButton,
                copied && themedStyles.copyButtonCopied,
              ]}
              onPress={handleCopy}
            >
              <Ionicons
                name={copied ? "checkmark-outline" : "copy-outline"}
                size={16}
                color={colours.background}
                style={themedStyles.buttonIcon}
              />
              <Text style={themedStyles.copyButtonText}>
                {copied ? "Copied!" : "Copy Link"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "center",
      alignItems: "center",
      padding: 24,
    },
    modal: {
      backgroundColor: colours.background,
      borderRadius: 16,
      padding: 24,
      width: "100%",
      maxWidth: 420,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.25,
            shadowRadius: 8,
            elevation: 8,
          }
        : null),
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 16,
      gap: 12,
    },
    title: {
      fontSize: 18,
      fontWeight: "600",
      color: colours.text,
      flex: 1,
    },
    closeButton: {
      padding: 4,
    },
    description: {
      fontSize: 14,
      color: colours.text,
      lineHeight: 20,
      marginBottom: 16,
    },
    cropNameInline: {
      fontWeight: "700",
    },
    urlBox: {
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      padding: 12,
      marginBottom: 24,
    },
    urlText: {
      fontSize: Platform.OS === "web" ? 13 : 12,
      color: colours.text,
      lineHeight: 18,
    },
    buttons: {
      flexDirection: "row",
      gap: 12,
    },
    cancelButton: {
      flex: 1,
      paddingVertical: 12,
      paddingHorizontal: 16,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      minHeight: 44,
    },
    cancelButtonText: {
      color: colours.text,
      fontSize: 16,
      fontWeight: "500",
    },
    copyButton: {
      flex: 1,
      paddingVertical: 12,
      paddingHorizontal: 16,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "row",
      backgroundColor: colours.primary,
      minHeight: 44,
    },
    copyButtonCopied: {
      backgroundColor: colours.secondary ?? colours.primary,
    },
    copyButtonText: {
      color: colours.background,
      fontSize: 16,
      fontWeight: "600",
    },
    buttonIcon: {
      marginRight: 6,
    },
  });

export default CropShareModal;
