import React from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import { readableTextOn } from "../../utils/colourContrast";
import GoogleSignInButton from "./GoogleSignInButton";

export type AuthFormStep = "signin" | "register";

interface AuthFormProps {
  step: AuthFormStep;
  email: string;
  password: string;
  displayName: string;
  confirmPassword: string;
  errorMessage?: string | null;
  warningMessage?: string | null;
  infoMessage?: string | null;
  isBusy: boolean;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onDisplayNameChange: (value: string) => void;
  onConfirmPasswordChange: (value: string) => void;
  onSubmit: () => void;
  onForgotPassword: () => void;
  onShowRegister: () => void;
  onShowSignIn: () => void;
  onGoogleSuccess: () => void;
}

const AuthForm: React.FC<AuthFormProps> = ({
  step,
  email,
  password,
  displayName,
  confirmPassword,
  errorMessage,
  warningMessage,
  infoMessage,
  isBusy,
  onEmailChange,
  onPasswordChange,
  onDisplayNameChange,
  onConfirmPasswordChange,
  onSubmit,
  onForgotPassword,
  onShowRegister,
  onShowSignIn,
  onGoogleSuccess,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const primaryText = readableTextOn(colours.primary);
  const passwordMismatch =
    step === "register" &&
    confirmPassword.length > 0 &&
    password !== confirmPassword;

  const notice = (type: "error" | "warning" | "info", message: string) => {
    const isError = type === "error";
    return (
      <View
        accessibilityRole={isError ? "alert" : undefined}
        style={[themedStyles.notice, isError && themedStyles.errorNotice]}
      >
        <Ionicons
          name={isError ? "alert-circle-outline" : "information-circle-outline"}
          size={18}
          color={isError ? colours.warning : colours.textSecondary}
        />
        <Text style={themedStyles.noticeText}>{message}</Text>
      </View>
    );
  };

  return (
    <View style={themedStyles.container}>
      {errorMessage ? notice("error", errorMessage) : null}
      {warningMessage ? notice("warning", warningMessage) : null}
      {infoMessage ? notice("info", infoMessage) : null}

      {step === "register" && (
        <View style={themedStyles.fieldGroup}>
          <Text style={themedStyles.label}>Display name</Text>
          <TextInput
            accessibilityLabel="Display name"
            autoCapitalize="words"
            autoCorrect={false}
            editable={!isBusy}
            onChangeText={onDisplayNameChange}
            placeholder="How others will see you"
            placeholderTextColor={colours.idleText}
            returnKeyType="next"
            style={themedStyles.input}
            value={displayName}
          />
        </View>
      )}

      <View style={themedStyles.fieldGroup}>
        <Text style={themedStyles.label}>Email address</Text>
        <TextInput
          accessibilityLabel="Email address"
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect={false}
          editable={!isBusy}
          keyboardType="email-address"
          onChangeText={onEmailChange}
          placeholder="you@example.com"
          placeholderTextColor={colours.idleText}
          returnKeyType="next"
          style={themedStyles.input}
          value={email}
        />
      </View>

      <View style={themedStyles.fieldGroup}>
        <Text style={themedStyles.label}>Password</Text>
        <TextInput
          accessibilityLabel="Password"
          autoCapitalize="none"
          autoComplete={step === "signin" ? "current-password" : "new-password"}
          autoCorrect={false}
          editable={!isBusy}
          onChangeText={onPasswordChange}
          onSubmitEditing={step === "signin" ? onSubmit : undefined}
          placeholder={
            step === "register"
              ? "At least 8 characters"
              : "Enter your password"
          }
          placeholderTextColor={colours.idleText}
          returnKeyType={step === "signin" ? "done" : "next"}
          secureTextEntry
          style={themedStyles.input}
          value={password}
        />
      </View>

      {step === "register" && (
        <View style={themedStyles.fieldGroup}>
          <Text style={themedStyles.label}>Confirm password</Text>
          <TextInput
            accessibilityLabel="Confirm password"
            autoCapitalize="none"
            autoComplete="new-password"
            autoCorrect={false}
            editable={!isBusy}
            onChangeText={onConfirmPasswordChange}
            onSubmitEditing={onSubmit}
            placeholder="Enter your password again"
            placeholderTextColor={colours.idleText}
            returnKeyType="done"
            secureTextEntry
            style={[
              themedStyles.input,
              passwordMismatch && themedStyles.inputError,
            ]}
            value={confirmPassword}
          />
          {passwordMismatch && (
            <Text accessibilityRole="alert" style={themedStyles.validationText}>
              Passwords do not match.
            </Text>
          )}
        </View>
      )}

      {step === "signin" && (
        <TouchableOpacity
          accessibilityRole="button"
          disabled={isBusy}
          onPress={onForgotPassword}
          style={themedStyles.forgotButton}
        >
          <Text style={themedStyles.linkText}>Forgot password?</Text>
        </TouchableOpacity>
      )}

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ busy: isBusy, disabled: isBusy }}
        activeOpacity={0.8}
        disabled={isBusy}
        onPress={onSubmit}
        style={[themedStyles.primaryButton, isBusy && themedStyles.disabled]}
      >
        {isBusy ? (
          <ActivityIndicator color={primaryText} size="small" />
        ) : (
          <Text
            style={[themedStyles.primaryButtonText, { color: primaryText }]}
          >
            {step === "signin" ? "Sign in" : "Create account"}
          </Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        accessibilityRole="button"
        disabled={isBusy}
        onPress={step === "signin" ? onShowRegister : onShowSignIn}
        style={themedStyles.switchButton}
      >
        <Text style={themedStyles.switchText}>
          {step === "signin"
            ? "New to Collection Paradise? "
            : "Already have an account? "}
          <Text style={themedStyles.linkText}>
            {step === "signin" ? "Create account" : "Sign in"}
          </Text>
        </Text>
      </TouchableOpacity>

      {step === "signin" && (
        <>
          <View style={themedStyles.dividerRow}>
            <View style={themedStyles.divider} />
            <Text style={themedStyles.dividerText}>or continue with</Text>
            <View style={themedStyles.divider} />
          </View>
          <GoogleSignInButton disabled={isBusy} onSuccess={onGoogleSuccess} />
        </>
      )}
    </View>
  );
};

const styles = (colours: ReturnType<typeof useTheme>["colours"]) =>
  StyleSheet.create({
    container: { width: "100%" },
    fieldGroup: { marginBottom: 14 },
    label: {
      color: colours.text,
      fontSize: 13,
      fontWeight: "600",
      marginBottom: 6,
    },
    input: {
      minHeight: 46,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      backgroundColor: colours.background,
      color: colours.text,
      fontSize: 15,
      paddingHorizontal: 14,
      paddingVertical: 11,
    },
    inputError: { borderColor: colours.warning },
    validationText: {
      color: colours.warning,
      fontSize: 12,
      lineHeight: 17,
      marginTop: 5,
    },
    notice: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 9,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      backgroundColor: colours.background,
      paddingHorizontal: 12,
      paddingVertical: 10,
      marginBottom: 14,
    },
    errorNotice: { borderColor: colours.warning },
    noticeText: {
      flex: 1,
      color: colours.text,
      fontSize: 13,
      lineHeight: 18,
    },
    forgotButton: {
      alignSelf: "flex-end",
      paddingVertical: 2,
      marginTop: -6,
      marginBottom: 12,
    },
    linkText: { color: colours.primary, fontWeight: "700" },
    primaryButton: {
      minHeight: 48,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colours.primary,
      paddingHorizontal: 16,
    },
    primaryButtonText: { fontSize: 15, fontWeight: "700" },
    disabled: { opacity: 0.55 },
    switchButton: { alignItems: "center", paddingVertical: 14 },
    switchText: {
      color: colours.textSecondary,
      fontSize: 13,
      lineHeight: 18,
      textAlign: "center",
    },
    dividerRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginVertical: 8,
    },
    divider: {
      flex: 1,
      height: StyleSheet.hairlineWidth,
      backgroundColor: colours.border,
    },
    dividerText: { color: colours.textSecondary, fontSize: 12 },
  });

export default AuthForm;
