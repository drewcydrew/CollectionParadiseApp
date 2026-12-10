import React, { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import type { createMetricEditStyles } from "./MetricEditor";

type Styles = ReturnType<typeof createMetricEditStyles>;

export type PairSelectOption = {
  value: string;
  /** The option leads to a pair that already has unsaved edits. */
  edited?: boolean;
};

const FILTER_THRESHOLD = 12;

type TriggerProps = {
  label: string;
  value: string;
  /** With a single option the chip is a plain label rather than a dropdown. */
  optionCount: number;
  open: boolean;
  disabled?: boolean;
  onPress: () => void;
  styles: Styles;
};

/** Header chip that shows the current library or collection and opens its option list. */
export const PairSelectTrigger: React.FC<TriggerProps> = ({
  label,
  value,
  optionCount,
  open,
  disabled = false,
  onPress,
  styles,
}) => {
  const content = (
    <>
      <Text style={styles.chipLabel}>{label.toUpperCase()}</Text>
      <Text style={styles.chipValueCompact}>{value || "All"}</Text>
      {optionCount > 1 && <Text style={styles.chipChevron}>{open ? "▴" : "▾"}</Text>}
    </>
  );
  if (optionCount <= 1) return <View style={styles.chipCompact}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}, change`}
      accessibilityState={{ expanded: open, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.chipCompact, styles.chipPressable, open && styles.chipOpen]}
    >
      {content}
    </Pressable>
  );
};

type PanelProps = {
  label: string;
  value: string;
  options: PairSelectOption[];
  onSelect: (value: string) => void;
  styles: Styles;
  /** Batch mode: the options checked for batch editing. Taps then toggle options instead of switching. */
  batchSelected?: string[];
  /** Long press on an option starts batch selection. */
  onOptionLongPress?: (value: string) => void;
};

/** Scrollable option list, filterable once it is long. Rendered in the flow, so no nested modal is needed. */
export const PairSelectPanel: React.FC<PanelProps> = ({
  label,
  value,
  options,
  onSelect,
  styles,
  batchSelected,
  onOptionLongPress,
}) => {
  const [filter, setFilter] = useState("");
  const needle = filter.trim().toLowerCase();
  const visible = needle === ""
    ? options
    : options.filter((option) => option.value.toLowerCase().includes(needle));
  const batching = batchSelected !== undefined;
  return (
    <View testID={`pair-select-panel-${label.toLowerCase()}`} style={styles.pairPanel}>
      {options.length > FILTER_THRESHOLD && (
        <TextInput
          value={filter}
          onChangeText={setFilter}
          placeholder={`Filter ${label.toLowerCase()}s`}
          accessibilityLabel={`Filter ${label.toLowerCase()} list`}
          style={styles.pairFilter}
        />
      )}
      {!batching && onOptionLongPress && (
        <Text style={styles.hint}>Long press to select several {label.toLowerCase()}s to edit together</Text>
      )}
      <ScrollView style={styles.pairList} keyboardShouldPersistTaps="handled">
        <View style={styles.pairOptions}>
          {visible.map((option) => {
            const active = batching ? batchSelected.includes(option.value) : option.value === value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole={batching ? "checkbox" : "button"}
                accessibilityState={batching ? { checked: active } : { selected: active }}
                accessibilityLabel={`${batching ? "Select" : "Switch"} ${label.toLowerCase()} ${option.value}${option.edited ? ", has unsaved edits" : ""}`}
                onPress={() => onSelect(option.value)}
                onLongPress={onOptionLongPress ? () => onOptionLongPress(option.value) : undefined}
                delayLongPress={500}
                style={[styles.pairOption, active && styles.pairOptionActive]}
              >
                <Text style={[styles.pairOptionText, active && styles.pairOptionTextActive]}>
                  {active ? "✓ " : ""}{option.value}{option.edited ? " •" : ""}
                </Text>
              </Pressable>
            );
          })}
          {visible.length === 0 && <Text style={styles.hint}>No match</Text>}
        </View>
      </ScrollView>
    </View>
  );
};

