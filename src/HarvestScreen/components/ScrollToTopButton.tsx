import React, { useEffect, useRef, useState } from "react";
import { Animated, Platform, StyleSheet, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";

interface ScrollToTopButtonProps {
  visible: boolean;
  onPress: () => void;
}

/**
 * ScrollToTopButton Component
 *
 * Floating button that appears once the user has scrolled past a threshold,
 * allowing quick return to the top of the list.
 *
 * - Positioned bottom-left to avoid overlapping FloatingActionButtons (bottom-right).
 * - Fades and scales in/out with animation when visibility changes.
 * - Unmounts from the tree after it fades out so it doesn't intercept touches.
 */
const ScrollToTopButton: React.FC<ScrollToTopButtonProps> = ({
  visible,
  onPress,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const useNativeDriver = Platform.OS !== "web";

  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.8)).current;

  // Keep the button mounted during fade-out so animation can finish.
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver,
        }),
        Animated.spring(scale, {
          toValue: 1,
          useNativeDriver,
          tension: 120,
          friction: 8,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 0,
          duration: 180,
          useNativeDriver,
        }),
        Animated.timing(scale, {
          toValue: 0.8,
          duration: 180,
          useNativeDriver,
        }),
      ]).start(({ finished }) => {
        if (finished) {
          setMounted(false);
        }
      });
    }
  }, [visible, opacity, scale]);

  if (!mounted && !visible) {
    return null;
  }

  return (
    <Animated.View
      style={[
        themedStyles.container,
        {
          opacity,
          transform: [{ scale }],
          pointerEvents: visible ? "box-none" : "none",
        },
      ]}
    >
      <TouchableOpacity
        style={themedStyles.button}
        onPress={onPress}
        activeOpacity={0.7}
      >
        <Ionicons name="arrow-up" size={24} color={colours.text} />
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      position: "absolute",
      bottom: 88,
      right: 20,
      zIndex: 999,
    },
    button: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 1,
      width: 56,
      height: 56,
      borderRadius: 28,
      justifyContent: "center",
      alignItems: "center",
      ...(Platform.OS === "android" && {
        elevation: 6,
      }),
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.3,
            shadowRadius: 3,
          }
        : null),
      ...(Platform.OS === "web" && {
        // @ts-ignore - cursor is web-only
        cursor: "pointer",
        // @ts-ignore - userSelect is web-only
        userSelect: "none",
      }),
    },
  });

export default ScrollToTopButton;
