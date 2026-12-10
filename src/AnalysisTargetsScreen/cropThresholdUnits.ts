import { formatMonthYear, monthsAgoToDate } from "../CultivateScreen/ageDateUtils";

export type ThresholdDisplayMode = "months" | "years" | "date";

/** Thresholds are always stored in months. Years divides by 12 (rounding down, as CultivateFilter does); date keeps months. */
export const toDisplayValue = (months: number, mode: ThresholdDisplayMode): number =>
  mode === "years" ? Math.floor(months / 12) : months;

export const fromDisplayValue = (value: number, mode: ThresholdDisplayMode): number =>
  mode === "years" ? Math.max(0, Math.round(value)) * 12 : Math.max(0, Math.round(value));

/** Only the time-based metrics (age, dead, doa) offer months / years / date. */
export const unitForMode = (unit: string, mode: ThresholdDisplayMode): string => {
  if (mode === "years") return unit.replace("months", "years");
  return unit;
};

/** Sums a [months, count][] distribution into [years, count][] for the years-mode bar chart. */
export const groupDistributionByYear = (data: [number, number][]): [number, number][] => {
  const yearMap = new Map<number, number>();
  for (const [months, count] of data) {
    const year = Math.floor(months / 12);
    yearMap.set(year, (yearMap.get(year) ?? 0) + count);
  }
  return Array.from(yearMap.entries()).sort(([a], [b]) => a - b);
};

export const formatThresholdDate = (months: number, now: Date): string =>
  formatMonthYear(monthsAgoToDate(months, now));
