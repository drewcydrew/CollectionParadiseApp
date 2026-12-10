import { ChartSection, ChartData } from "../../types/types";
import { lightColours } from "../../styles/colours";

export interface PieChartProps {
  chartSection: ChartSection;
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

export interface PieChartItem {
  name: string;
  value: number;
  color: string;
  percentage: number;
  chartData: ChartData;
  overallTotalValue?: number;
  selectedTotalValue?: number;
}

/**
 * Prepare raw ChartData items into PieChartItems ready for rendering.
 * Shared between the native and web PieChart implementations.
 * Percentages are computed here; angle calculation is left to the native renderer.
 */
export function preparePieChartData(
  chartSection: ChartSection,
  displayMode: NonNullable<PieChartProps["displayMode"]>,
  valueType: NonNullable<PieChartProps["valueType"]>,
  colours: typeof lightColours,
): PieChartItem[] {
  // Pre-compute cross-item totals needed for relative use calculation
  const totalItemsAll = chartSection.itemsByCategory.reduce(
    (sum, item) => sum + (item.count || 0),
    0,
  );
  const totalCheckoutsAll = chartSection.itemsByCategory.reduce(
    (sum, item) => sum + (item.totalCharges || 0),
    0,
  );

  const rawItems = chartSection.itemsByCategory.map((item) => {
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
      displayValue = valueType === "total" ? totalCheckouts : checkoutsPerItem;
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
      name: item.category,
      value: displayValue,
      color: item.color || getDefaultColor(item.category, colours),
      chartData: item,
    };
  });

  const total = rawItems.reduce((sum, item) => sum + item.value, 0);
  return rawItems.map((item) => ({
    ...item,
    percentage: total > 0 ? (item.value / total) * 100 : 0,
  }));
}

/**
 * Format a pie slice value for display based on current displayMode/valueType.
 */
export function formatPieValue(
  value: number,
  displayMode: NonNullable<PieChartProps["displayMode"]>,
  valueType: NonNullable<PieChartProps["valueType"]>,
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
 * Fallback color generator — uses theme graph colours with a hash of the category name.
 */
function getDefaultColor(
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
