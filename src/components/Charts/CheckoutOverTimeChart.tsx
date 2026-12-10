import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  StyleSheet,
  Text,
  TouchableOpacity,
  ScrollView,
} from "react-native";
import Svg, { Rect, Line, Text as SvgText, G, Path } from "react-native-svg";
import { ChartData, ChartSection } from "../../types/types";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { getDefaultColor } from "./BarChartTypes";
import ActivityWithCheckoutsTooltip from "./ActivityWithCheckoutsTooltip";

interface CheckoutOverTimeChartProps {
  chartSection?: ChartSection | null;
}

type ViewMode = "gantt" | "area";

// â”€â”€â”€ Layout constants â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const GANTT_ROW_HEIGHT = 36;
const GANTT_ROW_GAP = 6;
const GANTT_LEFT_PADDING = 120;
const GANTT_RIGHT_PADDING = 10;
const GANTT_TOP_PADDING = 50;
const GANTT_BOTTOM_PADDING = 16;
const AREA_TICK_COUNT = 5;
const ANIM_DURATION = 2000;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// â”€â”€â”€ Animated SVG components â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// These allow Animated.Value/interpolation to drive SVG presentation attributes

// â”€â”€â”€ Date helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function monthToDate(month: string): Date {
  const [year, mon] = month.split("-").map(Number);
  return new Date(year, mon - 1, 1);
}

function monthEndDate(month: string): Date {
  const [year, mon] = month.split("-").map(Number);
  return new Date(year, mon, 1);
}

// Returns true only when `curr` is exactly one calendar month after `prev`.
// Used to detect time gaps in sortedMonths (which omits months with no data).
function isNextCalendarMonth(prev: string, curr: string): boolean {
  const [py, pm] = prev.split("-").map(Number);
  const [cy, cm] = curr.split("-").map(Number);
  return (
    (cy === py && cm === pm + 1) || (cy === py + 1 && pm === 12 && cm === 1)
  );
}

// ─── Smooth area path builder ──────────────────────────────────────────────────
// Generates a filled SVG path using Fritsch–Carlson monotone cubic interpolation.
// Unlike Catmull-Rom, this never overshoots between data points — the curve stays
// within the envelope of the underlying rectangles while still being smooth.
function buildSmoothAreaPath(
  topPoints: { x: number; y: number }[],
  bottomPoints: { x: number; y: number }[],
): string {
  if (topPoints.length === 0) return "";
  if (topPoints.length === 1) {
    const t = topPoints[0];
    const b = bottomPoints[0];
    return `M ${t.x} ${t.y} L ${b.x} ${b.y} Z`;
  }

  // Monotone cubic segments (Fritsch–Carlson method).
  const monotoneSegments = (pts: { x: number; y: number }[]): string => {
    const n = pts.length;
    if (n <= 1) return "";

    const slopes: number[] = [];
    for (let i = 0; i < n - 1; i++) {
      const dx = pts[i + 1].x - pts[i].x;
      slopes.push(dx === 0 ? 0 : (pts[i + 1].y - pts[i].y) / dx);
    }

    const m: number[] = new Array(n);
    m[0] = slopes[0];
    m[n - 1] = slopes[n - 2];
    for (let i = 1; i < n - 1; i++) {
      m[i] =
        slopes[i - 1] * slopes[i] <= 0 ? 0 : (slopes[i - 1] + slopes[i]) / 2;
    }

    for (let i = 0; i < n - 1; i++) {
      if (slopes[i] === 0) {
        m[i] = 0;
        m[i + 1] = 0;
      } else {
        const alpha = m[i] / slopes[i];
        const beta = m[i + 1] / slopes[i];
        const h = Math.hypot(alpha, beta);
        if (h > 3) {
          m[i] = (alpha / h) * 3 * slopes[i];
          m[i + 1] = (beta / h) * 3 * slopes[i];
        }
      }
    }

    let seg = "";
    for (let i = 0; i < n - 1; i++) {
      const dx = (pts[i + 1].x - pts[i].x) / 3;
      const cp1x = pts[i].x + dx;
      const cp1y = pts[i].y + m[i] * dx;
      const cp2x = pts[i + 1].x - dx;
      const cp2y = pts[i + 1].y - m[i + 1] * dx;
      seg += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)} ${cp2x.toFixed(2)} ${cp2y.toFixed(2)} ${pts[i + 1].x.toFixed(2)} ${pts[i + 1].y.toFixed(2)}`;
    }
    return seg;
  };

  const first = topPoints[0];
  const revBottom = [...bottomPoints].reverse();

  let d = `M ${first.x.toFixed(2)} ${first.y.toFixed(2)}`;
  d += monotoneSegments(topPoints);
  d += ` L ${revBottom[0].x.toFixed(2)} ${revBottom[0].y.toFixed(2)}`;
  d += monotoneSegments(revBottom);
  d += " Z";
  return d;
}

const MAX_LABEL_LEN = 18;
// Strip box-drawing characters (U+2500-U+257F) that can appear in API-returned category names
const sanitizeLabel = (label: string): string =>
  label.replace(/[\u2500-\u257F]/g, "").trim();
const truncateLabel = (label: string) => {
  const s = sanitizeLabel(label);
  return s.length > MAX_LABEL_LEN
    ? s.substring(0, MAX_LABEL_LEN - 1) + "..."
    : s;
};

const formatTickLabel = (tick: number): string =>
  tick >= 1000
    ? `${(tick / 1000).toFixed(tick >= 10000 ? 0 : 1)}k`
    : String(tick);

// â”€â”€â”€ Legend â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
interface LegendProps {
  categories: ChartData[];
  visibleCategories: Set<string>;
  onToggle: (category: string) => void;
  colours: typeof lightColours;
}

const Legend: React.FC<LegendProps> = ({
  categories,
  visibleCategories,
  onToggle,
  colours,
}) => {
  const s = legendStyles(colours);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={s.scroll}
      contentContainerStyle={s.content}
    >
      {categories.map((item) => {
        const color = item.color || getDefaultColor(item.category, colours);
        const isVisible = visibleCategories.has(item.category);
        return (
          <TouchableOpacity
            key={item.category}
            style={[s.chip, !isVisible && s.chipInactive]}
            onPress={() => onToggle(item.category)}
            accessibilityLabel={`${isVisible ? "Hide" : "Show"} ${item.category}`}
          >
            <View
              style={[
                s.swatch,
                { backgroundColor: color },
                !isVisible && s.swatchInactive,
              ]}
            />
            <Text style={[s.label, !isVisible && s.labelInactive]}>
              {truncateLabel(item.category)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
};

const legendStyles = (colours: typeof lightColours) =>
  StyleSheet.create({
    scroll: { flexGrow: 0 },
    content: {
      flexDirection: "row",
      flexWrap: "wrap",
      paddingHorizontal: 8,
      paddingVertical: 4,
      gap: 6,
    },
    chip: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    chipInactive: {
      opacity: 0.4,
    },
    swatch: {
      width: 10,
      height: 10,
      borderRadius: 2,
      marginRight: 5,
    },
    swatchInactive: {
      backgroundColor: colours.idleText,
    },
    label: {
      fontSize: 11,
      color: colours.text,
    },
    labelInactive: {
      color: colours.idleText,
    },
  });

// â”€â”€â”€ Unified chart view â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// ─── Area series tooltip ──────────────────────────────────────────────────────
const SERIES_TOOLTIP_MAX_LABEL = 30;

interface AreaSeriesTooltipProps {
  item: ChartData;
  colours: typeof lightColours;
}

const AreaSeriesTooltip: React.FC<AreaSeriesTooltipProps> = ({
  item,
  colours,
}) => {
  const months = item.checkoutsHistoricByMonth ?? [];
  const color = item.color || getDefaultColor(item.category, colours);

  if (months.length === 0) return null;

  const total = months.reduce((s, m) => s + m.count, 0);
  const peak = months.reduce(
    (best, m) => (m.count > best.count ? m : best),
    months[0],
  );
  const firstMonth = months[0].month;
  const lastMonth = months[months.length - 1].month;

  const formatMonth = (m: string): string => {
    const [year, mon] = m.split("-");
    const d = new Date(parseInt(year, 10), parseInt(mon, 10) - 1, 1);
    return d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  };

  const SPARK_W = 180;
  const SPARK_H = 32;
  const maxCount = Math.max(1, ...months.map((m) => m.count));

  // Expand to every calendar month between first and last, filling sparse gaps with 0.
  const monthCountMap = new Map(months.map((m) => [m.month, m.count]));
  const allSparkMonths: { month: string; count: number }[] = [];
  {
    let [fy, fm] = firstMonth.split("-").map(Number);
    const [ly, lm] = lastMonth.split("-").map(Number);
    while (fy < ly || (fy === ly && fm <= lm)) {
      const key = `${fy}-${String(fm).padStart(2, "0")}`;
      allSparkMonths.push({ month: key, count: monthCountMap.get(key) ?? 0 });
      fm++;
      if (fm > 12) {
        fm = 1;
        fy++;
      }
    }
  }

  const barW = Math.max(1, SPARK_W / allSparkMonths.length - 0.5);

  const name =
    sanitizeLabel(item.category).length > SERIES_TOOLTIP_MAX_LABEL
      ? sanitizeLabel(item.category).substring(
          0,
          SERIES_TOOLTIP_MAX_LABEL - 1,
        ) + "…"
      : sanitizeLabel(item.category);

  return (
    <View
      style={{
        backgroundColor: colours.panelBackground,
        padding: 14,
        borderRadius: 10,
        minWidth: 220,
        maxWidth: 300,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.18,
        shadowRadius: 6,
        elevation: 4,
        borderWidth: 1,
        borderColor: colours.border,
      }}
    >
      <View
        style={{ flexDirection: "row", alignItems: "center", marginBottom: 8 }}
      >
        <View
          style={{
            width: 10,
            height: 10,
            borderRadius: 2,
            backgroundColor: color,
            marginRight: 6,
          }}
        />
        <Text
          style={{
            fontSize: 13,
            fontWeight: "700",
            color: colours.text,
            flex: 1,
          }}
          numberOfLines={2}
        >
          {name}
        </Text>
      </View>

      <View
        style={{ height: 1, backgroundColor: colours.border, marginBottom: 8 }}
      />

      <Text style={{ fontSize: 10, color: colours.idleText, marginBottom: 2 }}>
        Total checkouts
      </Text>
      <Text
        style={{
          fontSize: 12,
          fontWeight: "600",
          color: colours.text,
          marginBottom: 6,
        }}
      >
        {total.toLocaleString()}
      </Text>

      <Text style={{ fontSize: 10, color: colours.idleText, marginBottom: 2 }}>
        Peak month
      </Text>
      <Text
        style={{
          fontSize: 12,
          fontWeight: "600",
          color: colours.text,
          marginBottom: 6,
        }}
      >
        {formatMonth(peak.month)} — {peak.count.toLocaleString()}
      </Text>

      <Text style={{ fontSize: 10, color: colours.idleText, marginBottom: 2 }}>
        Active range
      </Text>
      <Text
        style={{
          fontSize: 12,
          fontWeight: "600",
          color: colours.text,
          marginBottom: 10,
        }}
      >
        {formatMonth(firstMonth)} – {formatMonth(lastMonth)}
      </Text>

      <Svg width={SPARK_W} height={SPARK_H}>
        {/* Dotted baseline across full sparkline width */}
        <Line
          x1={0}
          y1={SPARK_H - 0.5}
          x2={SPARK_W}
          y2={SPARK_H - 0.5}
          stroke={colours.border}
          strokeWidth={1}
          strokeDasharray="2,2"
        />
        {allSparkMonths.map((m, i) => {
          if (m.count === 0) {
            return (
              <Rect
                key={`spark-${m.month}`}
                x={i * (barW + 0.5)}
                y={SPARK_H - 3}
                width={barW}
                height={3}
                fill={colours.border}
                opacity={0.6}
              />
            );
          }
          const barH = Math.max(1, (m.count / maxCount) * SPARK_H);
          return (
            <Rect
              key={`spark-${m.month}`}
              x={i * (barW + 0.5)}
              y={SPARK_H - barH}
              width={barW}
              height={barH}
              fill={color}
              opacity={0.85}
            />
          );
        })}
      </Svg>
    </View>
  );
};

// Both "timeline" (gantt) and "area" modes are rendered in a single SVG.
// The same rect elements animate between their gantt row-band positions and
// their stacked area positions, so the two views feel like one continuous layout.
interface UnifiedChartViewProps {
  categoriesWithData: ChartData[];
  visibleCategories: Set<string>;
  colours: typeof lightColours;
  containerWidth: number;
  viewMode: ViewMode;
}

const UnifiedChartView: React.FC<UnifiedChartViewProps> = ({
  categoriesWithData,
  visibleCategories,
  colours,
  containerWidth,
  viewMode,
}) => {
  const [normalizeRows, setNormalizeRows] = useState(false);
  const [tooltip, setTooltip] = useState<{
    visible: boolean;
    x: number;
    y: number;
    item?: ChartData;
    month: string;
    monthCount: number;
  }>({ visible: false, x: 0, y: 0, month: "", monthCount: 0 });
  const [hoveredSeries, setHoveredSeries] = useState<string | null>(null);
  const [animProgress, setAnimProgress] = useState(0);
  const animProgressRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const target = viewMode === "area" ? 1 : 0;
    const startVal = animProgressRef.current;
    const startTime = performance.now();

    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);

    const frame = (now: number) => {
      const t = Math.min((now - startTime) / ANIM_DURATION, 1);
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const current = startVal + (target - startVal) * eased;
      animProgressRef.current = current;
      setAnimProgress(current);
      if (t < 1) rafRef.current = requestAnimationFrame(frame);
    };

    rafRef.current = requestAnimationFrame(frame);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [viewMode]);

  const visibleRows = useMemo(
    () =>
      categoriesWithData.filter((item) => visibleCategories.has(item.category)),
    [categoriesWithData, visibleCategories],
  );

  const sortedMonths = useMemo(() => {
    const allMonths = new Set<string>();
    // Use all categories so the time axis stays consistent when rows are hidden
    categoriesWithData.forEach((item) => {
      (item.checkoutsHistoricByMonth ?? []).forEach((mc) =>
        allMonths.add(mc.month),
      );
    });
    return Array.from(allMonths).sort();
  }, [categoriesWithData]);

  if (visibleRows.length === 0 || sortedMonths.length === 0) {
    return (
      <View
        style={{
          height: 100,
          justifyContent: "center",
          alignItems: "center",
          padding: 16,
        }}
      >
        <Text style={{ color: colours.idleText, textAlign: "center" }}>
          No rows visible â€” enable categories above.
        </Text>
      </View>
    );
  }

  const rowMaxes = visibleRows.map((item) =>
    Math.max(1, ...(item.checkoutsHistoricByMonth ?? []).map((mc) => mc.count)),
  );
  const globalMax = Math.max(1, ...rowMaxes);
  const numRows = visibleRows.length;

  const svgWidth = Math.max(
    containerWidth - 16,
    GANTT_LEFT_PADDING + GANTT_RIGHT_PADDING + 10,
  );
  const usableWidth = svgWidth - GANTT_LEFT_PADDING - GANTT_RIGHT_PADDING;

  // The gantt content area and area chart both occupy the same vertical space,
  // so bars simply reposition rather than the chart height changing.
  const contentHeight =
    numRows * (GANTT_ROW_HEIGHT + GANTT_ROW_GAP) - GANTT_ROW_GAP;
  const svgHeight = GANTT_TOP_PADDING + contentHeight + GANTT_BOTTOM_PADDING;
  const baselineY = GANTT_TOP_PADDING + contentHeight;
  // Area chart scales to bar-only height (no gaps), so switching modes feels
  // like rearranging rather than vertically stretching the bars.
  const areaContentHeight = numRows * GANTT_ROW_HEIGHT;

  const rangeStartMs = monthToDate(sortedMonths[0]).getTime();
  const rangeEndMs = monthEndDate(
    sortedMonths[sortedMonths.length - 1],
  ).getTime();
  const rangeTotalMs = rangeEndMs - rangeStartMs;

  const getMonthX = (month: string) =>
    GANTT_LEFT_PADDING +
    ((monthToDate(month).getTime() - rangeStartMs) / rangeTotalMs) *
      usableWidth;

  const getMonthWidth = (month: string) => {
    const startMs = monthToDate(month).getTime();
    const endMs = monthEndDate(month).getTime();
    return Math.max(1, ((endMs - startMs) / rangeTotalMs) * usableWidth);
  };

  // Maximum stacked total across all months â€” used for area mode y-scale
  const maxTotal = useMemo(
    () =>
      Math.max(
        1,
        ...sortedMonths.map((month) =>
          visibleRows.reduce(
            (sum, item) =>
              sum +
              (item.checkoutsHistoricByMonth?.find((mc) => mc.month === month)
                ?.count ?? 0),
            0,
          ),
        ),
      ),
    [visibleRows, sortedMonths],
  );

  // Area height for every (rowIdx, monthIdx) pair
  const areaHeights = useMemo(
    () =>
      visibleRows.map((item) =>
        sortedMonths.map((month) => {
          const count =
            item.checkoutsHistoricByMonth?.find((mc) => mc.month === month)
              ?.count ?? 0;
          return (count / maxTotal) * areaContentHeight;
        }),
      ),
    [visibleRows, sortedMonths, maxTotal, areaContentHeight],
  );

  // Cumulative area height of all rows below each row (gantt row N-1 = bottom of stack)
  const cumulativeBelow = useMemo(
    () =>
      visibleRows.map((_, i) =>
        sortedMonths.map((_, mi) => {
          let sum = 0;
          for (let j = i + 1; j < numRows; j++) sum += areaHeights[j][mi];
          return sum;
        }),
      ),
    [areaHeights, numRows, sortedMonths],
  );

  // Pre-compute smooth SVG path strings for the area chart overlay.
  // These use final area-mode coordinates and only recompute when data changes.
  // Two points per month (at 1/3 and 2/3 of its span) create a flat hold zone
  // within each month and concentrate the S-curve transition into the boundary
  // region between months, making single-month gaps clearly visible.
  //
  // Each series is split into "runs" of consecutive non-zero months. A separate
  // sub-path is built for each run so that transitions from/to zero are sharp
  // vertical drops rather than gradual tails from the cubic interpolation.
  const smoothPaths = useMemo(() => {
    // Pre-compute x0/x1/x2/x3 for every month (shared across all rows).
    // x0 = left edge, x1 = 1/3, x2 = 2/3, x3 = right edge of the month.
    // x0 and x3 are used for phantom zero-height points at run boundaries so
    // each run naturally rises from and drops to zero at the month edges.
    const monthGeom = sortedMonths.map((month) => {
      const startMs = monthToDate(month).getTime();
      const monthWidthMs = monthEndDate(month).getTime() - startMs;
      const x0 =
        GANTT_LEFT_PADDING +
        ((startMs - rangeStartMs) / rangeTotalMs) * usableWidth;
      const x1 =
        GANTT_LEFT_PADDING +
        ((startMs + monthWidthMs / 3 - rangeStartMs) / rangeTotalMs) *
          usableWidth;
      const x2 =
        GANTT_LEFT_PADDING +
        ((startMs + (2 * monthWidthMs) / 3 - rangeStartMs) / rangeTotalMs) *
          usableWidth;
      const x3 =
        GANTT_LEFT_PADDING +
        ((startMs + monthWidthMs - rangeStartMs) / rangeTotalMs) * usableWidth;
      return { x0, x1, x2, x3 };
    });

    return visibleRows.map((_, rowIdx) => {
      // Group consecutive non-zero months into runs.
      // A run breaks on a zero-value month OR a time gap in sortedMonths
      // (sortedMonths omits months where no series has data, so adjacent
      // entries may be months apart — we must not smooth across those gaps).
      const runs: number[][] = [];
      let currentRun: number[] | null = null;
      sortedMonths.forEach((month, monthIdx) => {
        const hasValue = areaHeights[rowIdx][monthIdx] > 0;
        const isCalendarAdjacent =
          monthIdx === 0 ||
          isNextCalendarMonth(sortedMonths[monthIdx - 1], month);
        if (hasValue && isCalendarAdjacent && currentRun !== null) {
          currentRun.push(monthIdx);
        } else if (hasValue) {
          currentRun = [monthIdx];
          runs.push(currentRun);
        } else {
          currentRun = null;
        }
      });

      if (runs.length === 0) return "";

      // Build one sub-path per run and join them.
      // SVG allows multiple M…Z sub-paths in a single `d` attribute.
      // A phantom zero-height point is added at x0 of the first month and x3
      // of the last month so the cubic rises from / drops to 0 naturally at
      // the run boundaries instead of cutting off with a sharp vertical edge.
      return runs
        .map((run) => {
          const firstMi = run[0];
          const lastMi = run[run.length - 1];
          const startBottomY = baselineY - cumulativeBelow[rowIdx][firstMi];
          const endBottomY = baselineY - cumulativeBelow[rowIdx][lastMi];

          const topPoints = [
            { x: monthGeom[firstMi].x0, y: startBottomY },
            ...run.flatMap((mi) => {
              const { x1, x2 } = monthGeom[mi];
              const y =
                baselineY -
                cumulativeBelow[rowIdx][mi] -
                areaHeights[rowIdx][mi];
              return [
                { x: x1, y },
                { x: x2, y },
              ];
            }),
            { x: monthGeom[lastMi].x3, y: endBottomY },
          ];
          const bottomPoints = [
            { x: monthGeom[firstMi].x0, y: startBottomY },
            ...run.flatMap((mi) => {
              const { x1, x2 } = monthGeom[mi];
              const y = baselineY - cumulativeBelow[rowIdx][mi];
              return [
                { x: x1, y },
                { x: x2, y },
              ];
            }),
            { x: monthGeom[lastMi].x3, y: endBottomY },
          ];
          return buildSmoothAreaPath(topPoints, bottomPoints);
        })
        .join(" ");
    });
  }, [
    visibleRows,
    sortedMonths,
    areaHeights,
    cumulativeBelow,
    baselineY,
    rangeStartMs,
    rangeTotalMs,
    usableWidth,
  ]);

  // Year gridlines (shared by both modes)
  const yearGridlines = useMemo(() => {
    const lines: Array<{ x: number; year: number }> = [];
    const startYear = monthToDate(sortedMonths[0]).getFullYear();
    const endYear = monthEndDate(
      sortedMonths[sortedMonths.length - 1],
    ).getFullYear();
    for (let year = startYear; year <= endYear; year++) {
      const janDate = new Date(year, 0, 1);
      if (janDate.getTime() < rangeStartMs || janDate.getTime() > rangeEndMs)
        continue;
      const x =
        GANTT_LEFT_PADDING +
        ((janDate.getTime() - rangeStartMs) / rangeTotalMs) * usableWidth;
      lines.push({ x, year });
    }
    return lines;
  }, [sortedMonths, rangeStartMs, rangeEndMs, rangeTotalMs, usableWidth]);

  // Y-axis tick values for area mode
  const yTicks = Array.from({ length: AREA_TICK_COUNT }, (_, i) =>
    Math.round((maxTotal * i) / (AREA_TICK_COUNT - 1)),
  );

  // Animation-derived progress values (phase 1: bars cascade, phase 2: crossfade)
  const posProgress = Math.min(1, animProgress / 0.25);
  const fadeProgress = Math.max(0, Math.min(1, (animProgress - 0.5) / 0.5));
  const rowLabelOpacity = Math.max(0, 1 - posProgress);
  const yTickOpacity = fadeProgress;

  const gs = checkboxStyles(colours);

  const getTooltipPosition = (x: number, y: number) => {
    const tooltipWidth = Math.min(300, svgWidth - 20);
    const margin = 8;
    let left = x - tooltipWidth / 2;
    if (left < GANTT_LEFT_PADDING) left = GANTT_LEFT_PADDING;
    else if (left + tooltipWidth > svgWidth - margin)
      left = svgWidth - tooltipWidth - margin;
    let top = y - 168;
    if (top < margin) top = y + 20;
    return { left, top, width: tooltipWidth };
  };

  return (
    <View style={{ flex: 1, paddingHorizontal: 8, paddingVertical: 4 }}>
      {/* Normalize toggle â€” only meaningful in gantt mode */}
      {viewMode === "gantt" && (
        <TouchableOpacity
          style={gs.checkboxContainer}
          onPress={() => setNormalizeRows(!normalizeRows)}
          accessibilityLabel={
            normalizeRows
              ? "Disable row normalization"
              : "Normalize each row to its own maximum"
          }
        >
          <View style={[gs.checkbox, normalizeRows && gs.checkboxChecked]}>
            {normalizeRows && <Text style={gs.checkboxIcon}>âœ“</Text>}
          </View>
          <Text style={gs.checkboxLabel}>Normalize rows</Text>
        </TouchableOpacity>
      )}

      <View style={{ position: "relative" }}>
        <Svg width={svgWidth} height={svgHeight}>
          {/* Background hit target for tooltip dismiss */}
          <Rect
            x={0}
            y={0}
            width={svgWidth}
            height={svgHeight}
            fill="transparent"
            onPress={() => {
              setTooltip((t) => ({ ...t, visible: false }));
              setHoveredSeries(null);
            }}
          />

          {/* Monthly vertical gridlines */}
          <G>
            {sortedMonths.map((month) => (
              <Line
                key={`month-grid-${month}`}
                x1={getMonthX(month)}
                y1={GANTT_TOP_PADDING}
                x2={getMonthX(month)}
                y2={svgHeight - GANTT_BOTTOM_PADDING}
                stroke={colours.border}
                strokeWidth={0.5}
                opacity={0.4}
              />
            ))}
          </G>

          {/* Year gridlines and labels */}
          <G>
            {yearGridlines.map((line) => (
              <React.Fragment key={`gridline-${line.year}`}>
                <Line
                  x1={line.x}
                  y1={GANTT_TOP_PADDING}
                  x2={line.x}
                  y2={svgHeight - GANTT_BOTTOM_PADDING}
                  stroke={colours.border}
                  strokeWidth={1}
                />
                <SvgText
                  x={line.x}
                  y={GANTT_TOP_PADDING - 6}
                  textAnchor="middle"
                  fontSize={9}
                  fill={colours.idleText}
                >
                  {line.year}
                </SvgText>
              </React.Fragment>
            ))}
          </G>

          {/* Row category labels -- fade out entering area mode */}
          <G opacity={rowLabelOpacity}>
            {visibleRows.map((item, rowIdx) => (
              <SvgText
                key={`row-label-${item.category}`}
                x={GANTT_LEFT_PADDING - 6}
                y={
                  GANTT_TOP_PADDING +
                  rowIdx * (GANTT_ROW_HEIGHT + GANTT_ROW_GAP) +
                  GANTT_ROW_HEIGHT / 2 +
                  4
                }
                textAnchor="end"
                fontSize={10}
                fill={colours.text}
              >
                {truncateLabel(item.category)}
              </SvgText>
            ))}
          </G>

          {/* Y-axis tick labels + dashed grid lines -- fade in entering area mode */}
          <G opacity={yTickOpacity}>
            {yTicks.map((tick, i) => {
              const y = baselineY - (tick / maxTotal) * areaContentHeight;
              return (
                <G key={`ytick-${i}`}>
                  <SvgText
                    x={GANTT_LEFT_PADDING - 4}
                    y={y + 4}
                    textAnchor="end"
                    fontSize={9}
                    fill={colours.idleText}
                  >
                    {formatTickLabel(tick)}
                  </SvgText>
                  <Line
                    x1={GANTT_LEFT_PADDING}
                    y1={y}
                    x2={svgWidth - GANTT_RIGHT_PADDING}
                    y2={y}
                    stroke={colours.border}
                    strokeWidth={0.5}
                    strokeDasharray="2,4"
                  />
                </G>
              );
            })}
          </G>

          {/* Bar segments -- animate between gantt row positions and stacked area positions */}
          <G opacity={lerp(1, 0.25, fadeProgress)}>
            {visibleRows.map((item, rowIdx) => {
              const color =
                item.color || getDefaultColor(item.category, colours);
              return sortedMonths.map((month, monthIdx) => {
                const count =
                  item.checkoutsHistoricByMonth?.find(
                    (mc) => mc.month === month,
                  )?.count ?? 0;
                if (count === 0) return null;

                const ganttMax = normalizeRows ? rowMaxes[rowIdx] : globalMax;
                const h_gantt = Math.max(
                  1,
                  (count / ganttMax) * GANTT_ROW_HEIGHT,
                );
                const rowBaseline =
                  GANTT_TOP_PADDING +
                  rowIdx * (GANTT_ROW_HEIGHT + GANTT_ROW_GAP) +
                  GANTT_ROW_HEIGHT;
                const y_gantt = rowBaseline - h_gantt;

                const h_area = areaHeights[rowIdx][monthIdx];
                const y_area =
                  baselineY - cumulativeBelow[rowIdx][monthIdx] - h_area;

                const segX = getMonthX(month);
                const segW = getMonthWidth(month);

                return (
                  <Rect
                    key={`seg-${item.category}-${month}`}
                    x={segX}
                    y={lerp(y_gantt, y_area, posProgress)}
                    width={segW}
                    height={Math.max(1, lerp(h_gantt, h_area, posProgress))}
                    fill={color}
                  />
                );
              });
            })}
          </G>

          {/* Smooth area paths -- fade in during phase 2 of animation */}
          <G>
            {visibleRows.map((item, rowIdx) => {
              const color =
                item.color || getDefaultColor(item.category, colours);
              const d = smoothPaths[rowIdx];
              if (!d) return null;
              const isHovered = hoveredSeries === item.category;
              const isAnyHovered = hoveredSeries !== null;
              const baseOpacity = 0.85;
              const pathOpacity = isAnyHovered
                ? isHovered
                  ? Math.min(1, baseOpacity * 1.15)
                  : baseOpacity * 0.25
                : baseOpacity;
              return (
                <Path
                  key={`area-${item.category}`}
                  d={d}
                  fill={color}
                  stroke={isHovered ? color : "none"}
                  strokeWidth={isHovered ? 1.5 : 0}
                  opacity={lerp(0, pathOpacity, fadeProgress)}
                />
              );
            })}
          </G>

          {/* Invisible hit targets for area series -- reverse order so all bands are reachable */}
          {viewMode === "area" &&
            [...visibleRows].reverse().map((item, revIdx) => {
              const rowIdx = visibleRows.length - 1 - revIdx;
              const d = smoothPaths[rowIdx];
              if (!d) return null;
              return (
                <Path
                  key={`area-hit-${item.category}`}
                  d={d}
                  fill="transparent"
                  stroke="none"
                  onPress={() =>
                    setHoveredSeries((prev) =>
                      prev === item.category ? null : item.category,
                    )
                  }
                />
              );
            })}

          {/* Invisible hit targets for gantt tooltip */}
          {viewMode === "gantt" &&
            visibleRows.map((item, rowIdx) => {
              const rowBaseline =
                GANTT_TOP_PADDING +
                rowIdx * (GANTT_ROW_HEIGHT + GANTT_ROW_GAP) +
                GANTT_ROW_HEIGHT;
              const cellTop = rowBaseline - GANTT_ROW_HEIGHT;
              return sortedMonths.map((month) => {
                const count =
                  item.checkoutsHistoricByMonth?.find(
                    (mc) => mc.month === month,
                  )?.count ?? 0;
                const segX = getMonthX(month);
                const segW = getMonthWidth(month);
                return (
                  <Rect
                    key={`hit-${item.category}-${month}`}
                    x={segX}
                    y={cellTop}
                    width={segW}
                    height={GANTT_ROW_HEIGHT}
                    fill="transparent"
                    onPress={() =>
                      setTooltip({
                        visible: true,
                        x: segX + segW / 2,
                        y: cellTop,
                        item,
                        month,
                        monthCount: count,
                      })
                    }
                  />
                );
              });
            })}

          {/* Baseline */}
          <Line
            x1={GANTT_LEFT_PADDING}
            y1={baselineY}
            x2={svgWidth - GANTT_RIGHT_PADDING}
            y2={baselineY}
            stroke={colours.border}
            strokeWidth={1}
          />
        </Svg>

        {viewMode === "gantt" &&
          tooltip.visible &&
          tooltip.item &&
          (() => {
            const pos = getTooltipPosition(tooltip.x, tooltip.y);
            return (
              <View
                style={{
                  position: "absolute",
                  left: pos.left,
                  top: pos.top,
                  width: pos.width,
                  zIndex: 1000,
                  pointerEvents: "none",
                }}
              >
                <ActivityWithCheckoutsTooltip
                  item={tooltip.item}
                  month={tooltip.month}
                  monthCount={tooltip.monthCount}
                />
              </View>
            );
          })()}

        {viewMode === "area" &&
          hoveredSeries !== null &&
          (() => {
            const item = visibleRows.find((r) => r.category === hoveredSeries);
            if (!item) return null;
            return (
              <View
                style={{
                  position: "absolute",
                  top: 8,
                  right: 8,
                  zIndex: 1000,
                  pointerEvents: "none",
                }}
              >
                <AreaSeriesTooltip item={item} colours={colours} />
              </View>
            );
          })()}
      </View>
    </View>
  );
};

const checkboxStyles = (colours: typeof lightColours) =>
  StyleSheet.create({
    checkboxContainer: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 6,
      paddingHorizontal: 4,
      marginBottom: 4,
    },
    checkbox: {
      width: 16,
      height: 16,
      borderRadius: 3,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
      marginRight: 8,
      justifyContent: "center",
      alignItems: "center",
    },
    checkboxChecked: {
      backgroundColor: colours.primary,
      borderColor: colours.primary,
    },
    checkboxIcon: { color: "#fff", fontSize: 10, fontWeight: "bold" },
    checkboxLabel: { fontSize: 12, color: colours.text, fontWeight: "500" },
  });

// â”€â”€â”€ Main component â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const CheckoutOverTimeChart: React.FC<CheckoutOverTimeChartProps> = ({
  chartSection,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const [viewMode, setViewMode] = useState<ViewMode>("gantt");
  const [containerWidth, setContainerWidth] = useState(0);

  const allCategoriesWithData = useMemo(
    () =>
      (chartSection?.itemsByCategory ?? [])
        .filter(
          (item) =>
            item.checkoutsHistoricByMonth &&
            item.checkoutsHistoricByMonth.length > 0,
        )
        .sort((a, b) => {
          const totalA = (a.checkoutsHistoricByMonth ?? []).reduce(
            (s, m) => s + m.count,
            0,
          );
          const totalB = (b.checkoutsHistoricByMonth ?? []).reduce(
            (s, m) => s + m.count,
            0,
          );
          return totalA - totalB;
        }),
    [chartSection],
  );

  const [visibleCategories, setVisibleCategories] = useState<Set<string>>(
    () => new Set(allCategoriesWithData.map((item) => item.category)),
  );

  // Keep visibleCategories in sync when section data changes (e.g. new search)
  const prevCategoriesRef = React.useRef<string>("");
  const categoryKey = allCategoriesWithData.map((i) => i.category).join("|");
  if (categoryKey !== prevCategoriesRef.current) {
    prevCategoriesRef.current = categoryKey;
    const newSet = new Set(allCategoriesWithData.map((item) => item.category));
    if (
      newSet.size !== visibleCategories.size ||
      ![...newSet].every((c) => visibleCategories.has(c))
    ) {
      setVisibleCategories(newSet);
    }
  }

  const toggleCategory = (category: string) => {
    setVisibleCategories((prev) => {
      const next = new Set(prev);
      if (next.has(category)) {
        next.delete(category);
      } else {
        next.add(category);
      }
      return next;
    });
  };

  return (
    <View
      style={themedStyles.container}
      onLayout={(e) => setContainerWidth(e.nativeEvent.layout.width)}
    >
      {allCategoriesWithData.length === 0 ? (
        <View style={themedStyles.emptyContainer}>
          <Text style={themedStyles.emptyText}>
            No checkout history available.
          </Text>
        </View>
      ) : containerWidth === 0 ? null : (
        <>
          {/* View toggle */}
          <View style={themedStyles.toggleRow}>
            <TouchableOpacity
              style={[
                themedStyles.toggleButton,
                themedStyles.toggleButtonLeft,
                viewMode === "gantt" && themedStyles.toggleButtonActive,
              ]}
              onPress={() => setViewMode("gantt")}
              accessibilityLabel="Timeline view"
            >
              <Text
                style={[
                  themedStyles.toggleButtonText,
                  viewMode === "gantt" && themedStyles.toggleButtonTextActive,
                ]}
              >
                Timeline
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                themedStyles.toggleButton,
                themedStyles.toggleButtonRight,
                viewMode === "area" && themedStyles.toggleButtonActive,
              ]}
              onPress={() => setViewMode("area")}
              accessibilityLabel="Area chart view"
            >
              <Text
                style={[
                  themedStyles.toggleButtonText,
                  viewMode === "area" && themedStyles.toggleButtonTextActive,
                ]}
              >
                Area
              </Text>
            </TouchableOpacity>
          </View>

          {/* Shared legend */}
          <Legend
            categories={allCategoriesWithData}
            visibleCategories={visibleCategories}
            onToggle={toggleCategory}
            colours={colours}
          />

          {/* Unified chart -- one SVG that switches between both modes */}
          <UnifiedChartView
            categoriesWithData={allCategoriesWithData}
            visibleCategories={visibleCategories}
            colours={colours}
            containerWidth={containerWidth}
            viewMode={viewMode}
          />
        </>
      )}
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      flex: 1,
      paddingVertical: 8,
    },
    emptyContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: 32,
    },
    emptyText: {
      color: colours.idleText,
      textAlign: "center",
      fontSize: 14,
    },
    toggleRow: {
      flexDirection: "row",
      alignSelf: "center",
      marginBottom: 8,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      overflow: "hidden",
    },
    toggleButton: {
      paddingHorizontal: 20,
      paddingVertical: 6,
      backgroundColor: colours.panelBackground,
    },
    toggleButtonLeft: {
      borderRightWidth: 1,
      borderRightColor: colours.border,
    },
    toggleButtonRight: {},
    toggleButtonActive: {
      backgroundColor: colours.primary,
    },
    toggleButtonText: {
      fontSize: 13,
      fontWeight: "500",
      color: colours.idleText,
    },
    toggleButtonTextActive: {
      color: "#fff",
    },
  });

export default CheckoutOverTimeChart;
