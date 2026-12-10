import React, { useState } from "react";
import {
  Modal,
  View,
  Text,
  StyleSheet,
  ScrollView,
  Platform,
  Alert,
  Share,
} from "react-native";
import Button, { IconButton } from "../components/Button";
import * as Clipboard from "expo-clipboard";
import { lightColours } from "../styles/colours";
import { useTheme } from "../context/ThemeContext";

interface CodeModalProps {
  visible: boolean;
  onClose: () => void;
  code: string;
  title: string;
  subtitle?: string;
}

const CodeModal: React.FC<CodeModalProps> = ({
  visible,
  onClose,
  code,
  title,
  subtitle,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const [isCopying, setIsCopying] = useState(false);
  const [isSharing, setIsSharing] = useState(false);

  const handleCopyToClipboard = async () => {
    if (!code) return;

    setIsCopying(true);
    try {
      await Clipboard.setStringAsync(code);
      Alert.alert(
        "Copied!",
        "Code has been copied to your clipboard.",
        [{ text: "OK" }],
        { cancelable: true },
      );
    } catch (error) {
      console.error("Failed to copy to clipboard:", error);
      Alert.alert(
        "Copy Failed",
        "Failed to copy code to clipboard.",
        [{ text: "OK" }],
        { cancelable: true },
      );
    } finally {
      setIsCopying(false);
    }
  };

  const handleShare = async () => {
    if (!code) return;

    setIsSharing(true);
    try {
      const result = await Share.share({
        message: code,
        title: title,
      });

      if (result.action === Share.sharedAction) {
        // Successfully shared
        console.log("Code shared successfully");
      } else if (result.action === Share.dismissedAction) {
        // User dismissed the share dialog
        console.log("Share dismissed");
      }
    } catch (error) {
      console.error("Failed to share code:", error);
      Alert.alert("Share Failed", "Failed to share code.", [{ text: "OK" }], {
        cancelable: true,
      });
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={onClose}
    >
      <View style={themedStyles.container}>
        {/* Header */}
        <View style={themedStyles.header}>
          <View style={themedStyles.headerContent}>
            <Text style={themedStyles.title}>{title}</Text>
            {subtitle && <Text style={themedStyles.subtitle}>{subtitle}</Text>}
          </View>
          <IconButton
            icon="close"
            accessibilityLabel="Close code dialog"
            variant="ghost"
            size="md"
            onPress={onClose}
          />
        </View>

        {/* Code Content */}
        <ScrollView style={themedStyles.codeScrollView}>
          <Text style={themedStyles.codeText}>{code}</Text>
        </ScrollView>

        {/* Action Buttons */}
        <View style={themedStyles.footer}>
          <View style={themedStyles.buttonRow}>
            <Button
              label={isCopying ? "Copied!" : "Copy"}
              icon={isCopying ? "checkmark" : "copy-outline"}
              variant="primary"
              size="md"
              style={themedStyles.actionButton}
              onPress={handleCopyToClipboard}
              disabled={isCopying || !code}
            />

            <Button
              label={isSharing ? "Sharing..." : "Share"}
              icon="share-outline"
              variant="primary"
              size="md"
              loading={isSharing}
              style={themedStyles.actionButton}
              onPress={handleShare}
              disabled={isSharing || !code}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colours.background,
    },
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingHorizontal: 20,
      paddingTop: Platform.OS === "ios" ? 60 : 40,
      paddingBottom: 20,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    headerContent: {
      flex: 1,
    },
    title: {
      fontSize: 20,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 4,
    },
    subtitle: {
      fontSize: 14,
      color: colours.idleText,
    },
    codeScrollView: {
      flex: 1,
      padding: 20,
    },
    codeText: {
      fontSize: 12,
      fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
      color: colours.text,
      lineHeight: 18,
    },
    footer: {
      padding: 20,
      borderTopWidth: 1,
      borderTopColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    buttonRow: {
      flexDirection: "row",
      gap: 12,
    },
    actionButton: {
      flex: 1,
    },
  });

export default CodeModal;
