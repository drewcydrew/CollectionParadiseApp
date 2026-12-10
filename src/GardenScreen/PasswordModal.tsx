import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Platform,
  TextInput,
  ActivityIndicator,
  Modal,
  useColorScheme,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { StackNavigationProp } from "@react-navigation/stack";
import { RootStackParamList } from "../types/types";
import { useSavedCrops } from "../context/SavedCrops";
import { Ionicons } from "@expo/vector-icons";
import RenameCropModal from "./RenameCropModal";
import ShareCropModal from "./ShareCropModal";
import CropActionModal from "./CropActionModal";
import GardenSelector from "./GardenSelectorModal";
import { lightColours, darkColours } from "../styles/colours";

const PasswordModal = ({
  visible,
  onClose,
  onSubmit,
  gardenName,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (password: string) => void;
  gardenName: string;
}) => {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  // Use colour scheme
  const colorScheme = useColorScheme();
  const colours = colorScheme === "dark" ? darkColours : lightColours;
  const themedStyles = styles(colours);

  const handleSubmit = () => {
    if (!password.trim()) {
      setError("Password cannot be empty");
      return;
    }
    setError("");
    onSubmit(password.trim());
  };

  const closeAndReset = () => {
    setPassword("");
    setError("");
    onClose();
  };

  return (
    <Modal
      animationType="slide"
      transparent={true}
      visible={visible}
      onRequestClose={closeAndReset}
    >
      <View style={themedStyles.passwordModalContainer}>
        <View style={themedStyles.passwordModalContent}>
          <Text style={themedStyles.passwordModalTitle}>Password Required</Text>
          <Text style={themedStyles.passwordModalSubtitle}>
            Enter password to delete "{gardenName}"
          </Text>

          <TextInput
            style={themedStyles.passwordInput}
            value={password}
            onChangeText={setPassword}
            placeholder="Enter password"
            secureTextEntry
            autoCapitalize="none"
            autoFocus
          />

          {error ? (
            <Text style={themedStyles.passwordError}>{error}</Text>
          ) : null}

          <View style={themedStyles.passwordButtonRow}>
            <TouchableOpacity
              style={themedStyles.passwordButtonCancel}
              onPress={closeAndReset}
            >
              <Text style={themedStyles.passwordButtonTextCancel}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={themedStyles.passwordButtonDelete}
              onPress={handleSubmit}
            >
              <Text style={themedStyles.passwordButtonTextDelete}>Delete</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

// Move styles into a function that takes colours as argument
const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    passwordModalContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: "rgba(0, 0, 0, 0.5)",
    },
    passwordModalContent: {
      backgroundColor: colours.panelBackground,
      borderRadius: 12,
      padding: 20,
      width: "80%",
      maxWidth: 400,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.25,
            shadowRadius: 3.84,
            elevation: 5,
          }
        : null),
    },
    passwordModalTitle: {
      fontSize: 18,
      fontWeight: "bold",
      color: colours.text,
      marginBottom: 8,
      textAlign: "center",
    },
    passwordModalSubtitle: {
      fontSize: 15,
      color: colours.text,
      marginBottom: 16,
      textAlign: "center",
    },
    passwordInput: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 5,
      padding: 10,
      marginVertical: 10,
      fontSize: 16,
      color: colours.text,
      backgroundColor: colours.background,
    },
    passwordError: {
      color: "#d9534f",
      fontSize: 14,
      marginBottom: 10,
    },
    passwordButtonRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginTop: 20,
    },
    passwordButtonCancel: {
      flex: 1,
      backgroundColor: colours.panelBackground,
      borderRadius: 5,
      padding: 10,
      alignItems: "center",
      marginRight: 10,
      borderWidth: 1,
      borderColor: colours.border,
    },
    passwordButtonDelete: {
      flex: 1,
      backgroundColor: "rgba(217, 83, 79, 0.1)",
      borderColor: "#d9534f",
      borderWidth: 1,
      borderRadius: 5,
      padding: 10,
      alignItems: "center",
    },
    passwordButtonTextCancel: {
      color: colours.text,
      fontWeight: "bold",
    },
    passwordButtonTextDelete: {
      color: "#d9534f",
      fontWeight: "bold",
    },
  });

export default PasswordModal;
