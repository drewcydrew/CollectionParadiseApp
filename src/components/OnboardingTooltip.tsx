import React, { useEffect, useRef } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";

interface OnboardingTooltipProps {
  visible: boolean;
  title: string;
  message: string;
  onDismiss: () => void;
  /** Optional icon name from Ionicons to display above the title */
  iconName?: keyof typeof Ionicons.glyphMap;
}

const OnboardingTooltip: React.FC<OnboardingTooltipProps> = ({
  visible,
  title,
  message,
  onDismiss,
  iconName,
}) => {
  const { colours } = useTheme();
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(40)).current;
  const useNativeDriver = Platform.OS !== "web";

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 280,
          useNativeDriver,
        }),
        Animated.spring(slideAnim, {
          toValue: 0,
          tension: 60,
          friction: 10,
          useNativeDriver,
        }),
      ]).start();
    } else {
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 180,
        useNativeDriver,
      }).start();
      slideAnim.setValue(40);
    }
  }, [visible, fadeAnim, slideAnim]);

  const themedStyles = styles(colours);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onDismiss}
    >
      <Animated.View style={[themedStyles.backdrop, { opacity: fadeAnim }]}>
        <TouchableOpacity
          style={themedStyles.backdropTouchable}
          activeOpacity={1}
          onPress={onDismiss}
        />
        <Animated.View
          style={[
            themedStyles.card,
            { transform: [{ translateY: slideAnim }] },
          ]}
        >
          {iconName && (
            <View style={themedStyles.iconContainer}>
              <Ionicons name={iconName} size={36} color={colours.primary} />
            </View>
          )}
          <Text style={themedStyles.title}>{title}</Text>
          <Text style={themedStyles.message}>{message}</Text>
          <TouchableOpacity
            style={themedStyles.dismissButton}
            onPress={onDismiss}
            activeOpacity={0.8}
          >
            <Text style={themedStyles.dismissText}>Got it</Text>
          </TouchableOpacity>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
};

const styles = (colours: ReturnType<typeof useTheme>["colours"]) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.55)",
      justifyContent: "flex-end",
      alignItems: "center",
    },
    backdropTouchable: {
      ...StyleSheet.absoluteFillObject,
    },
    card: {
      width: "100%",
      backgroundColor: colours.panelBackground,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      paddingHorizontal: 24,
      paddingTop: 24,
      paddingBottom: Platform.OS === "ios" ? 40 : 28,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: -4 },
            shadowOpacity: 0.15,
            shadowRadius: 12,
            elevation: 16,
          }
        : null),
      alignItems: "center",
    },
    iconContainer: {
      marginBottom: 12,
    },
    title: {
      fontSize: 20,
      fontWeight: "700",
      color: colours.text,
      textAlign: "center",
      marginBottom: 10,
    },
    message: {
      fontSize: 15,
      color: colours.text,
      opacity: 0.75,
      textAlign: "center",
      lineHeight: 22,
      marginBottom: 24,
    },
    dismissButton: {
      backgroundColor: colours.primary,
      paddingVertical: 14,
      paddingHorizontal: 40,
      borderRadius: 12,
      alignItems: "center",
      width: "100%",
    },
    dismissText: {
      color: colours.panelBackground,
      fontSize: 16,
      fontWeight: "700",
    },
  });

export default OnboardingTooltip;
