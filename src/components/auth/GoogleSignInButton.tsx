import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import * as Google from "expo-auth-session/providers/google";
import { makeRedirectUri } from "expo-auth-session";
import { useTheme } from "../../context/ThemeContext";
import { useUser } from "../../context/UserContext";
import {
  AUTH_FIREBASE_CONFIG,
  AUTH_GOOGLE_CLIENT_IDS,
  validateGoogleClientIdsForFirebaseProject,
} from "../../config/authConfig";
import { resolveGoogleTokensFromNativePrompt } from "../../api/googleAuthNative";
import { buildIosGoogleRedirectUri } from "../../context/EndpointSettings";

interface GoogleSignInButtonProps {
  onSuccess: () => void;
  disabled?: boolean;
}

const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({
  onSuccess,
  disabled = false,
}) => {
  const { colours } = useTheme();
  const { loginWithGoogle } = useUser();
  const [isLoading, setIsLoading] = useState(false);

  const isWeb = Platform.OS === "web";
  const isIos = Platform.OS === "ios";
  const clientIds = AUTH_GOOGLE_CLIENT_IDS;
  const iosRedirectUri = buildIosGoogleRedirectUri(clientIds.iosClientId);
  const androidRedirectUri = buildIosGoogleRedirectUri(
    clientIds.androidClientId,
  );
  const nativeRedirectUri = isIos
    ? iosRedirectUri || makeRedirectUri({ scheme: "librarylookup" })
    : androidRedirectUri || makeRedirectUri({ scheme: "librarylookup" });
  const [request, , promptAsync] = Google.useIdTokenAuthRequest(
    isWeb
      ? { webClientId: clientIds.webClientId ?? "" }
      : {
          webClientId: clientIds.webClientId,
          iosClientId: clientIds.iosClientId,
          androidClientId: clientIds.androidClientId,
          redirectUri: nativeRedirectUri,
        },
  );

  const handlePress = async () => {
    setIsLoading(true);
    try {
      if (isWeb) {
        await loginWithGoogle(undefined, { skipDirectorySync: true });
        onSuccess();
        return;
      }

      if (isIos && (!clientIds.iosClientId || !iosRedirectUri)) {
        throw new Error(
          "Google OAuth iOS configuration is incomplete. Set a valid global iOS client ID.",
        );
      }

      if (!request) {
        throw new Error(
          "Google OAuth is not configured yet. Set the Google client IDs before trying again.",
        );
      }

      const platformsToValidate = isIos
        ? (["web", "iOS"] as const)
        : (["web", "Android"] as const);
      const configIssues = validateGoogleClientIdsForFirebaseProject(
        AUTH_FIREBASE_CONFIG,
        clientIds,
        platformsToValidate,
      );
      if (configIssues.length > 0) {
        throw new Error(
          `Google OAuth configuration mismatch: ${configIssues.join(" ")}`,
        );
      }

      const response = await promptAsync();
      const { idToken, accessToken } =
        await resolveGoogleTokensFromNativePrompt({
          response,
          clientId: isIos ? clientIds.iosClientId : clientIds.androidClientId,
          redirectUri: nativeRedirectUri,
          codeVerifier: (request as { codeVerifier?: string }).codeVerifier,
        });

      await loginWithGoogle(
        { idToken, accessToken },
        { skipDirectorySync: true },
      );
      onSuccess();
    } catch (error) {
      Alert.alert(
        "Google sign-in",
        error instanceof Error ? error.message : "Google sign-in failed.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const isDisabled = disabled || isLoading || (!isWeb && !request);

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel="Continue with Google"
      accessibilityState={{ disabled: isDisabled, busy: isLoading }}
      activeOpacity={0.75}
      disabled={isDisabled}
      onPress={handlePress}
      style={[
        styles.button,
        {
          backgroundColor: colours.panelBackground,
          borderColor: colours.border,
        },
        isDisabled && styles.disabled,
      ]}
    >
      {isLoading ? (
        <ActivityIndicator color={colours.text} size="small" />
      ) : (
        <View style={styles.content}>
          <Image
            accessibilityIgnoresInvertColors
            source={require("../../../assets/google-g.png")}
            style={styles.logo}
          />
          <Text style={[styles.label, { color: colours.text }]}>Google</Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  logo: {
    width: 18,
    height: 18,
    resizeMode: "contain",
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
  },
  disabled: {
    opacity: 0.55,
  },
});

export default GoogleSignInButton;
