import { CONTROL_SIZES } from "../ui/controlTokens";

export interface PillboxOption {
  value: string;
  // Label variants ordered from most to least descriptive. Tier N should mean
  // the same level of shortening for every option in a group.
  labels: string[];
  hasIcon?: boolean;
}

export interface PillboxLayout {
  tier: number;
  rows: PillboxOption[][];
  fits: boolean;
}

const CHIP = CONTROL_SIZES.sm;
// Approximate average glyph width for the chip font (semi-bold when selected).
const CHAR_WIDTH = CHIP.fontSize * 0.6;
const CHIP_SAFETY = 6;
const DIVIDER_WIDTH = 1;
const GROUP_BORDER = 2;

export const labelForTier = (option: PillboxOption, tier: number): string =>
  option.labels[Math.min(tier, option.labels.length - 1)];

export const maxTier = (options: PillboxOption[]): number =>
  options.reduce((max, option) => Math.max(max, option.labels.length - 1), 0);

export const estimateChipWidth = (label: string, hasIcon = false): number =>
  Math.ceil(
    label.length * CHAR_WIDTH +
      CHIP.paddingHorizontal * 2 +
      (hasIcon ? CHIP.iconSize + CHIP.gap : 0) +
      CHIP_SAFETY,
  );

const rowWidth = (widths: number[]): number =>
  widths.reduce((sum, width) => sum + width, 0) +
  Math.max(0, widths.length - 1) * DIVIDER_WIDTH +
  GROUP_BORDER;

// Splits widths into at most `rowCount` contiguous rows, minimising the widest row.
const partition = (
  widths: number[],
  rowCount: number,
): { breaks: number[]; maxWidth: number } => {
  const n = widths.length;
  const rows = Math.max(1, Math.min(rowCount, n));
  const cost = (start: number, end: number) =>
    rowWidth(widths.slice(start, end));

  const best: number[][] = Array.from({ length: rows + 1 }, () =>
    Array(n + 1).fill(Infinity),
  );
  const choice: number[][] = Array.from({ length: rows + 1 }, () =>
    Array(n + 1).fill(0),
  );
  best[0][0] = 0;
  for (let r = 1; r <= rows; r++) {
    for (let end = 1; end <= n; end++) {
      for (let start = r - 1; start < end; start++) {
        const candidate = Math.max(best[r - 1][start], cost(start, end));
        if (candidate < best[r][end]) {
          best[r][end] = candidate;
          choice[r][end] = start;
        }
      }
    }
  }

  const breaks: number[] = [];
  let end = n;
  for (let r = rows; r > 0; r--) {
    breaks.unshift(end);
    end = choice[r][end];
  }
  return { breaks, maxWidth: best[rows][n] };
};

const optionWidths = (options: PillboxOption[], tier: number) =>
  options.map((option) =>
    estimateChipWidth(labelForTier(option, tier), option.hasIcon),
  );

export const requiredWidth = (
  options: PillboxOption[],
  tier: number,
  maxRows: number,
): number =>
  options.length === 0
    ? 0
    : partition(optionWidths(options, tier), maxRows).maxWidth;

const buildRows = (
  options: PillboxOption[],
  breaks: number[],
): PillboxOption[][] => {
  let start = 0;
  return breaks.map((end) => {
    const row = options.slice(start, end);
    start = end;
    return row;
  });
};

// Prefers the most descriptive labels, then the fewest rows, that fit the width.
export const pickPillboxLayout = (
  options: PillboxOption[],
  availableWidth: number,
  maxRows = 3,
): PillboxLayout => {
  if (options.length === 0) return { tier: 0, rows: [], fits: true };
  const lastTier = maxTier(options);

  for (let tier = 0; tier <= lastTier; tier++) {
    const widths = optionWidths(options, tier);
    for (let rows = 1; rows <= Math.min(maxRows, options.length); rows++) {
      const result = partition(widths, rows);
      if (result.maxWidth <= availableWidth) {
        return { tier, rows: buildRows(options, result.breaks), fits: true };
      }
    }
  }

  const fallback = partition(optionWidths(options, lastTier), maxRows);
  return {
    tier: lastTier,
    rows: buildRows(options, fallback.breaks),
    fits: false,
  };
};

const layoutScore = (layout: PillboxLayout) => ({
  tier: layout.tier,
  rows: layout.rows.length,
});

const compareScores = (a: number[], b: number[]): number => {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
};

export interface SectionSplit {
  firstWidth: number;
  secondWidth: number;
  first: PillboxLayout;
  second: PillboxLayout;
}

// Finds the side-by-side width split that keeps both sections' labels as
// descriptive as possible, then minimises the taller section's row count.
export const splitSectionWidths = (
  first: PillboxOption[],
  second: PillboxOption[],
  availableWidth: number,
  minWidth: number,
  step = 8,
): SectionSplit => {
  const firstDemand = requiredWidth(first, 0, 2);
  const secondDemand = requiredWidth(second, 0, 2);
  const preferred =
    (availableWidth * firstDemand) / (firstDemand + secondDemand || 1);

  let best: (SectionSplit & { score: number[] }) | null = null;
  for (
    let firstWidth = minWidth;
    firstWidth <= availableWidth - minWidth;
    firstWidth += step
  ) {
    const secondWidth = availableWidth - firstWidth;
    const a = pickPillboxLayout(first, firstWidth);
    const b = pickPillboxLayout(second, secondWidth);
    const sa = layoutScore(a);
    const sb = layoutScore(b);
    const score = [
      Number(!a.fits) + Number(!b.fits),
      sa.tier + sb.tier,
      Math.max(sa.tier, sb.tier),
      Math.max(sa.rows, sb.rows),
      sa.rows + sb.rows,
      Math.abs(firstWidth - preferred),
    ];
    const better = !best || compareScores(score, best.score) < 0;
    if (better) {
      best = { firstWidth, secondWidth, first: a, second: b, score };
    }
  }

  if (!best) {
    const half = availableWidth / 2;
    return {
      firstWidth: half,
      secondWidth: half,
      first: pickPillboxLayout(first, half),
      second: pickPillboxLayout(second, half),
    };
  }
  const { score: _score, ...split } = best;
  return split;
};

const normaliseWord = (word: string) => word.toLowerCase();

// Words shared by at least half of the labels (e.g. "Distribution") add no
// distinguishing information, so they're dropped first when space is tight.
export const findRedundantWords = (labels: string[]): Set<string> => {
  const redundant = new Set<string>();
  if (labels.length < 3) return redundant;
  const counts = new Map<string, number>();
  labels.forEach((label) => {
    new Set(
      label
        .replace(/\([^)]*\)/g, "")
        .split(/\s+/)
        .filter((word) => /^[A-Za-z]{4,}$/.test(word))
        .map(normaliseWord),
    ).forEach((word) => counts.set(word, (counts.get(word) ?? 0) + 1));
  });
  counts.forEach((count, word) => {
    if (count >= Math.ceil(labels.length / 2)) redundant.add(word);
  });
  return redundant;
};

const collapseSpaces = (value: string) => value.replace(/\s+/g, " ").trim();

export const removeWords = (label: string, words: Set<string>): string => {
  if (words.size === 0) return label;
  const stripped = collapseSpaces(
    label
      .split(/\s+/)
      .filter((word) => !words.has(normaliseWord(word)))
      .join(" "),
  );
  return stripped.replace(/\([^)]*\)/g, "").trim().length > 0
    ? stripped
    : label;
};

export const removeParentheticals = (label: string): string => {
  const stripped = collapseSpaces(label.replace(/\([^)]*\)/g, ""));
  return stripped.length > 0 ? stripped : label;
};
