import React, { useEffect } from "react";
import { Animated, Text, StyleSheet, View, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";

interface HarvestAutosaveIndicatorProps {
  isAutosaving: boolean;
  hasPendingChanges: boolean;
  lastSaved: Date | null;
  saveButtonOpacity: any;
}

const HarvestAutosaveIndicator: React.FC<HarvestAutosaveIndicatorProps> = ({
  isAutosaving,
  hasPendingChanges,
  lastSaved,
  saveButtonOpacity,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  // Show indicator when there are pending changes or actively saving
  const shouldShow = isAutosaving || hasPendingChanges;

  // Animate indicator visibility
  useEffect(() => {
    Animated.timing(saveButtonOpacity, {
      toValue: shouldShow ? 1 : 0,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, [shouldShow, saveButtonOpacity]);

  // Format last saved time
  const getLastSavedText = () => {
    if (!lastSaved) return null;

    const now = new Date();
    const diffInSeconds = Math.floor(
      (now.getTime() - lastSaved.getTime()) / 1000,
    );

    if (diffInSeconds < 60) {
      return "Saved just now";
    } else if (diffInSeconds < 3600) {
      const minutes = Math.floor(diffInSeconds / 60);
      return `Saved ${minutes}m ago`;
    } else {
      return `Saved ${lastSaved.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })}`;
    }
  };

  if (!shouldShow && !lastSaved) return null;

  return (
    <Animated.View
      style={[
        themedStyles.indicatorContainer,
        {
          opacity: saveButtonOpacity,
          transform: [
            {
              translateY: saveButtonOpacity.interpolate({
                inputRange: [0, 1],
                outputRange: [-50, 0],
              }),
            },
          ],
        },
      ]}
    >
      <View
        style={[
          themedStyles.indicator,
          isAutosaving && themedStyles.indicatorSaving,
          hasPendingChanges && !isAutosaving && themedStyles.indicatorPending,
        ]}
      >
        <Ionicons
          name={
            isAutosaving
              ? "sync"
              : hasPendingChanges
                ? "ellipse"
                : "checkmark-circle"
          }
          size={16}
          color={
            isAutosaving
              ? colours.idleText
              : hasPendingChanges
                ? colours.secondary
                : colours.primary
          }
          style={[
            themedStyles.indicatorIcon,
            isAutosaving && themedStyles.indicatorIconSaving,
          ]}
        />
        <Text style={themedStyles.indicatorText}>
          {isAutosaving
            ? "Saving..."
            : hasPendingChanges
              ? "Pending changes"
              : getLastSavedText() || "Saved"}
        </Text>
      </View>
    </Animated.View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    indicatorContainer: {
      position: "absolute",
      top: 60,
      right: 20,
      alignItems: "flex-end",
      zIndex: 1000,
    },
    indicator: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colours.panelBackground,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 16,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.15,
            shadowRadius: 2,
            elevation: 3,
          }
        : null),
      borderWidth: 1,
      borderColor: colours.border,
      minWidth: 100,
      justifyContent: "center",
    },
    indicatorSaving: {
      backgroundColor: colours.background,
      borderColor: colours.border,
    },
    indicatorPending: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.secondary,
    },
    indicatorIcon: {
      marginRight: 6,
    },
    indicatorIconSaving: {
      // Could add rotation animation here if desired
    },
    indicatorText: {
      color: colours.text,
      fontSize: 12,
      fontWeight: "500",
      opacity: 0.8,
    },
  });

export default HarvestAutosaveIndicator;
