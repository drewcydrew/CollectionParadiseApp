import React, { useMemo } from "react";
import {
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Book } from "../../types/types";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";

interface HarvestScorecardProps {
  books: Book[];
  cropName?: string;
}

interface ScorecardMetrics {
  totalCheckouts: number | null;
  checkoutItems: number;
  totalListedValue: number | null;
  pricedItems: number;
  onLoanItems: number | null;
  statusItems: number;
  mostPopularTitle: string | null;
  mostPopularTitleCheckouts: number;
}

const parseNonNegativeNumber = (value: unknown): number | null => {
  if (value == null) return null;

  const parsed =
    typeof value === "number"
      ? value
      : Number.parseFloat(String(value).replace(/[^\d.-]/g, ""));

  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
};

const getBookCheckouts = (book: Book): number | null => {
  const primary = parseNonNegativeNumber(book.humeLibraryData?.total_charges);
  if (primary !== null && primary > 0) return primary;

  const legacy = parseNonNegativeNumber(
    book.humeLibraryData?.item_legacy_total_charges,
  );
  return legacy ?? primary;
};

const getBookPrice = (book: Book): number | null => {
  const prices = [
    book.humeLibraryData?.item_price,
    book.humeLibraryData?.price,
    book.humeLibraryData?.cost,
  ];

  for (const price of prices) {
    const parsed = parseNonNegativeNumber(price);
    if (parsed !== null && parsed > 0) return parsed;
  }

  return null;
};

const getBookTitle = (book: Book): string =>
  book.Title?.trim() || book.humeLibraryData?.catalog_title?.trim() || "";

const calculateMetrics = (books: Book[]): ScorecardMetrics => {
  let totalCheckouts = 0;
  let checkoutItems = 0;
  let totalListedValue = 0;
  let pricedItems = 0;
  let onLoanItems = 0;
  let statusItems = 0;
  const titleCheckouts = new Map<string, { title: string; checkouts: number }>();

  books.forEach((book) => {
    const checkouts = getBookCheckouts(book);
    if (checkouts !== null) {
      totalCheckouts += checkouts;
      checkoutItems += 1;

      const title = getBookTitle(book);
      if (title) {
        const key = title.toLocaleLowerCase();
        const existing = titleCheckouts.get(key);
        titleCheckouts.set(key, {
          title: existing?.title ?? title,
          checkouts: (existing?.checkouts ?? 0) + checkouts,
        });
      }
    }

    const price = getBookPrice(book);
    if (price !== null) {
      totalListedValue += price;
      pricedItems += 1;
    }

    const status = book.humeLibraryData?.item_status?.trim();
    if (status) {
      statusItems += 1;
      if (status.toLowerCase().includes("loan")) onLoanItems += 1;
    }
  });

  const mostPopularTitle = [...titleCheckouts.values()]
    .filter((entry) => entry.checkouts > 0)
    .sort(
      (left, right) =>
        right.checkouts - left.checkouts ||
        left.title.localeCompare(right.title),
    )[0];

  return {
    totalCheckouts: checkoutItems > 0 ? totalCheckouts : null,
    checkoutItems,
    totalListedValue: pricedItems > 0 ? totalListedValue : null,
    pricedItems,
    onLoanItems: statusItems > 0 ? onLoanItems : null,
    statusItems,
    mostPopularTitle: mostPopularTitle?.title ?? null,
    mostPopularTitleCheckouts: mostPopularTitle?.checkouts ?? 0,
  };
};

const formatCount = (value: number): string =>
  new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(value);

const formatCurrency = (value: number): string =>
  new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: "AUD",
    maximumFractionDigits: 0,
  }).format(value);

const HarvestScorecard: React.FC<HarvestScorecardProps> = ({
  books,
  cropName,
}) => {
  const { width } = useWindowDimensions();
  const isWide = width >= 700;
  const { colours } = useTheme();
  const themedStyles = styles(colours, isWide);
  const metrics = useMemo(() => calculateMetrics(books), [books]);

  const cards = [
    {
      label: "Items",
      value: formatCount(books.length),
      detail: "in this crop",
      icon: "library-outline" as const,
      accent: colours.primary,
    },
    {
      label: "Recorded checkouts",
      value:
        metrics.totalCheckouts === null
          ? "—"
          : formatCount(metrics.totalCheckouts),
      detail:
        metrics.totalCheckouts === null
          ? "No checkout data available"
          : `From ${formatCount(metrics.checkoutItems)} of ${formatCount(books.length)} items`,
      icon: "repeat-outline" as const,
      accent: colours.secondary,
    },
    {
      label: "Estimated listed value (AUD)",
      value:
        metrics.totalListedValue === null
          ? "—"
          : formatCurrency(metrics.totalListedValue),
      detail:
        metrics.totalListedValue === null
          ? "No item prices available"
          : `Known for ${formatCount(metrics.pricedItems)} of ${formatCount(books.length)} items`,
      icon: "cash-outline" as const,
      accent: colours.warning,
    },
    {
      label: "Currently on loan",
      value:
        metrics.onLoanItems === null
          ? "—"
          : formatCount(metrics.onLoanItems),
      detail:
        metrics.onLoanItems === null
          ? "No item status data available"
          : `Status available for ${formatCount(metrics.statusItems)} of ${formatCount(books.length)} items`,
      icon: "book-outline" as const,
      accent: colours.textSecondary,
    },
  ];

  return (
    <View style={themedStyles.container}>
      <Text style={themedStyles.eyebrow}>CROP SCORECARD</Text>
      {cropName ? (
        <Text style={themedStyles.heading} numberOfLines={2}>
          {cropName}
        </Text>
      ) : null}
      <Text style={themedStyles.description}>
        A snapshot of every item in this crop; search and filters do not change
        these totals.
      </Text>

      {books.length === 0 ? (
        <View style={themedStyles.emptyCard}>
          <Ionicons
            name="leaf-outline"
            size={28}
            color={colours.idleText}
          />
          <Text style={themedStyles.emptyTitle}>No items in this crop yet</Text>
          <Text style={themedStyles.emptyText}>
            Add items to see crop totals and checkout activity.
          </Text>
        </View>
      ) : (
        <>
          <View style={themedStyles.metricsGrid}>
            {cards.map((card) => (
              <View key={card.label} style={themedStyles.metricCard}>
                <View
                  style={[
                    themedStyles.iconContainer,
                    { backgroundColor: `${card.accent}20` },
                  ]}
                >
                  <Ionicons
                    name={card.icon}
                    size={20}
                    color={card.accent}
                  />
                </View>
                <Text style={themedStyles.metricLabel}>{card.label}</Text>
                <Text style={themedStyles.metricValue} numberOfLines={1}>
                  {card.value}
                </Text>
                <Text style={themedStyles.metricDetail}>{card.detail}</Text>
              </View>
            ))}
          </View>

          <View style={themedStyles.popularCard}>
            <View style={themedStyles.popularIconContainer}>
              <Ionicons
                name="flame-outline"
                size={22}
                color={colours.primary}
              />
            </View>
            <View style={themedStyles.popularTextContainer}>
              <Text style={themedStyles.metricLabel}>Most checked-out title</Text>
              <Text style={themedStyles.popularTitle} numberOfLines={2}>
                {metrics.mostPopularTitle ?? "No checkout leader yet"}
              </Text>
              <Text style={themedStyles.metricDetail}>
                {metrics.mostPopularTitle
                  ? `${formatCount(metrics.mostPopularTitleCheckouts)} recorded checkouts across matching copies`
                  : "Checkout history is not available for any title"}
              </Text>
            </View>
          </View>
        </>
      )}
    </View>
  );
};

const styles = (colours: typeof lightColours, isWide: boolean) =>
  StyleSheet.create({
    container: {
      alignSelf: "center",
      width: "100%",
      maxWidth: 1100,
      paddingHorizontal: 16,
      paddingVertical: 20,
    },
    eyebrow: {
      color: colours.primary,
      fontSize: 12,
      fontWeight: "700",
      letterSpacing: 1.2,
    },
    heading: {
      color: colours.text,
      fontSize: 26,
      fontWeight: "700",
      marginTop: 4,
    },
    description: {
      color: colours.idleText,
      fontSize: 14,
      marginTop: 6,
      marginBottom: 20,
    },
    metricsGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12,
    },
    metricCard: {
      flexBasis: isWide ? "48%" : "100%",
      flexGrow: 1,
      minWidth: isWide ? 280 : undefined,
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderRadius: 14,
      borderWidth: 1,
      padding: 16,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.08,
            shadowRadius: 5,
            elevation: 2,
          }
        : {}),
    },
    iconContainer: {
      width: 38,
      height: 38,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 12,
      marginBottom: 12,
    },
    metricLabel: {
      color: colours.idleText,
      fontSize: 13,
      fontWeight: "600",
    },
    metricValue: {
      color: colours.text,
      fontSize: 28,
      fontWeight: "700",
      marginTop: 4,
    },
    metricDetail: {
      color: colours.idleText,
      fontSize: 12,
      lineHeight: 18,
      marginTop: 4,
    },
    popularCard: {
      alignItems: "flex-start",
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderRadius: 14,
      borderWidth: 1,
      flexDirection: "row",
      gap: 14,
      marginTop: 12,
      padding: 18,
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.08,
            shadowRadius: 5,
            elevation: 2,
          }
        : {}),
    },
    popularIconContainer: {
      alignItems: "center",
      backgroundColor: `${colours.primary}20`,
      borderRadius: 12,
      height: 42,
      justifyContent: "center",
      width: 42,
    },
    popularTextContainer: {
      flex: 1,
    },
    popularTitle: {
      color: colours.text,
      fontSize: 20,
      fontWeight: "700",
      marginTop: 4,
    },
    emptyCard: {
      alignItems: "center",
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderRadius: 14,
      borderWidth: 1,
      padding: 28,
    },
    emptyTitle: {
      color: colours.text,
      fontSize: 17,
      fontWeight: "600",
      marginTop: 12,
    },
    emptyText: {
      color: colours.idleText,
      fontSize: 13,
      marginTop: 6,
      textAlign: "center",
    },
  });

export default React.memo(HarvestScorecard);
