import React from "react";
import type { StyleProp, TextStyle } from "react-native";
import { StyleSheet, View } from "react-native";
import Chip from "../../../components/Chip";
import { SPACING } from "../../DesignSystem";

interface Option<T extends string | number> {
  label: string;
  value: T;
  textStyle?: StyleProp<TextStyle>;
}

interface OptionChipsProps<T extends string | number> {
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  direction?: "row" | "column";
}

function OptionChips<T extends string | number>({
  options,
  value,
  onChange,
  disabled = false,
  accessibilityLabel,
  direction = "row",
}: OptionChipsProps<T>) {
  return (
    <View
      style={direction === "column" ? styles.column : styles.row}
      accessibilityLabel={accessibilityLabel}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Chip
            key={String(option.value)}
            label={option.label}
            selected={selected}
            tone="primary"
            size="sm"
            onPress={() => onChange(option.value)}
            disabled={disabled}
            accessibilityRole="tab"
            style={disabled ? styles.disabledChip : undefined}
            textStyle={option.textStyle}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs },
  column: { flexDirection: "column", gap: SPACING.xs },
  disabledChip: { opacity: 0.4 },
});

export default OptionChips;
