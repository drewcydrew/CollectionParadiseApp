import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import Button from "./Button";
import type { CropCultivation } from "../types/types";

export const formatRefreshDate = (iso?: string): string => {
  if (!iso) return "never";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "never";
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

interface Props {
  cultivation: CropCultivation;
  isRefreshing: boolean;
  onRefresh: () => void;
}

/** Shows a crop's saved cultivation criteria and lets the user re-run them. */
const CultivationRefreshSection: React.FC<Props> = ({
  cultivation,
  isRefreshing,
  onRefresh,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const last = cultivation.lastRefreshResult;

  return (
    <View style={themedStyles.container}>
      <Text style={themedStyles.title}>Cultivation</Text>
      {!!cultivation.summary && (
        <Text style={themedStyles.summary}>{cultivation.summary}</Text>
      )}
      <Text style={themedStyles.meta}>
        Last refreshed {formatRefreshDate(cultivation.lastRefreshedAt)}
        {last
          ? ` (+${last.added} / −${last.removed}, ${last.total} books)`
          : ""}
      </Text>
      <Button
        label="Refresh from criteria"
        icon="refresh"
        variant="secondary"
        size="sm"
        fullWidth
        loading={isRefreshing}
        disabled={isRefreshing}
        onPress={onRefresh}
      />
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: { marginBottom: 16, gap: 6 },
    title: { fontSize: 14, fontWeight: "600", color: colours.text },
    summary: { fontSize: 14, color: colours.text },
    meta: { fontSize: 12, color: colours.text, opacity: 0.6, marginBottom: 4 },
  });

export default CultivationRefreshSection;
