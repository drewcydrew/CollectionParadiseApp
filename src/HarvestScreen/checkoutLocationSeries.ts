import type { MonthlyCount } from "../types/types";

export interface MonthSplit {
  charges: number;
  renewals: number;
}

export interface CheckoutLocationSeries {
  location: string;
  totalCharges: number;
  totalRenewals: number;
  monthMap: Map<string, MonthSplit>;
}

export interface CheckoutLocationSeriesResult {
  locationSeries: CheckoutLocationSeries[];
  sortedMonths: string[];
  totalCharges: number;
  totalRenewals: number;
  maxMonthlyTotal: number;
}

/**
 * Splits each entry into checkouts (charges) and renewals, grouped by location
 * and month. Entries saved before renewals were returned only have `count`, so
 * those are treated as checkouts.
 */
export function buildCheckoutLocationSeries(
  entries: MonthlyCount[] | undefined,
  options: { includeRenewals?: boolean } = {},
): CheckoutLocationSeriesResult {
  const includeRenewals = options.includeRenewals ?? true;
  const map = new Map<string, CheckoutLocationSeries>();
  const allMonths = new Set<string>();
  let totalCharges = 0;
  let totalRenewals = 0;
  let maxMonthlyTotal = 1;

  (entries ?? []).forEach((entry) => {
    const rawLoc = entry.location;
    const location =
      typeof rawLoc === "string" && rawLoc.trim() ? rawLoc.trim() : "Unknown";
    const count = entry.count || 0;
    const renewals = includeRenewals ? (entry.renewals ?? 0) : 0;
    const charges = entry.charges ?? Math.max(0, count - (entry.renewals ?? 0));

    totalCharges += charges;
    totalRenewals += renewals;
    allMonths.add(entry.month);

    if (!map.has(location)) {
      map.set(location, {
        location,
        totalCharges: 0,
        totalRenewals: 0,
        monthMap: new Map<string, MonthSplit>(),
      });
    }
    const series = map.get(location)!;
    series.totalCharges += charges;
    series.totalRenewals += renewals;

    const prev = series.monthMap.get(entry.month) ?? { charges: 0, renewals: 0 };
    const next = {
      charges: prev.charges + charges,
      renewals: prev.renewals + renewals,
    };
    series.monthMap.set(entry.month, next);

    const monthTotal = next.charges + next.renewals;
    if (monthTotal > maxMonthlyTotal) maxMonthlyTotal = monthTotal;
  });

  return {
    locationSeries: Array.from(map.values()).sort(
      (a, b) =>
        b.totalCharges + b.totalRenewals - (a.totalCharges + a.totalRenewals),
    ),
    sortedMonths: Array.from(allMonths).sort(),
    totalCharges,
    totalRenewals,
    maxMonthlyTotal,
  };
}
