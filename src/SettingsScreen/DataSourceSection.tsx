import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Platform,
  TextInput,
} from "react-native";
import { useSettings } from "../context/EndpointSettings";
import { lightColours } from "../styles/colours";
import { useTheme } from "../context/ThemeContext";
import CustomPicker from "../components/CustomPicker";
import { updateFirebaseInstances } from "../api/firebase/FirebaseService";

const DataSourceSection: React.FC = () => {
  const {
    selectedConfig,
    availableConfigs,
    updateEndpointConfig,
    enrollTenantWithAccessCode,
    validatePassword,
  } = useSettings();

  const [selectedConfigLabel, setSelectedConfigLabel] = useState(
    selectedConfig.label,
  );
  const [isSaving, setIsSaving] = useState(false);
  const [password, setPassword] = useState("");
  const [showPasswordError, setShowPasswordError] = useState(false);
  const [accessCode, setAccessCode] = useState("");
  const [accessCodeMessage, setAccessCodeMessage] = useState<string | null>(
    null,
  );
  const [accessCodeMessageType, setAccessCodeMessageType] = useState<
    "success" | "error" | null
  >(null);
  const [isEnrolling, setIsEnrolling] = useState(false);

  const { colours } = useTheme();
  const themedStyles = styles(colours);

  useEffect(() => {
    setSelectedConfigLabel(selectedConfig.label);
    setPassword("");
    setShowPasswordError(false);
  }, [selectedConfig.label]);

  const handleSave = async () => {
    setIsSaving(true);
    setShowPasswordError(false);

    try {
      const isChangingEndpoint = selectedConfigLabel !== selectedConfig.label;

      const targetConfig = availableConfigs.find(
        (c) => c.label === selectedConfigLabel,
      );

      if (
        targetConfig?.requiresPassword &&
        !validatePassword(selectedConfigLabel, password)
      ) {
        setShowPasswordError(true);
        setIsSaving(false);
        return;
      }

      await updateEndpointConfig(selectedConfigLabel, password);

      const newConfig = availableConfigs.find(
        (c) => c.label === selectedConfigLabel,
      );
      if (newConfig) {
        updateFirebaseInstances(newConfig.firebaseConfig);
      }

      setPassword("");
      setShowPasswordError(false);

      if (isChangingEndpoint) {
        Alert.alert(
          "Endpoint Changed",
          `Successfully switched to ${selectedConfigLabel}. Your current garden has been reset to Demo and will load from the new data source.`,
        );
      } else {
        Alert.alert("Success", "Configuration updated successfully");
      }
    } catch (error: any) {
      if (error.message === "Invalid password") {
        setShowPasswordError(true);
      } else {
        Alert.alert("Error", "Failed to save configuration settings");
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfigChange = (value: string | string[]) => {
    const stringValue = Array.isArray(value) ? value[0] : value;
    setSelectedConfigLabel(stringValue);
    setPassword("");
    setShowPasswordError(false);
  };

  const handleAccessCodeSubmit = async () => {
    const trimmedCode = accessCode.trim();
    if (!trimmedCode) {
      setAccessCodeMessageType("error");
      setAccessCodeMessage("Please enter an access code.");
      return;
    }

    setIsEnrolling(true);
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
      setIsEnrolling(false);
    }
  };

  const selectedOption = availableConfigs.find(
    (config) => config.label === selectedConfigLabel,
  );

  const renderPasswordFields = () => (
    <>
      <Text style={themedStyles.passwordLabel}>Password Required:</Text>
      <TextInput
        style={[
          themedStyles.passwordInput,
          showPasswordError && themedStyles.passwordInputError,
        ]}
        value={password}
        onChangeText={(text) => {
          setPassword(text);
          setShowPasswordError(false);
        }}
        placeholder="Enter password"
        placeholderTextColor={colours.idleText}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
      />
      {showPasswordError && (
        <Text style={themedStyles.passwordError}>Incorrect password</Text>
      )}
    </>
  );

  const renderWebPasswordFields = () => (
    <>
      <label
        style={
          {
            fontSize: 14,
            fontWeight: 500,
            color: colours.text,
            marginBottom: 8,
            textAlign: "center",
            width: "100%",
            display: "block",
          } as any
        }
      >
        Password Required:
      </label>
      <input
        type="password"
        value={password}
        onChange={(event) => {
          setPassword(event.target.value);
          setShowPasswordError(false);
        }}
        placeholder="Enter password"
        autoCapitalize="none"
        autoCorrect="off"
        autoComplete="current-password"
        style={
          {
            width: "100%",
            maxWidth: 320,
            minHeight: 44,
            padding: "12px 14px",
            border: `1px solid ${showPasswordError ? colours.warning || "#ff6b6b" : colours.border}`,
            borderRadius: 6,
            backgroundColor: colours.panelBackground,
            color: colours.text,
            fontSize: 16,
            textAlign: "center",
            outline: "none",
            boxSizing: "border-box",
          } as any
        }
      />
      {showPasswordError && (
        <div
          style={
            {
              fontSize: 12,
              color: colours.warning || "#ff6b6b",
              textAlign: "center",
              marginTop: 4,
              width: "100%",
            } as any
          }
        >
          Incorrect password
        </div>
      )}
    </>
  );

  return (
    <View style={themedStyles.section}>
      <Text style={themedStyles.sectionLabel}>Data Source</Text>
      <View style={themedStyles.card}>
        {availableConfigs.length > 0 ? (
          <View style={themedStyles.pickerContainer}>
            <CustomPicker
              value={selectedConfigLabel}
              onValueChange={handleConfigChange}
              options={availableConfigs.map((config) => ({
                label: config.label,
                value: config.label,
              }))}
              label=""
            />
          </View>
        ) : (
          <Text style={themedStyles.description}>
            Loading tenant options from the shared Firestore catalog...
          </Text>
        )}

        <View style={themedStyles.accessCodeContainer}>
          <Text style={themedStyles.accessCodeLabel}>Access Code</Text>
          <TextInput
            style={themedStyles.accessCodeInput}
            value={accessCode}
            onChangeText={(text) => {
              setAccessCode(text);
              if (accessCodeMessage) {
                setAccessCodeMessage(null);
                setAccessCodeMessageType(null);
              }
            }}
            placeholder="Enter access code"
            placeholderTextColor={colours.idleText}
            autoCapitalize="characters"
            autoCorrect={false}
          />
          <TouchableOpacity
            style={[
              themedStyles.accessCodeButton,
              isEnrolling && themedStyles.buttonDisabled,
            ]}
            onPress={handleAccessCodeSubmit}
            disabled={isEnrolling}
          >
            <Text style={themedStyles.accessCodeButtonText}>
              {isEnrolling ? "Enrolling..." : "Enroll"}
            </Text>
          </TouchableOpacity>
          {accessCodeMessage && (
            <Text
              style={[
                themedStyles.accessCodeFeedback,
                accessCodeMessageType === "success"
                  ? themedStyles.accessCodeSuccess
                  : themedStyles.accessCodeError,
              ]}
            >
              {accessCodeMessage}
            </Text>
          )}
        </View>

        {selectedOption && (
          <>
            <Text style={themedStyles.description}>
              {selectedOption.description}
            </Text>

            {selectedOption.requiresPassword &&
              selectedConfigLabel !== selectedConfig.label &&
              (Platform.OS === "web" ? (
                <form
                  style={{
                    marginTop: 16,
                    marginBottom: 8,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    width: "100%",
                    gap: 4,
                  }}
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!isSaving) {
                      handleSave();
                    }
                  }}
                >
                  {renderWebPasswordFields()}
                </form>
              ) : (
                <View style={themedStyles.passwordContainer}>
                  {renderPasswordFields()}
                </View>
              ))}

            {selectedConfigLabel !== selectedConfig.label && (
              <View style={themedStyles.buttonRow}>
                <TouchableOpacity
                  style={[themedStyles.button, themedStyles.saveButton]}
                  onPress={handleSave}
                  disabled={isSaving}
                >
                  <Text style={themedStyles.saveButtonText}>
                    {isSaving ? "Saving..." : "Apply"}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        )}
      </View>
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    section: {
      marginBottom: 16,
    },
    sectionLabel: {
      fontSize: 12,
      fontWeight: "700",
      color: colours.textSecondary,
      textTransform: "uppercase",
      letterSpacing: 0.9,
      marginBottom: 8,
      marginLeft: 4,
    },
    card: {
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
      padding: 14,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.06,
            shadowRadius: 3,
            elevation: 1,
          }
        : null),
    },
    pickerContainer: {
      marginBottom: 10,
    },
    description: {
      fontSize: 14,
      color: colours.textSecondary,
      marginBottom: 6,
      lineHeight: 20,
    },
    buttonRow: {
      flexDirection: "row",
      justifyContent: "flex-start",
      marginTop: 10,
    },
    button: {
      paddingVertical: 12,
      paddingHorizontal: 32,
      borderRadius: 8,
      alignItems: "center",
      minWidth: 120,
    },
    saveButton: {
      backgroundColor: colours.primary,
    },
    buttonDisabled: {
      opacity: 0.6,
    },
    saveButtonText: {
      color: colours.background,
      fontSize: 16,
      fontWeight: "600",
    },
    accessCodeContainer: {
      marginTop: 12,
      marginBottom: 18,
      gap: 8,
    },
    accessCodeLabel: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.text,
    },
    accessCodeInput: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      paddingVertical: 12,
      paddingHorizontal: 14,
      fontSize: 15,
      backgroundColor: colours.background,
      color: colours.text,
    },
    accessCodeButton: {
      backgroundColor: colours.primary,
      paddingVertical: 12,
      borderRadius: 8,
      alignItems: "center",
    },
    accessCodeButtonText: {
      color: colours.background,
      fontSize: 15,
      fontWeight: "700",
    },
    accessCodeFeedback: {
      fontSize: 12,
      lineHeight: 18,
      marginTop: 2,
    },
    accessCodeSuccess: {
      color: colours.primary,
    },
    accessCodeError: {
      color: colours.warning || "#ff6b6b",
    },
    passwordContainer: {
      marginTop: 16,
      marginBottom: 8,
    },
    passwordLabel: {
      fontSize: 14,
      fontWeight: "500",
      color: colours.text,
      marginBottom: 8,
      textAlign: "center",
    },
    passwordInput: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 6,
      padding: 12,
      fontSize: 16,
      backgroundColor: colours.background,
      color: colours.text,
      textAlign: "center",
    },
    passwordInputError: {
      borderColor: colours.warning || "#ff6b6b",
    },
    passwordError: {
      fontSize: 12,
      color: colours.warning || "#ff6b6b",
      textAlign: "center",
      marginTop: 4,
    },
  });

export default DataSourceSection;
