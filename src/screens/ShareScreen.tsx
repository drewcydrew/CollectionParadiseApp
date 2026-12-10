import React, { useState, useEffect } from "react";
import {
  Platform,
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRoute, useNavigation, RouteProp } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { useCrop } from "../context/crop/CropContext";
import { useSettings } from "../context/EndpointSettings";
import { fetchGardenById } from "../api/gardens";
import { fetchCropsFromDatabase } from "../api/cropdata";
import { RootStackParamList } from "../types/types";
import { lightColours } from "../styles/colours";

type ShareScreenRouteProp = RouteProp<RootStackParamList, "ShareScreen">;
type ShareScreenNavigationProp = StackNavigationProp<RootStackParamList>;

const ShareScreen: React.FC = () => {
  const route = useRoute<ShareScreenRouteProp>();
  const navigation = useNavigation<ShareScreenNavigationProp>();
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const cropCtx = useCrop();

  const { gardenId, cropId } = route.params;
  const { serverlessUrl } = useSettings();

  const [isOpening, setIsOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gardenName, setGardenName] = useState<string | null>(null);
  const [cropName, setCropName] = useState<string | null>(null);
  const [isLoadingInfo, setIsLoadingInfo] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const fetchInfo = async () => {
      setIsLoadingInfo(true);
      const [gardenResult, cropsResult] = await Promise.allSettled([
        fetchGardenById(serverlessUrl, gardenId, false),
        fetchCropsFromDatabase(serverlessUrl, false, gardenId),
      ]);
      if (cancelled) return;
      if (gardenResult.status === "fulfilled" && gardenResult.value?.name) {
        setGardenName(gardenResult.value.name);
      }
      if (cropsResult.status === "fulfilled") {
        const match = (cropsResult.value as any[]).find(
          (c: any) => c.crop_id === cropId,
        );
        if (match?.name) setCropName(match.name);
      }
      setIsLoadingInfo(false);
    };
    fetchInfo();
    return () => {
      cancelled = true;
    };
  }, [gardenId, cropId, serverlessUrl]);

  const handleCancel = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate("MainTabs", { screen: "Garden" } as any);
    }
  };

  const handleOpen = async () => {
    setIsOpening(true);
    setError(null);
    try {
      const resolved = await cropCtx.loadCropWithRemoteFallback(
        cropId,
        gardenId,
      );
      if (!resolved) {
        setError(
          "This crop could not be found. It may have been removed or you may not have access.",
        );
        setIsOpening(false);
        return;
      }
      // Navigate to Harvest tab with only cropId — no gardenId in params.
      // The garden was already switched inside loadCropWithRemoteFallback,
      // and the crop is already loaded in context, so HarvestScreen skips
      // the reload via its same-crop guard.
      navigation.navigate("MainTabs", {
        screen: "Harvest",
        params: { cropId },
      } as any);
    } catch (err: any) {
      setError(
        err?.message ?? "Something went wrong opening this crop. Please retry.",
      );
      setIsOpening(false);
    }
  };

  const handleRetry = () => {
    setError(null);
    handleOpen();
  };

  return (
    <SafeAreaView
      style={themedStyles.container}
      edges={["top", "bottom", "left", "right"]}
    >
      <View style={themedStyles.content}>
        <View style={themedStyles.card}>
          {/* Header */}
          <View style={themedStyles.header}>
            <View style={themedStyles.iconContainer}>
              <Ionicons name="share-social-outline" size={28} color="#fff" />
            </View>
            <Text style={themedStyles.title}>Shared Crop</Text>
            <Text style={themedStyles.subtitle}>
              Someone has shared a crop with you
            </Text>
          </View>

          {/* Info rows */}
          <View style={themedStyles.infoBlock}>
            <View style={themedStyles.infoRow}>
              <Ionicons
                name="layers-outline"
                size={16}
                color={colours.idleText}
              />
              <Text style={themedStyles.infoLabel}>Crop</Text>
              {isLoadingInfo ? (
                <ActivityIndicator
                  size="small"
                  color={colours.idleText}
                  style={{ marginLeft: 4 }}
                />
              ) : (
                <Text style={themedStyles.infoValue} numberOfLines={1}>
                  {cropName ?? cropId}
                </Text>
              )}
            </View>
            <View style={themedStyles.infoRow}>
              <Ionicons name="map-outline" size={16} color={colours.idleText} />
              <Text style={themedStyles.infoLabel}>Garden</Text>
              {isLoadingInfo ? (
                <ActivityIndicator
                  size="small"
                  color={colours.idleText}
                  style={{ marginLeft: 4 }}
                />
              ) : (
                <Text style={themedStyles.infoValue} numberOfLines={1}>
                  {gardenName ?? gardenId}
                </Text>
              )}
            </View>
          </View>

          {/* Error message */}
          {error ? (
            <View style={themedStyles.errorBox}>
              <Ionicons
                name="warning-outline"
                size={18}
                color={colours.warning}
                style={{ marginRight: 8 }}
              />
              <Text style={themedStyles.errorText}>{error}</Text>
            </View>
          ) : null}

          {/* Loading state */}
          {isOpening ? (
            <View style={themedStyles.loadingContainer}>
              <ActivityIndicator size="large" color={colours.primary} />
              <Text style={themedStyles.loadingText}>Opening crop…</Text>
            </View>
          ) : (
            <View style={themedStyles.buttonRow}>
              <TouchableOpacity
                style={[themedStyles.button, themedStyles.cancelButton]}
                onPress={handleCancel}
              >
                <Text style={themedStyles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  themedStyles.button,
                  error ? themedStyles.retryButton : themedStyles.openButton,
                ]}
                onPress={error ? handleRetry : handleOpen}
              >
                <Ionicons
                  name={error ? "refresh-outline" : "open-outline"}
                  size={18}
                  color="#fff"
                  style={{ marginRight: 6 }}
                />
                <Text style={themedStyles.openButtonText}>
                  {error ? "Retry" : "Open Crop"}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colours.background,
    },
    content: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: 24,
    },
    card: {
      width: "100%",
      maxWidth: 440,
      backgroundColor: colours.panelBackground,
      borderRadius: 16,
      padding: 28,
      borderWidth: 1,
      borderColor: colours.border,
      ...(Platform.OS === "web"
        ? {
            boxShadow: "0 4px 8px rgba(0, 0, 0, 0.15)",
          }
        : {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.15,
            shadowRadius: 8,
          }),
      elevation: 6,
    },
    header: {
      alignItems: "center",
      marginBottom: 24,
    },
    iconContainer: {
      width: 60,
      height: 60,
      borderRadius: 30,
      backgroundColor: colours.primary,
      justifyContent: "center",
      alignItems: "center",
      marginBottom: 14,
    },
    title: {
      fontSize: 22,
      fontWeight: "700",
      color: colours.text,
      textAlign: "center",
      marginBottom: 6,
    },
    subtitle: {
      fontSize: 14,
      color: colours.idleText,
      textAlign: "center",
      lineHeight: 20,
    },
    infoBlock: {
      gap: 10,
      marginBottom: 24,
      paddingVertical: 16,
      borderTopWidth: 1,
      borderBottomWidth: 1,
      borderColor: colours.border,
    },
    infoRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    infoLabel: {
      fontSize: 13,
      fontWeight: "600",
      color: colours.idleText,
      width: 50,
    },
    infoValue: {
      flex: 1,
      fontSize: 13,
      color: colours.text,
      fontWeight: "500",
    },
    errorBox: {
      flexDirection: "row",
      alignItems: "flex-start",
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.warning,
      borderRadius: 8,
      padding: 12,
      marginBottom: 20,
    },
    errorText: {
      flex: 1,
      fontSize: 13,
      color: colours.warning,
      lineHeight: 18,
    },
    loadingContainer: {
      alignItems: "center",
      paddingVertical: 20,
      gap: 14,
    },
    loadingText: {
      fontSize: 15,
      color: colours.text,
      fontWeight: "500",
    },
    buttonRow: {
      flexDirection: "row",
      gap: 12,
    },
    button: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 13,
      borderRadius: 8,
      minHeight: 46,
    },
    cancelButton: {
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
    },
    cancelButtonText: {
      fontSize: 15,
      fontWeight: "600",
      color: colours.text,
    },
    openButton: {
      backgroundColor: colours.primary,
    },
    retryButton: {
      backgroundColor: colours.secondary,
    },
    openButtonText: {
      fontSize: 15,
      fontWeight: "700",
      color: "#fff",
    },
  });

export default ShareScreen;
