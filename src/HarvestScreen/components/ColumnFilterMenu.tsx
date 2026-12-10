import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  FlatList,
  ScrollView,
  Platform,
  KeyboardAvoidingView,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";

interface ColumnFilterMenuProps {
  visible: boolean;
  columnLabel: string;
  /** All unique values available for this column (unfiltered by this menu's own selection). */
  values: string[];
  /** Currently active selection; empty array means "all" (no filter applied). */
  selectedValues: string[];
  onApply: (values: string[]) => void;
  onClose: () => void;
  /** Free-text "contains" filter: the single typed query is stored as the sole selected value. */
  textSearch?: boolean;
}

/** Excel-style checklist filter with immediate live updates. */
const ColumnFilterMenu: React.FC<ColumnFilterMenuProps> = ({
  visible,
  columnLabel,
  values,
  selectedValues,
  onApply,
  onClose,
  textSearch = false,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const { height: windowHeight } = useWindowDimensions();
  // The sheet is content-sized on native, so the list needs an explicit cap rather than flex: 1.
  const listMaxHeight = Math.min(320, windowHeight * 0.45);

  const [search, setSearch] = useState("");
  // Active selection while the menu is open. Updates are applied immediately.
  const [staged, setStaged] = useState<Set<string>>(new Set());

  // Reset staged selection whenever the menu is (re)opened
  useEffect(() => {
    if (visible) {
      setStaged(
        selectedValues.length > 0 ? new Set(selectedValues) : new Set(values),
      );
      setSearch("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const availableValueSet = useMemo(() => new Set(values), [values]);

  const displayValues = useMemo(() => {
    const unavailableSelections = selectedValues.filter(
      (value) => !availableValueSet.has(value),
    );
    return [...unavailableSelections, ...values];
  }, [availableValueSet, selectedValues, values]);

  const filteredValues = useMemo(() => {
    if (!search.trim()) return displayValues;
    const q = search.trim().toLowerCase();
    return displayValues.filter((v) => v.toLowerCase().includes(q));
  }, [displayValues, search]);

  const normalizeSelection = useCallback(
    (nextSet: Set<string>) => {
      const allSelected =
        nextSet.size === values.length &&
        values.every((value) => nextSet.has(value));
      return allSelected || nextSet.size === 0 ? [] : Array.from(nextSet);
    },
    [values],
  );

  const applySelection = useCallback(
    (nextSet: Set<string>) => {
      onApply(normalizeSelection(nextSet));
    },
    [normalizeSelection, onApply],
  );

  const toggleValue = useCallback(
    (value: string) => {
      setStaged((prev) => {
        const next = new Set(prev);
        if (next.has(value)) {
          next.delete(value);
        } else {
          next.add(value);
        }
        applySelection(next);
        return next;
      });
    },
    [applySelection],
  );

  const handleSelectAll = useCallback(() => {
    const next = new Set<string>(values);
    setStaged(next);
    applySelection(next);
  }, [applySelection, values]);

  const handleClear = useCallback(() => {
    const next = new Set<string>();
    setStaged(next);
    applySelection(next);
  }, [applySelection]);

  const renderValueRow = useCallback(
    (item: string) => {
      const checked = staged.has(item);
      const isUnavailable = !availableValueSet.has(item);
      return (
        <TouchableOpacity
          key={item}
          style={[
            themedStyles.row,
            isUnavailable && themedStyles.unavailableRow,
          ]}
          onPress={() => toggleValue(item)}
        >
          <View
            style={[
              themedStyles.checkbox,
              checked && themedStyles.checkboxChecked,
            ]}
          >
            {checked && <Ionicons name="checkmark" size={13} color="#fff" />}
          </View>
          <View style={themedStyles.rowLabelContainer}>
            <Text
              style={[
                themedStyles.rowText,
                isUnavailable && themedStyles.unavailableRowText,
              ]}
              numberOfLines={1}
            >
              {item || "(blank)"}
            </Text>
            {isUnavailable && (
              <View style={themedStyles.unavailableLabel}>
                <Ionicons
                  name="alert-circle-outline"
                  size={12}
                  color={colours.idleText ?? colours.text}
                />
                <Text style={themedStyles.unavailableLabelText}>
                  Unavailable
                </Text>
              </View>
            )}
          </View>
        </TouchableOpacity>
      );
    },
    [availableValueSet, colours, staged, themedStyles, toggleValue],
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={themedStyles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
        />
        <View style={themedStyles.sheet}>
          <View style={themedStyles.header}>
            <Text style={themedStyles.title}>Filter: {columnLabel}</Text>
            <TouchableOpacity onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={22} color={colours.text} />
            </TouchableOpacity>
          </View>

          <View style={themedStyles.searchRow}>
            <Ionicons
              name="search"
              size={16}
              color={colours.idleText ?? colours.text}
            />
            {textSearch ? (
              <TextInput
                style={themedStyles.searchInput}
                placeholder="Contains text..."
                placeholderTextColor={colours.idleText ?? colours.border}
                value={selectedValues[0] ?? ""}
                onChangeText={(text) => onApply(text.trim() ? [text] : [])}
                autoCorrect={false}
                autoCapitalize="none"
              />
            ) : (
              <TextInput
                style={themedStyles.searchInput}
                placeholder="Search values..."
                placeholderTextColor={colours.idleText ?? colours.border}
                value={search}
                onChangeText={setSearch}
              />
            )}
          </View>

          {!textSearch && (
            <>
          <View style={themedStyles.quickActionsRow}>
            <TouchableOpacity onPress={handleSelectAll}>
              <Text style={themedStyles.quickActionText}>Select All</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleClear}>
              <Text style={themedStyles.quickActionText}>Clear</Text>
            </TouchableOpacity>
          </View>

          <View
            style={[themedStyles.listContainer, { maxHeight: listMaxHeight }]}
          >
            {Platform.OS === "web" ? (
              <ScrollView
                style={themedStyles.list}
                contentContainerStyle={themedStyles.listContent}
                showsVerticalScrollIndicator={true}
                keyboardShouldPersistTaps="handled"
              >
                {filteredValues.length > 0 ? (
                  filteredValues.map(renderValueRow)
                ) : (
                  <Text style={themedStyles.emptyText}>No matching values</Text>
                )}
              </ScrollView>
            ) : (
              <FlatList
                style={themedStyles.list}
                contentContainerStyle={themedStyles.listContent}
                data={filteredValues}
                keyExtractor={(item) => item}
                showsVerticalScrollIndicator={true}
                keyboardShouldPersistTaps="handled"
                renderItem={({ item }) => renderValueRow(item)}
                ListEmptyComponent={
                  <Text style={themedStyles.emptyText}>No matching values</Text>
                }
              />
            )}
          </View>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.5)",
      justifyContent: "center",
      alignItems: "center",
      padding: 24,
    },
    sheet: {
      width: "100%",
      maxWidth: 420,
      maxHeight: "75%",
      backgroundColor: colours.panelBackground,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colours.border,
      overflow: "hidden",
      flexDirection: "column",
      flexShrink: 1,
      minHeight: 0,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    title: {
      fontSize: 15,
      fontWeight: "700",
      color: colours.text,
    },
    searchRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginHorizontal: 16,
      marginTop: 12,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
    },
    searchInput: {
      flex: 1,
      fontSize: 13,
      color: colours.text,
      padding: 0,
    },
    quickActionsRow: {
      flexDirection: "row",
      gap: 16,
      marginHorizontal: 16,
      marginTop: 10,
      marginBottom: 4,
    },
    quickActionText: {
      fontSize: 12,
      fontWeight: "600",
      color: colours.primary,
    },
    listContainer: {
      minHeight: 120,
      marginTop: 4,
      paddingHorizontal: 8,
      borderTopWidth: 1,
      borderBottomWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
      overflow: "hidden",
    },
    list: {
      flexGrow: 0,
    },
    listContent: {
      paddingVertical: 4,
      paddingHorizontal: 0,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingHorizontal: 8,
      paddingVertical: 8,
    },
    checkbox: {
      width: 18,
      height: 18,
      borderWidth: 2,
      borderColor: colours.border,
      borderRadius: 4,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colours.background,
    },
    checkboxChecked: {
      backgroundColor: colours.primary,
      borderColor: colours.primary,
    },
    rowText: {
      flex: 1,
      fontSize: 13,
      color: colours.text,
    },
    rowLabelContainer: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    unavailableRow: {
      opacity: 0.7,
    },
    unavailableRowText: {
      color: colours.idleText ?? colours.text,
    },
    unavailableLabel: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    unavailableLabelText: {
      fontSize: 10,
      color: colours.idleText ?? colours.text,
    },
    emptyText: {
      textAlign: "center",
      paddingVertical: 20,
      fontSize: 12,
      color: colours.idleText ?? colours.text,
    },
  });

export default ColumnFilterMenu;
