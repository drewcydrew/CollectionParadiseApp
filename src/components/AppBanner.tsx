import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Linking,
  Modal,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";

// A slim "get the mobile app" line for the web app. The iOS app is unlisted on
// the App Store, so this direct link is how users install it. Closing the line
// hides it for this visit only, so the links are there next time.

const getReadableTextColor = (backgroundHex: string) => {
  const normalized = backgroundHex.replace("#", "");
  const full =
    normalized.length === 3
      ? normalized
          .split("")
          .map((char) => char + char)
          .join("")
      : normalized;

  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

  return luminance > 0.62 ? "#0A0A0A" : "#F2F2F2";
};

interface AppBannerProps {
  iosUrl: string;
  androidUrl: string;
  androidTestersGroupUrl: string;
  accentColor?: string;
}

const AppBanner = ({
  iosUrl,
  androidUrl,
  androidTestersGroupUrl,
  accentColor,
}: AppBannerProps) => {
  const { colours, theme } = useTheme();
  const [isVisible, setIsVisible] = useState(Platform.OS === "web");
  const [showAndroidModal, setShowAndroidModal] = useState(false);

  if (!isVisible) {
    return null;
  }

  const primary = accentColor || colours.primary;
  const surface = theme === "dark" ? colours.panelBackground : "#FFFFFF";
  const subtle =
    theme === "dark" ? "rgba(255, 255, 255, 0.04)" : "rgba(10, 10, 10, 0.04)";
  const modalSurface =
    theme === "dark" ? colours.panelBackground : colours.background;
  const primaryButtonText = getReadableTextColor(primary);

  const handleDismiss = () => {
    setIsVisible(false);
  };

  const handleAndroidInstallConfirm = () => {
    setShowAndroidModal(false);
    Linking.openURL(androidUrl);
  };

  const handleJoinBetaGroup = () => {
    setShowAndroidModal(false);
    Linking.openURL(androidTestersGroupUrl);
  };

  return (
    <>
      <View
        style={[
          styles.bar,
          { backgroundColor: surface, borderBottomColor: colours.border },
        ]}
      >
        <Ionicons
          name="phone-portrait-outline"
          size={16}
          color={colours.text}
          style={styles.barIcon}
        />
        <Text style={[styles.barText, { color: colours.text }]}>
          Get the mobile app
        </Text>
        <TouchableOpacity
          style={[styles.getButton, { borderColor: colours.border }]}
          onPress={() => Linking.openURL(iosUrl)}
          activeOpacity={0.8}
          accessibilityRole="link"
        >
          <Ionicons
            name="logo-apple"
            size={12}
            color={colours.text}
            style={styles.getButtonIcon}
          />
          <Text style={[styles.getButtonText, { color: colours.text }]}>
            iOS
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.getButton, { borderColor: colours.border }]}
          onPress={() => setShowAndroidModal(true)}
          activeOpacity={0.8}
          accessibilityRole="button"
        >
          <Ionicons
            name="logo-android"
            size={12}
            color={colours.text}
            style={styles.getButtonIcon}
          />
          <Text style={[styles.getButtonText, { color: colours.text }]}>
            Android (beta)
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.closeButton}
          onPress={handleDismiss}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
        >
          <Ionicons name="close" size={18} color={colours.text} />
        </TouchableOpacity>
      </View>

      {/* Android beta: installing needs the testers group joined first */}
      <Modal
        visible={showAndroidModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowAndroidModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalContainer,
              { backgroundColor: modalSurface, borderColor: colours.border },
            ]}
          >
            <View style={styles.modalHeader}>
              <Ionicons
                name="warning-outline"
                size={24}
                color={primary}
                style={styles.modalIcon}
              />
              <Text style={[styles.modalTitle, { color: colours.text }]}>
                Beta Access Required
              </Text>
            </View>

            <Text
              style={[styles.modalMessage, { color: colours.textSecondary }]}
            >
              To install the Android app, you must first join the beta testing
              group.
            </Text>

            <Text style={[styles.modalQuestion, { color: colours.text }]}>
              Have you already joined the beta testing group?
            </Text>

            <View style={styles.modalButtonContainer}>
              <TouchableOpacity
                style={[styles.modalPrimaryButton, { backgroundColor: primary }]}
                onPress={handleAndroidInstallConfirm}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.modalPrimaryButtonText,
                    { color: primaryButtonText },
                  ]}
                >
                  Yes, Install App
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.modalSecondaryButton,
                  { backgroundColor: subtle, borderColor: colours.border },
                ]}
                onPress={handleJoinBetaGroup}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.modalSecondaryButtonText,
                    { color: colours.text },
                  ]}
                >
                  No, Join Group
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.modalCancelButton,
                  { borderColor: colours.border },
                ]}
                onPress={() => setShowAndroidModal(false)}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.modalCancelButtonText,
                    { color: colours.textSecondary },
                  ]}
                >
                  Cancel
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6,
    paddingLeft: 12,
    paddingRight: 4,
    borderBottomWidth: 1,
  },
  barIcon: {
    marginRight: 8,
  },
  barText: {
    flex: 1,
    fontSize: 13,
  },
  getButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 6,
    borderWidth: 1,
    marginLeft: 8,
  },
  getButtonIcon: {
    marginRight: 4,
  },
  getButtonText: {
    fontSize: 12,
    fontWeight: "500",
  },
  closeButton: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 2,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalContainer: {
    borderRadius: 12,
    padding: 20,
    width: "100%",
    maxWidth: 400,
    borderWidth: 1,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  modalIcon: {
    marginRight: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "600",
  },
  modalMessage: {
    fontSize: 16,
    lineHeight: 22,
    marginBottom: 16,
  },
  modalQuestion: {
    fontSize: 16,
    fontWeight: "500",
    marginBottom: 20,
  },
  modalButtonContainer: {
    gap: 12,
  },
  modalPrimaryButton: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    alignItems: "center",
  },
  modalPrimaryButtonText: {
    fontSize: 16,
    fontWeight: "600",
  },
  modalSecondaryButton: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    alignItems: "center",
    borderWidth: 1,
  },
  modalSecondaryButtonText: {
    fontSize: 16,
    fontWeight: "500",
  },
  modalCancelButton: {
    backgroundColor: "transparent",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    alignItems: "center",
    borderWidth: 1,
  },
  modalCancelButtonText: {
    fontSize: 16,
    fontWeight: "400",
  },
});

export default AppBanner;
