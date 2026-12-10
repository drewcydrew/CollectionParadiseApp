import React from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Switch,
  Platform,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Button, { IconButton } from "../../components/Button";
import ButtonGroup from "../../components/ButtonGroup";
import Chip from "../../components/Chip";
import Badge from "../../components/Badge";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { useSocialTile } from "../context/SocialTileContext";
import CoverSelectionPanel from "../components/CoverSelectionPanel";
import { Layout, LayoutMode, AspectRatio } from "../components/LayoutSelector";
import { FramePreset } from "../components/CoverGrid";
import GridControlsCanvas from "../components/GridControlsCanvas";
import { useStepPreviewGeometry } from "../hooks/useStepPreviewGeometry";
import { ColorPickerModal } from "../ui";
import { SPACING, TYPOGRAPHY, BORDER_RADIUS } from "../DesignSystem";
import {
  GRID_MIN,
  GRID_MAX,
  makeLayout,
  FrameStylePreset,
  FRAME_STYLE_PRESETS,
} from "../constants/sharedPresets";

const ASPECT_MAP: Record<string, number> = {
  portrait: 3 / 4,
  square: 1,
  landscape: 4 / 3,
};

// ── Frame styling constants ──────────────────────────────────────────────────

const FRAME_STYLE_OPTIONS: { id: FramePreset; label: string }[] = [
  { id: "none", label: "None" },
  { id: "solid", label: "Solid" },
  { id: "glow", label: "Glow" },
];

const THICKNESS_STEPS = [1, 2, 4, 6, 8];

const SCATTERED_COVER_COUNTS = [4, 6, 8, 9, 12, 16, 24];

const ROUNDING_STEPS: { v: number; label: string }[] = [
  { v: 0, label: "None" },
  { v: 4, label: "4px" },
  { v: 12, label: "12px" },
  { v: 24, label: "24px" },
  { v: 999, label: "Oval" },
];

// ── Frame swatch (tiny visual preview used in preset cards) ─────────────────

const FrameSwatch: React.FC<{
  frameStyle: FramePreset;
  bw: number;
  radius: number;
  color: string;
}> = ({ frameStyle, bw, radius, color }) => {
  const base = { width: 28, height: 38, backgroundColor: "#777" } as const;
  if (frameStyle === "glow") {
    return (
      <View
        style={[
          base,
          {
            borderRadius: radius,
            ...(Platform.OS === "web"
              ? { boxShadow: `0 0 ${Math.max(4, bw * 2.5)}px ${color}` }
              : {
                  shadowColor: color,
                  shadowOffset: { width: 0, height: 0 },
                  shadowOpacity: 0.9,
                  shadowRadius: Math.max(4, bw * 2.5),
                  elevation: Math.round(Math.max(4, bw * 2.5)),
                }),
          },
        ]}
      />
    );
  }
  if (frameStyle === "solid" && bw > 0) {
    return (
      <View
        style={[
          base,
          { borderRadius: radius, borderWidth: bw, borderColor: color },
        ]}
      />
    );
  }
  return <View style={[base, { borderRadius: radius }]} />;
};

const Step3Covers: React.FC = () => {
  const { colours } = useTheme();
  const s = styles(colours);
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const isLandscape = screenWidth > screenHeight;

  const [colorPickerVisible, setColorPickerVisible] = React.useState(false);

  const {
    selectedPreset,
    availableCovers,
    selectedCovers,
    toggleCover,
    deselectAll,
    layoutMode,
    setLayoutMode,
    selectedLayout,
    selectLayout,
    shuffleCovers,
    coverShuffleKey,
    bumpCoverShuffle,
    framePreset,
    setFramePreset,
    hGap,
    setHGap,
    vGap,
    setVGap,
    gridOffsetX,
    setGridOffsetX,
    gridOffsetY,
    setGridOffsetY,
    coverSize,
    setCoverSize,
    coverBorderRadius,
    setCoverBorderRadius,
    coverRotation,
    setCoverRotation,
    // Preview stuff
    backgroundColors,
    backgroundType,
    gradientDirection,
    backgroundImage,
    borderWidth,
    setBorderWidth,
    borderColor,
    setBorderColor,
    borderStyle,
    cachedImages,
    downloadingImages,
    previewImageStates,
    handlePreviewImageLoad,
    scatteredOptions,
    setScatteredOptions,
    scatteredCoverCount,
    setScatteredCoverCount,
    shuffleKey,
    bumpShuffle,
    selectRandom,
  } = useSocialTile();

  const { isWide, previewWidth, previewHeight, previewColWidth } =
    useStepPreviewGeometry(
      ASPECT_MAP[selectedPreset.aspectRatio] ?? 1,
      isLandscape,
    );

  const setGrid = (cols: number, rows: number) =>
    selectLayout(makeLayout(cols, rows, selectedPreset.aspectRatio));

  const isPresetActive = (p: FrameStylePreset) =>
    framePreset === p.style &&
    borderWidth === p.bw &&
    coverBorderRadius === p.radius &&
    borderColor === p.color;

  const applyPreset = (p: FrameStylePreset) => {
    setFramePreset(p.style);
    setBorderWidth(p.bw);
    setCoverBorderRadius(p.radius);
    setBorderColor(p.color);
  };

  const framePresetCards = FRAME_STYLE_PRESETS.map((p) => {
    const active = isPresetActive(p);
    return (
      <TouchableOpacity
        key={p.label}
        style={[s.frameCard, active && s.frameCardActive]}
        onPress={() => applyPreset(p)}
        activeOpacity={0.75}
      >
        <View style={s.frameSwatchWrapper}>
          <FrameSwatch
            frameStyle={p.style}
            bw={p.bw}
            radius={Math.min(p.radius, 14)}
            color={p.color}
          />
        </View>
        <Text
          style={[s.frameLabel, active && s.frameLabelActive]}
          numberOfLines={1}
        >
          {p.label}
        </Text>
        {active && (
          <View style={s.frameCheckBadge}>
            <Ionicons
              name="checkmark-circle"
              size={13}
              color={colours.primary}
            />
          </View>
        )}
      </TouchableOpacity>
    );
  });

  const controls = (
    <>
      {/* ── Layout mode ────────────────────────────────────────────── */}
      <LayoutModeToggle
        layoutMode={layoutMode}
        onChange={setLayoutMode}
      />

      {/* ── Grid Size / Cover Qty ─────────────────────────────────────── */}
      <View style={s.section}>
        <View style={s.sectionRow}>
          <Text style={s.sectionTitle}>
            {layoutMode === "scattered" ? "Cover Qty" : "Grid Size"}
          </Text>
          {layoutMode === "scattered" ? (
            <View style={{ flexDirection: "row", gap: SPACING.xs }}>
              <Button
                label="Shuffle layout"
                icon="shuffle-outline"
                variant="ghost"
                size="sm"
                style={s.shuffleBtn}
                onPress={bumpShuffle}
              />
              <Button
                label="Shuffle covers"
                icon="images-outline"
                variant="ghost"
                size="sm"
                style={s.shuffleBtn}
                onPress={() => {
                  selectRandom(scatteredCoverCount);
                  bumpCoverShuffle();
                }}
              />
            </View>
          ) : (
            <Button
              label="Shuffle covers"
              icon="shuffle-outline"
              variant="ghost"
              size="sm"
              style={s.shuffleBtn}
              onPress={shuffleCovers}
            />
          )}
        </View>
        {layoutMode === "scattered" ? (
          <View style={s.gridPresetRow}>
            {SCATTERED_COVER_COUNTS.map((count) => {
              const active = scatteredCoverCount === count;
              return (
                <Chip
                  key={count}
                  label={`${count} covers`}
                  selected={active}
                  tone="primary"
                  size="sm"
                  onPress={() => {
                    setScatteredCoverCount(count);
                    selectRandom(count);
                  }}
                  accessibilityRole="tab"
                  style={s.flexChip}
                />
              );
            })}
          </View>
        ) : (
          <View style={isWide ? s.controlRow : undefined}>
            <View style={isWide ? s.controlCol : undefined}>
              <GridStepper
                label="Columns"
                value={selectedLayout.cols}
                onChange={(v) => setGrid(v, selectedLayout.rows)}
                compact={isWide}
              />
            </View>
            <View style={isWide ? s.controlCol : undefined}>
              <GridStepper
                label="Rows"
                value={selectedLayout.rows}
                onChange={(v) => setGrid(selectedLayout.cols, v)}
                compact={isWide}
              />
            </View>
            {isWide ? (
              <Badge
                label={`${selectedLayout.cols} × ${selectedLayout.rows} — ${selectedLayout.maxCovers} covers`}
                tone="primary"
                variant="subtle"
                size="md"
              />
            ) : (
              <Text style={s.overflowCaption}>
                {selectedLayout.cols} × {selectedLayout.rows} —{" "}
                {selectedLayout.maxCovers} covers
              </Text>
            )}
          </View>
        )}
      </View>

      {/* ── Frame Presets ───────────────────────────────────────────── */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>Frame Presets</Text>
        {isWide ? (
          <View style={[s.presetRow, s.presetRowWrap]}>{framePresetCards}</View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.presetRow}
          >
            {framePresetCards}
          </ScrollView>
        )}
      </View>

      {/* ── Frame Style + per-style controls ────────────────────────── */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>Frame Style</Text>
        <ButtonGroup style={s.segmentRow}>
          {FRAME_STYLE_OPTIONS.map((opt) => {
            const active = framePreset === opt.id;
            return (
              <Chip
                key={opt.id}
                label={opt.label}
                selected={active}
                tone="primary"
                size="sm"
                onPress={() => setFramePreset(opt.id)}
                accessibilityRole="tab"
                style={s.flexChip}
              />
            );
          })}
        </ButtonGroup>

        {framePreset !== "none" && (
          <View style={isWide ? s.controlRow : undefined}>
            <View style={isWide ? s.controlColWide : undefined}>
              <Text style={s.subLabel}>
                {framePreset === "glow" ? "Glow Intensity" : "Thickness"}
              </Text>
              <View style={s.chipRow}>
                {THICKNESS_STEPS.map((v) => (
                  <Chip
                    key={v}
                    label={`${v}px`}
                    selected={borderWidth === v}
                    tone="primary"
                    size="sm"
                    onPress={() => setBorderWidth(v)}
                    accessibilityRole="tab"
                  />
                ))}
              </View>
            </View>

            <View style={isWide ? s.controlColWide : undefined}>
              <Text style={s.subLabel}>Frame Colour</Text>
              <TouchableOpacity
                style={s.colorPickerRow}
                onPress={() => setColorPickerVisible(true)}
              >
                <View
                  style={[s.colorSwatch, { backgroundColor: borderColor }]}
                />
                <Text style={s.colorLabel}>{borderColor.toUpperCase()}</Text>
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={colours.idleText ?? colours.text}
                />
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>

      {/* ── Corner Rounding ─────────────────────────────────────────── */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>Corner Rounding</Text>
        <View style={s.chipRow}>
          {ROUNDING_STEPS.map(({ v, label }) => (
            <Chip
              key={v}
              label={label}
              selected={coverBorderRadius === v}
              tone="primary"
              size="sm"
              onPress={() => setCoverBorderRadius(v)}
              accessibilityRole="tab"
            />
          ))}
        </View>
      </View>

      {/* ── Scattered Options ───────────────────────────────────────── */}
      {layoutMode === "scattered" && (
        <View style={s.section}>
          <Text style={s.sectionTitle}>Scatter Options</Text>
          <View style={isWide ? s.controlRow : undefined}>
            <View style={isWide ? s.controlColWide : undefined}>
              <View style={s.toggleRow}>
                <Text style={s.toggleLabel}>Random sizes</Text>
                <Switch
                  value={scatteredOptions.randomSize}
                  onValueChange={(v) =>
                    setScatteredOptions({ ...scatteredOptions, randomSize: v })
                  }
                  thumbColor={colours.primary}
                  trackColor={{
                    true: colours.primary + "55",
                    false: colours.border,
                  }}
                />
              </View>
            </View>
            <View style={isWide ? s.controlColWide : undefined}>
              <View style={s.toggleRow}>
                <Text style={s.toggleLabel}>Random rotation</Text>
                <Switch
                  value={scatteredOptions.randomRotation}
                  onValueChange={(v) =>
                    setScatteredOptions({
                      ...scatteredOptions,
                      randomRotation: v,
                    })
                  }
                  thumbColor={colours.primary}
                  trackColor={{
                    true: colours.primary + "55",
                    false: colours.border,
                  }}
                />
              </View>
            </View>
          </View>
        </View>
      )}

      {/* ── Cover picker ───────────────────────────────────────────── */}
      <CoverSelectionPanel
        availableCovers={availableCovers}
        selectedCovers={selectedCovers}
        maxCovers={selectedLayout.maxCovers}
        cachedImages={cachedImages}
        downloadingImages={downloadingImages}
        onToggleCover={toggleCover}
        onDeselectAll={deselectAll}
        previewImageStates={previewImageStates}
        onPreviewImageLoad={handlePreviewImageLoad}
      />
    </>
  );

  return (
    <View style={s.root}>
      {isWide ? (
        // ── Tablet / landscape: side-by-side ─────────────────────────
        <View style={s.rowLayout}>
          <View style={[s.previewColumn, { width: previewColWidth }]}>
            <GridControlsCanvas
              containerWidth={previewWidth}
              aspectRatio={previewWidth / previewHeight}
              selectedCovers={selectedCovers}
              selectedLayout={selectedLayout}
              layoutMode={layoutMode}
              coverSize={coverSize}
              scatteredOptions={scatteredOptions}
              shuffleKey={
                layoutMode === "scattered" ? shuffleKey : coverShuffleKey
              }
              hGap={hGap}
              vGap={vGap}
              gridOffsetX={gridOffsetX}
              gridOffsetY={gridOffsetY}
              backgroundColors={backgroundColors}
              backgroundType={backgroundType}
              gradientDirection={gradientDirection}
              backgroundImage={backgroundImage}
              borderWidth={borderWidth}
              borderColor={borderColor}
              borderStyle={borderStyle}
              framePreset={framePreset}
              coverBorderRadius={coverBorderRadius}
              cachedImages={cachedImages}
              downloadingImages={downloadingImages}
              previewImageStates={previewImageStates}
              onPreviewImageLoad={handlePreviewImageLoad}
              onGridOffsetChange={(x, y) => {
                setGridOffsetX(x);
                setGridOffsetY(y);
              }}
              onHGapChange={setHGap}
              onVGapChange={setVGap}
              onCoverSizeChange={setCoverSize}
              coverRotation={coverRotation}
              onCoverRotationChange={setCoverRotation}
            />
            <Text style={s.selectedCount}>
              {selectedCovers.length} /{" "}
              {layoutMode === "scattered"
                ? scatteredCoverCount
                : selectedLayout.maxCovers}{" "}
              selected
            </Text>
          </View>
          <ScrollView
            style={s.panelColumn}
            contentContainerStyle={s.panelContent}
          >
            {controls}
          </ScrollView>
        </View>
      ) : (
        // ── Mobile: fixed preview panel + scrollable controls ─────────
        <>
          <View style={s.previewPanel}>
            <GridControlsCanvas
              containerWidth={previewWidth}
              aspectRatio={previewWidth / previewHeight}
              selectedCovers={selectedCovers}
              selectedLayout={selectedLayout}
              layoutMode={layoutMode}
              coverSize={coverSize}
              scatteredOptions={scatteredOptions}
              shuffleKey={
                layoutMode === "scattered" ? shuffleKey : coverShuffleKey
              }
              hGap={hGap}
              vGap={vGap}
              gridOffsetX={gridOffsetX}
              gridOffsetY={gridOffsetY}
              backgroundColors={backgroundColors}
              backgroundType={backgroundType}
              gradientDirection={gradientDirection}
              backgroundImage={backgroundImage}
              borderWidth={borderWidth}
              borderColor={borderColor}
              borderStyle={borderStyle}
              framePreset={framePreset}
              coverBorderRadius={coverBorderRadius}
              cachedImages={cachedImages}
              downloadingImages={downloadingImages}
              previewImageStates={previewImageStates}
              onPreviewImageLoad={handlePreviewImageLoad}
              onGridOffsetChange={(x, y) => {
                setGridOffsetX(x);
                setGridOffsetY(y);
              }}
              onHGapChange={setHGap}
              onVGapChange={setVGap}
              onCoverSizeChange={setCoverSize}
              coverRotation={coverRotation}
              onCoverRotationChange={setCoverRotation}
            />
            <Text style={s.selectedCount}>
              {selectedCovers.length} /{" "}
              {layoutMode === "scattered"
                ? scatteredCoverCount
                : selectedLayout.maxCovers}{" "}
              selected
            </Text>
          </View>
          <ScrollView style={s.scroll} contentContainerStyle={s.scrollContent}>
            {controls}
            <View style={{ height: SPACING.xxl }} />
          </ScrollView>
        </>
      )}

      <ColorPickerModal
        visible={colorPickerVisible}
        currentColor={borderColor}
        onColorSelect={(c) => {
          setBorderColor(c);
          setColorPickerVisible(false);
        }}
        onClose={() => setColorPickerVisible(false)}
        title="Frame Colour"
      />
    </View>
  );
};

// ── Layout mode toggle (Grid / Scattered) ─────────────────────────────────────

interface LayoutModeToggleProps {
  layoutMode: LayoutMode;
  onChange: (mode: LayoutMode) => void;
}

const LayoutModeToggle: React.FC<LayoutModeToggleProps> = ({
  layoutMode,
  onChange,
}) => {
  return (
    <ButtonGroup style={layoutModeStyles.row}>
      <Chip
        label="Grid"
        icon="grid-outline"
        selected={layoutMode === "grid"}
        tone="primary"
        size="sm"
        onPress={() => onChange("grid")}
        accessibilityRole="tab"
        style={layoutModeStyles.flexChip}
      />
      <Chip
        label="Scattered"
        icon="shuffle-outline"
        selected={layoutMode === "scattered"}
        tone="primary"
        size="sm"
        onPress={() => onChange("scattered")}
        accessibilityRole="tab"
        style={layoutModeStyles.flexChip}
      />
    </ButtonGroup>
  );
};

const layoutModeStyles = StyleSheet.create({
  row: {
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.md,
    marginBottom: SPACING.xs,
  },
  flexChip: { flex: 1 },
});

// ── Grid stepper (columns / rows) ─────────────────────────────────────────────

interface GridStepperProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  /** Stacks the label above the buttons so two steppers fit on one row */
  compact?: boolean;
}

const GridStepper: React.FC<GridStepperProps> = ({
  label,
  value,
  onChange,
  compact = false,
}) => {
  const { colours } = useTheme();
  const s = gridStepperStyles(colours);
  const canDec = value > GRID_MIN;
  const canInc = value < GRID_MAX;
  return (
    <View style={compact ? s.stackedRow : s.row}>
      <Text style={compact ? s.compactLabel : s.label}>{label}</Text>
      <View style={s.controls}>
        <IconButton
          icon="remove"
          accessibilityLabel={`Decrease ${label.toLowerCase()}`}
          variant="neutral"
          size="sm"
          onPress={() => onChange(value - 1)}
          disabled={!canDec}
        />
        <Text style={s.value}>{value}</Text>
        <IconButton
          icon="add"
          accessibilityLabel={`Increase ${label.toLowerCase()}`}
          variant="neutral"
          size="sm"
          onPress={() => onChange(value + 1)}
          disabled={!canInc}
        />
      </View>
    </View>
  );
};

const gridStepperStyles = (colours: typeof lightColours) =>
  StyleSheet.create({
    row: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: SPACING.xs,
    },
    stackedRow: {
      paddingVertical: SPACING.xs,
    },
    label: {
      fontSize: TYPOGRAPHY.bodyMedium.fontSize,
      color: colours.text,
    },
    compactLabel: {
      fontSize: TYPOGRAPHY.caption.fontSize,
      fontWeight: "600",
      color: colours.idleText ?? colours.text,
      marginBottom: SPACING.xs,
    },
    controls: {
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.sm,
    },
    value: {
      fontSize: TYPOGRAPHY.bodyMedium.fontSize,
      fontWeight: "600",
      color: colours.text,
      minWidth: 20,
      textAlign: "center",
    },
  });

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    root: { flex: 1 },
    rowLayout: { flex: 1, flexDirection: "row" },
    previewColumn: {
      alignItems: "center",
      justifyContent: "center",
      borderRightWidth: 1,
      borderRightColor: colours.border,
    },
    panelColumn: { flex: 1 },
    panelContent: { paddingBottom: SPACING.xxl },
    // Mobile
    previewPanel: {
      alignItems: "center",
      paddingVertical: SPACING.md,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      backgroundColor: colours.background,
    },
    scroll: { flex: 1 },
    scrollContent: { paddingBottom: SPACING.xxl },
    selectedCount: {
      marginTop: SPACING.sm,
      fontSize: TYPOGRAPHY.caption.fontSize,
      color: colours.idleText ?? colours.text,
      textAlign: "center",
    },
    shuffleBtn: {
      paddingHorizontal: SPACING.sm,
    },
    // ── Grid size picker ───────────────────────────────────────────
    section: {
      marginHorizontal: SPACING.lg,
      marginTop: SPACING.md,
    },
    sectionRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: SPACING.sm,
    },
    sectionTitle: {
      fontSize: TYPOGRAPHY.subsectionTitle.fontSize,
      fontWeight: TYPOGRAPHY.subsectionTitle.fontWeight as any,
      color: colours.text,
      marginBottom: SPACING.sm,
    },
    gridPresetRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: SPACING.xs,
    },
    flexChip: { flex: 1 },
    gridPresetNameActive: {
      color: colours.primary,
    },
    // ── Responsive multi-column control rows (wide screens) ───────
    controlRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "flex-start",
      columnGap: SPACING.xl,
      rowGap: SPACING.sm,
    },
    controlCol: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 140,
      minWidth: 130,
    },
    controlColWide: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 220,
      minWidth: 200,
    },
    subLabel: {
      fontSize: TYPOGRAPHY.caption.fontSize,
      fontWeight: "600",
      color: colours.idleText ?? colours.text,
      marginTop: SPACING.md,
    },
    // ── Size & Spacing sliders ────────────────────────────────────
    sliderLabelRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: SPACING.sm,
      marginBottom: 2,
    },
    sliderLabel: {
      fontSize: TYPOGRAPHY.caption.fontSize,
      color: colours.text,
    },
    sliderValue: {
      fontSize: TYPOGRAPHY.caption.fontSize,
      color: colours.idleText ?? colours.text,
      minWidth: 40,
      textAlign: "right",
    },
    slider: {
      width: "100%",
      height: 32,
    },
    // ── Chips (frame style, thickness, rounding) ─────────────────
    chipRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: SPACING.xs,
      marginTop: SPACING.xs,
    },
    // ── Colour picker row ─────────────────────────────────────────
    colorPickerRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: SPACING.sm,
      paddingHorizontal: SPACING.md,
      borderRadius: BORDER_RADIUS.medium,
      borderWidth: 1,
      borderColor: colours.border,
      gap: SPACING.sm,
      marginTop: SPACING.xs,
    },
    colorSwatch: {
      width: 28,
      height: 28,
      borderRadius: BORDER_RADIUS.small,
      borderWidth: 1,
      borderColor: colours.border,
    },
    colorLabel: {
      flex: 1,
      fontSize: TYPOGRAPHY.bodySmall.fontSize,
      color: colours.text,
      fontFamily: "monospace",
    },
    // ── Toggle rows (scatter options) ─────────────────────────────
    toggleRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: SPACING.xs,
    },
    toggleLabel: {
      fontSize: TYPOGRAPHY.bodyMedium.fontSize,
      color: colours.text,
    },
    overflowCaption: {
      fontSize: TYPOGRAPHY.caption.fontSize,
      color: colours.idleText ?? colours.text,
      marginTop: 2,
    },
    // ── Frame preset cards ────────────────────────────────────────
    presetRow: {
      flexDirection: "row",
      gap: SPACING.sm,
      paddingBottom: SPACING.xs,
      marginTop: SPACING.xs,
    },
    presetRowWrap: {
      flexWrap: "wrap",
    },
    frameCard: {
      width: 72,
      alignItems: "center",
      paddingVertical: SPACING.sm,
      paddingHorizontal: SPACING.xs,
      borderRadius: BORDER_RADIUS.medium,
      borderWidth: 1.5,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
      position: "relative",
    },
    frameCardActive: {
      borderColor: colours.primary,
      backgroundColor: colours.background,
    },
    frameSwatchWrapper: {
      height: 50,
      justifyContent: "center",
      alignItems: "center",
      marginBottom: SPACING.xs,
    },
    frameLabel: {
      fontSize: TYPOGRAPHY.caption.fontSize,
      fontWeight: "600" as any,
      color: colours.text,
      textAlign: "center",
    },
    frameLabelActive: {
      color: colours.primary,
    },
    frameCheckBadge: {
      position: "absolute",
      top: 4,
      right: 4,
    },
    // ── Frame style segmented control ─────────────────────────────
    segmentRow: { marginTop: SPACING.xs },
  });

export default Step3Covers;
