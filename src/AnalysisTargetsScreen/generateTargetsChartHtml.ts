import { ResultsPercentageResponse } from "../api/resultsPercentage";

export interface GenerateTargetsChartHtmlOptions {
  data: ResultsPercentageResponse;
  title: string;
  subtitle?: string;
  greenThreshold: number;
  orangeThreshold: number;
  metricMode?: "percentage" | "turnover" | "onLoan" | "shelfFullness" | "annualTurnover" | "acquiredLastYear" | "acquiredLast5Years";
  higherIsBetter?: boolean;
  maxBarScale?: number;
}

/** Safely serialise an object for embedding inside a <script> tag. */
const safeJson = (obj: unknown): string =>
  JSON.stringify(obj).replace(/<\/script>/gi, "<\\/script>");

/**
 * Generates a self-contained interactive HTML string for an AnalysisTargets
 * chart.  The HTML uses vanilla JS only (no CDN dependencies) so it works
 * offline and can be shared as a single file.
 *
 * Features:
 *  - Overall summary bar at the top
 *  - Two-column layout: Libraries (left) | Collections (right)
 *  - Horizontal bars with traffic-light colours matching app thresholds
 *  - Click a library bar to cross-filter the collections column
 *  - Click a collection bar to cross-filter the libraries column
 *  - Sort toggles (high→low / low→high) on each column
 *  - Count text below each bar (matching / total)
 *  - Threshold indicator lines on bars
 *  - Responsive: stacks to single column below 600 px
 */
export function generateTargetsChartHtml(
  options: GenerateTargetsChartHtmlOptions,
): string {
  const {
    data,
    title,
    subtitle,
    greenThreshold,
    orangeThreshold,
    metricMode = "percentage",
    higherIsBetter = false,
    maxBarScale = 100,
  } = options;

  const generatedDate = new Date().toLocaleDateString("en-AU", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  const configObj = {
    title,
    subtitle: subtitle ?? "",
    greenThreshold,
    orangeThreshold,
    metricMode,
    higherIsBetter,
    maxBarScale,
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #f0f2f5;
      color: #1a1a1a;
      padding: 16px;
      min-height: 100vh;
    }
    .card {
      background: #fff;
      border-radius: 12px;
      padding: 20px 24px 24px;
      max-width: 1040px;
      margin: 0 auto;
      box-shadow: 0 2px 12px rgba(0,0,0,0.10);
    }
    h1.chart-title { font-size: 21px; font-weight: 700; margin-bottom: 3px; }
    p.chart-subtitle { font-size: 13px; color: #666; margin-bottom: 18px; }

    /* ── summary ─────────────────────────────────────────────────────── */
    .summary {
      background: #f7f8fa;
      border: 1px solid #e4e7ec;
      border-radius: 8px;
      padding: 14px 16px;
      margin-bottom: 20px;
    }
    .summary-row { display: flex; align-items: center; gap: 10px; }
    .summary-label { font-size: 12px; font-weight: 700; color: #555; width: 60px; flex-shrink: 0; }
    .summary-bar-track {
      flex: 1; height: 14px; background: #e4e7ec; border-radius: 7px;
      overflow: hidden; position: relative;
    }
    .summary-bar-fill { height: 100%; border-radius: 7px; }
    .summary-threshold {
      position: absolute; top: 0; bottom: 0; width: 2px; opacity: 0.9;
    }
    .summary-value { font-size: 14px; font-weight: 700; min-width: 52px; text-align: right; }
    .summary-count { font-size: 11px; color: #888; margin-top: 6px; margin-left: 70px; }

    /* ── clear button ────────────────────────────────────────────────── */
    #clear-btn {
      display: none; align-items: center; gap: 5px;
      border: none; background: #3478f6; color: #fff;
      border-radius: 14px; padding: 5px 13px; cursor: pointer;
      font-size: 12px; font-weight: 600; margin-bottom: 14px;
    }
    #clear-btn.visible { display: inline-flex; }
    #clear-btn:hover { background: #2463d4; }

    /* ── two-column layout ───────────────────────────────────────────── */
    .columns { display: flex; gap: 1px; align-items: flex-start; }
    .column { flex: 1; min-width: 0; padding: 0 12px; }
    .column:first-child { padding-left: 0; }
    .column:last-child { padding-right: 0; }
    .col-divider { width: 1px; background: #e4e7ec; align-self: stretch; flex-shrink: 0; }

    .column-header {
      display: flex; align-items: center; justify-content: space-between;
      margin-bottom: 8px;
    }
    .column-title {
      font-size: 11px; font-weight: 700; text-transform: uppercase;
      letter-spacing: 0.6px; color: #444;
    }
    .col-filter-count { font-weight: 400; font-size: 11px; color: #888; }
    .sort-btn {
      background: none; border: 1px solid #d0d5dd; border-radius: 5px;
      cursor: pointer; font-size: 11px; padding: 3px 9px; color: #555;
      user-select: none;
    }
    .sort-btn:hover { background: #f2f4f7; }
    .col-inner-divider { height: 1px; background: #e4e7ec; margin-bottom: 10px; opacity: 0.7; }

    /* ── bar rows ────────────────────────────────────────────────────── */
    .bars-wrapper { position: relative; }
    .bar-row {
      display: flex; align-items: center; gap: 8px;
      margin-bottom: 2px; padding: 2px 4px; border-radius: 4px;
      cursor: pointer; user-select: none;
      transition: background 0.12s;
      border-left: 3px solid transparent;
    }
    .bar-row:hover { background: #f5f7fa; }
    .bar-row.highlighted {
      background: #eef4ff;
      border-left-color: #3478f6;
    }
    .bar-row.dimmed { opacity: 0.32; pointer-events: none; }
    .bar-label {
      font-size: 11px; width: 68px; flex-shrink: 0;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      color: #333;
    }
    .bar-label.bold { font-weight: 700; }
    .bar-track {
      flex: 1; height: 18px; background: #e4e7ec; border-radius: 3px;
      overflow: hidden; position: relative;
    }
    .bar-fill { height: 100%; border-radius: 3px; }
    .bar-value {
      font-size: 11px; font-weight: 700; width: 46px; text-align: right; flex-shrink: 0;
    }
    .count-text {
      font-size: 10px; color: #999; margin-left: 83px; margin-bottom: 5px;
      line-height: 1.2;
    }
    .count-text.dimmed { opacity: 0.35; }

    /* ── threshold overlay (over bars section) ───────────────────────── */
    .threshold-overlay {
      position: absolute; top: 0; bottom: 0;
      left: 83px;   /* 68 label + 8 gap + 4 row-padding + 3 border */
      right: 54px;  /* 46 value + 8 gap */
      pointer-events: none;
    }
    .threshold-line-overlay {
      position: absolute; top: 0; bottom: 0; width: 2px; opacity: 0.7;
    }

    /* ── empty state ─────────────────────────────────────────────────── */
    .empty-state {
      font-size: 13px; color: #aaa; padding: 16px 0; font-style: italic;
    }

    /* ── footer ──────────────────────────────────────────────────────── */
    .footer {
      font-size: 10px; color: #bbb; margin-top: 22px; text-align: right;
    }

    @media (max-width: 600px) {
      body { padding: 10px; }
      .columns { flex-direction: column; gap: 20px; }
      .col-divider { display: none; }
      .column { padding: 0; }
    }
  </style>
</head>
<body>
<div class="card">
  <h1 class="chart-title" id="chart-title"></h1>
  <p class="chart-subtitle" id="chart-subtitle"></p>

  <div class="summary" id="summary-section"></div>

  <button id="clear-btn" onclick="clearSelection()">&#x2715; Clear selection</button>

  <div class="columns">
    <div class="column" id="lib-column">
      <div class="column-header">
        <span class="column-title">Libraries <span class="col-filter-count" id="lib-filter-count"></span></span>
        <button class="sort-btn" id="lib-sort-btn" onclick="toggleLibSort()">&#x2193; High&#x2192;Low</button>
      </div>
      <div class="col-inner-divider"></div>
      <div class="bars-wrapper" id="lib-bars"></div>
    </div>

    <div class="col-divider" id="col-divider"></div>

    <div class="column" id="col-column">
      <div class="column-header">
        <span class="column-title">Collections <span class="col-filter-count" id="col-filter-count"></span></span>
        <button class="sort-btn" id="col-sort-btn" onclick="toggleColSort()">&#x2193; High&#x2192;Low</button>
      </div>
      <div class="col-inner-divider"></div>
      <div class="bars-wrapper" id="col-bars"></div>
    </div>
  </div>

  <p class="footer">Generated ${generatedDate} &middot; Collection Paradise</p>
</div>

<script>
var DATA = ${safeJson(data)};
var CONFIG = ${safeJson(configObj)};

var libSortOrder = 'desc';
var colSortOrder = 'desc';
var selectedLibraries = [];
var selectedCollections = [];

var TRAFFIC_GREEN = '#2E9E5B';
var TRAFFIC_AMBER = '#E8A838';
var TRAFFIC_RED   = '#D93025';

function getBarColor(value) {
  var g = CONFIG.greenThreshold, o = CONFIG.orangeThreshold;
  if (CONFIG.higherIsBetter) {
    if (value > g) return TRAFFIC_GREEN;
    if (value > o) return TRAFFIC_AMBER;
    return TRAFFIC_RED;
  }
  if (value < g) return TRAFFIC_GREEN;
  if (value < o) return TRAFFIC_AMBER;
  return TRAFFIC_RED;
}

function sumCollectionDays(collections) {
  var total = 0;
  for (var i = 0; i < (collections || []).length; i++) {
    total += collections[i].totalDays || 0;
  }
  return total;
}

function sumCollectionCheckouts(collections) {
  var total = 0;
  for (var i = 0; i < (collections || []).length; i++) {
    total += collections[i].totalCheckouts || 0;
  }
  return total;
}

function libraryDays(lib) {
  return lib.totalDays != null ? lib.totalDays : sumCollectionDays(lib.collections || []);
}

function libraryCheckouts(lib) {
  return lib.totalCheckouts != null ? lib.totalCheckouts : sumCollectionCheckouts(lib.collections || []);
}

function computeMetric(item) {
  var mode = CONFIG.metricMode;
  if (mode === 'acquiredLastYear') {
    return item.totalItems > 0 ? ((item.acquiredLastYear || 0) / item.totalItems) * 100 : 0;
  }
  if (mode === 'acquiredLast5Years') {
    return item.totalItems > 0 ? ((item.acquiredLast5Years || 0) / item.totalItems) * 100 : 0;
  }
  if (mode === 'annualTurnover') {
    var totalDays = item.totalDays || 0;
    return totalDays > 0 ? ((item.totalCheckouts || 0) / totalDays) * 365 : 0;
  }
  if (mode === 'turnover') {
    var denom = item.totalItems || 0;
    return denom > 0 ? (item.totalCheckouts || 0) / denom : 0;
  }
  if (mode === 'onLoan') {
    var total = (item.onLoan || 0) + (item.onShelf || 0);
    return total > 0 ? ((item.onLoan || 0) / total) * 100 : 0;
  }
  if (mode === 'shelfFullness') {
    if (item.shelfCapacityMm != null && item.shelfCapacityMm > 0) {
      return ((item.shelfWidthMm || 0) / item.shelfCapacityMm) * 100;
    }
    if (item.collections) {
      var wm = 0, cm = 0;
      for (var ci = 0; ci < item.collections.length; ci++) {
        var cc = item.collections[ci];
        if (cc.capacity != null && cc.averageWidth != null && cc.capacity > 0) {
          wm += cc.totalItems * cc.averageWidth;
          cm += cc.capacity * 1000;
        }
      }
      return cm > 0 ? (wm / cm) * 100 : 0;
    }
    if (item.capacity != null && item.capacity > 0 && item.averageWidth != null) {
      return (item.totalItems * item.averageWidth) / (item.capacity * 1000) * 100;
    }
    return 0;
  }
  return item.totalItems > 0 ? (item.matchingItems / item.totalItems) * 100 : 0;
}

function formatMetric(value) {
  if (CONFIG.metricMode === 'turnover' || CONFIG.metricMode === 'annualTurnover') return value.toFixed(1);
  return value.toFixed(1) + '%';
}

function num(n) { return (n || 0).toLocaleString(); }

function getCountText(item) {
  var mode = CONFIG.metricMode;
  if (mode === 'onLoan') return num(item.onLoan) + ' / ' + num(item.totalItems);
  if (mode === 'acquiredLastYear') {
    return num(item.acquiredLastYear) + ' / ' + num(item.totalItems) + ' acquired last year';
  }
  if (mode === 'acquiredLast5Years') {
    return num(item.acquiredLast5Years) + ' / ' + num(item.totalItems) + ' acquired last 5 yrs';
  }
  if (mode === 'annualTurnover') {
    return num(item.totalCheckouts) + ' checkouts / ' + num(item.totalDays) + ' days';
  }
  if (mode === 'turnover') {
    var d = item.totalItems || 0;
    return num(item.totalCheckouts) + ' checkouts / ' + num(d) + ' items';
  }
  if (mode === 'shelfFullness') {
    var capMm = 0;
    if (item.shelfCapacityMm != null) {
      capMm = item.shelfCapacityMm;
    } else if (item.collections) {
      for (var ci = 0; ci < item.collections.length; ci++) {
        if (item.collections[ci].capacity != null) capMm += item.collections[ci].capacity * 1000;
      }
    } else if (item.capacity != null) {
      capMm = item.capacity * 1000;
    }
    if (capMm > 0) return num(item.totalItems) + ' items / ' + (capMm / 1000).toFixed(1) + 'm';
    return num(item.totalItems) + ' items';
  }
  return num(item.matchingItems) + ' / ' + num(item.totalItems) + ' items';
}

function clampPct(value) {
  return Math.min(Math.max((value / CONFIG.maxBarScale) * 100, 0), 100);
}

function includes(arr, val) {
  for (var i = 0; i < arr.length; i++) if (arr[i] === val) return true;
  return false;
}

function without(arr, val) {
  var r = [];
  for (var i = 0; i < arr.length; i++) if (arr[i] !== val) r.push(arr[i]);
  return r;
}

function init() {
  document.getElementById('chart-title').textContent = CONFIG.title;
  var subEl = document.getElementById('chart-subtitle');
  if (CONFIG.subtitle) {
    subEl.textContent = CONFIG.subtitle;
  } else {
    subEl.style.display = 'none';
  }
  renderSummary();
  render();
}

function renderSummary() {
  var d = DATA;
  var value, countText;
  if (CONFIG.metricMode === 'annualTurnover') {
    var totalDays = d.totalDays;
    if (totalDays == null) {
      totalDays = 0;
      for (var li0 = 0; li0 < d.byLibrary.length; li0++) {
        totalDays += libraryDays(d.byLibrary[li0]);
      }
    }
    var totalCheckouts = d.totalCheckouts;
    if (totalCheckouts == null) {
      totalCheckouts = 0;
      for (var li1 = 0; li1 < d.byLibrary.length; li1++) {
        totalCheckouts += libraryCheckouts(d.byLibrary[li1]);
      }
    }
    value = totalDays > 0 ? (totalCheckouts / totalDays) * 365 : 0;
    countText = num(totalCheckouts) + ' checkouts / ' + num(totalDays) + ' days';
  } else if (CONFIG.metricMode === 'acquiredLastYear') {
    value = d.totalItemsInScope > 0 ? ((d.totalAcquiredLastYear || 0) / d.totalItemsInScope) * 100 : 0;
    countText = num(d.totalAcquiredLastYear) + ' / ' + num(d.totalItemsInScope) + ' acquired last year';
  } else if (CONFIG.metricMode === 'acquiredLast5Years') {
    value = d.totalItemsInScope > 0 ? ((d.totalAcquiredLast5Years || 0) / d.totalItemsInScope) * 100 : 0;
    countText = num(d.totalAcquiredLast5Years) + ' / ' + num(d.totalItemsInScope) + ' acquired last 5 years';
  } else if (CONFIG.metricMode === 'turnover') {
    var denom = d.totalItemsInScope || 0;
    value = denom > 0 ? (d.totalCheckouts || 0) / denom : 0;
    countText = num(d.totalCheckouts) + ' checkouts / ' + num(denom) + ' items';
  } else if (CONFIG.metricMode === 'onLoan') {
    var onLoan = d.totalOnLoan || 0;
    var onShelf = d.totalOnShelf || 0;
    var total = onLoan + onShelf;
    value = total > 0 ? (onLoan / total) * 100 : 0;
    countText = num(onLoan) + ' on loan / ' + num(d.totalItemsInScope) + ' items';
  } else if (CONFIG.metricMode === 'shelfFullness') {
    var totalWidthMm = 0, totalCapMm = 0;
    for (var li = 0; li < d.byLibrary.length; li++) {
      var cols = d.byLibrary[li].collections || [];
      for (var ci = 0; ci < cols.length; ci++) {
        var col = cols[ci];
        if (col.capacity != null && col.averageWidth != null && col.capacity > 0) {
          totalWidthMm += col.totalItems * col.averageWidth;
          totalCapMm += col.capacity * 1000;
        }
      }
    }
    value = totalCapMm > 0 ? (totalWidthMm / totalCapMm) * 100 : 0;
    countText = num(d.totalItemsInScope) + ' items / ' + (totalCapMm / 1000).toFixed(1) + 'm capacity';
  } else {
    value = d.overallPercentage;
    countText = num(d.totalMatchingItems) + ' / ' + num(d.totalItemsInScope) + ' items';
  }
  var color = getBarColor(value);
  var clamped = clampPct(value);
  var t1 = clampPct(CONFIG.greenThreshold);
  var t2 = clampPct(CONFIG.orangeThreshold);
  var el = document.getElementById('summary-section');
  el.innerHTML =
    '<div class="summary-row">' +
      '<span class="summary-label">Overall</span>' +
      '<div class="summary-bar-track">' +
        '<div class="summary-bar-fill" style="width:' + clamped + '%;background:' + color + '"></div>' +
        '<div class="summary-threshold" style="left:' + t1 + '%;background:#3478f6"></div>' +
        '<div class="summary-threshold" style="left:' + t2 + '%;background:#e8a838"></div>' +
      '</div>' +
      '<span class="summary-value" style="color:' + color + '">' + formatMetric(value) + '</span>' +
    '</div>' +
    '<div class="summary-count">' + countText + '</div>';
}

function aggregateCollections(libs) {
  var map = {};
  for (var i = 0; i < libs.length; i++) {
    var cols = libs[i].collections || [];
    for (var j = 0; j < cols.length; j++) {
      var col = cols[j];
      var code = col.collectionCode;
      if (map[code]) {
        map[code].matchingItems += col.matchingItems;
        map[code].matchingItemsIncludingLost += col.matchingItemsIncludingLost != null ? col.matchingItemsIncludingLost : col.matchingItems;
        map[code].totalItems += col.totalItems;
        map[code].totalCheckouts += col.totalCheckouts || 0;
        map[code].totalDays += col.totalDays || 0;
        map[code].totalCheckoutsTurnoverEligible += col.totalCheckoutsTurnoverEligible || 0;
        map[code].acquiredLastYear += col.acquiredLastYear || 0;
        map[code].acquiredLast5Years += col.acquiredLast5Years || 0;
        map[code].onLoan += col.onLoan || 0;
        map[code].onShelf += col.onShelf || 0;
        if (col.capacity != null && col.averageWidth != null) {
          map[code].shelfWidthMm += col.totalItems * col.averageWidth;
          map[code].shelfCapacityMm += col.capacity * 1000;
        }
      } else {
        map[code] = {
          collectionCode: code,
          matchingItems: col.matchingItems,
          matchingItemsIncludingLost: col.matchingItemsIncludingLost != null ? col.matchingItemsIncludingLost : col.matchingItems,
          totalItems: col.totalItems,
          totalCheckouts: col.totalCheckouts || 0,
          totalDays: col.totalDays || 0,
          totalCheckoutsTurnoverEligible: col.totalCheckoutsTurnoverEligible || 0,
          acquiredLastYear: col.acquiredLastYear || 0,
          acquiredLast5Years: col.acquiredLast5Years || 0,
          onLoan: col.onLoan || 0,
          onShelf: col.onShelf || 0,
          shelfWidthMm: col.capacity != null && col.averageWidth != null ? col.totalItems * col.averageWidth : 0,
          shelfCapacityMm: col.capacity != null ? col.capacity * 1000 : 0,
        };
      }
    }
  }
  var result = [];
  for (var k in map) {
    if (map.hasOwnProperty(k)) {
      var item = map[k];
      item.averageAnnualCheckouts = item.totalDays > 0 ? (item.totalCheckouts / item.totalDays) * 365 : 0;
      result.push(item);
    }
  }
  return result;
}

function sortItems(items, order) {
  var copy = items.slice();
  copy.sort(function(a, b) {
    return order === 'desc'
      ? computeMetric(b) - computeMetric(a)
      : computeMetric(a) - computeMetric(b);
  });
  return copy;
}

function render() {
  var hasSelection = selectedLibraries.length > 0 || selectedCollections.length > 0;
  var clearBtn = document.getElementById('clear-btn');
  if (hasSelection) clearBtn.classList.add('visible');
  else clearBtn.classList.remove('visible');

  // Libraries column: cross-filtered by collection selection
  var libsForLibCol = DATA.byLibrary;
  if (selectedCollections.length > 0) {
    var filtered = [];
    for (var i = 0; i < DATA.byLibrary.length; i++) {
      var lib = DATA.byLibrary[i];
      var matchingCols = [];
      var cols = lib.collections || [];
      for (var j = 0; j < cols.length; j++) {
        if (includes(selectedCollections, cols[j].collectionCode)) matchingCols.push(cols[j]);
      }
      if (matchingCols.length === 0) continue;
      var mi = 0, mil = 0, ti = 0, tc = 0, td = 0, ol = 0, os = 0, swm = 0, scm = 0;
      for (var k = 0; k < matchingCols.length; k++) {
        var c = matchingCols[k];
        mi += c.matchingItems;
        mil += c.matchingItemsIncludingLost != null ? c.matchingItemsIncludingLost : c.matchingItems;
        ti += c.totalItems;
        tc += c.totalCheckouts || 0;
        td += c.totalDays || 0;
        ol += c.onLoan || 0;
        os += c.onShelf || 0;
        if (c.capacity != null && c.averageWidth != null) {
          swm += c.totalItems * c.averageWidth;
          scm += c.capacity * 1000;
        }
      }
      filtered.push({
        libraryCode: lib.libraryCode,
        matchingItems: mi, matchingItemsIncludingLost: mil,
        totalItems: ti, totalCheckouts: tc, onLoan: ol, onShelf: os,
        totalDays: td,
        averageAnnualCheckouts: td > 0 ? (tc / td) * 365 : 0,
        shelfWidthMm: swm, shelfCapacityMm: scm,
        collections: lib.collections,
      });
    }
    libsForLibCol = filtered;
  }

  // Collections column: cross-filtered by library selection
  var libsForColCol = selectedLibraries.length > 0
    ? DATA.byLibrary.filter(function(l) { return includes(selectedLibraries, l.libraryCode); })
    : DATA.byLibrary;

  renderLibrariesColumn(libsForLibCol);
  renderCollectionsColumn(libsForColCol);
}

function makeOverlay() {
  var overlay = document.createElement('div');
  overlay.className = 'threshold-overlay';
  var t1 = clampPct(CONFIG.greenThreshold);
  var t2 = clampPct(CONFIG.orangeThreshold);
  overlay.innerHTML =
    '<div class="threshold-line-overlay" style="left:' + t1 + '%;background:#3478f6"></div>' +
    '<div class="threshold-line-overlay" style="left:' + t2 + '%;background:#e8a838"></div>';
  return overlay;
}

function renderLibrariesColumn(libs) {
  var collectionFilterActive = selectedCollections.length > 0;
  var libraryFilterActive = selectedLibraries.length > 0;
  var sorted = sortItems(libs, libSortOrder);

  var countEl = document.getElementById('lib-filter-count');
  if (libraryFilterActive) countEl.textContent = '(' + selectedLibraries.length + ' selected)';
  else if (collectionFilterActive) countEl.textContent = '(' + libs.length + ' matched)';
  else countEl.textContent = '';

  var container = document.getElementById('lib-bars');
  container.innerHTML = '';

  if (sorted.length === 0) {
    var empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No libraries available';
    container.appendChild(empty);
    return;
  }

  for (var i = 0; i < sorted.length; i++) {
    var lib = sorted[i];
    if (lib.totalDays == null) lib.totalDays = libraryDays(lib);
    if (lib.totalCheckouts == null) lib.totalCheckouts = libraryCheckouts(lib);
    var value = computeMetric(lib);
    var color = getBarColor(value);
    var clamped = clampPct(value);
    var isSelected = includes(selectedLibraries, lib.libraryCode);
    var isHighlighted = isSelected || (collectionFilterActive && !libraryFilterActive);
    var isDimmed = libraryFilterActive && !isSelected;

    var row = document.createElement('div');
    row.className = 'bar-row' + (isHighlighted ? ' highlighted' : '') + (isDimmed ? ' dimmed' : '');
    row.innerHTML =
      '<span class="bar-label' + (isHighlighted ? ' bold' : '') + '" title="' + escHtml(lib.libraryCode) + '">' + escHtml(lib.libraryCode) + '</span>' +
      '<div class="bar-track"><div class="bar-fill" style="width:' + clamped + '%;background:' + color + '"></div></div>' +
      '<span class="bar-value" style="color:' + color + '">' + formatMetric(value) + '</span>';
    (function(code) {
      row.addEventListener('click', function() { toggleLibrary(code); });
    })(lib.libraryCode);
    container.appendChild(row);

    var countRow = document.createElement('div');
    countRow.className = 'count-text' + (isDimmed ? ' dimmed' : '');
    countRow.textContent = getCountText(lib);
    container.appendChild(countRow);
  }

  container.appendChild(makeOverlay());
}

function renderCollectionsColumn(libs) {
  var libraryFilterActive = selectedLibraries.length > 0;
  var collectionFilterActive = selectedCollections.length > 0;
  var aggregated = aggregateCollections(libs);
  var sorted = sortItems(aggregated, colSortOrder);

  var countEl = document.getElementById('col-filter-count');
  if (collectionFilterActive) countEl.textContent = '(' + selectedCollections.length + ' selected)';
  else if (libraryFilterActive) countEl.textContent = '(' + aggregated.length + ' matched)';
  else countEl.textContent = '';

  var container = document.getElementById('col-bars');
  container.innerHTML = '';

  if (sorted.length === 0) {
    var empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No collections available';
    container.appendChild(empty);
    return;
  }

  for (var i = 0; i < sorted.length; i++) {
    var col = sorted[i];
    var value = computeMetric(col);
    var color = getBarColor(value);
    var clamped = clampPct(value);
    var isSelected = includes(selectedCollections, col.collectionCode);
    var isHighlighted = isSelected || (libraryFilterActive && !collectionFilterActive);
    var isDimmed = collectionFilterActive && !isSelected;

    var row = document.createElement('div');
    row.className = 'bar-row' + (isHighlighted ? ' highlighted' : '') + (isDimmed ? ' dimmed' : '');
    row.innerHTML =
      '<span class="bar-label' + (isHighlighted ? ' bold' : '') + '" title="' + escHtml(col.collectionCode) + '">' + escHtml(col.collectionCode) + '</span>' +
      '<div class="bar-track"><div class="bar-fill" style="width:' + clamped + '%;background:' + color + '"></div></div>' +
      '<span class="bar-value" style="color:' + color + '">' + formatMetric(value) + '</span>';
    (function(code) {
      row.addEventListener('click', function() { toggleCollection(code); });
    })(col.collectionCode);
    container.appendChild(row);

    var countRow = document.createElement('div');
    countRow.className = 'count-text' + (isDimmed ? ' dimmed' : '');
    countRow.textContent = getCountText(col);
    container.appendChild(countRow);
  }

  container.appendChild(makeOverlay());
}

function toggleLibrary(code) {
  if (includes(selectedLibraries, code)) selectedLibraries = without(selectedLibraries, code);
  else selectedLibraries = selectedLibraries.concat([code]);
  render();
}

function toggleCollection(code) {
  if (includes(selectedCollections, code)) selectedCollections = without(selectedCollections, code);
  else selectedCollections = selectedCollections.concat([code]);
  render();
}

function clearSelection() {
  selectedLibraries = [];
  selectedCollections = [];
  render();
}

function toggleLibSort() {
  libSortOrder = libSortOrder === 'desc' ? 'asc' : 'desc';
  document.getElementById('lib-sort-btn').innerHTML =
    libSortOrder === 'desc' ? '&#x2193; High&#x2192;Low' : '&#x2191; Low&#x2192;High';
  render();
}

function toggleColSort() {
  colSortOrder = colSortOrder === 'desc' ? 'asc' : 'desc';
  document.getElementById('col-sort-btn').innerHTML =
    colSortOrder === 'desc' ? '&#x2193; High&#x2192;Low' : '&#x2191; Low&#x2192;High';
  render();
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

init();
</script>
</body>
</html>`;
}
