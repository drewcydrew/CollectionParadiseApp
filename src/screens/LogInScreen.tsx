import React, { useState, useCallback } from "react";
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
  useWindowDimensions,
} from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import { RootStackParamList } from "../types/types";
import { useTheme } from "../context/ThemeContext";
import { useUser } from "../context/UserContext";
import { useSettings } from "../context/EndpointSettings";
import AuthForm, { AuthFormStep } from "../components/auth/AuthForm";
// import GuestCodePrompt from "../components/auth/GuestCodePrompt";

type LoginScreenNavigationProp = StackNavigationProp<
  RootStackParamList,
  "Login"
>;

const LoginScreen = () => {
  const navigation = useNavigation<LoginScreenNavigationProp>();
  const { colours } = useTheme();
  const { requestEndpointSelection } = useSettings();
  const {
    login,
    register,
    resetPassword,
    authError,
    directorySyncWarning,
    clearAuthError,
    clearDirectorySyncWarning,
    isLoading,
  } = useUser();

  // const [showGuestPrompt, setShowGuestPrompt] = useState(false);
  const [step, setStep] = useState<AuthFormStep>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Local validation error (separate from server authError)
  const [localError, setLocalError] = useState<string | null>(null);
  const [forgotPasswordMessage, setForgotPasswordMessage] = useState<
    string | null
  >(null);

  useFocusEffect(
    useCallback(() => {
      // Ensure password fields are cleared whenever the login screen is shown.
      setPassword("");
      setConfirmPassword("");
      return undefined;
    }, []),
  );

  const goToApp = useCallback(() => {
    navigation.navigate({
      name: "MainTabs" as const,
      params: { screen: "Cultivate" as const },
    });
  }, [navigation]);

  // App replays navigation to Cultivate once a tenancy has been chosen, so the
  // main tabs don't mount (and fetch) before the tenant is known.
  const continueToTenancySelection = useCallback(() => {
    requestEndpointSelection({
      reason: "post-sign-in",
      target: { screen: "Cultivate" },
    });
  }, [requestEndpointSelection]);

  const clearStepMessages = () => {
    setLocalError(null);
    setForgotPasswordMessage(null);
    clearAuthError();
    clearDirectorySyncWarning();
  };

  const isEmailValid = (value: string) => /\S+@\S+\.\S+/.test(value.trim());

  const handleGoToRegister = () => {
    clearStepMessages();
    setPassword("");
    setConfirmPassword("");
    setDisplayName("");
    setStep("register");
  };

  const handleSignIn = async () => {
    clearStepMessages();
    if (!email.trim()) {
      setLocalError("Please enter your email address.");
      return;
    }
    if (!password) {
      setLocalError("Please enter your password.");
      return;
    }
    try {
      await login(email.trim(), password, { skipDirectorySync: true });
      continueToTenancySelection();
    } catch {
      // authError is set by UserContext
    }
  };

  const handleForgotPassword = async () => {
    clearStepMessages();
    if (!isEmailValid(email)) {
      setLocalError("Enter a valid email address first.");
      return;
    }

    try {
      await resetPassword(email.trim());
      setForgotPasswordMessage(
        "If an account exists for that address, a password reset email will be sent.",
      );
    } catch {
      // authError is set by UserContext
    }
  };

  const handleRegister = async () => {
    clearStepMessages();
    if (!displayName.trim()) {
      setLocalError("Please enter a display name.");
      return;
    }
    if (!isEmailValid(email)) {
      setLocalError("Please enter a valid email address.");
      return;
    }
    if (!password) {
      setLocalError("Please enter a password.");
      return;
    }
    if (password !== confirmPassword) {
      setLocalError("Passwords do not match.");
      return;
    }
    try {
      await register(email.trim(), password, displayName.trim(), {
        skipDirectorySync: true,
      });
      continueToTenancySelection();
    } catch {
      // authError is set by UserContext
    }
  };

  const passwordMismatch =
    step === "register" &&
    confirmPassword.length > 0 &&
    password !== confirmPassword;
  const errorMessage = localError || authError;
  const themedStyles = styles(colours);
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === "web" && width >= 760;

  return (
    <KeyboardAvoidingView
      style={themedStyles.flex}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={[
          themedStyles.scrollContent,
          isWideWeb && themedStyles.wideScrollContent,
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[themedStyles.shell, isWideWeb && themedStyles.wideShell]}>
          <View
            style={[themedStyles.intro, isWideWeb && themedStyles.wideIntro]}
          >
            <Image
              source={require("../../assets/logonew.png")}
              style={themedStyles.logo}
              resizeMode="contain"
            />
            <Text style={themedStyles.appName}>Collection Paradise</Text>
            <Text style={themedStyles.title}>
              {step === "signin" ? "Welcome back" : "Create your account"}
            </Text>
            <Text style={themedStyles.tagline}>
              Sign in to sync, share, and manage your collections across
              devices.
            </Text>
          </View>

          <View style={themedStyles.formPanel}>
            <AuthForm
              step={step}
              email={email}
              password={password}
              displayName={displayName}
              confirmPassword={confirmPassword}
              errorMessage={errorMessage}
              warningMessage={directorySyncWarning}
              infoMessage={forgotPasswordMessage}
              isBusy={isLoading}
              onEmailChange={setEmail}
              onPasswordChange={setPassword}
              onDisplayNameChange={setDisplayName}
              onConfirmPasswordChange={setConfirmPassword}
              onSubmit={step === "signin" ? handleSignIn : handleRegister}
              onForgotPassword={handleForgotPassword}
              onShowRegister={handleGoToRegister}
              onShowSignIn={() => {
                clearStepMessages();
                setPassword("");
                setConfirmPassword("");
                setStep("signin");
              }}
              onGoogleSuccess={continueToTenancySelection}
            />

            {/* Guest access disabled: an account is required. Restore to re-enable.
            <View style={themedStyles.guestSection}>
              <TouchableOpacity
                accessibilityRole="button"
                style={themedStyles.guestButton}
                onPress={() => setShowGuestPrompt(true)}
                activeOpacity={0.7}
              >
                <Text style={themedStyles.guestText}>Continue as guest</Text>
              </TouchableOpacity>
              <Text style={themedStyles.guestHint}>
                Requires a guest code. Use the app locally without syncing or
                sharing online.
              </Text>
            </View>
            <GuestCodePrompt
              visible={showGuestPrompt}
              onCancel={() => setShowGuestPrompt(false)}
              onSuccess={() => {
                setShowGuestPrompt(false);
                goToApp();
              }}
            />
            */}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = (colours: ReturnType<typeof useTheme>["colours"]) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: colours.background },
    scrollContent: {
      flexGrow: 1,
      justifyContent: "center",
      paddingHorizontal: 16,
      paddingVertical: 28,
      alignItems: "center",
    },
    wideScrollContent: { paddingHorizontal: 40, paddingVertical: 48 },
    shell: { width: "100%", maxWidth: 460 },
    wideShell: {
      maxWidth: 880,
      flexDirection: "row",
      alignItems: "center",
      gap: 64,
    },
    intro: { alignItems: "center", marginBottom: 22 },
    wideIntro: { flex: 1, alignItems: "flex-start", marginBottom: 0 },
    logo: { width: 54, height: 54, marginBottom: 14 },
    appName: {
      fontSize: 18,
      fontWeight: "700",
      color: colours.text,
      marginBottom: 26,
    },
    title: {
      fontSize: 28,
      lineHeight: 34,
      fontWeight: "700",
      color: colours.text,
      marginBottom: 10,
    },
    tagline: {
      fontSize: 14,
      lineHeight: 21,
      color: colours.textSecondary,
      textAlign: "center",
      maxWidth: 360,
    },
    formPanel: {
      width: "100%",
      maxWidth: 420,
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 12,
      padding: 22,
    },
    guestSection: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colours.border,
      marginTop: 18,
      paddingTop: 14,
      alignItems: "center",
    },
    guestButton: { paddingVertical: 6, paddingHorizontal: 8 },
    guestText: {
      color: colours.primary,
      fontSize: 14,
      fontWeight: "700",
      textAlign: "center",
    },
    guestHint: {
      fontSize: 12,
      color: colours.textSecondary,
      textAlign: "center",
      marginTop: 2,
      lineHeight: 17,
    },
  });

export default LoginScreen;
