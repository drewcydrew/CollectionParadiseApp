import React from "react";
import { Pressable, Text, View } from "react-native";
import type { lightColours } from "../styles/colours";
import type { GaugeStyles } from "../AnalysisTargetsScreen/TargetsSummaryGaugeCards";
import CardActions from "../AnalysisTargetsScreen/CardActions";
import { useAnimatedGaugeValues } from "../AnalysisTargetsScreen/useAnimatedGaugeValues";
import type { TransferTargetsCounts } from "../api/transferTargets";

export type CriterionKey = "age" | "use" | "activity";

export const CRITERION_ORDER: CriterionKey[] = ["age", "use", "activity"];

export const CRITERION_LABELS: Record<CriterionKey, string> = {
  age: "Age",
  use: "Use",
  activity: "Activity",
};

const CRITERION_COUNT_KEY: Record<CriterionKey, keyof TransferTargetsCounts> = {
  age: "ageItems",
  use: "useItems",
  activity: "activityItems",
};

export const criterionCount = (counts: TransferTargetsCounts, key: CriterionKey) =>
  counts[CRITERION_COUNT_KEY[key]];

export const criterionColour = (colours: typeof lightColours, key: CriterionKey): string =>
  key === "age" ? colours.tertiary : key === "use" ? colours.primary : colours.secondary;

const fmt = (value: number) => value.toLocaleString("en-US");
export const pct = (part: number, whole: number) =>
  whole > 0 ? `${((part * 100) / whole).toFixed(1)}%` : "–";

type Common = {
  selected: boolean;
  dimmed: boolean;
  onPress: () => void;
  onCreateCrop: () => void;
  createCropDisabled: boolean;
  createCropDisabledReason?: string | null;
  /** Skip the count transitions (system reduced-motion setting). */
  reducedMotion: boolean;
  colours: typeof lightColours;
  themed: GaugeStyles;
};

/**
 * Animates a card's counts between updates, the same way the Targets cards do
 * (useAnimatedGaugeValues: 250 ms ease-out, skipped for reduced motion).
 */
const useAnimatedCounts = (counts: TransferTargetsCounts, reducedMotion: boolean): TransferTargetsCounts => {
  const [matchingItems, totalItems, ageItems, useItems, activityItems] = useAnimatedGaugeValues(
    [counts.matchingItems, counts.totalItems, counts.ageItems, counts.useItems, counts.activityItems],
    reducedMotion,
    counts.totalItems > 0,
  ).map((value) => Math.max(0, Math.round(value)));
  return { matchingItems, totalItems, ageItems, useItems, activityItems };
};

type CardProps = Common & {
  label: string;
  counts: TransferTargetsCounts;
  /** Fixed height of the card; unused when it is sized by its content. */
  height?: number;
  /** Native: the card grows with its content instead of filling a fixed height. */
  contentSized?: boolean;
  /** Largest candidate count among sibling cards; bars are scaled to it so lengths compare raw numbers. */
  maxMatching: number;
};

const CENTRED = { alignItems: "center" } as const;
const CENTRED_TEXT = { textAlign: "center" } as const;
const CENTRED_ROW = { justifyContent: "center" } as const;
/** Lets "candidates" drop below a long count on a narrow card instead of running past its edge. */
const WRAPPED = { flexWrap: "wrap", justifyContent: "center", rowGap: 0 } as const;

/** Bar whose length is this card's candidates relative to the biggest card in its section. */
const QuantityBar: React.FC<{ value: number; max: number; colours: typeof lightColours; thickness: number }> = ({
  value,
  max,
  colours,
  thickness,
}) => {
  const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <View style={{ alignSelf: "stretch", height: thickness, borderRadius: thickness / 2, backgroundColor: colours.border, overflow: "hidden" }}>
      {ratio > 0 && (
        <View
          style={{
            width: `${Math.max(ratio * 100, 2)}%`,
            height: "100%",
            borderRadius: thickness / 2,
            backgroundColor: colours.primary,
          }}
        />
      )}
    </View>
  );
};

/** Library card: the library name and how many candidates it contributes, front and centre. */
export const TransferLibraryCard: React.FC<CardProps> = ({
  label,
  counts,
  height,
  contentSized = false,
  maxMatching,
  selected,
  dimmed,
  onPress,
  onCreateCrop,
  createCropDisabled,
  createCropDisabledReason,
  reducedMotion,
  colours,
  themed,
}) => {
  const shown = useAnimatedCounts(counts, reducedMotion);
  const none = counts.matchingItems === 0;
  return (
    <View
      testID={`transfer-library-card-${label}`}
      style={[
        themed.card,
        contentSized ? themed.nativeCard : { height },
        none && themed.collectionBelowTarget,
        selected && themed.selected,
        contentSized && selected && themed.nativeSelected,
        dimmed && themed.dimmed,
      ]}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={`${label}: ${fmt(counts.matchingItems)} transfer candidates of ${fmt(counts.totalItems)} items`}
        style={[contentSized ? themed.nativeCardBody : themed.cardBody, contentSized && CENTRED, { gap: 6 }]}
      >
        <Text
          style={[{ fontSize: 17, fontWeight: "700", color: colours.text }, contentSized && CENTRED_TEXT]}
          numberOfLines={contentSized ? 2 : 1}
        >
          {label}
        </Text>
        <View style={[{ flexDirection: "row", alignItems: "baseline", gap: 6 }, contentSized && WRAPPED]}>
          <Text
            style={{ fontSize: 36, lineHeight: 40, fontWeight: "800", color: none ? colours.textSecondary : colours.text, fontVariant: ["tabular-nums"] }}
          >
            {fmt(shown.matchingItems)}
          </Text>
          <Text style={{ fontSize: 14, fontWeight: "600", color: colours.textSecondary }}>
            {shown.matchingItems === 1 ? "candidate" : "candidates"}
          </Text>
        </View>
        <QuantityBar value={shown.matchingItems} max={maxMatching} colours={colours} thickness={10} />
        <Text style={{ fontSize: 12, color: colours.textSecondary }}>
          from {fmt(shown.totalItems)} items in scope
        </Text>
        <View style={[themed.collectionLegend, contentSized && CENTRED_ROW]}>
          {CRITERION_ORDER.map((key) => (
            <View key={key} style={themed.collectionLegendItem}>
              <View style={[themed.collectionLegendSwatch, { backgroundColor: criterionColour(colours, key) }]} />
              <Text style={themed.collectionLegendText}>
                {CRITERION_LABELS[key]} {fmt(criterionCount(shown, key))}
              </Text>
            </View>
          ))}
        </View>
      </Pressable>
      <CardActions
        editLabel=""
        cropLabel={`Save ${label} transfer candidates as a crop`}
        onCrop={onCreateCrop}
        cropDisabled={createCropDisabled}
        cropDisabledReason={createCropDisabledReason}
        contentSized={contentSized}
        themed={themed}
      />
    </View>
  );
};

/** Compact collection card: collection name and its candidate count, with a bar comparing it to the others. */
export const TransferCollectionCard: React.FC<CardProps> = ({
  label,
  counts,
  height,
  contentSized = false,
  maxMatching,
  selected,
  dimmed,
  onPress,
  onCreateCrop,
  createCropDisabled,
  createCropDisabledReason,
  reducedMotion,
  colours,
  themed,
}) => {
  const shown = useAnimatedCounts(counts, reducedMotion);
  const none = counts.matchingItems === 0;
  return (
    <View
      testID={`transfer-collection-card-${label}`}
      style={[
        themed.card,
        contentSized ? themed.nativeCard : { height, padding: 8 },
        contentSized && themed.nativeDenseCard,
        none && themed.collectionBelowTarget,
        selected && themed.selected,
        contentSized && selected && themed.nativeDenseSelected,
        dimmed && themed.dimmed,
      ]}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={`${label}: ${fmt(counts.matchingItems)} transfer candidates of ${fmt(counts.totalItems)} items`}
        style={[contentSized ? themed.nativeCardBody : themed.cardBody, contentSized && CENTRED, { gap: 4 }]}
      >
        <Text
          style={[{ fontSize: 14, fontWeight: "700", color: colours.text }, contentSized && CENTRED_TEXT]}
          numberOfLines={contentSized ? 2 : 1}
        >
          {label}
        </Text>
        <View style={[{ flexDirection: "row", alignItems: "baseline", gap: 4 }, contentSized && WRAPPED]}>
          <Text
            style={{ fontSize: 28, lineHeight: 32, fontWeight: "800", color: none ? colours.textSecondary : colours.text, fontVariant: ["tabular-nums"] }}
          >
            {fmt(shown.matchingItems)}
          </Text>
          <Text style={{ fontSize: 12, fontWeight: "600", color: colours.textSecondary }}>
            {shown.matchingItems === 1 ? "candidate" : "candidates"}
          </Text>
        </View>
        <QuantityBar value={shown.matchingItems} max={maxMatching} colours={colours} thickness={8} />
        <Text style={{ fontSize: 11, color: colours.textSecondary }} numberOfLines={1}>
          from {fmt(shown.totalItems)} items
        </Text>
      </Pressable>
      <CardActions
        editLabel=""
        cropLabel={`Save ${label} transfer candidates as a crop`}
        onCrop={onCreateCrop}
        cropDisabled={createCropDisabled}
        cropDisabledReason={createCropDisabledReason}
        tabletCompact={!contentSized}
        contentSized={contentSized}
        themed={themed}
      />
    </View>
  );
};
