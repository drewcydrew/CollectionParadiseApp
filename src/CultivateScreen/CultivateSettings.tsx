import React, { useState } from "react";
import { StyleSheet, View, Modal, Text, Platform, Switch } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import { IconButton } from "../components/Button";

interface CultivateSettingsProps {
  // Make modalVisible and setModalVisible optional
  modalVisible?: boolean;
  setModalVisible?: (visible: boolean) => void;
  // Add option to hide floating button
  showFloatingButton?: boolean;
  /** Heading of the dialog. Defaults to "Cultivate Settings". */
  title?: string;
  /** Line under the heading. */
  subtitle?: string;
  /** Hide the Excluded Libraries Filter toggle (for screens that always show those filters). */
  hideExcludedLibrariesToggle?: boolean;
  /** Hide the Status Filter toggle (for screens that always show that filter). */
  hideStatusToggle?: boolean;
}

const CultivateSettings: React.FC<CultivateSettingsProps> = ({
  modalVisible: externalModalVisible,
  setModalVisible: externalSetModalVisible,
  showFloatingButton = true,
  title = "Cultivate Settings",
  subtitle = "Manage Cultivate filters, panel expansion, and slider indicators.",
  hideExcludedLibrariesToggle = false,
  hideStatusToggle = false,
}) => {
  // Internal state for modal visibility when not controlled externally
  const [internalModalVisible, setInternalModalVisible] =
    useState<boolean>(false);

  // Use either external or internal modal state
  const modalVisible =
    externalModalVisible !== undefined
      ? externalModalVisible
      : internalModalVisible;

  const setModalVisible = externalSetModalVisible || setInternalModalVisible;

  const {
    colours,
    showBisacFilter,
    setShowBisacFilter,
    showGeographicFilter,
    setShowGeographicFilter,
    showDeiFilter,
    setShowDeiFilter,
    showItemTypeFilter,
    setShowItemTypeFilter,
    showStatusFilter,
    setShowStatusFilter,
    showExcludedLibrariesFilter,
    setShowExcludedLibrariesFilter,
    showPercentageIndicators,
    setShowPercentageIndicators,
    allowSimultaneousPanelExpansion,
    setAllowSimultaneousPanelExpansion,
  } = useTheme();
  const themedStyles = styles(colours);

  return (
    <>
      {/* Floating help button */}
      {showFloatingButton && (
        <IconButton
          style={themedStyles.floatingButton}
          icon="settings-outline"
          accessibilityLabel="View cultivation settings"
          size="md"
          variant="primary"
          round
          onPress={() => setModalVisible(true)}
        />
      )}

      {/* Modal content */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <SafeAreaView style={themedStyles.centeredView}>
          <View style={themedStyles.modalView}>
            <View style={themedStyles.modalHeader}>
              <Text style={themedStyles.modalTitle}>{title}</Text>
              <IconButton
                icon="close"
                accessibilityLabel="Close cultivation settings"
                size="sm"
                variant="ghost"
                onPress={() => setModalVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              />
            </View>

            <Text style={themedStyles.modalSubtitle}>{subtitle}</Text>

            <View style={themedStyles.card}>
              <View style={themedStyles.toggleRow}>
                <View style={themedStyles.toggleText}>
                  <Text style={themedStyles.optionLabel}>BISAC Filter</Text>
                  <Text style={themedStyles.optionDescription}>
                    Show BISAC subject filter
                  </Text>
                </View>
                <Switch
                  value={showBisacFilter}
                  onValueChange={(val) => setShowBisacFilter(val)}
                  trackColor={{ false: colours.border, true: colours.primary }}
                  thumbColor={colours.panelBackground}
                />
              </View>

              <View style={themedStyles.rowDivider} />

              <View style={themedStyles.toggleRow}>
                <View style={themedStyles.toggleText}>
                  <Text style={themedStyles.optionLabel}>
                    Geographic Filter
                  </Text>
                  <Text style={themedStyles.optionDescription}>
                    Show geographic location filter
                  </Text>
                </View>
                <Switch
                  value={showGeographicFilter}
                  onValueChange={(val) => setShowGeographicFilter(val)}
                  trackColor={{ false: colours.border, true: colours.primary }}
                  thumbColor={colours.panelBackground}
                />
              </View>

              <View style={themedStyles.rowDivider} />

              <View style={themedStyles.toggleRow}>
                <View style={themedStyles.toggleText}>
                  <Text style={themedStyles.optionLabel}>DEI Filter</Text>
                  <Text style={themedStyles.optionDescription}>
                    Show DEI category filter
                  </Text>
                </View>
                <Switch
                  value={showDeiFilter}
                  onValueChange={(val) => setShowDeiFilter(val)}
                  trackColor={{ false: colours.border, true: colours.primary }}
                  thumbColor={colours.panelBackground}
                />
              </View>

              <View style={themedStyles.rowDivider} />

              <View style={themedStyles.toggleRow}>
                <View style={themedStyles.toggleText}>
                  <Text style={themedStyles.optionLabel}>Item Type Filter</Text>
                  <Text style={themedStyles.optionDescription}>
                    Show item type filter
                  </Text>
                </View>
                <Switch
                  value={showItemTypeFilter}
                  onValueChange={(val) => setShowItemTypeFilter(val)}
                  trackColor={{ false: colours.border, true: colours.primary }}
                  thumbColor={colours.panelBackground}
                />
              </View>

              <View style={themedStyles.rowDivider} />

              {!hideStatusToggle && (
                <>
                  <View style={themedStyles.toggleRow}>
                    <View style={themedStyles.toggleText}>
                      <Text style={themedStyles.optionLabel}>Status Filter</Text>
                      <Text style={themedStyles.optionDescription}>
                        Show item status filter (Weeding and Transfers)
                      </Text>
                    </View>
                    <Switch
                      value={showStatusFilter}
                      onValueChange={(val) => setShowStatusFilter(val)}
                      trackColor={{
                        false: colours.border,
                        true: colours.primary,
                      }}
                      thumbColor={colours.panelBackground}
                      accessibilityLabel="Status Filter"
                    />
                  </View>

                  <View style={themedStyles.rowDivider} />
                </>
              )}

              {!hideExcludedLibrariesToggle && (
                <>
              <View style={themedStyles.toggleRow}>
                <View style={themedStyles.toggleText}>
                  <Text style={themedStyles.optionLabel}>
                    Excluded Libraries Filter
                  </Text>
                  <Text style={themedStyles.optionDescription}>
                    Show excluded libraries filter
                  </Text>
                </View>
                <Switch
                  value={showExcludedLibrariesFilter}
                  onValueChange={(val) => setShowExcludedLibrariesFilter(val)}
                  trackColor={{ false: colours.border, true: colours.primary }}
                  thumbColor={colours.panelBackground}
                />
              </View>

              <View style={themedStyles.rowDivider} />
                </>
              )}

              <View style={themedStyles.toggleRow}>
                <View style={themedStyles.toggleText}>
                  <Text style={themedStyles.optionLabel}>
                    Percentage Indicators
                  </Text>
                  <Text style={themedStyles.optionDescription}>
                    Show quartile bands and % in filter sliders
                  </Text>
                </View>
                <Switch
                  value={showPercentageIndicators}
                  onValueChange={(val) => setShowPercentageIndicators(val)}
                  trackColor={{ false: colours.border, true: colours.primary }}
                  thumbColor={colours.panelBackground}
                />
              </View>

              <View style={themedStyles.rowDivider} />

              <View style={themedStyles.toggleRow}>
                <View style={themedStyles.toggleText}>
                  <Text style={themedStyles.optionLabel}>
                    Allow simultaneous panel expansion
                  </Text>
                  <Text style={themedStyles.optionDescription}>
                    Allow multiple Cultivate panels to stay open at once
                  </Text>
                </View>
                <Switch
                  value={allowSimultaneousPanelExpansion}
                  onValueChange={(val) =>
                    setAllowSimultaneousPanelExpansion(val)
                  }
                  trackColor={{ false: colours.border, true: colours.primary }}
                  thumbColor={colours.panelBackground}
                />
              </View>
            </View>

            <Text style={themedStyles.footerHint}>
              Filter visibility settings are shared with other filter-enabled
              screens.
            </Text>
          </View>
        </SafeAreaView>
      </Modal>
    </>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    // Add floating button style
    floatingButton: {
      position: "absolute",
      top: 20,
      right: 20,
      width: 50,
      height: 50,
      borderRadius: 25,
      backgroundColor: colours.panelBackground,
      alignItems: "center",
      justifyContent: "center",
      ...(Platform.OS !== "web"
        ? {
            elevation: 5,
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.25,
            shadowRadius: 3.84,
          }
        : null),
      zIndex: 1000,
      // Add these properties for the border
      borderWidth: 1.5,
      borderColor: colours.border || "#d1d1d1",
    },
    centeredView: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.5)",
      justifyContent: "center",
    },
    modalView: {
      marginHorizontal: 20,
      backgroundColor: colours.panelBackground, // theme-aware modal background
      borderRadius: 14,
      padding: 16,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: {
              width: 0,
              height: 2,
            },
            shadowOpacity: 0.25,
            shadowRadius: 4,
            elevation: 5,
          }
        : null),
      borderWidth: 1,
      borderColor: colours.border,
    },
    modalHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 8,
      paddingBottom: 10,
      borderBottomWidth: 1,
      borderBottomColor: colours.border, // theme-aware separator
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: "700",
      color: colours.text,
    },
    modalSubtitle: {
      marginBottom: 12,
      fontSize: 13,
      color: colours.textSecondary,
      lineHeight: 18,
    },
    card: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 14,
      backgroundColor: colours.panelBackground,
      overflow: "hidden",
    },
    toggleRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 13,
      paddingHorizontal: 14,
      backgroundColor: colours.panelBackground,
    },
    toggleText: {
      flex: 1,
      marginRight: 12,
    },
    optionLabel: {
      fontSize: 15,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 2,
    },
    optionDescription: {
      fontSize: 13,
      color: colours.textSecondary,
      lineHeight: 18,
    },
    rowDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colours.border,
      marginHorizontal: 14,
    },
    footerHint: {
      marginTop: 10,
      fontSize: 12,
      color: colours.idleText,
    },
  });

export default CultivateSettings;
