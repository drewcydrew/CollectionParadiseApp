/**
 * ActivityWithCheckoutsGenerator.ts
 * Generates an SVG string + client JS for the waveform-style checkout history chart export.
 * Each category is rendered as a full-width horizontal band with date-proportional monthly segments.
 */

export interface ActivityWithCheckoutsDataPoint {
  name: string;
  color: string;
  checkoutsHistoricByMonth: { month: string; count: number }[];
}

function buildActivityCheckoutsStage(content: string): string {
  return `
<div class="activity-chart-stage">
  ${content}
  <div class="activity-chart-tooltip activity-chart-tooltip-hidden" aria-hidden="true"></div>
</div>`;
}

function monthToMs(month: string): number {
  const [year, mon] = month.split("-").map(Number);
  return new Date(year, mon - 1, 1).getTime();
}

function monthEndMs(month: string): number {
  const [year, mon] = month.split("-").map(Number);
  return new Date(year, mon, 1).getTime();
}

function escapeCheckoutsPayload(obj: object): string {
  return JSON.stringify(obj).replace(/"/g, "&quot;");
}

function formatCheckoutsMonth(month: string): string {
  const [year, mon] = month.split("-").map(Number);
  return new Date(year, mon - 1, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

export function generateActivityWithCheckoutsSvg(
  data: ActivityWithCheckoutsDataPoint[],
  normalizeRows = false,
): string {
  const fontFamily =
    '"GothamRounded-Book", "Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';

  if (!data.length) {
    return buildActivityCheckoutsStage(`
<svg width="100%" height="240" viewBox="0 0 920 240" preserveAspectRatio="xMidYMid meet">
  <text x="460" y="120" text-anchor="middle" fill="var(--text-primary)" font-size="16" font-family="${fontFamily}">No checkout history data</text>
</svg>`);
  }

  const chartWidth = 920;
  const leftPadding = 150;
  const rightPadding = 20;
  const topPadding = 52;
  const ROW_HEIGHT = 32;
  const ROW_GAP = 12;
  const BOTTOM_PADDING = 16;

  // Collect all unique months across all items
  const allMonthsSet = new Set<string>();
  data.forEach((item) => {
    item.checkoutsHistoricByMonth.forEach((mc) => allMonthsSet.add(mc.month));
  });
  const sortedMonths = Array.from(allMonthsSet).sort();

  if (!sortedMonths.length) {
    return buildActivityCheckoutsStage(`
<svg width="100%" height="240" viewBox="0 0 920 240" preserveAspectRatio="xMidYMid meet">
  <text x="460" y="120" text-anchor="middle" fill="var(--text-primary)" font-size="16" font-family="${fontFamily}">No monthly data available</text>
</svg>`);
  }

  const rangeStartMs = monthToMs(sortedMonths[0]);
  const rangeEndMs = monthEndMs(sortedMonths[sortedMonths.length - 1]);
  const rangeTotalMs = rangeEndMs - rangeStartMs || 1;

  const usableWidth = chartWidth - leftPadding - rightPadding;

  const getMonthX = (month: string) =>
    leftPadding + ((monthToMs(month) - rangeStartMs) / rangeTotalMs) * usableWidth;

  const getMonthWidth = (month: string) =>
    Math.max(1, ((monthEndMs(month) - monthToMs(month)) / rangeTotalMs) * usableWidth);

  // Per-row maxes and global max for height scaling
  const rowMaxes = data.map((item) =>
    Math.max(1, ...item.checkoutsHistoricByMonth.map((mc) => mc.count)),
  );
  const globalMax = Math.max(1, ...rowMaxes);

  const getSegmentHeight = (count: number, rowIdx: number): number => {
    if (count === 0) return 0;
    const max = normalizeRows ? rowMaxes[rowIdx] : globalMax;
    return Math.max(1, (count / max) * ROW_HEIGHT);
  };

  const getRowBaseline = (rowIdx: number): number =>
    topPadding + rowIdx * (ROW_HEIGHT + ROW_GAP) + ROW_HEIGHT;

  const numRows = data.length;
  const svgHeight =
    topPadding + numRows * (ROW_HEIGHT + ROW_GAP) - ROW_GAP + BOTTOM_PADDING;

  // Year gridlines at January of each year
  const startYear = new Date(rangeStartMs).getFullYear();
  const endYear = new Date(rangeEndMs).getFullYear();
  const gridlines: { x: number; year: number }[] = [];
  for (let year = startYear; year <= endYear; year++) {
    const janMs = new Date(year, 0, 1).getTime();
    if (janMs < rangeStartMs || janMs > rangeEndMs) continue;
    const x = leftPadding + ((janMs - rangeStartMs) / rangeTotalMs) * usableWidth;
    gridlines.push({ x, year });
  }

  const MAX_LABEL_LEN = 22;
  const truncate = (s: string) =>
    s.length > MAX_LABEL_LEN ? s.slice(0, MAX_LABEL_LEN - 1) + "\u2026" : s;

  const svgContent: string[] = [];

  // Year gridlines
  gridlines.forEach((line) => {
    svgContent.push(
      `<line x1="${line.x}" y1="${topPadding}" x2="${line.x}" y2="${svgHeight - BOTTOM_PADDING}" stroke="var(--border-color)" stroke-width="1" opacity="0.6" />`,
      `<text x="${line.x}" y="${topPadding - 6}" font-size="9" fill="var(--text-secondary)" text-anchor="middle" font-family="${fontFamily}">${line.year}</text>`,
    );
  });

  // Top border line
  svgContent.push(
    `<line x1="${leftPadding}" y1="${topPadding}" x2="${chartWidth - rightPadding}" y2="${topPadding}" stroke="var(--border-color)" stroke-width="1" />`,
  );

  // Category rows
  data.forEach((item, rowIdx) => {
    const baseline = getRowBaseline(rowIdx);
    const color = item.color || "#4285F4";
    const label = truncate(item.name);

    // Category label
    svgContent.push(
      `<text x="${leftPadding - 8}" y="${baseline - ROW_HEIGHT / 2 + 4}" font-size="11" fill="var(--text-primary)" text-anchor="end" font-family="${fontFamily}">${label}</text>`,
    );

    // Baseline stub line for the row
    const firstX = getMonthX(sortedMonths[0]);
    const lastMonth = sortedMonths[sortedMonths.length - 1];
    const lastX = getMonthX(lastMonth) + getMonthWidth(lastMonth);
    svgContent.push(
      `<line x1="${firstX}" y1="${baseline}" x2="${lastX}" y2="${baseline}" stroke="var(--border-color)" stroke-width="0.5" />`,
    );

    // Month segments
    sortedMonths.forEach((month) => {
      const countEntry = item.checkoutsHistoricByMonth.find(
        (mc) => mc.month === month,
      );
      const count = countEntry?.count ?? 0;
      const segX = getMonthX(month);
      const segW = getMonthWidth(month);

      if (count === 0) {
        // 1px stub keeps the band visually continuous
        svgContent.push(
          `<rect x="${segX}" y="${baseline - 1}" width="${segW}" height="1" fill="var(--border-color)" />`,
        );
        return;
      }

      const segHeight = getSegmentHeight(count, rowIdx);
      const segY = baseline - segHeight;
      const payload = escapeCheckoutsPayload({
        name: item.name,
        month,
        count,
        formattedMonth: formatCheckoutsMonth(month),
      });

      svgContent.push(
        `<rect x="${segX}" y="${segY}" width="${segW}" height="${segHeight}" fill="${color}" data-checkouts-tooltip="${payload}" onmouseenter="showActivityCheckoutsTooltip(event,this)" onmousemove="moveActivityCheckoutsTooltip(event,this)" onmouseleave="hideActivityCheckoutsTooltip(this)"></rect>`,
      );
    });
  });

  return buildActivityCheckoutsStage(`
<svg width="100%" height="${svgHeight}" viewBox="0 0 ${chartWidth} ${svgHeight}" preserveAspectRatio="xMidYMid meet">
  ${svgContent.join("\n  ")}
</svg>`);
}

export function generateActivityWithCheckoutsClientScript(): string {
  return `
function getActivityCheckoutsStage(element) {
  return element && element.closest ? element.closest('.activity-chart-stage') : null;
}

function showActivityCheckoutsTooltip(event, element) {
  const stage = getActivityCheckoutsStage(element);
  if (!stage) return;
  // In area mode, suppress the per-month gantt tooltip
  const chartId = stage.getAttribute('data-cot-chartid');
  if (chartId && typeof checkoutOverTimeViewMap !== 'undefined' && checkoutOverTimeViewMap[chartId] === 'area') return;
  const tooltip = stage.querySelector('.activity-chart-tooltip');
  if (!tooltip) return;
  const payload = element.getAttribute('data-checkouts-tooltip');
  if (!payload) return;

  let item;
  try {
    item = JSON.parse(payload.replace(/&quot;/g, '"'));
  } catch (e) {
    return;
  }

  const monthCountText = Number(item.count || 0).toLocaleString();
  const relUseMonthly =
    item.relativePerformance && item.totalCopiesAll > 0 && item.monthTotalAll > 0
      ? ' (' + Number(item.monthlyRelativePerformance || 0).toFixed(2) + 'x rel. use)'
      : '';
  const relUseTotal =
    item.relativePerformance && item.totalCopiesAll > 0 && item.totalCheckoutsAll > 0
      ? ' (' + Number(item.totalRelativePerformance || 0).toFixed(2) + 'x rel. use)'
      : '';

  tooltip.innerHTML = '<div class="activity-tooltip-card">' +
    '<div class="activity-tooltip-title">' + (item.name || 'Category') + '</div>' +
    (item.homeLibrary ? '<div style="color: var(--accent-color); font-size: 11px; margin-bottom: 4px; font-weight: 600;">Holding: ' + item.homeLibrary + '</div>' : '') +
    '<div class="activity-tooltip-date">' + (item.formattedMonth || item.month || '') + '</div>' +
    '<div class="activity-tooltip-grid">' +
      '<div class="activity-tooltip-row"><span>Checkouts this month</span><strong>' + monthCountText + relUseMonthly + '</strong></div>' +
      (item.relativePerformance && item.totalCopiesAll > 0 && item.monthTotalAll > 0 ? '<div style="font-size: 10px; color: var(--text-secondary); margin-bottom: 4px;">' + Number(item.monthlyCheckoutShare || 0).toFixed(1) + '% checkout share vs ' + Number(item.copyShare || 0).toFixed(1) + '% copy share</div>' : '') +
      (item.totalCharges && item.totalCharges > 0 ? '<div class="activity-tooltip-row"><span>Total checkouts</span><strong>' + Number(item.totalCharges).toLocaleString() + relUseTotal + '</strong></div>' : '') +
      (item.relativePerformance && item.totalCopiesAll > 0 && item.totalCheckoutsAll > 0 ? '<div style="font-size: 10px; color: var(--text-secondary); margin-bottom: 4px;">' + Number(item.totalCheckoutShare || 0).toFixed(1) + '% total share vs ' + Number(item.copyShare || 0).toFixed(1) + '% copy share</div>' : '') +
      (item.copyCount && item.copyCount > 0 ? '<div class="activity-tooltip-row"><span>' + (item.homeLibrary ? 'Copies at holding library' : 'Items in collection') + '</span><strong>' + Number(item.copyCount).toLocaleString() + (item.totalCopiesAll > 0 ? ' (' + Number(item.copyShare || 0).toFixed(1) + '% of all copies)' : '') + '</strong></div>' : '') +
    '</div>' +
  '</div>';
  tooltip.classList.remove('activity-chart-tooltip-hidden');
  moveActivityCheckoutsTooltip(event, element);
}

function moveActivityCheckoutsTooltip(event, element) {
  const stage = getActivityCheckoutsStage(element);
  if (!stage) return;
  const tooltip = stage.querySelector('.activity-chart-tooltip');
  if (!tooltip || tooltip.classList.contains('activity-chart-tooltip-hidden')) return;

  const rect = stage.getBoundingClientRect();
  const tooltipRect = tooltip.getBoundingClientRect();
  const margin = 12;

  let left = event.clientX - rect.left + 14;
  let top = event.clientY - rect.top + 14;

  if (left + tooltipRect.width > rect.width - margin) {
    left = event.clientX - rect.left - tooltipRect.width - 14;
  }
  if (top + tooltipRect.height > rect.height - margin) {
    top = event.clientY - rect.top - tooltipRect.height - 14;
  }

  tooltip.style.left = Math.max(margin, left) + 'px';
  tooltip.style.top = Math.max(margin, top) + 'px';
}

function hideActivityCheckoutsTooltip(element) {
  const stage = getActivityCheckoutsStage(element);
  if (!stage) return;
  const tooltip = stage.querySelector('.activity-chart-tooltip');
  if (!tooltip) return;
  tooltip.classList.add('activity-chart-tooltip-hidden');
  tooltip.innerHTML = '';
}

function monthToMsCheckouts(month) {
  var parts = month.split('-');
  var year = parseInt(parts[0], 10);
  var mon = parseInt(parts[1], 10);
  return new Date(year, mon - 1, 1).getTime();
}

function monthEndMsCheckouts(month) {
  var parts = month.split('-');
  var year = parseInt(parts[0], 10);
  var mon = parseInt(parts[1], 10);
  return new Date(year, mon, 1).getTime();
}

function formatCheckoutsMonthLabel(month) {
  var parts = month.split('-');
  var year = parseInt(parts[0], 10);
  var mon = parseInt(parts[1], 10);
  var d = new Date(year, mon - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function generateActivityWithCheckoutsSvg(data, normalizeRows) {
  if (typeof normalizeRows !== 'boolean') normalizeRows = false;
  var fontFamily = '"GothamRounded-Book", "Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';

  if (!data || !data.length) {
    return '<div class="activity-chart-stage"><svg width="100%" height="240" viewBox="0 0 920 240" preserveAspectRatio="xMidYMid meet"><text x="460" y="120" text-anchor="middle" fill="var(--text-primary)" font-size="16" font-family="' + fontFamily + '">No checkout history data</text></svg><div class="activity-chart-tooltip activity-chart-tooltip-hidden" aria-hidden="true"></div></div>';
  }

  var chartWidth = 920;
  var leftPadding = 150;
  var rightPadding = 20;
  var topPadding = 52;
  var ROW_HEIGHT = 32;
  var ROW_GAP = 12;
  var BOTTOM_PADDING = 16;

  var allMonthsSet = new Set();
  data.forEach(function(item) {
    (item.checkoutsHistoricByMonth || []).forEach(function(mc) {
      allMonthsSet.add(mc.month);
    });
  });
  var sortedMonths = Array.from(allMonthsSet).sort();

  if (!sortedMonths.length) {
    return '<div class="activity-chart-stage"><svg width="100%" height="240" viewBox="0 0 920 240" preserveAspectRatio="xMidYMid meet"><text x="460" y="120" text-anchor="middle" fill="var(--text-primary)" font-size="16" font-family="' + fontFamily + '">No monthly data available</text></svg><div class="activity-chart-tooltip activity-chart-tooltip-hidden" aria-hidden="true"></div></div>';
  }

  var rangeStartMs = monthToMsCheckouts(sortedMonths[0]);
  var rangeEndMs = monthEndMsCheckouts(sortedMonths[sortedMonths.length - 1]);
  var rangeTotalMs = rangeEndMs - rangeStartMs || 1;
  var usableWidth = chartWidth - leftPadding - rightPadding;

  function getMonthX(month) {
    return leftPadding + ((monthToMsCheckouts(month) - rangeStartMs) / rangeTotalMs) * usableWidth;
  }
  function getMonthWidth(month) {
    return Math.max(1, ((monthEndMsCheckouts(month) - monthToMsCheckouts(month)) / rangeTotalMs) * usableWidth);
  }

  var rowMaxes = data.map(function(item) {
    var counts = (item.checkoutsHistoricByMonth || []).map(function(mc) { return mc.count; });
    return Math.max.apply(null, [1].concat(counts));
  });
  var globalMax = Math.max.apply(null, [1].concat(rowMaxes));

  function getSegmentHeight(count, rowIdx) {
    if (count === 0) return 0;
    var max = normalizeRows ? rowMaxes[rowIdx] : globalMax;
    return Math.max(1, (count / max) * ROW_HEIGHT);
  }

  function getRowBaseline(rowIdx) {
    return topPadding + rowIdx * (ROW_HEIGHT + ROW_GAP) + ROW_HEIGHT;
  }

  var numRows = data.length;
  var svgHeight = topPadding + numRows * (ROW_HEIGHT + ROW_GAP) - ROW_GAP + BOTTOM_PADDING;

  var startYear = new Date(rangeStartMs).getFullYear();
  var endYear = new Date(rangeEndMs).getFullYear();
  var gridlines = [];
  for (var year = startYear; year <= endYear; year++) {
    var janMs = new Date(year, 0, 1).getTime();
    if (janMs < rangeStartMs || janMs > rangeEndMs) continue;
    var x = leftPadding + ((janMs - rangeStartMs) / rangeTotalMs) * usableWidth;
    gridlines.push({ x: x, year: year });
  }

  var MAX_LABEL_LEN = 22;
  function truncate(s) {
    return s.length > MAX_LABEL_LEN ? s.slice(0, MAX_LABEL_LEN - 1) + '\u2026' : s;
  }

  var svgContent = [];

  gridlines.forEach(function(line) {
    svgContent.push(
      '<line x1="' + line.x + '" y1="' + topPadding + '" x2="' + line.x + '" y2="' + (svgHeight - BOTTOM_PADDING) + '" stroke="var(--border-color)" stroke-width="1" opacity="0.6" />',
      '<text x="' + line.x + '" y="' + (topPadding - 6) + '" font-size="9" fill="var(--text-secondary)" text-anchor="middle" font-family="' + fontFamily + '">' + line.year + '</text>'
    );
  });

  svgContent.push('<line x1="' + leftPadding + '" y1="' + topPadding + '" x2="' + (chartWidth - rightPadding) + '" y2="' + topPadding + '" stroke="var(--border-color)" stroke-width="1" />');

  data.forEach(function(item, rowIdx) {
    var baseline = getRowBaseline(rowIdx);
    var color = item.color || '#4285F4';
    var label = truncate(String(item.name || ''));

    svgContent.push('<text x="' + (leftPadding - 8) + '" y="' + (baseline - ROW_HEIGHT / 2 + 4) + '" font-size="11" fill="var(--text-primary)" text-anchor="end" font-family="' + fontFamily + '">' + label + '</text>');

    var firstX = getMonthX(sortedMonths[0]);
    var lastMonth = sortedMonths[sortedMonths.length - 1];
    var lastX = getMonthX(lastMonth) + getMonthWidth(lastMonth);
    svgContent.push('<line x1="' + firstX + '" y1="' + baseline + '" x2="' + lastX + '" y2="' + baseline + '" stroke="var(--border-color)" stroke-width="0.5" />');

    sortedMonths.forEach(function(month) {
      var monthEntry = (item.checkoutsHistoricByMonth || []).find(function(mc) { return mc.month === month; });
      var count = monthEntry ? monthEntry.count : 0;
      var segX = getMonthX(month);
      var segW = getMonthWidth(month);

      if (count === 0) {
        svgContent.push('<rect x="' + segX + '" y="' + (baseline - 1) + '" width="' + segW + '" height="1" fill="var(--border-color)" />');
        return;
      }

      var segHeight = getSegmentHeight(count, rowIdx);
      var segY = baseline - segHeight;
      var payloadObj = { name: item.name, month: month, count: count, formattedMonth: formatCheckoutsMonthLabel(month) };
      var payload = JSON.stringify(payloadObj).replace(/"/g, '&quot;');

      svgContent.push('<rect x="' + segX + '" y="' + segY + '" width="' + segW + '" height="' + segHeight + '" fill="' + color + '" data-checkouts-tooltip="' + payload + '" onmouseenter="showActivityCheckoutsTooltip(event,this)" onmousemove="moveActivityCheckoutsTooltip(event,this)" onmouseleave="hideActivityCheckoutsTooltip(this)"></rect>');
    });
  });

  return '<div class="activity-chart-stage"><svg width="100%" height="' + svgHeight + '" viewBox="0 0 ' + chartWidth + ' ' + svgHeight + '" preserveAspectRatio="xMidYMid meet">' +
    svgContent.join('') +
    '</svg><div class="activity-chart-tooltip activity-chart-tooltip-hidden" aria-hidden="true"></div></div>';
}
`;
}
