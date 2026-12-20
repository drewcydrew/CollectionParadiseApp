import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Slider from "@react-native-community/slider";
import { useTheme } from "../../context/ThemeContext";
import { SPACING, TYPOGRAPHY } from "../../SocialTileScreen/DesignSystem";

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** Text shown for the current value, e.g. "80%" or "4 px". */
  valueLabel: string;
  onChange: (value: number) => void;
  disabled?: boolean;
}

/** Labelled slider with a live value read-out. */
const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  valueLabel,
  onChange,
  disabled = false,
}) => {
  const { colours } = useTheme();
  return (
    <View style={[styles.row, disabled && styles.disabled]}>
      <View style={styles.labels}>
        <Text style={[styles.label, { color: colours.text }]}>{label}</Text>
        <Text style={[styles.value, { color: colours.textSecondary }]}>
          {valueLabel}
        </Text>
      </View>
      <Slider
        style={styles.slider}
        value={Math.min(max, Math.max(min, value))}
        minimumValue={min}
        maximumValue={max}
        step={step}
        onValueChange={onChange}
        disabled={disabled}
        minimumTrackTintColor={colours.primary}
        maximumTrackTintColor={colours.border}
        thumbTintColor={colours.primary}
        accessibilityLabel={label}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  row: { marginTop: SPACING.sm },
  disabled: { opacity: 0.5 },
  labels: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  label: { fontSize: TYPOGRAPHY.bodySmall.fontSize, fontWeight: "600" },
  value: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    fontVariant: ["tabular-nums"],
  },
  slider: { width: "100%", height: 32 },
});

export default SliderRow;
