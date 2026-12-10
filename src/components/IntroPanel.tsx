import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Image,
  TouchableOpacity,
  Platform,
} from "react-native";
import { useTheme } from "../context/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import colours from "../styles/colours";

interface IntroPanelProps {
  appName: string;
  onContinue: () => void;
  hasAcceptedPrivacy?: boolean; // New prop to track privacy policy status
}

const IntroPanel = ({
  appName,
  onContinue,
  hasAcceptedPrivacy = false,
}: IntroPanelProps) => {
  // Animation refs
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.9)).current;
  const useNativeDriver = Platform.OS !== "web";

  // Animation state
  const [animationComplete, setAnimationComplete] = useState(false);

  // Run animation on mount
  useEffect(() => {
    // Add small delay to prevent race conditions
    const animationTimeout = setTimeout(() => {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 800,
          useNativeDriver,
        }),
        Animated.timing(scaleAnim, {
          toValue: 1,
          duration: 800,
          useNativeDriver,
        }),
      ]).start(() => {
        setAnimationComplete(true);
      });
    }, 100);

    return () => clearTimeout(animationTimeout);
  }, [fadeAnim, scaleAnim]);

  // Determine the button text based on privacy status
  const buttonText = hasAcceptedPrivacy ? "Continue" : "Privacy Policy";
  const buttonIcon = hasAcceptedPrivacy ? "arrow-forward" : "document-text";

  return (
    <Animated.View
      style={[
        styles.content,
        {
          opacity: fadeAnim,
          transform: [{ scale: scaleAnim }],
        },
      ]}
    >
      {/* Logo */}
      <View style={styles.logoContainer}>
        <Image
          source={require("../../assets/SplashImage.png")}
          style={styles.logo}
          resizeMode="contain"
        />
      </View>

      {/* App Name */}
      <Text style={styles.appName}>{appName}</Text>

      {/* Tagline */}
      <Text style={styles.tagline}>Manage collections of books</Text>

      {/* Show button after animation completes */}
      {animationComplete && (
        <Animated.View style={{ opacity: fadeAnim }}>
          <TouchableOpacity
            style={styles.getStartedButton}
            onPress={onContinue}
            activeOpacity={0.8}
          >
            <Text style={styles.getStartedText}>{buttonText}</Text>
            <Ionicons
              name={buttonIcon}
              size={18}
              color="#FFFFFF"
              style={{ marginLeft: 8 }}
            />
          </TouchableOpacity>
        </Animated.View>
      )}

      {/* Loading dots only show before animation completes */}
      {!animationComplete && (
        <View style={styles.loadingDotsContainer}>
          <Animated.View style={[styles.loadingDot, { opacity: fadeAnim }]} />
          <Animated.View
            style={[
              styles.loadingDot,
              { opacity: fadeAnim, marginHorizontal: 8 },
            ]}
          />
          <Animated.View style={[styles.loadingDot, { opacity: fadeAnim }]} />
        </View>
      )}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  content: {
    width: "80%",
    alignItems: "center",
    backgroundColor: colours.panelBackground,
    borderColor: colours.border,
    borderWidth: 1,
    padding: 24,
    marginVertical: 8,
    borderRadius: 12,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 4,
  },
  logoContainer: {
    width: 150,
    height: 150,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 24,
    borderRadius: 12,
    backgroundColor: "transparent",
    borderColor: colours.border,
    borderWidth: 1,
    overflow: "hidden",
  },
  logo: {
    width: 140,
    height: 140,
  },
  appName: {
    fontSize: 28,
    fontWeight: "bold",
    color: colours.text,
    marginBottom: 12,
    textAlign: "center",
  },
  tagline: {
    fontSize: 16,
    color: colours.text,
    marginBottom: 32,
    textAlign: "center",
  },
  loadingDotsContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 24,
  },
  loadingDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colours.text,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1,
    elevation: 2,
  },
  getStartedButton: {
    backgroundColor: colours.text,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 25,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 32,
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    minWidth: 180,
  },
  getStartedText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
});

export default IntroPanel;
