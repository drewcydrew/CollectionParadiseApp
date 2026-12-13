import React, { useState } from "react";
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Platform,
  ScrollView,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import { RootStackParamList } from "../types/types";
import { Ionicons } from "@expo/vector-icons";
import { Shovel } from "phosphor-react-native";
import { useSavedCrops } from "../context/SavedCrops";
import { useTheme } from "../context/ThemeContext";
import AppBanner from "../components/AppBanner";

type SplashScreenNavigationProp = StackNavigationProp<RootStackParamList>;

const SplashScreen = () => {
  const navigation = useNavigation<SplashScreenNavigationProp>();
  const { colours, theme, showTransferPlanner } = useTheme();
  const themedStyles = styles(colours);
  const tintedCardTextColor = theme === "dark" ? "#1B2430" : colours.text;
  const tintedCardSubTextColor =
    theme === "dark" ? "rgba(27, 36, 48, 0.8)" : "rgba(10, 10, 10, 0.9)";

  const { createLocalCrop } = useSavedCrops();
  const [isCreatingCrop, setIsCreatingCrop] = useState(false);

  // Only show install panel on web platform
  const isWeb = Platform.OS === "web";
  const { width } = useWindowDimensions();
  // Shrink card content on phone-width browsers so the 2-column grid still fits
  const isCompactWeb = isWeb && width < 480;
  const cardIconSize = isCompactWeb ? 22 : 28;
  const shovelIconSize = isCompactWeb ? 24 : 30;

  const navigateToTab = (
    tabName:
      | "Garden"
      | "Cultivate"
      | "Harvest"
      | "Analysis"
      | "Targets"
      | "TransferTargets",
  ) => {
    navigation.navigate("MainTabs", { screen: tabName } as any);
  };

  return (
    <View style={themedStyles.container}>
      {Platform.OS === "web" && (
        <AppBanner
          appName="Collection Paradise"
          appIcon={require("../../assets/logonew.png")}
          privacyPolicyUrl="https://collectionparadisewiki.onrender.com/docs/privacy-policy/privacy-policy"
          androidUrl="https://play.google.com/apps/testing/com.drew92.librarylookup"
          androidTestersGroupUrl="https://groups.google.com/g/collections-paradise-testers"
          iosUrl="https://apps.apple.com/us/app/collection-paradise/id6743728552"
          accentColor={colours.icon}
          textColor={colours.text}
          backgroundColor={colours.background}
          borderColor={colours.border}
        />
      )}

      <ScrollView
        style={themedStyles.scrollContainer}
        contentContainerStyle={[
          themedStyles.contentContainer,
          isWeb && themedStyles.webContentContainer,
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={isWeb ? themedStyles.webShell : undefined}>
          <View style={themedStyles.logoContainer}>
            <Image
              source={require("../../assets/logonew.png")}
              style={themedStyles.logo}
              resizeMode="contain"
            />
            <Text style={themedStyles.appName}>Collection Paradise</Text>
            <Text style={themedStyles.tagline}>
              Managing collections, made delightful.
            </Text>
          </View>

          <View
            style={[
              themedStyles.buttonsContainer,
              isWeb
                ? themedStyles.webButtonsContainer
                : themedStyles.nativeButtonsContainer,
            ]}
          >
            <View
              style={[
                themedStyles.navButtonWrapper,
                isWeb
                  ? themedStyles.webNavButtonWrapper
                  : themedStyles.nativeNavButtonWrapper,
              ]}
            >
              <TouchableOpacity
                style={[
                  themedStyles.navButton,
                  themedStyles.cultivateButton,
                  isWeb
                    ? themedStyles.webNavButton
                    : themedStyles.nativeNavButton,
                  isCompactWeb && themedStyles.webNavButtonCompact,
                ]}
                onPress={() => navigateToTab("Cultivate")}
              >
                <View style={themedStyles.accentBarGreen} />
                <Shovel
                  size={shovelIconSize}
                  color={tintedCardTextColor}
                  style={themedStyles.buttonIcon}
                />
                <View style={themedStyles.buttonTextContainer}>
                  <Text
                    style={[
                      themedStyles.buttonTitle,
                      isCompactWeb && themedStyles.buttonTitleCompact,
                      { color: tintedCardTextColor },
                    ]}
                  >
                    Cultivate
                  </Text>
                  <Text
                    style={[
                      themedStyles.buttonDescription,
                      isCompactWeb && themedStyles.buttonDescriptionCompact,
                      { color: tintedCardSubTextColor },
                    ]}
                  >
                    Prepare new collections from library
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            <View
              style={[
                themedStyles.navButtonWrapper,
                isWeb
                  ? themedStyles.webNavButtonWrapper
                  : themedStyles.nativeNavButtonWrapper,
              ]}
            >
              <TouchableOpacity
                style={[
                  themedStyles.navButton,
                  themedStyles.gardenButton,
                  isWeb
                    ? themedStyles.webNavButton
                    : themedStyles.nativeNavButton,
                  isCompactWeb && themedStyles.webNavButtonCompact,
                ]}
                onPress={() => navigateToTab("Garden")}
              >
                <View style={themedStyles.accentBarBlue} />
                <Ionicons
                  name="leaf-outline"
                  size={cardIconSize}
                  color={tintedCardTextColor}
                  style={themedStyles.buttonIcon}
                />
                <View style={themedStyles.buttonTextContainer}>
                  <Text
                    style={[
                      themedStyles.buttonTitle,
                      isCompactWeb && themedStyles.buttonTitleCompact,
                      { color: tintedCardTextColor },
                    ]}
                  >
                    Garden
                  </Text>
                  <Text
                    style={[
                      themedStyles.buttonDescription,
                      isCompactWeb && themedStyles.buttonDescriptionCompact,
                      { color: tintedCardSubTextColor },
                    ]}
                  >
                    View your saved collections
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            <View
              style={[
                themedStyles.navButtonWrapper,
                isWeb
                  ? themedStyles.webNavButtonWrapper
                  : themedStyles.nativeNavButtonWrapper,
              ]}
            >
              <TouchableOpacity
                style={[
                  themedStyles.navButton,
                  themedStyles.analyzeButton,
                  isWeb
                    ? themedStyles.webNavButton
                    : themedStyles.nativeNavButton,
                  isCompactWeb && themedStyles.webNavButtonCompact,
                ]}
                onPress={() => navigateToTab("Analysis")}
              >
                <View style={themedStyles.accentBarPurple} />
                <Ionicons
                  name="bar-chart-outline"
                  size={cardIconSize}
                  color={tintedCardTextColor}
                  style={themedStyles.buttonIcon}
                />
                <View style={themedStyles.buttonTextContainer}>
                  <Text
                    style={[
                      themedStyles.buttonTitle,
                      isCompactWeb && themedStyles.buttonTitleCompact,
                      { color: tintedCardTextColor },
                    ]}
                  >
                    Analysis
                  </Text>
                  <Text
                    style={[
                      themedStyles.buttonDescription,
                      isCompactWeb && themedStyles.buttonDescriptionCompact,
                      { color: tintedCardSubTextColor },
                    ]}
                  >
                    Visualize collection statistics
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            <View
              style={[
                themedStyles.navButtonWrapper,
                isWeb
                  ? themedStyles.webNavButtonWrapper
                  : themedStyles.nativeNavButtonWrapper,
              ]}
            >
              <TouchableOpacity
                style={[
                  themedStyles.navButton,
                  themedStyles.targetsButton,
                  isWeb
                    ? themedStyles.webNavButton
                    : themedStyles.nativeNavButton,
                  isCompactWeb && themedStyles.webNavButtonCompact,
                ]}
                onPress={() => navigateToTab("Targets")}
              >
                <View style={themedStyles.accentBarCoral} />
                <Ionicons
                  name="flag-outline"
                  size={cardIconSize}
                  color={tintedCardTextColor}
                  style={themedStyles.buttonIcon}
                />
                <View style={themedStyles.buttonTextContainer}>
                  <Text
                    style={[
                      themedStyles.buttonTitle,
                      isCompactWeb && themedStyles.buttonTitleCompact,
                      { color: tintedCardTextColor },
                    ]}
                  >
                    Targets
                  </Text>
                  <Text
                    style={[
                      themedStyles.buttonDescription,
                      isCompactWeb && themedStyles.buttonDescriptionCompact,
                      { color: tintedCardSubTextColor },
                    ]}
                  >
                    Create and manage collection targets
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            {showTransferPlanner && (
              <View
                style={[
                  themedStyles.navButtonWrapper,
                  isWeb
                    ? themedStyles.webNavButtonWrapper
                    : themedStyles.nativeNavButtonWrapper,
                ]}
              >
                <TouchableOpacity
                  style={[
                    themedStyles.navButton,
                    themedStyles.targetsButton,
                    isWeb
                      ? themedStyles.webNavButton
                      : themedStyles.nativeNavButton,
                    isCompactWeb && themedStyles.webNavButtonCompact,
                  ]}
                  onPress={() => navigateToTab("TransferTargets")}
                >
                  <View style={themedStyles.accentBarCoral} />
                  <Ionicons
                    name="swap-horizontal-outline"
                    size={cardIconSize}
                    color={tintedCardTextColor}
                    style={themedStyles.buttonIcon}
                  />
                  <View style={themedStyles.buttonTextContainer}>
                    <Text
                      style={[
                        themedStyles.buttonTitle,
                        isCompactWeb && themedStyles.buttonTitleCompact,
                        { color: tintedCardTextColor },
                      ]}
                    >
                      Transfer Planner
                    </Text>
                    <Text
                      style={[
                        themedStyles.buttonDescription,
                        isCompactWeb && themedStyles.buttonDescriptionCompact,
                        { color: tintedCardSubTextColor },
                      ]}
                    >
                      Plan which items to move between libraries and save them as crops
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = (colours: any) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colours.background,
    },
    scrollContainer: {
      flex: 1,
    },
    contentContainer: {
      flexGrow: 1,
      justifyContent: "space-between",
      padding: 24,
      minHeight: "100%",
      alignItems: "center",
      width: "100%",
      maxWidth: 1100,
      alignSelf: "center",
    },
    webContentContainer: {
      justifyContent: "center",
      alignItems: "center",
      paddingTop: 20,
      paddingBottom: 48,
    },
    webShell: {
      width: "100%",
      maxWidth: 980,
      alignSelf: "center",
    },
    installPanelContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: 16,
    },
    logoContainer: {
      alignItems: "center",
      paddingVertical: 40,
      flexShrink: 0,
    },
    appName: {
      fontSize: 32,
      fontWeight: "bold",
      color: colours.text,
      marginTop: 16,
      textAlign: "center",
    },
    tagline: {
      fontSize: 16,
      color: colours.text,
      marginTop: 8,
      textAlign: "center",
      marginBottom: 24,
    },
    buttonsContainer: {
      paddingBottom: 40,
      flexShrink: 0,
    },
    nativeButtonsContainer: {
      flexDirection: "row",
      flexWrap: "wrap",
      paddingBottom: 0,
    },
    webButtonsContainer: {
      flexDirection: "row",
      flexWrap: "wrap",
      paddingBottom: 0,
    },
    navButtonWrapper: {
      width: "100%",
    },
    nativeNavButtonWrapper: {
      width: "50%",
      paddingHorizontal: 8,
      paddingBottom: 16,
    },
    // 50%+50% (border-box) always tiles 2-per-row; padding creates the gutter
    // without the overflow-driven wrap that a parent "gap" + "48%" width caused.
    webNavButtonWrapper: {
      width: "50%",
      paddingHorizontal: 8,
      paddingBottom: 16,
    },
    navButton: {
      position: "relative",
      flexDirection: "row",
      alignItems: "center",
      padding: 16,
      borderRadius: 12,
      marginBottom: 16,
      ...(Platform.OS === "web"
        ? {
            boxShadow: "0 2px 6px rgba(0, 0, 0, 0.12)",
          }
        : {
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.2,
            shadowRadius: 3,
          }),
      elevation: 4,
      backgroundColor: colours.panelBackground,
      overflow: "hidden",
    },
    nativeNavButton: {
      width: "100%",
      minHeight: 170,
      marginBottom: 0,
      paddingTop: 18,
      paddingLeft: 18,
      paddingRight: 18,
      paddingBottom: 18,
    },
    webNavButton: {
      width: "100%",
      minHeight: 190,
      marginBottom: 0,
      paddingTop: 18,
      paddingLeft: 18,
      paddingRight: 18,
      paddingBottom: 18,
    },
    webNavButtonCompact: {
      minHeight: 150,
      paddingTop: 12,
      paddingLeft: 12,
      paddingRight: 12,
      paddingBottom: 12,
    },
    accentBarGreen: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      height: 6,
      backgroundColor: "#1F9D95",
    },
    accentBarBlue: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      height: 6,
      backgroundColor: "#8B5BB7",
    },
    accentBarPurple: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      height: 6,
      backgroundColor: "#E26A5A",
    },
    accentBarCoral: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      height: 6,
      backgroundColor: "#D9B74D",
    },
    gardenButton: {
      backgroundColor: "#F1ECF9",
      borderColor: "rgba(139, 91, 183, 0.22)",
      borderWidth: 1,
    },
    targetsButton: {
      backgroundColor: "#F9F3DC",
      borderColor: "rgba(217, 183, 77, 0.24)",
      borderWidth: 1,
    },
    analyzeButton: {
      backgroundColor: "#FDEAE7",
      borderColor: "rgba(226, 106, 90, 0.25)",
      borderWidth: 1,
    },
    cultivateButton: {
      backgroundColor: "#EAF7F4",
      borderColor: "rgba(31, 157, 149, 0.18)",
      borderWidth: 1,
    },
    createButton: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 1,
    },
    buttonIcon: {
      marginRight: 16,
    },
    buttonTextContainer: {
      flex: 1,
      justifyContent: "center",
    },
    buttonTitle: {
      fontSize: 20,
      fontWeight: "bold",
      color: colours.text,
    },
    buttonTitleCompact: {
      fontSize: 16,
    },
    buttonDescription: {
      fontSize: 14,
      color: colours.text,
      opacity: 0.9,
    },
    buttonDescriptionCompact: {
      fontSize: 12,
    },
    logo: {
      width: 200,
      height: 200,
      marginBottom: 10,
      maxWidth: "80%",
      maxHeight: 200,
    },
  });

export default SplashScreen;
