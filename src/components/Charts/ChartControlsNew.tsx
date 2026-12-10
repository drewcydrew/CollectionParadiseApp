import React from "react";
import Panel from "../Panel";
import ChartControls from "./ChartControls";
import type {
  AnalyzeChartVisibilityConfig,
  AnalyzeDisplayVisibilityConfig,
  ChartType,
  TopTitlesMonths,
} from "./ChartControlsShared";
import { ChartSection } from "../../types/types";

interface HarvestChartControlsProps {
  // Section selection
  sections: ChartSection[];
  activeSectionIndex: number;
  onSectionChange: (index: number) => void;

  // Chart controls
  dataType: string;
  onDataTypeChange: (type: string) => void;
  chartType: ChartType;
  onChartTypeChange: (type: ChartType) => void;
  loadedDataTypes?: string[];

  // Top Titles timeframe
  topTitlesMonths?: TopTitlesMonths;
  onTopTitlesMonthsChange?: (months: TopTitlesMonths) => void;

  // Display controls
  displayMode:
    | "items"
    | "checkouts"
    | "price"
    | "onLoanPercent"
    | "pricePerCheckout"
    | "relativeUse";
  onDisplayModeChange: (
    mode:
      | "items"
      | "checkouts"
      | "price"
      | "onLoanPercent"
      | "pricePerCheckout"
      | "relativeUse",
  ) => void;
  valueType: "total" | "average";
  onValueTypeChange: (type: "total" | "average") => void;

  // Scatter chart size controls (X/Y axis moved to separate panel)
  scatterSizeMode:
    "onLoanPercent" | "items" | "checkouts" | "price" | "pricePerCheckout";
  onScatterSizeModeChange: (
    mode:
      "onLoanPercent" | "items" | "checkouts" | "price" | "pricePerCheckout",
  ) => void;
  scatterSizeValueType: "total" | "average";
  onScatterSizeValueTypeChange: (type: "total" | "average") => void;

  // Status counts
  availableCount: number;
  onLoanCount: number;
  notAvailableCount: number;
  missingCount: number;
  originalAvailableCount?: number;
  originalOnLoanCount?: number;
  originalNotAvailableCount?: number;
  originalMissingCount?: number;
  analyzeDisplayVisibility?: AnalyzeDisplayVisibilityConfig;
  analyzeChartVisibility?: AnalyzeChartVisibilityConfig;
}

const HarvestChartControls: React.FC<HarvestChartControlsProps> = ({
  sections,
  activeSectionIndex,
  onSectionChange,
  dataType,
  onDataTypeChange,
  chartType,
  onChartTypeChange,
  loadedDataTypes = [],
  topTitlesMonths,
  onTopTitlesMonthsChange,

  displayMode,
  onDisplayModeChange,
  valueType,
  onValueTypeChange,
  scatterSizeMode,
  onScatterSizeModeChange,
  scatterSizeValueType,
  onScatterSizeValueTypeChange,
  availableCount,
  onLoanCount,
  notAvailableCount,
  missingCount,
  originalAvailableCount,
  originalOnLoanCount,
  originalNotAvailableCount,
  originalMissingCount,
  analyzeDisplayVisibility,
  analyzeChartVisibility,
}) => {
  // Get available data types from sections
  const availableDataTypes = sections.map(
    (section, index) => section.title || `Chart ${index + 1}`,
  );

  return (
    <Panel style={{ padding: 12 }}>
      <ChartControls
        dataType={dataType}
        onDataTypeChange={onDataTypeChange}
        availableDataTypes={availableDataTypes}
        loadedDataTypes={loadedDataTypes}
        topTitlesMonths={topTitlesMonths}
        onTopTitlesMonthsChange={onTopTitlesMonthsChange}
        chartType={chartType}
        onChartTypeChange={onChartTypeChange}
        displayMode={displayMode}
        onDisplayModeChange={onDisplayModeChange}
        valueType={valueType}
        onValueTypeChange={onValueTypeChange}
        // Scatter chart X/Y axis props removed - now handled by ScatterAxisControls
        scatterXAxisMode={"items"}
        onScatterXAxisModeChange={() => {}}
        scatterYAxisMode={"items"}
        onScatterYAxisModeChange={() => {}}
        scatterXValueType={"total"}
        onScatterXValueTypeChange={() => {}}
        scatterYValueType={"total"}
        onScatterYValueTypeChange={() => {}}
        scatterSizeMode={scatterSizeMode}
        onScatterSizeModeChange={onScatterSizeModeChange}
        scatterSizeValueType={scatterSizeValueType}
        onScatterSizeValueTypeChange={onScatterSizeValueTypeChange}
        availableCount={availableCount}
        onLoanCount={onLoanCount}
        notAvailableCount={notAvailableCount}
        missingCount={missingCount}
        originalAvailableCount={originalAvailableCount}
        originalOnLoanCount={originalOnLoanCount}
        originalNotAvailableCount={originalNotAvailableCount}
        originalMissingCount={originalMissingCount}
        analyzeDisplayVisibility={analyzeDisplayVisibility}
        analyzeChartVisibility={analyzeChartVisibility}
      />
    </Panel>
  );
};

export default HarvestChartControls;
