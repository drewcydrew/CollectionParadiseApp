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
import { EndpointConfig } from "../../context/EndpointSettings";
import { useTheme } from "../../context/ThemeContext";
import { readableTextOn } from "../../utils/colourContrast";

interface TenantSelectionPanelProps {
  availableConfigs: EndpointConfig[];
  isLoadingServices: boolean;
  selectedTenantLabel: string | null;
  tenantPassword: string;
  tenantError: string | null;
  isSavingTenant: boolean;
  accessCode: string;
  accessCodeMessage: string | null;
  accessCodeMessageType: "success" | "error" | null;
  isEnrollingTenant: boolean;
  showCancelButton: boolean;
  onTenantSelect: (tenantLabel: string) => void;
  onTenantPasswordChange: (text: string) => void;
  onContinue: () => void;
  onAccessCodeChange: (text: string) => void;
  onAccessCodeEnroll: () => void;
  onCancel: () => void;
}

const TenantSelectionPanel: React.FC<TenantSelectionPanelProps> = (props) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const primaryText = readableTextOn(colours.primary);
  const selectedTenant = props.selectedTenantLabel
    ? props.availableConfigs.find(
        (config) => config.label === props.selectedTenantLabel,
      )
    : null;
  const canContinue =
    Boolean(selectedTenant) &&
    (!selectedTenant?.requiresPassword || Boolean(props.tenantPassword.trim()));

  return (
    <View style={themedStyles.container}>
      <Text style={themedStyles.title}>Choose your library service</Text>
      <Text style={themedStyles.subtitle}>
        Your selection controls which library data and tools are available.
      </Text>

      {props.tenantError && (
        <View accessibilityRole="alert" style={themedStyles.errorNotice}>
          <Ionicons
            name="alert-circle-outline"
            size={18}
            color={colours.warning}
          />
          <Text style={themedStyles.noticeText}>{props.tenantError}</Text>
        </View>
      )}

      <View style={themedStyles.options}>
        {props.availableConfigs.length === 0 ? (
          <View style={themedStyles.emptyState}>
            {props.isLoadingServices ? (
              <ActivityIndicator color={colours.primary} size="small" />
            ) : (
              <>
                <Ionicons
                  name="library-outline"
                  size={28}
                  color={colours.textSecondary}
                />
                <Text style={themedStyles.emptyTitle}>
                  No library services yet
                </Text>
                <Text style={themedStyles.emptyText}>
                  Services you have access to will be listed here. Check
                  you&apos;re signed in with the right account, or, if
                  you&apos;re new, enter the access code you were given below.
                </Text>
              </>
            )}
          </View>
        ) : (
          props.availableConfigs.map((config) => {
            const isSelected = props.selectedTenantLabel === config.label;
            return (
              <TouchableOpacity
                key={config.label}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
                activeOpacity={0.75}
                disabled={props.isSavingTenant}
                onPress={() => props.onTenantSelect(config.label)}
                style={[
                  themedStyles.option,
                  isSelected && themedStyles.optionSelected,
                ]}
              >
                <View style={themedStyles.optionText}>
                  <Text style={themedStyles.optionTitle}>{config.label}</Text>
                  <Text style={themedStyles.optionSubtitle}>
                    {config.description}
                  </Text>
                </View>
                <Ionicons
                  name="chevron-forward-outline"
                  size={18}
                  color={colours.text}
                />
              </TouchableOpacity>
            );
          })
        )}
      </View>

      {selectedTenant?.requiresPassword && (
        <View style={themedStyles.passwordSection}>
          <Text style={themedStyles.label}>Tenancy password</Text>
          <TextInput
            accessibilityLabel="Tenancy password"
            autoCapitalize="none"
            autoComplete="current-password"
            autoCorrect={false}
            editable={!props.isSavingTenant}
            onChangeText={props.onTenantPasswordChange}
            onSubmitEditing={canContinue ? props.onContinue : undefined}
            placeholder="Enter tenancy password"
            placeholderTextColor={colours.idleText}
            returnKeyType="done"
            secureTextEntry
            style={themedStyles.input}
            value={props.tenantPassword}
          />
        </View>
      )}

      {props.availableConfigs.length > 0 && (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{
          disabled: !canContinue,
          busy: props.isSavingTenant,
        }}
        disabled={!canContinue || props.isSavingTenant}
        onPress={props.onContinue}
        style={[
          themedStyles.primaryButton,
          (!canContinue || props.isSavingTenant) && themedStyles.disabled,
        ]}
      >
        {props.isSavingTenant ? (
          <ActivityIndicator color={primaryText} size="small" />
        ) : (
          <Text
            style={[themedStyles.primaryButtonText, { color: primaryText }]}
          >
            Continue
          </Text>
        )}
      </TouchableOpacity>
      )}

      <View style={themedStyles.accessSection}>
        <Text style={themedStyles.accessTitle}>Have an access code?</Text>
        <Text style={themedStyles.accessDescription}>
          {props.availableConfigs.length === 0
            ? "Enter the access code you were given to add your library service."
            : "Enroll first if your library service is not listed above."}
        </Text>
        <TextInput
          accessibilityLabel="Tenant access code"
          autoCapitalize="none"
          autoCorrect={false}
          editable={!props.isEnrollingTenant}
          onChangeText={props.onAccessCodeChange}
          onSubmitEditing={props.onAccessCodeEnroll}
          placeholder="Access code"
          placeholderTextColor={colours.idleText}
          returnKeyType="done"
          style={themedStyles.input}
          value={props.accessCode}
        />
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{ busy: props.isEnrollingTenant }}
          disabled={props.isEnrollingTenant}
          onPress={props.onAccessCodeEnroll}
          style={[
            themedStyles.accessCodeButton,
            props.isEnrollingTenant && themedStyles.disabled,
          ]}
        >
          {props.isEnrollingTenant ? (
            <ActivityIndicator color={primaryText} size="small" />
          ) : (
            <Text
              style={[
                themedStyles.accessCodeButtonText,
                { color: primaryText },
              ]}
            >
              Enroll Access Code
            </Text>
          )}
        </TouchableOpacity>
        {props.accessCodeMessage && (
          <Text
            accessibilityRole={
              props.accessCodeMessageType === "error" ? "alert" : undefined
            }
            style={[
              themedStyles.feedback,
              {
                color:
                  props.accessCodeMessageType === "success"
                    ? colours.primary
                    : colours.warning,
              },
            ]}
          >
            {props.accessCodeMessage}
          </Text>
        )}
      </View>

      {props.showCancelButton && (
        <TouchableOpacity
          accessibilityRole="button"
          disabled={props.isSavingTenant || props.isEnrollingTenant}
          onPress={props.onCancel}
          style={themedStyles.cancelButton}
        >
          <Text style={themedStyles.cancelButtonText}>Cancel</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = (colours: ReturnType<typeof useTheme>["colours"]) =>
  StyleSheet.create({
    container: { width: "100%" },
    title: { color: colours.text, fontSize: 19, fontWeight: "700" },
    subtitle: {
      color: colours.textSecondary,
      fontSize: 13,
      lineHeight: 18,
      marginTop: 4,
      marginBottom: 16,
    },
    errorNotice: {
      flexDirection: "row",
      gap: 8,
      borderWidth: 1,
      borderColor: colours.warning,
      borderRadius: 8,
      padding: 10,
      marginBottom: 12,
    },
    noticeText: {
      flex: 1,
      flexShrink: 1,
      color: colours.text,
      fontSize: 13,
      lineHeight: 18,
    },
    options: { gap: 8, marginBottom: 4 },
    option: {
      minHeight: 62,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      backgroundColor: colours.background,
      paddingHorizontal: 13,
      paddingVertical: 10,
    },
    optionSelected: { borderColor: colours.primary, borderWidth: 2 },
    optionText: { flex: 1, flexShrink: 1, minWidth: 0 },
    optionTitle: { color: colours.text, fontSize: 15, fontWeight: "700" },
    optionSubtitle: {
      color: colours.textSecondary,
      fontSize: 12,
      lineHeight: 16,
      marginTop: 2,
    },
    emptyState: {
      alignItems: "center",
      gap: 8,
      paddingVertical: 24,
      paddingHorizontal: 12,
    },
    emptyTitle: { color: colours.text, fontSize: 15, fontWeight: "700" },
    emptyText: {
      color: colours.textSecondary,
      fontSize: 13,
      lineHeight: 18,
      textAlign: "center",
    },
    passwordSection: { marginTop: 14 },
    label: {
      color: colours.text,
      fontSize: 13,
      fontWeight: "600",
      marginBottom: 6,
    },
    input: {
      minHeight: 44,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      backgroundColor: colours.background,
      color: colours.text,
      fontSize: 14,
      paddingHorizontal: 12,
      paddingVertical: 10,
      marginBottom: 10,
    },
    primaryButton: {
      minHeight: 46,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 8,
      backgroundColor: colours.primary,
      marginTop: 4,
    },
    primaryButtonText: { fontSize: 15, fontWeight: "700" },
    disabled: { opacity: 0.5 },
    accessSection: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colours.border,
      marginTop: 20,
      paddingTop: 16,
    },
    accessTitle: { color: colours.text, fontSize: 14, fontWeight: "700" },
    accessDescription: {
      color: colours.textSecondary,
      fontSize: 12,
      lineHeight: 17,
      marginTop: 2,
      marginBottom: 9,
    },
    accessCodeButton: {
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 8,
      backgroundColor: colours.primary,
      paddingVertical: 12,
    },
    accessCodeButtonText: { fontSize: 15, fontWeight: "700" },
    feedback: { fontSize: 12, lineHeight: 17, marginTop: 7 },
    cancelButton: { alignItems: "center", paddingVertical: 12, marginTop: 6 },
    cancelButtonText: {
      color: colours.textSecondary,
      fontSize: 14,
      fontWeight: "600",
    },
  });

export default TenantSelectionPanel;
