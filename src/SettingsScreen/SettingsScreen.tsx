import React from "react";
import {
  ScrollView,
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { useTheme } from "../context/ThemeContext";
import AccountSettings from "./AccountSettings";

const SettingsScreen: React.FC = () => {
  const { colours } = useTheme();
  const navigation = useNavigation();
  const backdropBackgroundColor =
    Platform.OS === "web" ? "rgba(0,0,0,0.16)" : "rgba(0,0,0,0.42)";

  const handleClose = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation.navigate("MainTabs" as never);
  };

  return (
    <View style={styles.overlayRoot}>
      <TouchableOpacity
        style={[
          StyleSheet.absoluteFillObject,
          styles.backdrop,
          { backgroundColor: backdropBackgroundColor },
        ]}
        activeOpacity={1}
        onPress={handleClose}
        accessibilityRole="button"
        accessibilityLabel="Close settings"
      />

      <View style={styles.panelHost}>
        <View
          style={[
            styles.panel,
            {
              backgroundColor: colours.panelBackground,
              borderColor: colours.border,
            },
          ]}
        >
          <View
            style={[styles.panelHeader, { borderBottomColor: colours.border }]}
          >
            <View>
              <Text
                style={[styles.panelEyebrow, { color: colours.textSecondary }]}
              >
                Preferences
              </Text>
              <Text style={[styles.panelTitle, { color: colours.text }]}>
                Settings
              </Text>
            </View>

            <TouchableOpacity
              onPress={handleClose}
              style={[
                styles.closeButton,
                { backgroundColor: colours.background },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Close settings"
            >
              <Ionicons name="close" size={20} color={colours.text} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.contentContainer}
            keyboardShouldPersistTaps="handled"
          >
            <AccountSettings />
          </ScrollView>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlayRoot: {
    flex: 1,
    minHeight: "100%",
    backgroundColor: "transparent",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 0,
  },
  panelHost: {
    flex: 1,
    width: "100%",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 24,
    minHeight: 0,
    zIndex: 1,
  },
  panel: {
    flex: 1,
    width: "100%",
    maxWidth: 900,
    maxHeight: "92%",
    minHeight: 0,
    alignSelf: "center",
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
    ...(Platform.OS !== "web"
      ? {
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.22,
          shadowRadius: 10,
          elevation: 10,
        }
      : null),
  },
  panelHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  panelEyebrow: {
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.9,
    fontWeight: "700",
    marginBottom: 2,
  },
  panelTitle: {
    fontSize: 22,
    fontWeight: "700",
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollArea: {
    flex: 1,
    minHeight: 0,
    backgroundColor: "transparent",
  },
  contentContainer: {
    flexGrow: 1,
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 28,
  },
});

export default SettingsScreen;
