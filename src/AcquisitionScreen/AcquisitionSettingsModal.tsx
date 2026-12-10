import React from "react";
import {
  Modal,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";

interface AcquisitionSettingsModalProps {
  visible: boolean;
  showAdvancedFilterOptions: boolean;
  onShowAdvancedFilterOptionsChange: (value: boolean) => void;
  onClose: () => void;
}

const AcquisitionSettingsModal: React.FC<AcquisitionSettingsModalProps> = ({
  visible,
  showAdvancedFilterOptions,
  onShowAdvancedFilterOptionsChange,
  onClose,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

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
            <Text style={themedStyles.modalTitle}>Acquisition settings</Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Close Acquisition settings"
              onPress={onClose}
            >
              <Ionicons name="close" size={22} color={colours.text} />
            </TouchableOpacity>
          </View>

          <View style={themedStyles.toggleRow}>
            <Text style={themedStyles.toggleLabel}>
              Show advanced filter options
            </Text>
            <Switch
              accessibilityLabel="Show advanced filter options"
              value={showAdvancedFilterOptions}
              onValueChange={onShowAdvancedFilterOptionsChange}
              trackColor={{
                false: colours.border,
                true: colours.primary,
              }}
              thumbColor={colours.panelBackground}
            />
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    modalBackdrop: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: 16,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
    },
    modalCard: {
      width: "100%",
      maxWidth: 480,
      padding: 20,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    modalHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 16,
    },
    modalTitle: {
      color: colours.text,
      fontSize: 18,
      fontWeight: "700",
    },
    toggleRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 16,
    },
    toggleLabel: {
      flex: 1,
      color: colours.text,
      fontSize: 15,
    },
  });

export default AcquisitionSettingsModal;
