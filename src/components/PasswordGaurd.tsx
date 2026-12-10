import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  useColorScheme,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { lightColours, darkColours } from "../styles/colours";

interface PasswordGuardProps {
  onPasswordCorrect: () => void;
  contactInfo?: string;
}

const PasswordGuard: React.FC<PasswordGuardProps> = ({
  onPasswordCorrect,
  contactInfo = "your administrator",
}) => {
  const colorScheme = useColorScheme();
  const colours = colorScheme === "dark" ? darkColours : lightColours;
  const themedStyles = styles(colours);

  const [password, setPassword] = useState("");
  const [isSecure, setIsSecure] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticating, setIsAuthenticating] = useState(false);

  // Set your password here - you can change this to whatever you want
  const CORRECT_PASSWORD = "Paradise25";
  const AUTH_KEY = "collection_paradise_authenticatedDev";

  // Check if user is already authenticated when component mounts
  useEffect(() => {
    checkExistingAuth();
  }, []);

  const checkExistingAuth = async () => {
    try {
      const isAuthenticated = await AsyncStorage.getItem(AUTH_KEY);
      if (isAuthenticated === "true") {
        // User is already authenticated, proceed without showing password screen
        onPasswordCorrect();
        return;
      }
    } catch (error) {
      console.error("Error checking authentication status:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const storeAuthStatus = async () => {
    try {
      await AsyncStorage.setItem(AUTH_KEY, "true");
    } catch (error) {
      console.error("Error storing authentication status:", error);
    }
  };

  const handleSubmit = async () => {
    if (password === CORRECT_PASSWORD) {
      setIsAuthenticating(true);
      await storeAuthStatus();
      setIsAuthenticating(false);
      onPasswordCorrect();
    } else {
      Alert.alert(
        "Incorrect Password",
        "Please enter the correct product key."
      );
      setPassword("");
    }
  };

  // Show loading spinner while checking existing authentication
  if (isLoading) {
    return (
      <View style={themedStyles.container}>
        <ActivityIndicator size="large" color={colours.text} />
        <Text style={themedStyles.loadingText}>Checking authentication...</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={themedStyles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}
    >
      <View style={themedStyles.content}>
        <Ionicons
          name="lock-closed-outline"
          size={64}
          color={colours.text}
          style={themedStyles.lockIcon}
        />

        <Text style={themedStyles.title}>Product Key Required</Text>

        <Text style={themedStyles.description}>
          A product key is required to use Collection Paradise.{"\n"}
          For assistance, contact {contactInfo}.
        </Text>

        <View style={themedStyles.inputContainer}>
          <TextInput
            style={themedStyles.input}
            placeholder="Enter product key"
            placeholderTextColor={colours.text + "80"}
            value={password}
            onChangeText={setPassword}
            secureTextEntry={isSecure}
            onSubmitEditing={handleSubmit}
            returnKeyType="done"
            editable={!isAuthenticating}
          />
          <TouchableOpacity
            style={themedStyles.eyeButton}
            onPress={() => setIsSecure(!isSecure)}
            disabled={isAuthenticating}
          >
            <Ionicons
              name={isSecure ? "eye-off-outline" : "eye-outline"}
              size={20}
              color={colours.text}
            />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[
            themedStyles.submitButton,
            isAuthenticating && themedStyles.disabledButton,
          ]}
          onPress={handleSubmit}
          disabled={!password.trim() || isAuthenticating}
        >
          {isAuthenticating ? (
            <ActivityIndicator color={colours.text} size="small" />
          ) : (
            <Text style={themedStyles.submitButtonText}>Continue</Text>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: colours.background,
      padding: 24,
    },
    content: {
      width: "100%",
      maxWidth: 400,
      alignItems: "center",
    },
    lockIcon: {
      marginBottom: 24,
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
    inputContainer: {
      width: "100%",
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colours.panelBackground,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colours.border,
      marginBottom: 24,
    },
    input: {
      flex: 1,
      padding: 16,
      fontSize: 16,
      color: colours.text,
    },
    eyeButton: {
      padding: 16,
    },
    submitButton: {
      width: "100%",
      backgroundColor: colours.panelBackground,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colours.border,
      padding: 16,
      alignItems: "center",
    },
    disabledButton: {
      opacity: 0.6,
    },
    submitButtonText: {
      fontSize: 18,
      fontWeight: "bold",
      color: colours.text,
    },
    loadingText: {
      color: colours.text,
      marginTop: 16,
      fontSize: 16,
    },
  });

export default PasswordGuard;
