import React from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  Pressable,
  Platform,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import { PresetList } from "../utils/presetLists";
import { ShoppingListSummaryRow } from "../api/shoppingLists";
import Panel from "../components/Panel";
import Button, { IconButton } from "../components/Button";

// ─────────────────────────────────────────────────────────────────────────────
// Props
// ─────────────────────────────────────────────────────────────────────────────

export interface PresetPickerModalProps {
  visible: boolean;
  onClose: () => void;
  activePreset: PresetList | null;
  isLoadingRemoteLists: boolean;
  remoteListsError: string | null;
  remoteListSummary: ShoppingListSummaryRow[] | null;
  loadingRemoteListName: string | null;
  /** Called when the user taps the refresh icon in the "From Server" header. */
  onRefreshRemoteLists: () => void;
  /** Called when the user taps a server-list row. */
  onSelectRemoteList: (row: ShoppingListSummaryRow) => void;
}

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────

const PresetPickerModal: React.FC<PresetPickerModalProps> = ({
  visible,
  onClose,
  activePreset,
  isLoadingRemoteLists,
  remoteListsError,
  remoteListSummary,
  loadingRemoteListName,
  onRefreshRemoteLists,
  onSelectRemoteList,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const { height: windowHeight } = useWindowDimensions();

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={onClose}
    >
      <View style={themedStyles.overlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close preset picker"
        />
        <Panel
          title="Load Preset List"
          style={themedStyles.content}
          accessibilityViewIsModal
        >
          <View style={themedStyles.sectionHeader}>
            <Text style={themedStyles.sectionLabel}>From Server</Text>
            <IconButton icon="refresh-outline" variant="neutral" size="sm" onPress={onRefreshRemoteLists} loading={isLoadingRemoteLists} disabled={isLoadingRemoteLists} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityLabel="Refresh server lists" />
          </View>

          {/* ── Remote rows (scrollable, capped height) ─── */}
          {isLoadingRemoteLists ? (
            <View style={themedStyles.statusRow}>
              <ActivityIndicator size="small" color={colours.primary} />
              <Text style={themedStyles.rowDescription}>Loading lists…</Text>
            </View>
          ) : remoteListsError !== null ? (
            <View style={themedStyles.statusRow}>
              <Text
                style={[
                  themedStyles.rowDescription,
                  { color: colours.warning },
                ]}
              >
                {remoteListsError}
              </Text>
              <Button label="Retry" variant="neutral" size="sm" onPress={onRefreshRemoteLists} accessibilityRole="button" accessibilityLabel="Retry loading server lists" style={themedStyles.retryButton} />
            </View>
          ) : remoteListSummary !== null && remoteListSummary.length === 0 ? (
            <View style={themedStyles.statusRow}>
              <Text style={themedStyles.rowDescription}>
                No lists found on server.
              </Text>
            </View>
          ) : (
            <ScrollView
              style={{ maxHeight: windowHeight * 0.45 }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator
            >
              {(remoteListSummary ?? []).map((row) => {
                const isActive = activePreset?.id === `remote:${row.name}`;
                const isLoading = loadingRemoteListName === row.name;
                return (
                  <TouchableOpacity
                    key={row.name}
                    style={[
                      themedStyles.row,
                      isActive && themedStyles.rowActive,
                    ]}
                    onPress={() => onSelectRemoteList(row)}
                    disabled={loadingRemoteListName !== null}
                    accessibilityRole="button"
                    accessibilityLabel={`${row.name}, ${row.count.toLocaleString()} ISBNs`}
                    accessibilityState={{
                      selected: isActive,
                      disabled: loadingRemoteListName !== null,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          themedStyles.rowLabel,
                          isActive && themedStyles.rowLabelActive,
                        ]}
                      >
                        {row.name}
                      </Text>
                      <Text style={themedStyles.rowDescription}>
                        {row.count.toLocaleString()} ISBNs · From server
                      </Text>
                    </View>
                    {isLoading ? (
                      <ActivityIndicator size="small" color={colours.primary} />
                    ) : isActive ? (
                      <Ionicons
                        name="checkmark-circle"
                        size={20}
                        color={colours.primary}
                      />
                    ) : (
                      <Ionicons
                        name="cloud-download-outline"
                        size={18}
                        color={colours.idleText}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          {/* ── Cancel ───────────────────────────────────── */}
          <Button label="Cancel" variant="neutral" size="md" onPress={onClose} accessibilityRole="button" style={themedStyles.cancelButton} />
        </Panel>
      </View>
    </Modal>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Styles
// ─────────────────────────────────────────────────────────────────────────────

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "center",
      alignItems: "center",
      padding: 16,
    },
    content: {
      width: "100%",
      maxWidth: 420,
      maxHeight: "90%",
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 12,
      paddingHorizontal: 10,
      borderRadius: 6,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colours.border,
    },
    rowActive: {
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.primary,
    },
    rowLabel: {
      fontSize: webTextSize(14),
      fontWeight: "600",
      color: colours.text,
    },
    rowLabelActive: {
      color: colours.primary,
    },
    rowDescription: {
      fontSize: webTextSize(12),
      color: colours.idleText,
      marginTop: 2,
    },
    sectionHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: 14,
      marginBottom: 2,
      paddingHorizontal: 4,
    },
    sectionLabel: {
      fontSize: webTextSize(12),
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 0.5,
      color: colours.idleText,
    },
    statusRow: {
      paddingVertical: 12,
      paddingHorizontal: 4,
      alignItems: "center",
      gap: 6,
    },
    retryButton: { marginTop: 6 },
    cancelButton: { marginTop: 12, alignSelf: "center" },
  });

const isWeb = Platform.OS === "web";
const webTextSize = (baseSize: number) => {
  if (!isWeb) return baseSize;
  if (baseSize >= 16) return baseSize + 3;
  if (baseSize >= 13) return baseSize + 2;
  return baseSize + 1.5;
};

export default PresetPickerModal;
