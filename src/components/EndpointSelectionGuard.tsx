import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { useUser } from "../context/UserContext";
import { useSettings } from "../context/EndpointSettings";
import AuthForm from "./auth/AuthForm";
import TenantSelectionPanel from "./auth/TenantSelectionPanel";

interface EndpointSelectionGuardProps {
  onEndpointSelected: () => void;
  contactInfo?: string;
  bypassStoredSelectionCheck?: boolean;
}

type AuthStep = "signin" | "register";

const EndpointSelectionGuard: React.FC<EndpointSelectionGuardProps> = ({
  onEndpointSelected,
  contactInfo = "support@collectionparadise.com.au",
  bypassStoredSelectionCheck = false,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const {
    availableConfigs,
    updateEndpointConfig,
    enrollTenantWithAccessCode,
    settingsLoadError,
    reloadSettings,
    isTenantListLoading,
    tenantsLoadedForUid,
  } = useSettings();
  const {
    user,
    login,
    register,
    resetPassword,
    authError,
    directorySyncWarning,
    isLoading: isAuthLoading,
    clearAuthError,
    clearDirectorySyncWarning,
  } = useUser();

  const [authStep, setAuthStep] = useState<AuthStep>("signin");
  const [selectedEndpoint, setSelectedEndpoint] = useState<string>("");
  const [password, setPassword] = useState("");
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [passwordError, setPasswordError] = useState(false);
  const [email, setEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [forgotPasswordMessage, setForgotPasswordMessage] = useState<
    string | null
  >(null);
  const [accessCode, setAccessCode] = useState("");
  const [accessCodeMessage, setAccessCodeMessage] = useState<string | null>(
    null,
  );
  const [accessCodeMessageType, setAccessCodeMessageType] = useState<
    "success" | "error" | null
  >(null);
  const [isEnrollingTenant, setIsEnrollingTenant] = useState(false);
  const [isRetryingSettings, setIsRetryingSettings] = useState(false);

  const clearStepMessages = () => {
    setLocalError(null);
    setForgotPasswordMessage(null);
    clearAuthError();
    clearDirectorySyncWarning();
  };

  const isEmailValid = (value: string) => /\S+@\S+\.\S+/.test(value.trim());

  const handleRetrySettings = async () => {
    setIsRetryingSettings(true);
    try {
      await reloadSettings();
      setLocalError(null);
    } catch (error) {
      setLocalError(
        error instanceof Error
          ? error.message
          : "Unable to reload library services.",
      );
    } finally {
      setIsRetryingSettings(false);
    }
  };

  const handleGoToRegister = () => {
    clearStepMessages();
    setAuthStep("register");
    setLoginPassword("");
    setConfirmPassword("");
    setDisplayName("");
  };

  const handleGoToSignIn = () => {
    clearStepMessages();
    setAuthStep("signin");
    setLoginPassword("");
    setConfirmPassword("");
    setDisplayName("");
  };

  const handleSignIn = async () => {
    clearStepMessages();
    if (!email.trim()) {
      setLocalError("Please enter your email address.");
      return;
    }
    if (!loginPassword) {
      setLocalError("Please enter your password.");
      return;
    }

    try {
      await login(email.trim(), loginPassword, { skipDirectorySync: true });
    } catch {
      // Error is surfaced via authError.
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
      // Error is surfaced via authError.
    }
  };

  const handleRegister = async () => {
    clearStepMessages();
    if (!displayName.trim()) {
      setLocalError("Please enter your display name.");
      return;
    }
    if (!isEmailValid(email)) {
      setLocalError("Please enter a valid email address.");
      return;
    }
    if (!loginPassword) {
      setLocalError("Please enter a password.");
      return;
    }
    if (loginPassword !== confirmPassword) {
      setLocalError("Passwords do not match.");
      return;
    }

    try {
      await register(email.trim(), loginPassword, displayName.trim(), {
        skipDirectorySync: true,
      });
    } catch {
      // Error is surfaced via authError.
    }
  };

  const handleAccessCodeEnroll = async () => {
    const trimmedCode = accessCode.trim();
    if (!trimmedCode) {
      setAccessCodeMessageType("error");
      setAccessCodeMessage("Please enter an access code.");
      return;
    }

    setIsEnrollingTenant(true);
    setAccessCodeMessage(null);
    setAccessCodeMessageType(null);

    try {
      const result = await enrollTenantWithAccessCode(trimmedCode);
      setAccessCodeMessage(result.message);
      setAccessCodeMessageType(result.success ? "success" : "error");

      if (result.success) {
        setAccessCode("");
      }
    } catch (error) {
      setAccessCodeMessageType("error");
      setAccessCodeMessage(
        error instanceof Error
          ? error.message
          : "Unable to enroll in that tenant.",
      );
    } finally {
      setIsEnrollingTenant(false);
    }
  };

  const proceedWithEndpoint = async (
    endpointLabel: string,
    password?: string,
  ) => {
    setIsAuthenticating(true);
    try {
      // Directory sync is handled (non-blocking) inside updateEndpointConfig.
      await updateEndpointConfig(endpointLabel, password);
      onEndpointSelected();
    } catch (error: any) {
      if (error.message === "Invalid password") {
        setPasswordError(true);
      } else {
        Alert.alert(
          "Configuration Error",
          "Failed to configure the selected library service. Please try again.",
        );
      }
    } finally {
      setIsAuthenticating(false);
    }
  };

  const shouldShowAuthPhase = !bypassStoredSelectionCheck && !user;
  const isBusy = isAuthenticating || isAuthLoading;
  const isTenantListPending =
    !!user &&
    (isTenantListLoading || tenantsLoadedForUid !== user.userId);
  const passwordMismatch =
    authStep === "register" &&
    confirmPassword.length > 0 &&
    loginPassword !== confirmPassword;
  const errorMessage = localError || authError;

  if (shouldShowAuthPhase) {
    return (
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={themedStyles.container}
      >
        <ScrollView
          style={themedStyles.scrollFlex}
          contentContainerStyle={themedStyles.sharedFlowContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={themedStyles.sharedFlowIntro}>
            <Ionicons name="leaf-outline" size={36} color={colours.primary} />
            <Text style={themedStyles.sharedFlowTitle}>
              {authStep === "signin" ? "Welcome" : "Create your account"}
            </Text>
            <Text style={themedStyles.sharedFlowDescription}>
              Sign in to sync and share your collections.
            </Text>
          </View>

          {settingsLoadError && (
            <View
              accessibilityRole="alert"
              style={themedStyles.errorBanner}
            >
              <Ionicons
                name="alert-circle-outline"
                size={16}
                color={colours.background}
              />
              <Text style={themedStyles.errorText}>{settingsLoadError}</Text>
              <TouchableOpacity
                disabled={isRetryingSettings}
                onPress={() => void handleRetrySettings()}
              >
                <Text style={themedStyles.retryText}>
                  {isRetryingSettings ? "Retrying..." : "Retry"}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={themedStyles.sharedFlowPanel}>
            <AuthForm
              step={authStep}
              email={email}
              password={loginPassword}
              displayName={displayName}
              confirmPassword={confirmPassword}
              errorMessage={errorMessage}
              warningMessage={directorySyncWarning}
              infoMessage={forgotPasswordMessage}
              isBusy={isBusy}
              onEmailChange={setEmail}
              onPasswordChange={setLoginPassword}
              onDisplayNameChange={setDisplayName}
              onConfirmPasswordChange={setConfirmPassword}
              onSubmit={authStep === "signin" ? handleSignIn : handleRegister}
              onForgotPassword={handleForgotPassword}
              onShowRegister={handleGoToRegister}
              onShowSignIn={handleGoToSignIn}
              onGoogleSuccess={clearStepMessages}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={themedStyles.container}
    >
      <ScrollView
        style={themedStyles.scrollFlex}
        contentContainerStyle={themedStyles.sharedFlowContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={themedStyles.sharedTenantPanel}>
          {settingsLoadError && (
            <View
              accessibilityRole="alert"
              style={themedStyles.errorBanner}
            >
              <Ionicons
                name="alert-circle-outline"
                size={16}
                color={colours.background}
              />
              <Text style={themedStyles.errorText}>{settingsLoadError}</Text>
              <TouchableOpacity
                disabled={isRetryingSettings}
                onPress={() => void handleRetrySettings()}
              >
                <Text style={themedStyles.retryText}>
                  {isRetryingSettings ? "Retrying..." : "Retry"}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          <TenantSelectionPanel
            availableConfigs={availableConfigs}
            isLoadingServices={isRetryingSettings || isTenantListPending}
            selectedTenantLabel={selectedEndpoint || null}
            tenantPassword={password}
            tenantError={passwordError ? "Incorrect tenancy password." : null}
            isSavingTenant={isAuthenticating}
            accessCode={accessCode}
            accessCodeMessage={accessCodeMessage}
            accessCodeMessageType={accessCodeMessageType}
            isEnrollingTenant={isEnrollingTenant}
            showCancelButton={false}
            onTenantSelect={(tenantLabel) => {
              setSelectedEndpoint(tenantLabel);
              setPassword("");
              setPasswordError(false);
            }}
            onTenantPasswordChange={(text) => {
              setPassword(text);
              setPasswordError(false);
            }}
            onContinue={() => {
              if (selectedEndpoint) {
                void proceedWithEndpoint(
                  selectedEndpoint,
                  password || undefined,
                );
              }
            }}
            onAccessCodeChange={(text) => {
              setAccessCode(text);
              setAccessCodeMessage(null);
              setAccessCodeMessageType(null);
            }}
            onAccessCodeEnroll={handleAccessCodeEnroll}
            onCancel={() => undefined}
          />
          <Text style={themedStyles.contactText}>
            Need help finding your service? Contact {contactInfo}.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = (colours: any) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colours.background,
      justifyContent: "center",
      alignItems: "center",
    },
    sharedFlowContent: {
      flexGrow: 1,
      width: "100%",
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: 16,
      paddingVertical: 28,
    },
    scrollFlex: {
      flex: 1,
      width: "100%",
      alignSelf: "stretch",
    },
    sharedFlowIntro: {
      width: "100%",
      maxWidth: 420,
      alignItems: "center",
      marginBottom: 20,
    },
    sharedFlowTitle: {
      color: colours.text,
      fontSize: 26,
      fontWeight: "700",
      marginTop: 10,
      marginBottom: 7,
    },
    sharedFlowDescription: {
      maxWidth: 380,
      color: colours.textSecondary,
      fontSize: 14,
      lineHeight: 20,
      textAlign: "center",
    },
    sharedFlowPanel: {
      width: "100%",
      maxWidth: 420,
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 12,
      padding: 22,
    },
    sharedTenantPanel: {
      width: "100%",
      maxWidth: 520,
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 12,
      padding: 22,
    },
    guestSection: {
      alignItems: "center",
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colours.border,
      marginTop: 18,
      paddingTop: 12,
    },
    guestButton: { paddingHorizontal: 8, paddingVertical: 7 },
    guestButtonText: {
      color: colours.primary,
      fontSize: 14,
      fontWeight: "700",
    },
    guestHint: {
      color: colours.textSecondary,
      fontSize: 12,
      lineHeight: 17,
      textAlign: "center",
    },
    contactText: {
      color: colours.textSecondary,
      fontSize: 12,
      lineHeight: 17,
      textAlign: "center",
      marginTop: 14,
    },
    content: {
      width: "100%",
      maxWidth: 400,
      alignItems: "center",
      paddingHorizontal: 24,
      maxHeight: "90%",
    },
    authContent: {
      width: "100%",
      alignItems: "stretch",
      paddingBottom: 12,
    },
    icon: {
      marginBottom: 24,
      alignSelf: "center",
    },
    title: {
      fontSize: 24,
      fontWeight: "bold",
      color: colours.text,
      textAlign: "center",
      marginBottom: 16,
    },
    description: {
      fontSize: 16,
      color: colours.text,
      textAlign: "center",
      marginBottom: 32,
      lineHeight: 22,
    },
    fallbackText: {
      marginTop: 8,
    },
    loadingText: {
      color: colours.text,
      marginTop: 16,
      fontSize: 16,
    },
    endpointsContainer: {
      width: "100%",
      gap: 12,
    },
    accessCodeSection: {
      width: "100%",
      gap: 8,
      marginBottom: 24,
    },
    accessCodeLabel: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.text,
    },
    accessCodeInput: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 12,
      fontSize: 15,
      backgroundColor: colours.panelBackground,
      color: colours.text,
    },
    accessCodeButton: {
      borderRadius: 10,
      paddingVertical: 14,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colours.primary,
    },
    accessCodeButtonText: {
      color: colours.background,
      fontSize: 15,
      fontWeight: "700",
    },
    accessCodeMessage: {
      fontSize: 12,
      lineHeight: 18,
    },
    accessCodeSuccess: {
      color: colours.primary,
    },
    accessCodeError: {
      color: colours.warning || "#ff6b6b",
    },
    input: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 12,
      fontSize: 15,
      backgroundColor: colours.panelBackground,
      color: colours.text,
      marginBottom: 10,
    },
    primaryButton: {
      borderRadius: 10,
      paddingVertical: 14,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colours.primary,
      marginTop: 4,
    },
    primaryButtonText: {
      color: colours.background,
      fontSize: 16,
      fontWeight: "700",
    },
    secondaryButton: {
      borderRadius: 10,
      paddingVertical: 14,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: "transparent",
      borderWidth: 1,
      borderColor: colours.primary,
      marginTop: 4,
    },
    secondaryButtonText: {
      color: colours.primary,
      fontSize: 16,
      fontWeight: "700",
    },
    textButton: {
      alignItems: "center",
      paddingVertical: 8,
    },
    textButtonLabel: {
      color: colours.text,
      fontSize: 14,
      textDecorationLine: "underline",
    },
    errorBanner: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: colours.warning,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      marginBottom: 10,
    },
    errorText: {
      flex: 1,
      color: colours.background,
      fontSize: 13,
    },
    retryText: {
      color: colours.background,
      fontSize: 13,
      fontWeight: "700",
      textDecorationLine: "underline",
    },
    warningBanner: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: colours.warningBackground,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      marginBottom: 10,
    },
    warningText: {
      flex: 1,
      color: colours.text,
      fontSize: 13,
    },
    infoBanner: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: colours.panelBackground,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colours.border,
      paddingHorizontal: 12,
      paddingVertical: 10,
      marginBottom: 10,
    },
    infoText: {
      flex: 1,
      color: colours.text,
      fontSize: 13,
    },
    endpointButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      padding: 16,
      backgroundColor: colours.panelBackground,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colours.border,
    },
    protectedEndpoint: {
      borderColor: colours.primary,
    },
    endpointInfo: {
      flex: 1,
    },
    endpointLabel: {
      fontSize: 18,
      fontWeight: "bold",
      color: colours.text,
      marginBottom: 4,
    },
    endpointDescription: {
      fontSize: 14,
      color: colours.idleText,
      marginBottom: 4,
    },
    protectedBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    protectedText: {
      fontSize: 12,
      color: colours.text,
      fontWeight: "500",
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.7)",
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: 20,
    },
    modalContent: {
      width: "100%",
      maxWidth: 360,
      backgroundColor: colours.background,
      borderRadius: 16,
      padding: 24,
      shadowColor: "#000",
      shadowOffset: {
        width: 0,
        height: 4,
      },
      shadowOpacity: 0.25,
      shadowRadius: 8,
      elevation: 8,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: "bold",
      color: colours.text,
      textAlign: "center",
      marginBottom: 20,
    },
    passwordContainer: {
      marginBottom: 20,
    },
    passwordInput: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      padding: 12,
      fontSize: 16,
      backgroundColor: colours.panelBackground,
      color: colours.text,
    },
    passwordInputError: {
      borderColor: colours.warning || "#ff6b6b",
    },
    passwordError: {
      fontSize: 12,
      color: colours.warning || "#ff6b6b",
      marginTop: 4,
      marginBottom: 8,
      textAlign: "left",
    },
    modalButtons: {
      flexDirection: "row",
      gap: 12,
    },
    modalButton: {
      flex: 1,
      padding: 12,
      borderRadius: 8,
      alignItems: "center",
    },
    cancelButton: {
      backgroundColor: colours.secondary,
    },
    cancelButtonText: {
      color: colours.text,
      fontWeight: "500",
    },
    submitButton: {
      backgroundColor: colours.primary,
    },
    submitButtonText: {
      color: colours.background,
      fontWeight: "bold",
    },
    disabledButton: {
      opacity: 0.6,
    },
  });

export default EndpointSelectionGuard;
