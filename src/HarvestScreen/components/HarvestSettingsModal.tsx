import React, { useCallback, useMemo } from "react";
import {
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { BOOK_TABLE_COLUMNS, TableColumnKey } from "./BookTableColumns";
import {
  BADGE_OPTIONS,
  BADGE_SIZE_OPTIONS,
  BADGE_STYLE_OPTIONS,
} from "../../types/badgeSettings";
import type {
  BadgeConfig,
  BadgeKey,
  BadgeSettings,
} from "../../types/badgeSettings";

interface HarvestSettingsModalProps {
  visible: boolean;
  onClose: () => void;
  preferredCoverImageSize: "small" | "medium" | "large";
  onPreferredCoverImageSizeChange: (size: "small" | "medium" | "large") => void;
  badgeSettings: BadgeSettings;
  onBadgeSettingChange: (key: BadgeKey, patch: Partial<BadgeConfig>) => void;
  visibleTableColumns: TableColumnKey[];
  onVisibleTableColumnsChange: (columns: TableColumnKey[]) => void;
}

const HarvestSettingsModal: React.FC<HarvestSettingsModalProps> = ({
  visible,
  onClose,
  preferredCoverImageSize,
  onPreferredCoverImageSizeChange,
  badgeSettings,
  onBadgeSettingChange,
  visibleTableColumns,
  onVisibleTableColumnsChange,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const orderedVisibleColumns = useMemo(
    () =>
      visibleTableColumns
        .map((columnKey) =>
          BOOK_TABLE_COLUMNS.find((column) => column.key === columnKey),
        )
        .filter((column): column is (typeof BOOK_TABLE_COLUMNS)[number] =>
          Boolean(column),
        ),
    [visibleTableColumns],
  );

  const reorderColumns = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) {
        return;
      }

      const nextVisibleColumns = [...visibleTableColumns];
      const [movedColumn] = nextVisibleColumns.splice(fromIndex, 1);
      if (!movedColumn) {
        return;
      }

      nextVisibleColumns.splice(toIndex, 0, movedColumn);
      onVisibleTableColumnsChange(nextVisibleColumns);
    },
    [onVisibleTableColumnsChange, visibleTableColumns],
  );

  const toggleColumn = (columnKey: TableColumnKey) => {
    const isVisible = visibleTableColumns.includes(columnKey);
    if (isVisible && visibleTableColumns.length <= 1) {
      return;
    }

    const nextVisibleColumns = isVisible
      ? visibleTableColumns.filter((key) => key !== columnKey)
      : [...visibleTableColumns, columnKey];

    onVisibleTableColumnsChange(nextVisibleColumns);
  };

  return (
    <Modal
      animationType="slide"
      transparent
      visible={visible}
      onRequestClose={onClose}
    >
      <SafeAreaView style={themedStyles.modalBackdrop}>
        <View style={themedStyles.modalCard}>
          <View style={themedStyles.modalHeader}>
            <Text style={themedStyles.modalTitle}>Harvest settings</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color={colours.text} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={themedStyles.sectionTitle}>Cover size</Text>
          <Text style={themedStyles.modalSubtitle}>
            Choose the preferred size for cover images loaded from the
            coverimages endpoint.
          </Text>

          <View style={themedStyles.sizeButtonRow}>
            {(["small", "medium", "large"] as const).map((size) => {
              const isSelected = preferredCoverImageSize === size;
              return (
                <TouchableOpacity
                  key={size}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    onPreferredCoverImageSizeChange(size);
                  }}
                  style={[
                    themedStyles.sizeOptionButton,
                    isSelected && themedStyles.sizeOptionButtonSelected,
                  ]}
                >
                  <Text
                    style={[
                      themedStyles.sizeOptionText,
                      isSelected && themedStyles.sizeOptionTextSelected,
                    ]}
                  >
                    {size.charAt(0).toUpperCase() + size.slice(1)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={themedStyles.sectionTitle}>Badges</Text>
          <Text style={themedStyles.modalSubtitle}>
            Customize which badges appear over book covers in the gallery view,
            along with each badge's size and style. Use the eye button on the
            crop header to show or hide all badges.
          </Text>
          {BADGE_OPTIONS.map((option) => {
            const config = badgeSettings[option.key];
            return (
              <View key={option.key} style={themedStyles.badgeOptionCard}>
                <View style={themedStyles.switchRow}>
                  <Text style={themedStyles.switchLabel}>{option.label}</Text>
                  <Switch
                    value={config.enabled}
                    onValueChange={(enabled) =>
                      onBadgeSettingChange(option.key, { enabled })
                    }
                    trackColor={{ false: colours.border, true: colours.primary }}
                    thumbColor={colours.panelBackground}
                    ios_backgroundColor={colours.border}
                  />
                </View>
                <Text style={themedStyles.badgeOptionDescription}>
                  {option.description}
                </Text>

                <View
                  style={[
                    themedStyles.badgeControlsGroup,
                    !config.enabled && themedStyles.badgeControlsDisabled,
                  ]}
                >
                  <View style={themedStyles.badgeControlRow}>
                    <Text style={themedStyles.badgeControlLabel}>Size</Text>
                    <View style={themedStyles.badgeChipRow}>
                      {BADGE_SIZE_OPTIONS.map((sizeOption) => {
                        const isSelected = config.size === sizeOption.value;
                        return (
                          <TouchableOpacity
                            key={sizeOption.value}
                            disabled={!config.enabled}
                            accessibilityRole="button"
                            accessibilityState={{
                              selected: isSelected,
                              disabled: !config.enabled,
                            }}
                            onPress={() =>
                              onBadgeSettingChange(option.key, {
                                size: sizeOption.value,
                              })
                            }
                            style={[
                              themedStyles.badgeChip,
                              isSelected && themedStyles.badgeChipSelected,
                            ]}
                          >
                            <Text
                              style={[
                                themedStyles.badgeChipText,
                                isSelected && themedStyles.badgeChipTextSelected,
                              ]}
                            >
                              {sizeOption.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>

                  <View style={themedStyles.badgeControlRow}>
                    <Text style={themedStyles.badgeControlLabel}>Style</Text>
                    <View style={themedStyles.badgeChipRow}>
                      {BADGE_STYLE_OPTIONS.map((styleOption) => {
                        const isSelected = config.style === styleOption.value;
                        return (
                          <TouchableOpacity
                            key={styleOption.value}
                            disabled={!config.enabled}
                            accessibilityRole="button"
                            accessibilityState={{
                              selected: isSelected,
                              disabled: !config.enabled,
                            }}
                            onPress={() =>
                              onBadgeSettingChange(option.key, {
                                style: styleOption.value,
                              })
                            }
                            style={[
                              themedStyles.badgeChip,
                              isSelected && themedStyles.badgeChipSelected,
                            ]}
                          >
                            <Text
                              style={[
                                themedStyles.badgeChipText,
                                isSelected && themedStyles.badgeChipTextSelected,
                              ]}
                            >
                              {styleOption.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                </View>
              </View>
            );
          })}

          <Text style={themedStyles.sectionTitle}>Visible columns</Text>
          <Text style={themedStyles.modalSubtitle}>
            Use the up/down arrows to set the table order. Toggle any column on
            or off to hide or show it.
          </Text>

          <View style={themedStyles.columnList}>
            {orderedVisibleColumns.map((column, index) => (
              <View key={column.key} style={themedStyles.columnToggle}>
                <View style={themedStyles.columnToggleMain}>
                  <Text style={themedStyles.columnToggleText}>
                    {column.label}
                  </Text>
                </View>

                <View style={themedStyles.columnToggleControls}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`Move ${column.label} up`}
                    onPress={() =>
                      reorderColumns(index, Math.max(0, index - 1))
                    }
                    disabled={index === 0}
                    style={[
                      themedStyles.columnMoveButton,
                      index === 0 && themedStyles.columnMoveButtonDisabled,
                    ]}
                  >
                    <Ionicons
                      name="chevron-up"
                      size={18}
                      color={index === 0 ? colours.idleText : colours.text}
                    />
                  </TouchableOpacity>

                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`Move ${column.label} down`}
                    onPress={() =>
                      reorderColumns(
                        index,
                        Math.min(visibleTableColumns.length - 1, index + 1),
                      )
                    }
                    disabled={index === visibleTableColumns.length - 1}
                    style={[
                      themedStyles.columnMoveButton,
                      index === visibleTableColumns.length - 1 &&
                        themedStyles.columnMoveButtonDisabled,
                    ]}
                  >
                    <Ionicons
                      name="chevron-down"
                      size={18}
                      color={
                        index === visibleTableColumns.length - 1
                          ? colours.idleText
                          : colours.text
                      }
                    />
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => toggleColumn(column.key)}
                    accessibilityRole="button"
                    accessibilityLabel={`Hide ${column.label}`}
                    style={themedStyles.columnToggleAction}
                  >
                    <Ionicons
                      name="checkmark"
                      size={16}
                      color={colours.panelBackground}
                    />
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>

          <View style={themedStyles.hiddenColumnsSection}>
            <Text style={themedStyles.subtleSectionTitle}>Hidden columns</Text>
            <View style={themedStyles.columnList}>
              {BOOK_TABLE_COLUMNS.filter(
                (column) =>
                  column.key !== "mark" &&
                  !visibleTableColumns.includes(column.key as TableColumnKey),
              ).map((column) => (
                <TouchableOpacity
                  key={column.key}
                  onPress={() => toggleColumn(column.key as TableColumnKey)}
                  style={themedStyles.hiddenColumnToggle}
                >
                  <Text style={themedStyles.hiddenColumnToggleText}>
                    {column.label}
                  </Text>
                  <Ionicons name="add" size={16} color={colours.text} />
                </TouchableOpacity>
              ))}
            </View>
          </View>
          </ScrollView>
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    modalBackdrop: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.35)",
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
    },
    modalCard: {
      width: "100%",
      maxWidth: 500,
      maxHeight: "90%",
      backgroundColor: colours.panelBackground,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colours.border,
      padding: 20,
    },
    modalHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 12,
    },
    modalTitle: {
      fontSize: 20,
      fontWeight: "700",
      color: colours.text,
    },
    sectionTitle: {
      marginTop: 18,
      marginBottom: 6,
      fontSize: 14,
      fontWeight: "700",
      color: colours.text,
    },
    modalSubtitle: {
      marginBottom: 14,
      color: colours.idleText,
      fontSize: 13,
      lineHeight: 18,
    },
    switchRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 6,
    },
    switchLabel: {
      fontSize: 14,
      color: colours.text,
    },
    badgeOptionCard: {
      marginBottom: 10,
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
    },
    badgeOptionDescription: {
      color: colours.idleText,
      fontSize: 12,
      lineHeight: 16,
      marginBottom: 8,
    },
    badgeControlsGroup: {
      gap: 6,
    },
    badgeControlsDisabled: {
      opacity: 0.45,
    },
    badgeControlRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    badgeControlLabel: {
      width: 36,
      fontSize: 12,
      fontWeight: "600",
      color: colours.idleText,
    },
    badgeChipRow: {
      flex: 1,
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6,
    },
    badgeChip: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    badgeChipSelected: {
      backgroundColor: colours.primary,
      borderColor: colours.primary,
    },
    badgeChipText: {
      fontSize: 12,
      fontWeight: "600",
      color: colours.text,
    },
    badgeChipTextSelected: {
      color: colours.panelBackground,
    },
    sizeButtonRow: {
      flexDirection: "row",
      gap: 8,
      marginBottom: 8,
    },
    sizeOptionButton: {
      flex: 1,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
      paddingVertical: 10,
      alignItems: "center",
    },
    sizeOptionButtonSelected: {
      backgroundColor: colours.primary,
      borderColor: colours.primary,
    },
    sizeOptionText: {
      color: colours.text,
      fontWeight: "600",
    },
    sizeOptionTextSelected: {
      color: colours.panelBackground,
    },
    columnList: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 8,
    },
    hiddenColumnsSection: {
      marginTop: 16,
    },
    subtleSectionTitle: {
      marginTop: 6,
      marginBottom: 8,
      fontSize: 12,
      fontWeight: "700",
      color: colours.text,
      opacity: 0.8,
    },
    columnToggle: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      minWidth: 140,
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
      gap: 8,
    },
    columnToggleMain: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      flexShrink: 1,
    },
    columnToggleControls: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    columnMoveButton: {
      width: 26,
      height: 26,
      borderRadius: 6,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
    },
    columnMoveButtonDisabled: {
      opacity: 0.5,
    },
    columnToggleAction: {
      width: 24,
      height: 24,
      borderRadius: 6,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colours.primary,
    },
    columnToggleText: {
      color: colours.text,
      fontSize: 12,
      fontWeight: "600",
      flexShrink: 1,
    },
    hiddenColumnToggle: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      minWidth: 140,
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.background,
      gap: 8,
      opacity: 0.8,
    },
    hiddenColumnToggleText: {
      color: colours.text,
      fontSize: 12,
      fontWeight: "600",
    },
  });

export default HarvestSettingsModal;
