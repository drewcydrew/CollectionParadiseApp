/**
 * Pure helpers for displaying month-based weeding slider values.
 *
 * Filter values are stored as whole months (months ago / months old). These
 * helpers only change how they are displayed: as a duration, or as a rough
 * calendar date relative to `now`.
 */

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Formats a month count as a duration, e.g. 60 -> "5 years", 14 -> "1 year 2 months". */
export function formatMonthsDuration(months: number): string {
  const years = Math.floor(months / 12);
  const remainder = months % 12;
  if (years === 0) return plural(remainder, "month");
  if (remainder === 0) return plural(years, "year");
  return `${plural(years, "year")} ${plural(remainder, "month")}`;
}

/** Returns the first day of the month that is `monthsAgo` months before `now`. */
export function monthsAgoToDate(monthsAgo: number, now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1);
}

/** Formats a date as "Jan 2024". */
export function formatMonthYear(date: Date): string {
  return `${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`;
}

/**
 * Builds a date-based label for a min/max months range.
 * Min is the older bound (more months ago) and max is the newer bound, so
 * "Older than" uses the min and "Newer than" uses the max.
 * Pass `maxMonths` as 0 when there is no upper bound.
 */
export function buildAgeDateLabel(
  prefix: string,
  anyLabel: string,
  minMonths: number,
  maxMonths: number,
  now: Date,
): string {
  const hasMin = minMonths > 0;
  const hasMax = maxMonths > 0 && maxMonths !== minMonths;
  const dateFor = (months: number) => formatMonthYear(monthsAgoToDate(months, now));

  if (!hasMin && !hasMax) return anyLabel;
  if (hasMin && hasMax) {
    return `${prefix}Between ${dateFor(maxMonths)} and ${dateFor(minMonths)}`;
  }
  if (hasMin) return `${prefix}Older than ${dateFor(minMonths)}`;
  return `${prefix}Newer than ${dateFor(maxMonths)}`;
}
