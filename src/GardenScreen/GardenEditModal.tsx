import React, { useState, useEffect, useCallback } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Switch,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { useUser } from "../context/UserContext";
import { useSettings } from "../context/EndpointSettings";
import { lightColours } from "../styles/colours";
import {
  fetchGardenShares,
  shareGardenWithUser,
  revokeGardenShare,
  GardenShareRecord,
} from "../api/gardens";
import { fetchUsers } from "../api/auth";
import { NotifyRecipientUser } from "../types/types";

interface GardenEditModalProps {
  visible: boolean;
  gardenId: string;
  gardenName: string;
  isProtected?: boolean;
  visibility?: "private" | "shared";
  mode?: "create" | "edit";
  title?: string;
  saveLabel?: string;
  /** When false, all edit actions are disabled (garden owned by another user). Defaults to true. */
  canEdit?: boolean;
  onClose: () => void;
  onRename?: (newName: string) => Promise<void>;
  onSave?: (payload: { name: string; isPrivate: boolean }) => Promise<void>;
  onDelete?: () => Promise<boolean>;
  onVerifyPassword?: (password: string) => Promise<boolean>;
  onVisibilityChange?: (isPrivate: boolean) => void;
}

const GardenEditModal: React.FC<GardenEditModalProps> = ({
  visible,
  gardenId,
  gardenName,
  visibility,
  mode = "edit",
  title,
  saveLabel,
  canEdit = true,
  onClose,
  onRename,
  onSave,
  onVisibilityChange,
}) => {
  const { colours } = useTheme();
  const { user } = useUser();
  const { serverlessUrl } = useSettings();
  const themedStyles = styles(colours);

  const [newName, setNewName] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Sharing state (private gardens in edit mode only)
  const [shares, setShares] = useState<GardenShareRecord[]>([]);
  const [isLoadingShares, setIsLoadingShares] = useState(false);
  const [sharesError, setSharesError] = useState<string | null>(null);
  const [allUsers, setAllUsers] = useState<NotifyRecipientUser[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [isSharing, setIsSharing] = useState(false);

  const privacyToggleDisabled = !canEdit || !user;
  const resolvedTitle =
    title ?? (mode === "create" ? "Create Garden" : "Edit Garden");
  const privacySubtext = !user
    ? "Sign in to enable secret gardens"
    : "Only visible to you when signed in";

  useEffect(() => {
    if (visible) {
      setNewName(gardenName);
      setIsPrivate(visibility === "private");
      setIsSubmitting(false);
    } else {
      setShares([]);
      setSharesError(null);
      setAllUsers([]);
      setUsersError(null);
      setSelectedUserId("");
      setShowUserDropdown(false);
      setIsSharing(false);
    }
  }, [visible, gardenName, visibility]);

  const handleSave = async () => {
    const trimmedName = newName.trim();

    if (!trimmedName) {
      if (Platform.OS === "web") {
        window.alert("Garden name cannot be empty.");
      } else {
        Alert.alert("Error", "Garden name cannot be empty.");
      }
      return;
    }

    setIsSubmitting(true);
    try {
      if (onSave) {
        await onSave({
          name: trimmedName,
          isPrivate,
        });
      } else if (trimmedName !== gardenName) {
        if (!onRename) {
          throw new Error("Rename callback is not configured.");
        }
        await onRename(trimmedName);
      }
      onClose();
    } catch (error) {
      console.error("Error saving garden:", error);
      if (Platform.OS === "web") {
        window.alert("Failed to save changes. Please try again.");
      } else {
        Alert.alert("Error", "Failed to save changes. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVisibilityChange = (val: boolean) => {
    setIsPrivate(val);
    onVisibilityChange?.(val);
  };

  const loadShares = useCallback(async () => {
    if (!serverlessUrl || !gardenId) return;
    setIsLoadingShares(true);
    setSharesError(null);
    try {
      const data = await fetchGardenShares(serverlessUrl, gardenId);
      setShares(data);
    } catch (e: any) {
      setSharesError(e?.message ?? "Failed to load shares");
    } finally {
      setIsLoadingShares(false);
    }
  }, [serverlessUrl, gardenId]);

  const loadUsers = useCallback(async () => {
    if (!serverlessUrl) return;
    setIsLoadingUsers(true);
    setUsersError(null);
    try {
      const data = await fetchUsers(serverlessUrl);
      setAllUsers(data);
    } catch (e: any) {
      setUsersError(e?.message ?? "Failed to load users");
    } finally {
      setIsLoadingUsers(false);
    }
  }, [serverlessUrl]);

  useEffect(() => {
    if (visible && isPrivate && mode === "edit") {
      loadShares();
      loadUsers();
    }
  }, [visible, isPrivate, mode, loadShares, loadUsers]);

  const handleShare = async () => {
    if (!serverlessUrl || !selectedUserId) return;
    setIsSharing(true);
    try {
      await shareGardenWithUser(serverlessUrl, gardenId, selectedUserId);
      setSelectedUserId("");
      await loadShares();
    } catch (e: any) {
      if (Platform.OS === "web") {
        window.alert(e?.message ?? "Failed to grant access");
      } else {
        Alert.alert("Error", e?.message ?? "Failed to grant access");
      }
    } finally {
      setIsSharing(false);
    }
  };

  const handleRevoke = async (shareId: number) => {
    // Optimistic update — remove immediately, reload on error
    setShares((prev) => prev.filter((s) => s.id !== shareId));
    try {
      await revokeGardenShare(serverlessUrl, shareId);
    } catch (e: any) {
      await loadShares();
      if (Platform.OS === "web") {
        window.alert(e?.message ?? "Failed to revoke access");
      } else {
        Alert.alert("Error", e?.message ?? "Failed to revoke access");
      }
    }
  };

  const sharedUserIds = new Set(shares.map((s) => s.user_id));
  const availableUsers = allUsers.filter(
    (u) => u.userId !== user?.userId && !sharedUserIds.has(u.userId),
  );
  const selectedUserLabel = (() => {
    const u = availableUsers.find((u) => u.userId === selectedUserId);
    if (!u) return "Select user";
    return u.displayName !== u.email
      ? `${u.displayName} (${u.email})`
      : u.email;
  })();

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={themedStyles.modalOverlay}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={themedStyles.keyboardAvoidingView}
        >
          <View style={themedStyles.modalContent}>
            <Text style={themedStyles.modalTitle}>{resolvedTitle}</Text>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={themedStyles.scrollContent}
            >
              {!canEdit && (
                <View style={themedStyles.ownershipNotice}>
                  <Ionicons
                    name="lock-closed-outline"
                    size={16}
                    color={colours.idleText}
                    style={{ marginRight: 8 }}
                  />
                  <Text style={themedStyles.ownershipNoticeText}>
                    This garden belongs to another user. Contact the owner to
                    request changes.
                  </Text>
                </View>
              )}

              <Text style={themedStyles.label}>Garden Name</Text>
              <TextInput
                style={[
                  themedStyles.input,
                  !canEdit && themedStyles.inputDisabled,
                ]}
                value={newName}
                onChangeText={setNewName}
                placeholder="Enter garden name"
                placeholderTextColor={colours.idleText}
                editable={!isSubmitting && canEdit}
              />

              <View style={themedStyles.visibilityRow}>
                <View style={themedStyles.visibilityLabels}>
                  <Text style={themedStyles.label}>Secret garden</Text>
                  <Text style={themedStyles.visibilitySubtext}>
                    {privacySubtext}
                  </Text>
                </View>
                <Switch
                  value={isPrivate}
                  onValueChange={(val) =>
                    privacyToggleDisabled
                      ? undefined
                      : handleVisibilityChange(val)
                  }
                  disabled={privacyToggleDisabled}
                  trackColor={{
                    false: colours.border,
                    true: privacyToggleDisabled
                      ? colours.idleText
                      : colours.primary,
                  }}
                  thumbColor={colours.panelBackground}
                />
              </View>

              {isPrivate && mode === "edit" && (
                <View style={themedStyles.sharingSection}>
                  {/* ── Current shares ──────────────────────────────── */}
                  <View style={themedStyles.sharingSectionHeader}>
                    <Text style={themedStyles.sharingSectionTitle}>
                      Users with Access
                    </Text>
                    {isLoadingShares && (
                      <ActivityIndicator size="small" color={colours.primary} />
                    )}
                  </View>

                  {sharesError ? (
                    <View style={themedStyles.errorRow}>
                      <Text style={themedStyles.errorText}>{sharesError}</Text>
                      <TouchableOpacity onPress={loadShares}>
                        <Text style={themedStyles.retryText}>Retry</Text>
                      </TouchableOpacity>
                    </View>
                  ) : !isLoadingShares && shares.length === 0 ? (
                    <Text style={themedStyles.emptySharesText}>
                      No users have been granted access yet.
                    </Text>
                  ) : (
                    shares.map((share) => (
                      <View key={share.id} style={themedStyles.shareRow}>
                        <View style={{ flex: 1 }}>
                          <Text
                            style={themedStyles.shareRowName}
                            numberOfLines={1}
                          >
                            {share.display_name || share.email}
                          </Text>
                          {share.display_name &&
                            share.display_name !== share.email && (
                              <Text
                                style={themedStyles.shareRowEmail}
                                numberOfLines={1}
                              >
                                {share.email}
                              </Text>
                            )}
                        </View>
                        <TouchableOpacity
                          style={themedStyles.revokeButton}
                          onPress={() => handleRevoke(share.id)}
                          disabled={isSharing}
                        >
                          <Ionicons
                            name="close-circle-outline"
                            size={22}
                            color={colours.warning}
                          />
                        </TouchableOpacity>
                      </View>
                    ))
                  )}

                  {/* ── Grant access ────────────────────────────────── */}
                  <View style={themedStyles.grantSection}>
                    <Text style={themedStyles.label}>Grant Access</Text>

                    {usersError ? (
                      <View style={themedStyles.errorRow}>
                        <Text style={themedStyles.errorText}>{usersError}</Text>
                        <TouchableOpacity onPress={loadUsers}>
                          <Text style={themedStyles.retryText}>Retry</Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <>
                        <TouchableOpacity
                          style={[
                            themedStyles.dropdownButton,
                            (isLoadingUsers || availableUsers.length === 0) &&
                              themedStyles.dropdownButtonDisabled,
                          ]}
                          onPress={() => setShowUserDropdown((v) => !v)}
                          disabled={
                            isLoadingUsers || availableUsers.length === 0
                          }
                        >
                          <Text
                            style={[
                              themedStyles.dropdownButtonText,
                              !selectedUserId && themedStyles.placeholderText,
                            ]}
                            numberOfLines={1}
                          >
                            {isLoadingUsers
                              ? "Loading users\u2026"
                              : availableUsers.length === 0
                                ? "No additional users available"
                                : selectedUserId
                                  ? selectedUserLabel
                                  : "Select user"}
                          </Text>
                          <Ionicons
                            name={
                              showUserDropdown ? "chevron-up" : "chevron-down"
                            }
                            size={16}
                            color={colours.idleText}
                          />
                        </TouchableOpacity>

                        {showUserDropdown && availableUsers.length > 0 && (
                          <ScrollView
                            style={themedStyles.dropdownContainer}
                            nestedScrollEnabled
                          >
                            {availableUsers.map((u, idx) => (
                              <TouchableOpacity
                                key={u.userId}
                                style={[
                                  themedStyles.dropdownItem,
                                  u.userId === selectedUserId &&
                                    themedStyles.selectedDropdownItem,
                                  idx === availableUsers.length - 1 &&
                                    themedStyles.lastDropdownItem,
                                ]}
                                onPress={() => {
                                  setSelectedUserId(u.userId);
                                  setShowUserDropdown(false);
                                }}
                              >
                                <Text
                                  style={[
                                    themedStyles.dropdownItemText,
                                    u.userId === selectedUserId &&
                                      themedStyles.selectedDropdownItemText,
                                  ]}
                                >
                                  {u.displayName !== u.email
                                    ? `${u.displayName} (${u.email})`
                                    : u.email}
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </ScrollView>
                        )}

                        <TouchableOpacity
                          style={[
                            themedStyles.grantButton,
                            (!selectedUserId || isSharing) &&
                              themedStyles.grantButtonDisabled,
                          ]}
                          onPress={handleShare}
                          disabled={!selectedUserId || isSharing}
                        >
                          <Text style={themedStyles.grantButtonText}>
                            {isSharing ? "Granting\u2026" : "Grant Access"}
                          </Text>
                        </TouchableOpacity>
                      </>
                    )}
                  </View>
                </View>
              )}
            </ScrollView>

            <View style={themedStyles.buttonRow}>
              <TouchableOpacity
                style={themedStyles.cancelButton}
                onPress={onClose}
                disabled={isSubmitting}
              >
                <Text style={themedStyles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  themedStyles.saveButton,
                  (!canEdit || isSubmitting) && themedStyles.saveButtonDisabled,
                ]}
                onPress={handleSave}
                disabled={!canEdit || isSubmitting}
              >
                <Text style={themedStyles.saveButtonText}>
                  {isSubmitting
                    ? mode === "create"
                      ? "Creating..."
                      : "Saving..."
                    : (saveLabel ?? (mode === "create" ? "Create" : "Save"))}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    keyboardAvoidingView: {
      width: "100%",
      alignItems: "center",
      justifyContent: "center",
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
    },
    modalContent: {
      width: "90%",
      maxWidth: 500,
      maxHeight: "88%",
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 1,
      borderRadius: 12,
      padding: 20,
      ...(Platform.OS !== "web"
        ? {
            elevation: 5,
          }
        : null),
      gap: 8,
    },
    scrollContent: {
      gap: 12,
      paddingBottom: 4,
    },
    modalTitle: {
      fontSize: 20,
      fontWeight: "bold",
      color: colours.text,
      textAlign: "center",
      marginBottom: 4,
    },
    ownershipNotice: {
      flexDirection: "row",
      alignItems: "flex-start",
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      padding: 12,
    },
    ownershipNoticeText: {
      flex: 1,
      fontSize: 13,
      color: colours.idleText,
      lineHeight: 18,
    },
    label: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 2,
    },
    input: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      padding: 12,
      fontSize: 16,
      color: colours.text,
      backgroundColor: colours.background,
    },
    inputDisabled: {
      opacity: 0.5,
      backgroundColor: colours.panelBackground,
    },
    visibilityRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: colours.border,
    },
    visibilityLabels: {
      flex: 1,
      marginRight: 12,
    },
    visibilitySubtext: {
      fontSize: 12,
      color: colours.idleText,
      marginTop: 2,
    },
    buttonRow: {
      flexDirection: "row",
      gap: 10,
      marginTop: 4,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: colours.border,
    },
    cancelButton: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      alignItems: "center",
    },
    cancelButtonText: {
      fontSize: 15,
      fontWeight: "600",
      color: colours.text,
    },
    saveButton: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: 8,
      backgroundColor: colours.primary,
      alignItems: "center",
    },
    saveButtonDisabled: {
      opacity: 0.5,
    },
    saveButtonText: {
      fontSize: 15,
      fontWeight: "700",
      color: colours.background,
    },
    // ── Sharing section ──────────────────────────────────────────────────────
    sharingSection: {
      borderTopWidth: 1,
      borderTopColor: colours.border,
      paddingTop: 12,
      gap: 6,
    },
    sharingSectionHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 4,
    },
    sharingSectionTitle: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.text,
    },
    shareRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 6,
      paddingHorizontal: 10,
      backgroundColor: colours.background,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
    },
    shareRowName: {
      fontSize: 14,
      fontWeight: "500",
      color: colours.text,
    },
    shareRowEmail: {
      fontSize: 12,
      color: colours.idleText,
      marginTop: 1,
    },
    revokeButton: {
      padding: 4,
      marginLeft: 8,
    },
    emptySharesText: {
      fontSize: 13,
      color: colours.idleText,
      fontStyle: "italic",
    },
    errorRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 8,
    },
    errorText: {
      color: colours.warning,
      fontSize: 13,
      flex: 1,
    },
    retryText: {
      color: colours.primary,
      fontSize: 13,
      fontWeight: "600",
    },
    grantSection: {
      borderTopWidth: 1,
      borderTopColor: colours.border,
      paddingTop: 10,
      marginTop: 4,
      gap: 8,
    },
    dropdownButton: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 12,
      backgroundColor: colours.background,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      minHeight: 44,
    },
    dropdownButtonDisabled: {
      opacity: 0.5,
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
      maxHeight: 160,
    },
    dropdownItem: {
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    selectedDropdownItem: {
      backgroundColor: colours.background,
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
    grantButton: {
      backgroundColor: colours.primary,
      borderRadius: 8,
      paddingVertical: 12,
      alignItems: "center",
      justifyContent: "center",
      minHeight: 44,
    },
    grantButtonDisabled: {
      opacity: 0.5,
    },
    grantButtonText: {
      color: colours.background,
      fontSize: 15,
      fontWeight: "600",
    },
  });

export default GardenEditModal;
