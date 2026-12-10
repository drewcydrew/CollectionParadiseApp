const DEFAULT_VISIBLE_LIMIT = 20;
// Title charts are capped at 100 items by the API, so this selects all of them.
const TITLE_CHART_VISIBLE_LIMIT = 100;

const TITLE_CHART_SECTIONS = new Set(["top titles", "top authors"]);

export const getDefaultVisibleLimit = (sectionTitle?: string): number =>
  TITLE_CHART_SECTIONS.has(sectionTitle?.trim().toLowerCase() ?? "")
    ? TITLE_CHART_VISIBLE_LIMIT
    : DEFAULT_VISIBLE_LIMIT;
