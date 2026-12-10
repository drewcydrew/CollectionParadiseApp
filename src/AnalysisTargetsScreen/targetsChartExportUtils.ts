import { TargetsChartType } from "../api/targetsCharts";

export type TargetsChartExportRow = {
  code: string;
  matchingItems: number;
  totalItems: number;
  percentage: number;
  thresholdValue: number | null;
  metricValue: number | null;
};

export type TargetsChartExportPairRow = {
  libraryCode: string;
  collectionCode: string;
  matchingItems: number;
  totalItems: number;
  percentage: number;
  thresholdValue: number | null;
  metricValue: number | null;
};

export interface TargetsChartExportSnapshot {
  chartType?: TargetsChartType;
  title: string;
  subtitle?: string;
  higherIsBetter: boolean;
  selectedLibraryCodes: string[];
  selectedCollectionCodes: string[];
  overall: {
    matchingItems: number;
    totalItems: number;
    percentage: number;
    thresholdValue: number | null;
    metricValue: number | null;
  };
  header: {
    targetAverage: number | null;
    metricAverage: number | null;
  };
  libraries: TargetsChartExportRow[];
  collections: TargetsChartExportRow[];
  pairRows: TargetsChartExportPairRow[];
}

const isLifetimeTurnoverChart = (chartType?: TargetsChartType): boolean =>
  chartType === "lifetimeturnover";

const isAnnualTurnoverChart = (chartType?: TargetsChartType): boolean =>
  chartType === "annualturnover";

const isTurnoverChart = (chartType?: TargetsChartType): boolean =>
  isLifetimeTurnoverChart(chartType) || isAnnualTurnoverChart(chartType);

const isPercentOnLoanChart = (chartType?: TargetsChartType): boolean =>
  chartType === "percentonloan";

const isRelativeUseChart = (chartType?: TargetsChartType): boolean =>
  chartType === "relativeuse";

const isShelfFillChart = (chartType?: TargetsChartType): boolean =>
  chartType === "shelffill";

const isMatchingChart = (chartType?: TargetsChartType): boolean =>
  chartType === "grubby" ||
  chartType === "dead" ||
  chartType === "doa" ||
  chartType === "age";

const formatRaw = (value: number | null): string =>
  value == null || !Number.isFinite(value) ? "" : value.toFixed(2);

const formatCountValue = (
  value: number,
  chartType?: TargetsChartType,
): string =>
  isShelfFillChart(chartType) ? value.toFixed(1) : value.toLocaleString();

export const formatValue = (
  value: number,
  chartType?: TargetsChartType,
): string => {
  if (isLifetimeTurnoverChart(chartType) || isRelativeUseChart(chartType)) {
    return `${value.toFixed(2)}x`;
  }
  if (isAnnualTurnoverChart(chartType)) {
    return value.toFixed(2);
  }
  return `${value.toFixed(2)}%`;
};

export const formatThreshold = (
  thresholdValue: number | null,
  chartType?: TargetsChartType,
  higherIsBetter = false,
): string => {
  if (thresholdValue == null) return "No target";

  const op = higherIsBetter ? ">=" : "<=";
  if (isLifetimeTurnoverChart(chartType) || isRelativeUseChart(chartType)) {
    return `Target ${op} ${thresholdValue.toFixed(2)}x`;
  }
  if (isAnnualTurnoverChart(chartType)) {
    return `Target ${op} ${thresholdValue.toFixed(2)} annual`;
  }
  return `Target ${op} ${thresholdValue.toFixed(2)}%`;
};

export const formatMetric = (
  metricValue: number | null,
  chartType?: TargetsChartType,
): string => {
  if (metricValue == null) return "Metric: -";

  if (chartType === "grubby") {
    return `Metric >= ${metricValue.toFixed(2)} checkouts`;
  }
  if (chartType === "dead") {
    return `Metric >= ${metricValue.toFixed(2)} months inactive`;
  }
  if (chartType === "doa" || chartType === "age") {
    return `Metric >= ${metricValue.toFixed(2)} months old`;
  }
  if (chartType === "relativeuse") {
    return `Metric = ${metricValue.toFixed(2)}x library average`;
  }

  return "";
};

const csvEscape = (value: string | number): string => {
  const str = String(value);
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
};

const getCountLabel = (chartType?: TargetsChartType): string => {
  if (isLifetimeTurnoverChart(chartType)) {
    return "checkouts / items";
  }
  if (isAnnualTurnoverChart(chartType)) {
    return "checkouts / days";
  }
  if (isPercentOnLoanChart(chartType)) {
    return "on loan / items";
  }
  if (isRelativeUseChart(chartType)) {
    return "relative use ratio";
  }
  if (isShelfFillChart(chartType)) {
    return "metres filled / metres capacity";
  }
  return "matching / items";
};

const computeAggregateValue = (
  matchingItems: number,
  totalItems: number,
  chartType?: TargetsChartType,
): number => {
  if (isAnnualTurnoverChart(chartType)) {
    return totalItems > 0 ? (matchingItems / totalItems) * 365 : 0;
  }
  if (isRelativeUseChart(chartType)) {
    return 1;
  }
  if (totalItems <= 0) return 0;
  return isLifetimeTurnoverChart(chartType)
    ? matchingItems / totalItems
    : (matchingItems / totalItems) * 100;
};

export const buildTargetsChartCsv = (
  snapshot: TargetsChartExportSnapshot,
): string => {
  const rows: string[] = [];
  const chartType = snapshot.chartType;
  const pairRows = snapshot.pairRows ?? [];

  const aggregateMatchingItems = pairRows.reduce(
    (sum, row) => sum + row.matchingItems,
    0,
  );
  const aggregateTotalItems = pairRows.reduce(
    (sum, row) => sum + row.totalItems,
    0,
  );
  const aggregateValue = computeAggregateValue(
    aggregateMatchingItems,
    aggregateTotalItems,
    chartType,
  );

  rows.push(
    csvEscape(
      `${snapshot.title}${snapshot.subtitle ? ` - ${snapshot.subtitle}` : ""}`,
    ),
  );
  rows.push(
    csvEscape(
      `Overall: ${formatCountValue(aggregateMatchingItems, chartType)} / ${formatCountValue(aggregateTotalItems, chartType)} (${formatValue(aggregateValue, chartType)})`,
    ),
  );
  rows.push(csvEscape(`Counts are shown as ${getCountLabel(chartType)}.`));
  if (isMatchingChart(chartType)) {
    rows.push(csvEscape(formatMetric(snapshot.header.metricAverage, chartType)));
  }
  rows.push("");
  rows.push(
    [
      "Library",
      "Collection",
      "Numerator",
      "Denominator",
      "Display Value",
      "Value Raw",
      "Target",
      "Target Raw",
      "Metric",
      "Metric Raw",
    ]
      .map(csvEscape)
      .join(","),
  );

  for (const row of pairRows) {
    rows.push(
      [
        row.libraryCode,
        row.collectionCode,
        formatCountValue(row.matchingItems, chartType),
        formatCountValue(row.totalItems, chartType),
        formatValue(row.percentage, chartType),
        row.percentage.toFixed(3),
        formatThreshold(row.thresholdValue, chartType, snapshot.higherIsBetter),
        formatRaw(row.thresholdValue),
        formatMetric(row.metricValue, chartType),
        formatRaw(row.metricValue),
      ]
        .map(csvEscape)
        .join(","),
    );
  }

  return rows.join("\r\n");
};
