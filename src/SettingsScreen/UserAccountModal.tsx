import React, { useState, useEffect } from "react";
import {
  Linking,
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Platform,
  KeyboardAvoidingView,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import { useUser } from "../context/UserContext";
import { useSettings } from "../context/EndpointSettings";
import SharedAuthForm from "../components/auth/AuthForm";
import GoogleSignInButton from "../components/auth/GoogleSignInButton";
import SharedTenantSelectionPanel from "../components/auth/TenantSelectionPanel";
import { readableTextOn } from "../utils/colourContrast";

interface UserAccountModalProps {
  visible: boolean;
  onClose: () => void;
}

type AuthStep = "signin" | "register";

const UserAccountModal: React.FC<UserAccountModalProps> = ({
  visible,
  onClose,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const primaryButtonTextColour = readableTextOn(colours.primary);
  const destructiveButtonTextColour = readableTextOn(colours.warning);
  const {
    availableConfigs,
    isLoading: isLoadingServices,
    updateEndpointConfig,
    enrollTenantWithAccessCode,
    selectedConfig,
  } = useSettings();
  const {
    user,
    login,
    register,
    logout,
    deleteAccount,
    resetPassword,
    syncDirectoryUser,
    authError,
    directorySyncWarning,
    isLoading,
    clearAuthError,
    clearDirectorySyncWarning,
  } = useUser();

  const [step, setStep] = useState<AuthStep>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [forgotPasswordMessage, setForgotPasswordMessage] = useState<
    string | null
  >(null);
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [awaitingTenantSelection, setAwaitingTenantSelection] = useState(false);
  const [selectedTenantLabel, setSelectedTenantLabel] = useState<string | null>(
    null,
  );
  const [tenantPassword, setTenantPassword] = useState("");
  const [tenantError, setTenantError] = useState<string | null>(null);
  const [isSavingTenant, setIsSavingTenant] = useState(false);
  const [isTenantSelectionRequired, setIsTenantSelectionRequired] =
    useState(false);
  const [accessCode, setAccessCode] = useState("");
  const [accessCodeMessage, setAccessCodeMessage] = useState<string | null>(
    null,
  );
  const [accessCodeMessageType, setAccessCodeMessageType] = useState<
    "success" | "error" | null
  >(null);
  const [isEnrollingTenant, setIsEnrollingTenant] = useState(false);

  const openPortalLink = () => {
    const portalUrl = selectedConfig.dataPortalUrl;
    if (!portalUrl) return;

    if (Platform.OS === "web") {
      window.open(portalUrl, "_blank", "noopener,noreferrer");
      return;
    }

    Linking.openURL(portalUrl);
  };

  // Clear form and error when modal opens or closes
  useEffect(() => {
    if (visible) {
      // Always start with empty password fields when the modal opens.
      setPassword("");
      setConfirmPassword("");
      return;
    }

    if (!visible) {
      setStep("signin");
      setEmail("");
      setPassword("");
      setConfirmPassword("");
      setDisplayName("");
      setLocalError(null);
      setForgotPasswordMessage(null);
      setConfirmingSignOut(false);
      setConfirmingDelete(false);
      setDeletePassword("");
      setIsDeletingAccount(false);
      setAwaitingTenantSelection(false);
      setSelectedTenantLabel(null);
      setTenantPassword("");
      setTenantError(null);
      setIsSavingTenant(false);
      setIsTenantSelectionRequired(false);
      clearAuthError();
      clearDirectorySyncWarning();
    }
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const requiresTenantSelectionNow =
    awaitingTenantSelection && isTenantSelectionRequired;

  const handleCloseRequest = () => {
    if (requiresTenantSelectionNow) {
      return;
    }
    onClose();
  };

  const clearStepMessages = () => {
    setLocalError(null);
    setForgotPasswordMessage(null);
    setTenantError(null);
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
      setIsTenantSelectionRequired(true);
      setAwaitingTenantSelection(true);
    } catch {
      // Error displayed via authError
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
      // Error displayed via authError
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
      setIsTenantSelectionRequired(true);
      setAwaitingTenantSelection(true);
    } catch {
      // Error displayed via authError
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

  const handleTenantSelection = async (tenantLabel: string) => {
    const tenantConfig = availableConfigs.find(
      (config) => config.label === tenantLabel,
    );
    if (!tenantConfig) {
      setTenantError("Selected tenancy is no longer available.");
      return;
    }

    clearStepMessages();
    setSelectedTenantLabel(tenantLabel);

    if (tenantConfig.requiresPassword && !tenantPassword.trim()) {
      setTenantError("Please enter the password for this tenancy.");
      return;
    }

    setIsSavingTenant(true);
    try {
      await updateEndpointConfig(
        tenantLabel,
        tenantPassword.trim() || undefined,
      );
      setAwaitingTenantSelection(false);
      setIsTenantSelectionRequired(false);
      setSelectedTenantLabel(null);
      setTenantPassword("");
      setTenantError(null);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to save the selected tenancy.";
      setTenantError(message);
    } finally {
      setIsSavingTenant(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    onClose();
  };

  const handleDeleteAccount = async () => {
    if (!user) {
      return;
    }

    clearStepMessages();

    if (user.username && !deletePassword.trim()) {
      setLocalError("Please enter your password to confirm account deletion.");
      return;
    }

    try {
      setIsDeletingAccount(true);
      await deleteAccount(deletePassword.trim() || undefined);
      setConfirmingDelete(false);
      setDeletePassword("");
      onClose();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to delete this account. Please try again.";
      setLocalError(message);
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const startTenancySwitch = () => {
    clearStepMessages();
    setConfirmingSignOut(false);
    setIsTenantSelectionRequired(false);
    setAwaitingTenantSelection(true);
    setSelectedTenantLabel(selectedConfig.label);
    setTenantPassword("");
  };

  const selectedTenantConfig = selectedTenantLabel
    ? availableConfigs.find((config) => config.label === selectedTenantLabel)
    : null;

  const passwordMismatch =
    step === "register" &&
    confirmPassword.length > 0 &&
    password !== confirmPassword;
  const errorMessage = localError || authError;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleCloseRequest}
    >
      <TouchableOpacity
        style={themedStyles.backdrop}
        activeOpacity={requiresTenantSelectionNow ? 1 : 0.8}
        onPress={handleCloseRequest}
      />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={themedStyles.sheetWrapper}
      >
        <View style={themedStyles.sheet}>
          {/* Header */}
          <View style={themedStyles.header}>
            <View>
              <Text style={themedStyles.headerEyebrow}>
                {awaitingTenantSelection
                  ? "Library access"
                  : "Collection Paradise"}
              </Text>
              <Text style={themedStyles.title}>
                {awaitingTenantSelection ? "Choose a service" : "Account"}
              </Text>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Close account"
              accessibilityState={{ disabled: requiresTenantSelectionNow }}
              style={themedStyles.closeButton}
              onPress={handleCloseRequest}
              disabled={requiresTenantSelectionNow}
            >
              <Ionicons name="close" size={20} color={colours.text} />
            </TouchableOpacity>
          </View>

          <ScrollView
            contentContainerStyle={themedStyles.body}
            keyboardShouldPersistTaps="handled"
          >
            {awaitingTenantSelection ? (
              <SharedTenantSelectionPanel
                availableConfigs={availableConfigs}
                isLoadingServices={isLoadingServices}
                selectedTenantLabel={selectedTenantLabel}
                tenantPassword={tenantPassword}
                tenantError={tenantError}
                isSavingTenant={isSavingTenant}
                accessCode={accessCode}
                accessCodeMessage={accessCodeMessage}
                accessCodeMessageType={accessCodeMessageType}
                isEnrollingTenant={isEnrollingTenant}
                showCancelButton={!isTenantSelectionRequired}
                onTenantSelect={(tenantLabel) => {
                  setSelectedTenantLabel(tenantLabel);
                  setTenantPassword("");
                  setTenantError(null);
                }}
                onTenantPasswordChange={(text) => {
                  setTenantPassword(text);
                  setTenantError(null);
                }}
                onAccessCodeChange={(text) => {
                  setAccessCode(text);
                  if (accessCodeMessage) {
                    setAccessCodeMessage(null);
                    setAccessCodeMessageType(null);
                  }
                }}
                onAccessCodeEnroll={handleAccessCodeEnroll}
                onContinue={() => {
                  if (selectedTenantLabel) {
                    void handleTenantSelection(selectedTenantLabel);
                  }
                }}
                onCancel={() => {
                  setAwaitingTenantSelection(false);
                  setSelectedTenantLabel(null);
                  setTenantPassword("");
                  setTenantError(null);
                }}
              />
            ) : user ? (
              // ── Signed-in state ───────────────────────────────────────────
              <View style={themedStyles.signedInContainer}>
                <Ionicons
                  name="person-circle-outline"
                  size={56}
                  color={colours.primary}
                  style={themedStyles.avatarIcon}
                />
                <Text style={themedStyles.displayName}>{user.displayName}</Text>
                <Text style={themedStyles.emailText}>{user.username}</Text>
                <View style={themedStyles.tenancyInfoBanner}>
                  <Ionicons
                    name="server-outline"
                    size={16}
                    color={colours.text}
                  />
                  <Text style={themedStyles.tenancyInfoText}>
                    Current tenancy: {selectedConfig.label}
                  </Text>
                </View>

                {Boolean(selectedConfig.dataPortalUrl) && (
                  <TouchableOpacity
                    accessibilityRole="link"
                    accessibilityLabel={`Open data management portal for ${selectedConfig.label}`}
                    style={themedStyles.portalLinkRow}
                    onPress={openPortalLink}
                  >
                    <View style={themedStyles.portalLinkTextWrap}>
                      <Text style={themedStyles.portalLinkTitle}>
                        Data management portal
                      </Text>
                      <Text style={themedStyles.portalLinkSubtitle}>
                        Manage data and settings for {selectedConfig.label}
                      </Text>
                    </View>
                    <Ionicons
                      name="open-outline"
                      size={16}
                      color={colours.textSecondary}
                    />
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  accessibilityRole="button"
                  style={themedStyles.switchTenancyButton}
                  onPress={startTenancySwitch}
                >
                  <Ionicons
                    name="swap-horizontal-outline"
                    size={18}
                    color={primaryButtonTextColour}
                  />
                  <Text
                    style={[
                      themedStyles.switchTenancyButtonText,
                      { color: primaryButtonTextColour },
                    ]}
                  >
                    Change tenancy
                  </Text>
                </TouchableOpacity>

                <Text style={themedStyles.tenancyHelpText}>
                  You can switch tenancy anytime. We will provision your account
                  for the selected endpoint.
                </Text>
                {confirmingSignOut ? (
                  <View style={themedStyles.confirmRow}>
                    <Text style={themedStyles.confirmText}>Sign out?</Text>
                    <TouchableOpacity
                      accessibilityRole="button"
                      style={themedStyles.signOutConfirmButton}
                      onPress={handleSignOut}
                    >
                      <Text style={themedStyles.signOutConfirmButtonText}>
                        Yes, sign out
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={themedStyles.cancelButton}
                      onPress={() => setConfirmingSignOut(false)}
                    >
                      <Text style={themedStyles.cancelButtonText}>Cancel</Text>
                    </TouchableOpacity>
                  </View>
                ) : confirmingDelete ? (
                  <View style={themedStyles.confirmRow}>
                    <Text style={themedStyles.confirmText}>
                      Delete your account permanently?
                    </Text>
                    <Text style={themedStyles.deleteWarningText}>
                      This cannot be undone. You will lose access to this
                      account.
                    </Text>
                    {localError && (
                      <View style={themedStyles.errorBanner}>
                        <Ionicons
                          name="alert-circle-outline"
                          size={16}
                          color={colours.background}
                        />
                        <Text style={themedStyles.errorText}>{localError}</Text>
                      </View>
                    )}
                    <TextInput
                      style={themedStyles.deleteInput}
                      placeholder="Enter your password to confirm"
                      placeholderTextColor={colours.idleText}
                      value={deletePassword}
                      onChangeText={(text) => {
                        setDeletePassword(text);
                        if (localError) {
                          setLocalError(null);
                        }
                      }}
                      secureTextEntry
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel="Permanently delete account"
                      style={[
                        themedStyles.confirmButton,
                        { backgroundColor: colours.warning },
                        isDeletingAccount && themedStyles.buttonDisabled,
                      ]}
                      onPress={handleDeleteAccount}
                      disabled={isDeletingAccount}
                    >
                      <Text
                        style={[
                          themedStyles.confirmButtonText,
                          { color: destructiveButtonTextColour },
                        ]}
                      >
                        {isDeletingAccount
                          ? "Deleting..."
                          : "Yes, delete my account"}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={themedStyles.cancelButton}
                      onPress={() => {
                        setConfirmingDelete(false);
                        setDeletePassword("");
                        setLocalError(null);
                      }}
                      disabled={isDeletingAccount}
                    >
                      <Text style={themedStyles.cancelButtonText}>Cancel</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={themedStyles.actionsRow}>
                    <TouchableOpacity
                      accessibilityRole="button"
                      style={themedStyles.actionButton}
                      onPress={() => setConfirmingSignOut(true)}
                    >
                      <Ionicons
                        name="log-out-outline"
                        size={18}
                        color={colours.text}
                      />
                      <Text style={themedStyles.signOutButtonText}>
                        Sign Out
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      accessibilityRole="button"
                      style={[
                        themedStyles.actionButton,
                        themedStyles.deleteActionButton,
                      ]}
                      onPress={() => setConfirmingDelete(true)}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={18}
                        color={destructiveButtonTextColour}
                      />
                      <Text
                        style={[
                          themedStyles.signOutButtonText,
                          { color: destructiveButtonTextColour },
                        ]}
                      >
                        Delete account
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ) : false ? (
              // ── Auth form ─────────────────────────────────────────────────
              <>
                {/* Error message */}
                {errorMessage && (
                  <View style={themedStyles.errorBanner}>
                    <Ionicons
                      name="alert-circle-outline"
                      size={16}
                      color={colours.background}
                    />
                    <Text style={themedStyles.errorText}>{errorMessage}</Text>
                  </View>
                )}

                {directorySyncWarning && (
                  <View style={themedStyles.warningBanner}>
                    <Ionicons
                      name="information-circle-outline"
                      size={16}
                      color={colours.text}
                    />
                    <Text style={themedStyles.warningText}>
                      {directorySyncWarning}
                    </Text>
                  </View>
                )}

                {step === "signin" && (
                  <>
                    <GoogleSignInButton
                      onSuccess={() => {
                        setIsTenantSelectionRequired(true);
                        setAwaitingTenantSelection(true);
                      }}
                    />

                    <TextInput
                      style={themedStyles.input}
                      placeholder="Email address"
                      placeholderTextColor={colours.idleText}
                      value={email}
                      onChangeText={setEmail}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      returnKeyType="next"
                    />

                    <TextInput
                      style={themedStyles.input}
                      placeholder="Password"
                      placeholderTextColor={colours.idleText}
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry
                      autoComplete="off"
                      autoCorrect={false}
                      returnKeyType="done"
                      onSubmitEditing={handleSignIn}
                    />

                    {forgotPasswordMessage && (
                      <View style={themedStyles.infoBanner}>
                        <Ionicons
                          name="information-circle-outline"
                          size={16}
                          color={colours.text}
                        />
                        <Text style={themedStyles.infoText}>
                          {forgotPasswordMessage}
                        </Text>
                      </View>
                    )}

                    <View style={themedStyles.linksRow}>
                      <TouchableOpacity
                        style={themedStyles.inlineLinkButton}
                        onPress={handleForgotPassword}
                        disabled={isLoading}
                      >
                        <Text style={themedStyles.inlineLinkText}>
                          Forgot my password?
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={themedStyles.inlineLinkButton}
                        onPress={handleGoToRegister}
                        disabled={isLoading}
                      >
                        <Text style={themedStyles.inlineLinkText}>
                          Create account
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                      style={[
                        themedStyles.primaryButton,
                        isLoading && themedStyles.buttonDisabled,
                      ]}
                      onPress={handleSignIn}
                      disabled={isLoading}
                    >
                      {isLoading ? (
                        <ActivityIndicator color={colours.background} />
                      ) : (
                        <Text style={themedStyles.primaryButtonText}>
                          Sign In
                        </Text>
                      )}
                    </TouchableOpacity>
                  </>
                )}

                {step === "register" && (
                  <>
                    <TouchableOpacity
                      style={themedStyles.backLinkButton}
                      onPress={() => {
                        clearStepMessages();
                        setPassword("");
                        setConfirmPassword("");
                        setStep("signin");
                      }}
                    >
                      <Text style={themedStyles.backLinkText}>
                        Back to sign in
                      </Text>
                    </TouchableOpacity>

                    <TextInput
                      style={themedStyles.input}
                      placeholder="Display name"
                      placeholderTextColor={colours.idleText}
                      value={displayName}
                      onChangeText={setDisplayName}
                      autoCapitalize="words"
                      autoCorrect={false}
                      returnKeyType="next"
                    />

                    <TextInput
                      style={themedStyles.input}
                      placeholder="Email address"
                      placeholderTextColor={colours.idleText}
                      value={email}
                      onChangeText={setEmail}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      returnKeyType="next"
                    />

                    <TextInput
                      style={themedStyles.input}
                      placeholder="Password"
                      placeholderTextColor={colours.idleText}
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry
                      autoComplete="off"
                      autoCorrect={false}
                      returnKeyType="next"
                    />

                    <TextInput
                      style={[
                        themedStyles.input,
                        passwordMismatch && themedStyles.inputError,
                      ]}
                      placeholder="Confirm password"
                      placeholderTextColor={colours.idleText}
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                      secureTextEntry
                      autoComplete="off"
                      autoCorrect={false}
                      returnKeyType="done"
                      onSubmitEditing={handleRegister}
                    />
                    {passwordMismatch && (
                      <Text style={themedStyles.validationText}>
                        Passwords do not match
                      </Text>
                    )}

                    <TouchableOpacity
                      style={[
                        themedStyles.primaryButton,
                        isLoading && themedStyles.buttonDisabled,
                      ]}
                      onPress={handleRegister}
                      disabled={isLoading}
                    >
                      {isLoading ? (
                        <ActivityIndicator color={colours.background} />
                      ) : (
                        <Text style={themedStyles.primaryButtonText}>
                          Create Account
                        </Text>
                      )}
                    </TouchableOpacity>
                  </>
                )}
              </>
            ) : (
              <SharedAuthForm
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
                onGoogleSuccess={() => {
                  setIsTenantSelectionRequired(true);
                  setAwaitingTenantSelection(true);
                }}
              />
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    backdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: "rgba(0,0,0,0.45)",
    },
    sheetWrapper: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: 16,
    },
    sheet: {
      backgroundColor: colours.panelBackground,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colours.border,
      maxHeight: Platform.OS === "web" ? "90%" : "88%",
      width: "100%",
      maxWidth: 480,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.18,
            shadowRadius: 12,
            elevation: 12,
          }
        : null),
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 20,
      paddingTop: 20,
      paddingBottom: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colours.border,
    },
    title: {
      fontSize: 20,
      fontWeight: "700",
      color: colours.text,
    },
    headerEyebrow: {
      color: colours.textSecondary,
      fontSize: 11,
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 0.8,
      marginBottom: 2,
    },
    closeButton: {
      padding: 6,
      borderRadius: 20,
      backgroundColor: colours.background,
    },
    body: {
      paddingHorizontal: 20,
      paddingTop: 20,
      paddingBottom: 32,
    },
    // ── Signed-in view ────────────────────────────────────────────
    signedInContainer: {
      alignItems: "center",
      paddingVertical: 8,
    },
    avatarIcon: {
      marginBottom: 12,
    },
    displayName: {
      fontSize: 20,
      fontWeight: "700",
      color: colours.text,
      marginBottom: 4,
    },
    emailText: {
      fontSize: 14,
      color: colours.idleText,
      marginBottom: 12,
    },
    tenancyInfoBanner: {
      width: "100%",
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      paddingVertical: 10,
      paddingHorizontal: 12,
      marginBottom: 8,
    },
    tenancyInfoText: {
      color: colours.text,
      fontSize: 13,
      flex: 1,
      opacity: 0.9,
    },
    tenancyHelpText: {
      width: "100%",
      fontSize: 12,
      color: colours.idleText,
      lineHeight: 17,
      marginTop: 10,
      marginBottom: 18,
    },
    portalLinkRow: {
      width: "100%",
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      paddingVertical: 10,
      paddingHorizontal: 12,
      marginBottom: 10,
    },
    portalLinkTextWrap: {
      flex: 1,
    },
    portalLinkTitle: {
      fontSize: 14,
      fontWeight: "700",
      color: colours.text,
    },
    portalLinkSubtitle: {
      fontSize: 12,
      marginTop: 2,
      color: colours.idleText,
      lineHeight: 16,
    },
    switchTenancyButton: {
      width: "100%",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colours.primary,
      paddingVertical: 12,
      paddingHorizontal: 20,
      borderRadius: 8,
      gap: 8,
    },
    switchTenancyButtonText: {
      color: colours.background,
      fontWeight: "700",
      fontSize: 15,
    },
    actionsRow: {
      flexDirection: "row",
      width: "100%",
      gap: 12,
    },
    actionButton: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
      paddingVertical: 12,
      paddingHorizontal: 12,
      borderRadius: 8,
      gap: 8,
    },
    deleteActionButton: {
      backgroundColor: colours.warning,
      borderColor: colours.warning,
    },
    signOutButtonText: {
      color: colours.text,
      fontWeight: "600",
      fontSize: 15,
    },
    signOutConfirmButton: {
      paddingVertical: 12,
      paddingHorizontal: 28,
      borderRadius: 8,
      alignItems: "center",
      width: "100%",
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
    },
    signOutConfirmButtonText: {
      color: colours.text,
      fontWeight: "700",
      fontSize: 15,
    },
    confirmRow: {
      width: "100%",
      alignItems: "stretch",
      gap: 10,
      marginTop: 4,
    },
    confirmText: {
      fontSize: 15,
      color: colours.text,
      fontWeight: "500",
    },
    deleteWarningText: {
      fontSize: 12,
      lineHeight: 18,
      color: colours.idleText,
      textAlign: "center",
      marginBottom: 4,
    },
    deleteInput: {
      width: "100%",
      minWidth: 0,
      flexShrink: 0,
      alignSelf: "stretch",
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      paddingVertical: 12,
      paddingHorizontal: 14,
      fontSize: 15,
      backgroundColor: colours.background,
      color: colours.text,
      marginBottom: 4,
    },
    confirmButton: {
      backgroundColor: colours.warning,
      paddingVertical: 12,
      paddingHorizontal: 28,
      borderRadius: 8,
      alignItems: "center",
      width: "100%",
    },
    confirmButtonText: {
      color: colours.background,
      fontWeight: "700",
      fontSize: 15,
    },
    cancelButton: {
      paddingVertical: 12,
      paddingHorizontal: 28,
      borderRadius: 8,
      alignItems: "center",
      width: "100%",
      borderWidth: 1,
      borderColor: colours.border,
    },
    cancelButtonText: {
      color: colours.text,
      fontWeight: "600",
      fontSize: 15,
    },
    // ── Form inputs ───────────────────────────────────────────────
    input: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      paddingVertical: 12,
      paddingHorizontal: 14,
      marginBottom: 12,
      fontSize: 15,
      backgroundColor: colours.background,
      color: colours.text,
    },
    inputError: {
      borderColor: colours.warning,
    },
    validationText: {
      fontSize: 12,
      color: colours.warning,
      marginTop: -8,
      marginBottom: 10,
      marginLeft: 4,
    },
    errorBanner: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colours.warning,
      paddingVertical: 10,
      paddingHorizontal: 14,
      borderRadius: 8,
      marginBottom: 16,
      gap: 8,
    },
    errorText: {
      color: colours.background,
      fontSize: 13,
      flex: 1,
    },
    warningBanner: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
      paddingVertical: 10,
      paddingHorizontal: 14,
      borderRadius: 8,
      marginBottom: 12,
      gap: 8,
    },
    warningText: {
      color: colours.text,
      fontSize: 13,
      flex: 1,
      opacity: 0.85,
    },
    infoBanner: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: 8,
      marginTop: 12,
      marginBottom: 4,
      gap: 8,
    },
    infoText: {
      color: colours.text,
      fontSize: 13,
      flex: 1,
      opacity: 0.9,
      lineHeight: 18,
    },
    primaryButton: {
      backgroundColor: colours.primary,
      paddingVertical: 14,
      borderRadius: 8,
      alignItems: "center",
      marginTop: 4,
    },
    buttonDisabled: {
      backgroundColor: colours.idleText,
    },
    primaryButtonText: {
      color: colours.background,
      fontSize: 16,
      fontWeight: "700",
    },
    linksRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      marginTop: 6,
      marginBottom: 8,
    },
    inlineLinkButton: {
      paddingVertical: 4,
      paddingHorizontal: 2,
    },
    inlineLinkText: {
      color: colours.primary,
      fontSize: 14,
      fontWeight: "600",
      textDecorationLine: "underline",
    },
    backLinkButton: {
      alignSelf: "flex-start",
      paddingVertical: 4,
      paddingHorizontal: 2,
      marginBottom: 8,
    },
    backLinkText: {
      color: colours.primary,
      fontSize: 14,
      fontWeight: "600",
      textDecorationLine: "underline",
    },
  });

export default UserAccountModal;
