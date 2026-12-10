import React, { useEffect, useState } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { lightColours } from "../styles/colours";
import { useTheme } from "../context/ThemeContext";
import { NotifyRecipientUser } from "../types/types";

type ModalView = "link" | "email" | "mark";

interface CropNotifyModalProps {
  visible: boolean;
  cropName: string;
  gardenName: string;
  cropUrl: string;
  onClose: () => void;
  onSubmit: (payload: { email: string; subject: string; body: string }) => void;
  onNotifyOnly: (email: string) => void;
  isLoading: boolean;
  users: NotifyRecipientUser[];
  isLoadingUsers: boolean;
  usersError: string | null;
  onRetryLoadUsers: () => void;
}

const CropNotifyModal: React.FC<CropNotifyModalProps> = ({
  visible,
  cropName,
  gardenName,
  cropUrl,
  onClose,
  onSubmit,
  onNotifyOnly,
  isLoading,
  users,
  isLoadingUsers,
  usersError,
  onRetryLoadUsers,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const [view, setView] = useState<ModalView>("link");
  const [linkCopied, setLinkCopied] = useState(false);
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState("");

  const defaultSubject = `${cropName} requires your attention!`;
  const defaultBody =
    `A user of Collection Paradise wants to share a crop with you.\n\n` +
    `Access ${cropName} in ${gardenName || "your garden"} now at ` +
    `${cropUrl}`;

  useEffect(() => {
    if (visible) {
      setView("link");
      setLinkCopied(false);
      setSubject(defaultSubject);
      setBody(defaultBody);
    } else {
      setEmail("");
      setSubject("");
      setBody("");
      setSelectedUserId("");
      setShowUserDropdown(false);
      setView("link");
      setLinkCopied(false);
    }
  }, [visible, defaultSubject, defaultBody]);

  const handleClose = () => {
    if (!isLoading) {
      setEmail("");
      setSubject("");
      setBody("");
      setSelectedUserId("");
      setShowUserDropdown(false);
      setView("link");
      setLinkCopied(false);
      onClose();
    }
  };

  const handleCopyLink = async () => {
    await Clipboard.setStringAsync(cropUrl);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2000);
  };

  const handleBackToLink = () => {
    setView("link");
    setEmail("");
    setSubject(defaultSubject);
    setBody(defaultBody);
    setSelectedUserId("");
    setShowUserDropdown(false);
  };

  const handleSubmit = () => {
    const trimmed = email.trim();
    const trimmedSubject = subject.trim();
    const trimmedBody = body.trim();
    if (trimmed && trimmed.includes("@") && trimmedSubject && trimmedBody) {
      onSubmit({
        email: trimmed,
        subject: trimmedSubject,
        body: trimmedBody,
      });
    }
  };

  const handleMark = () => {
    onNotifyOnly(email);
  };

  const selectedUser = users.find((entry) => entry.userId === selectedUserId);
  const selectedUserLabel = selectedUser
    ? selectedUser.displayName === selectedUser.email
      ? selectedUser.email
      : `${selectedUser.displayName} (${selectedUser.email})`
    : "Select recipient";

  const handleSelectUser = (entry: NotifyRecipientUser) => {
    setSelectedUserId(entry.userId);
    setEmail(entry.email);
    setShowUserDropdown(false);
  };

  // ── Shared: user dropdown + error row ────────────────────────────────────
  const renderRecipientPicker = () => (
    <>
      <Text style={themedStyles.label}>Recipient</Text>
      <TouchableOpacity
        style={themedStyles.dropdownButton}
        onPress={() => setShowUserDropdown((prev) => !prev)}
        disabled={isLoading || isLoadingUsers || users.length === 0}
      >
        <Text
          style={[
            themedStyles.dropdownButtonText,
            !selectedUser && themedStyles.placeholderText,
          ]}
          numberOfLines={1}
        >
          {isLoadingUsers ? "Loading users..." : selectedUserLabel}
        </Text>
        {isLoadingUsers ? (
          <ActivityIndicator size="small" color={colours.primary} />
        ) : (
          <Ionicons
            name={showUserDropdown ? "chevron-up" : "chevron-down"}
            size={18}
            color={colours.text}
          />
        )}
      </TouchableOpacity>

      {showUserDropdown && users.length > 0 && (
        <View style={themedStyles.dropdownContainer}>
          <ScrollView
            style={themedStyles.dropdownScrollView}
            nestedScrollEnabled={true}
          >
            {users.map((entry, index) => {
              const label =
                entry.displayName === entry.email
                  ? entry.email
                  : `${entry.displayName} (${entry.email})`;
              const isSelected = entry.userId === selectedUserId;

              return (
                <TouchableOpacity
                  key={entry.userId}
                  style={[
                    themedStyles.dropdownItem,
                    isSelected && themedStyles.selectedDropdownItem,
                    index === users.length - 1 && themedStyles.lastDropdownItem,
                  ]}
                  onPress={() => handleSelectUser(entry)}
                >
                  <Text
                    style={[
                      themedStyles.dropdownItemText,
                      isSelected && themedStyles.selectedDropdownItemText,
                    ]}
                    numberOfLines={1}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {!!usersError && (
        <View style={themedStyles.usersErrorRow}>
          <Text style={themedStyles.usersErrorText}>{usersError}</Text>
          <TouchableOpacity
            onPress={onRetryLoadUsers}
            disabled={isLoading || isLoadingUsers}
          >
            <Text style={themedStyles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}
    </>
  );

  // ── View: link (default) ──────────────────────────────────────────────────
  const renderLinkView = () => (
    <>
      <View style={themedStyles.header}>
        <Ionicons
          name="share-social-outline"
          size={24}
          color={colours.primary}
        />
        <Text style={themedStyles.title}>Share Crop</Text>
        <TouchableOpacity
          onPress={handleClose}
          style={themedStyles.closeButton}
        >
          <Ionicons name="close" size={24} color={colours.text} />
        </TouchableOpacity>
      </View>

      <Text style={themedStyles.description}>
        {cropName} in {gardenName || "your garden"}
      </Text>

      <View style={themedStyles.urlBox}>
        <Text style={themedStyles.urlText} numberOfLines={2} selectable>
          {cropUrl}
        </Text>
      </View>

      <TouchableOpacity
        style={[
          themedStyles.copyButton,
          linkCopied && themedStyles.copiedButton,
        ]}
        onPress={handleCopyLink}
      >
        <Ionicons
          name={linkCopied ? "checkmark" : "copy-outline"}
          size={18}
          color={colours.background}
          style={themedStyles.buttonIcon}
        />
        <Text style={themedStyles.copyButtonText}>
          {linkCopied ? "Copied!" : "Copy Link"}
        </Text>
      </TouchableOpacity>

      <View style={themedStyles.divider} />

      <View style={themedStyles.actionRow}>
        <TouchableOpacity
          style={themedStyles.actionButton}
          onPress={() => setView("email")}
        >
          <Ionicons name="mail-outline" size={22} color={colours.primary} />
          <Text style={themedStyles.actionButtonText}>Email</Text>
        </TouchableOpacity>

        <View style={themedStyles.actionDivider} />

        <TouchableOpacity
          style={themedStyles.actionButton}
          onPress={() => setView("mark")}
        >
          <Ionicons name="bookmark-outline" size={22} color={colours.primary} />
          <Text style={themedStyles.actionButtonText}>Mark</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={[
          themedStyles.button,
          themedStyles.cancelButton,
          themedStyles.fullWidthButton,
        ]}
        onPress={handleClose}
      >
        <Text style={themedStyles.cancelButtonText}>Close</Text>
      </TouchableOpacity>
    </>
  );

  // ── View: email ───────────────────────────────────────────────────────────
  const renderEmailView = () => (
    <>
      <View style={themedStyles.header}>
        <TouchableOpacity
          onPress={handleBackToLink}
          style={themedStyles.backButton}
        >
          <Ionicons name="arrow-back" size={22} color={colours.text} />
        </TouchableOpacity>
        <Ionicons name="mail-outline" size={24} color={colours.primary} />
        <Text style={themedStyles.title}>Email Notification</Text>
        <TouchableOpacity
          onPress={handleClose}
          disabled={isLoading}
          style={themedStyles.closeButton}
        >
          <Ionicons name="close" size={24} color={colours.text} />
        </TouchableOpacity>
      </View>

      <Text style={themedStyles.description}>
        Send an email notification for {cropName} with a link to open Collection
        Paradise.
      </Text>

      <View style={themedStyles.inputContainer}>
        {renderRecipientPicker()}

        <Text style={themedStyles.label}>Email Address</Text>
        <TextInput
          style={themedStyles.input}
          value={email}
          onChangeText={setEmail}
          placeholder="your.email@example.com"
          placeholderTextColor={colours.idleText}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          editable={!isLoading}
          returnKeyType="next"
        />

        <Text style={themedStyles.label}>Subject</Text>
        <TextInput
          style={themedStyles.input}
          value={subject}
          onChangeText={setSubject}
          placeholder="Email subject"
          placeholderTextColor={colours.idleText}
          autoCapitalize="sentences"
          editable={!isLoading}
          returnKeyType="next"
        />

        <Text style={themedStyles.label}>Message</Text>
        <TextInput
          style={[themedStyles.input, themedStyles.multilineInput]}
          value={body}
          onChangeText={setBody}
          placeholder="Email message"
          placeholderTextColor={colours.idleText}
          autoCapitalize="sentences"
          autoCorrect={true}
          editable={!isLoading}
          multiline={true}
          numberOfLines={5}
          textAlignVertical="top"
          returnKeyType="default"
        />
      </View>

      <View style={themedStyles.buttons}>
        <TouchableOpacity
          style={[themedStyles.button, themedStyles.cancelButton]}
          onPress={handleClose}
          disabled={isLoading}
        >
          <Text style={themedStyles.cancelButtonText}>Cancel</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            themedStyles.button,
            themedStyles.submitButton,
            (!email.trim() ||
              !email.includes("@") ||
              !subject.trim() ||
              !body.trim() ||
              isLoading) &&
              themedStyles.disabledButton,
          ]}
          onPress={handleSubmit}
          disabled={
            !email.trim() ||
            !email.includes("@") ||
            !subject.trim() ||
            !body.trim() ||
            isLoading
          }
        >
          {isLoading ? (
            <ActivityIndicator size="small" color={colours.background} />
          ) : (
            <>
              <Ionicons
                name="send"
                size={16}
                color={colours.background}
                style={themedStyles.buttonIcon}
              />
              <Text style={themedStyles.submitButtonText}>Send</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </>
  );

  // ── View: mark ────────────────────────────────────────────────────────────
  const renderMarkView = () => (
    <>
      <View style={themedStyles.header}>
        <TouchableOpacity
          onPress={handleBackToLink}
          style={themedStyles.backButton}
        >
          <Ionicons name="arrow-back" size={22} color={colours.text} />
        </TouchableOpacity>
        <Ionicons name="bookmark-outline" size={24} color={colours.primary} />
        <Text style={themedStyles.title}>Mark Recipient</Text>
        <TouchableOpacity
          onPress={handleClose}
          disabled={isLoading}
          style={themedStyles.closeButton}
        >
          <Ionicons name="close" size={24} color={colours.text} />
        </TouchableOpacity>
      </View>

      <Text style={themedStyles.description}>
        Mark this crop with a recipient's name for display purposes. No email is
        sent.
      </Text>

      <View style={themedStyles.inputContainer}>
        {renderRecipientPicker()}

        <Text style={themedStyles.label}>Recipient Name / Email</Text>
        <TextInput
          style={themedStyles.input}
          value={email}
          onChangeText={setEmail}
          placeholder="Name or email address"
          placeholderTextColor={colours.idleText}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!isLoading}
          returnKeyType="done"
          onSubmitEditing={handleMark}
        />
      </View>

      <View style={themedStyles.buttons}>
        <TouchableOpacity
          style={[themedStyles.button, themedStyles.cancelButton]}
          onPress={handleClose}
          disabled={isLoading}
        >
          <Text style={themedStyles.cancelButtonText}>Cancel</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            themedStyles.button,
            themedStyles.markButton,
            isLoading && themedStyles.disabledButton,
          ]}
          onPress={handleMark}
          disabled={isLoading}
        >
          {isLoading ? (
            <ActivityIndicator size="small" color={colours.background} />
          ) : (
            <>
              <Ionicons
                name="bookmark"
                size={16}
                color={colours.background}
                style={themedStyles.buttonIcon}
              />
              <Text style={themedStyles.submitButtonText}>Mark</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={themedStyles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}
      >
        <ScrollView
          contentContainerStyle={themedStyles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={themedStyles.modal}>
            {view === "link" && renderLinkView()}
            {view === "email" && renderEmailView()}
            {view === "mark" && renderMarkView()}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
    },
    scrollContent: {
      flexGrow: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
    },
    modal: {
      backgroundColor: colours.background,
      borderRadius: 16,
      padding: 24,
      width: "100%",
      maxWidth: 420,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.25,
            shadowRadius: 8,
            elevation: 8,
          }
        : null),
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 16,
      gap: 10,
    },
    backButton: {
      padding: 2,
      marginRight: 2,
    },
    title: {
      fontSize: 18,
      fontWeight: "600",
      color: colours.text,
      flex: 1,
    },
    closeButton: {
      padding: 4,
    },
    description: {
      fontSize: 14,
      color: colours.text,
      lineHeight: 20,
      marginBottom: 16,
    },
    // ── Link view ──
    urlBox: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      backgroundColor: colours.panelBackground,
      marginBottom: 12,
    },
    urlText: {
      fontSize: 13,
      color: colours.idleText,
      lineHeight: 18,
    },
    copyButton: {
      backgroundColor: colours.primary,
      borderRadius: 8,
      paddingVertical: 12,
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "row",
      marginBottom: 16,
      minHeight: 44,
    },
    copiedButton: {
      backgroundColor: colours.secondary,
    },
    copyButtonText: {
      color: colours.background,
      fontSize: 16,
      fontWeight: "600",
    },
    divider: {
      borderTopWidth: 1,
      borderTopColor: colours.border,
      marginBottom: 16,
    },
    actionRow: {
      flexDirection: "row",
      marginBottom: 16,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      overflow: "hidden",
    },
    actionButton: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 14,
      gap: 8,
    },
    actionDivider: {
      width: 1,
      backgroundColor: colours.border,
    },
    actionButtonText: {
      fontSize: 15,
      fontWeight: "600",
      color: colours.primary,
    },
    fullWidthButton: {
      flex: 0,
    },
    // ── Forms ──
    inputContainer: {
      marginBottom: 20,
    },
    dropdownButton: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 12,
      marginBottom: 12,
      backgroundColor: colours.background,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      minHeight: 48,
    },
    dropdownButtonText: {
      color: colours.text,
      fontSize: 14,
      flex: 1,
    },
    placeholderText: {
      color: colours.idleText,
    },
    dropdownContainer: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      backgroundColor: colours.panelBackground,
      maxHeight: 170,
      marginBottom: 12,
    },
    dropdownScrollView: {
      maxHeight: 168,
    },
    dropdownItem: {
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    selectedDropdownItem: {
      backgroundColor: colours.panelBackground,
    },
    lastDropdownItem: {
      borderBottomWidth: 0,
    },
    dropdownItemText: {
      color: colours.text,
      fontSize: 14,
    },
    selectedDropdownItemText: {
      fontWeight: "700",
    },
    label: {
      fontSize: 14,
      fontWeight: "500",
      color: colours.text,
      marginBottom: 8,
    },
    input: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      padding: 12,
      fontSize: 16,
      color: colours.text,
      backgroundColor: colours.background,
      marginBottom: 12,
    },
    multilineInput: {
      minHeight: 120,
    },
    usersErrorRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 8,
      marginBottom: 10,
    },
    usersErrorText: {
      color: colours.warning,
      fontSize: 13,
      flex: 1,
    },
    retryText: {
      color: colours.primary,
      fontSize: 13,
      fontWeight: "600",
    },
    // ── Buttons ──
    buttons: {
      flexDirection: "row",
      gap: 12,
    },
    button: {
      flex: 1,
      paddingVertical: 12,
      paddingHorizontal: 16,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "row",
      minHeight: 44,
    },
    cancelButton: {
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
    },
    submitButton: {
      backgroundColor: colours.primary,
    },
    markButton: {
      backgroundColor: colours.secondary,
    },
    disabledButton: {
      opacity: 0.5,
    },
    cancelButtonText: {
      color: colours.text,
      fontSize: 16,
      fontWeight: "500",
    },
    submitButtonText: {
      color: colours.background,
      fontSize: 16,
      fontWeight: "600",
    },
    buttonIcon: {
      marginRight: 6,
    },
  });

export default CropNotifyModal;
