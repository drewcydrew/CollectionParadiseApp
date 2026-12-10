import { TargetsChartExportSnapshot, formatMetric } from "./targetsChartExportUtils";

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");

const safeJson = (obj: unknown): string =>
  JSON.stringify(obj).replace(/<\/script>/gi, "<\\/script>");

export const generateTargetsChartHtmlV2 = (
  snapshot: TargetsChartExportSnapshot,
): string => {
  const generatedDate = new Date().toLocaleDateString("en-AU", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  const overallMetric = formatMetric(
    snapshot.header.metricAverage,
    snapshot.chartType,
  );

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(snapshot.title)}</title>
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

    .summary {
      background: #f7f8fa;
      border: 1px solid #e4e7ec;
      border-radius: 8px;
      padding: 14px 16px;
      margin-bottom: 18px;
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
      background: #3478f6;
    }
    .summary-value { font-size: 14px; font-weight: 700; min-width: 52px; text-align: right; }
    .summary-count { font-size: 11px; color: #888; margin-top: 6px; margin-left: 70px; line-height: 1.45; }

    #clear-btn {
      display: none; align-items: center; gap: 5px;
      border: none; background: #3478f6; color: #fff;
      border-radius: 14px; padding: 5px 13px; cursor: pointer;
      font-size: 12px; font-weight: 600; margin-bottom: 14px;
    }
    #clear-btn.visible { display: inline-flex; }
    #clear-btn:hover { background: #2463d4; }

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
    .bar-threshold {
      position: absolute; top: 0; bottom: 0; width: 2px; background: #3478f6; opacity: 0.85;
    }
    .bar-value {
      font-size: 11px; font-weight: 700; width: 46px; text-align: right; flex-shrink: 0;
    }
    .count-text {
      font-size: 10px; color: #999; margin-left: 83px; margin-bottom: 5px;
      line-height: 1.2;
    }
    .count-text.dimmed { opacity: 0.35; }

    .empty-state {
      font-size: 13px; color: #aaa; padding: 16px 0; font-style: italic;
    }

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
  <h1 class="chart-title">${escapeHtml(snapshot.title)}</h1>
  ${snapshot.subtitle ? `<p class="chart-subtitle">${escapeHtml(snapshot.subtitle)}</p>` : ""}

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

    <div class="col-divider"></div>

    <div class="column" id="col-column">
      <div class="column-header">
        <span class="column-title">Collections <span class="col-filter-count" id="col-filter-count"></span></span>
        <button class="sort-btn" id="col-sort-btn" onclick="toggleColSort()">&#x2193; High&#x2192;Low</button>
      </div>
      <div class="col-inner-divider"></div>
      <div class="bars-wrapper" id="col-bars"></div>
    </div>
  </div>

  <p class="footer">Generated ${escapeHtml(generatedDate)} &middot; Collection Paradise</p>
</div>

<script>
var SNAPSHOT = ${safeJson(snapshot)};
var OVERALL_METRIC_TEXT = ${safeJson(overallMetric || "Metric: -")};

var TRAFFIC_GREEN = "#2E9E5B";
var TRAFFIC_AMBER = "#E8A838";
var TRAFFIC_RED = "#D93025";

var libSortOrder = "desc";
var colSortOrder = "desc";
var selectedLibraries = (SNAPSHOT.selectedLibraryCodes || []).slice();
var selectedCollections = (SNAPSHOT.selectedCollectionCodes || []).slice();

function isLifetimeTurnoverChart() {
  return SNAPSHOT.chartType === "lifetimeturnover";
}

function isAnnualTurnoverChart() {
  return SNAPSHOT.chartType === "annualturnover";
}

function isRelativeUseChart() {
  return SNAPSHOT.chartType === "relativeuse";
}

function isTurnoverChart() {
  return isLifetimeTurnoverChart() || isAnnualTurnoverChart() || isRelativeUseChart();
}

function formatMetricValue(value) {
  if (isLifetimeTurnoverChart() || isRelativeUseChart()) return value.toFixed(2) + "x";
  if (isAnnualTurnoverChart()) return value.toFixed(2);
  return value.toFixed(2) + "%";
}

function thresholdText(value) {
  if (value == null) return "No target";
  var op = SNAPSHOT.higherIsBetter ? ">=" : "<=";
  if (isLifetimeTurnoverChart() || isRelativeUseChart()) return "Target " + op + " " + value.toFixed(2) + "x";
  if (isAnnualTurnoverChart()) return "Target " + op + " " + value.toFixed(2) + " annual";
  return "Target " + op + " " + value.toFixed(2) + "%";
}

function formatMetricText(value) {
  if (value == null) return "Metric: -";
  if (SNAPSHOT.chartType === "grubby") {
    return "Metric >= " + value.toFixed(2) + " checkouts";
  }
  if (SNAPSHOT.chartType === "dead") {
    return "Metric >= " + value.toFixed(2) + " months inactive";
  }
  if (SNAPSHOT.chartType === "doa" || SNAPSHOT.chartType === "age") {
    return "Metric >= " + value.toFixed(2) + " months old";
  }
  if (SNAPSHOT.chartType === "relativeuse") {
    return "Metric = " + value.toFixed(2) + "x library average";
  }
  return "";
}

function getBarColor(metricValue, thresholdValue) {
  if (thresholdValue == null) return TRAFFIC_AMBER;
  if (SNAPSHOT.higherIsBetter) {
    return metricValue >= thresholdValue ? TRAFFIC_GREEN : TRAFFIC_RED;
  }
  return metricValue <= thresholdValue ? TRAFFIC_GREEN : TRAFFIC_RED;
}

function clampPercent(value) {
  return Math.max(0, Math.min(100, value));
}

function toBarPercent(metricValue, scaleMax) {
  if (!isTurnoverChart()) return clampPercent(metricValue);
  if (!scaleMax || scaleMax <= 0) return 0;
  return clampPercent((metricValue / scaleMax) * 100);
}

function includes(arr, value) {
  return arr.indexOf(value) >= 0;
}

function without(arr, value) {
  var result = [];
  for (var i = 0; i < arr.length; i++) {
    if (arr[i] !== value) result.push(arr[i]);
  }
  return result;
}

function relativeUseValue(checkouts, items, sectionCheckouts, sectionItems) {
  if (checkouts == null || items == null || sectionCheckouts == null || sectionItems == null) return 0;
  if (items <= 0 || sectionCheckouts <= 0 || sectionItems <= 0) return 0;
  var checkoutShare = checkouts / sectionCheckouts;
  var itemShare = items / sectionItems;
  if (itemShare <= 0) return 0;
  return checkoutShare / itemShare;
}

function toMetricValue(matchingItems, totalItems, sectionCheckouts, sectionItems) {
  if (isAnnualTurnoverChart()) {
    return totalItems > 0 ? (matchingItems / totalItems) * 365 : 0;
  }
  if (isRelativeUseChart()) {
    if (sectionCheckouts == null || sectionItems == null) return 1;
    return relativeUseValue(matchingItems, totalItems, sectionCheckouts, sectionItems);
  }
  if (isLifetimeTurnoverChart()) {
    return totalItems > 0 ? matchingItems / totalItems : 0;
  }
  return totalItems > 0 ? (matchingItems / totalItems) * 100 : 0;
}

function averageNullable(values) {
  var valid = [];
  for (var i = 0; i < values.length; i++) {
    var value = values[i];
    if (typeof value === "number" && isFinite(value)) {
      valid.push(value);
    }
  }

  if (!valid.length) return null;

  var total = 0;
  for (var j = 0; j < valid.length; j++) {
    total += valid[j];
  }

  return total / valid.length;
}

function aggregateByKey(rows, keyField) {
  var map = {};

  var sectionCheckouts = 0;
  var sectionItems = 0;
  for (var i = 0; i < rows.length; i++) {
    sectionCheckouts += rows[i].matchingItems || 0;
    sectionItems += rows[i].totalItems || 0;
  }

  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var key = row[keyField];

    if (!map[key]) {
      map[key] = {
        code: key,
        matchingItems: 0,
        totalItems: 0,
        thresholdWeightedSum: 0,
        thresholdWeight: 0,
        metricSum: 0,
        metricCount: 0,
        thresholdValue: null,
        metricValue: null,
        percentage: 0,
      };
    }

    var acc = map[key];
    acc.matchingItems += row.matchingItems || 0;
    acc.totalItems += row.totalItems || 0;

    if (row.thresholdValue != null && row.totalItems > 0) {
      acc.thresholdWeightedSum += row.thresholdValue * row.totalItems;
      acc.thresholdWeight += row.totalItems;
    }

    if (row.metricValue != null) {
      acc.metricSum += row.metricValue;
      acc.metricCount += 1;
    }
  }

  var aggregated = [];
  for (var code in map) {
    if (!map.hasOwnProperty(code)) continue;

    var item = map[code];
    item.percentage = toMetricValue(item.matchingItems, item.totalItems, sectionCheckouts, sectionItems);
    item.thresholdValue = item.thresholdWeight > 0
      ? item.thresholdWeightedSum / item.thresholdWeight
      : null;
    item.metricValue = item.metricCount > 0
      ? item.metricSum / item.metricCount
      : null;

    aggregated.push({
      code: item.code,
      matchingItems: item.matchingItems,
      totalItems: item.totalItems,
      percentage: item.percentage,
      thresholdValue: item.thresholdValue,
      metricValue: item.metricValue,
    });
  }

  return aggregated;
}

function getVisibleLibraries() {
  if (!selectedCollections.length) {
    return SNAPSHOT.libraries.slice();
  }

  var filteredPairs = [];
  var pairRows = SNAPSHOT.pairRows || [];
  for (var i = 0; i < pairRows.length; i++) {
    var row = pairRows[i];
    if (includes(selectedCollections, row.collectionCode)) {
      filteredPairs.push(row);
    }
  }

  return aggregateByKey(filteredPairs, "libraryCode");
}

function getVisibleCollections() {
  if (!selectedLibraries.length) {
    return SNAPSHOT.collections.slice();
  }

  var filteredPairs = [];
  var pairRows = SNAPSHOT.pairRows || [];
  for (var i = 0; i < pairRows.length; i++) {
    var row = pairRows[i];
    if (includes(selectedLibraries, row.libraryCode)) {
      filteredPairs.push(row);
    }
  }

  return aggregateByKey(filteredPairs, "collectionCode");
}

function getCountText(item) {
  if (isLifetimeTurnoverChart()) {
    return item.matchingItems.toLocaleString() + " checkouts / " + item.totalItems.toLocaleString() + " items";
  }
  if (isAnnualTurnoverChart()) {
    return item.matchingItems.toLocaleString() + " checkouts / " + item.totalItems.toLocaleString() + " days";
  }
  if (SNAPSHOT.chartType === "percentonloan") {
    return item.matchingItems.toLocaleString() + " on loan / " + item.totalItems.toLocaleString() + " items";
  }
  if (SNAPSHOT.chartType === "relativeuse") {
    return item.matchingItems.toFixed(1) + "x relative use / " + item.totalItems.toFixed(1) + " ratio";
  }
  if (SNAPSHOT.chartType === "shelffill") {
    return item.matchingItems.toFixed(1) + "m filled / " + item.totalItems.toFixed(1) + "m capacity";
  }
  return item.matchingItems.toLocaleString() + " / " + item.totalItems.toLocaleString() + " items";
}

function renderSummary(libraries, collections) {
  var overallMatchingItems = 0;
  var overallTotalItems = 0;
  var thresholdValues = [];
  var metricValues = [];

  for (var idx = 0; idx < libraries.length; idx++) {
    var lib = libraries[idx];
    overallMatchingItems += lib.matchingItems || 0;
    overallTotalItems += lib.totalItems || 0;
    thresholdValues.push(lib.thresholdValue);
    metricValues.push(lib.metricValue);
  }

  var overall = {
    matchingItems: overallMatchingItems,
    totalItems: overallTotalItems,
    percentage: toMetricValue(overallMatchingItems, overallTotalItems, overallMatchingItems, overallTotalItems),
  };

  var threshold = averageNullable(thresholdValues);
  var metric = averageNullable(metricValues);
  var metricText = formatMetricText(metric);

  var scaleCandidates = [overall.percentage];
  if (threshold != null) scaleCandidates.push(threshold);

  for (var i = 0; i < libraries.length; i++) {
    scaleCandidates.push(libraries[i].percentage);
    if (libraries[i].thresholdValue != null) scaleCandidates.push(libraries[i].thresholdValue);
  }

  for (var j = 0; j < collections.length; j++) {
    scaleCandidates.push(collections[j].percentage);
    if (collections[j].thresholdValue != null) scaleCandidates.push(collections[j].thresholdValue);
  }

  var scaleMax = isTurnoverChart() ? Math.max(1, Math.max.apply(null, scaleCandidates)) : 100;
  var color = getBarColor(overall.percentage, threshold);
  var width = toBarPercent(overall.percentage, scaleMax);
  var thresholdOffset = threshold == null ? null : toBarPercent(threshold, scaleMax);

  var summaryHtml =
    '<div class="summary-row">' +
      '<span class="summary-label">Overall</span>' +
      '<div class="summary-bar-track">' +
        '<div class="summary-bar-fill" style="width:' + width + '%;background:' + color + '"></div>' +
        (thresholdOffset == null ? '' : '<div class="summary-threshold" style="left:' + thresholdOffset + '%"></div>') +
      '</div>' +
      '<span class="summary-value" style="color:' + color + '">' + formatMetricValue(overall.percentage) + '</span>' +
    '</div>' +
    '<div class="summary-count">' +
      getCountText(overall) +
      ' | ' + escapeHtml(thresholdText(threshold)) +
      (metricText ? ' | ' + escapeHtml(metricText) : '') +
      '<br />Selected Libraries: ' + escapeHtml(selectedLibraries.length ? selectedLibraries.join(', ') : 'All displayed') +
      '<br />Selected Collections: ' + escapeHtml(selectedCollections.length ? selectedCollections.join(', ') : 'All displayed') +
    '</div>';

  document.getElementById("summary-section").innerHTML = summaryHtml;
}

function sortRows(rows, order) {
  var copy = rows.slice();
  copy.sort(function(a, b) {
    return order === "desc"
      ? b.percentage - a.percentage
      : a.percentage - b.percentage;
  });
  return copy;
}

function renderColumn(config) {
  var sorted = sortRows(config.rows, config.sortOrder);

  var countEl = document.getElementById(config.countElementId);
  if (config.activeSelection.length > 0) {
    countEl.textContent = "(" + config.activeSelection.length + " selected)";
  } else if (config.oppositeFilterActive) {
    countEl.textContent = "(" + config.rows.length + " matched)";
  } else {
    countEl.textContent = "";
  }

  var scaleCandidates = [];
  for (var i = 0; i < sorted.length; i++) {
    scaleCandidates.push(sorted[i].percentage);
    if (sorted[i].thresholdValue != null) {
      scaleCandidates.push(sorted[i].thresholdValue);
    }
  }
  var scaleMax = isTurnoverChart()
    ? Math.max(1, scaleCandidates.length ? Math.max.apply(null, scaleCandidates) : 1)
    : 100;

  var container = document.getElementById(config.containerId);
  container.innerHTML = "";

  if (!sorted.length) {
    var empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "No rows available";
    container.appendChild(empty);
    return;
  }

  for (var j = 0; j < sorted.length; j++) {
    var row = sorted[j];
    var isSelected = includes(config.activeSelection, row.code);
    var isHighlighted = isSelected || (config.oppositeFilterActive && !config.activeSelection.length);
    var isDimmed = !!config.activeSelection.length && !isSelected;

    var color = getBarColor(row.percentage, row.thresholdValue);
    var width = toBarPercent(row.percentage, scaleMax);
    var thresholdOffset = row.thresholdValue == null ? null : toBarPercent(row.thresholdValue, scaleMax);

    var rowEl = document.createElement("div");
    rowEl.className =
      "bar-row" +
      (isHighlighted ? " highlighted" : "") +
      (isDimmed ? " dimmed" : "");

    rowEl.innerHTML =
      '<span class="bar-label' + (isHighlighted ? ' bold' : '') + '" title="' + escapeHtml(row.code) + '">' + escapeHtml(row.code) + '</span>' +
      '<div class="bar-track">' +
        '<div class="bar-fill" style="width:' + width + '%;background:' + color + '"></div>' +
        (thresholdOffset == null ? '' : '<div class="bar-threshold" style="left:' + thresholdOffset + '%"></div>') +
      '</div>' +
      '<span class="bar-value" style="color:' + color + '">' + formatMetricValue(row.percentage) + '</span>';

    (function(code) {
      rowEl.addEventListener("click", function() {
        config.onToggle(code);
      });
    })(row.code);

    container.appendChild(rowEl);

    var countRow = document.createElement("div");
    countRow.className = "count-text" + (isDimmed ? " dimmed" : "");
    countRow.textContent = getCountText(row);
    container.appendChild(countRow);
  }
}

function render() {
  var hasSelection = selectedLibraries.length > 0 || selectedCollections.length > 0;
  var clearBtn = document.getElementById("clear-btn");
  if (hasSelection) clearBtn.classList.add("visible");
  else clearBtn.classList.remove("visible");

  var visibleLibraries = getVisibleLibraries();
  var visibleCollections = getVisibleCollections();

  renderSummary(visibleLibraries, visibleCollections);

  renderColumn({
    rows: visibleLibraries,
    sortOrder: libSortOrder,
    containerId: "lib-bars",
    countElementId: "lib-filter-count",
    activeSelection: selectedLibraries,
    oppositeFilterActive: selectedCollections.length > 0,
    onToggle: toggleLibrary,
  });

  renderColumn({
    rows: visibleCollections,
    sortOrder: colSortOrder,
    containerId: "col-bars",
    countElementId: "col-filter-count",
    activeSelection: selectedCollections,
    oppositeFilterActive: selectedLibraries.length > 0,
    onToggle: toggleCollection,
  });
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
  libSortOrder = libSortOrder === "desc" ? "asc" : "desc";
  document.getElementById("lib-sort-btn").innerHTML =
    libSortOrder === "desc" ? "&#x2193; High&#x2192;Low" : "&#x2191; Low&#x2192;High";
  render();
}

function toggleColSort() {
  colSortOrder = colSortOrder === "desc" ? "asc" : "desc";
  document.getElementById("col-sort-btn").innerHTML =
    colSortOrder === "desc" ? "&#x2193; High&#x2192;Low" : "&#x2191; Low&#x2192;High";
  render();
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

render();
</script>
</body>
</html>`;
};
