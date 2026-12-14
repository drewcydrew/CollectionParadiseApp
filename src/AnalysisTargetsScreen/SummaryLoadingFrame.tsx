import React from "react";
import { ActivityIndicator, Text, View } from "react-native";
import Button from "../components/Button";
import { lightColours } from "../styles/colours";
import { formatUpdatedAgo } from "./summaryFormat";
import type { GaugeStyles } from "./TargetsSummaryGaugeCards";

type Props = {
  themed: GaugeStyles;
  colours: typeof lightColours;
  hasData: boolean;
  loading: boolean;
  /** The values on show belong to a previous selection of library/collection scope. */
  stale: boolean;
  error: string | null;
  updatedAt: number | null;
  onRetry: () => void;
  children: React.ReactNode;
};

/**
 * Keeps the summary on screen while it reloads: previous values are greyed and
 * non-interactive (so nobody edits a target from out-of-date numbers) with a
 * spinner, and a failed refresh keeps the old values with a retry prompt.
 */
const SummaryLoadingFrame: React.FC<Props> = ({
  themed,
  colours,
  hasData,
  loading,
  stale,
  error,
  updatedAt,
  onRetry,
  children,
}) => {
  const refreshing = loading && hasData;
  const ago = formatUpdatedAgo(updatedAt, Date.now());
  return (
    <View>
      {error !== null && (
        <View testID="summary-error-bar" style={themed.summaryStatusRow}>
          <Text style={themed.warning}>
            Healthy items: {error}
            {hasData && ago ? ` Showing data from ${ago}.` : ""}
          </Text>
          <Button
            label="Retry"
            icon="refresh-outline"
            variant="secondary"
            size="sm"
            onPress={onRetry}
            accessibilityLabel="Retry healthy items summary data"
          />
        </View>
      )}
      {refreshing && (
        <View testID="summary-updating-bar" style={themed.summaryStatusRow} accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={colours.primary} />
          <Text style={themed.summaryStatusText}>
            {stale ? "Updating for the new selection..." : "Updating..."}
            {ago && !stale ? ` Last updated ${ago}.` : ""}
          </Text>
        </View>
      )}
      <View
        testID="summary-content"
        accessibilityState={{ busy: refreshing }}
        pointerEvents={refreshing ? "none" : "auto"}
        style={refreshing ? themed.summaryContentDimmed : undefined}
      >
        {children}
      </View>
    </View>
  );
};

type SkeletonProps = {
  themed: GaugeStyles;
  count: number;
  columns: number;
  cardHeight: number;
  /** Omitted on native, where the rows alone set the height. */
  frameHeight?: number;
  testID: string;
};

/** Placeholder cards sized like the real grid so the layout does not jump when data arrives. */
export const SummarySkeletonGrid: React.FC<SkeletonProps> = ({
  themed,
  count,
  columns,
  cardHeight,
  frameHeight,
  testID,
}) => {
  const rows = Array.from({ length: Math.ceil(count / columns) }, (_, rowIndex) =>
    Array.from({ length: Math.min(columns, count - rowIndex * columns) }),
  );
  return (
    <View testID={testID} style={[themed.cardGrid, frameHeight !== undefined && { height: frameHeight }]}>
      {rows.map((row, rowIndex) => (
        <View key={rowIndex} style={[themed.cardGridRow, { height: cardHeight }]}>
          {row.map((_, index) => <View key={index} testID="summary-skeleton-card" style={themed.skeletonCard} />)}
          {Array.from({ length: columns - row.length }, (_, spacer) => (
            <View key={`spacer-${spacer}`} style={themed.cardGridSpacer} />
          ))}
        </View>
      ))}
    </View>
  );
};

export default SummaryLoadingFrame;
