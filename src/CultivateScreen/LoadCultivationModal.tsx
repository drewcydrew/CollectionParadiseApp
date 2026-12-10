import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  FlatList,
  Platform,
  ScrollView,
} from "react-native";
import { SavedCultivation } from "../types/types";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import { useGarden } from "../context/garden/GardenContext";
import { buildSummary, formatSavedAt } from "./cultivateUtils";
import Button, { IconButton } from "../components/Button";

interface LoadCultivationModalProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (cultivation: SavedCultivation) => void;
}

type SubModal = "none" | "rename" | "delete";

const LoadCultivationModal: React.FC<LoadCultivationModalProps> = ({
  visible,
  onClose,
  onSelect,
}) => {
  const {
    cultivations: savedCultivations,
    deleteCultivation,
    renameCultivation,
  } = useGarden();
  const visibleCultivations = savedCultivations.filter((c) => !c.deleted);

  const [activeSubModal, setActiveSubModal] = useState<SubModal>("none");
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [pendingDeleteName, setPendingDeleteName] = useState("");
  const [pendingRenameId, setPendingRenameId] = useState<string | null>(null);
  const [renameInputValue, setRenameInputValue] = useState("");
  const [page, setPage] = useState(0);

  const { colours } = useTheme();
  const themedStyles = modalStyles(colours);

  const PAGE_SIZE = 5;
  const totalPages = Math.ceil(visibleCultivations.length / PAGE_SIZE);
  // Clamp page if items were deleted
  const safePage = Math.min(page, Math.max(0, totalPages - 1));
  const pagedCultivations = visibleCultivations.slice(
    safePage * PAGE_SIZE,
    (safePage + 1) * PAGE_SIZE,
  );

  // Reset page when modal opens
  React.useEffect(() => {
    if (visible) setPage(0);
  }, [visible]);

  // Derived visibility: list shows when parent says visible AND no sub-modal is active
  const listVisible = visible && activeSubModal === "none";
  const deleteVisible = activeSubModal === "delete";
  const renameVisible = activeSubModal === "rename";

  const handleSelectCultivation = (cultivation: SavedCultivation) => {
    onClose();
    onSelect(cultivation);
  };

  // --- Delete handlers ---
  const handleDeleteCultivation = (id: string, name: string) => {
    setPendingDeleteId(id);
    setPendingDeleteName(name);
    setActiveSubModal("delete");
  };

  const handleConfirmDelete = () => {
    if (pendingDeleteId) deleteCultivation(pendingDeleteId);
    setPendingDeleteId(null);
    setPendingDeleteName("");
    setActiveSubModal("none");
  };

  const handleCancelDelete = () => {
    setPendingDeleteId(null);
    setPendingDeleteName("");
    setActiveSubModal("none");
  };

  // --- Rename handlers ---
  const handleRenamePress = (id: string, currentName: string) => {
    setPendingRenameId(id);
    setRenameInputValue(currentName);
    setActiveSubModal("rename");
  };

  const handleConfirmRename = async () => {
    if (pendingRenameId && renameInputValue.trim()) {
      await renameCultivation(pendingRenameId, renameInputValue.trim());
    }
    setPendingRenameId(null);
    setRenameInputValue("");
    setActiveSubModal("none");
  };

  const handleCancelRename = () => {
    setPendingRenameId(null);
    setRenameInputValue("");
    setActiveSubModal("none");
  };

  return (
    <>
      {/* --- Load Cultivation Modal --- */}
      <Modal
        visible={listVisible}
        transparent
        animationType="fade"
        onRequestClose={onClose}
      >
        <View style={themedStyles.overlay}>
          <View style={themedStyles.loadModalCard}>
            <Text style={themedStyles.modalTitle}>Saved Cultivations</Text>
            {visibleCultivations.length === 0 ? (
              <Text style={themedStyles.emptyText}>No saved cultivations.</Text>
            ) : Platform.OS === "web" ? (
              <View>
                {pagedCultivations.map((item, index) => (
                  <React.Fragment key={item.id}>
                    {index > 0 && <View style={themedStyles.separator} />}
                    <TouchableOpacity
                      style={themedStyles.listRow}
                      onPress={() => handleSelectCultivation(item)}
                    >
                      <View style={themedStyles.listRowContent}>
                        <Text style={themedStyles.listRowName}>
                          {item.name}
                        </Text>
                        <Text style={themedStyles.listRowMode}>
                          {item.mode ?? "—"}
                        </Text>
                        <Text style={themedStyles.listRowMeta}>
                          {buildSummary(item)}
                        </Text>
                        <Text style={themedStyles.listRowDate}>
                          {formatSavedAt(item.savedAt)}
                        </Text>
                      </View>
                      <IconButton
                        icon="pencil-outline"
                        accessibilityLabel={`Rename ${item.name}`}
                        size="sm"
                        variant="ghost"
                        onPress={() => handleRenamePress(item.id, item.name)}
                      />
                      <IconButton
                        icon="trash-outline"
                        accessibilityLabel={`Delete ${item.name}`}
                        size="sm"
                        variant="destructive"
                        onPress={() =>
                          handleDeleteCultivation(item.id, item.name)
                        }
                      />
                    </TouchableOpacity>
                  </React.Fragment>
                ))}
                {totalPages > 1 && (
                  <View style={themedStyles.pagination}>
                    <IconButton
                      icon="chevron-back"
                      accessibilityLabel="Previous page"
                      size="sm"
                      variant="neutral"
                      onPress={() => setPage((p) => Math.max(0, p - 1))}
                      disabled={page === 0}
                    />
                    <Text style={themedStyles.pageText}>
                      {page + 1} / {totalPages}
                    </Text>
                    <IconButton
                      icon="chevron-forward"
                      accessibilityLabel="Next page"
                      size="sm"
                      variant="neutral"
                      onPress={() =>
                        setPage((p) => Math.min(totalPages - 1, p + 1))
                      }
                      disabled={page >= totalPages - 1}
                    />
                  </View>
                )}
              </View>
            ) : (
              <FlatList
                style={themedStyles.list}
                data={visibleCultivations}
                keyExtractor={(item) => item.id}
                ItemSeparatorComponent={() => (
                  <View style={themedStyles.separator} />
                )}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={themedStyles.listRow}
                    onPress={() => handleSelectCultivation(item)}
                  >
                    <View style={themedStyles.listRowContent}>
                      <Text style={themedStyles.listRowName}>{item.name}</Text>
                      <Text style={themedStyles.listRowMode}>
                        {item.mode ?? "—"}
                      </Text>
                      <Text style={themedStyles.listRowMeta}>
                        {buildSummary(item)}
                      </Text>
                      <Text style={themedStyles.listRowDate}>
                        {formatSavedAt(item.savedAt)}
                      </Text>
                    </View>
                    <IconButton
                      icon="pencil-outline"
                      accessibilityLabel={`Rename ${item.name}`}
                      size="sm"
                      variant="ghost"
                      onPress={() => handleRenamePress(item.id, item.name)}
                    />
                    <IconButton
                      icon="trash-outline"
                      accessibilityLabel={`Delete ${item.name}`}
                      size="sm"
                      variant="destructive"
                      onPress={() =>
                        handleDeleteCultivation(item.id, item.name)
                      }
                    />
                  </TouchableOpacity>
                )}
              />
            )}
            <View style={themedStyles.modalButtons}>
              <Button
                label="Close"
                size="sm"
                variant="neutral"
                onPress={onClose}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* --- Rename Cultivation Modal --- */}
      <Modal
        visible={renameVisible}
        transparent
        animationType="fade"
        onRequestClose={handleCancelRename}
      >
        <KeyboardAvoidingView behavior="padding" style={themedStyles.overlay}>
          <View style={themedStyles.modalCard}>
            <Text style={themedStyles.modalTitle}>Rename Cultivation</Text>
            <TextInput
              style={themedStyles.nameInput}
              placeholder="Cultivation name…"
              placeholderTextColor={colours.textSecondary}
              value={renameInputValue}
              onChangeText={setRenameInputValue}
              autoFocus
            />
            <View style={themedStyles.modalButtons}>
              <Button
                label="Cancel"
                size="sm"
                variant="neutral"
                onPress={handleCancelRename}
              />
              <Button
                label="Confirm"
                size="sm"
                variant="primary"
                onPress={handleConfirmRename}
                disabled={!renameInputValue.trim()}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* --- Delete Confirm Modal --- */}
      <Modal
        visible={deleteVisible}
        transparent
        animationType="fade"
        onRequestClose={handleCancelDelete}
      >
        <View style={themedStyles.overlay}>
          <View style={themedStyles.modalCard}>
            <Text style={themedStyles.modalTitle}>Delete Cultivation?</Text>
            <Text style={themedStyles.modalSubtitle}>
              {`"${pendingDeleteName}" will be permanently deleted.`}
            </Text>
            <View style={themedStyles.modalButtons}>
              <Button
                label="Cancel"
                size="sm"
                variant="neutral"
                onPress={handleCancelDelete}
              />
              <Button
                label="Delete"
                size="sm"
                variant="destructive"
                onPress={handleConfirmDelete}
              />
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
};

const modalStyles = (colours: typeof lightColours) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.45)",
      justifyContent: "center",
      alignItems: "center",
      padding: 24,
    },
    modalCard: {
      backgroundColor: colours.panelBackground,
      borderRadius: 12,
      padding: 20,
      width: "100%",
      maxWidth: 420,
    },
    loadModalCard: {
      backgroundColor: colours.panelBackground,
      borderRadius: 12,
      padding: 20,
      width: "100%",
      maxWidth: 480,
      maxHeight: "80%",
      overflow: "hidden",
      flexDirection: "column",
    },
    modalTitle: {
      fontSize: 17,
      fontWeight: "700",
      color: colours.text,
      marginBottom: 8,
    },
    modalSubtitle: {
      fontSize: 13,
      color: colours.textSecondary,
      marginBottom: 12,
    },
    nameInput: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      padding: 10,
      fontSize: 15,
      color: colours.text,
      backgroundColor: colours.background,
      marginBottom: 16,
    },
    modalButtons: {
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: 10,
      marginTop: 8,
    },
    modalButton: {
      paddingHorizontal: 18,
      paddingVertical: 9,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
    },
    cancelButton: {
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
    },
    cancelButtonText: {
      color: colours.text,
      fontSize: 14,
      fontWeight: "600",
    },
    confirmButton: {
      backgroundColor: colours.primary,
    },
    confirmButtonText: {
      color: "#fff",
      fontSize: 14,
      fontWeight: "600",
    },
    deleteConfirmButton: {
      backgroundColor: colours.warning, // Pomegranate Red — destructive action
    },
    deleteConfirmButtonText: {
      color: "#fff",
      fontSize: 14,
      fontWeight: "600",
    },
    disabledButton: {
      opacity: 0.5,
    },
    list: {
      flexGrow: 0,
      flexShrink: 1,
    },
    emptyText: {
      fontSize: 14,
      color: colours.textSecondary,
      textAlign: "center",
      paddingVertical: 16,
    },
    listRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 10,
      paddingHorizontal: 4,
    },
    listRowContent: {
      flex: 1,
      flexShrink: 1,
    },
    listRowName: {
      fontSize: 15,
      fontWeight: "700",
      color: colours.text,
    },
    listRowMode: {
      fontSize: 12,
      color: colours.primary,
      fontWeight: "600",
      textTransform: "capitalize",
      marginTop: 1,
    },
    listRowMeta: {
      fontSize: 12,
      color: colours.textSecondary,
      marginTop: 2,
    },
    listRowDate: {
      fontSize: 11,
      color: colours.textSecondary,
      marginTop: 1,
    },
    renameButton: {
      padding: 8,
    },
    deleteButton: {
      padding: 8,
    },
    separator: {
      height: 1,
      backgroundColor: colours.border,
    },
    pagination: {
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
      paddingTop: 12,
      gap: 16,
    },
    pageButton: {
      padding: 6,
      borderRadius: 4,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
    },
    pageText: {
      fontSize: 13,
      fontWeight: "600",
      color: colours.text,
    },
  });

export default LoadCultivationModal;
