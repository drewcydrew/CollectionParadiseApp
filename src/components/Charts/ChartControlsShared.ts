import {
  MergedAxisMode,
  MergedDisplayMode,
  MergedSizeMode,
  createMergedAxisMode,
  createMergedDisplayMode,
  createMergedSizeMode,
  parseMergedAxisMode,
  parseMergedDisplayMode,
  parseMergedSizeMode,
} from "../../types/types";

export type ChartType =
  | "pie"
  | "bar"
  | "stacked"
  | "scatter"
  | "activity"
  | "checkouts"
  | "monthly"
  | "activityCheckouts"
  | "checkoutOverTime"
  | "table";

export type DataType = string;

// Top Titles and Top Authors are the data types with a timeframe; `months` is a positive whole number or "all".
// The `topTitles*` names are kept for both types, which share the same timeframe state.
export const TOP_TITLES_DATA_TYPE = "Top Titles";
export const TOP_AUTHORS_DATA_TYPE = "Top Authors";
export const TIMEFRAME_DATA_TYPES: DataType[] = [
  TOP_TITLES_DATA_TYPE,
  TOP_AUTHORS_DATA_TYPE,
];
export type TopTitlesMonths = number | "all";
export const DEFAULT_TOP_TITLES_MONTHS: TopTitlesMonths = 12;
export const TOP_TITLES_TIMEFRAME_OPTIONS: {
  value: TopTitlesMonths;
  label: string;
}[] = [
  { value: 3, label: "3 mo" },
  { value: 6, label: "6 mo" },
  { value: 12, label: "12 mo" },
  { value: 24, label: "24 mo" },
  { value: "all", label: "All time" },
];

export interface AnalyzeDisplayVisibilityConfig {
  onLoanPercent: boolean;
  relativeUse: boolean;
  items: boolean;
  checkouts: boolean;
  price: boolean;
  pricePerCheckout: boolean;
}

export interface AnalyzeChartVisibilityConfig {
  pie: boolean;
  bar: boolean;
  stacked: boolean;
  timeline: boolean;
  history: boolean;
  plot: boolean;
  table: boolean;
}

export interface ChartControlsProps {
  dataType: DataType;
  onDataTypeChange: (type: DataType) => void;
  topTitlesMonths?: TopTitlesMonths;
  onTopTitlesMonthsChange?: (months: TopTitlesMonths) => void;
  availableDataTypes?: DataType[];
  loadedDataTypes?: DataType[];
  chartType: ChartType;
  onChartTypeChange: (type: ChartType) => void;
  displayMode:
    | "checkouts"
    | "items"
    | "price"
    | "onLoanPercent"
    | "pricePerCheckout"
    | "relativeUse";
  onDisplayModeChange: (
    mode:
      | "checkouts"
      | "items"
      | "price"
      | "onLoanPercent"
      | "pricePerCheckout"
      | "relativeUse",
  ) => void;
  valueType: "total" | "average";
  onValueTypeChange: (type: "total" | "average") => void;
  scatterXAxisMode: "checkouts" | "items" | "price";
  onScatterXAxisModeChange: (mode: "checkouts" | "items" | "price") => void;
  scatterYAxisMode: "checkouts" | "items" | "price";
  onScatterYAxisModeChange: (mode: "checkouts" | "items" | "price") => void;
  scatterXValueType: "total" | "average";
  onScatterXValueTypeChange: (type: "total" | "average") => void;
  scatterYValueType: "total" | "average";
  onScatterYValueTypeChange: (type: "total" | "average") => void;
  scatterSizeMode:
    | "onLoanPercent"
    | "items"
    | "checkouts"
    | "price"
    | "pricePerCheckout";
  onScatterSizeModeChange: (
    mode:
      | "onLoanPercent"
      | "items"
      | "checkouts"
      | "price"
      | "pricePerCheckout",
  ) => void;
  scatterSizeValueType: "total" | "average";
  onScatterSizeValueTypeChange: (type: "total" | "average") => void;
  availableCount?: number;
  onLoanCount?: number;
  notAvailableCount?: number;
  missingCount?: number;
  originalAvailableCount?: number;
  originalOnLoanCount?: number;
  originalNotAvailableCount?: number;
  originalMissingCount?: number;
  analyzeDisplayVisibility?: AnalyzeDisplayVisibilityConfig;
  analyzeChartVisibility?: AnalyzeChartVisibilityConfig;
}

export {
  MergedAxisMode,
  MergedDisplayMode,
  MergedSizeMode,
  createMergedAxisMode,
  createMergedDisplayMode,
  createMergedSizeMode,
  parseMergedAxisMode,
  parseMergedDisplayMode,
  parseMergedSizeMode,
};
