import { ChartSection, ChartData } from "../../types/types";
import { lightColours } from "../../styles/colours";

export interface BarChartProps {
  chartSection?: ChartSection | null;
  displayMode?:
    | "checkouts"
    | "items"
    | "price"
    | "onLoanPercent"
    | "pricePerCheckout"
    | "relativeUse";
  valueType?: "total" | "average";
  overallTotalValue?: number;
  selectedTotalValue?: number;
}

export interface BarChartItem {
  category: string;
  totalCheckouts: number;
  totalItems: number;
  totalPrice: number;
  averagePrice: number;
  onLoanPercent: number;
  displayValue: number;
  color: string;
  checkoutsPerItem: number;
  chartData: ChartData;
}

export type DisplayMode = BarChartProps["displayMode"];
export type ValueType = BarChartProps["valueType"];

/**
 * Prepare raw ChartData items into BarChartItems ready for rendering.
 * Shared between the native and web BarChart implementations.
 */
export function prepareBarChartData(
  chartSection: ChartSection,
  displayMode: NonNullable<DisplayMode>,
  valueType: NonNullable<ValueType>,
  colours: typeof lightColours,
): BarChartItem[] {
  const filteredItems = chartSection.itemsByCategory.filter(
    (item) => item && typeof item.category === "string",
  );

  // Pre-compute cross-item totals needed for relative use calculation
  const totalItemsAll = filteredItems.reduce(
    (sum, item) => sum + (item.count || 0),
    0,
  );
  const totalCheckoutsAll = filteredItems.reduce(
    (sum, item) => sum + (item.totalCharges || 0),
    0,
  );

  return filteredItems.map((item) => {
    const totalItems = item.count || 0;
    const totalCheckouts = item.totalCharges || 0;
    const totalPrice = item.totalPrice || 0;
    const averagePrice = item.averagePrice || 0;
    const checkoutsPerItem = totalItems > 0 ? totalCheckouts / totalItems : 0;
    const pricePerCheckout =
      totalCheckouts > 0 ? totalPrice / totalCheckouts : 0;
    const onLoan = item.onLoan || 0;
    const onLoanPercent = totalItems > 0 ? (onLoan / totalItems) * 100 : 0;
    const relativeUse =
      totalItems > 0 && totalItemsAll > 0 && totalCheckoutsAll > 0
        ? (totalCheckouts / totalCheckoutsAll) / (totalItems / totalItemsAll)
        : 0;

    let displayValue = 0;
    if (displayMode === "items") {
      displayValue = totalItems;
    } else if (displayMode === "checkouts") {
      displayValue =
        valueType === "total" ? totalCheckouts : checkoutsPerItem;
    } else if (displayMode === "price") {
      displayValue = valueType === "total" ? totalPrice : averagePrice;
    } else if (displayMode === "onLoanPercent") {
      displayValue = onLoanPercent;
    } else if (displayMode === "pricePerCheckout") {
      displayValue = pricePerCheckout;
    } else if (displayMode === "relativeUse") {
      displayValue = relativeUse;
    }

    return {
      category: item.category,
      totalCheckouts,
      totalItems,
      totalPrice,
      averagePrice,
      onLoanPercent,
      displayValue,
      color: item.color || getDefaultColor(item.category, colours),
      checkoutsPerItem,
      chartData: item,
    };
  });
}

/**
 * Format a bar value for display based on current displayMode/valueType.
 */
export function formatBarValue(
  value: number,
  displayMode: NonNullable<DisplayMode>,
  valueType: NonNullable<ValueType>,
): string {
  if (displayMode === "price" || displayMode === "pricePerCheckout") {
    return `$${value.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  if (displayMode === "onLoanPercent") {
    return `${value.toFixed(1)}%`;
  }
  if (displayMode === "relativeUse") {
    return value.toFixed(2);
  }
  if (displayMode === "checkouts" && valueType === "average") {
    return value.toFixed(2);
  }
  return Math.round(value).toLocaleString();
}

/**
 * Get a human-readable axis label for the current display mode.
 */
export function getBarAxisLabel(
  displayMode: NonNullable<DisplayMode>,
  valueType: NonNullable<ValueType>,
): string {
  if (displayMode === "onLoanPercent") return "On-Loan Percentage";
  if (displayMode === "pricePerCheckout") return "Total Price per Checkout";
  if (displayMode === "relativeUse") return "Relative Use (ratio)";
  const modeLabels: Record<string, string> = {
    items: "Items",
    checkouts: "Checkouts",
    price: "Price",
  };
  const typePrefix = valueType === "total" ? "Total" : "Average";
  return `${typePrefix} ${modeLabels[displayMode] ?? displayMode}`;
}

/**
 * Fallback color generator — uses theme graph colours with a hash of the category name.
 */
export function getDefaultColor(
  category: string,
  colours: typeof lightColours,
): string {
  const palette = [
    colours.graph1,
    colours.graph2,
    colours.graph3,
    colours.graph4,
    colours.graph5,
    colours.graph6,
    colours.graph7,
    colours.graph8,
    colours.graph9,
    colours.graph10,
  ];
  const hash = category
    .split("")
    .reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return palette[hash % palette.length];
}
