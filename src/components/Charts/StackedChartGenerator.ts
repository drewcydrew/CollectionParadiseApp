/**
 * StackedChartGenerator.ts
 * Generates SVG and client-side JS for horizontal stacked bar charts (HTML export)
 */

export interface StackedChartDataPoint {
  name: string;
  available: number;
  onLoan: number;
  notAvailable: number;
  missing: number;
  color: string;
  count?: number;
  totalCharges?: number;
  totalPrice?: number;
  averagePrice?: number;
  originalData?: any;
}

function escapePayload(obj: any): string {
  return JSON.stringify(obj).replace(/"/g, "&quot;");
}

function truncate(text: string, max: number) {
  return text.length > max ? text.slice(0, max - 1) + "…" : text;
}

function buildStackedStage(content: string): string {
  return `
<div class="stacked-chart-stage">
  ${content}
  <div class="stacked-chart-tooltip stacked-chart-tooltip-hidden" aria-hidden="true"></div>
</div>`;
}

/**
 * Generates an SVG string for a horizontal stacked bar chart.
 */
export function generateStackedChartSvg(
  data: StackedChartDataPoint[],
  showOnLoanItems: boolean = true,
  showMissingItems: boolean = true,
  showAvailableItems: boolean = true,
  showNotAvailableItems: boolean = true,
): string {
  const fontFamily =
    '"GothamRounded-Book", "Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';

  if (!data.length) {
    return buildStackedStage(`
<svg width="100%" height="240" viewBox="0 0 760 240" preserveAspectRatio="xMidYMid meet">
  <text x="380" y="120" text-anchor="middle" fill="var(--text-primary)" font-size="16" font-family="${fontFamily}">No data to display</text>
</svg>`);
  }

  const sorted = [...data].sort((a, b) => {
    const missingA = a.missing || 0;
    const missingB = b.missing || 0;
    const totalA =
      (showAvailableItems ? a.available || 0 : 0) +
      (showOnLoanItems ? a.onLoan || 0 : 0) +
      (showNotAvailableItems ? a.notAvailable || 0 : 0) +
      (showMissingItems ? missingA : 0);
    const totalB =
      (showAvailableItems ? b.available || 0 : 0) +
      (showOnLoanItems ? b.onLoan || 0 : 0) +
      (showNotAvailableItems ? b.notAvailable || 0 : 0) +
      (showMissingItems ? missingB : 0);
    return totalB - totalA;
  });

  const chartWidth = 760;
  const margin = { top: 30, right: 110, bottom: 44, left: 170 };
  const barHeight = 30;
  const barGap = 20;
  const chartHeight =
    margin.top +
    margin.bottom +
    sorted.length * barHeight +
    (sorted.length > 0 ? (sorted.length - 1) * barGap : 0);
  const width = chartWidth - margin.left - margin.right;

  const maxTotal = Math.max(
    ...sorted.map(
      (item) => {
        const mergedMissing = item.missing || 0;
        return (
        (showAvailableItems ? item.available || 0 : 0) +
        (showOnLoanItems ? item.onLoan || 0 : 0) +
        (showNotAvailableItems ? item.notAvailable || 0 : 0) +
        (showMissingItems ? mergedMissing : 0)
        );
      },
    ),
    1,
  );

  const colors = {
    onLoan: "#6B7280",
    notAvailable: "#A3A9B3",
    missing: "#E06A2F",
  };

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
    x: margin.left + t * width,
    value: Math.round(maxTotal * t),
  }));

  const content: string[] = [];

  ticks.forEach((tick) => {
    content.push(
      `<line x1="${tick.x}" y1="${margin.top - 6}" x2="${tick.x}" y2="${chartHeight - margin.bottom}" stroke="var(--border-color)" stroke-width="1" stroke-dasharray="4,4" opacity="0.55" />`,
      `<text x="${tick.x}" y="${chartHeight - margin.bottom + 18}" text-anchor="middle" fill="var(--text-secondary)" font-size="11" font-family="${fontFamily}">${tick.value.toLocaleString()}</text>`,
    );
  });

  sorted.forEach((item, idx) => {
    const y = margin.top + idx * (barHeight + barGap);
    const mergedMissing = item.missing || 0;
    const total =
      (showAvailableItems ? item.available || 0 : 0) +
      (showOnLoanItems ? item.onLoan || 0 : 0) +
      (showNotAvailableItems ? item.notAvailable || 0 : 0) +
      (showMissingItems ? mergedMissing : 0);

    let x = margin.left;
    const pushSegment = (value: number, fill: string) => {
      if (value <= 0) return;
      const w = (value / maxTotal) * width;
      content.push(
        `<rect x="${x}" y="${y}" width="${w}" height="${barHeight}" rx="4" ry="4" fill="${fill}"></rect>`,
      );
      x += w;
    };

    if (showOnLoanItems) {
      pushSegment(item.onLoan || 0, colors.onLoan);
    }
    if (showNotAvailableItems) {
      pushSegment(item.notAvailable || 0, colors.notAvailable);
    }
    if (showMissingItems) {
      pushSegment(mergedMissing, colors.missing);
    }
    if (showAvailableItems) {
      pushSegment(item.available || 0, item.color || "#4285F4");
    }

    const payload = escapePayload({
      ...item,
      missing: mergedMissing,
      total,
      originalData: item.originalData || item,
    });

    content.push(
      `<rect x="${margin.left}" y="${y}" width="${Math.max((total / maxTotal) * width, 2)}" height="${barHeight}" fill="transparent" data-stacked-tooltip="${payload}" onmouseenter="showStackedTooltip(event,this)" onmousemove="moveStackedTooltip(event,this)" onmouseleave="hideStackedTooltip(this)"></rect>`,
      `<text x="${margin.left - 10}" y="${y + barHeight / 2 + 4}" text-anchor="end" fill="var(--text-primary)" font-size="12" font-family="${fontFamily}">${truncate(item.name, 24)}</text>`,
      `<text x="${Math.min(x + 8, chartWidth - margin.right + 28)}" y="${y + barHeight / 2 + 4}" text-anchor="start" fill="var(--text-primary)" font-size="12" font-family="${fontFamily}">${total.toLocaleString()}</text>`,
    );
  });

  content.push(
    `<line x1="${margin.left}" y1="${chartHeight - margin.bottom}" x2="${chartWidth - margin.right}" y2="${chartHeight - margin.bottom}" stroke="var(--border-color)" stroke-width="1.5" />`,
  );

  return buildStackedStage(`
<svg width="100%" height="${chartHeight}" viewBox="0 0 ${chartWidth} ${chartHeight}" preserveAspectRatio="xMidYMid meet">
  ${content.join("\n  ")}
</svg>`);
}

/**
 * Generates client-side JavaScript for rendering stacked bar charts.
 */
export function generateStackedChartClientScript(): string {
  return `
function escapeStackedPayload(obj) {
  return JSON.stringify(obj).replace(/"/g, '&quot;');
}

function truncateStackedLabel(text, max) {
  return text.length > max ? (text.slice(0, max - 1) + '…') : text;
}

function getStackedTooltipContent(item) {
  const available = Number(item.available || 0);
  const onLoan = Number(item.onLoan || 0);
  const notAvailable = Number(item.notAvailable || 0);
  const missing = Number(item.missing || 0);
  const total = Number(item.total || (available + onLoan + notAvailable + missing));

  return '<div class="stacked-tooltip-card">' +
    '<div class="stacked-tooltip-title">' + (item.name || 'Category') + '</div>' +
    '<div class="stacked-tooltip-primary">' +
      '<span class="stacked-tooltip-primary-value">' + total.toLocaleString() + '</span>' +
      '<span class="stacked-tooltip-primary-label">Total Items</span>' +
    '</div>' +
    '<div class="stacked-tooltip-grid">' +
      '<div class="stacked-tooltip-row"><span>Available</span><strong>' + available.toLocaleString() + '</strong></div>' +
      '<div class="stacked-tooltip-row"><span>On Loan</span><strong>' + onLoan.toLocaleString() + '</strong></div>' +
      '<div class="stacked-tooltip-row"><span>Not Available</span><strong>' + notAvailable.toLocaleString() + '</strong></div>' +
      '<div class="stacked-tooltip-row"><span>Missing</span><strong>' + missing.toLocaleString() + '</strong></div>' +
    '</div>' +
  '</div>';
}

function getStackedStage(element) {
  return element && element.closest ? element.closest('.stacked-chart-stage') : null;
}

function showStackedTooltip(event, element) {
  const stage = getStackedStage(element);
  if (!stage) return;
  const tooltip = stage.querySelector('.stacked-chart-tooltip');
  if (!tooltip) return;
  const payload = element.getAttribute('data-stacked-tooltip');
  if (!payload) return;

  let item;
  try {
    item = JSON.parse(payload.replace(/&quot;/g, '"'));
  } catch (error) {
    return;
  }

  tooltip.innerHTML = getStackedTooltipContent(item);
  tooltip.classList.remove('stacked-chart-tooltip-hidden');
  moveStackedTooltip(event, element);
}

function moveStackedTooltip(event, element) {
  const stage = getStackedStage(element);
  if (!stage) return;
  const tooltip = stage.querySelector('.stacked-chart-tooltip');
  if (!tooltip || tooltip.classList.contains('stacked-chart-tooltip-hidden')) return;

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

function hideStackedTooltip(element) {
  const stage = getStackedStage(element);
  if (!stage) return;
  const tooltip = stage.querySelector('.stacked-chart-tooltip');
  if (!tooltip) return;
  tooltip.classList.add('stacked-chart-tooltip-hidden');
  tooltip.innerHTML = '';
}

function generateStackedChartSvg(data, showOnLoanItems = true, showMissingItems = true, showAvailableItems = true, showNotAvailableItems = true, displayMode, valueType) {
  // Compute a scaling factor per item based on displayMode/valueType
  function getItemMetricScale(item) {
    var count = Number(item.count || 0);
    if (count <= 0) return 0;
    var totalCharges = Number(item.totalCharges || 0);
    var totalPrice = Number(item.totalPrice || 0);
    if (!displayMode || displayMode === 'items') return 1;
    if (displayMode === 'checkouts') return valueType === 'average' ? (count > 0 ? totalCharges / count : 0) : (count > 0 ? totalCharges / count : 0);
    if (displayMode === 'price') return valueType === 'average' ? (count > 0 ? totalPrice / count : 0) : (count > 0 ? totalPrice / count : 0);
    return 1;
  }
  // For checkouts/price modes, approximate segment values proportionally
  function scaleSegment(segCount, item) {
    if (!displayMode || displayMode === 'items') return segCount;
    var count = Number(item.count || 0);
    if (count <= 0) return 0;
    var totalCharges = Number(item.totalCharges || 0);
    var totalPrice = Number(item.totalPrice || 0);
    var proportion = segCount / count;
    if (displayMode === 'checkouts') return valueType === 'average' ? proportion * (totalCharges / count) : proportion * totalCharges;
    if (displayMode === 'price') return valueType === 'average' ? proportion * (totalPrice / count) : proportion * totalPrice;
    return segCount;
  }
  function formatMetricValue(v) {
    if (displayMode === 'price') return '$' + Number(v).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
    if (displayMode === 'checkouts' && valueType === 'average') return Number(v).toFixed(1);
    if (displayMode === 'price' && valueType === 'average') return '$' + Number(v).toFixed(2);
    return Math.round(Number(v)).toLocaleString();
  }
  const fontFamily = '"GothamRounded-Book", "Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';
  if (!data.length) {
    return '<div class="stacked-chart-stage"><svg width="100%" height="240" viewBox="0 0 760 240" preserveAspectRatio="xMidYMid meet"><text x="380" y="120" text-anchor="middle" fill="var(--text-primary)" font-size="16" font-family="' + fontFamily + '">No data to display</text></svg><div class="stacked-chart-tooltip stacked-chart-tooltip-hidden" aria-hidden="true"></div></div>';
  }

  const sorted = data.slice().sort((a, b) => {
    const missingA = Number(a.missing || 0);
    const missingB = Number(b.missing || 0);
    const totalA = (showAvailableItems ? scaleSegment(a.available || 0, a) : 0) + (showOnLoanItems ? scaleSegment(a.onLoan || 0, a) : 0) + (showNotAvailableItems ? scaleSegment(a.notAvailable || 0, a) : 0) + (showMissingItems ? scaleSegment(missingA, a) : 0);
    const totalB = (showAvailableItems ? scaleSegment(b.available || 0, b) : 0) + (showOnLoanItems ? scaleSegment(b.onLoan || 0, b) : 0) + (showNotAvailableItems ? scaleSegment(b.notAvailable || 0, b) : 0) + (showMissingItems ? scaleSegment(missingB, b) : 0);
    return totalB - totalA;
  });

  const chartWidth = 760;
  const margin = { top: 30, right: 110, bottom: 44, left: 170 };
  const barHeight = 30;
  const barGap = 20;
  const chartHeight = margin.top + margin.bottom + sorted.length * barHeight + (sorted.length > 0 ? (sorted.length - 1) * barGap : 0);
  const width = chartWidth - margin.left - margin.right;

  const maxTotal = Math.max(...sorted.map(item =>
    (function() {
      const mergedMissing = Number(item.missing || 0);
      return (
    (showAvailableItems ? scaleSegment(item.available || 0, item) : 0) +
    (showOnLoanItems ? scaleSegment(item.onLoan || 0, item) : 0) +
    (showNotAvailableItems ? scaleSegment(item.notAvailable || 0, item) : 0) +
    (showMissingItems ? scaleSegment(mergedMissing, item) : 0)
      );
    })()
  ), 1);

  const colors = {
    onLoan: '#6B7280',
    notAvailable: '#A3A9B3',
    missing: '#E06A2F',
  };

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
    x: margin.left + t * width,
    value: maxTotal * t,
  }));

  const content = [];

  ticks.forEach((tick) => {
    content.push(
      '<line x1="' + tick.x + '" y1="' + (margin.top - 6) + '" x2="' + tick.x + '" y2="' + (chartHeight - margin.bottom) + '" stroke="var(--border-color)" stroke-width="1" stroke-dasharray="4,4" opacity="0.55" />',
      '<text x="' + tick.x + '" y="' + (chartHeight - margin.bottom + 18) + '" text-anchor="middle" fill="var(--text-secondary)" font-size="11" font-family="' + fontFamily + '">' + formatMetricValue(tick.value) + '</text>'
    );
  });

  sorted.forEach((item, idx) => {
    const y = margin.top + idx * (barHeight + barGap);
    const mergedMissing = Number(item.missing || 0);
    const total = (showAvailableItems ? scaleSegment(item.available || 0, item) : 0) + (showOnLoanItems ? scaleSegment(item.onLoan || 0, item) : 0) + (showNotAvailableItems ? scaleSegment(item.notAvailable || 0, item) : 0) + (showMissingItems ? scaleSegment(mergedMissing, item) : 0);
    let x = margin.left;

    function pushSegment(rawCount, fill) {
      const value = scaleSegment(rawCount, item);
      if (value <= 0) return;
      const w = (value / maxTotal) * width;
      content.push('<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + barHeight + '" rx="4" ry="4" fill="' + fill + '"></rect>');
      x += w;
    }

    if (showOnLoanItems) pushSegment(item.onLoan || 0, colors.onLoan);
    if (showNotAvailableItems) pushSegment(item.notAvailable || 0, colors.notAvailable);
    if (showMissingItems) pushSegment(mergedMissing, colors.missing);
    if (showAvailableItems) pushSegment(item.available || 0, item.color || '#4285F4');

    const payload = escapeStackedPayload({ ...item, missing: mergedMissing, total, originalData: item.originalData || item });

    content.push(
      '<rect x="' + margin.left + '" y="' + y + '" width="' + Math.max((total / maxTotal) * width, 2) + '" height="' + barHeight + '" fill="transparent" data-stacked-tooltip="' + payload + '" onmouseenter="showStackedTooltip(event,this)" onmousemove="moveStackedTooltip(event,this)" onmouseleave="hideStackedTooltip(this)"></rect>',
      '<text x="' + (margin.left - 10) + '" y="' + (y + barHeight / 2 + 4) + '" text-anchor="end" fill="var(--text-primary)" font-size="12" font-family="' + fontFamily + '">' + truncateStackedLabel(String(item.name || ''), 24) + '</text>',
      '<text x="' + Math.min(x + 8, chartWidth - margin.right + 28) + '" y="' + (y + barHeight / 2 + 4) + '" text-anchor="start" fill="var(--text-primary)" font-size="12" font-family="' + fontFamily + '">' + formatMetricValue(total) + '</text>'
    );
  });

  content.push('<line x1="' + margin.left + '" y1="' + (chartHeight - margin.bottom) + '" x2="' + (chartWidth - margin.right) + '" y2="' + (chartHeight - margin.bottom) + '" stroke="var(--border-color)" stroke-width="1.5" />');

  return '<div class="stacked-chart-stage"><svg width="100%" height="' + chartHeight + '" viewBox="0 0 ' + chartWidth + ' ' + chartHeight + '" preserveAspectRatio="xMidYMid meet">' +
    content.join('') +
    '</svg><div class="stacked-chart-tooltip stacked-chart-tooltip-hidden" aria-hidden="true"></div></div>';
}
`;
}
