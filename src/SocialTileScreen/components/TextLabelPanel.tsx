import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { TextLabel } from "../hooks/useDrawingState";
import { ColorPickerModal } from "../ui";
import Button, { IconButton } from "../../components/Button";
import Badge from "../../components/Badge";
import Chip from "../../components/Chip";
import OptionChips from "./freeDraw/OptionChips";
import {
  SPACING,
  TYPOGRAPHY,
  BORDER_RADIUS,
  SHADOWS,
  LAYOUT,
} from "../DesignSystem";

// ─── Types ───────────────────────────────────────────────────────────────────

export type FontWeight = "normal" | "bold" | "italic";

export interface StagedConfig {
  text: string;
  fontSize: number;
  fontWeight: FontWeight;
  color: string;
  backgroundEnabled: boolean;
  backgroundColor: string;
  backgroundOpacity: number;
  padding: number;
  borderRadius: number;
}

export interface TextLabelPanelProps {
  // Controlled staged config
  config: StagedConfig;
  onConfigChange: (config: StagedConfig) => void;
  // Placed labels management
  textLabels: TextLabel[];
  onRemoveTextLabel: (id: string) => void;
  onClearTextLabels: () => void;
  onSelectTextLabel: (id: string | undefined) => void;
  selectedTextLabelId: string | undefined;
  /** When true, the panel scrolls horizontally (portrait mobile layout) */
  isPortrait?: boolean;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const FONT_SIZE_OPTIONS = [14, 18, 24, 32, 48];
const PADDING_OPTIONS = [0, 4, 8, 16];
const BORDER_RADIUS_OPTIONS = [0, 4, 12, 24];

export const DEFAULT_STAGED_CONFIG: StagedConfig = {
  text: "",
  fontSize: 24,
  fontWeight: "normal",
  color: "#FFFFFF",
  backgroundEnabled: true,
  backgroundColor: "#000000",
  backgroundOpacity: 0.6,
  padding: 8,
  borderRadius: 4,
};

// ─── Component ───────────────────────────────────────────────────────────────

const TextLabelPanel: React.FC<TextLabelPanelProps> = ({
  config,
  onConfigChange,
  textLabels,
  onRemoveTextLabel,
  onClearTextLabels,
  onSelectTextLabel,
  selectedTextLabelId,
  isPortrait = false,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const [textColorPickerVisible, setTextColorPickerVisible] = useState(false);
  const [bgColorPickerVisible, setBgColorPickerVisible] = useState(false);

  const updateConfig = useCallback(
    (changes: Partial<StagedConfig>) =>
      onConfigChange({ ...config, ...changes }),
    [config, onConfigChange],
  );

  const opacityPercent = Math.round(config.backgroundOpacity * 100);

  const fontWeightLabel = (w: FontWeight) => {
    if (w === "bold") return "Bold";
    if (w === "italic") return "Italic";
    return "Normal";
  };

  return (
    <View
      style={isPortrait ? themedStyles.portraitRoot : themedStyles.container}
    >
      {!isPortrait ? (
        // ── Landscape: existing vertical sidebar layout ──────────────────
        <ScrollView
          style={themedStyles.scrollView}
          contentContainerStyle={themedStyles.scrollContent}
          showsVerticalScrollIndicator
          keyboardShouldPersistTaps="handled"
        >
          {/* Canvas instruction */}
          <View style={themedStyles.instructionBox}>
            <Ionicons
              name="hand-left-outline"
              size={18}
              color={colours.primary}
            />
            <Text style={themedStyles.instructionText}>
              {config.text.trim()
                ? "Press on the canvas to place your label"
                : "Enter text below, then press on the canvas to place"}
            </Text>
          </View>

          {/* Text Input */}
          <View style={themedStyles.section}>
            <Text style={themedStyles.sectionTitle}>LABEL TEXT</Text>
            <TextInput
              style={themedStyles.textInput}
              value={config.text}
              onChangeText={(t) => updateConfig({ text: t })}
              placeholder="Enter text…"
              placeholderTextColor={colours.idleText}
              multiline
              maxLength={200}
            />
          </View>

          {/* Font Size */}
          <View style={themedStyles.section}>
            <Text style={themedStyles.sectionTitle}>FONT SIZE</Text>
            <OptionChips
              options={FONT_SIZE_OPTIONS.map((size) => ({
                label: String(size),
                value: size,
              }))}
              value={config.fontSize}
              onChange={(fontSize) => updateConfig({ fontSize })}
            />
          </View>

          {/* Font Style */}
          <View style={themedStyles.section}>
            <Text style={themedStyles.sectionTitle}>FONT STYLE</Text>
            <OptionChips
              options={(["normal", "bold", "italic"] as FontWeight[]).map(
                (w) => ({
                  label: fontWeightLabel(w),
                  value: w,
                  textStyle: {
                    fontWeight: w === "bold" ? "700" : "500",
                    fontStyle: w === "italic" ? "italic" : "normal",
                  },
                }),
              )}
              value={config.fontWeight}
              onChange={(fontWeight) => updateConfig({ fontWeight })}
            />
          </View>

          {/* Text Color */}
          <View style={themedStyles.section}>
            <Text style={themedStyles.sectionTitle}>TEXT COLOR</Text>
            <TouchableOpacity
              style={[
                themedStyles.colorSwatch,
                { backgroundColor: config.color },
              ]}
              onPress={() => setTextColorPickerVisible(true)}
            >
              <Text style={themedStyles.colorSwatchLabel}>
                {config.color.toUpperCase()}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Background */}
          <View style={themedStyles.section}>
            <View style={themedStyles.sectionHeaderRow}>
              <Text style={themedStyles.sectionTitle}>BACKGROUND</Text>
              <Chip
                label={config.backgroundEnabled ? "On" : "Off"}
                selected={config.backgroundEnabled}
                tone="primary"
                size="sm"
                onPress={() =>
                  updateConfig({
                    backgroundEnabled: !config.backgroundEnabled,
                  })
                }
                accessibilityRole="checkbox"
              />
            </View>
            {config.backgroundEnabled && (
              <>
                <TouchableOpacity
                  style={[
                    themedStyles.colorSwatch,
                    {
                      backgroundColor: config.backgroundColor,
                      marginBottom: SPACING.sm,
                    },
                  ]}
                  onPress={() => setBgColorPickerVisible(true)}
                >
                  <Text style={themedStyles.colorSwatchLabel}>
                    {config.backgroundColor.toUpperCase()}
                  </Text>
                </TouchableOpacity>
                <Text style={themedStyles.subLabel}>
                  Opacity: {opacityPercent}%
                </Text>
                <OptionChips
                  options={[25, 50, 75, 100].map((pct) => ({
                    label: `${pct}%`,
                    value: pct / 100,
                  }))}
                  value={config.backgroundOpacity}
                  onChange={(backgroundOpacity) =>
                    updateConfig({ backgroundOpacity })
                  }
                />
                <Text
                  style={[themedStyles.subLabel, { marginTop: SPACING.sm }]}
                >
                  Padding
                </Text>
                <OptionChips
                  options={PADDING_OPTIONS.map((p) => ({
                    label: String(p),
                    value: p,
                  }))}
                  value={config.padding}
                  onChange={(padding) => updateConfig({ padding })}
                />
                <Text
                  style={[themedStyles.subLabel, { marginTop: SPACING.sm }]}
                >
                  Corner radius
                </Text>
                <OptionChips
                  options={BORDER_RADIUS_OPTIONS.map((r) => ({
                    label: String(r),
                    value: r,
                  }))}
                  value={config.borderRadius}
                  onChange={(borderRadius) => updateConfig({ borderRadius })}
                />
              </>
            )}
          </View>

          {/* Placed Labels */}
          {textLabels.length > 0 && (
            <View style={themedStyles.section}>
              <View style={themedStyles.sectionHeaderRow}>
                <View style={themedStyles.titleWithCount}>
                  <Text style={themedStyles.sectionTitle}>PLACED LABELS</Text>
                  <Badge
                    label={textLabels.length}
                    tone="neutral"
                    variant="subtle"
                    size="sm"
                  />
                </View>
                <Button
                  label="Clear all"
                  variant="ghost"
                  size="sm"
                  style={themedStyles.clearAllButton}
                  onPress={onClearTextLabels}
                />
              </View>
              {textLabels.map((label) => (
                <TouchableOpacity
                  key={label.id}
                  style={[
                    themedStyles.placedLabelRow,
                    label.id === selectedTextLabelId &&
                      themedStyles.placedLabelRowSelected,
                  ]}
                  onPress={() =>
                    onSelectTextLabel(
                      label.id === selectedTextLabelId ? undefined : label.id,
                    )
                  }
                >
                  <View
                    style={[
                      themedStyles.placedLabelPreview,
                      label.backgroundColor
                        ? { backgroundColor: label.backgroundColor }
                        : undefined,
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        color: label.color,
                        fontWeight:
                          label.fontWeight === "bold" ? "bold" : "normal",
                        fontStyle:
                          label.fontWeight === "italic" ? "italic" : "normal",
                      }}
                      numberOfLines={1}
                    >
                      {label.text}
                    </Text>
                  </View>
                  <IconButton
                    icon="close"
                    accessibilityLabel={`Remove label ${label.text}`}
                    variant="ghost"
                    size="sm"
                    style={themedStyles.removeButton}
                    onPress={() => {
                      onRemoveTextLabel(label.id);
                      if (label.id === selectedTextLabelId)
                        onSelectTextLabel(undefined);
                    }}
                  />
                </TouchableOpacity>
              ))}
            </View>
          )}
        </ScrollView>
      ) : (
        // ── Portrait: horizontal-scrolling strip (rotated landscape) ────
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={themedStyles.portraitScrollView}
          contentContainerStyle={themedStyles.portraitScrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* ── Text input ─────────────────────────────────────── */}
          <View style={themedStyles.portraitSection}>
            <Text style={themedStyles.portraitSectionTitle}>Text</Text>
            <TextInput
              style={themedStyles.portraitTextInput}
              value={config.text}
              onChangeText={(t) => updateConfig({ text: t })}
              placeholder="Enter text…"
              placeholderTextColor={colours.idleText}
              multiline
              maxLength={200}
            />
            {config.text.trim() ? (
              <Text style={themedStyles.portraitHint} numberOfLines={1}>
                Tap canvas to place
              </Text>
            ) : null}
          </View>

          <View style={themedStyles.portraitDivider} />

          {/* ── Font size ──────────────────────────────────────── */}
          <View style={themedStyles.portraitSection}>
            <Text style={themedStyles.portraitSectionTitle}>Size</Text>
            <OptionChips
              options={FONT_SIZE_OPTIONS.map((size) => ({
                label: String(size),
                value: size,
              }))}
              value={config.fontSize}
              onChange={(fontSize) => updateConfig({ fontSize })}
              direction="column"
            />
          </View>

          <View style={themedStyles.portraitDivider} />

          {/* ── Font style ─────────────────────────────────────── */}
          <View style={themedStyles.portraitSection}>
            <Text style={themedStyles.portraitSectionTitle}>Style</Text>
            <OptionChips
              options={(["normal", "bold", "italic"] as FontWeight[]).map(
                (w) => ({
                  label: fontWeightLabel(w),
                  value: w,
                  textStyle: {
                    fontWeight: w === "bold" ? "700" : "500",
                    fontStyle: w === "italic" ? "italic" : "normal",
                  },
                }),
              )}
              value={config.fontWeight}
              onChange={(fontWeight) => updateConfig({ fontWeight })}
              direction="column"
            />
          </View>

          <View style={themedStyles.portraitDivider} />

          {/* ── Text color ─────────────────────────────────────── */}
          <View style={themedStyles.portraitSection}>
            <Text style={themedStyles.portraitSectionTitle}>Text color</Text>
            <TouchableOpacity
              style={[
                themedStyles.portraitColorSwatch,
                { backgroundColor: config.color },
              ]}
              onPress={() => setTextColorPickerVisible(true)}
            >
              <Text style={themedStyles.colorSwatchLabel}>
                {config.color.toUpperCase()}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={themedStyles.portraitDivider} />

          {/* ── Background ─────────────────────────────────────── */}
          <View style={themedStyles.portraitSection}>
            <View style={themedStyles.portraitSectionHeaderRow}>
              <Text style={themedStyles.portraitSectionTitle}>Background</Text>
              <Chip
                label={config.backgroundEnabled ? "On" : "Off"}
                selected={config.backgroundEnabled}
                tone="primary"
                size="sm"
                onPress={() =>
                  updateConfig({
                    backgroundEnabled: !config.backgroundEnabled,
                  })
                }
                accessibilityRole="checkbox"
              />
            </View>
            {config.backgroundEnabled && (
              <View style={themedStyles.portraitBgRow}>
                {/* Bg color */}
                <TouchableOpacity
                  style={[
                    themedStyles.portraitColorSwatch,
                    { backgroundColor: config.backgroundColor },
                  ]}
                  onPress={() => setBgColorPickerVisible(true)}
                >
                  <Text style={themedStyles.colorSwatchLabel}>
                    {config.backgroundColor.toUpperCase()}
                  </Text>
                </TouchableOpacity>

                {/* Opacity */}
                <View style={themedStyles.portraitSubSection}>
                  <Text style={themedStyles.portraitSubLabel}>
                    Opacity {opacityPercent}%
                  </Text>
                  <OptionChips
                    options={[25, 50, 75, 100].map((pct) => ({
                      label: `${pct}%`,
                      value: pct / 100,
                    }))}
                    value={config.backgroundOpacity}
                    onChange={(backgroundOpacity) =>
                      updateConfig({ backgroundOpacity })
                    }
                    direction="column"
                  />
                </View>

                {/* Padding */}
                <View style={themedStyles.portraitSubSection}>
                  <Text style={themedStyles.portraitSubLabel}>Padding</Text>
                  <OptionChips
                    options={PADDING_OPTIONS.map((p) => ({
                      label: String(p),
                      value: p,
                    }))}
                    value={config.padding}
                    onChange={(padding) => updateConfig({ padding })}
                    direction="column"
                  />
                </View>

                {/* Border radius */}
                <View style={themedStyles.portraitSubSection}>
                  <Text style={themedStyles.portraitSubLabel}>Radius</Text>
                  <OptionChips
                    options={BORDER_RADIUS_OPTIONS.map((r) => ({
                      label: String(r),
                      value: r,
                    }))}
                    value={config.borderRadius}
                    onChange={(borderRadius) =>
                      updateConfig({ borderRadius })
                    }
                    direction="column"
                  />
                </View>
              </View>
            )}
          </View>

          {/* ── Placed labels ──────────────────────────────────── */}
          {textLabels.length > 0 && (
            <>
              <View style={themedStyles.portraitDivider} />
              <View style={themedStyles.portraitSection}>
                <View style={themedStyles.portraitSectionHeaderRow}>
                  <View style={themedStyles.titleWithCount}>
                    <Text style={themedStyles.portraitSectionTitle}>
                      Labels
                    </Text>
                    <Badge
                      label={textLabels.length}
                      tone="neutral"
                      variant="subtle"
                      size="sm"
                    />
                  </View>
                  <Button
                    label="Clear"
                    variant="ghost"
                    size="sm"
                    style={themedStyles.clearAllButton}
                    onPress={onClearTextLabels}
                  />
                </View>
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  style={themedStyles.portraitLabelList}
                >
                  {textLabels.map((label) => (
                    <TouchableOpacity
                      key={label.id}
                      style={[
                        themedStyles.placedLabelRow,
                        label.id === selectedTextLabelId &&
                          themedStyles.placedLabelRowSelected,
                      ]}
                      onPress={() =>
                        onSelectTextLabel(
                          label.id === selectedTextLabelId
                            ? undefined
                            : label.id,
                        )
                      }
                    >
                      <View
                        style={[
                          themedStyles.placedLabelPreview,
                          label.backgroundColor
                            ? { backgroundColor: label.backgroundColor }
                            : undefined,
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            color: label.color,
                            fontWeight:
                              label.fontWeight === "bold" ? "bold" : "normal",
                            fontStyle:
                              label.fontWeight === "italic"
                                ? "italic"
                                : "normal",
                          }}
                          numberOfLines={1}
                        >
                          {label.text}
                        </Text>
                      </View>
                      <IconButton
                        icon="close"
                        accessibilityLabel={`Remove label ${label.text}`}
                        variant="ghost"
                        size="sm"
                        style={themedStyles.removeButton}
                        onPress={() => {
                          onRemoveTextLabel(label.id);
                          if (label.id === selectedTextLabelId)
                            onSelectTextLabel(undefined);
                        }}
                      />
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            </>
          )}
        </ScrollView>
      )}

      {/* ── Color pickers ─────────────────────────────────────── */}
      <ColorPickerModal
        visible={textColorPickerVisible}
        currentColor={config.color}
        onColorSelect={(c) => updateConfig({ color: c })}
        onClose={() => setTextColorPickerVisible(false)}
        title="Text Color"
      />
      <ColorPickerModal
        visible={bgColorPickerVisible}
        currentColor={config.backgroundColor}
        onColorSelect={(c) => updateConfig({ backgroundColor: c })}
        onClose={() => setBgColorPickerVisible(false)}
        title="Background Color"
      />
    </View>
  );
};

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    // ── Portrait root ──────────────────────────────────────────────────────
    portraitRoot: {
      flex: 1,
      width: "100%" as any,
      backgroundColor: colours.panelBackground,
    },
    portraitScrollView: {
      flex: 1,
    },
    portraitScrollContent: {
      flexDirection: "row" as const,
      alignItems: "stretch" as const,
      flexGrow: 1,
      paddingHorizontal: 10,
      paddingVertical: 10,
    },
    portraitSection: {
      flex: 1,
      paddingHorizontal: 10,
      justifyContent: "flex-start" as const,
      minWidth: 100,
    },
    portraitSectionTitle: {
      fontSize: 10,
      fontWeight: "600" as const,
      color: colours.text,
      opacity: 0.55,
      marginBottom: 6,
      textTransform: "uppercase" as const,
      letterSpacing: 0.4,
    },
    portraitSectionHeaderRow: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      justifyContent: "space-between" as const,
      marginBottom: 6,
      gap: 6,
    },
    titleWithCount: {
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.xs,
    },
    portraitDivider: {
      width: 1,
      alignSelf: "stretch" as const,
      backgroundColor: colours.border,
      marginHorizontal: 4,
      marginVertical: 4,
    },
    portraitTextInput: {
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: BORDER_RADIUS.medium,
      paddingHorizontal: SPACING.sm,
      paddingVertical: SPACING.sm,
      fontSize: 13,
      color: colours.text,
      width: 180,
      minHeight: 72,
      maxHeight: 120,
      textAlignVertical: "top" as const,
    },
    portraitHint: {
      fontSize: 10,
      color: colours.primary,
      marginTop: 4,
      opacity: 0.8,
    },
    portraitColorSwatch: {
      height: 44,
      width: 80,
      borderRadius: BORDER_RADIUS.medium,
      borderWidth: 1,
      borderColor: colours.border,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    // Background sub-columns: color swatch + opacity + padding + radius side-by-side
    portraitBgRow: {
      flexDirection: "row" as const,
      gap: 10,
      alignItems: "flex-start" as const,
    },
    portraitSubSection: {
      alignItems: "flex-start" as const,
    },
    portraitSubLabel: {
      fontSize: 9,
      color: colours.text,
      opacity: 0.55,
      marginBottom: 4,
      textTransform: "uppercase" as const,
      letterSpacing: 0.3,
    },
    portraitLabelList: {
      maxHeight: 140,
      minWidth: 160,
    },

    // ── Landscape sidebar ─────────────────────────────────────────────────
    container: {
      width: LAYOUT.sidebarWidth.desktop,
      backgroundColor: colours.panelBackground,
      borderLeftWidth: 1,
      borderLeftColor: colours.border,
      ...SHADOWS.medium,
      flex: 1,
    },
    scrollView: {
      flex: 1,
    },
    scrollContent: {
      paddingBottom: SPACING.xl,
    },
    scrollContentRow: {
      flexDirection: "row" as const,
      alignItems: "flex-start" as const,
      paddingBottom: 0,
    },
    section: {
      paddingHorizontal: SPACING.lg,
      paddingVertical: SPACING.md,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    sectionCard: {
      width: 220,
      borderBottomWidth: 0,
      borderRightWidth: 1,
      borderRightColor: colours.border,
      alignSelf: "stretch" as const,
    },
    sectionTitle: {
      fontSize: TYPOGRAPHY.caption.fontSize,
      fontWeight: TYPOGRAPHY.sectionTitle.fontWeight,
      color: colours.text,
      opacity: 0.6,
      marginBottom: SPACING.sm,
      letterSpacing: 0.5,
    },
    sectionHeaderRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: SPACING.sm,
    },
    subLabel: {
      fontSize: 12,
      color: colours.text,
      opacity: 0.7,
      marginBottom: SPACING.xs,
    },
    textInput: {
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: BORDER_RADIUS.medium,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      fontSize: 14,
      color: colours.text,
      minHeight: 64,
      textAlignVertical: "top",
    },
    colorSwatch: {
      height: 40,
      borderRadius: BORDER_RADIUS.medium,
      borderWidth: 1,
      borderColor: colours.border,
      alignItems: "center",
      justifyContent: "center",
    },
    colorSwatchLabel: {
      fontSize: 12,
      fontWeight: "700",
      color: "#fff",
      textShadowColor: "rgba(0,0,0,0.6)",
      textShadowOffset: { width: 1, height: 1 },
      textShadowRadius: 2,
    },
    instructionBox: {
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.sm,
      paddingHorizontal: SPACING.lg,
      paddingVertical: SPACING.md,
      backgroundColor: colours.background,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    instructionText: {
      flex: 1,
      fontSize: 12,
      color: colours.text,
      opacity: 0.75,
      lineHeight: 16,
    },
    placedLabelRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: SPACING.sm,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      gap: SPACING.sm,
    },
    placedLabelRowSelected: {
      backgroundColor: colours.background,
      borderRadius: BORDER_RADIUS.small,
    },
    placedLabelPreview: {
      flex: 1,
      paddingHorizontal: SPACING.sm,
      paddingVertical: 4,
      borderRadius: BORDER_RADIUS.small,
      backgroundColor: colours.background,
    },
    removeButton: {
      padding: SPACING.xs,
    },
    clearAllButton: { marginLeft: "auto" },
  });

export default TextLabelPanel;
