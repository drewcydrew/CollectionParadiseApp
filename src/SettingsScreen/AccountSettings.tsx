import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  Linking,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useTheme } from "../context/ThemeContext";
import AccountSection from "./AccountSection";
import AppearanceSection from "./AppearanceSection";
import CropRefreshSection from "./CropRefreshSection";
import DisplayOptionsSection from "./DisplayOptionsSection";
import FeaturesSection from "./FeaturesSection";
import ExcludedTitlesSection from "./ExcludedTitlesSection";
import { PRIVACY_POLICY_URL } from "../config/links";

const AccountSettings: React.FC = () => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const openLink = (url: string) => {
    if (Platform.OS === "web") {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    Linking.openURL(url);
  };

  const ExternalRow: React.FC<{
    title: string;
    subtitle: string;
    icon: keyof typeof Ionicons.glyphMap;
    url: string;
  }> = ({ title, subtitle, icon, url }) => {
    if (Platform.OS === "web") {
      return (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          style={
            {
              ...themedStyles.resourceRow,
              textDecoration: "none",
              color: "inherit",
              display: "block",
            } as any
          }
        >
          <View style={themedStyles.resourceRowInner}>
            <View style={themedStyles.resourceIconWrap}>
              <Ionicons name={icon} size={18} color={colours.primary} />
            </View>
            <View style={themedStyles.resourceTextWrap}>
              <Text style={themedStyles.resourceTitle}>{title}</Text>
              <Text style={themedStyles.resourceSubtitle}>{subtitle}</Text>
            </View>
            <Ionicons
              name="open-outline"
              size={16}
              color={colours.textSecondary}
            />
          </View>
        </a>
      );
    } else {
      return (
        <TouchableOpacity
          style={themedStyles.resourceRow}
          onPress={() => openLink(url)}
        >
          <View style={themedStyles.resourceRowInner}>
            <View style={themedStyles.resourceIconWrap}>
              <Ionicons name={icon} size={18} color={colours.primary} />
            </View>
            <View style={themedStyles.resourceTextWrap}>
              <Text style={themedStyles.resourceTitle}>{title}</Text>
              <Text style={themedStyles.resourceSubtitle}>{subtitle}</Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={16}
              color={colours.textSecondary}
            />
          </View>
        </TouchableOpacity>
      );
    }
  };

  return (
    <View style={themedStyles.pageWrap}>
      <AccountSection />
      <AppearanceSection />
      <DisplayOptionsSection />
      <CropRefreshSection />
      <FeaturesSection />
      <ExcludedTitlesSection />

      <View style={themedStyles.resourcesSection}>
        <Text style={themedStyles.sectionLabel}>Resources</Text>
        <View style={themedStyles.resourcesCard}>
          <ExternalRow
            title="Company Website"
            subtitle="Visit Convivial Tech"
            icon="globe-outline"
            url="https://www.convivialtech.com.au/"
          />
          <View style={themedStyles.rowDivider} />
          <ExternalRow
            title="Privacy Policy"
            subtitle="View data and privacy details"
            icon="shield-checkmark-outline"
            url={PRIVACY_POLICY_URL}
          />
          <View style={themedStyles.rowDivider} />
          <ExternalRow
            title="Download on iOS"
            subtitle="Open App Store listing"
            icon="logo-apple-appstore"
            url="https://apps.apple.com/us/app/collection-paradise/id6743728552"
          />

          {Platform.OS !== "web" && (
            <>
              <View style={themedStyles.rowDivider} />
              <ExternalRow
                title="Web App"
                subtitle="Open collectionparadise.com.au"
                icon="globe-outline"
                url="https://collectionparadise.com.au/"
              />
            </>
          )}

          {Platform.OS === "web" && (
            <>
              <View style={themedStyles.rowDivider} />
              <ExternalRow
                title="Download on Android"
                subtitle="Open Google Play test build"
                icon="logo-google-playstore"
                url="https://play.google.com/apps/internaltest/4701195835164053304"
              />
            </>
          )}
        </View>
      </View>
    </View>
  );
};

const styles = (colours: any) =>
  StyleSheet.create({
    pageWrap: {
      gap: 16,
      paddingBottom: 8,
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
    resourcesSection: {
      marginBottom: 8,
    },
    resourcesCard: {
      backgroundColor: colours.panelBackground,
      borderRadius: 14,
      borderColor: colours.border,
      borderWidth: 1,
      overflow: "hidden",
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
    resourceRow: {
      paddingHorizontal: 14,
      paddingVertical: 12,
      backgroundColor: colours.panelBackground,
    },
    resourceRowInner: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    resourceIconWrap: {
      width: 26,
      alignItems: "center",
      justifyContent: "center",
    },
    resourceTextWrap: {
      flex: 1,
    },
    resourceTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colours.text,
    },
    resourceSubtitle: {
      marginTop: 2,
      fontSize: 12,
      color: colours.textSecondary,
      lineHeight: 17,
    },
    rowDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colours.border,
      marginHorizontal: 14,
    },
  });

export default AccountSettings;
