import "react-native-gesture-handler";
import React from "react";
import { useState, useEffect, useRef, useCallback } from "react";
import { useFonts } from "expo-font";
import {
  Roboto_400Regular,
  Roboto_400Regular_Italic,
  Roboto_500Medium,
  Roboto_700Bold,
} from "@expo-google-fonts/roboto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  Platform,
  Settings,
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  Linking,
  Modal,
  useWindowDimensions,
} from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createStackNavigator } from "@react-navigation/stack";
import { Ionicons } from "@expo/vector-icons";
import { Shovel, ShovelIcon } from "phosphor-react-native";
import EndpointSelectionGuard from "./src/components/EndpointSelectionGuard";
import { trackPageView as trackGooglePageView } from "./src/utils/analytics";
import { navigationRef } from "./src/navigation/NavigationProvider";
import { SearchPreferencesProvider } from "./src/context/CultivatePreferences";
import { ExportPreferencesProvider } from "./src/context/ExportPreferencesContext";
import { SaveCropPreferencesProvider } from "./src/context/SaveCropPreferencesContext";
import {
  SettingsProvider,
  useSettings,
  EndpointSelectionRequest,
} from "./src/context/EndpointSettings";
import { UserProvider, useUser } from "./src/context/UserContext";
import { ThemeProvider, useTheme } from "./src/context/ThemeContext";
import SplashScreen from "./src/screens/SplashScreen";
import AnalyzeScreen from "./src/AnalyzeScreen/AnalyzeScreen";
import AnalysisTargetsScreen from "./src/AnalysisTargetsScreen/AnalysisTargetsScreen";
import TransferTargetsScreen from "./src/TransferTargetsScreen/TransferTargetsScreen";
import BookClubsScreen from "./src/BookClubsScreen/BookClubsScreen";
import SocialTileScreen from "./src/SocialTileScreen/SocialTileScreen";
import ExportScreen from "./src/ExportScreen.tsx/ExportScreen";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SavedCropsProvider } from "./src/context/SavedCrops";
import { GardenProvider } from "./src/context/garden/GardenContext";
import { CropProvider } from "./src/context/crop/CropContext";
import { useGarden } from "./src/context/garden/GardenContext";
import { useCrop } from "./src/context/crop/CropContext";
import { SavedCropsStorage } from "./src/context/SavedCropsStorage";
import { StatusBar } from "expo-status-bar";
// Import screens
import AccountScreen from "./src/GardenScreen/GardenScreen";
import LoginScreen from "./src/screens/LogInScreen";
import PrivacyPolicyScreen from "./src/GardenScreen/PrivacyPolicyScreen";
import HarvestScreen from "./src/HarvestScreen/HarvestScreen";
import HarvestScreen_DEV from "./src/HarvestScreen/HarvestScreen_DEV";
import CultivateScreen from "./src/CultivateScreen/CultivateScreen";
import AcquisitionScreen from "./src/AcquisitionScreen/AcquisitionScreen";
import ShelfScreen from "./src/ShelfScreen/ShelfScreen";
import SupportScreen from "./src/GardenScreen/SupportScreen";
import SettingsScreen from "./src/SettingsScreen/SettingsScreen";
import CropVisualiser from "./src/Visualise/CropVisualiser";
import ShareScreen from "./src/screens/ShareScreen";
import { SafeAreaView } from "react-native-safe-area-context";
import * as NavigationBar from "expo-navigation-bar";

// Types
import { TabParamList, RootStackParamList } from "./src/types/types";

import { LinkingOptions, DefaultTheme } from "@react-navigation/native";

import { editScreenContent } from "./src/content/infoContent";
import InfoDisplay from "./src/components/InfoDisplay";

import { setLogLevel } from "firebase/firestore";

setLogLevel("error");

// react-native-gesture-handler's web GestureDetector still calls the legacy
// findNodeHandle -> ReactDOM.findDOMNode path (unfixed as of the latest published
// 2.x release; the fix only exists on the library's unreleased main branch).
// Suppress just this known, functionally-harmless dev warning on web.
if (Platform.OS === "web") {
  const originalConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    if (
      typeof args[0] === "string" &&
      args[0].includes("findDOMNode is deprecated")
    ) {
      return;
    }
    originalConsoleError(...args);
  };
}

const linking: LinkingOptions<RootStackParamList> = {
  prefixes: [Platform.OS === "web" ? "" : "librarylookup://"],
  config: {
    initialRouteName: "Splash",
    screens: {
      Splash: "",
      MainTabs: {
        path: "tabs",
        screens: {
          Harvest: {
            path: "Harvest",
            parse: {
              cropId: (value: string) => value,
              clearFilters: (value: string) => value === "true",
            },
          },
          Cultivate: "Cultivate",
          Garden: "Garden",
          Analysis: "Analysis",
          Targets: "Targets",
          TransferTargets: "TransferTargets",
          Shelf: "Shelf",
          Acquisition: "Acquisition",
        },
      },
      Privacy: "privacypolicy",
      ReadMe: "ReadMe",
      ShareScreen: {
        path: "share/:gardenId/:cropId",
        parse: {
          gardenId: (value: string) => decodeURIComponent(value),
          cropId: (value: string) => decodeURIComponent(value),
        },
      },
    },
  },
};

const Tab = createBottomTabNavigator<TabParamList>();
const Stack = createStackNavigator<RootStackParamList>();
const WEB_SIDENAV_BREAKPOINT = 768;
const WEB_SIDENAV_WIDTH = 160;

const EndpointChangeHandler: React.FC = () => {
  const { registerEndpointChangeCallback } = useSettings();
  const gardenCtx = useGarden();
  const cropCtx = useCrop();

  useEffect(() => {
    const unregister = registerEndpointChangeCallback(
      async (newConfig, oldConfig) => {
        if (newConfig.label === oldConfig.label) return;

        console.log(
          `[App] Endpoint changed from ${oldConfig.label} to ${newConfig.label} — clearing local storage and context`,
        );

        try {
          await cropCtx.unloadCrop();
        } catch (error) {
          console.warn(
            "[App] Failed to unload crop on endpoint change:",
            error,
          );
        }

        await SavedCropsStorage.clearAllData();
        await gardenCtx.initGardens();
      },
    );

    return unregister;
  }, [registerEndpointChangeCallback, gardenCtx, cropCtx]);

  return null;
};

/**
 * Mounted alongside the standalone guard (when the main tree is not mounted)
 * so a tenancy change still clears the previous tenant's cached crops.
 */
const StandaloneEndpointChangeHandler: React.FC = () => {
  const { registerEndpointChangeCallback } = useSettings();

  useEffect(() => {
    const unregister = registerEndpointChangeCallback(
      async (newConfig, oldConfig) => {
        if (newConfig.label === oldConfig.label) return;
        await SavedCropsStorage.clearAllData();
      },
    );

    return unregister;
  }, [registerEndpointChangeCallback]);

  return null;
};

const EndpointSelectionRequestBridge: React.FC<{
  onRequest: (request: EndpointSelectionRequest) => void;
}> = ({ onRequest }) => {
  const { registerEndpointSelectionRequestCallback } = useSettings();

  useEffect(() => {
    const unregister = registerEndpointSelectionRequestCallback(onRequest);
    return unregister;
  }, [registerEndpointSelectionRequestCallback, onRequest]);

  return null;
};

const GardenSwitchCropResetBridge: React.FC = () => {
  const { registerBeforeGardenSwitchCallback } = useGarden();
  const cropCtx = useCrop();

  useEffect(() => {
    const unregister = registerBeforeGardenSwitchCallback(
      async ({ intent }) => {
        if (intent === "shared-link") {
          return;
        }

        try {
          await cropCtx.unloadCrop();
        } catch (error) {
          console.warn(
            "[App] Failed to unload crop before garden switch:",
            error,
          );
        }
      },
    );

    return unregister;
  }, [registerBeforeGardenSwitchCallback, cropCtx]);

  return null;
};

function TabHeaderTitle({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  const { colours } = useTheme();
  return (
    <View style={tabHeaderStyles.textBlock}>
      <Text style={[tabHeaderStyles.title, { color: colours.text }]}>
        {title}
      </Text>
      <Text style={[tabHeaderStyles.subtitle, { color: colours.idleText }]}>
        {subtitle}
      </Text>
    </View>
  );
}

const tabHeaderStyles = StyleSheet.create({
  textBlock: {
    alignItems: "flex-start",
  },
  title: {
    fontSize: 17,
    fontWeight: "600",
    lineHeight: 20,
  },
  subtitle: {
    fontSize: 11,
    fontWeight: "400",
    lineHeight: 14,
  },
});

const getUserInitials = (displayName?: string | null): string => {
  if (!displayName) return "";

  const tokens = displayName.trim().split(/\s+/).filter(Boolean);

  if (tokens.length === 0) return "";
  if (tokens.length === 1) {
    return tokens[0].slice(0, 2).toUpperCase();
  }

  return `${tokens[0][0] ?? ""}${tokens[tokens.length - 1][0] ?? ""}`.toUpperCase();
};

function TabNavigator() {
  const { colours, showBookClubs } = useTheme();
  const { user } = useUser();
  const cropCtx = useCrop();
  const { width } = useWindowDimensions();
  const isWebWideNav = Platform.OS === "web" && width >= WEB_SIDENAV_BREAKPOINT;
  const userInitials = getUserInitials(user?.displayName);

  const showHarvestTab = cropCtx.crop !== null;
  const [showShelfTab, setShowShelfTab] = useState(false);
  const [showAcquisitionTab, setShowAcquisitionTab] = useState(false);
  const showShelfRef = useRef(showShelfTab);
  const showAcquisitionRef = useRef(showAcquisitionTab);
  const [ephemeralTabSession, setEphemeralTabSession] = useState(0);

  const closeEphemeralTabs = () => {
    showShelfRef.current = false;
    showAcquisitionRef.current = false;
    setShowShelfTab(false);
    setShowAcquisitionTab(false);
    setEphemeralTabSession((prev) => prev + 1);
  };

  const handleCloseEphemeralWorkspace = (navigation: any) => {
    closeEphemeralTabs();
    navigation.navigate("Garden");
  };

  const handleOpenGardenHelp = useCallback(() => {
    const url =
      "https://collectionparadise.com.au/docs/tending-your-garden/garden-screen";

    if (Platform.OS === "web") {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }

    void Linking.openURL(url).catch((error) => {
      console.warn("[GardenTab] Failed to open Garden help:", error);
    });
  }, []);

  const handleOpenAcquisitionHelp = useCallback(() => {
    const url =
      "https://collectionparadise.com.au/docs/cultivation/acquisition";

    if (Platform.OS === "web") {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }

    void Linking.openURL(url).catch((error) => {
      console.warn("[AcquisitionTab] Failed to open Acquisition help:", error);
    });
  }, []);

  const handleOpenShelfHelp = useCallback(() => {
    const url =
      "https://collectionparadise.com.au/docs/cultivation/physical-displays";

    if (Platform.OS === "web") {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }

    void Linking.openURL(url).catch((error) => {
      console.warn("[ShelfTab] Failed to open Shelf help:", error);
    });
  }, []);

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colours.background }}
      edges={isWebWideNav ? ["left", "right"] : ["left", "right", "bottom"]}
    >
      <Tab.Navigator
        screenOptions={({ route }) => ({
          tabBarActiveTintColor: colours.primary,
          tabBarInactiveTintColor: colours.idleText,
          ...(isWebWideNav
            ? {
                tabBarPosition: "left" as const,
                tabBarVariant: "material" as const,
                tabBarLabelPosition: "beside-icon" as const,
                tabBarLabelStyle: {
                  fontSize: 10,
                  fontWeight: "500",
                  marginLeft: 4,
                },
                tabBarItemStyle: {
                  minHeight: 46,
                  marginHorizontal: 3,
                  marginVertical: 2,
                  borderRadius: 8,
                },
                tabBarStyle: {
                  width: WEB_SIDENAV_WIDTH,
                  minWidth: 0,
                  maxWidth: WEB_SIDENAV_WIDTH,
                  borderTopWidth: 0,
                  borderRightWidth: 0.5,
                  borderRightColor: colours.border,
                  backgroundColor: colours.panelBackground,
                  paddingTop: 4,
                  paddingBottom: 4,
                  ...(Platform.OS !== "web"
                    ? {
                        shadowOpacity: 0,
                        elevation: 0,
                      }
                    : null),
                },
              }
            : {
                tabBarLabelStyle: {
                  fontSize: 11,
                  fontWeight: "500",
                  lineHeight: 14,
                  marginBottom: Platform.OS === "web" ? 3 : 0,
                },
                tabBarItemStyle: {
                  justifyContent: "center",
                  alignItems: "center",
                  paddingBottom: Platform.OS === "web" ? 4 : 0,
                },
                tabBarStyle: {
                  borderTopWidth: 0,
                  backgroundColor: colours.panelBackground,
                  paddingBottom: Platform.OS === "web" ? 6 : 4,
                  paddingTop: 6,
                  height: Platform.OS === "web" ? 68 : 60,
                  ...(Platform.OS !== "web"
                    ? {
                        shadowColor: "#000",
                        shadowOffset: { width: 0, height: -2 },
                        shadowOpacity: 0.06,
                        shadowRadius: 4,
                        elevation: 8,
                      }
                    : null),
                },
              }),
          headerShown: true,
          headerStyle: {
            backgroundColor: colours.panelBackground,
            borderBottomWidth: 0.5,
            borderBottomColor: colours.border,
            ...(Platform.OS !== "web"
              ? {
                  elevation: 0,
                  shadowOpacity: 0,
                }
              : null),
          },
          headerLeft: () => (
            <Image
              source={require("./assets/logonew.png")}
              style={{ width: 32, height: 32, marginLeft: 16 }}
              resizeMode="contain"
            />
          ),
          headerTitleAlign: "left",
          headerTintColor: colours.text,
          tabBarIcon: ({ color, size, focused }) => {
            let iconName: keyof typeof Ionicons.glyphMap;
            switch (route.name) {
              case "Garden":
                iconName = "leaf-outline";
                break;
              case "Analysis":
                iconName = "stats-chart-outline";
                break;
              case "Cultivate":
                return (
                  <ShovelIcon
                    size={size + 2}
                    color={focused ? colours.primary : colours.idleText}
                  />
                );
              case "Targets":
                iconName = "flag-outline";
                break;
              case "TransferTargets":
                iconName = "swap-horizontal-outline";
                break;
              case "Harvest":
                iconName = "basket-outline";
                break;
              case "Shelf":
                iconName = "scan-outline";
                break;
              case "Acquisition":
                iconName = "bag-handle-outline";
                break;
              default:
                iconName = "ellipse-outline";
            }
            return (
              <Ionicons
                name={iconName}
                size={size}
                color={focused ? colours.primary : colours.idleText}
              />
            );
          },
        })}
      >
        <Tab.Screen
          name="Cultivate"
          component={CultivateScreen}
          options={{
            headerTitle: () => (
              <TabHeaderTitle title="Cultivate" subtitle="Search & filter" />
            ),
            tabBarIcon: ({ color, size }) => (
              <Shovel size={size + 2} color={color} />
            ),
          }}
        />

        <Tab.Screen
          name="Harvest"
          component={HarvestScreen}
          options={{
            headerShown: true,
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="basket-outline" size={size} color={color} />
            ),
            tabBarButton: showHarvestTab ? undefined : () => null,
            tabBarItemStyle: showHarvestTab
              ? undefined
              : { display: "none" as const, width: 0 },
          }}
        />

        <Tab.Screen
          key={`Shelf-${ephemeralTabSession}`}
          name="Shelf"
          component={ShelfScreen as any}
          listeners={{
            focus: () => {
              if (!showShelfRef.current) {
                showShelfRef.current = true;
                setShowShelfTab(true);
              }
            },
          }}
          options={({ navigation }) => ({
            headerTitle: () => (
              <TabHeaderTitle title="Shelf" subtitle="Analyze shelf photos" />
            ),
            headerRight: () => (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  marginRight: 12,
                }}
              >
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Open Shelf help"
                  onPress={handleOpenShelfHelp}
                  style={{ padding: 6 }}
                >
                  <Ionicons
                    name="help-circle-outline"
                    size={22}
                    color={colours.text}
                  />
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Close Shelf workspace"
                  onPress={() => handleCloseEphemeralWorkspace(navigation)}
                  style={{ padding: 6, marginLeft: 4 }}
                >
                  <Ionicons name="close" size={22} color={colours.text} />
                </TouchableOpacity>
              </View>
            ),
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="scan-outline" size={size} color={color} />
            ),
            tabBarButton: showShelfTab ? undefined : () => null,
            tabBarItemStyle: showShelfTab
              ? undefined
              : { display: "none" as const, width: 0 },
          })}
        />

        <Tab.Screen
          key={`Acquisition-${ephemeralTabSession}`}
          name="Acquisition"
          component={AcquisitionScreen as any}
          listeners={{
            focus: () => {
              if (!showAcquisitionRef.current) {
                showAcquisitionRef.current = true;
                setShowAcquisitionTab(true);
              }
            },
          }}
          options={({ navigation }) => ({
            headerTitle: () => (
              <TabHeaderTitle
                title="Acquisition"
                subtitle="Evaluate candidate titles"
              />
            ),
            headerRight: () => (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  marginRight: 12,
                }}
              >
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Open Acquisition settings"
                  onPress={() => navigation.setParams({ openSettings: true })}
                  style={{ padding: 6 }}
                >
                  <Ionicons
                    name="settings-outline"
                    size={22}
                    color={colours.text}
                  />
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Open Acquisition help"
                  onPress={handleOpenAcquisitionHelp}
                  style={{ padding: 6 }}
                >
                  <Ionicons
                    name="help-circle-outline"
                    size={22}
                    color={colours.text}
                  />
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Close Acquisition workspace"
                  onPress={() => handleCloseEphemeralWorkspace(navigation)}
                  style={{ padding: 6, marginLeft: 4 }}
                >
                  <Ionicons name="close" size={22} color={colours.text} />
                </TouchableOpacity>
              </View>
            ),
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="bag-handle-outline" size={size} color={color} />
            ),
            tabBarButton: showAcquisitionTab ? undefined : () => null,
            tabBarItemStyle: showAcquisitionTab
              ? undefined
              : { display: "none" as const, width: 0 },
          })}
        />

        <Tab.Screen
          name="Garden"
          component={AccountScreen}
          options={({ navigation }) => ({
            headerTitle: () => (
              <TabHeaderTitle
                title="Garden"
                subtitle="Manage your collections"
              />
            ),
            headerRight: () => (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  marginRight: 12,
                }}
              >
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Open Garden help"
                  onPress={handleOpenGardenHelp}
                  style={{ padding: 6 }}
                >
                  <Ionicons
                    name="help-circle-outline"
                    size={22}
                    color={colours.text}
                  />
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={
                    userInitials && user?.displayName
                      ? `Open settings for ${user.displayName}`
                      : "Open settings"
                  }
                  onPress={() =>
                    navigation.getParent()?.navigate("SettingsStack" as never)
                  }
                  style={{ padding: 6 }}
                >
                  {userInitials ? (
                    <View
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: 15,
                        backgroundColor: colours.primary,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Text
                        style={{
                          color: colours.background,
                          fontSize: 12,
                          fontWeight: "700",
                        }}
                      >
                        {userInitials}
                      </Text>
                    </View>
                  ) : (
                    <Ionicons
                      name="settings-outline"
                      size={24}
                      color={colours.text}
                    />
                  )}
                </TouchableOpacity>
              </View>
            ),
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="leaf-outline" size={size} color={color} />
            ),
          })}
        />

        <Tab.Screen
          name="Analysis"
          component={AnalyzeScreen}
          options={{
            headerTitle: () => (
              <TabHeaderTitle title="Analysis" subtitle="Library statistics" />
            ),
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="stats-chart-outline" size={size} color={color} />
            ),
          }}
        />

        <Tab.Screen
          name="BookClubs"
          component={BookClubsScreen}
          options={{
            headerTitle: () => (
              <TabHeaderTitle
                title="Book Clubs"
                subtitle="Schedules and assignments"
              />
            ),
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="people-outline" size={size} color={color} />
            ),
            tabBarButton: showBookClubs ? undefined : () => null,
            tabBarItemStyle: showBookClubs
              ? undefined
              : { display: "none" as const, width: 0 },
          }}
        />

        <Tab.Screen
          name="Targets"
          component={AnalysisTargetsScreen}
          options={{
            headerTitle: () => (
              <TabHeaderTitle title="Targets" subtitle="Collection goals" />
            ),
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="flag-outline" size={size} color={color} />
            ),
          }}
        />

        {/* Deliberately not linked from the tabs or splash screen; opened by route (/tabs/TransferTargets). */}
        <Tab.Screen
          name="TransferTargets"
          component={TransferTargetsScreen}
          options={{
            tabBarLabel: "Transfers",
            headerTitle: () => (
              <TabHeaderTitle title="Transfers" subtitle="Transfer planner" />
            ),
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="swap-horizontal-outline" size={size} color={color} />
            ),
            tabBarButton: () => null,
            tabBarItemStyle: { display: "none" as const, width: 0 },
          }}
        />
      </Tab.Navigator>
    </SafeAreaView>
  );
}

function AppContent() {
  const [isReady, setIsReady] = useState(false);
  const [initialState, setInitialState] = useState();
  const [endpointSelected, setEndpointSelected] = useState<boolean | null>(
    null,
  );
  const lastTrackedPageRef = useRef<string | null>(null);
  const [pendingEndpointSelectionRequest, setPendingEndpointSelectionRequest] =
    useState<EndpointSelectionRequest | null>(null);
  const { colours, theme, isLoading: themeLoading } = useTheme();
  const {
    isLoading: settingsLoading,
    hasStoredSelection,
    selectedConfig,
    updateEndpointConfig,
  } = useSettings();
  const { authInitialized } = useUser();

  const trackPageView = useCallback(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;

    const route = navigationRef.current?.getCurrentRoute();
    if (!route) return;

    const pageLocation = window.location.href;
    const pageViewKey = `${route.key}:${pageLocation}`;
    if (lastTrackedPageRef.current === pageViewKey) return;
    lastTrackedPageRef.current = pageViewKey;

    trackGooglePageView(route.name);
  }, []);

  const AppTheme = {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      background: colours.background,
      border: colours.border,
      text: colours.text,
      primary: colours.primary,
      card: colours.panelBackground,
      notification: colours.warningBackground,
    },
  };

  useEffect(() => {
    const restoreState = async () => {
      try {
        if (__DEV__ && Platform.OS !== "web") {
          await AsyncStorage.removeItem("NAVIGATION_STATE");
        }

        if (Platform.OS === "android") {
          try {
            console.log("Performing startup storage cleanup...");
            await performStartupCleanup();

            await NavigationBar.setBackgroundColorAsync(
              colours.panelBackground,
            );
            await NavigationBar.setButtonStyleAsync(
              theme === "dark" ? "light" : "dark",
            );
          } catch (cleanupError) {
            console.warn("Startup cleanup failed:", cleanupError);
          }
        }
      } catch (error) {
        console.error("Error during app startup:", error);
      } finally {
        setIsReady(true);
      }
    };

    if (!isReady && !themeLoading) {
      restoreState();
    }
  }, [isReady, themeLoading, colours.panelBackground, theme]);

  useEffect(() => {
    if (Platform.OS === "android" && isReady) {
      NavigationBar.setBackgroundColorAsync(colours.panelBackground);
      NavigationBar.setButtonStyleAsync(theme === "dark" ? "light" : "dark");
    }
  }, [theme, colours.panelBackground, isReady]);

  // NEW: Startup cleanup function
  const performStartupCleanup = async () => {
    try {
      const keys = await AsyncStorage.getAllKeys();
      const totalKeys = keys.length;

      console.log(`Found ${totalKeys} AsyncStorage keys`);

      // If we have too many keys, it might indicate storage bloat
      if (totalKeys > 1000) {
        console.log("High key count detected, performing cleanup...");

        // Remove any orphaned or temporary keys
        const keysToRemove = keys.filter(
          (key) =>
            key.includes("temp_") ||
            key.includes("_temp") ||
            key.includes("cache_") ||
            (key.includes("library-lookup-crops-") &&
              key.includes("_chunk_") &&
              !keys.includes(
                key.substring(0, key.lastIndexOf("_chunk_")) + "_chunks",
              )),
        );

        for (const key of keysToRemove.slice(0, 100)) {
          // Limit to 100 keys per startup
          try {
            await AsyncStorage.removeItem(key);
          } catch (error) {
            console.warn(`Error removing key ${key}:`, error);
          }
        }

        console.log(`Cleaned up ${keysToRemove.length} keys during startup`);
      }
    } catch (error) {
      console.error("Error during startup cleanup:", error);
    }
  };

  const handleEndpointSelectionRequest = useCallback(
    (request: EndpointSelectionRequest) => {
      setPendingEndpointSelectionRequest(request);
      setEndpointSelected(false);
    },
    [],
  );

  useEffect(() => {
    if (!endpointSelected || !pendingEndpointSelectionRequest?.target) return;

    let cancelled = false;
    let attempts = 0;
    const target = pendingEndpointSelectionRequest.target;

    const replayPendingIntent = () => {
      if (cancelled) return;

      if (!navigationRef.current?.isReady?.()) {
        attempts += 1;
        if (attempts > 20) {
          setPendingEndpointSelectionRequest(null);
          return;
        }
        setTimeout(replayPendingIntent, 100);
        return;
      }

      if (target.screen === "Harvest") {
        navigationRef.current?.navigate("MainTabs", {
          screen: "Harvest",
          params: target.params,
        });
      } else {
        navigationRef.current?.navigate("MainTabs", { screen: "Cultivate" });
      }
      setPendingEndpointSelectionRequest(null);
    };

    const timeoutId = setTimeout(replayPendingIntent, 120);

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [endpointSelected, pendingEndpointSelectionRequest]);

  // Handle endpoint selection completion
  const handleEndpointSelected = useCallback(() => {
    setEndpointSelected(true);
  }, []);

  // Don't render until navigation state, theme, and settings are ready
  if (
    !isReady ||
    themeLoading ||
    (settingsLoading && !selectedConfig.apiUrl) ||
    !authInitialized
  ) {
    return null;
  }

  // With no stored selection (e.g. first launch) the guard replaces the app.
  // Explicit requests (e.g. post-sign-in) overlay the mounted app instead, so
  // navigation state and endpoint-change cleanup are preserved.
  if (
    endpointSelected !== true &&
    hasStoredSelection === false &&
    pendingEndpointSelectionRequest === null
  ) {
    return (
      <>
        <StandaloneEndpointChangeHandler />
        <EndpointSelectionGuard
          onEndpointSelected={handleEndpointSelected}
          contactInfo="support@collectionparadise.com.au"
          bypassStoredSelectionCheck={false}
        />
      </>
    );
  }

  const showEndpointSelectionOverlay = endpointSelected === false;

  return (
    <GardenProvider>
      <CropProvider>
        <EndpointSelectionRequestBridge
          onRequest={handleEndpointSelectionRequest}
        />
        <GardenSwitchCropResetBridge />
        <EndpointChangeHandler />
        <SavedCropsProvider>
          <SaveCropPreferencesProvider>
            <SearchPreferencesProvider>
              <ExportPreferencesProvider>
                <StatusBar
                  style={theme === "dark" ? "light" : "dark"}
                  backgroundColor={colours.background}
                  translucent={false}
                />
                <NavigationContainer
                  ref={navigationRef}
                  linking={linking}
                  theme={AppTheme}
                  initialState={initialState}
                  onReady={trackPageView}
                  onStateChange={(state) => {
                    trackPageView();
                    if (!__DEV__) {
                      AsyncStorage.setItem(
                        "NAVIGATION_STATE",
                        JSON.stringify(state),
                      );
                    }
                  }}
                >
                  <Stack.Navigator
                    screenOptions={{
                      cardStyle: {
                        flex: 1,
                        backgroundColor: colours.background,
                      },
                      headerStyle: {
                        backgroundColor: colours.panelBackground,
                        borderBottomWidth: 0.5,
                        borderBottomColor: colours.border,
                        ...(Platform.OS !== "web"
                          ? {
                              elevation: 0,
                            }
                          : null),
                      },
                      headerTitleStyle: {
                        fontSize: 18,
                        fontWeight: "600",
                        color: colours.text,
                      },
                      headerTintColor: colours.text,
                      headerStatusBarHeight: 0, // Let SafeAreaView handle the status bar
                    }}
                    initialRouteName="Splash"
                  >
                    <Stack.Screen
                      name="Splash"
                      component={SplashScreen}
                      options={{ headerShown: false }}
                    />
                    <Stack.Screen
                      name="Visualise"
                      component={CropVisualiser}
                      options={{ headerShown: true }}
                    />
                    <Stack.Screen
                      name="MainTabs"
                      component={TabNavigator}
                      options={{
                        headerShown: false,
                        gestureEnabled: false,
                      }}
                    />
                    <Stack.Screen
                      name="Login"
                      component={LoginScreen}
                      options={{
                        headerShown: false,
                        gestureEnabled: false,
                      }}
                    />
                    <Stack.Screen
                      name="Privacy"
                      component={PrivacyPolicyScreen}
                      options={{ headerTitle: "Privacy Policy" }}
                    />
                    <Stack.Screen
                      name="SettingsStack"
                      component={SettingsScreen}
                      options={{
                        headerShown: false,
                        presentation: "modal",
                        cardStyle: { backgroundColor: "transparent" },
                      }}
                    />
                    <Stack.Screen
                      name="Support"
                      component={SupportScreen}
                      options={{ headerTitle: "Support" }}
                    />
                    <Stack.Screen
                      name="SocialTileScreen"
                      component={SocialTileScreen}
                      options={{
                        headerShown: false,
                        gestureEnabled: false,
                      }}
                    />
                    <Stack.Screen
                      name="HarvestDev"
                      component={HarvestScreen_DEV}
                      options={{ headerTitle: "Harvest Dev" }}
                    />
                    <Stack.Screen
                      name="ExportScreen"
                      component={ExportScreen}
                      options={{ headerShown: false }}
                    />
                    <Stack.Screen
                      name="ShareScreen"
                      component={ShareScreen}
                      options={{ headerShown: false }}
                    />
                  </Stack.Navigator>
                </NavigationContainer>
                <Modal
                  visible={showEndpointSelectionOverlay}
                  animationType="none"
                  onRequestClose={() => undefined}
                >
                  {showEndpointSelectionOverlay && (
                    <EndpointSelectionGuard
                      onEndpointSelected={handleEndpointSelected}
                      contactInfo="support@collectionparadise.com.au"
                      bypassStoredSelectionCheck
                    />
                  )}
                </Modal>
              </ExportPreferencesProvider>
            </SearchPreferencesProvider>
          </SaveCropPreferencesProvider>
        </SavedCropsProvider>
      </CropProvider>
    </GardenProvider>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({
    "GothamRounded-Book": require("./assets/fonts/gothamrnd_book.otf"),
    "GothamRounded-BookItalic": require("./assets/fonts/gothamrnd_bookitalic.otf"),
    "GothamRounded-Light": require("./assets/fonts/gothamrnd_light.otf"),
    "GothamRounded-LightItalic": require("./assets/fonts/gothamrnd_lightitalic.otf"),
    "GothamRounded-Medium": require("./assets/fonts/gothamrnd_medium.otf"),
    "GothamRounded-MediumItalic": require("./assets/fonts/gothamrnd_mediumitalic.otf"),
    "GothamRounded-Bold": require("./assets/fonts/gothamrnd_bold.otf"),
    "GothamRounded-BoldItalic": require("./assets/fonts/gothamrnd_bolditalic.otf"),
    Roboto_400Regular,
    Roboto_400Regular_Italic,
    Roboto_500Medium,
    Roboto_700Bold,
  });

  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <UserProvider>
          <ThemeProvider>
            <AppContent />
          </ThemeProvider>
        </UserProvider>
      </SettingsProvider>
    </SafeAreaProvider>
  );
}
