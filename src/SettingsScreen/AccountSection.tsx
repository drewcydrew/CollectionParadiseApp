import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { useUser } from "../context/UserContext";
import { useSettings } from "../context/EndpointSettings";
import { lightColours } from "../styles/colours";
import UserAccountModal from "./UserAccountModal";

const AccountSection: React.FC = () => {
  const { colours } = useTheme();
  const { user } = useUser();
  const { selectedConfig } = useSettings();
  const themedStyles = styles(colours);
  const [accountModalVisible, setAccountModalVisible] = useState(false);

  const subtitleText = user
    ? `${user.username}\nTenancy: ${selectedConfig.label}`
    : "Create an account to sync, share, and access your garden on other devices.";

  return (
    <View style={themedStyles.section}>
      <Text style={themedStyles.sectionLabel}>Account</Text>
      <View style={themedStyles.card}>
        <View style={themedStyles.headerRow}>
          <Ionicons
            name={user ? "person-circle-outline" : "person-outline"}
            size={30}
            color={user ? colours.primary : colours.idleText}
          />
          <View style={themedStyles.textBlock}>
            <Text style={themedStyles.title}>
              {user ? user.displayName : "Not signed in"}
            </Text>
            <Text style={themedStyles.subtitle}>{subtitleText}</Text>
          </View>
        </View>

        <View style={themedStyles.actionsRow}>
          <TouchableOpacity
            style={themedStyles.primaryButton}
            onPress={() => setAccountModalVisible(true)}
          >
            <Ionicons
              name={user ? "settings-outline" : "log-in-outline"}
              size={18}
              color={colours.background}
            />
            <Text style={themedStyles.primaryButtonText}>
              {user ? "Manage account and tenancy" : "Sign in or register"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <UserAccountModal
        visible={accountModalVisible}
        onClose={() => setAccountModalVisible(false)}
      />
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    section: {
      marginBottom: 16,
    },
    sectionLabel: {
      fontSize: 12,
      fontWeight: "700",
      color: colours.textSecondary,
      textTransform: "uppercase",
      letterSpacing: 0.9,
      marginBottom: 8,
      marginLeft: 4,
    },
    card: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 14,
      backgroundColor: colours.panelBackground,
      padding: 16,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.06,
            shadowRadius: 3,
            elevation: 1,
          }
        : null),
    },
    headerRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 12,
    },
    textBlock: {
      flex: 1,
    },
    title: {
      fontSize: 16,
      fontWeight: "700",
      color: colours.text,
      marginBottom: 4,
    },
    subtitle: {
      fontSize: 13,
      lineHeight: 18,
      color: colours.textSecondary,
    },
    actionsRow: {
      gap: 10,
      marginTop: 14,
    },
    primaryButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      borderRadius: 10,
      backgroundColor: colours.primary,
      paddingVertical: 13,
      paddingHorizontal: 14,
    },
    primaryButtonText: {
      color: colours.background,
      fontSize: 15,
      fontWeight: "700",
    },
  });

export default AccountSection;
