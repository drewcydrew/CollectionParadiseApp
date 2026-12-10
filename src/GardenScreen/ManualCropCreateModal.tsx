import React from "react";
import { Modal, StyleSheet, Text, View } from "react-native";
import Button from "../components/Button";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";

interface ManualCropCreateModalProps {
  visible: boolean;
  isCreatingEmpty: boolean;
  onClose: () => void;
  onCreateEmpty: () => void;
  onCreateFromDisplay: () => void;
  onCreateFromAcquisitionsList: () => void;
  onCultivate: () => void;
}

const ManualCropCreateModal: React.FC<ManualCropCreateModalProps> = ({
  visible,
  isCreatingEmpty,
  onClose,
  onCreateEmpty,
  onCreateFromDisplay,
  onCreateFromAcquisitionsList,
  onCultivate,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={themedStyles.overlay}>
        <View style={themedStyles.card}>
          <Text style={themedStyles.title}>Create Manual Crop</Text>
          <Text style={themedStyles.subtitle}>
            Choose how you want to start your crop.
          </Text>

          <Button
            label="Cultivate"
            icon="leaf-outline"
            variant="neutral"
            size="md"
            fullWidth
            style={themedStyles.optionButton}
            onPress={onCultivate}
            disabled={isCreatingEmpty}
          />

          <Button
            label="Create From Display"
            icon="bookmark-outline"
            variant="neutral"
            size="md"
            fullWidth
            style={themedStyles.optionButton}
            onPress={onCreateFromDisplay}
            disabled={isCreatingEmpty}
          />

          <Button
            label="Create From Acquisitions List"
            icon="cart-outline"
            variant="neutral"
            size="md"
            fullWidth
            style={themedStyles.optionButton}
            onPress={onCreateFromAcquisitionsList}
            disabled={isCreatingEmpty}
          />

          <Button
            label="Create Empty"
            icon="add-circle-outline"
            variant="neutral"
            size="md"
            fullWidth
            style={themedStyles.optionButton}
            loading={isCreatingEmpty}
            onPress={onCreateEmpty}
            disabled={isCreatingEmpty}
          />

          <Button
            label="Cancel"
            variant="ghost"
            size="md"
            fullWidth
            style={themedStyles.cancelButton}
            onPress={onClose}
            disabled={isCreatingEmpty}
          />
        </View>
      </View>
    </Modal>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.4)",
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: 20,
    },
    card: {
      width: "100%",
      maxWidth: 420,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
      padding: 16,
      gap: 10,
    },
    title: {
      fontSize: 18,
      fontWeight: "700",
      color: colours.text,
    },
    subtitle: {
      fontSize: 13,
      color: colours.textSecondary,
      marginBottom: 4,
    },
    optionButton: {
      justifyContent: "flex-start",
      gap: 10,
      paddingHorizontal: 12,
    },
    cancelButton: {
      marginTop: 4,
    },
  });

export default ManualCropCreateModal;
