import React, { useEffect, useRef } from "react";
import {
  StyleSheet,
  Text,
  View,
  Animated,
  TouchableOpacity,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";

interface SuccessNotificationProps {
  visible: boolean;
  message: string;
  onDismiss: () => void;
  duration?: number; // Auto-dismiss duration in milliseconds
}

/**
 * SuccessNotification Component
 *
 * Cross-platform success notification that works on native and web.
 * Features:
 * - Animated slide-in/slide-out from top
 * - Auto-dismiss after specified duration
 * - Manual dismiss by tapping
 * - Green success styling with checkmark icon
 * - Safe area handling for different devices
 */
const SuccessNotification: React.FC<SuccessNotificationProps> = ({
  visible,
  message,
  onDismiss,
  duration = 4000, // 4 seconds default
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const slideAnim = useRef(new Animated.Value(-100)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const useNativeDriver = Platform.OS !== "web";

  useEffect(() => {
    if (visible) {
      // Clear any existing timeout
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }

      // Animate in
      Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: 0,
          useNativeDriver,
          tension: 100,
          friction: 8,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 300,
          useNativeDriver,
        }),
      ]).start();

      // Auto-dismiss after duration
      timeoutRef.current = setTimeout(() => {
        handleDismiss();
      }, duration);
    } else {
      // Animate out
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: -100,
          duration: 250,
          useNativeDriver,
        }),
        Animated.timing(opacityAnim, {
          toValue: 0,
          duration: 250,
          useNativeDriver,
        }),
      ]).start();
    }

    // Cleanup timeout on unmount
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [visible, duration, slideAnim, opacityAnim]);

  const handleDismiss = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    onDismiss();
  };

  if (!visible) {
    return null;
  }

  return (
    <Animated.View
      style={[
        themedStyles.container,
        {
          transform: [{ translateY: slideAnim }],
          opacity: opacityAnim,
          pointerEvents: "box-none",
        },
      ]}
    >
      <TouchableOpacity
        style={themedStyles.notification}
        onPress={handleDismiss}
        activeOpacity={0.9}
      >
        <View style={themedStyles.iconContainer}>
          <Ionicons name="checkmark-circle" size={24} color="#fff" />
        </View>
        <Text style={themedStyles.message} numberOfLines={2}>
          {message}
        </Text>
        <TouchableOpacity
          style={themedStyles.dismissButton}
          onPress={handleDismiss}
        >
          <Ionicons name="close" size={18} color="#fff" />
        </TouchableOpacity>
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      position: "absolute",
      top: Platform.OS === "web" ? 20 : 50, // Account for different safe areas
      left: 16,
      right: 16,
      zIndex: 9999,
      elevation: 9999,
    },
    notification: {
      backgroundColor: colours.primary,
      borderRadius: 12,
      padding: 16,
      flexDirection: "row",
      alignItems: "center",
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 8,
            elevation: 8,
          }
        : null),
      minHeight: 60,
    },
    iconContainer: {
      marginRight: 12,
    },
    message: {
      flex: 1,
      fontSize: 16,
      fontWeight: "600",
      color: "#fff",
      lineHeight: 22,
    },
    dismissButton: {
      marginLeft: 12,
      padding: 4,
    },
  });

export default SuccessNotification;
