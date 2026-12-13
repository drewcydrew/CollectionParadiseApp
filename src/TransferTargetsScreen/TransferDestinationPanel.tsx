import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import CustomPicker from "../components/CustomPicker";
import Panel from "../components/Panel";
import { IconButton } from "../components/Button";
import { useSettings } from "../context/EndpointSettings";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import { fetchLibraryCodes, fetchTransactionLocationCodes } from "../api/libraryCollectionStats";
import type { CountOption } from "../api/libraryCollectionStats";

type Props = {
  notAvailableAt: string[];
  onNotAvailableAtChange: (codes: string[]) => void;
  neverBorrowedAt: string[];
  onNeverBorrowedAtChange: (codes: string[]) => void;
  /** Ignore the destination without losing the choices. */
  bypassed: boolean;
  onBypassChange: (bypassed: boolean) => void;
  /** Items left once the destination filters apply; null while unknown. */
  itemsLeft: number | null;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
};

const NONE_OPTION = { label: "None", value: "NONE", exclusive: true };

const cleanCodes = (value: string | string[]): string[] =>
  (Array.isArray(value) ? value : [value]).filter((code) => code && code !== "NONE");

const describeLocations = (prefix: string, codes: string[]): string => {
  if (codes.length === 0) return "";
  return `${prefix}: ${codes.length === 1 ? codes[0] : `${codes.length} locations`}`;
};

type OptionsState = { options: CountOption[]; loading: boolean; error: string | null };

/** Loads picker options once per server. */
const useLocationOptions = (
  serverlessUrl: string,
  fetchOptions: (url: string) => Promise<CountOption[]>,
): OptionsState => {
  const [state, setState] = useState<OptionsState>({ options: [], loading: true, error: null });
  useEffect(() => {
    if (!serverlessUrl) return;
    let current = true;
    setState({ options: [], loading: true, error: null });
    fetchOptions(serverlessUrl)
      .then((options) => { if (current) setState({ options, loading: false, error: null }); })
      .catch((error) => {
        console.error("[TransferTargets] Could not load destination options:", error);
        if (current) setState({ options: [], loading: false, error: error instanceof Error ? error.message : String(error) });
      });
    return () => { current = false; };
  }, [serverlessUrl, fetchOptions]);
  return state;
};

const fetchLibrariesWithCounts = (url: string) => fetchLibraryCodes(url, true);

/** "2. To": the library a plan is going to, described by what it already holds or has borrowed. */
const TransferDestinationPanel: React.FC<Props> = ({
  notAvailableAt, onNotAvailableAtChange, neverBorrowedAt, onNeverBorrowedAtChange,
  bypassed, onBypassChange, itemsLeft, expanded, onExpandedChange,
}) => {
  const { colours } = useTheme();
  const { serverlessUrl } = useSettings();
  const themed = useMemo(() => styles(colours), [colours]);
  const libraries = useLocationOptions(serverlessUrl, fetchLibrariesWithCounts);
  const locations = useLocationOptions(serverlessUrl, fetchTransactionLocationCodes);

  const selectedHeld = cleanCodes(notAvailableAt);
  const selectedBorrowed = cleanCodes(neverBorrowedAt);
  const hasSelection = selectedHeld.length > 0 || selectedBorrowed.length > 0;
  const itemsLeftText = itemsLeft === null ? "" : `${itemsLeft.toLocaleString()} items left`;

  // Always ends with the count, so the collapsed panels read as a funnel down the page.
  const choices = !hasSelection
    ? ["Any library"]
    : bypassed
      ? ["Bypassed"]
      : [
          describeLocations("Not available at", selectedHeld),
          describeLocations("Never borrowed at", selectedBorrowed),
        ];
  const summary = [...choices, itemsLeftText].filter(Boolean).join(" · ");

  const clear = () => {
    onNotAvailableAtChange([]);
    onNeverBorrowedAtChange([]);
    onBypassChange(false);
  };

  const renderPicker = (
    label: string,
    value: string[],
    onChange: (codes: string[]) => void,
    { options, loading, error }: OptionsState,
  ) => (
    <View style={themed.inputGroup}>
      {loading ? (
        <ActivityIndicator size="small" color={colours.icon} accessibilityLabel={`Loading ${label} options`} />
      ) : error ? (
        <Text style={themed.error}>Could not load the {label} list: {error}</Text>
      ) : (
        <CustomPicker
          label={label}
          value={value}
          onValueChange={(next: string | string[]) => onChange(cleanCodes(next))}
          options={[NONE_OPTION, ...options.filter((option) => option.value !== "NONE")]}
          multiple
          disabled={bypassed}
        />
      )}
    </View>
  );

  return (
    <Panel
      collapsible
      title="2. To"
      summary={summary}
      expanded={expanded}
      onExpandedChange={onExpandedChange}
      headerActions={
        <>
          <IconButton
            icon={bypassed ? "eye-off" : "eye"}
            accessibilityLabel={bypassed ? "Restore destination" : "Bypass destination"}
            size="sm"
            variant={bypassed ? "primary" : "ghost"}
            onPress={() => onBypassChange(!bypassed)}
            disabled={!hasSelection && !bypassed}
          />
          <IconButton
            icon="close"
            accessibilityLabel="Clear destination"
            size="sm"
            variant="ghost"
            onPress={clear}
            disabled={!hasSelection}
          />
        </>
      }
    >
      <Text style={themed.hint}>
        Know where the items are going? Choose that library under Not Available at, so the plan leaves out titles it
        already holds. Otherwise, skip this step.
      </Text>
      {bypassed ? (
        <View style={themed.bypassNotice}>
          <Ionicons name="eye-off" size={16} color={colours.warning} />
          <Text style={themed.bypassText}>Destination bypassed: titles held or borrowed there are included</Text>
        </View>
      ) : null}
      <View style={bypassed && themed.bypassedInputs}>
        {renderPicker("Not Available at", selectedHeld, onNotAvailableAtChange, libraries)}
        {renderPicker("Never borrowed at", selectedBorrowed, onNeverBorrowedAtChange, locations)}
      </View>
      {hasSelection && !bypassed && itemsLeftText ? <Text style={themed.count}>{itemsLeftText}</Text> : null}
    </Panel>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    inputGroup: { marginBottom: 16 },
    hint: { fontSize: 13, color: colours.textSecondary, marginBottom: 12 },
    error: { fontSize: 13, color: colours.warning },
    count: { fontSize: 16, fontWeight: "500", color: colours.text, textAlign: "center", paddingBottom: 8 },
    bypassNotice: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
    bypassText: { flex: 1, fontSize: 13, color: colours.warning },
    bypassedInputs: { opacity: 0.5 },
  });

export default TransferDestinationPanel;
