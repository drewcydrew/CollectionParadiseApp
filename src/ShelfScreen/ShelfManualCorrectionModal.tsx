import React from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Button, { IconButton } from "../components/Button";

import ShelfTitleSearchRow from "./ShelfTitleSearchRow";
import type {
  ShelfEntryField,
  ShelfPanelColours,
  ShelfTitleSearchEntry,
} from "./ShelfPanelTypes";

interface ShelfManualCorrectionModalProps {
  visible: boolean;
  entry: ShelfTitleSearchEntry | null;
  serverlessUrl: string;
  isDesktopLayout: boolean;
  colours: ShelfPanelColours;
  onClose: () => void;
  onFieldChange: (entryId: string, field: ShelfEntryField, value: string) => void;
  onSearch: (entryId: string) => void;
  onSelectResult: (entryId: string, resultIndex: number) => void;
  onDeleteEntry: (entryId: string) => void;
}

const ShelfManualCorrectionModal: React.FC<ShelfManualCorrectionModalProps> = ({
  visible,
  entry,
  serverlessUrl,
  isDesktopLayout,
  colours,
  onClose,
  onFieldChange,
  onSearch,
  onSelectResult,
  onDeleteEntry,
}) => {
  const handleSelectResult = (resultIndex: number) => {
    if (!entry) return;
    onSelectResult(entry.id, resultIndex);
    onClose();
  };

  const content = (
    <>
      <View style={styles.header}>
        <View style={styles.headingBlock}>
          <Text style={[styles.title, { color: colours.text }]}>
            Manual Correction
          </Text>
          <Text
            style={[styles.subtitle, { color: colours.textSecondary }]}
            numberOfLines={2}
          >
            {entry
              ? [entry.title.trim(), entry.author.trim()]
                  .filter(Boolean)
                  .join(" — ") || "Blank shelf entry"
              : "Blank shelf entry"}
          </Text>
        </View>
        <IconButton
          icon="close"
          variant="ghost"
          round
          size="md"
          accessibilityLabel="Close"
          iconColour={colours.textSecondary}
          style={styles.closeButton}
          onPress={onClose}
        />
      </View>

      {entry && (
        <ScrollView
          style={styles.body}
          contentContainerStyle={styles.bodyContent}
          keyboardShouldPersistTaps="handled"
        >
          <ShelfTitleSearchRow
            title={entry.title}
            author={entry.author}
            results={entry.results}
            serverlessUrl={serverlessUrl}
            isDesktopLayout={isDesktopLayout}
            selectedResultIndex={entry.selectedResultIndex}
            isSearching={entry.isSearching}
            hasSearched={entry.hasSearched}
            isLimited={entry.isLimited}
            error={entry.error}
            colours={colours}
            onTitleChange={(title) => onFieldChange(entry.id, "title", title)}
            onAuthorChange={(author) =>
              onFieldChange(entry.id, "author", author)
            }
            onSearch={() => onSearch(entry.id)}
            onSelectResult={handleSelectResult}
          />
        </ScrollView>
      )}

      {entry && (
        <Button
          label="Delete Shelf Entry"
          variant="destructive"
          icon="trash-outline"
          size="md"
          fullWidth
          style={styles.deleteButton}
          onPress={() => onDeleteEntry(entry.id)}
          accessibilityLabel="Delete shelf entry"
        />
      )}
    </>
  );

  return (
    <Modal
      transparent
      visible={visible && Boolean(entry)}
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.dialog, { backgroundColor: colours.panelBackground }]}
          onPress={(event) => event.stopPropagation()}
          accessibilityRole="none"
        >
          {content}
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    padding: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0, 0, 0, 0.45)",
  },
  dialog: {
    width: "100%",
    maxWidth: 900,
    maxHeight: "92%",
    borderRadius: 16,
    padding: 20,
    ...(Platform.OS === "web"
      ? { boxShadow: "0 12px 36px rgba(0, 0, 0, 0.24)" }
      : {
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.2,
          shadowRadius: 16,
          elevation: 8,
        }),
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 12,
  },
  headingBlock: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
  },
  subtitle: {
    fontSize: 14,
    fontWeight: "500",
  },
  closeButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
  },
  body: {
    flexShrink: 1,
  },
  bodyContent: {
    paddingBottom: 4,
  },
  deleteButton: {
    marginTop: 12,
  },
});

export default ShelfManualCorrectionModal;
