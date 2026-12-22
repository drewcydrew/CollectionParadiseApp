import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useTheme } from "../context/ThemeContext";
import { useSettings } from "../context/EndpointSettings";
import { lightColours } from "../styles/colours";
import Button from "../components/Button";
import Badge, { type BadgeTone } from "../components/Badge";
import RefreshToast from "../components/RefreshToast";
import {
  EXCLUSION_DURATION_OPTIONS,
  fetchExclusionList,
  removeFromExclusionList,
  updateExclusionDuration,
  type ExclusionDuration,
  type ExclusionListRow,
} from "../api/exclusionList";

const formatExpiry = (
  row: ExclusionListRow,
): { text: string; tone: BadgeTone; icon: keyof typeof Ionicons.glyphMap } => {
  if (!row.expires_at) {
    return { text: "Permanent", tone: "primary", icon: "infinite" };
  }
  const date = new Date(row.expires_at);
  const formatted = Number.isNaN(date.getTime())
    ? String(row.expires_at)
    : date.toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
  return row.expired
    ? { text: `Expired ${formatted}`, tone: "neutral", icon: "alert-circle-outline" }
    : { text: `Until ${formatted}`, tone: "warning", icon: "time-outline" };
};

// Catalogue titles and authors carry MARC punctuation ("Title /", "Cotter, Andrew,").
const tidyCatalogueText = (value?: string | null) =>
  value?.replace(/[\s/,:;]+$/, "").trim() ?? "";

const buildCoverUrl = (baseUrl: string, barcode: string) => {
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  return `${normalizedBase}/coverimagebybarcode?barcode=${encodeURIComponent(barcode.trim())}&type=MC.GIF`;
};

// The server resolves the barcode to an ISBN and proxies the cover. The book
// icon stays underneath, so it shows while loading, on error, and through the
// blank image returned when no cover exists.
const CoverThumbnail: React.FC<{
  uri: string | null;
  colours: typeof lightColours;
}> = ({ uri, colours }) => {
  const [failed, setFailed] = useState(false);
  return (
    <View
      style={[
        coverStyles.frame,
        { backgroundColor: colours.background, borderColor: colours.border },
      ]}
    >
      <Ionicons name="book-outline" size={24} color={colours.textSecondary} />
      {uri && !failed ? (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          onError={() => setFailed(true)}
          accessibilityIgnoresInvertColors
        />
      ) : null}
    </View>
  );
};

const coverStyles = StyleSheet.create({
  frame: {
    width: 60,
    height: 88,
    borderRadius: 6,
    borderWidth: 1,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
});

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Please try again.";

const ExcludedTitlesScreen: React.FC = () => {
  const { colours } = useTheme();
  const { serverlessUrl } = useSettings();
  const themedStyles = useMemo(() => styles(colours), [colours]);

  const [rows, setRows] = useState<ExclusionListRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [confirmRemoveId, setConfirmRemoveId] = useState<number | null>(null);
  const [durationRow, setDurationRow] = useState<ExclusionListRow | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 2500);
    return () => clearTimeout(timer);
  }, [notice]);

  const load = useCallback(
    async (mode: "initial" | "refresh") => {
      if (!serverlessUrl) {
        setIsLoading(false);
        setLoadError("No data source is selected.");
        return;
      }
      if (mode === "refresh") setIsRefreshing(true);
      else setIsLoading(true);
      try {
        setRows(await fetchExclusionList(serverlessUrl));
        setLoadError(null);
      } catch (error) {
        setLoadError(errorMessage(error));
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [serverlessUrl],
  );

  useFocusEffect(
    useCallback(() => {
      void load("initial");
    }, [load]),
  );

  const handleRemove = async (row: ExclusionListRow) => {
    setConfirmRemoveId(null);
    setBusyId(row.id);
    try {
      await removeFromExclusionList(serverlessUrl, row.id);
      setRows((current) => current.filter((entry) => entry.id !== row.id));
      setNotice("Removed from excluded titles");
    } catch (error) {
      setNotice(`Could not remove: ${errorMessage(error)}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleChangeDuration = async (duration: ExclusionDuration) => {
    const row = durationRow;
    setDurationRow(null);
    if (!row) return;
    setBusyId(row.id);
    try {
      const updated = await updateExclusionDuration(
        serverlessUrl,
        row,
        duration,
      );
      // The update response carries no catalogue details, so keep the row's own.
      setRows((current) =>
        current.map((entry) =>
          entry.id === row.id
            ? { ...entry, expires_at: updated.expires_at, expired: false }
            : entry,
        ),
      );
      setNotice("Duration updated");
    } catch (error) {
      setNotice(`Could not update: ${errorMessage(error)}`);
    } finally {
      setBusyId(null);
    }
  };

  const visibleRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((row) =>
      [row.catalog_title, row.catalog_author, row.barcode].some((value) =>
        value?.toLowerCase().includes(term),
      ),
    );
  }, [rows, search]);

  const expiredCount = rows.filter((row) => row.expired).length;
  const summary = `${rows.length} excluded ${rows.length === 1 ? "title" : "titles"}${
    expiredCount ? ` (${expiredCount} expired)` : ""
  }`;

  const renderRow = ({ item }: { item: ExclusionListRow }) => {
    const expiry = formatExpiry(item);
    const isBusy = busyId === item.id;
    const title = tidyCatalogueText(item.catalog_title);
    const author = tidyCatalogueText(item.catalog_author);

    return (
      <View style={[themedStyles.row, item.expired && themedStyles.rowExpired]}>
        <CoverThumbnail
          uri={
            serverlessUrl && title
              ? buildCoverUrl(serverlessUrl, item.barcode)
              : null
          }
          colours={colours}
        />
        <View style={themedStyles.rowText}>
          <Text
            style={[themedStyles.rowTitle, !title && themedStyles.muted]}
            numberOfLines={2}
          >
            {title || "Not found in catalogue"}
          </Text>
          {author ? (
            <Text style={themedStyles.rowDetail} numberOfLines={1}>
              {author}
            </Text>
          ) : null}
          <Text style={themedStyles.rowBarcode}>{item.barcode}</Text>
          <View style={themedStyles.badgeRow}>
            <Badge
              label={expiry.text}
              tone={expiry.tone}
              icon={expiry.icon}
              size="sm"
            />
            {item.item_library_code ? (
              <Badge
                label={item.item_library_code}
                tone="neutral"
                icon="location-outline"
                size="sm"
              />
            ) : null}
          </View>
        </View>
        <View style={themedStyles.rowActions}>
          {confirmRemoveId === item.id ? (
            <>
              <Text style={themedStyles.confirmText}>Remove?</Text>
              <Button
                label="Yes"
                variant="destructive"
                size="sm"
                onPress={() => void handleRemove(item)}
              />
              <Button
                label="Cancel"
                variant="ghost"
                size="sm"
                onPress={() => setConfirmRemoveId(null)}
              />
            </>
          ) : (
            <>
              <Button
                label="Change duration"
                variant="neutral"
                size="sm"
                disabled={isBusy}
                onPress={() => setDurationRow(item)}
              />
              <Button
                label="Remove"
                variant="neutral"
                size="sm"
                loading={isBusy}
                onPress={() => setConfirmRemoveId(item.id)}
              />
            </>
          )}
        </View>
      </View>
    );
  };

  const emptyNode = isLoading ? (
    <ActivityIndicator color={colours.primary} style={themedStyles.state} />
  ) : loadError ? (
    <View style={themedStyles.state}>
      <Text style={themedStyles.stateText}>
        Could not load excluded titles. {loadError}
      </Text>
      <Button
        label="Retry"
        variant="neutral"
        size="sm"
        onPress={() => void load("initial")}
      />
    </View>
  ) : (
    <View style={themedStyles.state}>
      <Text style={themedStyles.stateText}>
        {rows.length === 0
          ? "No excluded titles. Snooze a title from the Harvest screen."
          : "No excluded titles match your search."}
      </Text>
    </View>
  );

  return (
    <View style={themedStyles.container}>
      <View style={themedStyles.content}>
        <View style={themedStyles.header}>
          <View style={themedStyles.headerText}>
            <Text style={themedStyles.summary}>
              {isLoading || loadError ? "Excluded titles" : summary}
            </Text>
            <Text style={themedStyles.note}>
              Excluded titles are left out of cultivation and transfer results.
              This list is shared across your tenancy, so changes affect
              everyone.
            </Text>
          </View>
          <Button
            label="Refresh"
            icon="refresh"
            variant="neutral"
            size="sm"
            disabled={isLoading || isRefreshing}
            onPress={() => void load("refresh")}
          />
        </View>
        <TextInput
          style={themedStyles.search}
          value={search}
          onChangeText={setSearch}
          placeholder="Search title, author or barcode"
          placeholderTextColor={colours.textSecondary}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Search excluded titles"
        />
        <FlatList
          style={themedStyles.list}
          contentContainerStyle={themedStyles.listContent}
          data={isLoading || loadError ? [] : visibleRows}
          keyExtractor={(row) => String(row.id)}
          renderItem={renderRow}
          ListEmptyComponent={emptyNode}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => void load("refresh")}
              tintColor={colours.primary}
            />
          }
        />
      </View>

      {durationRow ? (
        <View style={themedStyles.pickerBackdrop}>
          <View style={themedStyles.pickerCard}>
            <Text style={themedStyles.pickerTitle}>
              Ignore this title for how long?
            </Text>
            <Text style={themedStyles.rowDetail} numberOfLines={2}>
              {durationRow.catalog_title || `Barcode ${durationRow.barcode}`}
            </Text>
            {EXCLUSION_DURATION_OPTIONS.map((option) => (
              <Button
                key={option.value}
                label={option.label}
                variant="neutral"
                size="sm"
                onPress={() => void handleChangeDuration(option.value)}
              />
            ))}
            <Button
              label="Cancel"
              variant="ghost"
              size="sm"
              onPress={() => setDurationRow(null)}
            />
          </View>
        </View>
      ) : null}

      <RefreshToast message={notice} />
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colours.background,
    },
    content: {
      flex: 1,
      width: "100%",
      maxWidth: 900,
      alignSelf: "center",
      padding: 12,
      gap: 10,
    },
    header: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 12,
    },
    headerText: {
      flex: 1,
    },
    summary: {
      fontSize: 18,
      fontWeight: "700",
      color: colours.text,
      marginBottom: 2,
    },
    note: {
      fontSize: 13,
      lineHeight: 18,
      color: colours.textSecondary,
    },
    search: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 10,
      backgroundColor: colours.panelBackground,
      color: colours.text,
      paddingHorizontal: 12,
      paddingVertical: 9,
      fontSize: 15,
    },
    list: {
      flex: 1,
    },
    listContent: {
      gap: 8,
      paddingBottom: 72,
    },
    row: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 14,
      padding: 12,
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 14,
      backgroundColor: colours.panelBackground,
    },
    rowText: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 200,
    },
    rowTitle: {
      fontSize: 15,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 2,
    },
    rowDetail: {
      fontSize: 13,
      lineHeight: 18,
      color: colours.textSecondary,
    },
    rowBarcode: {
      fontSize: 12,
      lineHeight: 17,
      color: colours.textSecondary,
      fontVariant: ["tabular-nums"],
    },
    badgeRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6,
      marginTop: 8,
    },
    rowExpired: {
      opacity: 0.7,
    },
    muted: {
      color: colours.textSecondary,
      fontStyle: "italic",
      fontWeight: "400",
    },
    rowActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    confirmText: {
      fontSize: 13,
      fontWeight: "600",
      color: colours.text,
    },
    state: {
      alignItems: "center",
      gap: 12,
      paddingVertical: 40,
      paddingHorizontal: 16,
    },
    stateText: {
      fontSize: 14,
      lineHeight: 20,
      textAlign: "center",
      color: colours.textSecondary,
    },
    pickerBackdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "center",
      alignItems: "center",
      padding: 16,
      zIndex: 10,
    },
    pickerCard: {
      width: "100%",
      maxWidth: 320,
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 1,
      borderRadius: 16,
      padding: 16,
      gap: 8,
    },
    pickerTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colours.text,
    },
  });

export default ExcludedTitlesScreen;
