/**
 * MonthlyCheckoutsGenerator.ts
 * Generates an SVG string + client JS for the monthly stacked bar chart export.
 * Each month is rendered as a vertical stacked bar, with segments per category.
 */

export interface MonthlyCheckoutsDataPoint {
  name: string;
  color: string;
  checkoutsHistoricByMonth: { month: string; count: number }[];
}

function buildMonthlyCheckoutsStage(content: string): string {
  return `
<div class="activity-chart-stage">
  ${content}
  <div class="activity-chart-tooltip activity-chart-tooltip-hidden" aria-hidden="true"></div>
</div>`;
}

function escapeMonthlyPayload(obj: object): string {
  return JSON.stringify(obj).replace(/"/g, "&quot;");
}

/** Formats "2024-07" → "Jul '24" */
function formatMonthLabel(month: string): string {
  const [year, mon] = month.split("-").map(Number);
  const date = new Date(year, mon - 1, 1);
  const short = date.toLocaleDateString("en-US", { month: "short" });
  return `${short} '${String(year).slice(-2)}`;
}

export function generateMonthlyCheckoutsSvg(
  data: MonthlyCheckoutsDataPoint[],
): string {
  const fontFamily =
    '"GothamRounded-Book", "Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';

  if (!data.length) {
    return buildMonthlyCheckoutsStage(`
<svg width="100%" height="240" viewBox="0 0 900 240" preserveAspectRatio="xMidYMid meet">
  <text x="450" y="120" text-anchor="middle" fill="var(--text-primary)" font-size="16" font-family="${fontFamily}">No monthly checkout data</text>
</svg>`);
  }

  // Collect all unique months across all categories
  const allMonthsSet = new Set<string>();
  data.forEach((item) => {
    item.checkoutsHistoricByMonth.forEach((mc) => allMonthsSet.add(mc.month));
  });
  const sortedMonths = Array.from(allMonthsSet).sort();

  if (!sortedMonths.length) {
    return buildMonthlyCheckoutsStage(`
<svg width="100%" height="240" viewBox="0 0 900 240" preserveAspectRatio="xMidYMid meet">
  <text x="450" y="120" text-anchor="middle" fill="var(--text-primary)" font-size="16" font-family="${fontFamily}">No monthly data available</text>
</svg>`);
  }

  const chartWidth = 900;
  const leftPadding = 60;
  const rightPadding = 20;
  const topPadding = 20;
  const bottomPadding = 60;
  const TICK_COUNT = 5;

  const usableWidth = chartWidth - leftPadding - rightPadding;
  const numMonths = sortedMonths.length;

  // Bar sizing: scale to fit, clamped to reasonable range
  const rawBarWidth = usableWidth / numMonths;
  const barWidth = Math.max(4, Math.min(40, rawBarWidth * 0.85));
  const barStep = usableWidth / numMonths; // center-to-center spacing

  // Per-month totals
  const monthTotals = sortedMonths.map((month) =>
    data.reduce((sum, item) => {
      const entry = item.checkoutsHistoricByMonth.find(
        (mc) => mc.month === month,
      );
      return sum + (entry?.count ?? 0);
    }, 0),
  );
  const maxTotal = Math.max(1, ...monthTotals);

  const usableHeight =
    chartWidth > 0
      ? Math.round(chartWidth * 0.35) // ~315px usable height
      : 300;
  const svgHeight = topPadding + usableHeight + bottomPadding;
  const baselineY = topPadding + usableHeight;

  // Y-axis ticks
  const yTicks = Array.from({ length: TICK_COUNT }, (_, i) =>
    Math.round((maxTotal * i) / (TICK_COUNT - 1)),
  );

  // Rotate labels if many months
  const rotateLabelThreshold = 12;
  const rotateLabels = numMonths > rotateLabelThreshold;

  const svgContent: string[] = [];

  // Y-axis gridlines and labels
  yTicks.forEach((tick) => {
    const y = baselineY - (tick / maxTotal) * usableHeight;
    const label =
      tick >= 1000
        ? `${(tick / 1000).toFixed(tick >= 10000 ? 0 : 1)}k`
        : String(tick);
    svgContent.push(
      `<line x1="${leftPadding}" y1="${y}" x2="${chartWidth - rightPadding}" y2="${y}" stroke="var(--border-color)" stroke-width="0.5" stroke-dasharray="3,5" />`,
      `<text x="${leftPadding - 4}" y="${y + 4}" font-size="10" fill="var(--text-secondary)" text-anchor="end" font-family="${fontFamily}">${label}</text>`,
    );
  });

  // Baseline
  svgContent.push(
    `<line x1="${leftPadding}" y1="${baselineY}" x2="${chartWidth - rightPadding}" y2="${baselineY}" stroke="var(--border-color)" stroke-width="1" />`,
  );

  // Stacked bars
  sortedMonths.forEach((month, monthIdx) => {
    const barCenterX = leftPadding + monthIdx * barStep + barStep / 2;
    const barX = barCenterX - barWidth / 2;
    let cumulativeHeight = 0;

    // Draw segments bottom-to-top
    data.forEach((item) => {
      const entry = item.checkoutsHistoricByMonth.find(
        (mc) => mc.month === month,
      );
      const count = entry?.count ?? 0;
      if (count === 0) return;

      const segHeight = Math.max(1, (count / maxTotal) * usableHeight);
      const segY = baselineY - cumulativeHeight - segHeight;
      cumulativeHeight += segHeight;

      const payload = escapeMonthlyPayload({
        name: item.name,
        month,
        count,
        formattedMonth: formatMonthLabel(month),
      });

      svgContent.push(
        `<rect x="${barX}" y="${segY}" width="${barWidth}" height="${segHeight}" fill="${item.color || "#4285F4"}" data-monthly-tooltip="${payload}" onmouseenter="showMonthlyCheckoutsTooltip(event,this)" onmousemove="moveMonthlyCheckoutsTooltip(event,this)" onmouseleave="hideMonthlyCheckoutsTooltip(this)"></rect>`,
      );
    });

    // X-axis label
    const labelText = formatMonthLabel(month);
    const labelY = baselineY + 14;
    if (rotateLabels) {
      svgContent.push(
        `<text x="${barCenterX}" y="${labelY}" font-size="9" fill="var(--text-secondary)" text-anchor="end" transform="rotate(-45 ${barCenterX} ${labelY})" font-family="${fontFamily}">${labelText}</text>`,
      );
    } else {
      svgContent.push(
        `<text x="${barCenterX}" y="${labelY}" font-size="9" fill="var(--text-secondary)" text-anchor="middle" font-family="${fontFamily}">${labelText}</text>`,
      );
    }
  });

  return buildMonthlyCheckoutsStage(`
<svg width="100%" height="${svgHeight}" viewBox="0 0 ${chartWidth} ${svgHeight}" preserveAspectRatio="xMidYMid meet">
  ${svgContent.join("\n  ")}
</svg>`);
}

export function generateMonthlyCheckoutsClientScript(): string {
  return `
function getMonthlyCheckoutsStage(element) {
  return element && element.closest ? element.closest('.activity-chart-stage') : null;
}

function showMonthlyCheckoutsTooltip(event, element) {
  var stage = getMonthlyCheckoutsStage(element);
  if (!stage) return;
  var tooltip = stage.querySelector('.activity-chart-tooltip');
  if (!tooltip) return;
  var payload = element.getAttribute('data-monthly-tooltip');
  if (!payload) return;

  var item;
  try {
    item = JSON.parse(payload.replace(/&quot;/g, '"'));
  } catch (e) {
    return;
  }

  tooltip.innerHTML = '<div class="activity-tooltip-card">' +
    '<div class="activity-tooltip-title">' + (item.name || 'Category') + '</div>' +
    '<div class="activity-tooltip-date">' + (item.formattedMonth || item.month || '') + '</div>' +
    '<div class="activity-tooltip-grid">' +
      '<div class="activity-tooltip-row"><span>Checkouts</span><strong>' + Number(item.count || 0).toLocaleString() + '</strong></div>' +
    '</div>' +
  '</div>';
  tooltip.classList.remove('activity-chart-tooltip-hidden');
  moveMonthlyCheckoutsTooltip(event, element);
}

function moveMonthlyCheckoutsTooltip(event, element) {
  var stage = getMonthlyCheckoutsStage(element);
  if (!stage) return;
  var tooltip = stage.querySelector('.activity-chart-tooltip');
  if (!tooltip || tooltip.classList.contains('activity-chart-tooltip-hidden')) return;

  var rect = stage.getBoundingClientRect();
  var tooltipRect = tooltip.getBoundingClientRect();
  var margin = 12;

  var left = event.clientX - rect.left + 14;
  var top = event.clientY - rect.top + 14;

  if (left + tooltipRect.width > rect.width - margin) {
    left = event.clientX - rect.left - tooltipRect.width - 14;
  }
  if (top + tooltipRect.height > rect.height - margin) {
    top = event.clientY - rect.top - tooltipRect.height - 14;
  }

  tooltip.style.left = Math.max(margin, left) + 'px';
  tooltip.style.top = Math.max(margin, top) + 'px';
}

function hideMonthlyCheckoutsTooltip(element) {
  var stage = getMonthlyCheckoutsStage(element);
  if (!stage) return;
  var tooltip = stage.querySelector('.activity-chart-tooltip');
  if (!tooltip) return;
  tooltip.classList.add('activity-chart-tooltip-hidden');
  tooltip.innerHTML = '';
}

function formatMonthLabelMonthly(month) {
  var parts = month.split('-');
  var year = parseInt(parts[0], 10);
  var mon = parseInt(parts[1], 10);
  var d = new Date(year, mon - 1, 1);
  var short = d.toLocaleDateString('en-US', { month: 'short' });
  return short + " '" + String(year).slice(-2);
}

function generateMonthlyCheckoutsSvg(data) {
  var fontFamily = '"GothamRounded-Book", "Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';

  if (!data || !data.length) {
    return '<div class="activity-chart-stage"><svg width="100%" height="240" viewBox="0 0 900 240" preserveAspectRatio="xMidYMid meet"><text x="450" y="120" text-anchor="middle" fill="var(--text-primary)" font-size="16" font-family="' + fontFamily + '">No monthly checkout data</text></svg><div class="activity-chart-tooltip activity-chart-tooltip-hidden" aria-hidden="true"></div></div>';
  }

  var allMonthsSet = new Set();
  data.forEach(function(item) {
    (item.checkoutsHistoricByMonth || []).forEach(function(mc) { allMonthsSet.add(mc.month); });
  });
  var sortedMonths = Array.from(allMonthsSet).sort();

  if (!sortedMonths.length) {
    return '<div class="activity-chart-stage"><svg width="100%" height="240" viewBox="0 0 900 240" preserveAspectRatio="xMidYMid meet"><text x="450" y="120" text-anchor="middle" fill="var(--text-primary)" font-size="16" font-family="' + fontFamily + '">No monthly data available</text></svg><div class="activity-chart-tooltip activity-chart-tooltip-hidden" aria-hidden="true"></div></div>';
  }

  var chartWidth = 900;
  var leftPadding = 60;
  var rightPadding = 20;
  var topPadding = 20;
  var bottomPadding = 60;
  var TICK_COUNT = 5;
  var usableWidth = chartWidth - leftPadding - rightPadding;
  var numMonths = sortedMonths.length;
  var rawBarWidth = usableWidth / numMonths;
  var barWidth = Math.max(4, Math.min(40, rawBarWidth * 0.85));
  var barStep = usableWidth / numMonths;

  var monthTotals = sortedMonths.map(function(month) {
    return data.reduce(function(sum, item) {
      var entry = (item.checkoutsHistoricByMonth || []).find(function(mc) { return mc.month === month; });
      return sum + (entry ? entry.count : 0);
    }, 0);
  });
  var maxTotal = Math.max.apply(null, [1].concat(monthTotals));

  var usableHeight = Math.round(chartWidth * 0.35);
  var svgHeight = topPadding + usableHeight + bottomPadding;
  var baselineY = topPadding + usableHeight;

  var yTicks = [];
  for (var ti = 0; ti < TICK_COUNT; ti++) {
    yTicks.push(Math.round((maxTotal * ti) / (TICK_COUNT - 1)));
  }

  var rotateLabelThreshold = 12;
  var rotateLabels = numMonths > rotateLabelThreshold;

  var svgContent = [];

  yTicks.forEach(function(tick) {
    var y = baselineY - (tick / maxTotal) * usableHeight;
    var label = tick >= 1000 ? (tick / 1000).toFixed(tick >= 10000 ? 0 : 1) + 'k' : String(tick);
    svgContent.push(
      '<line x1="' + leftPadding + '" y1="' + y + '" x2="' + (chartWidth - rightPadding) + '" y2="' + y + '" stroke="var(--border-color)" stroke-width="0.5" stroke-dasharray="3,5" />',
      '<text x="' + (leftPadding - 4) + '" y="' + (y + 4) + '" font-size="10" fill="var(--text-secondary)" text-anchor="end" font-family="' + fontFamily + '">' + label + '</text>'
    );
  });

  svgContent.push('<line x1="' + leftPadding + '" y1="' + baselineY + '" x2="' + (chartWidth - rightPadding) + '" y2="' + baselineY + '" stroke="var(--border-color)" stroke-width="1" />');

  sortedMonths.forEach(function(month, monthIdx) {
    var barCenterX = leftPadding + monthIdx * barStep + barStep / 2;
    var barX = barCenterX - barWidth / 2;
    var cumulativeHeight = 0;

    data.forEach(function(item) {
      var entry = (item.checkoutsHistoricByMonth || []).find(function(mc) { return mc.month === month; });
      var count = entry ? entry.count : 0;
      if (count === 0) return;

      var segHeight = Math.max(1, (count / maxTotal) * usableHeight);
      var segY = baselineY - cumulativeHeight - segHeight;
      cumulativeHeight += segHeight;

      var payloadObj = { name: item.name, month: month, count: count, formattedMonth: formatMonthLabelMonthly(month) };
      var payload = JSON.stringify(payloadObj).replace(/"/g, '&quot;');

      svgContent.push('<rect x="' + barX + '" y="' + segY + '" width="' + barWidth + '" height="' + segHeight + '" fill="' + (item.color || '#4285F4') + '" data-monthly-tooltip="' + payload + '" onmouseenter="showMonthlyCheckoutsTooltip(event,this)" onmousemove="moveMonthlyCheckoutsTooltip(event,this)" onmouseleave="hideMonthlyCheckoutsTooltip(this)"></rect>');
    });

    var labelText = formatMonthLabelMonthly(month);
    var labelY = baselineY + 14;
    if (rotateLabels) {
      svgContent.push('<text x="' + barCenterX + '" y="' + labelY + '" font-size="9" fill="var(--text-secondary)" text-anchor="end" transform="rotate(-45 ' + barCenterX + ' ' + labelY + ')" font-family="' + fontFamily + '">' + labelText + '</text>');
    } else {
      svgContent.push('<text x="' + barCenterX + '" y="' + labelY + '" font-size="9" fill="var(--text-secondary)" text-anchor="middle" font-family="' + fontFamily + '">' + labelText + '</text>');
    }
  });

  return '<div class="activity-chart-stage"><svg width="100%" height="' + svgHeight + '" viewBox="0 0 ' + chartWidth + ' ' + svgHeight + '" preserveAspectRatio="xMidYMid meet">' +
    svgContent.join('') +
    '</svg><div class="activity-chart-tooltip activity-chart-tooltip-hidden" aria-hidden="true"></div></div>';
}
`;
}
