import React from "react";
import { StyleSheet, Switch, Text, View } from "react-native";
import Button, { IconButton } from "../../components/Button";
import ButtonGroup from "../../components/ButtonGroup";
import Chip from "../../components/Chip";
import Badge from "../../components/Badge";
import { useTheme } from "../../context/ThemeContext";
import { SPACING, TYPOGRAPHY } from "../../SocialTileScreen/DesignSystem";
import { useSocialTile } from "../../SocialTileScreen/context/SocialTileContext";
import {
  GRID_MAX,
  GRID_MIN,
  makeLayout,
} from "../../SocialTileScreen/constants/sharedPresets";
import { MAX_SPREAD } from "../../SocialTileScreen/components/CoverGrid";
import PanelSection from "../components/PanelSection";
import SliderRow from "../components/SliderRow";
import CoverPicker from "../components/CoverPicker";

const SCATTERED_COUNTS = [4, 6, 8, 9, 12, 16, 24];

const Stepper: React.FC<{
  label: string;
  value: number;
  onChange: (value: number) => void;
}> = ({ label, value, onChange }) => {
  const { colours } = useTheme();
  return (
    <View style={styles.stepper}>
      <Text style={[styles.stepperLabel, { color: colours.textSecondary }]}>
        {label}
      </Text>
      <View style={styles.stepperControls}>
        <IconButton
          icon="remove"
          accessibilityLabel={`Fewer ${label.toLowerCase()}`}
          variant="neutral"
          size="sm"
          onPress={() => onChange(value - 1)}
          disabled={value <= GRID_MIN}
        />
        <Text style={[styles.stepperValue, { color: colours.text }]}>
          {value}
        </Text>
        <IconButton
          icon="add"
          accessibilityLabel={`More ${label.toLowerCase()}`}
          variant="neutral"
          size="sm"
          onPress={() => onChange(value + 1)}
          disabled={value >= GRID_MAX}
        />
      </View>
    </View>
  );
};

const CoversPanel: React.FC = () => {
  const { colours } = useTheme();
  const t = useSocialTile();
  const isGrid = t.layoutMode === "grid";
  const max = isGrid ? t.selectedLayout.maxCovers : t.scatteredCoverCount;

  const setGrid = (cols: number, rows: number) =>
    t.selectLayout(makeLayout(cols, rows, t.selectedPreset.aspectRatio));

  const arrangementChanged =
    t.coverSize !== 0.8 ||
    t.hGap !== 0 ||
    t.vGap !== 0 ||
    t.gridOffsetX !== 0 ||
    t.gridOffsetY !== 0 ||
    t.coverRotation !== 0;

  const resetArrangement = () => {
    t.setCoverSize(0.8);
    t.setHGap(0);
    t.setVGap(0);
    t.setGridOffsetX(0);
    t.setGridOffsetY(0);
    t.setCoverRotation(0);
  };

  const pct = (v: number) => `${Math.round(v * 100)}%`;

  return (
    <>
      <PanelSection title="Layout">
        <ButtonGroup>
          <Chip
            label="Grid"
            icon="grid-outline"
            selected={isGrid}
            onPress={() => t.setLayoutMode("grid")}
            accessibilityRole="tab"
            style={styles.flex}
          />
          <Chip
            label="Scattered"
            icon="shuffle-outline"
            selected={!isGrid}
            onPress={() => t.setLayoutMode("scattered")}
            accessibilityRole="tab"
            style={styles.flex}
          />
        </ButtonGroup>

        {isGrid ? (
          <View style={styles.stepperRow}>
            <Stepper
              label="Columns"
              value={t.selectedLayout.cols}
              onChange={(v) => setGrid(v, t.selectedLayout.rows)}
            />
            <Stepper
              label="Rows"
              value={t.selectedLayout.rows}
              onChange={(v) => setGrid(t.selectedLayout.cols, v)}
            />
          </View>
        ) : (
          <>
            <View style={styles.chipRow}>
              {SCATTERED_COUNTS.map((count) => (
                <Chip
                  key={count}
                  label={String(count)}
                  selected={t.scatteredCoverCount === count}
                  onPress={() => {
                    t.setScatteredCoverCount(count);
                    t.selectRandom(count);
                  }}
                  accessibilityRole="tab"
                  accessibilityLabel={`${count} covers`}
                />
              ))}
            </View>
            {(
              [
                ["randomSize", "Vary cover sizes"],
                ["randomRotation", "Tilt covers"],
              ] as const
            ).map(([key, label]) => (
              <View key={key} style={styles.switchRow}>
                <Text style={[styles.switchLabel, { color: colours.text }]}>
                  {label}
                </Text>
                <Switch
                  value={t.scatteredOptions[key]}
                  onValueChange={(value) =>
                    t.setScatteredOptions({ ...t.scatteredOptions, [key]: value })
                  }
                  trackColor={{ true: colours.trackTrue, false: colours.trackFalse }}
                  thumbColor={
                    t.scatteredOptions[key] ? colours.thumbTrue : colours.thumbFalse
                  }
                  accessibilityLabel={label}
                />
              </View>
            ))}
          </>
        )}

        <View style={styles.actionRow}>
          <Button
            label="Shuffle covers"
            icon="shuffle-outline"
            size="sm"
            onPress={() => {
              if (isGrid) t.shuffleCovers();
              else {
                t.selectRandom(t.scatteredCoverCount);
                t.bumpCoverShuffle();
              }
            }}
          />
          {!isGrid && (
            <Button
              label="Rearrange"
              icon="sync-outline"
              size="sm"
              onPress={t.bumpShuffle}
            />
          )}
        </View>
      </PanelSection>

      <PanelSection
        title="Arrange"
        actions={
          arrangementChanged ? (
            <Button
              label="Reset"
              variant="ghost"
              size="sm"
              onPress={resetArrangement}
            />
          ) : undefined
        }
      >
        <Text style={[styles.hint, { color: colours.textSecondary }]}>
          Drag the handles on the tile, or fine-tune here.
        </Text>
        <SliderRow
          label="Cover size"
          value={t.coverSize}
          min={0.4}
          max={1.5}
          step={0.01}
          valueLabel={pct(t.coverSize)}
          onChange={(v) => t.setCoverSize(Math.round(v * 100) / 100)}
        />
        {isGrid && (
          <>
            <SliderRow
              label="Horizontal spread"
              value={t.hGap}
              min={-0.75}
              max={MAX_SPREAD}
              step={0.01}
              valueLabel={pct(t.hGap)}
              onChange={(v) => t.setHGap(Math.round(v * 100) / 100)}
            />
            <SliderRow
              label="Vertical spread"
              value={t.vGap}
              min={-0.75}
              max={MAX_SPREAD}
              step={0.01}
              valueLabel={pct(t.vGap)}
              onChange={(v) => t.setVGap(Math.round(v * 100) / 100)}
            />
            <SliderRow
              label="Rotation"
              value={t.coverRotation}
              min={-45}
              max={45}
              step={1}
              valueLabel={`${t.coverRotation}°`}
              onChange={(v) => t.setCoverRotation(Math.round(v))}
            />
          </>
        )}
      </PanelSection>

      <PanelSection
        title="Covers"
        actions={
          <>
            <Badge
              label={`${t.selectedCovers.length} / ${max}`}
              tone="primary"
              variant="subtle"
              size="md"
            />
            {t.selectedCovers.length > 0 && (
              <Button
                label="Clear"
                variant="ghost"
                size="sm"
                onPress={t.deselectAll}
              />
            )}
          </>
        }
      >
        <CoverPicker max={max} />
      </PanelSection>
    </>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stepperRow: {
    flexDirection: "row",
    gap: SPACING.xl,
    marginTop: SPACING.md,
  },
  stepper: { flex: 1 },
  stepperLabel: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    fontWeight: "600",
    marginBottom: SPACING.xs,
  },
  stepperControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  stepperValue: {
    minWidth: 24,
    textAlign: "center",
    fontSize: TYPOGRAPHY.bodyLarge.fontSize,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: SPACING.xs,
    marginTop: SPACING.md,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 40,
    marginTop: SPACING.xs,
  },
  switchLabel: { fontSize: TYPOGRAPHY.bodyMedium.fontSize },
  actionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
  hint: { fontSize: TYPOGRAPHY.bodySmall.fontSize },
});

export default CoversPanel;
