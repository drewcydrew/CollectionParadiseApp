import React, { useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Image,
  Modal,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
  ImageStyle,
} from "react-native";
import Button from "../components/Button";
import Badge from "../components/Badge";
import ButtonGroup from "../components/ButtonGroup";

import Panel from "../components/Panel";
import ShelfSelectionOverlay from "./ShelfSelectionOverlay";
import type {
  SelectedImage,
  ShelfPanelColours,
  ShelfRect,
} from "./ShelfPanelTypes";

type ShelfImageInputStyles = {
  controlButton: StyleProp<ViewStyle>;
  errorText: StyleProp<TextStyle>;
  imageControls: StyleProp<ViewStyle>;
  loadingRow: StyleProp<ViewStyle>;
  loadingText: StyleProp<TextStyle>;
  placeholderText: StyleProp<TextStyle>;
  previewAnalysisLabelWrap: StyleProp<ViewStyle>;
  previewAnalysisOverlay: StyleProp<ViewStyle>;
  previewContainer: StyleProp<ViewStyle>;
  previewContainerDesktop: StyleProp<ViewStyle>;
  previewImage: StyleProp<ImageStyle>;
  previewSelectionAnalysisOverlay: StyleProp<ViewStyle>;
  selectionLayer: StyleProp<ViewStyle>;
};

interface ShelfImageInputPanelProps {
  selectedImage: SelectedImage | null;
  imageFrame: ShelfRect | null;
  cropRect: ShelfRect | null;
  selectionEnabled: boolean;
  isDesktopLayout: boolean;
  isPicking: boolean;
  isCroppingSelection: boolean;
  isAnalyzing: boolean;
  previewImageHeight: number;
  analysisPulseOpacity: Animated.Value;
  errorMessage: string | null;
  ocrError: string | null;
  colours: ShelfPanelColours;
  styles: ShelfImageInputStyles;
  onAnalyze: () => void;
  onCropToSelection: () => void;
  onRestoreOriginal: () => void;
  onStartCrop: () => void;
  onCancelCrop: () => void;
  onChooseFromDevice: () => void;
  onTakePhoto: () => void;
  canRestoreOriginal: boolean;
  onPreviewLayout: (size: {
    x: number;
    y: number;
    width: number;
    height: number;
  }) => void;
  onCropRectChange: (next: ShelfRect) => void;
  minCropSize: number;
}

const ShelfImageInputPanel: React.FC<ShelfImageInputPanelProps> = ({
  selectedImage,
  imageFrame,
  cropRect,
  selectionEnabled,
  isDesktopLayout,
  isPicking,
  isCroppingSelection,
  isAnalyzing,
  previewImageHeight,
  analysisPulseOpacity,
  errorMessage,
  ocrError,
  colours,
  styles,
  onAnalyze,
  onCropToSelection,
  onRestoreOriginal,
  onStartCrop,
  onCancelCrop,
  onChooseFromDevice,
  onTakePhoto,
  canRestoreOriginal,
  onPreviewLayout,
  onCropRectChange,
  minCropSize,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const [isSourceChooserVisible, setIsSourceChooserVisible] = useState(false);
  const isBusy = isPicking || isAnalyzing || isCroppingSelection;

  return (
    <Panel
      style={{ marginBottom: 12 }}
      title="Shelf Image"
      collapsible
      expanded={isExpanded}
      onExpandedChange={setIsExpanded}
      collapseAccessibilityLabel={
        isExpanded ? "Collapse shelf image panel" : "Expand shelf image panel"
      }
    >
      <>
        <View
          style={[
            styles.previewContainer,
            isDesktopLayout && styles.previewContainerDesktop,
            {
              backgroundColor: colours.panelBackground,
            },
          ]}
        >
          {selectedImage ? (
            <>
              <Image
                source={{ uri: selectedImage.uri }}
                style={[styles.previewImage, { height: previewImageHeight }]}
                resizeMode="contain"
                onLayout={(event) => {
                  const { x, y, width, height } = event.nativeEvent.layout;
                  onPreviewLayout({ x, y, width, height });
                }}
              />

              {selectionEnabled && imageFrame && cropRect && (
                <View
                  pointerEvents="box-none"
                  style={[
                    styles.selectionLayer,
                    {
                      left: imageFrame.x,
                      top: imageFrame.y,
                      width: imageFrame.width,
                      height: imageFrame.height,
                    },
                  ]}
                >
                  <ShelfSelectionOverlay
                    cropRect={cropRect}
                    frameWidth={imageFrame.width}
                    frameHeight={imageFrame.height}
                    minCropSize={minCropSize}
                    colours={{
                      primary: colours.primary,
                      background: colours.background,
                    }}
                    enabled={
                      selectionEnabled &&
                      !isPicking &&
                      !isAnalyzing &&
                      !isCroppingSelection
                    }
                    onCropRectChange={onCropRectChange}
                  />
                </View>
              )}

              {isAnalyzing && (
                <Animated.View
                  style={[
                    selectionEnabled && imageFrame && cropRect
                      ? styles.previewSelectionAnalysisOverlay
                      : styles.previewAnalysisOverlay,
                    {
                      backgroundColor: colours.primary,
                      opacity: analysisPulseOpacity,
                      ...(selectionEnabled && imageFrame && cropRect
                        ? {
                            left: imageFrame.x + cropRect.x,
                            top: imageFrame.y + cropRect.y,
                            width: cropRect.width,
                            height: cropRect.height,
                          }
                        : null),
                      pointerEvents: "none",
                    },
                  ]}
                />
              )}

              {isAnalyzing && (
                <View
                  style={[
                    styles.previewAnalysisLabelWrap,
                    { pointerEvents: "none" },
                  ]}
                >
                  <Badge
                    label="Analyzing image..."
                    variant="solid"
                    tone="primary"
                    size="md"
                  />
                </View>
              )}
            </>
          ) : (
            <>
              <Text
                style={[styles.placeholderText, { color: colours.idleText }]}
              >
                No image selected yet
              </Text>
            </>
          )}
        </View>

        {errorMessage && (
          <Text style={[styles.errorText, { color: colours.warning }]}>
            {errorMessage}
          </Text>
        )}
        {ocrError && (
          <Text style={[styles.errorText, { color: colours.warning }]}>
            {ocrError}
          </Text>
        )}
        {selectionEnabled ? (
          <View style={styles.imageControls}>
            <Button
              label={isCroppingSelection ? "Cropping..." : "Crop"}
              variant="primary"
              size="md"
              icon="crop-outline"
              loading={isCroppingSelection}
              style={styles.controlButton}
              onPress={onCropToSelection}
              disabled={!cropRect || isBusy}
              accessibilityLabel="Crop to area"
            />
            <Button
              label="Cancel"
              variant="neutral"
              size="md"
              style={styles.controlButton}
              onPress={onCancelCrop}
              disabled={isBusy}
            />
          </View>
        ) : (
          <View style={styles.imageControls}>
            <Button
              label={selectedImage ? "Change Image" : "Add Image"}
              variant="neutral"
              size="md"
              icon="image-outline"
              style={styles.controlButton}
              onPress={() => setIsSourceChooserVisible(true)}
              disabled={isBusy}
              accessibilityLabel={selectedImage ? "Change image" : "Add image"}
            />
            {selectedImage && (
              <ButtonGroup style={{ flex: canRestoreOriginal ? 2.2 : 1.2 }}>
                <Button
                  label="Crop to Area"
                  variant="neutral"
                  size="md"
                  icon="crop-outline"
                  style={{ flex: 1, minWidth: 0 }}
                  onPress={onStartCrop}
                  disabled={isBusy || !imageFrame}
                  accessibilityLabel="Crop to area"
                />
                {canRestoreOriginal && (
                  <Button
                    label="Restore Original"
                    variant="neutral"
                    size="md"
                    icon="return-up-back-outline"
                    style={{ flex: 1.4, minWidth: 0 }}
                    onPress={onRestoreOriginal}
                    disabled={isBusy}
                    accessibilityLabel="Restore original"
                  />
                )}
              </ButtonGroup>
            )}
            {selectedImage && (
              <Button
                label={isAnalyzing ? "Analyzing..." : "Analyze Shelf"}
                variant="primary"
                size="md"
                icon="stats-chart-outline"
                loading={isAnalyzing}
                style={styles.controlButton}
                onPress={onAnalyze}
                disabled={isBusy}
              />
            )}
          </View>
        )}
        {isPicking && (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color={colours.text} />
            <Text
              style={[styles.loadingText, { color: colours.textSecondary }]}
            >
              Loading image...
            </Text>
          </View>
        )}
        <Modal
          transparent
          visible={isSourceChooserVisible}
          animationType="fade"
          onRequestClose={() => setIsSourceChooserVisible(false)}
        >
          <Pressable
            style={sourceChooserStyles.backdrop}
            onPress={() => setIsSourceChooserVisible(false)}
          >
            <Pressable
              style={[
                sourceChooserStyles.dialog,
                { backgroundColor: colours.panelBackground },
              ]}
              onPress={(event) => event.stopPropagation()}
              accessibilityRole="none"
            >
              <Text
                style={[sourceChooserStyles.title, { color: colours.text }]}
              >
                Add an image
              </Text>
              <Text
                style={[
                  sourceChooserStyles.description,
                  { color: colours.textSecondary },
                ]}
              >
                Choose where to get the shelf image.
              </Text>
              <Button
                label="Choose from Device"
                icon="images-outline"
                variant="primary"
                size="lg"
                fullWidth
                onPress={() => {
                  setIsSourceChooserVisible(false);
                  onChooseFromDevice();
                }}
              />
              <Button
                label="Take Photo"
                icon="camera-outline"
                variant="neutral"
                size="lg"
                fullWidth
                onPress={() => {
                  setIsSourceChooserVisible(false);
                  onTakePhoto();
                }}
              />
              <Button
                label="Cancel"
                variant="ghost"
                size="md"
                style={{ minHeight: 40, marginTop: 2 }}
                textStyle={{ color: colours.textSecondary }}
                onPress={() => setIsSourceChooserVisible(false)}
              />
            </Pressable>
          </Pressable>
        </Modal>
      </>
    </Panel>
  );
};

const sourceChooserStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    padding: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0, 0, 0, 0.45)",
  },
  dialog: {
    width: "100%",
    maxWidth: 380,
    padding: 24,
    borderRadius: 16,
    gap: 12,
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
  title: {
    fontSize: 20,
    fontWeight: "700",
  },
  description: {
    fontSize: 14,
    marginBottom: 4,
  },
});

export default ShelfImageInputPanel;
